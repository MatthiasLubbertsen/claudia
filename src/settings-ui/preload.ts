// Preload for the Claudia Settings window (a local page in its own session).
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('claudiaUI', {
  get: () => ipcRenderer.invoke('claudia-ui:get'),
  setPlugin: (id: string, key: string, value: unknown) => ipcRenderer.invoke('claudia-ui:set-plugin', id, key, value),
  setLoader: (key: string, value: unknown) => ipcRenderer.invoke('claudia-ui:set-loader', key, value),
  action: (name: string) => ipcRenderer.invoke('claudia-ui:action', name),
  pickFile: (accept: string[]) => ipcRenderer.invoke('claudia-ui:pick-file', accept),
  onChanged: (cb: (settings: unknown) => void) => {
    ipcRenderer.on('claudia-ui:changed', (_e, s) => cb(s));
  },
});
