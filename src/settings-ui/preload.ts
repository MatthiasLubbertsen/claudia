// Preload for the Claudia Settings window (a local page in its own session).
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('claudiaUI', {
  get: () => ipcRenderer.invoke('claudia-ui:get'),
  setPlugin: (id: string, key: string, value: unknown) => ipcRenderer.invoke('claudia-ui:set-plugin', id, key, value),
  setLoader: (key: string, value: unknown) => ipcRenderer.invoke('claudia-ui:set-loader', key, value),
  action: (name: string) => ipcRenderer.invoke('claudia-ui:action', name),
  pickFile: (accept: string[]) => ipcRenderer.invoke('claudia-ui:pick-file', accept),
  appIcon: (action: string, arg?: unknown) => ipcRenderer.invoke('claudia-ui:app-icon', action, arg),
  onChanged: (cb: (settings: unknown, colors: unknown) => void) => {
    ipcRenderer.on('claudia-ui:changed', (_e, s, c) => cb(s, c));
  },
  updates: () => ipcRenderer.invoke('claudia-ui:updates'),
  update: (action: string, arg?: unknown) => ipcRenderer.invoke('claudia-ui:update', action, arg),
  onUpdates: (cb: (status: unknown) => void) => {
    ipcRenderer.on('claudia-ui:updates-changed', (_e, s) => cb(s));
  },
});
