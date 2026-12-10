"use strict";

// src/settings-ui/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("claudiaUI", {
  get: () => import_electron.ipcRenderer.invoke("claudia-ui:get"),
  setPlugin: (id, key, value) => import_electron.ipcRenderer.invoke("claudia-ui:set-plugin", id, key, value),
  setLoader: (key, value) => import_electron.ipcRenderer.invoke("claudia-ui:set-loader", key, value),
  action: (name) => import_electron.ipcRenderer.invoke("claudia-ui:action", name),
  pickFile: (accept) => import_electron.ipcRenderer.invoke("claudia-ui:pick-file", accept),
  appIcon: (action, arg) => import_electron.ipcRenderer.invoke("claudia-ui:app-icon", action, arg),
  onChanged: (cb) => {
    import_electron.ipcRenderer.on("claudia-ui:changed", (_e, s, c) => cb(s, c));
  },
  updates: () => import_electron.ipcRenderer.invoke("claudia-ui:updates"),
  update: (action, arg) => import_electron.ipcRenderer.invoke("claudia-ui:update", action, arg),
  onUpdates: (cb) => {
    import_electron.ipcRenderer.on("claudia-ui:updates-changed", (_e, s) => cb(s));
  }
});
