"use strict";

// src/preload/index.ts
var import_electron = require("electron");
function start() {
  if (window.top !== window) return;
  let boot = null;
  try {
    boot = import_electron.ipcRenderer.sendSync("claudia:boot");
  } catch {
    return;
  }
  if (!boot?.code) return;
  const listeners = /* @__PURE__ */ new Set();
  import_electron.ipcRenderer.on("claudia:event", (_e, message) => {
    for (const l of listeners) {
      try {
        l(message);
      } catch {
      }
    }
  });
  const bridge = {
    data: boot.data,
    rpc: (id, method, args) => import_electron.ipcRenderer.invoke("claudia:rpc", id, method, args),
    storageGet: (id, key) => import_electron.ipcRenderer.invoke("claudia:storage-get", id, key),
    storageSet: (id, key, value) => import_electron.ipcRenderer.invoke("claudia:storage-set", id, key, value),
    setSetting: (id, key, value) => import_electron.ipcRenderer.invoke("claudia:setting-set", id, key, value),
    userFile: (id, key) => import_electron.ipcRenderer.invoke("claudia:user-file", id, key),
    openSettings: () => import_electron.ipcRenderer.send("claudia:open-settings"),
    log: (level, text) => import_electron.ipcRenderer.send("claudia:log", level, text),
    onEvent: (cb) => {
      listeners.add(cb);
    }
  };
  let claimed = false;
  import_electron.contextBridge.exposeInMainWorld("__claudia", {
    claim: () => {
      if (claimed) return null;
      claimed = true;
      return bridge;
    }
  });
  import_electron.webFrame.executeJavaScript(`${boot.code}
//# sourceURL=claudia-runtime.js`).catch((e) => {
    import_electron.ipcRenderer.send("claudia:log", "error", `runtime failed: ${e instanceof Error ? e.stack : String(e)}`);
  });
}
start();
