// Runs before Claude's app.asar is required. Every require('electron') inside
// Claude then gets a proxy with a few things swapped out, the same trick Slick
// uses (src/desktop/patch.ts there). What's swapped and why:
//  - autoUpdater/crashReporter: Claude must never try to update or report from
//    inside Claudia. The official app updates itself whenever it runs.
//  - app: Claude sees its own asar path and version, its data stays in Claudia's
//    profile (never the official app's folder), and claude:// links only get
//    registered to Claudia when the user chose that at install time.
//  - utilityProcess: Claude's helper processes get the native module redirect too.
//  - menus: a "Claudia" submenu in the app menu, extra items in link menus.
//  - nativeImage/Tray: so Claude's tray icon can show the App Icon (src/main/appIcon.ts).

import { EventEmitter } from 'node:events';
import Module from 'node:module';
import path from 'node:path';
import electron, { app, Menu, MenuItem } from 'electron';
import { trayOverrides } from './appIcon.ts';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';
import { isInside, paths } from './paths.ts';
import { forkThroughHelper, type NativeCopy } from '../shared/nativeRedirect.ts';

export const CLAUDIA_AUMID = 'Claudia.Claudia';

type AnyFn = (...args: any[]) => any;
const electronCjs = electron as unknown as Record<string, any>;
const overrides: Record<string, unknown> = {};

// Merge registerSchemesAsPrivileged calls: Electron keeps only the last call, so
// without this Claude's own call would drop the claudia:// scheme (Slick does the same).
function installSchemeMerger() {
  const proto = electronCjs.protocol as { registerSchemesAsPrivileged(s: Electron.CustomScheme[]): void };
  const reg = proto.registerSchemesAsPrivileged.bind(proto);
  const map = new Map<string, Electron.CustomScheme>();
  proto.registerSchemesAsPrivileged = (list: Electron.CustomScheme[] = []) => {
    for (const s of list) {
      if (!s?.scheme) continue;
      map.set(s.scheme, { scheme: s.scheme, privileges: { ...map.get(s.scheme)?.privileges, ...s.privileges } });
    }
    reg([...map.values()]);
  };
}

class NoopAutoUpdater extends EventEmitter {
  setFeedURL() {}
  getFeedURL() {
    return '';
  }
  checkForUpdates() {
    this.emit('checking-for-update');
    process.nextTick(() => this.emit('update-not-available'));
  }
  quitAndInstall() {
    app.quit();
  }
}

const noopCrashReporter = {
  start() {},
  getLastCrashReport: () => null,
  getUploadedReports: () => [],
  getUploadToServer: () => false,
  setUploadToServer() {},
  addExtraParameter() {},
  removeExtraParameter() {},
  getParameters: () => ({}),
};

/** Maps a userData/logs folder Claude asks for onto one inside Claudia's home. */
export function redirectedPath(name: string, requested: string): string {
  if (isInside(requested, paths.home)) return requested;
  if (name === 'userData') {
    const base = path.basename(requested);
    // "Claude" is the normal profile; others (Claude-3p, ...) keep their own folder.
    if (/^claude$/i.test(base)) return paths.profile;
    const suffix = base.replace(/^claude/i, '').replace(/[^\w.-]+/g, '_') || 'other';
    return path.join(paths.home, `profile${suffix.startsWith('-') ? suffix : `-${suffix}`}`);
  }
  if (name === 'logs') return path.join(paths.logs, 'claude');
  if (name === 'crashDumps') return path.join(paths.profile, 'Crashpad');
  if (name === 'sessionData') return redirectedPath('userData', requested);
  return requested;
}

export type MenuHandlers = {
  openSettings(): void;
  reload(): void;
  toggleDevTools(): void;
  openOfficial(): void;
  openLogs(): void;
  safeMode(): void;
};

export type ContextMenuHook = (params: Electron.ContextMenuParams, contents: Electron.WebContents) => Electron.MenuItemConstructorOptions[];

let handlers: MenuHandlers | null = null;
const contextHooks: ContextMenuHook[] = [];

export function setMenuHandlers(h: MenuHandlers) {
  handlers = h;
}
export function addContextMenuHook(hook: ContextMenuHook): () => void {
  contextHooks.push(hook);
  return () => {
    const i = contextHooks.indexOf(hook);
    if (i >= 0) contextHooks.splice(i, 1);
  };
}

function claudiaMenu(): Electron.MenuItemConstructorOptions {
  return {
    label: 'Claudia',
    submenu: [
      { label: 'Claudia Settings…', accelerator: 'CmdOrCtrl+Shift+,', click: () => handlers?.openSettings() },
      { type: 'separator' },
      { label: 'Reload Page', click: () => handlers?.reload() },
      { label: 'Toggle Developer Tools', accelerator: 'CmdOrCtrl+Alt+I', click: () => handlers?.toggleDevTools() },
      { label: 'Open Claudia Logs', click: () => handlers?.openLogs() },
      { type: 'separator' },
      { label: 'Restart Without Plugins', click: () => handlers?.safeMode() },
      { label: 'Open Official Claude (updates it)', click: () => handlers?.openOfficial() },
    ],
  };
}

type AnyItem = Electron.MenuItem | Electron.MenuItemConstructorOptions;
const plain = (item: AnyItem) => (item.label ?? '').replace(/&/g, '').trim().toLowerCase();
const isHelp = (item: AnyItem) => item.role === 'help' || plain(item) === 'help';
const isAppMenu = (items: AnyItem[]) =>
  items.some((i) => plain(i) === 'file' || i.role === 'fileMenu' || i.role === 'appMenu') && items.some(isHelp);

function withClaudiaMenu(menu: Electron.Menu): Electron.Menu {
  const items = menu.items;
  if (!isAppMenu(items) || items.some((i) => i.label === 'Claudia')) return menu;
  const helpIndex = items.findIndex(isHelp);
  menu.insert(helpIndex === -1 ? items.length : helpIndex, new MenuItem(claudiaMenu()));
  return menu;
}

/** Last right-click, per webContents; Claude builds its own menu from the same event. */
const lastContext = new WeakMap<Electron.WebContents, { params: Electron.ContextMenuParams; at: number }>();
let lastContextContents: Electron.WebContents | null = null;
let lastPopupAt = 0;

function contextItemsFor(): Electron.MenuItemConstructorOptions[] {
  const contents = lastContextContents;
  if (!contents || contents.isDestroyed()) return [];
  const entry = lastContext.get(contents);
  if (!entry || Date.now() - entry.at > 2000) return [];
  const out: Electron.MenuItemConstructorOptions[] = [];
  for (const hook of contextHooks) {
    try {
      out.push(...hook(entry.params, contents));
    } catch (e) {
      log.warn('context menu hook failed:', e);
    }
  }
  return out;
}

export function applyPatches(claude: ClaudeInstall, opts: { natives: NativeCopy | null; ownClaudeLinks: () => boolean }) {
  installSchemeMerger();

  overrides.autoUpdater = new NoopAutoUpdater();
  overrides.crashReporter = noopCrashReporter;
  Object.assign(overrides, trayOverrides());
  if (opts.natives) {
    const { utilityProcess } = electron;
    const fork = forkThroughHelper(utilityProcess.fork.bind(utilityProcess), path.join(__dirname, 'helper.js'), opts.natives);
    overrides.utilityProcess = { fork };
  }

  // Claude must believe it runs from its own bundle, or it can't find its assets.
  Object.defineProperty(process, 'resourcesPath', { configurable: true, value: claude.resources });
  app.setName('Claude');
  // getVersion() is overridden below for Claude's code, but the user agent and
  // anything that asks Electron directly would still say Claudia's version.
  // claude.ai reads the desktop version, so set the real one natively too.
  const setVersion = (app as unknown as { setVersion?: (v: string) => void }).setVersion;
  if (typeof setVersion === 'function' && claude.version) setVersion.call(app, claude.version);

  const appOverrides: Record<string, unknown> = {
    isPackaged: true,
    getAppPath: () => claude.asar,
    getVersion: () => claude.version,
    setPath: (name: string, value: string) => {
      const to = redirectedPath(name, value);
      if (to !== value) log.info(`kept ${name} inside Claudia: ${value} → ${to}`);
      return app.setPath(name as any, to);
    },
    setAppLogsPath: (p?: string) => app.setAppLogsPath(p ? redirectedPath('logs', p) : path.join(paths.logs, 'claude')),
    setAppUserModelId: (id: string) => {
      if (id !== CLAUDIA_AUMID) log.info('kept Claudia app id instead of', id);
      return app.setAppUserModelId(CLAUDIA_AUMID);
    },
    setAsDefaultProtocolClient: (scheme: string, ...rest: unknown[]) => {
      if (scheme === 'claude' && !opts.ownClaudeLinks()) return false;
      return (app.setAsDefaultProtocolClient as AnyFn)(scheme, ...rest);
    },
    removeAsDefaultProtocolClient: (scheme: string, ...rest: unknown[]) => {
      // The installer owns this registration; don't let Claude undo it.
      if (scheme === 'claude' && opts.ownClaudeLinks()) return true;
      return (app.removeAsDefaultProtocolClient as AnyFn)(scheme, ...rest);
    },
  };
  overrides.app = new Proxy(app, {
    get(target, prop: string | symbol) {
      if (typeof prop === 'string' && prop in appOverrides) return appOverrides[prop];
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value, target);
    },
  });

  const proxy = new Proxy(electronCjs, {
    get(target, prop: string) {
      return prop in overrides ? overrides[prop] : target[prop];
    },
  });
  const M = Module as unknown as { _load: AnyFn };
  const origLoad = M._load;
  M._load = function (request: string, ...args: unknown[]) {
    if (request === 'electron' || request === 'electron/main') return proxy;
    return origLoad.call(this, request, ...args);
  };

  // App menu: Claude sets it app-wide and per window (with the bar hidden on
  // Windows, where its title-bar button pops it up).
  const origSetApplicationMenu = Menu.setApplicationMenu.bind(Menu);
  Menu.setApplicationMenu = (menu: Electron.Menu | null) => origSetApplicationMenu(menu ? withClaudiaMenu(menu) : menu);
  const BW = electronCjs.BrowserWindow as typeof Electron.BrowserWindow;
  const origSetMenu = BW.prototype.setMenu;
  BW.prototype.setMenu = function (this: Electron.BrowserWindow, menu: Electron.Menu | null) {
    return origSetMenu.call(this, menu ? withClaudiaMenu(menu) : menu);
  };

  app.on('web-contents-created', (_e, contents) => {
    contents.on('context-menu', (_ev, params) => {
      const at = Date.now();
      lastContext.set(contents, { params, at });
      lastContextContents = contents;
      // Claude shows no menu for some right-clicks (plain text, some links).
      // If plugins have items for this one, show a menu of just those.
      setTimeout(() => {
        if (lastPopupAt >= at || contents.isDestroyed()) return;
        const extra = contextItemsFor();
        if (!extra.length) return;
        const menu = Menu.buildFromTemplate(extra);
        (menu as any).__claudiaExtended = true;
        const win = electronCjs.BrowserWindow.fromWebContents(contents) ?? undefined;
        menu.popup(win ? { window: win } : {});
      }, 350);
    });
  });

  const origPopup = Menu.prototype.popup;
  Menu.prototype.popup = function (this: Electron.Menu, options?: Electron.PopupOptions) {
    lastPopupAt = Date.now();
    try {
      if (isAppMenu(this.items)) withClaudiaMenu(this);
      else if (!(this as any).__claudiaExtended) {
        const extra = contextItemsFor();
        if (extra.length) {
          (this as any).__claudiaExtended = true;
          // Put ours right under Claude's own link items.
          const at = this.items.findIndex((i) => /copy link/i.test(plain(i)));
          const pos = at >= 0 ? at + 1 : this.items.length;
          const items = [new MenuItem({ type: 'separator' }), ...extra.map((o) => new MenuItem(o))];
          items.forEach((item, i) => this.insert(pos + i, item));
        }
      }
    } catch (e) {
      log.warn('menu patch failed:', e);
    }
    return origPopup.call(this, options);
  };
}
