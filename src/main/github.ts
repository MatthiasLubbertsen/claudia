// Reads Claudia builds from the public GitHub repo. No login, no token: the repo is
// public. Every file is checked against the git blob hash GitHub lists for it, so a
// download is exactly the repo's app/ folder at that commit.
// No Electron in here (the fetch is passed in), so tests can run it against a fake server.

import crypto from 'node:crypto';
import { REPO, safeAppPath, shortSha, type Channel, type Remote, type UpdateSettings } from '../shared/updates.ts';

export type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<{ status: number; ok: boolean; headers: { get(name: string): string | null }; json(): Promise<any>; arrayBuffer(): Promise<ArrayBuffer> }>;

export type Endpoints = { api: string; raw: string; owner: string; repo: string };

export const GITHUB: Endpoints = { api: 'https://api.github.com', raw: 'https://raw.githubusercontent.com', owner: REPO.owner, repo: REPO.name };

/** Limits for one build: Claudia's app/ is a few hundred KB. */
export const LIMITS = { files: 400, bytes: 40 * 1024 * 1024 };

export class UpdateError extends Error {}

/** git's object id for a file: sha1("blob <size>\0" + bytes). */
export function gitBlobSha(data: Uint8Array): string {
  return crypto.createHash('sha1').update(`blob ${data.byteLength}\0`).update(data).digest('hex');
}

const SHA = /^[0-9a-f]{40}$/;

export function githubClient(fetcher: FetchLike, ep: Endpoints = GITHUB, timeoutMs = 30_000) {
  const repoPath = `/repos/${encodeURIComponent(ep.owner)}/${encodeURIComponent(ep.repo)}`;

  async function get(url: string, accept: string) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      return await fetcher(url, {
        headers: { Accept: accept, 'User-Agent': 'Claudia-updater', 'X-GitHub-Api-Version': '2022-11-28' },
        signal: ctl.signal,
      });
    } catch (e) {
      throw new UpdateError(`Couldn't reach GitHub (${e instanceof Error ? e.message : String(e)}).`);
    } finally {
      clearTimeout(t);
    }
  }

  async function api(pathname: string, allow404 = false): Promise<any> {
    const res = await get(ep.api + repoPath + pathname, 'application/vnd.github+json');
    if (res.status === 404 && allow404) return null;
    if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      const mins = reset ? Math.max(1, Math.round((reset - Date.now()) / 60_000)) : 60;
      throw new UpdateError(`GitHub's limit for checks without a login is used up; try again in about ${mins} min.`);
    }
    if (!res.ok) throw new UpdateError(`GitHub answered ${res.status} for ${pathname}.`);
    return res.json();
  }

  async function raw(sha: string, file: string): Promise<Uint8Array | null> {
    if (!SHA.test(sha)) throw new UpdateError('bad commit id');
    const url = `${ep.raw}/${encodeURIComponent(ep.owner)}/${encodeURIComponent(ep.repo)}/${sha}/${file.split('/').map(encodeURIComponent).join('/')}`;
    const res = await get(url, '*/*');
    if (res.status === 404) return null;
    if (!res.ok) throw new UpdateError(`GitHub answered ${res.status} for ${file}.`);
    return new Uint8Array(await res.arrayBuffer());
  }

  const client = {
    /** The latest published release, or null when there is none yet. */
    async latestRelease(): Promise<{ tag: string; url: string } | null> {
      const r = await api('/releases/latest', true);
      if (!r || typeof r.tag_name !== 'string') return null;
      return { tag: r.tag_name, url: String(r.html_url ?? '') };
    },

    async commit(ref: string): Promise<{ sha: string; message: string; date: string }> {
      const c = await api(`/commits/${encodeURIComponent(ref)}`);
      if (!c || typeof c.sha !== 'string' || !SHA.test(c.sha)) throw new UpdateError(`GitHub gave no commit for ${ref}.`);
      return { sha: c.sha, message: String(c.commit?.message ?? '').split('\n')[0]!.slice(0, 200), date: String(c.commit?.committer?.date ?? '') };
    },

    async pull(n: number): Promise<{ number: number; title: string; author: string; state: 'open' | 'closed' | 'merged'; sha: string; url: string } | null> {
      if (!Number.isInteger(n) || n <= 0) return null;
      const p = await api(`/pulls/${n}`, true);
      if (!p || typeof p.head?.sha !== 'string' || !SHA.test(p.head.sha)) return null;
      return {
        number: n,
        title: String(p.title ?? '').slice(0, 300),
        author: String(p.user?.login ?? '?'),
        state: p.merged_at ? 'merged' : p.state === 'open' ? 'open' : 'closed',
        sha: p.head.sha,
        url: String(p.html_url ?? ''),
      };
    },

    /** app/package.json at a commit: its version and whether it can update itself. */
    async manifest(sha: string): Promise<{ version: string; updater: number } | null> {
      const data = await raw(sha, 'app/package.json');
      if (!data) return null;
      try {
        const pkg = JSON.parse(new TextDecoder().decode(data));
        return { version: typeof pkg.version === 'string' ? pkg.version : '0.0.0', updater: typeof pkg.claudiaUpdater === 'number' ? pkg.claudiaUpdater : 0 };
      } catch {
        return null;
      }
    },

    /** Every file under app/ at a commit, with its git blob id. */
    async appFiles(sha: string): Promise<{ path: string; sha: string; size: number }[]> {
      const t = await api(`/git/trees/${sha}?recursive=1`);
      if (!t || !Array.isArray(t.tree)) throw new UpdateError('GitHub gave no file list.');
      if (t.truncated) throw new UpdateError('GitHub cut the file list short.');
      const files: { path: string; sha: string; size: number }[] = [];
      let bytes = 0;
      for (const e of t.tree) {
        if (e?.type !== 'blob' || typeof e.path !== 'string' || !e.path.startsWith('app/')) continue;
        const p = safeAppPath(e.path);
        if (!p) throw new UpdateError(`Refusing a file with an unexpected name: ${String(e.path).slice(0, 100)}`);
        if (typeof e.sha !== 'string' || !SHA.test(e.sha)) throw new UpdateError(`No checksum for ${p}.`);
        if (e.mode === '120000') throw new UpdateError(`Refusing a symlink: ${p}`);
        bytes += Number(e.size) || 0;
        files.push({ path: p, sha: e.sha, size: Number(e.size) || 0 });
      }
      if (!files.some((f) => f.path === 'app/main.js')) throw new UpdateError('That commit has no app/main.js.');
      if (files.length > LIMITS.files || bytes > LIMITS.bytes) throw new UpdateError('That build is suspiciously large; not downloading it.');
      return files;
    },

    /** One file, checked against its blob id. */
    async file(sha: string, f: { path: string; sha: string }): Promise<Uint8Array> {
      const data = await raw(sha, f.path);
      if (!data) throw new UpdateError(`GitHub has no ${f.path} at ${shortSha(sha)}.`);
      if (gitBlobSha(data) !== f.sha) throw new UpdateError(`${f.path} doesn't match GitHub's checksum; not using this download.`);
      return data;
    },
  };
  return client;
}

export type GitHubClient = ReturnType<typeof githubClient>;

/** Looks up what a channel currently offers. null: stable with no releases yet. */
export async function resolveChannel(gh: GitHubClient, sel: Pick<UpdateSettings, 'channel' | 'pr'>): Promise<Remote | null> {
  const withManifest = async (base: Omit<Remote, 'version' | 'updater'>): Promise<Remote> => {
    const m = await gh.manifest(base.sha);
    return { ...base, version: m?.version ?? '', updater: m?.updater ?? 0 };
  };
  const channel: Channel = sel.channel;
  if (channel === 'stable') {
    const rel = await gh.latestRelease();
    if (!rel) return null;
    const c = await gh.commit(rel.tag);
    return withManifest({ channel, sha: c.sha, label: rel.tag, url: rel.url, title: c.message });
  }
  if (channel === 'main') {
    const c = await gh.commit('main');
    return withManifest({ channel, sha: c.sha, label: `main · ${shortSha(c.sha)}`, title: c.message });
  }
  const p = await gh.pull(sel.pr);
  if (!p) throw new UpdateError(`There's no pull request #${sel.pr}.`);
  return withManifest({
    channel,
    sha: p.sha,
    label: `PR #${p.number} · ${shortSha(p.sha)}`,
    pr: p.number,
    title: p.title,
    author: p.author,
    url: p.url,
    state: p.state,
  });
}
