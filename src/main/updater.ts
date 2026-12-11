// The updater: asks GitHub what the chosen channel offers, downloads it into
// <versions>/<id>, and makes it the build the next start runs. It never touches the
// running build or Claude, and nothing changes until Claudia restarts. boot.js counts
// the new build's starts and goes back by itself if it can't reach claude.ai.
// No Electron in here; updaterApp.ts wires it to the app.

import fs from 'node:fs';
import path from 'node:path';
import { resolveChannel, UpdateError, type GitHubClient } from './github.ts';
import {
  activate,
  buildFrom,
  confirmStarted,
  decide,
  parseState,
  removable,
  type Build,
  type Remote,
  type UpdateSettings,
  type UpdateState,
} from '../shared/updates.ts';

export type UpdaterDeps = {
  gh: GitHubClient;
  versionsDir: string;
  /** Version of the installed copy (resources/app). */
  builtinVersion: string;
  /** The build running now (null: the installed copy). */
  running: Build | null;
  /** False when Claudia wasn't started through boot.js: then updates can't be applied. */
  supported: boolean;
  settings(): UpdateSettings;
  saveSettings(next: UpdateSettings): void;
  log: { info(...a: unknown[]): void; warn(...a: unknown[]): void };
  /** A new build is ready (or the installed copy is next); it's used from the next start. */
  onReady?(next: Build | null): void;
  now?(): number;
};

export type UpdaterStatus = {
  supported: boolean;
  settings: UpdateSettings;
  builtinVersion: string;
  running: Build | null;
  /** What the next start runs (null: the installed copy). */
  next: Build | null;
  pendingRestart: boolean;
  phase: 'idle' | 'checking' | 'downloading';
  progress: number;
  message: string;
  error: boolean;
  /** Found, but not downloaded because automatic updates are off (or it needs approving). */
  available: Remote | null;
  /** available is a pull request commit you haven't approved yet. */
  needsApproval: boolean;
  lastCheck: number;
  reverted: UpdateState['reverted'];
};

export type PullInfo = {
  number: number;
  title: string;
  author: string;
  state: 'open' | 'closed' | 'merged';
  sha: string;
  url: string;
  /** '' when the PR has no app/ folder. */
  version: string;
  /** False when the PR's build can't update itself, so switching to it would strand you. */
  installable: boolean;
  problem: string;
};

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]!);
  });
  await Promise.all(workers);
}

export function createUpdater(deps: UpdaterDeps) {
  const now = deps.now ?? Date.now;
  const stateFile = path.join(deps.versionsDir, 'state.json');
  const listeners = new Set<(s: UpdaterStatus) => void>();
  let busy: Promise<void> | null = null;

  const readState = (): UpdateState => {
    let text: string | null = null;
    try {
      text = fs.readFileSync(stateFile, 'utf8');
    } catch {}
    return parseState(text);
  };
  const writeState = (s: UpdateState) => {
    fs.mkdirSync(deps.versionsDir, { recursive: true });
    const tmp = `${stateFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n');
    fs.renameSync(tmp, stateFile);
  };
  const complete = (id: string) =>
    fs.existsSync(path.join(deps.versionsDir, id, 'build.json')) && fs.existsSync(path.join(deps.versionsDir, id, 'app', 'main.js'));

  const status: Omit<UpdaterStatus, 'settings' | 'next' | 'pendingRestart' | 'reverted'> = {
    supported: deps.supported,
    builtinVersion: deps.builtinVersion,
    running: deps.running,
    phase: 'idle',
    progress: 0,
    message: deps.supported ? '' : 'This Claudia was installed before it could update itself. Run install.cmd once more to turn updates on.',
    error: false,
    available: null,
    needsApproval: false,
    lastCheck: 0,
  };

  function snapshot(): UpdaterStatus {
    const st = readState();
    const next = st.active;
    return {
      ...status,
      settings: deps.settings(),
      next,
      pendingRestart: deps.supported && (next?.id ?? null) !== (deps.running?.id ?? null),
      reverted: st.reverted,
    };
  }
  const emit = () => {
    const s = snapshot();
    for (const l of listeners) {
      try {
        l(s);
      } catch {}
    }
  };
  const say = (message: string, error = false) => {
    status.message = message;
    status.error = error;
    if (error) deps.log.warn('updates:', message);
    else deps.log.info('updates:', message);
    emit();
  };

  async function download(remote: Remote) {
    const build = buildFrom(remote, now());
    const dir = path.join(deps.versionsDir, build.id);
    if (!complete(build.id)) {
      status.phase = 'downloading';
      status.progress = 0;
      say(`Downloading ${build.label}…`);
      const files = await deps.gh.appFiles(remote.sha);
      const part = `${dir}.part`;
      fs.rmSync(part, { recursive: true, force: true });
      fs.mkdirSync(part, { recursive: true });
      let done = 0;
      await pool(files, 6, async (f) => {
        const data = await deps.gh.file(remote.sha, f);
        const out = path.join(part, ...f.path.split('/'));
        await fs.promises.mkdir(path.dirname(out), { recursive: true });
        await fs.promises.writeFile(out, data);
        status.progress = ++done / files.length;
        if (done % 4 === 0) emit();
      });
      fs.writeFileSync(path.join(part, 'build.json'), JSON.stringify({ ...build, files: files.length }, null, 2) + '\n');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.renameSync(part, dir);
    }
    writeState(activate(readState(), build));
    status.available = null;
    say(
      deps.running?.id === build.id
        ? `${build.label} is running.`
        : `${build.label} is downloaded. Claudia uses it from the next start.`,
    );
    deps.onReady?.(build);
  }

  async function run(install: boolean) {
    status.phase = 'checking';
    status.error = false;
    status.needsApproval = false;
    emit();
    try {
      const sel = deps.settings();
      const remote = await resolveChannel(deps.gh, sel);
      const st = readState();
      const d = decide(sel, { active: st.active, builtinVersion: deps.builtinVersion, bad: st.bad }, remote);
      if (!deps.supported) {
        status.available = d.action === 'install' ? d.remote : null;
        say(d.action === 'install' ? `${d.remote.label} is out, but this Claudia can't update itself. Run install.cmd once more to turn updates on.` : d.reason);
        return;
      }
      switch (d.action) {
        case 'none':
          status.available = null;
          say(d.reason);
          break;
        case 'relabel': {
          const r = d.remote;
          writeState({ ...st, active: st.active && { ...st.active, channel: r.channel, label: r.label, pr: r.pr, title: r.title, author: r.author, url: r.url } });
          status.available = null;
          say(d.reason);
          break;
        }
        case 'approve':
          // Never by itself, not even with automatic updates on or "Download" clicked:
          // only approve() installs a pull request commit.
          status.available = d.remote;
          status.needsApproval = true;
          say(d.reason);
          break;
        case 'builtin':
          writeState(activate(st, null));
          status.available = null;
          say(deps.running ? `${d.reason} It's used from the next start.` : d.reason);
          if (deps.running) deps.onReady?.(null);
          break;
        case 'install':
          if (!install && !sel.auto) {
            status.available = d.remote;
            say(`${d.remote.label} is available.`);
          } else {
            await download(d.remote);
          }
          break;
      }
    } catch (e) {
      say(e instanceof UpdateError ? e.message : `Update failed: ${e instanceof Error ? e.message : String(e)}`, true);
    } finally {
      status.phase = 'idle';
      status.progress = 0;
      status.lastCheck = now();
      emit();
    }
  }

  const updater = {
    status: snapshot,
    onStatus(cb: (s: UpdaterStatus) => void): () => void {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    /** install: download even when automatic updates are off (someone clicked a button). */
    check(opts: { install?: boolean } = {}): Promise<void> {
      busy ??= run(!!opts.install).finally(() => (busy = null));
      return busy;
    },
    /** Change channel (from Settings) and get that build right away. */
    async switchTo(next: Pick<UpdateSettings, 'channel' | 'pr'> & { sha?: string }): Promise<void> {
      await busy;
      const pr = next.channel === 'pr' ? next.pr : 0;
      // For a pull request: exactly the commit you looked at, nothing pushed after it.
      const prSha = pr && next.sha && /^[0-9a-f]{40}$/.test(next.sha) ? next.sha : '';
      deps.saveSettings({ ...deps.settings(), channel: next.channel, pr, prSha });
      return updater.check({ install: true });
    },
    /** Approves the pull request commit Settings showed (sha) and installs it. */
    async approve(sha: string): Promise<boolean> {
      await busy;
      const sel = deps.settings();
      const a = status.available;
      if (sel.channel !== 'pr' || !status.needsApproval || !a || a.sha !== sha || a.pr !== sel.pr) return false;
      deps.saveSettings({ ...sel, prSha: sha });
      deps.log.info(`updates: approved PR #${sel.pr} at ${sha}`);
      await updater.check({ install: true });
      return true;
    },
    setAuto(auto: boolean) {
      deps.saveSettings({ ...deps.settings(), auto });
      emit();
    },
    async lookupPull(n: number): Promise<PullInfo | null> {
      const p = await deps.gh.pull(n);
      if (!p) return null;
      const m = await deps.gh.manifest(p.sha);
      const problem = !m
        ? 'This pull request has no Claudia build in it (no app folder).'
        : m.updater < 1
          ? "This pull request is from before Claudia could update itself; once on it, you couldn't switch back from Settings."
          : p.state !== 'open'
            ? `This pull request was ${p.state}.`
            : '';
      return { ...p, version: m?.version ?? '', installable: !problem, problem };
    },
    /** The running build reached claude.ai. */
    confirmStarted() {
      try {
        const next = confirmStarted(readState(), deps.running?.id ?? null);
        if (next) {
          writeState(next);
          deps.log.info('updates: this build started fine; keeping it');
        }
      } catch (e) {
        deps.log.warn('updates: could not record the good start:', e);
      }
    },
    /** Deletes downloaded builds nothing points at anymore. */
    cleanup() {
      if (busy) return;
      let names: string[] = [];
      try {
        names = fs.readdirSync(deps.versionsDir);
      } catch {
        return;
      }
      for (const n of removable(names, readState(), deps.running?.id ?? null)) {
        try {
          fs.rmSync(path.join(deps.versionsDir, n), { recursive: true, force: true });
          deps.log.info('updates: removed old build', n);
        } catch (e) {
          deps.log.warn('updates: could not remove', n, e);
        }
      }
    },
  };
  return updater;
}

export type Updater = ReturnType<typeof createUpdater>;
