// Claude's native modules (.node) and helper executables live next to its app.asar.
// For an MSIX install that folder is inside WindowsApps: other processes may read
// files there but not load code from them. So, like Slick does for MSIX Slack,
// Claudia copies app.asar.unpacked (and the helper .exe files) to its own folder
// once per Claude version and points dlopen() and child-process spawns at the copy.

import childProcess from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';

const norm = (p: string) => path.resolve(p).toLowerCase();

/**
 * Where `file` lives below `root`, or null when it is not in there. Node hands
 * dlopen() a namespaced path (\\\\?\\C:\\...), so drop that prefix before measuring.
 */
export function pathInside(root: string, file: string, p: path.PlatformPath = path): string | null {
  const plain = p.resolve(file.replace(/^\\\\\?\\(?!UNC\\)/i, ''));
  const base = p.resolve(root) + p.sep;
  return plain.toLowerCase().startsWith(base.toLowerCase()) ? plain.slice(base.length) : null;
}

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

/** Must run before Claude's code is required. */
export function prepareNatives(claude: ClaudeInstall): void {
  if (process.platform !== 'win32' || claude.kind !== 'msix') return;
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

  const map = (file: string): string => {
    if (typeof file !== 'string') return file;
    const relative = pathInside(claude.resources, file);
    if (relative === null) return file;
    const candidate = path.join(mirror, relative);
    return fs.existsSync(candidate) ? candidate : file;
  };

  const dlopen = process.dlopen;
  process.dlopen = function claudiaDlopen(this: unknown, module: object, filename: string, flags?: number) {
    const mapped = map(filename);
    return flags === undefined ? dlopen.call(this, module, mapped) : dlopen.call(this, module, mapped, flags);
  } as typeof process.dlopen;

  // Helper executables (built-in GitHub MCP, SSH helpers) are spawned by path.
  const cp = childProcess as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const fn of ['spawn', 'spawnSync', 'execFile', 'execFileSync']) {
    const orig = cp[fn]!;
    cp[fn] = function (this: unknown, file: unknown, ...rest: unknown[]) {
      return orig.call(this, typeof file === 'string' ? map(file) : file, ...rest);
    };
  }
}
