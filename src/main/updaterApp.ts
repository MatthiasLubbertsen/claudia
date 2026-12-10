// Wires the updater (updater.ts) into the app: GitHub requests go through their own
// in-memory session (nothing shared with Claude's), checks run after a good start and
// every few hours, and a finished download says so with a toast in the Claude window.

import fs from 'node:fs';
import path from 'node:path';
import { ipcMain, session, type WebContents } from 'electron';
import { GITHUB, githubClient, type Endpoints, type FetchLike } from './github.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { settingsStore } from './settingsStore.ts';
import { createUpdater, type Updater } from './updater.ts';
import type { Build } from '../shared/updates.ts';

const FIRST_CHECK_MS = 20_000;
const CHECK_EVERY_MS = 6 * 3600_000;

function endpoints(): Endpoints {
  // Tests only: a fake GitHub on this machine.
  const local = (v?: string) => (v && /^http:\/\/127\.0\.0\.1:\d+(\/[\w-]+)*$/.test(v) ? v : undefined);
  const api = local(process.env.CLAUDIA_UPDATE_API);
  const raw = local(process.env.CLAUDIA_UPDATE_RAW);
  return api && raw ? { ...GITHUB, api, raw } : GITHUB;
}

const fetcher: FetchLike = (url, init) =>
  session.fromPartition('claudia-updates').fetch(url, { ...init, cache: 'no-store', credentials: 'omit' } as RequestInit) as ReturnType<FetchLike>;

function readVersion(dir: string | undefined, fallback: string): string {
  if (!dir) return fallback;
  try {
    const v = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
    return typeof v === 'string' ? v : fallback;
  } catch {
    return fallback;
  }
}

let updater: Updater | null = null;

export type UpdaterAppOptions = {
  claudiaVersion: string;
  /** The Claude page a toast should go to (the focused one). */
  page(): WebContents | undefined;
  isClaudePage(c: WebContents): boolean;
  restart(): void;
};

/** Early in main: only reads files until checks start. */
export function initUpdater(opts: UpdaterAppOptions): Updater {
  const boot = globalThis.__claudiaBoot;
  if (boot?.note) log.warn('boot:', boot.note);
  const running: Build | null = boot?.build ?? null;
  log.info(`running ${running ? `downloaded build ${running.label}` : boot ? 'the installed copy' : 'without boot.js (no updates)'}`);

  updater = createUpdater({
    gh: githubClient(fetcher, endpoints()),
    versionsDir: boot?.versionsDir ?? paths.versions,
    builtinVersion: readVersion(boot?.builtinDir, opts.claudiaVersion),
    running,
    supported: !!boot && boot.protocol >= 1,
    settings: () => settingsStore.get().loader.updates,
    saveSettings: (next) => settingsStore.update((d) => void (d.loader.updates = next)),
    log,
    onReady: (next) => {
      const what = next ? next.label : 'the installed copy';
      const c = opts.page();
      if (c && !c.isDestroyed()) {
        c.send('claudia:event', {
          kind: 'toast',
          text: `Claudia update ready: ${what}. It's used the next time Claudia starts.`,
          action: { label: 'Restart now', id: 'restart-for-update' },
          timeoutMs: 20_000,
        });
      }
    },
  });

  ipcMain.on('claudia:toast-action', (e, id: unknown) => {
    if (!opts.isClaudePage(e.sender)) return;
    if (id === 'restart-for-update') {
      log.info('restarting for the update');
      opts.restart();
    }
  });
  return updater;
}

/** Claude reached claude.ai: remember this build is good (boot.js stops counting its starts). */
export function confirmBuild() {
  updater?.confirmStarted();
}

/**
 * Started fine: check now and then. This doesn't confirm the build (see confirmBuild),
 * so a broken update can still be replaced by a fixed one before it's rolled back.
 */
export function startUpdateChecks() {
  const u = updater;
  if (!u) return;
  setTimeout(() => {
    u.cleanup();
    void u.check();
  }, FIRST_CHECK_MS).unref();
  setInterval(() => void u.check(), CHECK_EVERY_MS).unref();
}

export function getUpdater(): Updater | null {
  return updater;
}
