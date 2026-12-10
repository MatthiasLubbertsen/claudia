// "Open in New Window" for claude.ai chats: a plain Claudia window showing the
// same claude.ai page with the same login (Claude's default session). Claude's
// desktop features (local MCP servers, Cowork, file access) are wired to
// Claude's own main window only, so they aren't available in these windows.

import { BrowserWindow, nativeTheme, shell } from 'electron';
import { popouts } from '../../main/popouts.ts';
import type { MainCtx, MainPlugin } from '../../shared/Plugin.ts';

const CLAUDE = 'https://claude.ai';
const windows = new Set<BrowserWindow>();

/** Path of a claude.ai chat or project, or null. Only https://claude.ai: Claude's local
 *  (app://) pages need Claude's own window to work. */
export function chatPath(link: string): string | null {
  try {
    const u = new URL(link);
    if (u.origin !== CLAUDE) return null;
    return /^\/(?:chat|project)\/[A-Za-z0-9-]{8,}\/?$/.test(u.pathname) ? u.pathname.replace(/\/$/, '') : null;
  } catch {
    return null;
  }
}

function openExternal(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') void shell.openExternal(u.toString());
  } catch {
    /* not a URL */
  }
}

export function openChatWindow(ctx: MainCtx, path: string, from?: Electron.WebContents) {
  const parent = from ? BrowserWindow.fromWebContents(from) : null;
  const [x, y] = parent ? parent.getPosition() : [undefined, undefined];
  const win = new BrowserWindow({
    width: 960,
    height: 820,
    ...(x !== undefined && y !== undefined ? { x: x + 40, y: y + 40 } : {}),
    title: 'Claude',
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#262624' : '#faf9f5',
    webPreferences: {
      // Claude's default session: same login, and Claudia's page runtime loads here too.
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  win.setMenu(null);
  windows.add(win);
  win.on('closed', () => windows.delete(win));
  const wc = win.webContents;
  popouts.add(wc);
  wc.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    try {
      if (new URL(url).origin === CLAUDE) return;
    } catch {
      /* fall through */
    }
    e.preventDefault();
    openExternal(url);
  });
  wc.on('page-title-updated', (e, title) => {
    e.preventDefault();
    win.setTitle(title || 'Claude');
  });
  void win.loadURL(CLAUDE + path).catch((err) => ctx.log('could not load', err));
  return win;
}

export default {
  id: 'OpenInNewWindow',
  ready() {
    return () => {
      // Turning the plugin off leaves open windows alone; they just stop being tracked.
      windows.clear();
    };
  },
  contextMenu(ctx, params, contents) {
    if (!ctx.isClaudePage(contents)) return [];
    const path = chatPath(params.linkURL || '');
    if (!path) return [];
    return [{ label: 'Open in New Window', click: () => openChatWindow(ctx, path, contents) }];
  },
  rpc: {
    open(ctx, [path], sender) {
      if (typeof path !== 'string') return false;
      const p = chatPath(CLAUDE + path);
      if (!p) return false;
      openChatWindow(ctx, p, sender);
      return true;
    },
  },
} satisfies MainPlugin;
