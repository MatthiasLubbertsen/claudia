// Claude's native modules (.node) and helper executables live next to its app.asar.
// For an MSIX install that folder is inside WindowsApps: other processes may read
// files there but not load code from them. So, like Slick does for MSIX Slack,
// Claudia copies app.asar.unpacked (and the helper .exe files) to its own folder
// once per Claude version and points dlopen() and child-process spawns at the copy
// (src/shared/nativeRedirect.ts).

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { redirectNatives, type NativeCopy } from '../shared/nativeRedirect.ts';

const norm = (p: string) => path.resolve(p).toLowerCase();

function mirrorId(claude: ClaudeInstall): string {
  const hash = crypto.createHash('sha256').update(norm(claude.resources)).digest('hex').slice(0, 10);
  return `${claude.version || 'unknown'}-${hash}`;
}

function prune(root: string, keep: string) {
  for (const name of safeReaddir(root)) {
    if (name === keep) continue;
    try {
      fs.rmSync(path.join(root, name), { recursive: true, force: true });
    } catch {
      // Another running Claudia may hold it; the next launch retries.
    }
  }
}

function safeReaddir(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * Must run before Claude's code is required. Returns the copy, which applyPatches()
 * passes on to Claude's helper processes, or null when Claude's own files load fine.
 */
export function prepareNatives(claude: ClaudeInstall): NativeCopy | null {
  if (process.platform !== 'win32' || claude.kind !== 'msix') return null;
  const unpacked = path.join(claude.resources, 'app.asar.unpacked');
  const root = paths.natives;
  const id = mirrorId(claude);
  const mirror = path.join(root, id);
  if (!fs.existsSync(path.join(mirror, '.complete'))) {
    const staging = `${mirror}.tmp-${process.pid}`;
    fs.rmSync(staging, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    if (fs.existsSync(unpacked)) fs.cpSync(unpacked, path.join(staging, 'app.asar.unpacked'), { recursive: true });
    for (const name of safeReaddir(claude.resources)) {
      if (/\.(exe|dll)$/i.test(name)) fs.copyFileSync(path.join(claude.resources, name), path.join(staging, name));
    }
    fs.writeFileSync(path.join(staging, '.complete'), '');
    fs.rmSync(mirror, { recursive: true, force: true });
    fs.renameSync(staging, mirror);
    prune(root, id);
    log.info('mirrored Claude native modules to', mirror);
  }

  const copy: NativeCopy = { resources: claude.resources, mirror };
  redirectNatives(copy);
  return copy;
}
