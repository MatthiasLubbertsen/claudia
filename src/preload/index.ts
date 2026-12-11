// Claudia's preload. Runs next to Claude's own preload in every frame of the
// default session, sandboxed. It only acts in the main frame of claude.ai: asks
// main for the runtime and starts it in the page (CSP doesn't apply to
// executeJavaScript), and hands that runtime a small bridge exactly once.
// The bridge carries plugin calls and settings; nothing about auth or cookies.

import { contextBridge, ipcRenderer, webFrame } from 'electron';

const UI_CALLS = new Set(['get', 'set-plugin', 'set-loader', 'pick-file', 'app-icon', 'action', 'updates', 'update']);

type Boot = { code: string; data: unknown } | null;

function start() {
  if (window.top !== window) return;
  // Only real pages; skips error pages and about:blank without a round trip.
  if (location.protocol !== 'https:' && location.protocol !== 'app:' && location.protocol !== 'http:') return;
  let boot: Boot = null;
  try {
    boot = ipcRenderer.sendSync('claudia:boot') as Boot;
  } catch (e) {
    ipcRenderer.send('claudia:log', 'warn', `boot failed: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  if (!boot?.code) {
    if (boot !== null) ipcRenderer.send('claudia:log', 'warn', 'boot payload without code');
    return;
  }

  const listeners = new Set<(message: unknown) => void>();
  ipcRenderer.on('claudia:event', (_e, message) => {
    for (const l of listeners) {
      try {
        l(message);
      } catch {}
    }
  });

  const bridge = {
    data: boot.data,
    rpc: (id: string, method: string, args: unknown[]) => ipcRenderer.invoke('claudia:rpc', id, method, args),
    /** Runs a user plugin's code in the page (CSP doesn't apply). It registers itself with the runtime. */
    loadUserPlugin: async (id: string) => {
      const code = await ipcRenderer.invoke('claudia:user-plugin', id);
      if (typeof code !== 'string') throw new Error('Claudia did not hand out its code (turned off, or index.js is unreadable)');
      await webFrame.executeJavaScript(code);
    },
    storageGet: (id: string, key: string) => ipcRenderer.invoke('claudia:storage-get', id, key),
    storageSet: (id: string, key: string, value: unknown) => ipcRenderer.invoke('claudia:storage-set', id, key, value),
    setSetting: (id: string, key: string, value: unknown) => ipcRenderer.invoke('claudia:setting-set', id, key, value),
    userFile: (id: string, key: string) => ipcRenderer.invoke('claudia:user-file', id, key),
    openSettings: () => ipcRenderer.send('claudia:open-settings'),
    // Claudia Settings (shown inside Claude's Settings dialog) talks to main through these.
    ui: (name: string, ...args: unknown[]) =>
      UI_CALLS.has(name) ? ipcRenderer.invoke(`claudia-ui:${name}`, ...args) : Promise.reject(new Error(`no such call: ${name}`)),
    toastAction: (id: string) => ipcRenderer.send('claudia:toast-action', id),
    log: (level: string, text: string) => ipcRenderer.send('claudia:log', level, text),
    onEvent: (cb: (message: unknown) => void) => {
      listeners.add(cb);
    },
  };

  let claimed = false;
  contextBridge.exposeInMainWorld('__claudia', {
    claim: () => {
      if (claimed) return null;
      claimed = true;
      return bridge;
    },
  });

  webFrame.executeJavaScript(`${boot.code}\n//# sourceURL=claudia-runtime.js`).catch((e: unknown) => {
    ipcRenderer.send('claudia:log', 'error', `runtime failed: ${e instanceof Error ? e.stack : String(e)}`);
  });
}

try {
  start();
} catch (e) {
  try {
    ipcRenderer.send('claudia:log', 'error', `preload failed: ${e instanceof Error ? e.stack : String(e)}`);
  } catch {}
}
