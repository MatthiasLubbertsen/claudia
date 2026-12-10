// The "Claudia Settings" window: a small local page (never claude.ai) in its own
// session, talking to main over claudia-ui:* IPC.

import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import { iconTiles, importCustomIcon, refreshAppIcon, removeCustomIcon, type ImportResult } from './appIcon.ts';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { configFor, pluginHost } from './pluginHost.ts';
import { claimClaudeLinks, releaseClaudeLinks } from './protocolOwner.ts';
import { settingsStore } from './settingsStore.ts';
import { loadThemes } from './themesStore.ts';
import type { Updater } from './updater.ts';
import { CHANNELS, type Channel } from '../shared/updates.ts';

let win: BrowserWindow | null = null;

/** A few colors for the theme picker (the dark palette for themes that have both). */
function swatches(theme: Record<string, unknown>): string[] {
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
  const pal = obj(theme.palette) ?? obj(obj(theme.dark)?.palette) ?? obj(obj(theme.light)?.palette);
  if (!pal) return [];
  return ['background', 'sidebar', 'surface', 'text', 'accent'].map((k) => pal[k]).filter((c): c is string => typeof c === 'string');
}

export type SettingsWindowOptions = {
  appDir: string;
  claude: ClaudeInstall;
  claudiaVersion: string;
  safeMode: boolean;
  updater: Updater;
  actions: { reloadPages(): void; restart(safe?: boolean): void; openOfficial(): void };
};

export function setupSettingsWindow(opts: SettingsWindowOptions) {
  const fromUi = (e: Electron.IpcMainInvokeEvent) => !!win && !win.isDestroyed() && e.sender === win.webContents;

  const readState = () => {
    let lastFailSafe: unknown = null;
    try {
      lastFailSafe = JSON.parse(fs.readFileSync(paths.state, 'utf8')).lastFailSafe ?? null;
    } catch {}
    return lastFailSafe;
  };

  ipcMain.handle('claudia-ui:get', (e) => {
    if (!fromUi(e)) return null;
    return {
      settings: settingsStore.get(),
      metas: pluginHost.metas().map((m) => ({ ...m, hasMain: pluginHost.hasMain(m.id) })),
      themes: loadThemes().map((t) => ({
        id: t.id,
        source: t.source,
        name: String(t.theme.name ?? t.id),
        description: String(t.theme.description ?? ''),
        swatches: swatches(t.theme),
      })),
      info: {
        claudiaVersion: opts.claudiaVersion,
        claudeVersion: opts.claude.version,
        claudeKind: opts.claude.kind,
        claudePath: opts.claude.resources,
        electron: process.versions.electron,
        platform: process.platform,
        safeMode: opts.safeMode,
        home: paths.home,
        lastFailSafe: readState(),
      },
    };
  });

  ipcMain.handle('claudia-ui:set-plugin', (e, id: unknown, key: unknown, value: unknown) => {
    if (!fromUi(e) || typeof id !== 'string' || typeof key !== 'string') return false;
    const meta = pluginHost.metas().find((m) => m.id === id);
    if (!meta || (key !== 'enabled' && !Object.hasOwn(meta.settings, key))) return false;
    settingsStore.setPlugin(id, key, value);
    return true;
  });

  ipcMain.handle('claudia-ui:pick-file', async (e, accept: unknown) => {
    if (!fromUi(e) || !win) return null;
    const exts = Array.isArray(accept) ? accept.filter((x): x is string => typeof x === 'string').map((x) => x.replace(/^\./, '')) : [];
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: exts.length ? [{ name: 'Files', extensions: exts }] : [],
    });
    return r.canceled ? null : (r.filePaths[0] ?? null);
  });

  // The App Icon page. Choosing a tile is a plain setting of the AppIcon plugin.
  ipcMain.handle('claudia-ui:app-icon', async (e, action: unknown, arg: unknown) => {
    if (!fromUi(e)) return null;
    switch (action) {
      case 'tiles':
        return iconTiles(arg === 'light' || arg === 'dark' ? arg : 'system');
      case 'import': {
        if (!win) return 'failed';
        const r = await dialog.showOpenDialog(win, {
          title: 'Choose a picture for Claudia’s icon',
          properties: ['openFile'],
          filters: [{ name: 'Pictures', extensions: process.platform === 'win32' ? ['png', 'jpg', 'jpeg', 'ico'] : ['png', 'jpg', 'jpeg'] }],
        });
        const file = r.canceled ? undefined : r.filePaths[0];
        if (!file) return 'cancelled' satisfies ImportResult;
        const result = importCustomIcon(file);
        if (result === 'saved') {
          refreshAppIcon();
          settingsStore.setPlugin('AppIcon', 'icon', 'custom');
          settingsStore.setPlugin('AppIcon', 'enabled', true);
        }
        return result;
      }
      case 'remove': {
        const ok = removeCustomIcon();
        if (ok && configFor('AppIcon').icon === 'custom') settingsStore.setPlugin('AppIcon', 'icon', 'claudia');
        refreshAppIcon();
        return ok;
      }
      default:
        return null;
    }
  });

  ipcMain.handle('claudia-ui:set-loader', (e, key: unknown, value: unknown) => {
    if (!fromUi(e)) return false;
    if (key === 'ownClaudeLinks' && typeof value === 'boolean') {
      const ok = value ? claimClaudeLinks() : releaseClaudeLinks(opts.claude);
      if (ok) settingsStore.update((d) => void (d.loader.ownClaudeLinks = value));
      return ok;
    }
    return false;
  });

  ipcMain.handle('claudia-ui:action', async (e, name: unknown) => {
    if (!fromUi(e)) return false;
    switch (name) {
      case 'open-themes-folder':
        fs.mkdirSync(paths.userThemes, { recursive: true });
        return (await shell.openPath(paths.userThemes)) === '';
      case 'open-logs':
        fs.mkdirSync(paths.logs, { recursive: true });
        return (await shell.openPath(paths.logs)) === '';
      case 'open-home':
        return (await shell.openPath(paths.home)) === '';
      case 'reload-pages':
        opts.actions.reloadPages();
        return true;
      case 'restart':
        opts.actions.restart(false);
        return true;
      case 'restart-safe':
        opts.actions.restart(true);
        return true;
      case 'open-official':
        opts.actions.openOfficial();
        return true;
      default:
        return false;
    }
  });

  settingsStore.onChange((next) => {
    if (win && !win.isDestroyed()) win.webContents.send('claudia-ui:changed', next);
  });

  const updater = opts.updater;
  ipcMain.handle('claudia-ui:updates', (e) => (fromUi(e) ? updater.status() : null));
  ipcMain.handle('claudia-ui:update', async (e, action: unknown, arg: unknown) => {
    if (!fromUi(e)) return null;
    switch (action) {
      case 'check':
        void updater.check();
        return true;
      case 'install':
        void updater.check({ install: true });
        return true;
      case 'auto':
        if (typeof arg !== 'boolean') return false;
        updater.setAuto(arg);
        return true;
      case 'switch': {
        const a = arg && typeof arg === 'object' ? (arg as { channel?: unknown; pr?: unknown; sha?: unknown }) : {};
        if (!CHANNELS.includes(a.channel as Channel)) return false;
        const pr = typeof a.pr === 'number' && Number.isInteger(a.pr) && a.pr > 0 ? a.pr : 0;
        if (a.channel === 'pr' && !pr) return false;
        log.info(`updates: switching to ${a.channel}${pr ? ` #${pr}` : ''} (from Settings)`);
        const sha = typeof a.sha === 'string' ? a.sha : undefined;
        if (a.channel === 'pr' && !sha) return false;
        void updater.switchTo({ channel: a.channel as Channel, pr, sha });
        return true;
      }
      case 'approve':
        if (typeof arg !== 'string') return false;
        return updater.approve(arg);
      case 'lookup-pr': {
        if (typeof arg !== 'number' || !Number.isInteger(arg) || arg <= 0) return { error: 'Type a pull request number.' };
        try {
          const p = await updater.lookupPull(arg);
          return p ?? { error: `There's no pull request #${arg}.` };
        } catch (err) {
          return { error: err instanceof Error ? err.message : String(err) };
        }
      }
      case 'restart':
        opts.actions.restart(false);
        return true;
      default:
        return false;
    }
  });
  updater.onStatus((s) => {
    if (win && !win.isDestroyed()) win.webContents.send('claudia-ui:updates-changed', s);
  });
}

export function openSettingsWindow(appDir: string) {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 860,
    height: 680,
    minWidth: 560,
    minHeight: 420,
    title: 'Claudia Settings',
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1e1d' : '#faf9f5',
    webPreferences: {
      partition: 'claudia-settings',
      preload: path.join(appDir, 'settingsPreload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.setMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (ev) => ev.preventDefault());
  win.loadFile(path.join(appDir, 'settings.html')).catch((e) => log.error('settings window failed to load:', e));
  win.on('closed', () => {
    win = null;
  });
}
