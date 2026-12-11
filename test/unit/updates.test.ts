import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { gitBlobSha, githubClient, GITHUB, type FetchLike } from '../../src/main/github.ts';
import { createUpdater } from '../../src/main/updater.ts';
import {
  activate,
  compareVersions,
  confirmStarted,
  decide,
  DEFAULT_UPDATES,
  EMPTY_STATE,
  MAX_ATTEMPTS,
  normalizeUpdates,
  parseState,
  pickBoot,
  removable,
  safeAppPath,
  UPDATER_PROTOCOL,
  type Build,
  type Remote,
  type UpdateSettings,
  type UpdateState,
} from '../../src/shared/updates.ts';

const root = process.env.CLAUDIA_ROOT!;
const sha = (c: string) => c.repeat(40).slice(0, 40);
const build = (c: string, extra: Partial<Build> = {}): Build => ({
  id: sha(c).slice(0, 12),
  sha: sha(c),
  channel: 'main',
  version: '0.2.0',
  label: `main · ${c}`,
  installedAt: 1,
  ...extra,
});

test('update settings are normalized', () => {
  assert.deepEqual(normalizeUpdates(undefined), DEFAULT_UPDATES);
  assert.deepEqual(normalizeUpdates({ channel: 'pr', pr: 12, auto: false }), { channel: 'pr', pr: 12, prSha: '', auto: false });
  assert.equal(normalizeUpdates({ channel: 'pr', pr: 12, prSha: sha('a') }).prSha, sha('a'));
  assert.equal(normalizeUpdates({ channel: 'pr', pr: 12, prSha: 'main' }).prSha, '', 'only a full commit id');
  assert.equal(normalizeUpdates({ channel: 'main', prSha: sha('a') }).prSha, '', 'only on the PR channel');
  assert.equal(normalizeUpdates({ channel: 'pr' }).channel, 'stable', 'a PR channel without a number falls back');
  assert.equal(normalizeUpdates({ channel: 'nightly' }).channel, 'stable');
  assert.equal(normalizeUpdates({ pr: -3 }).pr, 0);
  assert.equal(normalizeUpdates({ pr: 1.5 }).pr, 0);
});

test('state.json that is missing or garbage means: run the installed copy', () => {
  for (const t of [null, '', '{', '[]', '{"active":{"sha":"nope","channel":"main"}}']) {
    assert.deepEqual(parseState(t), EMPTY_STATE, String(t));
  }
  const s = parseState(JSON.stringify({ active: build('a'), trial: { id: build('b').id, attempts: 2 } }));
  assert.equal(s.active?.id, build('a').id);
  assert.equal(s.trial, null, "a trial for a build that isn't active is dropped");
});

test('boot runs a downloaded build, counts its starts and goes back after too many', () => {
  const all = () => true;
  let st: UpdateState = activate(activate(EMPTY_STATE, build('a')), null);
  assert.equal(pickBoot(st, [], all).build, null);

  // A is good (confirmed), then B arrives.
  st = confirmStarted(activate(EMPTY_STATE, build('a')), build('a').id)!;
  st = activate(st, build('b'));
  assert.equal(st.previous?.id, build('a').id);
  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    const p = pickBoot(st, ['Claudia.exe'], all);
    assert.equal(p.build?.id, build('b').id);
    assert.equal(p.state.trial?.attempts, i);
    st = p.state;
  }
  const back = pickBoot(st, ['Claudia.exe'], all, 42);
  assert.equal(back.build?.id, build('a').id, 'went back to A');
  assert.equal(back.state.active?.id, build('a').id);
  assert.deepEqual(back.state.bad, [build('b').id]);
  assert.equal(back.state.reverted?.at, 42);
  assert.match(back.note ?? '', /didn't start 3 times/);
});

test('boot: helper launches do not count, --claudia-builtin and missing builds use the installed copy', () => {
  const st = activate(EMPTY_STATE, build('b'));
  assert.equal(pickBoot(st, ['--claudia-ready'], () => true).changed, false);
  assert.equal(pickBoot(st, ['--claudia-official'], () => true).changed, false);
  assert.equal(pickBoot(st, ['--claudia-builtin'], () => true).build, null);
  assert.equal(pickBoot(st, [], () => false).build, null);
  // A failing build with no previous goes back to the installed copy.
  const worn = { ...st, trial: { id: build('b').id, attempts: MAX_ATTEMPTS } };
  assert.equal(pickBoot(worn, [], () => true).build, null);
});

test('a build that never ran is no fallback', () => {
  let st = confirmStarted(activate(EMPTY_STATE, build('a')), build('a').id)!;
  st = activate(st, build('b')); // not started yet
  st = activate(st, build('c'));
  assert.equal(st.previous?.id, build('a').id, 'C falls back to A, not to B that never ran');
  assert.equal(confirmStarted(st, build('b').id), null, 'only the build on trial confirms');
  assert.equal(confirmStarted(st, build('c').id)?.trial, null);
});

test('cleanup keeps what is in use', () => {
  const st = { ...activate(EMPTY_STATE, build('b')), previous: build('a') };
  const names = ['state.json', build('a').id, build('b').id, build('c').id, build('d').id + '.part', 'state.json.12.tmp', build('e').id];
  assert.deepEqual(removable(names, st, build('e').id), [build('c').id, build('d').id + '.part', 'state.json.12.tmp']);
});

test('versions compare like semver', () => {
  assert.equal(compareVersions('0.2.0', '0.1.9'), 1);
  assert.equal(compareVersions('v1.2.10', '1.2.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0-beta'), 1);
  assert.equal(compareVersions('1.0.0', 'v1.0.0'), 0);
  assert.equal(compareVersions('garbage', '0.0.1'), -1);
});

test('decide: stable, main and pull requests', () => {
  const remote = (over: Partial<Remote>): Remote => ({ channel: 'main', sha: sha('9'), version: '0.2.0', updater: 1, label: 'x', ...over });
  const stable: UpdateSettings = { channel: 'stable', pr: 0, prSha: '', auto: true };
  const cur = (active: Build | null, bad: string[] = []) => ({ active, builtinVersion: '0.1.0', bad });

  assert.equal(decide(stable, cur(null), null).action, 'none', 'no releases yet');
  assert.equal(decide(stable, cur(build('a')), null).action, 'builtin', 'back to stable without releases = installed copy');
  assert.equal(decide(stable, cur(null), remote({ channel: 'stable', version: '0.1.0' })).action, 'none', 'release not newer than installed');
  assert.equal(decide(stable, cur(build('a')), remote({ channel: 'stable', version: '0.0.9' })).action, 'builtin');
  assert.equal(decide(stable, cur(null), remote({ channel: 'stable', version: '0.2.0' })).action, 'install');

  const main: UpdateSettings = { channel: 'main', pr: 0, prSha: '', auto: true };
  assert.equal(decide(main, cur(null), remote({})).action, 'install', 'installed copy → main');
  assert.equal(decide(main, cur(build('9')), remote({})).action, 'none', 'same commit');
  assert.equal(decide(main, cur(build('9', { channel: 'stable' })), remote({})).action, 'relabel');
  assert.equal(decide(main, cur(null), remote({ version: '' })).action, 'none', 'no app/ in that commit');
  assert.equal(decide(main, cur(null), remote({ updater: 0 })).action, 'none', 'too old to switch back');
  assert.equal(decide(main, cur(null, [sha('9').slice(0, 12)]), remote({})).action, 'none', 'failed before');

  const pr: UpdateSettings = { channel: 'pr', pr: 7, prSha: sha('9'), auto: true };
  assert.equal(decide(pr, cur(null), remote({ channel: 'pr', pr: 7, state: 'open' })).action, 'install', 'the approved commit');
  assert.equal(decide(pr, cur(null), remote({ channel: 'pr', pr: 7, state: 'merged' })).action, 'none');
  const onPr = build('8', { channel: 'pr', pr: 7 });
  const d = decide({ ...pr, prSha: sha('8') }, cur(onPr), remote({ channel: 'pr', pr: 7, state: 'open' }));
  assert.equal(d.action, 'approve', 'new commits on the PR are never installed without asking');
  assert.equal(decide({ ...pr, prSha: '' }, cur(null), remote({ channel: 'pr', pr: 7, state: 'open' })).action, 'approve', 'nothing approved yet');
});

test('only plain paths inside app/ are written', () => {
  assert.equal(safeAppPath('app/main.js'), 'app/main.js');
  assert.equal(safeAppPath('app/assets/oneko/oneko.gif'), 'app/assets/oneko/oneko.gif');
  for (const bad of ['main.js', 'app/../x', 'app//x', 'app/./x', '/app/x', 'app\\x', 'app/x/..', 'app/con.', 'app/a:b', 'install.ps1']) {
    assert.equal(safeAppPath(bad), null, bad);
  }
});

test('git blob ids match git hash-object', () => {
  const data = fs.readFileSync(path.join(root, 'LICENSE'));
  const want = execFileSync('git', ['hash-object', 'LICENSE'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(gitBlobSha(data), want);
});

test('build.mjs stamps the same updater protocol as the updater expects', () => {
  const src = fs.readFileSync(path.join(root, 'scripts', 'build.mjs'), 'utf8');
  assert.match(src, new RegExp(`const UPDATER_PROTOCOL = ${UPDATER_PROTOCOL};`));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'app', 'package.json'), 'utf8'));
  assert.equal(pkg.claudiaUpdater, UPDATER_PROTOCOL);
  assert.equal(pkg.main, 'boot.js');
});

// ---------------------------------------------------------------- the updater against a fake GitHub

type Files = Record<string, string>;
function fakeGitHub() {
  const commits: Record<string, Files> = {};
  const refs: Record<string, string> = {};
  const pulls: Record<number, { sha: string; title: string; author: string; state: string; merged?: boolean }> = {};
  let release: string | null = null;
  const tamper = new Set<string>();
  const calls: string[] = [];
  const res = (status: number, body: unknown) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    json: async () => body,
    arrayBuffer: async () => {
      const b = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
  });
  const fetch: FetchLike = async (url) => {
    calls.push(url);
    const api = url.startsWith(GITHUB.api) ? url.slice(GITHUB.api.length) : null;
    if (api) {
      const m = /^\/repos\/[^/]+\/[^/]+(\/.*)$/.exec(api);
      const p = m?.[1] ?? '';
      if (p === '/releases/latest') return res(release ? 200 : 404, release ? { tag_name: release, html_url: 'https://x/rel' } : {});
      let r = /^\/commits\/([^/?]+)$/.exec(p);
      if (r) {
        const s = refs[decodeURIComponent(r[1]!)] ?? (commits[r[1]!] ? r[1] : null);
        return s ? res(200, { sha: s, commit: { message: `commit ${s.slice(0, 4)}\nbody` } }) : res(404, {});
      }
      r = /^\/pulls\/(\d+)$/.exec(p);
      if (r) {
        const pr = pulls[Number(r[1])];
        return pr
          ? res(200, { head: { sha: pr.sha }, title: pr.title, user: { login: pr.author }, state: pr.state, merged_at: pr.merged ? 'x' : null, html_url: 'https://x/pr' })
          : res(404, {});
      }
      r = /^\/git\/trees\/([0-9a-f]{40})\?recursive=1$/.exec(p);
      if (r && commits[r[1]!]) {
        const tree = Object.entries(commits[r[1]!]!).map(([fp, c]) => ({ path: fp, type: 'blob', mode: '100644', size: c.length, sha: gitBlobSha(Buffer.from(c)) }));
        return res(200, { tree, truncated: false });
      }
      return res(404, {});
    }
    const raw = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40})\/(.+)$/.exec(url);
    if (raw) {
      const file = commits[raw[1]!]?.[raw[2]!.split('/').map(decodeURIComponent).join('/')];
      if (file === undefined) return res(404, '');
      return res(200, tamper.has(raw[2]!) ? file + ' tampered' : file);
    }
    return res(404, {});
  };
  const app = (version: string, updater = 1, extra: Files = {}): Files => ({
    'README.md': 'repo readme, not part of the build',
    'app/package.json': JSON.stringify({ version, main: 'boot.js', claudiaUpdater: updater }),
    'app/main.js': `// claudia ${version}`,
    'app/assets/x.txt': 'asset',
    ...extra,
  });
  return {
    fetch,
    calls,
    tamper,
    app,
    commit(c: string, files: Files) {
      commits[sha(c)] = files;
      return sha(c);
    },
    setRef: (name: string, s: string) => (refs[name] = s),
    setRelease: (tag: string | null) => (release = tag),
    setPull: (n: number, p: (typeof pulls)[number]) => (pulls[n] = p),
  };
}

function setup(running: Build | null = null) {
  const gh = fakeGitHub();
  const versionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claudia-versions-'));
  let settings: UpdateSettings = { ...DEFAULT_UPDATES };
  const ready: (Build | null)[] = [];
  const quiet = { info() {}, warn() {} };
  const u = createUpdater({
    gh: githubClient(gh.fetch),
    versionsDir,
    builtinVersion: '0.1.0',
    running,
    supported: true,
    settings: () => settings,
    saveSettings: (n) => (settings = n),
    log: quiet,
    onReady: (b) => ready.push(b),
  });
  const state = () => parseState(fs.readFileSync(path.join(versionsDir, 'state.json'), 'utf8'));
  return { gh, u, versionsDir, ready, state, settings: () => settings };
}

test('updater: stable with no releases does nothing; main downloads exactly app/', async () => {
  const t = setup();
  t.gh.setRef('main', t.gh.commit('1', t.gh.app('0.1.0')));
  await t.u.check();
  assert.match(t.u.status().message, /newest stable/);
  assert.equal(fs.existsSync(path.join(t.versionsDir, 'state.json')), false, 'nothing written');

  await t.u.switchTo({ channel: 'main', pr: 0 });
  const id = sha('1').slice(0, 12);
  assert.equal(t.state().active?.id, id);
  assert.equal(t.state().trial?.attempts, 0);
  assert.equal(fs.readFileSync(path.join(t.versionsDir, id, 'app', 'main.js'), 'utf8'), '// claudia 0.1.0');
  assert.equal(fs.existsSync(path.join(t.versionsDir, id, 'README.md')), false, 'only app/ is downloaded');
  assert.ok(fs.existsSync(path.join(t.versionsDir, id, 'build.json')));
  assert.equal(t.u.status().pendingRestart, true);
  assert.equal(t.ready.length, 1);
  assert.equal(t.settings().channel, 'main');
});

test('updater: a file that does not match its checksum is never used', async () => {
  const t = setup();
  t.gh.setRef('main', t.gh.commit('2', t.gh.app('0.2.0')));
  t.gh.tamper.add('app/assets/x.txt');
  await t.u.switchTo({ channel: 'main', pr: 0 });
  assert.equal(t.u.status().error, true);
  assert.match(t.u.status().message, /checksum/);
  assert.equal(fs.existsSync(path.join(t.versionsDir, 'state.json')), false, 'nothing activated');
  assert.equal(fs.existsSync(path.join(t.versionsDir, sha('2').slice(0, 12))), false);
});

test('updater: odd file names in the tree are refused', async () => {
  const t = setup();
  t.gh.setRef('main', t.gh.commit('3', t.gh.app('0.2.0', 1, { 'app/../../evil.js': 'x' })));
  await t.u.switchTo({ channel: 'main', pr: 0 });
  assert.match(t.u.status().message, /unexpected name/);
  assert.equal(fs.existsSync(path.join(t.versionsDir, 'state.json')), false);
});

test('updater: pull requests, then back to stable', async () => {
  const t = setup();
  const prSha = t.gh.commit('4', t.gh.app('0.1.0'));
  t.gh.setPull(12, { sha: prSha, title: 'Try a thing', author: 'someone', state: 'open' });
  t.gh.setPull(13, { sha: t.gh.commit('5', { 'README.md': 'x' }), title: 'Docs', author: 'a', state: 'open' });
  t.gh.setPull(14, { sha: t.gh.commit('6', t.gh.app('0.0.1', 0)), title: 'Old', author: 'a', state: 'open' });

  const info = await t.u.lookupPull(12);
  assert.equal(info?.installable, true);
  assert.equal(info?.title, 'Try a thing');
  assert.equal((await t.u.lookupPull(13))?.installable, false);
  assert.match((await t.u.lookupPull(14))?.problem ?? '', /before Claudia could update itself/);
  assert.equal(await t.u.lookupPull(99), null);

  await t.u.switchTo({ channel: 'pr', pr: 12, sha: prSha });
  assert.equal(t.state().active?.label, `PR #12 · ${prSha.slice(0, 7)}`);
  assert.equal(t.state().active?.author, 'someone');

  // Someone pushes to the PR: nothing is downloaded until it's approved again.
  const pushed = t.gh.commit('b', t.gh.app('0.1.1'));
  t.gh.setPull(12, { sha: pushed, title: 'Try a thing', author: 'someone', state: 'open' });
  await t.u.check();
  await t.u.check({ install: true });
  assert.equal(t.state().active?.sha, prSha, 'a new PR commit is not installed by itself, even when Download is clicked');
  assert.equal(t.u.status().needsApproval, true);
  assert.equal(t.u.status().available?.sha, pushed);
  assert.equal(await t.u.approve(sha('c')), false, 'only the commit that was shown');
  assert.equal(await t.u.approve(pushed), true);
  assert.equal(t.state().active?.sha, pushed);
  assert.equal(t.u.status().needsApproval, false);

  // No releases yet: back to stable is the installed copy.
  await t.u.switchTo({ channel: 'stable', pr: 0 });
  assert.equal(t.state().active, null);
  assert.match(t.u.status().message, /installed copy/);
  assert.equal(t.u.status().pendingRestart, false, 'already running the installed copy');

  // A release newer than the installed copy.
  const rel = t.gh.commit('7', t.gh.app('0.3.0'));
  t.gh.setRef('v0.3.0', rel);
  t.gh.setRelease('v0.3.0');
  await t.u.check();
  assert.equal(t.state().active?.sha, rel);
  assert.equal(t.state().active?.label, 'v0.3.0');
});

test('updater: with automatic updates off it only says so', async () => {
  const t = setup();
  t.gh.setRef('main', t.gh.commit('8', t.gh.app('0.2.0')));
  t.u.setAuto(false);
  await t.u.switchTo({ channel: 'main', pr: 0 });
  t.gh.setRef('main', t.gh.commit('9', t.gh.app('0.2.1')));
  await t.u.check();
  assert.equal(t.u.status().available?.sha, sha('9'));
  assert.equal(t.state().active?.sha, sha('8'));
  await t.u.check({ install: true });
  assert.equal(t.state().active?.sha, sha('9'));
});

test('updater: the running build confirms its trial, old builds get cleaned up', async () => {
  const running = build('a');
  const t = setup(running);
  fs.writeFileSync(path.join(t.versionsDir, 'state.json'), JSON.stringify(activate(EMPTY_STATE, running)));
  for (const d of [running.id, build('c').id, build('d').id + '.part']) fs.mkdirSync(path.join(t.versionsDir, d), { recursive: true });
  t.u.confirmStarted();
  assert.equal(t.state().trial, null);
  t.u.cleanup();
  assert.deepEqual(fs.readdirSync(t.versionsDir).sort(), [running.id, 'state.json'].sort());
});
