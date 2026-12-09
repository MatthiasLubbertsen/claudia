// Claudia runs Claude in its own profile so Claude's data-moving code can never
// touch the official app's folder. Local MCP servers are configured in
// claude_desktop_config.json, so that one file is kept in sync both ways between
// the official profile and Claudia's: edit it in either app and the other sees it.

import crypto from 'node:crypto';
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

const hash = (buf: Buffer) => crypto.createHash('sha256').update(buf).digest('hex');
const read = (f: string): Buffer | null => {
  try {
    return fs.readFileSync(f);
  } catch {
    return null;
  }
};

function writeAtomic(file: string, data: Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.claudia-${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

const isJson = (b: Buffer) => {
  try {
    JSON.parse(b.toString('utf8').replace(/^﻿/, ''));
    return true;
  } catch {
    return false;
  }
};

export type McpSync = { official: string; local: string; stop(): void };

/** Copies the newer side over the older one now, then keeps watching both. */
export function startMcpSync(officialOverride?: string): McpSync {
  const official = officialOverride || officialConfigCandidates()[0]!;
  const local = path.join(paths.profile, CONFIG_NAME);
  let last = '';

  const syncOnce = (why: string) => {
    const o = read(official);
    const l = read(local);
    const ho = o ? hash(o) : '';
    const hl = l ? hash(l) : '';
    if (ho === hl) {
      last = ho;
      return;
    }
    // Whichever side differs from what we last synced is the one that was edited.
    // On first run (nothing synced yet) the official side wins.
    let from: 'official' | 'local';
    if (!last) from = o ? 'official' : 'local';
    else if (ho !== last) from = 'official';
    else from = 'local';
    const src = from === 'official' ? o : l;
    if (!src || !isJson(src)) return; // never copy a half-written or broken file over a good one
    try {
      writeAtomic(from === 'official' ? local : official, src);
      last = hash(src);
      log.info(`MCP config synced ${from === 'official' ? 'official → Claudia' : 'Claudia → official'} (${why})`);
    } catch (e) {
      log.warn('MCP config sync failed:', e);
    }
  };

  try {
    fs.mkdirSync(paths.profile, { recursive: true });
    syncOnce('launch');
  } catch (e) {
    log.warn('MCP config sync failed at launch:', e);
  }
  const listener = () => syncOnce('changed');
  fs.watchFile(official, { interval: 2000 }, listener);
  fs.watchFile(local, { interval: 2000 }, listener);
  return {
    official,
    local,
    stop() {
      fs.unwatchFile(official, listener);
      fs.unwatchFile(local, listener);
    },
  };
}
