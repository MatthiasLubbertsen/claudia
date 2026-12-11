"use strict";

// src/preload/index.ts
var import_electron = require("electron");
var UI_CALLS = /* @__PURE__ */ new Set(["get", "set-plugin", "set-loader", "pick-file", "app-icon", "action", "updates", "update"]);
function start() {
  if (window.top !== window) return;
  if (location.protocol !== "https:" && location.protocol !== "app:" && location.protocol !== "http:") return;
  let boot = null;
  try {
    boot = import_electron.ipcRenderer.sendSync("claudia:boot");
  } catch (e) {
    import_electron.ipcRenderer.send("claudia:log", "warn", `boot failed: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  if (!boot?.code) {
    if (boot !== null) import_electron.ipcRenderer.send("claudia:log", "warn", "boot payload without code");
    return;
  }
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
    /** Runs a user plugin's code in the page (CSP doesn't apply). It registers itself with the runtime. */
    loadUserPlugin: async (id) => {
      const code = await import_electron.ipcRenderer.invoke("claudia:user-plugin", id);
      if (typeof code !== "string") throw new Error("Claudia did not hand out its code (turned off, or index.js is unreadable)");
      await import_electron.webFrame.executeJavaScript(code);
    },
    storageGet: (id, key) => import_electron.ipcRenderer.invoke("claudia:storage-get", id, key),
    storageSet: (id, key, value) => import_electron.ipcRenderer.invoke("claudia:storage-set", id, key, value),
    setSetting: (id, key, value) => import_electron.ipcRenderer.invoke("claudia:setting-set", id, key, value),
    userFile: (id, key) => import_electron.ipcRenderer.invoke("claudia:user-file", id, key),
    openSettings: () => import_electron.ipcRenderer.send("claudia:open-settings"),
    // Claudia Settings (shown inside Claude's Settings dialog) talks to main through these.
    ui: (name, ...args) => UI_CALLS.has(name) ? import_electron.ipcRenderer.invoke(`claudia-ui:${name}`, ...args) : Promise.reject(new Error(`no such call: ${name}`)),
    toastAction: (id) => import_electron.ipcRenderer.send("claudia:toast-action", id),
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
try {
  start();
} catch (e) {
  try {
    import_electron.ipcRenderer.send("claudia:log", "error", `preload failed: ${e instanceof Error ? e.stack : String(e)}`);
  } catch {
  }
}
