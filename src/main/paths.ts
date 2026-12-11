import os from 'node:os';
import path from 'node:path';

/** Claudia's own folder: settings, logs, plugin data and Claude's profile while modded. */
export function claudiaHome(): string {
  if (process.env.CLAUDIA_HOME) return path.resolve(process.env.CLAUDIA_HOME);
  switch (process.platform) {
    case 'win32':
      return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Claudia');
    case 'darwin':
      return path.join(os.homedir(), 'Library', 'Application Support', 'Claudia');
    default:
      return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Claudia');
  }
}

export const paths = {
  get home() {
    return claudiaHome();
  },
  /** Claude's userData while it runs inside Claudia. Never the official app's folder. */
  get profile() {
    return path.join(claudiaHome(), 'profile');
  },
  get settings() {
    return path.join(claudiaHome(), 'settings.json');
  },
  get state() {
    return path.join(claudiaHome(), 'state.json');
  },
  get logs() {
    return path.join(claudiaHome(), 'logs');
  },
  get pluginData() {
    return path.join(claudiaHome(), 'plugin-data');
  },
  get userThemes() {
    return path.join(claudiaHome(), 'themes');
  },
  /** User plugins: one folder each, with plugin.json and index.js. */
  get userPlugins() {
    return path.join(claudiaHome(), 'plugins');
  },
  get natives() {
    return path.join(claudiaHome(), 'native');
  },
  /**
   * Downloaded Claudia builds (see src/shared/updates.ts). Next to Claudia.exe on
   * Windows, so uninstalling removes them and Repair keeps them.
   */
  get versions() {
    if (process.env.CLAUDIA_VERSIONS_DIR) return path.resolve(process.env.CLAUDIA_VERSIONS_DIR);
    if (process.platform === 'win32') return path.join(path.dirname(process.execPath), 'versions');
    return path.join(claudiaHome(), 'versions');
  },
  /** Exists while a background repair runs (install.ps1 removes it when done). */
  get repairRunning() {
    return path.join(claudiaHome(), 'repair-running.json');
  },
  /** Result of the last background repair (install.ps1 -Background). */
  get repairResult() {
    return path.join(claudiaHome(), 'repair-result.json');
  },
  /** Optional: a folder holding app.asar, to pin which Claude Claudia runs. */
  get pin() {
    return path.join(claudiaHome(), 'claude-resources-path.txt');
  },
};

/** True when p is inside dir (or is dir). Case-insensitive on Windows. */
export function isInside(p: string, dir: string): boolean {
  const norm = (x: string) => {
    const r = path.resolve(x);
    return process.platform === 'win32' ? r.toLowerCase() : r;
  };
  const a = norm(p);
  const b = norm(dir);
  return a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep);
}
