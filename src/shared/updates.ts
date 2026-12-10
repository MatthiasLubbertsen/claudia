// Claudia's self-updates: the pure parts (no Electron, no network), shared by the boot
// loader (app/boot.js), the updater in main and the unit tests.
//
// How it works on disk:
//   resources/app/            the copy install.ps1 put there ("the installed copy").
//                             Its boot.js is the entry point and is never updated.
//   <versions>/state.json     which downloaded build to run (UpdateState below)
//   <versions>/<id>/app/      a downloaded build: the repo's app/ folder at one commit
// <versions> is next to Claudia.exe on Windows (install.ps1 keeps it on Repair) and in
// Claudia's own folder elsewhere.

export const REPO = { owner: 'MatthiasLubbertsen', name: 'claudia' } as const;

/** A build that doesn't start this many times in a row is dropped for the previous one. */
export const MAX_ATTEMPTS = 3;

/** Bumped when the contract between boot.js, state.json and the updater changes. */
export const UPDATER_PROTOCOL = 1;

export type Channel = 'stable' | 'main' | 'pr';
export const CHANNELS: Channel[] = ['stable', 'main', 'pr'];

export type UpdateSettings = {
  /** stable: GitHub releases. main: every commit on main. pr: one pull request. */
  channel: Channel;
  /** The pull request for channel 'pr'. */
  pr: number;
  /**
   * The pull request commit you approved. A PR can get new commits (from anyone who can
   * push to it, forks included), so a different head is never installed until you
   * approve it again.
   */
  prSha: string;
  /** Download updates by themselves (they're used from the next start). */
  auto: boolean;
};

export const DEFAULT_UPDATES: UpdateSettings = { channel: 'stable', pr: 0, prSha: '', auto: true };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function normalizeUpdates(v: unknown): UpdateSettings {
  const src = record(v) ? v : {};
  const channel = CHANNELS.includes(src.channel as Channel) ? (src.channel as Channel) : DEFAULT_UPDATES.channel;
  const pr = typeof src.pr === 'number' && Number.isInteger(src.pr) && src.pr > 0 && src.pr < 1e7 ? src.pr : 0;
  return {
    channel: channel === 'pr' && !pr ? 'stable' : channel,
    pr,
    prSha: channel === 'pr' && typeof src.prSha === 'string' && /^[0-9a-f]{40}$/.test(src.prSha) ? src.prSha : '',
    auto: typeof src.auto === 'boolean' ? src.auto : DEFAULT_UPDATES.auto,
  };
}

/** One downloaded build. */
export type Build = {
  /** Folder name under <versions>: the first 12 characters of the commit. */
  id: string;
  sha: string;
  channel: Channel;
  /** app/package.json's version at that commit. */
  version: string;
  /** For people: "v0.2.0", "main · 1a2b3c4", "PR #12 · 1a2b3c4". */
  label: string;
  pr?: number;
  title?: string;
  author?: string;
  url?: string;
  installedAt: number;
};

export type UpdateState = {
  /** What the next start runs. null: the installed copy. */
  active: Build | null;
  /** Where a build that won't start goes back to. null: the installed copy. */
  previous: Build | null;
  /** Set while `active` hasn't started successfully yet. */
  trial: { id: string; attempts: number } | null;
  /** Builds that failed to start; never installed again by themselves. */
  bad: string[];
  /** The last time a build was dropped for failing to start. */
  reverted: { id: string; label: string; at: number } | null;
};

export const EMPTY_STATE: UpdateState = { active: null, previous: null, trial: null, bad: [], reverted: null };

const SHA = /^[0-9a-f]{40}$/;
export const buildId = (sha: string) => sha.slice(0, 12);
export const shortSha = (sha: string) => sha.slice(0, 7);

function parseBuild(v: unknown): Build | null {
  if (!record(v)) return null;
  const { sha, channel } = v;
  if (typeof sha !== 'string' || !SHA.test(sha) || !CHANNELS.includes(channel as Channel)) return null;
  const str = (x: unknown) => (typeof x === 'string' ? x.slice(0, 500) : undefined);
  return {
    id: buildId(sha),
    sha,
    channel: channel as Channel,
    version: str(v.version) ?? '0.0.0',
    label: str(v.label) ?? shortSha(sha),
    pr: typeof v.pr === 'number' ? v.pr : undefined,
    title: str(v.title),
    author: str(v.author),
    url: str(v.url),
    installedAt: typeof v.installedAt === 'number' ? v.installedAt : 0,
  };
}

/** state.json → UpdateState. Anything odd falls back to "run the installed copy". */
export function parseState(text: string | null): UpdateState {
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  if (!record(raw)) return structuredClone(EMPTY_STATE);
  const active = parseBuild(raw.active);
  const trial =
    record(raw.trial) && typeof raw.trial.id === 'string' && typeof raw.trial.attempts === 'number'
      ? { id: raw.trial.id, attempts: Math.max(0, Math.floor(raw.trial.attempts)) }
      : null;
  const reverted =
    record(raw.reverted) && typeof raw.reverted.id === 'string' && typeof raw.reverted.at === 'number'
      ? { id: raw.reverted.id, label: String(raw.reverted.label ?? raw.reverted.id), at: raw.reverted.at }
      : null;
  return {
    active,
    previous: parseBuild(raw.previous),
    trial: trial && active && trial.id === active.id ? trial : null,
    bad: Array.isArray(raw.bad) ? raw.bad.filter((x): x is string => typeof x === 'string').slice(-50) : [],
    reverted,
  };
}

/** What boot.js tells the build it starts (globalThis.__claudiaBoot). */
export type BootInfo = {
  protocol: number;
  /** The installed copy (resources/app). */
  builtinDir: string;
  versionsDir: string;
  /** The downloaded build running now, or null for the installed copy. */
  build: Build | null;
  /** Something worth logging (a revert, a missing build). */
  note?: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __claudiaBoot: BootInfo | undefined;
}

export type BootPick = {
  /** The build to run, or null for the installed copy. */
  build: Build | null;
  state: UpdateState;
  /** state differs from what was read and should be written back. */
  changed: boolean;
  note?: string;
};

/**
 * What boot.js runs. Counts start attempts of a new build and, after MAX_ATTEMPTS
 * starts that never reached claude.ai, goes back to the previous build.
 */
export function pickBoot(read: UpdateState, argv: string[], exists: (id: string) => boolean, now = Date.now()): BootPick {
  const state = structuredClone(read);
  if (argv.includes('--claudia-builtin')) return { build: null, state, changed: false, note: 'started with --claudia-builtin' };
  const active = state.active;
  if (!active) return { build: null, state, changed: false };
  if (!exists(active.id)) return { build: null, state, changed: false, note: `build ${active.label} is missing; using the installed copy` };

  if (state.trial && state.trial.id === active.id) {
    if (state.trial.attempts >= MAX_ATTEMPTS) {
      const next = dropActive(state, exists, now);
      return {
        build: next.active,
        state: next,
        changed: true,
        note: `${active.label} didn't start ${MAX_ATTEMPTS} times; went back to ${next.active ? next.active.label : 'the installed copy'}`,
      };
    }
    // Helper launches (the repair notice, handing off to the official app) aren't real starts.
    const counts = !argv.some((a) => a === '--claudia-ready' || a === '--claudia-official');
    if (counts) {
      state.trial.attempts += 1;
      return { build: active, state, changed: true };
    }
  }
  return { build: active, state, changed: false };
}

/** Gives up on the active build: marks it bad and goes back to the previous one. */
export function dropActive(read: UpdateState, exists: (id: string) => boolean, now = Date.now()): UpdateState {
  const state = structuredClone(read);
  const active = state.active;
  if (!active) return state;
  const back = state.previous && exists(state.previous.id) ? state.previous : null;
  if (!state.bad.includes(active.id)) state.bad.push(active.id);
  state.reverted = { id: active.id, label: active.label, at: now };
  state.active = back;
  state.previous = null;
  state.trial = null;
  return state;
}

/** Called once the running build reached claude.ai: it's good, stop counting. */
export function confirmStarted(read: UpdateState, runningId: string | null): UpdateState | null {
  if (!read.trial || !runningId || read.trial.id !== runningId) return null;
  return { ...structuredClone(read), trial: null };
}

/** Make `build` the one the next start runs (null: the installed copy). */
export function activate(read: UpdateState, build: Build | null): UpdateState {
  const state = structuredClone(read);
  // A build that never ran yet is no fallback; keep the last one that did.
  const lastGood = state.trial ? state.previous : state.active;
  state.active = build;
  state.previous = build ? lastGood : null;
  state.trial = build ? { id: build.id, attempts: 0 } : null;
  state.bad = state.bad.filter((id) => id !== build?.id);
  return state;
}

/** Folders under <versions> that can go: everything not in use or kept as a fallback. */
export function removable(names: string[], state: UpdateState, runningId: string | null): string[] {
  const keep = new Set([state.active?.id, state.previous?.id, runningId].filter(Boolean));
  return names.filter((n) => {
    if (n === 'state.json') return false;
    if (n.endsWith('.part') || n.endsWith('.tmp')) return true; // unfinished downloads and writes
    return !keep.has(n);
  });
}

/** Semver-ish compare: 1.2.10 > 1.2.9, 1.0.0 > 1.0.0-beta. Unparseable sorts lowest. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(v.trim());
    return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? '' } : null;
  };
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i]! > y.n[i]! ? 1 : -1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre > y.pre ? 1 : -1;
}

/** What the updater found for the chosen channel. */
export type Remote = {
  channel: Channel;
  sha: string;
  /** app/package.json's version at that commit ('' when the commit has no build). */
  version: string;
  /** app/package.json's claudiaUpdater: 0 when the build can't update itself (or has no app/). */
  updater: number;
  label: string;
  pr?: number;
  title?: string;
  author?: string;
  url?: string;
  /** Pull requests only. */
  state?: 'open' | 'closed' | 'merged';
};

export type Decision =
  | { action: 'none'; reason: string }
  | { action: 'install'; remote: Remote; reason: string }
  | { action: 'relabel'; remote: Remote; reason: string }
  /** A pull request moved past the commit you approved: ask before installing it. */
  | { action: 'approve'; remote: Remote; reason: string }
  | { action: 'builtin'; reason: string };

/**
 * Compares what's installed with what the channel offers.
 * remote is null for the stable channel when there are no releases yet.
 */
export function decide(sel: Pick<UpdateSettings, 'channel'> & Partial<UpdateSettings>, cur: { active: Build | null; builtinVersion: string; bad: string[] }, remote: Remote | null): Decision {
  const { active } = cur;
  if (sel.channel === 'stable') {
    // Stable is the newest of the latest release and the installed copy.
    if (!remote || compareVersions(remote.version, cur.builtinVersion) <= 0) {
      if (!active) return { action: 'none', reason: `You're on the newest stable version (${cur.builtinVersion}).` };
      return { action: 'builtin', reason: `Going back to the installed copy (${cur.builtinVersion}).` };
    }
  } else if (!remote) {
    return { action: 'none', reason: 'Nothing found.' };
  }
  const r = remote!;
  if (active && active.sha === r.sha) {
    if (active.channel !== r.channel || active.pr !== r.pr) return { action: 'relabel', remote: r, reason: `${r.label} is already downloaded.` };
    if (r.state && r.state !== 'open') return { action: 'none', reason: `PR #${r.pr} was ${r.state}. Switch back to stable when you're done testing.` };
    return { action: 'none', reason: `You're up to date (${r.label}).` };
  }
  if (r.state && r.state !== 'open' && active?.pr !== r.pr) {
    return { action: 'none', reason: `PR #${r.pr} was ${r.state}; there's nothing to test anymore.` };
  }
  if (!r.version) return { action: 'none', reason: `${r.label} has no Claudia build in it (no app folder).` };
  if (r.updater < UPDATER_PROTOCOL) {
    return { action: 'none', reason: `${r.label} is from before Claudia could update itself, so it couldn't switch back. Not installing it.` };
  }
  if (cur.bad.includes(buildId(r.sha))) return { action: 'none', reason: `${r.label} failed to start before, so Claudia won't install it by itself.` };
  if (sel.channel === 'pr' && r.sha !== sel.prSha) {
    return {
      action: 'approve',
      remote: r,
      reason: `PR #${r.pr} has new commits since the one you approved (now ${shortSha(r.sha)}). Look at them on GitHub, then approve them here to install.`,
    };
  }
  return { action: 'install', remote: r, reason: `${r.label} is available.` };
}

export function buildFrom(remote: Remote, now = Date.now()): Build {
  return {
    id: buildId(remote.sha),
    sha: remote.sha,
    channel: remote.channel,
    version: remote.version,
    label: remote.label,
    pr: remote.pr,
    title: remote.title,
    author: remote.author,
    url: remote.url,
    installedAt: now,
  };
}

/**
 * A path from the repo's tree that may be written under a build folder: inside app/,
 * plain names only. Returns null for anything else.
 */
export function safeAppPath(p: string): string | null {
  if (typeof p !== 'string' || p.length > 240 || !p.startsWith('app/')) return null;
  const parts = p.split('/');
  if (parts.length < 2 || parts.length > 12) return null;
  for (const s of parts) {
    if (!s || s === '.' || s === '..' || !/^[A-Za-z0-9._@+ -]+$/.test(s) || s.endsWith('.') || s.endsWith(' ')) return null;
  }
  return p;
}
