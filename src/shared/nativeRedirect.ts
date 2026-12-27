// Points native modules (.node) and helper executables inside Claude's resources folder
// at Claudia's copy of them (see src/main/natives.ts for why there is a copy). Used in the
// main process, and by src/helper in each helper process Claude starts.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export type NativeCopy = {
  /** Claude's own resources folder. */
  resources: string;
  /** Claudia's copy, with the same layout. */
  mirror: string;
};

/**
 * Where `file` lives below `root`, or null when it is not in there. Node hands
 * dlopen() a path with a \\?\ prefix on Windows, so drop that before measuring.
 */
export function pathInside(root: string, file: string, p: path.PlatformPath = path): string | null {
  const plain = p.resolve(file.replace(/^\\\\\?\\(?!UNC\\)/i, ''));
  const base = p.resolve(root) + p.sep;
  return plain.toLowerCase().startsWith(base.toLowerCase()) ? plain.slice(base.length) : null;
}

/** Changes this process only: child processes and helpers need it done in them too. */
export function redirectNatives({ resources, mirror }: NativeCopy): void {
  const map = (file: string): string => {
    if (typeof file !== 'string') return file;
    const relative = pathInside(resources, file);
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

type Fork = (modulePath: string, ...rest: any[]) => unknown;

/**
 * utilityProcess.fork() for Claude: its helpers start through helper.js, which redirects
 * natives and then runs the real file. Anything outside Claude's folder starts as is.
 */
export function forkThroughHelper(fork: Fork, helper: string, copy: NativeCopy): Fork {
  return (modulePath, ...rest) => {
    if (typeof modulePath !== 'string' || pathInside(copy.resources, modulePath) === null) return fork(modulePath, ...rest);
    // Electron takes fork(path, args?, options?) and fork(path, options).
    const [first, second] = rest;
    const args: string[] = Array.isArray(first) ? first : [];
    const options = Array.isArray(first) || first == null ? second : first;
    return fork(helper, [JSON.stringify(copy), modulePath, ...args], options);
  };
}
