// Puts Claudia's preload into claude.ai pages (next to Claude's own, never
// instead of it), serves claudia:// assets and answers the page's IPC.

import { popouts } from './popouts.ts';
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain, net, protocol, session } from 'electron';
import { pathToFileURL } from 'node:url';
import { log } from './log.ts';
import { configFor, pluginHost, pluginStorage } from './pluginHost.ts';
import { settingsStore } from './settingsStore.ts';
import { loadThemes } from './themesStore.ts';

export const SCHEME = 'claudia';

/** Origins whose main frame gets Claudia. claude.ai only, plus Claude's bundled copy of it. */
export function allowedOrigin(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol === 'https:' && u.hostname === 'claude.ai') return true;
  // Claude's offline/third-party mode serves the same web app from its own asar.
  if (u.protocol === 'app:' && u.hostname === 'localhost') return true;
  const extra = process.env.CLAUDIA_EXTRA_ORIGIN;
  return !!extra && u.origin === extra;
}

/** Before app-ready. */
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true, stream: true },
    },
  ]);
}

const userFiles = new Map<string, string>();
/** Lets the page load one specific local file (a font the user picked) by URL. */
export function shareUserFile(file: string): string {
  const key = Buffer.from(path.resolve(file)).toString('base64url').slice(-40) + path.extname(file).toLowerCase();
  userFiles.set(key, path.resolve(file));
  return `${SCHEME}://user/${encodeURIComponent(key)}`;
}

export function assetUrl(rel: string): string {
  return `${SCHEME}://app/${rel.split('/').map(encodeURIComponent).join('/')}`;
}

function serve(appDir: string) {
  const assets = path.join(appDir, 'assets');
  protocol.handle(SCHEME, (req) => {
    const u = new URL(req.url);
    let file: string | undefined;
    if (u.hostname === 'app') {
      file = path.join(assets, decodeURIComponent(u.pathname));
      if (!file.startsWith(assets + path.sep)) file = undefined;
    } else if (u.hostname === 'user') {
      file = userFiles.get(decodeURIComponent(u.pathname.slice(1)));
    }
    if (!file || !fs.existsSync(file)) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

type BootPayload = {
  code: string;
  data: {
    settings: unknown;
    metas: unknown;
    themes: unknown;
    platform: NodeJS.Platform;
    claudeVersion: string;
    claudiaVersion: string;
    safeMode: boolean;
    assetBase: string;
    popout: boolean;
  };
};

/** After app-ready. */
export function setupSession(opts: {
  appDir: string;
  claudeVersion: string;
  claudiaVersion: string;
  safeMode: boolean;
  openSettings: () => void;
  onPageBoot: (contents: Electron.WebContents) => void;
}) {
  serve(opts.appDir);
  const preload = path.join(opts.appDir, 'preload.js');
  const ses = session.defaultSession;
  ses.registerPreloadScript({ type: 'frame', id: 'claudia', filePath: preload });

  let cachedCode = '';
  const rendererCode = () => {
    if (!cachedCode || process.env.CLAUDIA_DEV === '1') {
      cachedCode = fs.readFileSync(path.join(opts.appDir, 'renderer.js'), 'utf8');
    }
    return cachedCode;
  };

  const fromClaudePage = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => {
    const frame = e.senderFrame;
    if (!frame || frame !== e.sender.mainFrame || !allowedOrigin(frame.url)) return false;
    // An error page keeps the URL it failed to load but has an opaque origin.
    const origin = (frame as { origin?: unknown }).origin;
    return typeof origin !== 'string' || (origin !== 'null' && allowedOrigin(origin));
  };

  // Note: the first assignment to returnValue is the reply; assign exactly once.
  ipcMain.on('claudia:boot', (e) => {
    if (!fromClaudePage(e)) {
      e.returnValue = null;
      return;
    }
    try {
      const payload: BootPayload = {
        code: rendererCode(),
        data: {
          settings: settingsStore.get(),
          metas: pluginHost.metas().map((m) => ({ ...m, hasMain: pluginHost.hasMain(m.id) })),
          themes: loadThemes(),
          platform: process.platform,
          claudeVersion: opts.claudeVersion,
          claudiaVersion: opts.claudiaVersion,
          safeMode: opts.safeMode,
          assetBase: `${SCHEME}://app/`, popout: popouts.has(e.sender),
        },
      };
      pluginHost.addPage(e.sender);
      opts.onPageBoot(e.sender);
      e.returnValue = payload;
    } catch (err) {
      log.error('boot payload failed:', err);
      e.returnValue = null;
    }
  });

  ipcMain.handle('claudia:rpc', async (e, id: unknown, method: unknown, args: unknown) => {
    if (!fromClaudePage(e) || typeof id !== 'string' || typeof method !== 'string') throw new Error('refused');
    return pluginHost.rpc(id, method, Array.isArray(args) ? args : [], e.sender);
  });

  ipcMain.handle('claudia:storage-get', (e, id: unknown, key: unknown) => {
    if (!fromClaudePage(e) || typeof id !== 'string' || typeof key !== 'string') return undefined;
    return pluginStorage.get(id, key);
  });
  ipcMain.handle('claudia:storage-set', (e, id: unknown, key: unknown, value: unknown) => {
    if (!fromClaudePage(e) || typeof id !== 'string' || typeof key !== 'string') return false;
    return pluginStorage.set(id, key, value);
  });

  ipcMain.handle('claudia:setting-set', (e, id: unknown, key: unknown, value: unknown) => {
    if (!fromClaudePage(e) || typeof id !== 'string' || typeof key !== 'string') return;
    const meta = pluginHost.metas().find((m) => m.id === id);
    // Pages may change their own plugin's declared settings, not turn plugins on or off.
    if (!meta || !Object.hasOwn(meta.settings, key)) return;
    settingsStore.setPlugin(id, key, value);
  });

  ipcMain.on('claudia:open-settings', (e) => {
    if (fromClaudePage(e)) opts.openSettings();
  });

  ipcMain.on('claudia:log', (e, level: unknown, text: unknown) => {
    if (!fromClaudePage(e)) return;
    const line = `[page] ${String(text).slice(0, 2000)}`;
    if (level === 'error') log.error(line);
    else if (level === 'warn') log.warn(line);
    else log.info(line);
  });

  ipcMain.handle('claudia:user-file', (e, id: unknown, key: unknown) => {
    // A plugin's 'file' setting (e.g. a font) → URL the page can load.
    if (!fromClaudePage(e) || typeof id !== 'string' || typeof key !== 'string') return null;
    const meta = pluginHost.metas().find((m) => m.id === id);
    if (meta?.settings[key]?.type !== 'file') return null;
    const file = configFor(id)[key];
    return typeof file === 'string' && file && fs.existsSync(file) ? shareUserFile(file) : null;
  });
}
