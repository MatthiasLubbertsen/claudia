// Finds the installed Claude Desktop: the folder holding app.asar, the official
// executable (for the fail-safe launch) and the Electron version it was built on.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths } from './paths.ts';

export type InstallKind = 'msix' | 'squirrel' | 'mac' | 'linux' | 'override';

export type ClaudeInstall = {
  kind: InstallKind;
  /** Folder that holds app.asar. */
  resources: string;
  asar: string;
  /** The official executable, used to launch plain Claude. */
  exe: string;
  /** Claude's own version, from its package.json. */
  version: string;
  /** Electron version Claude ships with, '' if it couldn't be read. */
  electron: string;
};

export const MSIX_FAMILY = 'Claude_pzs8sxrjxfjjc';

const hasAsar = (dir: string) => {
  try {
    // Inside Electron, fs sees an .asar file as a folder, so just check it's there.
    return fs.existsSync(path.join(dir, 'app.asar'));
  } catch {
    return false;
  }
};

export function compareVersions(a: string, b: string): number {
  const x = a.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  const y = b.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

function readPackageVersion(asar: string): string {
  try {
    // Electron's fs reads inside .asar archives transparently.
    return JSON.parse(fs.readFileSync(path.join(asar, 'package.json'), 'utf8')).version || '';
  } catch {
    return '';
  }
}

// ---------- Windows ----------

function regQuery(args: string[]): string {
  try {
    return execFileSync('reg.exe', ['query', ...args], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  } catch {
    return '';
  }
}

/** Every registered Claude MSIX package root for this user (newest first). */
function msixRoots(): string[] {
  const roots: string[] = [];
  const bases = [
    'HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages',
    'HKLM\\SOFTWARE\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\PackageRepository\\Packages',
  ];
  const want = process.arch === 'arm64' ? /_arm64__/i : /_x64__/i;
  for (const base of bases) {
    const keys = regQuery([base, '/f', 'Claude_', '/k'])
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /\\Claude_[^\\]+__pzs8sxrjxfjjc$/i.test(l));
    for (const key of keys) {
      const out = regQuery([key, '/v', base.startsWith('HKCU') ? 'PackageRootFolder' : 'Path']);
      const m = /REG_\w+\s+(.+)$/m.exec(out);
      const root = m?.[1]?.trim();
      if (root && (want.test(key) || !/_(x64|arm64|x86)__/i.test(key))) roots.push(root);
    }
  }
  const version = (r: string) => /Claude_([\d.]+)_/i.exec(r)?.[1] ?? '0';
  return [...new Set(roots)].sort((a, b) => compareVersions(version(b), version(a)));
}

function findMsix(): ClaudeInstall | null {
  for (const root of msixRoots()) {
    const resources = path.join(root, 'app', 'resources');
    if (!hasAsar(resources)) continue;
    const asar = path.join(resources, 'app.asar');
    return {
      kind: 'msix',
      resources,
      asar,
      exe: path.join(root, 'app', 'claude.exe'),
      version: readPackageVersion(asar),
      electron: readFileTrim(path.join(root, 'app', 'version')),
    };
  }
  return null;
}

function findSquirrel(): ClaudeInstall | null {
  const base = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'AnthropicClaude');
  let dirs: string[] = [];
  try {
    dirs = fs.readdirSync(base).filter((d) => /^app-[\d.]+$/.test(d));
  } catch {
    return null;
  }
  dirs.sort((a, b) => compareVersions(b.slice(4), a.slice(4)));
  for (const d of dirs) {
    const resources = path.join(base, d, 'resources');
    if (!hasAsar(resources)) continue;
    const asar = path.join(resources, 'app.asar');
    return {
      kind: 'squirrel',
      resources,
      asar,
      // The stub at the install root always starts the newest app-* folder.
      exe: fs.existsSync(path.join(base, 'claude.exe')) ? path.join(base, 'claude.exe') : path.join(base, d, 'claude.exe'),
      version: readPackageVersion(asar),
      electron: readFileTrim(path.join(base, d, 'version')),
    };
  }
  return null;
}

// ---------- macOS / Linux ----------

function findMac(): ClaudeInstall | null {
  for (const app of ['/Applications/Claude.app', path.join(os.homedir(), 'Applications', 'Claude.app')]) {
    const resources = path.join(app, 'Contents', 'Resources');
    if (!hasAsar(resources)) continue;
    const asar = path.join(resources, 'app.asar');
    let electron = '';
    try {
      const plist = fs.readFileSync(
        path.join(app, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Resources', 'Info.plist'),
        'utf8',
      );
      electron = /<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] ?? '';
    } catch {}
    return { kind: 'mac', resources, asar, exe: app, version: readPackageVersion(asar), electron };
  }
  return null;
}

function findLinux(): ClaudeInstall | null {
  // No official Linux build exists; these are where community repackages put it.
  for (const resources of ['/usr/lib/claude-desktop/resources', '/opt/Claude/resources', '/usr/lib/claude-desktop']) {
    if (!hasAsar(resources)) continue;
    const asar = path.join(resources, 'app.asar');
    return {
      kind: 'linux',
      resources,
      asar,
      exe: path.join(path.dirname(resources), 'claude-desktop'),
      version: readPackageVersion(asar),
      electron: readFileTrim(path.join(path.dirname(resources), 'version')),
    };
  }
  return null;
}

// ---------- shared ----------

function readFileTrim(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

function pinnedResources(): string {
  return process.env.CLAUDIA_CLAUDE_RESOURCES || readFileTrim(paths.pin);
}

function fromPinned(resources: string): ClaudeInstall | null {
  if (!hasAsar(resources)) return null;
  const asar = path.join(resources, 'app.asar');
  const appDir = path.dirname(resources);
  const exe =
    process.platform === 'win32'
      ? path.join(appDir, 'claude.exe')
      : process.platform === 'darwin'
        ? path.dirname(path.dirname(resources))
        : path.join(appDir, 'claude');
  return {
    kind: 'override',
    resources,
    asar,
    exe,
    version: readPackageVersion(asar),
    electron: readFileTrim(path.join(appDir, 'version')),
  };
}

/** Scans an Electron executable for its "Electron/x.y.z" user-agent token. */
export function scanExeForElectron(exe: string): string {
  let fd: number | undefined;
  try {
    fd = fs.openSync(exe, 'r');
    const size = fs.fstatSync(fd).size;
    const chunk = Buffer.alloc(8 * 1024 * 1024);
    const needle = Buffer.from('Electron/');
    for (let pos = 0; pos < size; pos += chunk.length - 64) {
      const n = fs.readSync(fd, chunk, 0, chunk.length, pos);
      if (n <= 0) break;
      const view = chunk.subarray(0, n);
      let i = view.indexOf(needle);
      while (i !== -1) {
        const m = /^Electron\/(\d+\.\d+\.\d+)/.exec(view.subarray(i, i + 40).toString('latin1'));
        if (m) return m[1]!;
        i = view.indexOf(needle, i + 1);
      }
    }
  } catch {
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return '';
}

export function findClaude(): ClaudeInstall | null {
  const pinned = pinnedResources();
  let found: ClaudeInstall | null = pinned ? fromPinned(pinned) : null;
  if (!found) {
    if (process.platform === 'win32') {
      const msix = findMsix();
      const squirrel = findSquirrel();
      // Both can exist while Claude moves an .exe install to MSIX; run the newer one.
      found =
        msix && squirrel ? (compareVersions(squirrel.version, msix.version) > 0 ? squirrel : msix) : (msix ?? squirrel);
    } else if (process.platform === 'darwin') {
      found = findMac();
    } else {
      found = findLinux();
    }
  }
  if (found && !found.electron && process.platform !== 'darwin' && fs.existsSync(found.exe)) {
    found.electron = scanExeForElectron(found.exe);
  }
  return found;
}
