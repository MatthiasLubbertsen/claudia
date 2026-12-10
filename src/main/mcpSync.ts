// Claudia runs Claude in its own profile so Claude's data-moving code can never
// touch the official app's folder. Local MCP servers are configured in
// claude_desktop_config.json, so that one file is kept in sync both ways between
// the official profile and Claudia's: edit it in either app and the other sees it.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { MSIX_FAMILY } from './claudeFinder.ts';

export const CONFIG_NAME = 'claude_desktop_config.json';

/** Where the official Claude keeps its config, most recently changed first. */
export function officialConfigCandidates(): string[] {
  const home = os.homedir();
  let list: string[];
  if (process.platform === 'win32') {
    const roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    list = [
      path.join(roaming, 'Claude', CONFIG_NAME),
      path.join(local, 'Claude-Data', CONFIG_NAME),
      path.join(local, 'Packages', MSIX_FAMILY, 'LocalCache', 'Roaming', 'Claude', CONFIG_NAME),
    ];
  } else if (process.platform === 'darwin') {
    list = [path.join(home, 'Library', 'Application Support', 'Claude', CONFIG_NAME)];
  } else {
    list = [path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Claude', CONFIG_NAME)];
  }
  const mtime = (f: string) => {
    try {
      return fs.statSync(f).mtimeMs;
    } catch {
      return -1;
    }
  };
  const existing = list.filter((f) => mtime(f) >= 0).sort((a, b) => mtime(b) - mtime(a));
  return existing.length ? existing : [list[0]!];
}

type Json = Record<string, unknown>;

function readJson(file: string): Json | null | 'broken' {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  try {
    const v = JSON.parse(text.replace(/^\uFEFF/, ''));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : 'broken';
  } catch {
    return 'broken'; // half-written or hand-edited with a typo: leave it alone
  }
}

/** Stable text for comparing two mcpServers sections. */
function canon(v: unknown): string {
  if (v === undefined) return '';
  const sort = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sort)
      : x && typeof x === 'object'
        ? Object.fromEntries(Object.keys(x as Json).sort().map((k) => [k, sort((x as Json)[k])]))
        : x;
  return JSON.stringify(sort(v));
}

function writeServers(file: string, current: Json | null, servers: unknown) {
  const next: Json = { ...(current ?? {}) };
  if (servers === undefined) delete next.mcpServers;
  else next.mcpServers = servers;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.claudia-${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

export type McpSync = { official: string; local: string; stop(): void };

/**
 * Note: this does write the official Claude's claude_desktop_config.json (its
 * mcpServers section only, and only when the file already exists).
 *
 * Keeps the "mcpServers" section of claude_desktop_config.json the same in the
 * official profile and Claudia's. Only that section: the rest of the file holds
 * each app's own preferences and must stay separate. Whichever side changed since
 * the last sync (remembered across restarts) is copied to the other; if both did, the
 * official side wins. The
 * official file is never created by Claudia, only updated.
 */
export function startMcpSync(officialOverride?: string, stateFile = path.join(paths.home, 'mcp-sync.json')): McpSync {
  const official = officialOverride || officialConfigCandidates()[0]!;
  const local = path.join(paths.profile, CONFIG_NAME);
  // What both sides held after the last sync, kept across restarts. Without it an edit
  // made in Claudia right before it quit (inside the 2 s poll) looks like a stale copy
  // at the next launch and the official side overwrites it.
  const loadLast = (): string | null => {
    try {
      const v = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      return v && v.official === official && typeof v.last === 'string' ? v.last : null;
    } catch {
      return null;
    }
  };
  let last: string | null = loadLast();
  const remember = (value: string) => {
    if (value === last) return;
    last = value;
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ official, last: value }) + '\n');
    } catch (e) {
      log.warn('could not save the MCP sync state:', e);
    }
  };

  const sync = (why: string) => {
    const o = readJson(official);
    const l = readJson(local);
    if (o === 'broken' || l === 'broken') return;
    const os = o?.mcpServers;
    const ls = l?.mcpServers;
    const co = canon(os);
    const cl = canon(ls);
    if (co === cl) {
      remember(co);
      return;
    }
    if (o === null) {
      remember(cl); // no official config file: nothing to sync with
      return;
    }
    try {
      if (last === null || co !== last) {
        // First sync ever, or the official side changed: official → Claudia. (Both
        // changed while apart: the official side wins, as before.)
        writeServers(local, l, os);
        remember(co);
        log.info(`MCP servers synced official → Claudia (${why})`);
      } else {
        // Only Claudia's side changed since the last sync, even if that was last session.
        writeServers(official, o, ls);
        remember(cl);
        log.info(`MCP servers synced Claudia → official (${why})`);
      }
    } catch (e) {
      log.warn('MCP config sync failed:', e);
    }
  };

  try {
    fs.mkdirSync(paths.profile, { recursive: true });
    sync('launch');
  } catch (e) {
    log.warn('MCP config sync failed at launch:', e);
  }
  const listener = () => sync('changed');
  fs.watchFile(official, { interval: 2000 }, listener);
  fs.watchFile(local, { interval: 2000 }, listener);
  return {
    official,
    local,
    stop() {
      fs.unwatchFile(official, listener);
      fs.unwatchFile(local, listener);
      sync('quit'); // an edit made within the last poll
    },
  };
}
