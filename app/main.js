"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target2) => (target2 = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target2, "default", { value: mod, enumerable: true }) : target2,
  mod
));

// src/main/index.ts
var import_node_fs20 = __toESM(require("node:fs"));
var import_node_path21 = __toESM(require("node:path"));
var import_electron13 = require("electron");

// src/main/appIcon.ts
var import_node_crypto2 = __toESM(require("node:crypto"));
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_path6 = __toESM(require("node:path"));
var import_electron2 = __toESM(require("electron"));

// src/main/ico.ts
var ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
function icoFromPngs(images) {
  const sorted = [...images].sort((a, b) => a.size - b.size);
  const header = Buffer.alloc(6 + 16 * sorted.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sorted.length, 4);
  let offset = header.length;
  sorted.forEach(({ size, png }, n) => {
    const e = 6 + n * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...sorted.map((i) => Buffer.from(i.png))]);
}
function icoFromImage(image) {
  return icoFromPngs(
    ICO_SIZES.map((size) => ({ size, png: image.resize({ width: size, height: size, quality: "best" }).toPNG() }))
  );
}

// src/main/log.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));

// src/main/paths.ts
var import_node_os = __toESM(require("node:os"));
var import_node_path = __toESM(require("node:path"));
function claudiaHome() {
  if (process.env.CLAUDIA_HOME) return import_node_path.default.resolve(process.env.CLAUDIA_HOME);
  switch (process.platform) {
    case "win32":
      return import_node_path.default.join(process.env.APPDATA || import_node_path.default.join(import_node_os.default.homedir(), "AppData", "Roaming"), "Claudia");
    case "darwin":
      return import_node_path.default.join(import_node_os.default.homedir(), "Library", "Application Support", "Claudia");
    default:
      return import_node_path.default.join(process.env.XDG_CONFIG_HOME || import_node_path.default.join(import_node_os.default.homedir(), ".config"), "Claudia");
  }
}
var paths = {
  get home() {
    return claudiaHome();
  },
  /** Claude's userData while it runs inside Claudia. Never the official app's folder. */
  get profile() {
    return import_node_path.default.join(claudiaHome(), "profile");
  },
  get settings() {
    return import_node_path.default.join(claudiaHome(), "settings.json");
  },
  get state() {
    return import_node_path.default.join(claudiaHome(), "state.json");
  },
  get logs() {
    return import_node_path.default.join(claudiaHome(), "logs");
  },
  get pluginData() {
    return import_node_path.default.join(claudiaHome(), "plugin-data");
  },
  get userThemes() {
    return import_node_path.default.join(claudiaHome(), "themes");
  },
  /** User plugins: one folder each, with plugin.json and index.js. */
  get userPlugins() {
    return import_node_path.default.join(claudiaHome(), "plugins");
  },
  get natives() {
    return import_node_path.default.join(claudiaHome(), "native");
  },
  /**
   * Downloaded Claudia builds (see src/shared/updates.ts). Next to Claudia.exe on
   * Windows, so uninstalling removes them and Repair keeps them.
   */
  get versions() {
    if (process.env.CLAUDIA_VERSIONS_DIR) return import_node_path.default.resolve(process.env.CLAUDIA_VERSIONS_DIR);
    if (process.platform === "win32") return import_node_path.default.join(import_node_path.default.dirname(process.execPath), "versions");
    return import_node_path.default.join(claudiaHome(), "versions");
  },
  /** Exists while a background repair runs (install.ps1 removes it when done). */
  get repairRunning() {
    return import_node_path.default.join(claudiaHome(), "repair-running.json");
  },
  /** Result of the last background repair (install.ps1 -Background). */
  get repairResult() {
    return import_node_path.default.join(claudiaHome(), "repair-result.json");
  },
  /** Optional: a folder holding app.asar, to pin which Claude Claudia runs. */
  get pin() {
    return import_node_path.default.join(claudiaHome(), "claude-resources-path.txt");
  }
};
function isInside(p, dir) {
  const norm2 = (x) => {
    const r = import_node_path.default.resolve(x);
    return process.platform === "win32" ? r.toLowerCase() : r;
  };
  const a = norm2(p);
  const b = norm2(dir);
  return a === b || a.startsWith(b.endsWith(import_node_path.default.sep) ? b : b + import_node_path.default.sep);
}

// src/main/log.ts
var file = null;
function target() {
  if (file) return file;
  try {
    import_node_fs.default.mkdirSync(paths.logs, { recursive: true });
    const f = import_node_path2.default.join(paths.logs, "claudia.log");
    try {
      if (import_node_fs.default.statSync(f).size > 2e6) import_node_fs.default.renameSync(f, f + ".old");
    } catch {
    }
    file = f;
  } catch {
    file = null;
  }
  return file;
}
function write(level, args) {
  const text = args.map((a) => a instanceof Error ? `${a.message}
${a.stack ?? ""}` : typeof a === "string" ? a : safeJson(a)).join(" ");
  (level === "error" ? console.error : console.log)(`[claudia] ${text}`);
  const f = target();
  if (!f) return;
  try {
    import_node_fs.default.appendFileSync(f, `${(/* @__PURE__ */ new Date()).toISOString()} [${level}] ${text}
`);
  } catch {
  }
}
function safeJson(v) {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
var log = {
  info: (...a) => write("info", a),
  warn: (...a) => write("warn", a),
  error: (...a) => write("error", a)
};

// src/main/shortcuts.ts
var import_node_crypto = __toESM(require("node:crypto"));
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path5 = __toESM(require("node:path"));

// src/main/patch.ts
var import_node_events = require("node:events");
var import_node_module = __toESM(require("node:module"));
var import_node_path3 = __toESM(require("node:path"));
var import_electron = __toESM(require("electron"));
var CLAUDIA_AUMID = "Claudia.Claudia";
var electronCjs = import_electron.default;
var overrides = {};
function installSchemeMerger() {
  const proto = electronCjs.protocol;
  const reg2 = proto.registerSchemesAsPrivileged.bind(proto);
  const map = /* @__PURE__ */ new Map();
  proto.registerSchemesAsPrivileged = (list = []) => {
    for (const s of list) {
      if (!s?.scheme) continue;
      map.set(s.scheme, { scheme: s.scheme, privileges: { ...map.get(s.scheme)?.privileges, ...s.privileges } });
    }
    reg2([...map.values()]);
  };
}
var NoopAutoUpdater = class extends import_node_events.EventEmitter {
  setFeedURL() {
  }
  getFeedURL() {
    return "";
  }
  checkForUpdates() {
    this.emit("checking-for-update");
    process.nextTick(() => this.emit("update-not-available"));
  }
  quitAndInstall() {
    import_electron.app.quit();
  }
};
var noopCrashReporter = {
  start() {
  },
  getLastCrashReport: () => null,
  getUploadedReports: () => [],
  getUploadToServer: () => false,
  setUploadToServer() {
  },
  addExtraParameter() {
  },
  removeExtraParameter() {
  },
  getParameters: () => ({})
};
function redirectedPath(name, requested) {
  if (isInside(requested, paths.home)) return requested;
  if (name === "userData") {
    const base = import_node_path3.default.basename(requested);
    if (/^claude$/i.test(base)) return paths.profile;
    const suffix = base.replace(/^claude/i, "").replace(/[^\w.-]+/g, "_") || "other";
    return import_node_path3.default.join(paths.home, `profile${suffix.startsWith("-") ? suffix : `-${suffix}`}`);
  }
  if (name === "logs") return import_node_path3.default.join(paths.logs, "claude");
  if (name === "crashDumps") return import_node_path3.default.join(paths.profile, "Crashpad");
  if (name === "sessionData") return redirectedPath("userData", requested);
  return requested;
}
var handlers = null;
var contextHooks = [];
function setMenuHandlers(h) {
  handlers = h;
}
function addContextMenuHook(hook) {
  contextHooks.push(hook);
  return () => {
    const i = contextHooks.indexOf(hook);
    if (i >= 0) contextHooks.splice(i, 1);
  };
}
function claudiaMenu() {
  return {
    label: "Claudia",
    submenu: [
      { label: "Claudia Settings…", accelerator: "CmdOrCtrl+Shift+,", click: () => handlers?.openSettings() },
      { type: "separator" },
      { label: "Reload Page", click: () => handlers?.reload() },
      { label: "Toggle Developer Tools", accelerator: "CmdOrCtrl+Alt+I", click: () => handlers?.toggleDevTools() },
      { label: "Open Claudia Logs", click: () => handlers?.openLogs() },
      { type: "separator" },
      { label: "Restart Without Plugins", click: () => handlers?.safeMode() },
      { label: "Open Official Claude (updates it)", click: () => handlers?.openOfficial() }
    ]
  };
}
var plain = (item2) => (item2.label ?? "").replace(/&/g, "").trim().toLowerCase();
var isHelp = (item2) => item2.role === "help" || plain(item2) === "help";
var isAppMenu = (items) => items.some((i) => plain(i) === "file" || i.role === "fileMenu" || i.role === "appMenu") && items.some(isHelp);
function withClaudiaMenu(menu) {
  const items = menu.items;
  if (!isAppMenu(items) || items.some((i) => i.label === "Claudia")) return menu;
  const helpIndex = items.findIndex(isHelp);
  menu.insert(helpIndex === -1 ? items.length : helpIndex, new import_electron.MenuItem(claudiaMenu()));
  return menu;
}
var lastContext = /* @__PURE__ */ new WeakMap();
var lastContextContents = null;
var lastPopupAt = 0;
function contextItemsFor() {
  const contents = lastContextContents;
  if (!contents || contents.isDestroyed()) return [];
  const entry = lastContext.get(contents);
  if (!entry || Date.now() - entry.at > 2e3) return [];
  const out = [];
  for (const hook of contextHooks) {
    try {
      out.push(...hook(entry.params, contents));
    } catch (e) {
      log.warn("context menu hook failed:", e);
    }
  }
  return out;
}
function applyPatches(claude, opts) {
  installSchemeMerger();
  overrides.autoUpdater = new NoopAutoUpdater();
  overrides.crashReporter = noopCrashReporter;
  Object.assign(overrides, trayOverrides());
  Object.defineProperty(process, "resourcesPath", { configurable: true, value: claude.resources });
  import_electron.app.setName("Claude");
  const setVersion = import_electron.app.setVersion;
  if (typeof setVersion === "function" && claude.version) setVersion.call(import_electron.app, claude.version);
  const appOverrides = {
    isPackaged: true,
    getAppPath: () => claude.asar,
    getVersion: () => claude.version,
    setPath: (name, value) => {
      const to = redirectedPath(name, value);
      if (to !== value) log.info(`kept ${name} inside Claudia: ${value} → ${to}`);
      return import_electron.app.setPath(name, to);
    },
    setAppLogsPath: (p) => import_electron.app.setAppLogsPath(p ? redirectedPath("logs", p) : import_node_path3.default.join(paths.logs, "claude")),
    setAppUserModelId: (id) => {
      if (id !== CLAUDIA_AUMID) log.info("kept Claudia app id instead of", id);
      return import_electron.app.setAppUserModelId(CLAUDIA_AUMID);
    },
    setAsDefaultProtocolClient: (scheme, ...rest) => {
      if (scheme === "claude" && !opts.ownClaudeLinks()) return false;
      return import_electron.app.setAsDefaultProtocolClient(scheme, ...rest);
    },
    removeAsDefaultProtocolClient: (scheme, ...rest) => {
      if (scheme === "claude" && opts.ownClaudeLinks()) return true;
      return import_electron.app.removeAsDefaultProtocolClient(scheme, ...rest);
    }
  };
  overrides.app = new Proxy(import_electron.app, {
    get(target2, prop) {
      if (typeof prop === "string" && prop in appOverrides) return appOverrides[prop];
      const value = Reflect.get(target2, prop, target2);
      return typeof value === "function" ? value.bind(target2) : value;
    },
    set(target2, prop, value) {
      return Reflect.set(target2, prop, value, target2);
    }
  });
  const proxy = new Proxy(electronCjs, {
    get(target2, prop) {
      return prop in overrides ? overrides[prop] : target2[prop];
    }
  });
  const M = import_node_module.default;
  const origLoad = M._load;
  M._load = function(request, ...args) {
    if (request === "electron" || request === "electron/main") return proxy;
    return origLoad.call(this, request, ...args);
  };
  const origSetApplicationMenu = import_electron.Menu.setApplicationMenu.bind(import_electron.Menu);
  import_electron.Menu.setApplicationMenu = (menu) => origSetApplicationMenu(menu ? withClaudiaMenu(menu) : menu);
  const BW = electronCjs.BrowserWindow;
  const origSetMenu = BW.prototype.setMenu;
  BW.prototype.setMenu = function(menu) {
    return origSetMenu.call(this, menu ? withClaudiaMenu(menu) : menu);
  };
  import_electron.app.on("web-contents-created", (_e, contents) => {
    contents.on("context-menu", (_ev, params) => {
      const at = Date.now();
      lastContext.set(contents, { params, at });
      lastContextContents = contents;
      setTimeout(() => {
        if (lastPopupAt >= at || contents.isDestroyed()) return;
        const extra = contextItemsFor();
        if (!extra.length) return;
        const menu = import_electron.Menu.buildFromTemplate(extra);
        menu.__claudiaExtended = true;
        const win = electronCjs.BrowserWindow.fromWebContents(contents) ?? void 0;
        menu.popup(win ? { window: win } : {});
      }, 350);
    });
  });
  const origPopup = import_electron.Menu.prototype.popup;
  import_electron.Menu.prototype.popup = function(options) {
    lastPopupAt = Date.now();
    try {
      if (isAppMenu(this.items)) withClaudiaMenu(this);
      else if (!this.__claudiaExtended) {
        const extra = contextItemsFor();
        if (extra.length) {
          this.__claudiaExtended = true;
          const at = this.items.findIndex((i) => /copy link/i.test(plain(i)));
          const pos = at >= 0 ? at + 1 : this.items.length;
          const items = [new import_electron.MenuItem({ type: "separator" }), ...extra.map((o) => new import_electron.MenuItem(o))];
          items.forEach((item2, i) => this.insert(pos + i, item2));
        }
      }
    } catch (e) {
      log.warn("menu patch failed:", e);
    }
    return origPopup.call(this, options);
  };
}

// src/main/powershell.ts
var import_node_child_process = require("node:child_process");
var import_node_path4 = __toESM(require("node:path"));
var psString = (s) => `'${s.replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&")}'`;
function powershell(script, timeoutMs) {
  return new Promise((resolve2) => {
    const ps = import_node_path4.default.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const encoded = Buffer.from(`$ErrorActionPreference = 'Stop'
${script}`, "utf16le").toString("base64");
    let out = "";
    let child;
    try {
      child = (0, import_node_child_process.spawn)(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], { windowsHide: true });
    } catch (e) {
      log.warn("could not run PowerShell:", e);
      return resolve2("");
    }
    const timer2 = setTimeout(() => child.kill(), timeoutMs);
    child.stdout?.on("data", (d) => out += d);
    child.stderr?.on("data", (d) => log.warn("PowerShell:", String(d).trim().slice(0, 500)));
    child.on("error", (e) => log.warn("PowerShell failed:", e));
    child.on("close", () => {
      clearTimeout(timer2);
      resolve2(out.trim());
    });
  });
}

// src/main/shortcuts.ts
var DELAY_MS = 4e3;
var FIRST_RUN_AFTER_MS = 2e4;
var started = Date.now();
function shortcutScript(exe, ico, appId) {
  return `
$exe = ${psString(exe)}; $icon = ${psString(ico)}; $id = ${psString(appId)}
function Set-AppId([string]$lnk) {
  if (-not ('ClaudiaShortcut' -as [type])) {
    Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential, Pack = 4)] public struct ClaudiaPropKey { public Guid fmtid; public uint pid; }
[StructLayout(LayoutKind.Explicit)] public struct ClaudiaPropVariant { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IClaudiaPropertyStore {
  int GetCount(out uint c); int GetAt(uint i, out ClaudiaPropKey k); int GetValue(ref ClaudiaPropKey k, out ClaudiaPropVariant v);
  int SetValue(ref ClaudiaPropKey k, ref ClaudiaPropVariant v); int Commit();
}
public static class ClaudiaShortcut {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHGetPropertyStoreFromParsingName(string path, IntPtr pbc, int flags, ref Guid riid, out IClaudiaPropertyStore ps);
  public static void SetAppId(string path, string id) {
    Guid iid = typeof(IClaudiaPropertyStore).GUID; IClaudiaPropertyStore ps;
    SHGetPropertyStoreFromParsingName(path, IntPtr.Zero, 2, ref iid, out ps);
    var key = new ClaudiaPropKey { fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5 };
    var pv = new ClaudiaPropVariant { vt = 31, p = Marshal.StringToCoTaskMemUni(id) };
    try { Marshal.ThrowExceptionForHR(ps.SetValue(ref key, ref pv)); Marshal.ThrowExceptionForHR(ps.Commit()); }
    finally { Marshal.FreeCoTaskMem(pv.p); Marshal.ReleaseComObject(ps); }
  }
}
'@
  }
  [ClaudiaShortcut]::SetAppId($lnk, $id)
}
$pinned = Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned'
$places = @(
  @([Environment]::GetFolderPath('DesktopDirectory'), $false),
  @([Environment]::GetFolderPath('Programs'), $true),
  @((Join-Path $pinned 'TaskBar'), $false),
  @((Join-Path $pinned 'StartMenu'), $false)
)
$ws = New-Object -ComObject WScript.Shell
$changed = 0; $failed = 0
foreach ($place in $places) {
  $dir = $place[0]; $deep = [bool]$place[1]
  if (-not $dir -or -not (Test-Path -LiteralPath $dir)) { continue }
  foreach ($f in @(Get-ChildItem -LiteralPath $dir -Filter *.lnk -File -Recurse:$deep -ErrorAction SilentlyContinue)) {
    try {
      $sc = $ws.CreateShortcut($f.FullName)
      if ($sc.TargetPath -ne $exe -or $sc.Arguments) { continue }
      if ($sc.IconLocation -eq "$icon,0") { continue }
      $sc.IconLocation = "$icon,0"
      $sc.Save()
      try { Set-AppId $f.FullName } catch {}
      $changed++
    } catch { $failed++ }
  }
}
if ($changed -gt 0) {
  # Tells Explorer to drop its cached icons, so the new one shows without a restart.
  try { Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\\ie4uinit.exe') -ArgumentList '-show' -WindowStyle Hidden -Wait } catch {}
}
'{"changed":' + $changed + ',"failed":' + $failed + '}'
`;
}
function parseShortcutResult(out) {
  const last = out.trim().split(/\r?\n/).pop() ?? "";
  try {
    const r = JSON.parse(last);
    if (typeof r?.changed !== "number" || typeof r.failed !== "number") return null;
    return { changed: r.changed, failed: r.failed };
  } catch {
    return null;
  }
}
var iconsDir = () => import_node_path5.default.join(paths.home, "icons");
var markerFile = () => import_node_path5.default.join(iconsDir(), "shortcuts.json");
function installedAt() {
  try {
    const text = import_node_fs2.default.readFileSync(import_node_path5.default.join(import_node_path5.default.dirname(process.execPath), "claudia-install.json"), "utf8").replace(/^﻿/, "");
    return String(JSON.parse(text).installedAt ?? "");
  } catch {
    return "";
  }
}
function readMarker() {
  try {
    return JSON.parse(import_node_fs2.default.readFileSync(markerFile(), "utf8"));
  } catch {
    return null;
  }
}
function stableCopy(ico) {
  const data = import_node_fs2.default.readFileSync(ico);
  const file2 = import_node_path5.default.join(iconsDir(), `app-${import_node_crypto.default.createHash("sha1").update(data).digest("hex").slice(0, 10)}.ico`);
  if (!import_node_fs2.default.existsSync(file2)) {
    import_node_fs2.default.mkdirSync(iconsDir(), { recursive: true });
    import_node_fs2.default.writeFileSync(`${file2}.tmp`, data);
    import_node_fs2.default.renameSync(`${file2}.tmp`, file2);
  }
  return file2;
}
var timer = null;
var wanted = "";
var running = false;
async function sync() {
  timer = null;
  if (running) return void schedule();
  const ico = wanted;
  let target2;
  try {
    target2 = stableCopy(ico);
  } catch (e) {
    return log.warn("could not copy the icon for shortcuts:", e);
  }
  const marker = { icon: import_node_path5.default.basename(target2), installedAt: installedAt() };
  const before = readMarker();
  if (before && before.icon === marker.icon && before.installedAt === marker.installedAt) return;
  running = true;
  try {
    const out = await powershell(shortcutScript(process.execPath, target2, CLAUDIA_AUMID), 9e4);
    const result = parseShortcutResult(out);
    if (!result) {
      return log.warn(`shortcut icons: no result from PowerShell (${JSON.stringify(out.slice(-200))}); will retry`);
    }
    log.info(`shortcut icons: ${result.changed} changed, ${result.failed} failed → ${marker.icon}`);
    if (result.failed === 0) {
      import_node_fs2.default.writeFileSync(markerFile(), JSON.stringify(marker));
      for (const f of import_node_fs2.default.readdirSync(iconsDir())) {
        if (/^app-[0-9a-f]+\.ico$/.test(f) && f !== marker.icon) import_node_fs2.default.rmSync(import_node_path5.default.join(iconsDir(), f), { force: true });
      }
    }
  } catch (e) {
    log.warn("could not update shortcut icons:", e);
  } finally {
    running = false;
  }
}
function schedule() {
  if (timer) clearTimeout(timer);
  const wait = Math.max(DELAY_MS, FIRST_RUN_AFTER_MS - (Date.now() - started));
  timer = setTimeout(() => void sync(), wait);
  timer.unref();
}
function scheduleShortcutIcons(ico) {
  if (process.platform !== "win32" || import_node_path5.default.basename(process.execPath).toLowerCase() !== "claudia.exe") return;
  if (ico === wanted && timer) return;
  wanted = ico;
  schedule();
}

// src/main/appIcon.ts
var DEFAULT_CHOICE = { icon: "claudia", appearance: "system", tray: false };
var CUSTOM_MAX = 1024;
var PREVIEW_SIZE = 128;
var themeFor = (appearance, systemDark2) => appearance === "light" || appearance === "dark" ? appearance : systemDark2 ? "dark" : "light";
function renameTitle(title) {
  if (title === "Claude") return "Claudia";
  if (title.startsWith("Claude · ")) return `Claudia${title.slice("Claude".length)}`;
  return title;
}
var isClaudeTrayFile = (file2) => /^(Tray-Win32(-Dark)?\.ico|TrayIconLinux(-Dark)?\.png)$/i.test(file2.split(/[\\/]/).pop() ?? "");
function trayFileFor(style, file2) {
  if (style !== "mono") return style;
  return /-Dark\.(ico|png)$/i.test(file2) ? "tray-white" : "tray-black";
}
function readDesigns(json) {
  try {
    const list = JSON.parse(json);
    if (!Array.isArray(list)) return [];
    const name = (v) => typeof v === "string" && /^[\w-]+$/.test(v);
    return list.filter((d) => d && name(d.id) && typeof d.label === "string" && name(d.light) && name(d.dark) && name(d.tray));
  } catch {
    return [];
  }
}
var appDir = "";
var claudeAsar = "";
var claudeExe = "";
var designs = [];
var choice = DEFAULT_CHOICE;
var current = null;
var traySwap = null;
var managed = /* @__PURE__ */ new WeakMap();
var iconsDir2 = () => import_node_path6.default.join(paths.home, "icons");
var customFile = () => import_node_path6.default.join(iconsDir2(), "custom.png");
var loaded = /* @__PURE__ */ new Map();
function systemDark() {
  if (process.platform === "win32") return import_electron2.nativeTheme.shouldUseDarkColorsForSystemIntegratedUI;
  return import_electron2.nativeTheme.shouldUseDarkColors;
}
function builtin(name) {
  if (loaded.has(name)) return loaded.get(name);
  const dir = import_node_path6.default.join(appDir, "assets", "brand", "icons");
  const ico = import_node_path6.default.join(dir, `${name}.ico`);
  let icon = null;
  try {
    const file2 = process.platform === "win32" && import_node_fs3.default.existsSync(ico) ? ico : import_node_path6.default.join(dir, `${name}.png`);
    const image = import_electron2.nativeImage.createFromPath(file2);
    if (!image.isEmpty()) icon = { image, ico: file2 === ico ? ico : null };
    else log.warn(`icon ${name} is missing or empty`);
  } catch (e) {
    log.warn(`could not load icon ${name}:`, e);
  }
  loaded.set(name, icon);
  return icon;
}
function iconFromImage(image, name) {
  if (image.isEmpty()) return null;
  if (process.platform !== "win32") return { image, ico: null };
  try {
    const data = icoFromImage(image);
    const hash = import_node_crypto2.default.createHash("sha1").update(data).digest("hex").slice(0, 10);
    const file2 = import_node_path6.default.join(iconsDir2(), `${name}-${hash}.ico`);
    if (!import_node_fs3.default.existsSync(file2)) {
      import_node_fs3.default.mkdirSync(iconsDir2(), { recursive: true });
      for (const old of import_node_fs3.default.readdirSync(iconsDir2())) if (old.startsWith(`${name}-`) && old.endsWith(".ico")) import_node_fs3.default.rmSync(import_node_path6.default.join(iconsDir2(), old), { force: true });
      import_node_fs3.default.writeFileSync(file2, data);
    }
    const fromIco = import_electron2.nativeImage.createFromPath(file2);
    return { image: fromIco.isEmpty() ? image : fromIco, ico: fromIco.isEmpty() ? null : file2 };
  } catch (e) {
    log.warn(`could not write ${name}.ico:`, e);
    return { image, ico: null };
  }
}
var claudeImage;
var claudeLoading = false;
function claudeFromAsar() {
  try {
    const dir = import_node_path6.default.join(claudeAsar, ".vite", "renderer", "about_window", "assets");
    const name = import_node_fs3.default.readdirSync(dir).find((f) => /^icon(-[\w-]+)?\.png$/i.test(f));
    if (!name) return null;
    const image = import_electron2.nativeImage.createFromBuffer(import_node_fs3.default.readFileSync(import_node_path6.default.join(dir, name)));
    return image.isEmpty() ? null : image;
  } catch {
    return null;
  }
}
function claudeIcon() {
  if (claudeImage !== void 0) return claudeImage;
  const fromAsar = claudeFromAsar();
  if (fromAsar || process.platform === "linux" || !claudeExe) return claudeImage = fromAsar;
  if (!claudeLoading) {
    claudeLoading = true;
    import_electron2.nativeImage.createThumbnailFromPath(claudeExe, { width: 256, height: 256 }).then((image) => claudeImage = image.isEmpty() ? null : image).catch(() => claudeImage = null).finally(() => {
      loaded.delete("claude");
      if (choice.icon === "claude") apply();
    });
  }
  return null;
}
function claudeAppIcon() {
  if (loaded.has("claude")) return loaded.get("claude");
  const image = claudeIcon();
  if (!image) return null;
  const icon = iconFromImage(image, "claude");
  loaded.set("claude", icon);
  return icon;
}
function customAppIcon() {
  if (loaded.has("custom")) return loaded.get("custom");
  let icon = null;
  try {
    if (import_node_fs3.default.existsSync(customFile())) icon = iconFromImage(import_electron2.nativeImage.createFromPath(customFile()), "custom");
  } catch (e) {
    log.warn("could not load your icon:", e);
  }
  loaded.set("custom", icon);
  return icon;
}
function fitSquare(image, max) {
  const { width, height } = image.getSize();
  const side = Math.min(max, Math.max(width, height));
  const scale = side / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const resized = w === width && h === height ? image : image.resize({ width: w, height: h, quality: "best" });
  if (w === side && h === side) return resized;
  const src = resized.toBitmap();
  const out = Buffer.alloc(side * side * 4);
  const [ox, oy] = [Math.floor((side - w) / 2), Math.floor((side - h) / 2)];
  for (let y = 0; y < h; y++) src.copy(out, ((y + oy) * side + ox) * 4, y * w * 4, (y + 1) * w * 4);
  return import_electron2.nativeImage.createFromBitmap(out, { width: side, height: side });
}
function importCustomIcon(file2) {
  let image;
  try {
    image = import_electron2.nativeImage.createFromPath(file2);
  } catch {
    return "unreadable";
  }
  if (image.isEmpty()) return "unreadable";
  try {
    const png = fitSquare(image, CUSTOM_MAX).toPNG();
    import_node_fs3.default.mkdirSync(iconsDir2(), { recursive: true });
    import_node_fs3.default.writeFileSync(`${customFile()}.tmp`, png);
    import_node_fs3.default.renameSync(`${customFile()}.tmp`, customFile());
    loaded.delete("custom");
    log.info("saved a custom app icon from", file2);
    return "saved";
  } catch (e) {
    log.warn("could not save the custom icon:", e);
    return "failed";
  }
}
function removeCustomIcon() {
  try {
    import_node_fs3.default.rmSync(customFile(), { force: true });
    for (const f of import_node_fs3.default.existsSync(iconsDir2()) ? import_node_fs3.default.readdirSync(iconsDir2()) : []) {
      if (/^custom-[0-9a-f]+\.ico$/.test(f)) import_node_fs3.default.rmSync(import_node_path6.default.join(iconsDir2(), f), { force: true });
    }
    loaded.delete("custom");
    return true;
  } catch (e) {
    log.warn("could not remove the custom icon:", e);
    return false;
  }
}
function resolve(c) {
  if (c.icon === "custom") {
    const icon = customAppIcon();
    if (icon) return { icon, tray: c.tray ? { image: icon.image } : null };
  } else if (c.icon === "claude") {
    const icon = claudeAppIcon();
    if (icon) return { icon, tray: null };
  }
  const design = designs.find((d) => d.id === c.icon) ?? designs[0];
  if (!design) return { icon: null, tray: null };
  const theme = themeFor(c.appearance, systemDark());
  return { icon: builtin(design[theme]), tray: c.tray ? { style: design.tray } : null };
}
function applyToWindow(win) {
  const set2 = managed.get(win);
  if (!set2 || !current || process.platform === "darwin" || win.isDestroyed()) return;
  try {
    set2(current.image);
  } catch (e) {
    log.warn("could not set a window icon:", e);
  }
}
function safeApply() {
  try {
    apply();
  } catch (e) {
    log.warn("could not apply the app icon:", e);
  }
}
function apply() {
  const { icon, tray } = resolve(choice);
  if (icon !== current) {
    current = icon;
    for (const win of import_electron2.BrowserWindow.getAllWindows()) applyToWindow(win);
    if (process.platform === "darwin" && icon) import_electron2.app.dock?.setIcon(icon.image);
  }
  traySwap = tray;
  refreshTrays();
  if (process.platform === "win32" && current?.ico) scheduleShortcutIcons(current.ico);
}
function setIconChoice(next) {
  choice = next ?? DEFAULT_CHOICE;
  if (import_electron2.app.isReady()) apply();
}
function refreshAppIcon() {
  loaded.delete("custom");
  if (import_electron2.app.isReady()) apply();
}
function adopt(win) {
  const setTitle = win.setTitle.bind(win);
  win.setTitle = (title) => setTitle(renameTitle(title));
  const rename = () => {
    const title = win.getTitle();
    if (renameTitle(title) !== title) setTitle(renameTitle(title));
  };
  win.on("page-title-updated", (e, next) => {
    if (renameTitle(next) === next) return;
    setImmediate(() => {
      try {
        if (win.isDestroyed() || e.defaultPrevented || win.getTitle() !== next) return;
        setTitle(renameTitle(next));
      } catch (err) {
        log.warn("could not rename a window:", err);
      }
    });
  });
  if (typeof win.setIcon === "function") {
    const setIcon = win.setIcon.bind(win);
    managed.set(win, setIcon);
    win.setIcon = (icon) => {
      managed.delete(win);
      setIcon(icon);
    };
  }
  if (!current) current = resolve(choice).icon;
  rename();
  applyToWindow(win);
  process.nextTick(() => {
    try {
      if (win.isDestroyed()) return;
      rename();
      applyToWindow(win);
    } catch (e) {
      log.warn("could not adopt a window:", e);
    }
  });
}
function initAppIcon(opts) {
  appDir = opts.appDir;
  claudeAsar = opts.claudeAsar;
  claudeExe = opts.claudeExe ?? "";
  try {
    designs = readDesigns(import_node_fs3.default.readFileSync(import_node_path6.default.join(appDir, "assets", "brand", "icons", "icons.json"), "utf8"));
  } catch (e) {
    log.warn("could not read the icon list:", e);
  }
  import_electron2.app.on("browser-window-created", (_e, win) => {
    try {
      adopt(win);
    } catch (e) {
      log.warn("could not adopt a window:", e);
    }
  });
  void import_electron2.app.whenReady().then(() => {
    safeApply();
    import_electron2.nativeTheme.on("updated", () => {
      if (choice.appearance === "system") safeApply();
    });
  });
}
var dataUrl = (image) => image && !image.isEmpty() ? image.resize({ width: PREVIEW_SIZE, height: PREVIEW_SIZE, quality: "best" }).toDataURL() : null;
function iconTiles(appearance) {
  const theme = themeFor(appearance, systemDark());
  const tiles = designs.map((d) => ({ id: d.id, label: d.label, detail: "Built in", src: `assets/brand/icons/${d[theme]}.png` }));
  const claude = dataUrl(claudeIcon());
  if (claude) tiles.push({ id: "claude", label: "Claude", detail: "From your Claude", src: claude });
  let custom = null;
  try {
    if (import_node_fs3.default.existsSync(customFile())) custom = dataUrl(import_electron2.nativeImage.createFromPath(customFile()));
  } catch {
  }
  return { theme, tiles, custom };
}
var trayFileImages = /* @__PURE__ */ new WeakMap();
var claudeTrays = /* @__PURE__ */ new Map();
function claudeTrayFile(image) {
  if (typeof image === "string") return isClaudeTrayFile(image) ? image : null;
  return image && typeof image === "object" ? trayFileImages.get(image) ?? null : null;
}
function trayImageFor(file2) {
  if (!traySwap) return null;
  if ("image" in traySwap) return traySwap.image;
  return builtin(trayFileFor(traySwap.style, file2))?.image ?? null;
}
function refreshTrays() {
  for (const [tray, t] of claudeTrays) {
    if (tray.isDestroyed()) {
      claudeTrays.delete(tray);
      continue;
    }
    try {
      t.set(trayImageFor(t.file) ?? import_electron2.nativeImage.createFromPath(t.file));
    } catch (e) {
      log.warn("could not change the tray icon:", e);
    }
  }
}
function trayOverrides() {
  if (process.platform !== "win32" && process.platform !== "linux") return {};
  const real = import_electron2.default.nativeImage;
  const fromPath = real.createFromPath.bind(real);
  const createFromPath = (file2) => {
    const image = fromPath(file2);
    if (typeof file2 === "string" && isClaudeTrayFile(file2)) trayFileImages.set(image, file2);
    return image;
  };
  const wrappedNativeImage = new Proxy(real, {
    get(target2, prop) {
      if (prop === "createFromPath") return createFromPath;
      const value = Reflect.get(target2, prop, target2);
      return typeof value === "function" ? value.bind(target2) : value;
    }
  });
  const WrappedTray = new Proxy(import_electron2.default.Tray, {
    construct(Target, args) {
      const [image, ...rest] = args;
      let file2 = null;
      let swap = null;
      try {
        file2 = claudeTrayFile(image);
        swap = file2 ? trayImageFor(file2) : null;
      } catch (e) {
        log.warn("could not pick a tray icon:", e);
      }
      let tray;
      try {
        tray = new Target(swap || image, ...rest);
      } catch (e) {
        if (!swap) throw e;
        log.warn("could not show the App Icon in the tray:", e);
        swap = null;
        tray = new Target(image, ...rest);
      }
      try {
        const set2 = tray.setImage.bind(tray);
        if (file2) {
          claudeTrays.set(tray, { file: file2, set: set2 });
          log.info(`Claude's tray icon (${import_node_path6.default.basename(file2)}): ${swap ? "showing the App Icon" : "Claude's own"}`);
        }
        tray.setImage = (next) => {
          let swapNext = null;
          try {
            const nextFile = claudeTrayFile(next);
            if (nextFile) claudeTrays.set(tray, { file: nextFile, set: set2 });
            else claudeTrays.delete(tray);
            swapNext = nextFile ? trayImageFor(nextFile) : null;
          } catch (e) {
            log.warn("could not pick a tray icon:", e);
          }
          return set2(swapNext || next);
        };
      } catch (e) {
        log.warn("could not watch the tray icon:", e);
      }
      return tray;
    }
  });
  return { nativeImage: wrappedNativeImage, Tray: WrappedTray };
}

// src/main/claudeFinder.ts
var import_node_child_process2 = require("node:child_process");
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_os2 = __toESM(require("node:os"));
var import_node_path7 = __toESM(require("node:path"));
var MSIX_FAMILY = "Claude_pzs8sxrjxfjjc";
var hasAsar = (dir) => {
  try {
    return import_node_fs4.default.existsSync(import_node_path7.default.join(dir, "app.asar"));
  } catch {
    return false;
  }
};
function compareVersions(a, b) {
  const x = a.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  const y = b.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
function readPackageVersion(asar) {
  try {
    return JSON.parse(import_node_fs4.default.readFileSync(import_node_path7.default.join(asar, "package.json"), "utf8")).version || "";
  } catch {
    return "";
  }
}
function regQuery(args) {
  try {
    return (0, import_node_child_process2.execFileSync)("reg.exe", ["query", ...args], { encoding: "utf8", windowsHide: true, timeout: 5e3 });
  } catch {
    return "";
  }
}
function msixRoots() {
  const roots = [];
  const bases = [
    "HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages",
    "HKLM\\SOFTWARE\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\PackageRepository\\Packages"
  ];
  const want = process.arch === "arm64" ? /_arm64__/i : /_x64__/i;
  for (const base of bases) {
    const keys = regQuery([base, "/f", "Claude_", "/k"]).split(/\r?\n/).map((l) => l.trim()).filter((l) => /\\Claude_[^\\]+__pzs8sxrjxfjjc$/i.test(l));
    for (const key of keys) {
      const out = regQuery([key, "/v", base.startsWith("HKCU") ? "PackageRootFolder" : "Path"]);
      const m = /REG_\w+\s+(.+)$/m.exec(out);
      const root = m?.[1]?.trim();
      if (root && (want.test(key) || !/_(x64|arm64|x86)__/i.test(key))) roots.push(root);
    }
  }
  const version = (r) => /Claude_([\d.]+)_/i.exec(r)?.[1] ?? "0";
  return [...new Set(roots)].sort((a, b) => compareVersions(version(b), version(a)));
}
function findMsix() {
  for (const root of msixRoots()) {
    const resources = import_node_path7.default.join(root, "app", "resources");
    if (!hasAsar(resources)) continue;
    const asar = import_node_path7.default.join(resources, "app.asar");
    return {
      kind: "msix",
      resources,
      asar,
      exe: import_node_path7.default.join(root, "app", "claude.exe"),
      version: readPackageVersion(asar),
      electron: readFileTrim(import_node_path7.default.join(root, "app", "version"))
    };
  }
  return null;
}
function findSquirrel() {
  const base = import_node_path7.default.join(process.env.LOCALAPPDATA || import_node_path7.default.join(import_node_os2.default.homedir(), "AppData", "Local"), "AnthropicClaude");
  let dirs = [];
  try {
    dirs = import_node_fs4.default.readdirSync(base).filter((d) => /^app-[\d.]+$/.test(d));
  } catch {
    return null;
  }
  dirs.sort((a, b) => compareVersions(b.slice(4), a.slice(4)));
  for (const d of dirs) {
    const resources = import_node_path7.default.join(base, d, "resources");
    if (!hasAsar(resources)) continue;
    const asar = import_node_path7.default.join(resources, "app.asar");
    return {
      kind: "squirrel",
      resources,
      asar,
      // The stub at the install root always starts the newest app-* folder.
      exe: import_node_fs4.default.existsSync(import_node_path7.default.join(base, "claude.exe")) ? import_node_path7.default.join(base, "claude.exe") : import_node_path7.default.join(base, d, "claude.exe"),
      version: readPackageVersion(asar),
      electron: readFileTrim(import_node_path7.default.join(base, d, "version"))
    };
  }
  return null;
}
function findMac() {
  for (const app8 of ["/Applications/Claude.app", import_node_path7.default.join(import_node_os2.default.homedir(), "Applications", "Claude.app")]) {
    const resources = import_node_path7.default.join(app8, "Contents", "Resources");
    if (!hasAsar(resources)) continue;
    const asar = import_node_path7.default.join(resources, "app.asar");
    let electron3 = "";
    try {
      const plist = import_node_fs4.default.readFileSync(
        import_node_path7.default.join(app8, "Contents", "Frameworks", "Electron Framework.framework", "Resources", "Info.plist"),
        "utf8"
      );
      electron3 = /<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] ?? "";
    } catch {
    }
    return { kind: "mac", resources, asar, exe: app8, version: readPackageVersion(asar), electron: electron3 };
  }
  return null;
}
function findLinux() {
  for (const resources of ["/usr/lib/claude-desktop/resources", "/opt/Claude/resources", "/usr/lib/claude-desktop"]) {
    if (!hasAsar(resources)) continue;
    const asar = import_node_path7.default.join(resources, "app.asar");
    return {
      kind: "linux",
      resources,
      asar,
      exe: import_node_path7.default.join(import_node_path7.default.dirname(resources), "claude-desktop"),
      version: readPackageVersion(asar),
      electron: readFileTrim(import_node_path7.default.join(import_node_path7.default.dirname(resources), "version"))
    };
  }
  return null;
}
function readFileTrim(file2) {
  try {
    return import_node_fs4.default.readFileSync(file2, "utf8").trim();
  } catch {
    return "";
  }
}
function pinnedResources() {
  return process.env.CLAUDIA_CLAUDE_RESOURCES || readFileTrim(paths.pin);
}
function fromPinned(resources) {
  if (!hasAsar(resources)) return null;
  const asar = import_node_path7.default.join(resources, "app.asar");
  const appDir3 = import_node_path7.default.dirname(resources);
  const exe = process.platform === "win32" ? import_node_path7.default.join(appDir3, "claude.exe") : process.platform === "darwin" ? import_node_path7.default.dirname(import_node_path7.default.dirname(resources)) : import_node_path7.default.join(appDir3, "claude");
  return {
    kind: "override",
    resources,
    asar,
    exe,
    version: readPackageVersion(asar),
    electron: readFileTrim(import_node_path7.default.join(appDir3, "version"))
  };
}
function scanExeForElectron(exe) {
  let fd;
  try {
    fd = import_node_fs4.default.openSync(exe, "r");
    const size = import_node_fs4.default.fstatSync(fd).size;
    const chunk = Buffer.alloc(8 * 1024 * 1024);
    const needle = Buffer.from("Electron/");
    for (let pos = 0; pos < size; pos += chunk.length - 64) {
      const n = import_node_fs4.default.readSync(fd, chunk, 0, chunk.length, pos);
      if (n <= 0) break;
      const view = chunk.subarray(0, n);
      let i = view.indexOf(needle);
      while (i !== -1) {
        const m = /^Electron\/(\d+\.\d+\.\d+)/.exec(view.subarray(i, i + 40).toString("latin1"));
        if (m) return m[1];
        i = view.indexOf(needle, i + 1);
      }
    }
  } catch {
  } finally {
    if (fd !== void 0) import_node_fs4.default.closeSync(fd);
  }
  return "";
}
function findClaude() {
  const pinned = pinnedResources();
  let found = pinned ? fromPinned(pinned) : null;
  if (!found) {
    if (process.platform === "win32") {
      const msix = findMsix();
      const squirrel = findSquirrel();
      found = msix && squirrel ? compareVersions(squirrel.version, msix.version) > 0 ? squirrel : msix : msix ?? squirrel;
    } else if (process.platform === "darwin") {
      found = findMac();
    } else {
      found = findLinux();
    }
  }
  if (found && !found.electron && process.platform !== "darwin" && import_node_fs4.default.existsSync(found.exe)) {
    found.electron = scanExeForElectron(found.exe);
  }
  return found;
}

// src/main/failsafe.ts
var import_node_child_process3 = require("node:child_process");
var import_node_fs5 = __toESM(require("node:fs"));
var import_node_os3 = __toESM(require("node:os"));
var import_node_path8 = __toESM(require("node:path"));
var import_electron3 = require("electron");
function claudeLinksIn(argv) {
  return argv.filter((a) => /^claude:\/\//i.test(a));
}
function recordFailure(reason, detail) {
  try {
    const prev = JSON.parse(import_node_fs5.default.readFileSync(paths.state, "utf8"));
    import_node_fs5.default.writeFileSync(paths.state, JSON.stringify({ ...prev, lastFailSafe: { at: Date.now(), reason, detail } }, null, 2));
  } catch {
    try {
      import_node_fs5.default.mkdirSync(paths.home, { recursive: true });
      import_node_fs5.default.writeFileSync(paths.state, JSON.stringify({ lastFailSafe: { at: Date.now(), reason, detail } }, null, 2));
    } catch {
    }
  }
}
function launchOfficialClaude(claude, links = []) {
  const link = links[0];
  const run = (cmd, args) => {
    const child = (0, import_node_child_process3.spawn)(cmd, args, { detached: true, stdio: "ignore", windowsHide: false });
    child.on("error", (e) => log.error("fail-safe launch failed:", cmd, e));
    child.unref();
  };
  try {
    if (process.platform === "win32") {
      const alias = import_node_path8.default.join(
        process.env.LOCALAPPDATA || import_node_path8.default.join(import_node_os3.default.homedir(), "AppData", "Local"),
        "Microsoft",
        "WindowsApps",
        "claude-desktop.exe"
      );
      if ((!claude || claude.kind === "msix") && import_node_fs5.default.existsSync(alias)) {
        run(alias, link ? ["--", link] : []);
        return true;
      }
      if (claude && claude.kind !== "msix" && import_node_fs5.default.existsSync(claude.exe)) {
        run(claude.exe, link ? [link] : []);
        return true;
      }
      if (!link) {
        run("explorer.exe", [`shell:AppsFolder\\${MSIX_FAMILY}!Claude`]);
        return true;
      }
      return false;
    }
    if (process.platform === "darwin") {
      const bundle = claude?.exe ?? "/Applications/Claude.app";
      run("/usr/bin/open", ["-a", bundle, ...link ? [link] : []]);
      return true;
    }
    if (claude && import_node_fs5.default.existsSync(claude.exe)) {
      run(claude.exe, link ? [link] : []);
      return true;
    }
  } catch (e) {
    log.error("fail-safe launch threw:", e);
  }
  return false;
}
var stepping = false;
function repairScript() {
  if (process.platform !== "win32") return null;
  const script = import_node_path8.default.join(import_node_path8.default.dirname(process.execPath), "install.ps1");
  return import_node_fs5.default.existsSync(script) ? script : null;
}
function canRepairInBackground(script) {
  try {
    return /\[switch\]\$Background/.test(import_node_fs5.default.readFileSync(script, "utf8"));
  } catch {
    return false;
  }
}
function repairInProgress() {
  try {
    const at = JSON.parse(import_node_fs5.default.readFileSync(paths.repairRunning, "utf8")).at;
    return typeof at === "number" && Date.now() - at < 20 * 6e4;
  } catch {
    return false;
  }
}
function runRepair(script, background) {
  const ps = import_node_path8.default.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", ...background ? ["-NonInteractive"] : [], "-File", script, "-Repair", "-Target", import_node_path8.default.dirname(script)];
  let stdio = "ignore";
  if (background) {
    args.push("-Background");
    try {
      import_node_fs5.default.mkdirSync(paths.logs, { recursive: true });
      import_node_fs5.default.rmSync(paths.repairResult, { force: true });
      import_node_fs5.default.writeFileSync(paths.repairRunning, JSON.stringify({ at: Date.now(), pid: process.pid }));
      const fd = import_node_fs5.default.openSync(import_node_path8.default.join(paths.logs, "repair.log"), "w");
      stdio = ["ignore", fd, fd];
    } catch (e) {
      log.warn("could not prepare the repair log:", e);
    }
  }
  const child = (0, import_node_child_process3.spawn)(ps, args, { detached: true, stdio, windowsHide: background });
  child.on("error", (e) => log.error("could not start the repair:", e));
  child.unref();
}
function offerRepair(detail, claude, argv, script) {
  void import_electron3.app.whenReady().then(() => {
    const links = claudeLinksIn(argv);
    const openClaude = () => {
      const launched = launchOfficialClaude(claude, links);
      import_electron3.app.exit(launched ? 0 : 1);
    };
    if (repairInProgress()) {
      log.info("a background repair is still running; opening the official Claude meanwhile");
      return openClaude();
    }
    const background = canRepairInBackground(script);
    const intro = `${detail}

Claudia needs the Electron that matches (about 150 MB) before it can run Claude again.`;
    let choice2;
    if (background) {
      choice2 = import_electron3.dialog.showMessageBoxSync({
        type: "info",
        title: "Claudia",
        message: "Claude was updated",
        detail: intro,
        buttons: [
          "Use Claude now\nOpens the official Claude right away and fixes Claudia in the background. A notification tells you when it's ready.",
          "Repair now\nFixes Claudia while you wait (about a minute), then opens it.",
          "Just open Claude\nOpens the official Claude and leaves Claudia as it is for now."
        ],
        defaultId: 0,
        cancelId: 2
      });
    } else {
      const old = import_electron3.dialog.showMessageBoxSync({
        type: "info",
        title: "Claudia",
        message: "Claude was updated",
        detail: `${intro}

Repair takes about a minute and restarts Claudia. Until then, Claude opens without Claudia.`,
        buttons: ["Repair now", "Open Claude without Claudia"],
        defaultId: 0,
        cancelId: 1,
        noLink: true
      });
      choice2 = old === 0 ? 1 : 2;
    }
    if (choice2 === 0) {
      log.info("repairing in the background; the official Claude opens meanwhile");
      runRepair(script, true);
      return openClaude();
    }
    if (choice2 === 1) {
      log.info("starting the repair");
      runRepair(script, false);
      import_electron3.app.exit(0);
      return;
    }
    openClaude();
  });
}
function failSafe(reason, detail, claude, argv = process.argv) {
  if (stepping) return;
  stepping = true;
  log.error(`fail-safe (${reason}): ${detail}`);
  recordFailure(reason, detail);
  const script = reason === "electron-mismatch" && process.env.CLAUDIA_NO_FAILSAFE_LAUNCH !== "1" ? repairScript() : null;
  if (script) return offerRepair(detail, claude, argv, script);
  const launched = process.env.CLAUDIA_NO_FAILSAFE_LAUNCH === "1" ? false : launchOfficialClaude(claude, claudeLinksIn(argv));
  if (!launched) log.error("could not start the official Claude either");
  import_electron3.app.exit(launched ? 0 : 1);
}

// src/main/mcpSync.ts
var import_node_fs6 = __toESM(require("node:fs"));
var import_node_os4 = __toESM(require("node:os"));
var import_node_path9 = __toESM(require("node:path"));
var CONFIG_NAME = "claude_desktop_config.json";
function officialConfigCandidates() {
  const home = import_node_os4.default.homedir();
  let list;
  if (process.platform === "win32") {
    const roaming = process.env.APPDATA || import_node_path9.default.join(home, "AppData", "Roaming");
    const local = process.env.LOCALAPPDATA || import_node_path9.default.join(home, "AppData", "Local");
    list = [
      import_node_path9.default.join(roaming, "Claude", CONFIG_NAME),
      import_node_path9.default.join(local, "Claude-Data", CONFIG_NAME),
      import_node_path9.default.join(local, "Packages", MSIX_FAMILY, "LocalCache", "Roaming", "Claude", CONFIG_NAME)
    ];
  } else if (process.platform === "darwin") {
    list = [import_node_path9.default.join(home, "Library", "Application Support", "Claude", CONFIG_NAME)];
  } else {
    list = [import_node_path9.default.join(process.env.XDG_CONFIG_HOME || import_node_path9.default.join(home, ".config"), "Claude", CONFIG_NAME)];
  }
  const mtime = (f) => {
    try {
      return import_node_fs6.default.statSync(f).mtimeMs;
    } catch {
      return -1;
    }
  };
  const existing = list.filter((f) => mtime(f) >= 0).sort((a, b) => mtime(b) - mtime(a));
  return existing.length ? existing : [list[0]];
}
function readJson(file2) {
  let text;
  try {
    text = import_node_fs6.default.readFileSync(file2, "utf8");
  } catch {
    return null;
  }
  try {
    const v = JSON.parse(text.replace(/^\uFEFF/, ""));
    return v && typeof v === "object" && !Array.isArray(v) ? v : "broken";
  } catch {
    return "broken";
  }
}
function canon(v) {
  if (v === void 0) return "";
  const sort = (x) => Array.isArray(x) ? x.map(sort) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x;
  return JSON.stringify(sort(v));
}
function writeServers(file2, current4, servers) {
  const next = { ...current4 ?? {} };
  if (servers === void 0) delete next.mcpServers;
  else next.mcpServers = servers;
  import_node_fs6.default.mkdirSync(import_node_path9.default.dirname(file2), { recursive: true });
  const tmp = `${file2}.claudia-${process.pid}.tmp`;
  import_node_fs6.default.writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
  import_node_fs6.default.renameSync(tmp, file2);
}
function startMcpSync(officialOverride, stateFile = import_node_path9.default.join(paths.home, "mcp-sync.json")) {
  const official = officialOverride || officialConfigCandidates()[0];
  const local = import_node_path9.default.join(paths.profile, CONFIG_NAME);
  const loadLast = () => {
    try {
      const v = JSON.parse(import_node_fs6.default.readFileSync(stateFile, "utf8"));
      return v && v.official === official && typeof v.last === "string" ? v.last : null;
    } catch {
      return null;
    }
  };
  let last = loadLast();
  const remember = (value) => {
    if (value === last) return;
    last = value;
    try {
      import_node_fs6.default.mkdirSync(import_node_path9.default.dirname(stateFile), { recursive: true });
      import_node_fs6.default.writeFileSync(stateFile, JSON.stringify({ official, last: value }) + "\n");
    } catch (e) {
      log.warn("could not save the MCP sync state:", e);
    }
  };
  const sync2 = (why) => {
    const o = readJson(official);
    const l = readJson(local);
    if (o === "broken" || l === "broken") return;
    const os5 = o?.mcpServers;
    const ls = l?.mcpServers;
    const co = canon(os5);
    const cl = canon(ls);
    if (co === cl) {
      remember(co);
      return;
    }
    if (o === null) {
      remember(cl);
      return;
    }
    try {
      if (last === null || co !== last) {
        writeServers(local, l, os5);
        remember(co);
        log.info(`MCP servers synced official → Claudia (${why})`);
      } else {
        writeServers(official, o, ls);
        remember(cl);
        log.info(`MCP servers synced Claudia → official (${why})`);
      }
    } catch (e) {
      log.warn("MCP config sync failed:", e);
    }
  };
  try {
    import_node_fs6.default.mkdirSync(paths.profile, { recursive: true });
    sync2("launch");
  } catch (e) {
    log.warn("MCP config sync failed at launch:", e);
  }
  const listener = () => sync2("changed");
  import_node_fs6.default.watchFile(official, { interval: 2e3 }, listener);
  import_node_fs6.default.watchFile(local, { interval: 2e3 }, listener);
  return {
    official,
    local,
    stop() {
      import_node_fs6.default.unwatchFile(official, listener);
      import_node_fs6.default.unwatchFile(local, listener);
      sync2("quit");
    }
  };
}

// src/main/natives.ts
var import_node_child_process4 = __toESM(require("node:child_process"));
var import_node_crypto3 = __toESM(require("node:crypto"));
var import_node_fs7 = __toESM(require("node:fs"));
var import_node_path10 = __toESM(require("node:path"));
var norm = (p) => import_node_path10.default.resolve(p).toLowerCase();
function mirrorId(claude) {
  const hash = import_node_crypto3.default.createHash("sha256").update(norm(claude.resources)).digest("hex").slice(0, 10);
  return `${claude.version || "unknown"}-${hash}`;
}
function prune(root, keep) {
  for (const name of safeReaddir(root)) {
    if (name === keep) continue;
    try {
      import_node_fs7.default.rmSync(import_node_path10.default.join(root, name), { recursive: true, force: true });
    } catch {
    }
  }
}
function safeReaddir(dir) {
  try {
    return import_node_fs7.default.readdirSync(dir);
  } catch {
    return [];
  }
}
function prepareNatives(claude) {
  if (process.platform !== "win32" || claude.kind !== "msix") return;
  const unpacked = import_node_path10.default.join(claude.resources, "app.asar.unpacked");
  const root = paths.natives;
  const id = mirrorId(claude);
  const mirror = import_node_path10.default.join(root, id);
  if (!import_node_fs7.default.existsSync(import_node_path10.default.join(mirror, ".complete"))) {
    const staging = `${mirror}.tmp-${process.pid}`;
    import_node_fs7.default.rmSync(staging, { recursive: true, force: true });
    import_node_fs7.default.mkdirSync(staging, { recursive: true });
    if (import_node_fs7.default.existsSync(unpacked)) import_node_fs7.default.cpSync(unpacked, import_node_path10.default.join(staging, "app.asar.unpacked"), { recursive: true });
    for (const name of safeReaddir(claude.resources)) {
      if (/\.(exe|dll)$/i.test(name)) import_node_fs7.default.copyFileSync(import_node_path10.default.join(claude.resources, name), import_node_path10.default.join(staging, name));
    }
    import_node_fs7.default.writeFileSync(import_node_path10.default.join(staging, ".complete"), "");
    import_node_fs7.default.rmSync(mirror, { recursive: true, force: true });
    import_node_fs7.default.renameSync(staging, mirror);
    prune(root, id);
    log.info("mirrored Claude native modules to", mirror);
  }
  const source = norm(claude.resources) + import_node_path10.default.sep;
  const map = (file2) => {
    if (typeof file2 !== "string") return file2;
    const resolved = norm(import_node_path10.default.toNamespacedPath(file2).replace(/^\\\\\?\\/, ""));
    if (!resolved.startsWith(source)) return file2;
    const candidate = import_node_path10.default.join(mirror, import_node_path10.default.resolve(file2).slice(source.length));
    return import_node_fs7.default.existsSync(candidate) ? candidate : file2;
  };
  const dlopen = process.dlopen;
  process.dlopen = function claudiaDlopen(module2, filename, flags2) {
    const mapped = map(filename);
    return flags2 === void 0 ? dlopen.call(this, module2, mapped) : dlopen.call(this, module2, mapped, flags2);
  };
  const cp = import_node_child_process4.default;
  for (const fn of ["spawn", "spawnSync", "execFile", "execFileSync"]) {
    const orig = cp[fn];
    cp[fn] = function(file2, ...rest) {
      return orig.call(this, typeof file2 === "string" ? map(file2) : file2, ...rest);
    };
  }
}

// src/main/readyMode.ts
var import_node_fs9 = __toESM(require("node:fs"));
var import_node_path12 = __toESM(require("node:path"));
var import_electron4 = require("electron");

// src/main/officialClaude.ts
var import_node_fs8 = __toESM(require("node:fs"));
var import_node_path11 = __toESM(require("node:path"));
function officialExes(claude, readdir = (d) => import_node_fs8.default.readdirSync(d), platform = process.platform) {
  if (!claude?.exe || platform !== "win32") return [];
  const p = platform === process.platform ? import_node_path11.default : import_node_path11.default.win32;
  const exes = /* @__PURE__ */ new Set([p.resolve(claude.exe)]);
  if (claude.kind === "squirrel") {
    exes.add(p.resolve(p.dirname(claude.resources), "claude.exe"));
    const root = p.dirname(p.dirname(claude.resources));
    try {
      for (const d of readdir(root)) if (/^app-[\d.]+$/.test(d)) exes.add(p.resolve(root, d, "claude.exe"));
    } catch {
    }
  }
  return [...exes];
}
var FIND_MAIN = (exes) => `
$exes = @(${exes.map(psString).join(", ")})
$main = @(Get-CimInstance Win32_Process -Filter "Name = 'claude.exe'" -ErrorAction SilentlyContinue | Where-Object {
  $_.ExecutablePath -and ($exes -contains $_.ExecutablePath) -and ($_.CommandLine -notmatch '--type=')
})
`;
var RESTART_MANAGER_CS = `
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public static class ClaudiaRm {
  [StructLayout(LayoutKind.Sequential)]
  public struct RM_UNIQUE_PROCESS { public int dwProcessId; public System.Runtime.InteropServices.ComTypes.FILETIME ProcessStartTime; }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint handle, int flags, StringBuilder key);
  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint handle);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  static extern int RmRegisterResources(uint handle, uint nFiles, string[] files, uint nApps, [In] RM_UNIQUE_PROCESS[] apps, uint nServices, string[] services);
  [DllImport("rstrtmgr.dll")] static extern int RmShutdown(uint handle, uint flags, IntPtr status);
  public static int Close(int[] pids) {
    var apps = new RM_UNIQUE_PROCESS[pids.Length];
    for (int i = 0; i < pids.Length; i++) {
      long ft = Process.GetProcessById(pids[i]).StartTime.ToFileTime();
      apps[i].dwProcessId = pids[i];
      apps[i].ProcessStartTime.dwLowDateTime = (int)(ft & 0xFFFFFFFF);
      apps[i].ProcessStartTime.dwHighDateTime = (int)(ft >> 32);
    }
    uint h; var key = new StringBuilder(64);
    int r = RmStartSession(out h, 0, key);
    if (r != 0) return r;
    try {
      r = RmRegisterResources(h, 0, null, (uint)apps.Length, apps, 0, null);
      if (r != 0) return r;
      return RmShutdown(h, 0, IntPtr.Zero); // 0 = ask nicely; RmForceShutdown is never used
    } finally { RmEndSession(h); }
  }
}
`;
async function officialRunning(exes) {
  if (process.platform !== "win32" || !exes.length) return false;
  const out = await powershell(`${FIND_MAIN(exes)}
$main.Count`, 3e4);
  return Number(out) > 0;
}
async function closeOfficial(exes, waitMs = 3e4) {
  if (process.platform !== "win32" || !exes.length) return true;
  const out = await powershell(
    `${FIND_MAIN(exes)}
if ($main.Count -eq 0) { 'none'; return }
Add-Type -TypeDefinition @'
${RESTART_MANAGER_CS}
'@
[ClaudiaRm]::Close([int[]]@($main | ForEach-Object { [int]$_.ProcessId }))`,
    6e4
  );
  log.info(`asked the official Claude to close (Restart Manager: ${out || "no answer"})`);
  if (out === "none") return true;
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    if (!await officialRunning(exes)) return true;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

// src/main/readyMode.ts
var POLL_MS = 6e4;
var LINGER_MS = 10 * 6e4;
var MAX_MS = 12 * 36e5;
function readRepairResult() {
  try {
    const r = JSON.parse(import_node_fs9.default.readFileSync(paths.repairResult, "utf8").replace(/^﻿/, ""));
    if (typeof r?.ok !== "boolean") return null;
    return { ok: r.ok, message: String(r.message ?? ""), at: Number(r.at) || 0 };
  } catch {
    return null;
  }
}
function claudiaStartedSince(since) {
  try {
    const boot = JSON.parse(import_node_fs9.default.readFileSync(paths.state, "utf8")).boot;
    return typeof boot?.at === "number" && boot.at > since && boot.attempts === 0;
  } catch {
    return false;
  }
}
function readyMode(claude) {
  import_electron4.app.setPath("userData", import_node_path12.default.join(paths.home, "helper"));
  if (process.platform === "win32") import_electron4.app.setAppUserModelId(CLAUDIA_AUMID);
  if (!import_electron4.app.requestSingleInstanceLock()) {
    import_electron4.app.exit(0);
    return;
  }
  const started2 = Date.now();
  const result = readRepairResult() ?? { ok: false, message: "The repair didn't say how it went.", at: 0 };
  const exes = officialExes(claude);
  const testing = process.env.CLAUDIA_NO_FAILSAFE_LAUNCH === "1";
  const iconFile = import_node_path12.default.join(__dirname, "assets", "brand", "icons", process.platform === "win32" ? "claudia-dark.ico" : "claudia-dark.png");
  const icon = import_node_fs9.default.existsSync(iconFile) ? import_electron4.nativeImage.createFromPath(iconFile) : void 0;
  let tray = null;
  let note = null;
  let switching = false;
  const quit = (why) => {
    log.info(`ready helper: done (${why})`);
    tray?.destroy();
    import_electron4.app.exit(0);
  };
  const openClaudia = () => {
    if (testing) return quit("would start Claudia now");
    import_electron4.app.relaunch({ args: [] });
    quit("starting Claudia");
  };
  const act = async () => {
    if (!result.ok) {
      void import_electron4.shell.openPath(import_node_path12.default.join(paths.logs, "repair.log"));
      return quit("opened the repair log");
    }
    if (switching) return;
    switching = true;
    tray?.setToolTip("Claudia: closing Claude…");
    const closed = await closeOfficial(exes);
    if (!closed) {
      log.warn("ready helper: the official Claude is still open");
      new import_electron4.Notification({
        title: "Claude is still open",
        body: "It didn't close by itself (it may be busy). Claudia opens anyway; close Claude when you're done.",
        icon
      }).show();
    }
    openClaudia();
  };
  import_electron4.app.whenReady().then(async () => {
    const claudeOpen = await officialRunning(exes);
    const title = result.ok ? "Claudia is fixed" : "Claudia couldn't fix itself";
    const body = result.ok ? claudeOpen ? "Click to close Claude and switch to Claudia. Your tabs come back; drafts you haven't sent stay in Claude." : "Click to open Claudia." : `${result.message || "Something went wrong."} Click to see what happened.`;
    log.info(`ready helper: ${title} (official Claude ${claudeOpen ? "open" : "closed"})`);
    try {
      tray = new import_electron4.Tray(icon ?? import_electron4.nativeImage.createEmpty());
      tray.setToolTip(`Claudia: ${title.toLowerCase()}`);
      tray.on("click", () => void act());
      tray.setContextMenu(
        import_electron4.Menu.buildFromTemplate([
          { label: result.ok ? "Switch to Claudia now" : "Show what went wrong", click: () => void act() },
          { label: "Not now", click: () => quit("not now") }
        ])
      );
    } catch (e) {
      log.warn("ready helper: no tray icon:", e);
    }
    if (import_electron4.Notification.isSupported()) {
      note = new import_electron4.Notification({ title, body, icon, timeoutType: "never" });
      note.on("click", () => void act());
      note.show();
    }
    if (process.env.CLAUDIA_READY_TEST_CLICK === "1") setTimeout(() => void act(), 1500);
    const poll = async () => {
      if (switching) return;
      const age = Date.now() - started2;
      if (age > MAX_MS) return quit("waited long enough");
      if (claudiaStartedSince(started2)) return quit("Claudia was started");
      if (age > LINGER_MS && !(result.ok && await officialRunning(exes))) return quit("nothing left to switch");
    };
    setInterval(() => void poll(), Number(process.env.CLAUDIA_READY_POLL_MS) || POLL_MS);
  });
}

// src/main/pluginHost.ts
var import_node_fs11 = __toESM(require("node:fs"));
var import_node_path14 = __toESM(require("node:path"));

// src/main/settingsStore.ts
var import_node_fs10 = __toESM(require("node:fs"));
var import_node_path13 = __toESM(require("node:path"));

// src/shared/updates.ts
var REPO = { owner: "MatthiasLubbertsen", name: "claudia" };
var UPDATER_PROTOCOL = 1;
var CHANNELS = ["stable", "main", "pr"];
var DEFAULT_UPDATES = { channel: "stable", pr: 0, prSha: "", auto: true };
var record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function normalizeUpdates(v) {
  const src = record(v) ? v : {};
  const channel2 = CHANNELS.includes(src.channel) ? src.channel : DEFAULT_UPDATES.channel;
  const pr = typeof src.pr === "number" && Number.isInteger(src.pr) && src.pr > 0 && src.pr < 1e7 ? src.pr : 0;
  return {
    channel: channel2 === "pr" && !pr ? "stable" : channel2,
    pr,
    prSha: channel2 === "pr" && typeof src.prSha === "string" && /^[0-9a-f]{40}$/.test(src.prSha) ? src.prSha : "",
    auto: typeof src.auto === "boolean" ? src.auto : DEFAULT_UPDATES.auto
  };
}
var EMPTY_STATE = { active: null, previous: null, trial: null, bad: [], reverted: null };
var SHA = /^[0-9a-f]{40}$/;
var buildId = (sha) => sha.slice(0, 12);
var shortSha = (sha) => sha.slice(0, 7);
function parseBuild(v) {
  if (!record(v)) return null;
  const { sha, channel: channel2 } = v;
  if (typeof sha !== "string" || !SHA.test(sha) || !CHANNELS.includes(channel2)) return null;
  const str2 = (x) => typeof x === "string" ? x.slice(0, 500) : void 0;
  return {
    id: buildId(sha),
    sha,
    channel: channel2,
    version: str2(v.version) ?? "0.0.0",
    label: str2(v.label) ?? shortSha(sha),
    pr: typeof v.pr === "number" ? v.pr : void 0,
    title: str2(v.title),
    author: str2(v.author),
    url: str2(v.url),
    installedAt: typeof v.installedAt === "number" ? v.installedAt : 0
  };
}
function parseState(text) {
  let raw;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  if (!record(raw)) return structuredClone(EMPTY_STATE);
  const active = parseBuild(raw.active);
  const trial = record(raw.trial) && typeof raw.trial.id === "string" && typeof raw.trial.attempts === "number" ? { id: raw.trial.id, attempts: Math.max(0, Math.floor(raw.trial.attempts)) } : null;
  const reverted = record(raw.reverted) && typeof raw.reverted.id === "string" && typeof raw.reverted.at === "number" ? { id: raw.reverted.id, label: String(raw.reverted.label ?? raw.reverted.id), at: raw.reverted.at } : null;
  return {
    active,
    previous: parseBuild(raw.previous),
    trial: trial && active && trial.id === active.id ? trial : null,
    bad: Array.isArray(raw.bad) ? raw.bad.filter((x) => typeof x === "string").slice(-50) : [],
    reverted
  };
}
function confirmStarted(read2, runningId) {
  if (!read2.trial || !runningId || read2.trial.id !== runningId) return null;
  return { ...structuredClone(read2), trial: null };
}
function activate(read2, build) {
  const state = structuredClone(read2);
  const lastGood = state.trial ? state.previous : state.active;
  state.active = build;
  state.previous = build ? lastGood : null;
  state.trial = build ? { id: build.id, attempts: 0 } : null;
  state.bad = state.bad.filter((id) => id !== build?.id);
  return state;
}
function removable(names, state, runningId) {
  const keep = new Set([state.active?.id, state.previous?.id, runningId].filter(Boolean));
  return names.filter((n) => {
    if (n === "state.json") return false;
    if (n.endsWith(".part") || n.endsWith(".tmp")) return true;
    return !keep.has(n);
  });
}
function compareVersions2(a, b) {
  const parse = (v) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(v.trim());
    return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? "" } : null;
  };
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] > y.n[i] ? 1 : -1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre > y.pre ? 1 : -1;
}
function decide(sel, cur, remote) {
  const { active } = cur;
  if (sel.channel === "stable") {
    if (!remote || compareVersions2(remote.version, cur.builtinVersion) <= 0) {
      if (!active) return { action: "none", reason: `You're on the newest stable version (${cur.builtinVersion}).` };
      return { action: "builtin", reason: `Going back to the installed copy (${cur.builtinVersion}).` };
    }
  } else if (!remote) {
    return { action: "none", reason: "Nothing found." };
  }
  const r = remote;
  if (active && active.sha === r.sha) {
    if (active.channel !== r.channel || active.pr !== r.pr) return { action: "relabel", remote: r, reason: `${r.label} is already downloaded.` };
    if (r.state && r.state !== "open") return { action: "none", reason: `PR #${r.pr} was ${r.state}. Switch back to stable when you're done testing.` };
    return { action: "none", reason: `You're up to date (${r.label}).` };
  }
  if (r.state && r.state !== "open" && active?.pr !== r.pr) {
    return { action: "none", reason: `PR #${r.pr} was ${r.state}; there's nothing to test anymore.` };
  }
  if (!r.version) return { action: "none", reason: `${r.label} has no Claudia build in it (no app folder).` };
  if (r.updater < UPDATER_PROTOCOL) {
    return { action: "none", reason: `${r.label} is from before Claudia could update itself, so it couldn't switch back. Not installing it.` };
  }
  if (cur.bad.includes(buildId(r.sha))) return { action: "none", reason: `${r.label} failed to start before, so Claudia won't install it by itself.` };
  if (sel.channel === "pr" && r.sha !== sel.prSha) {
    return {
      action: "approve",
      remote: r,
      reason: `PR #${r.pr} has new commits since the one you approved (now ${shortSha(r.sha)}). Look at them on GitHub, then approve them here to install.`
    };
  }
  return { action: "install", remote: r, reason: `${r.label} is available.` };
}
function buildFrom(remote, now = Date.now()) {
  return {
    id: buildId(remote.sha),
    sha: remote.sha,
    channel: remote.channel,
    version: remote.version,
    label: remote.label,
    pr: remote.pr,
    title: remote.title,
    author: remote.author,
    url: remote.url,
    installedAt: now
  };
}
function safeAppPath(p) {
  if (typeof p !== "string" || p.length > 240 || !p.startsWith("app/")) return null;
  const parts = p.split("/");
  if (parts.length < 2 || parts.length > 12) return null;
  for (const s of parts) {
    if (!s || s === "." || s === ".." || !/^[A-Za-z0-9._@+ -]+$/.test(s) || s.endsWith(".") || s.endsWith(" ")) return null;
  }
  return p;
}

// src/shared/settings.ts
var DEFAULT_SETTINGS = {
  plugins: {},
  loader: { ownClaudeLinks: true, updates: { ...DEFAULT_UPDATES } }
};
var record2 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function normalizeValue(setting, value) {
  switch (setting.type) {
    case "boolean":
      return typeof value === "boolean" ? value : setting.default;
    case "number": {
      let n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
      if (!Number.isFinite(n)) return setting.default;
      if (setting.min !== void 0) n = Math.max(setting.min, n);
      if (setting.max !== void 0) n = Math.min(setting.max, n);
      return n;
    }
    case "select":
      if (typeof value !== "string") return setting.default;
      if (setting.dynamicOptions) return value.slice(0, 200);
      return setting.options.some((o) => o.value === value) ? value : setting.default;
    case "color":
      return typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value) ? value : setting.default;
    case "text":
      return typeof value === "string" ? value.slice(0, setting.maxLength ?? 1e4) : setting.default;
    default:
      return typeof value === "string" ? value : setting.default;
  }
}
function pluginConfig(schema, defaultEnabled, stored) {
  const src = record2(stored) ? stored : {};
  const out = { enabled: typeof src.enabled === "boolean" ? src.enabled : defaultEnabled };
  for (const [key, setting] of Object.entries(schema)) out[key] = normalizeValue(setting, src[key]);
  return out;
}
function parseSettings(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!record2(raw)) return null;
  const plugins = record2(raw.plugins) ? raw.plugins : {};
  const loader = record2(raw.loader) ? raw.loader : {};
  return {
    plugins,
    loader: {
      ownClaudeLinks: typeof loader.ownClaudeLinks === "boolean" ? loader.ownClaudeLinks : DEFAULT_SETTINGS.loader.ownClaudeLinks,
      updates: normalizeUpdates(loader.updates)
    }
  };
}

// src/main/settingsStore.ts
var current2 = structuredClone(DEFAULT_SETTINGS);
var lastWritten = "";
var listeners = /* @__PURE__ */ new Set();
function read() {
  let text;
  try {
    text = import_node_fs10.default.readFileSync(paths.settings, "utf8");
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const parsed = parseSettings(text.replace(/^﻿/, ""));
  if (!parsed) log.warn("settings.json does not parse; keeping the previous settings");
  return parsed;
}
function write2(next) {
  const text = JSON.stringify(next, null, 2) + "\n";
  import_node_fs10.default.mkdirSync(import_node_path13.default.dirname(paths.settings), { recursive: true });
  const tmp = `${paths.settings}.${process.pid}.tmp`;
  import_node_fs10.default.writeFileSync(tmp, text);
  import_node_fs10.default.renameSync(tmp, paths.settings);
  lastWritten = text;
}
function emit(next, prev) {
  for (const l of listeners) {
    try {
      l(next, prev);
    } catch (e) {
      log.warn("settings listener failed:", e);
    }
  }
}
var settingsStore = {
  load() {
    current2 = read() ?? current2;
    import_node_fs10.default.watchFile(paths.settings, { interval: 1500 }, () => {
      let text = "";
      try {
        text = import_node_fs10.default.readFileSync(paths.settings, "utf8");
      } catch {
      }
      if (text === lastWritten) return;
      const next = read();
      if (!next) return;
      const prev = current2;
      current2 = next;
      emit(next, prev);
    });
    return current2;
  },
  get() {
    return current2;
  },
  update(mutate) {
    const prev = current2;
    const draft = structuredClone(current2);
    mutate(draft);
    current2 = draft;
    try {
      write2(draft);
    } catch (e) {
      log.error("could not save settings:", e);
    }
    emit(draft, prev);
  },
  setPlugin(id, key, value) {
    settingsStore.update((d) => {
      d.plugins[id] = { ...d.plugins[id], [key]: value };
    });
  },
  onChange(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  }
};

// src/main/pluginHost.ts
var pages = /* @__PURE__ */ new Set();
var builtinMetas = [];
var metas = [];
var mains = /* @__PURE__ */ new Map();
var ctxs = /* @__PURE__ */ new Map();
var disposers = /* @__PURE__ */ new Map();
var seenContents = /* @__PURE__ */ new WeakSet();
var safeMode = false;
var isAllowed = () => false;
function configFor(id) {
  const meta = metas.find((m) => m.id === id);
  if (!meta) return { enabled: false };
  const cfg = pluginConfig(meta.settings, meta.defaultEnabled, settingsStore.get().plugins[id]);
  if (safeMode) cfg.enabled = false;
  return cfg;
}
var isEnabled = (id) => configFor(id).enabled;
function send(contents, message) {
  if (!contents.isDestroyed()) contents.send("claudia:event", message);
}
function broadcast(message) {
  for (const c of pages) send(c, message);
}
function ctxFor(id) {
  let ctx = ctxs.get(id);
  if (ctx) return ctx;
  ctx = {
    id,
    settings: () => configFor(id),
    emit: (event, payload) => broadcast({ kind: "plugin", plugin: id, event, payload }),
    emitTo: (contents, event, payload) => send(contents, { kind: "plugin", plugin: id, event, payload }),
    isClaudePage: (contents) => pages.has(contents),
    log: (...a) => log.info(`[${id}]`, ...a)
  };
  ctxs.set(id, ctx);
  return ctx;
}
function guard(id, what, fn) {
  try {
    return fn();
  } catch (e) {
    log.error(`plugin ${id} ${what} failed:`, e);
    return void 0;
  }
}
function startMain(id) {
  const plugin2 = mains.get(id);
  if (!plugin2 || disposers.has(id)) return;
  const dispose = guard(id, "ready", () => plugin2.ready?.(ctxFor(id)));
  disposers.set(id, typeof dispose === "function" ? dispose : () => {
  });
  for (const c of pages) guard(id, "contents", () => plugin2.contents?.(ctxFor(id), c));
}
function stopMain(id) {
  const dispose = disposers.get(id);
  if (!dispose) return;
  disposers.delete(id);
  guard(id, "stop", dispose);
}
var pluginHost = {
  init(opts) {
    builtinMetas = opts.metas;
    metas = [...builtinMetas];
    safeMode = opts.safeMode;
    isAllowed = opts.isAllowed;
    for (const m of opts.mains) mains.set(m.id, m);
    addContextMenuHook((params, contents) => {
      const items = [];
      if (!pages.has(contents)) return items;
      for (const [id, plugin2] of mains) {
        if (!plugin2.contextMenu || !disposers.has(id)) continue;
        items.push(...guard(id, "contextMenu", () => plugin2.contextMenu(ctxFor(id), params, contents)) ?? []);
      }
      return items;
    });
  },
  /** Before app-ready. */
  boot() {
    for (const [id, plugin2] of mains) if (isEnabled(id)) guard(id, "boot", () => plugin2.boot?.(ctxFor(id)));
  },
  /** After app-ready. */
  ready() {
    for (const id of mains.keys()) if (isEnabled(id)) startMain(id);
    settingsStore.onChange((next, prev) => {
      for (const id of mains.keys()) {
        const was = metas.find((m) => m.id === id);
        if (!was) continue;
        const prevCfg = pluginConfig(was.settings, was.defaultEnabled, prev.plugins[id]);
        const before = prevCfg.enabled && !safeMode;
        const after = isEnabled(id);
        if (before && !after) stopMain(id);
        if (!before && after) startMain(id);
        if (before && after && disposers.has(id) && JSON.stringify(prevCfg) !== JSON.stringify(configFor(id))) {
          guard(id, "settingsChanged", () => mains.get(id)?.settingsChanged?.(ctxFor(id)));
        }
      }
      broadcast({ kind: "settings", settings: next });
    });
  },
  /** A page ran claudia:boot: it shows claude.ai with Claudia's runtime. */
  addPage(contents) {
    pages.add(contents);
    if (seenContents.has(contents)) return;
    seenContents.add(contents);
    contents.once("destroyed", () => pages.delete(contents));
    contents.on("did-navigate", (_e, url) => {
      if (!isAllowed(url)) pages.delete(contents);
    });
    for (const [id, plugin2] of mains) if (disposers.has(id)) guard(id, "contents", () => plugin2.contents?.(ctxFor(id), contents));
  },
  /** User plugins (renderer-only) next to the built-ins. An id a built-in has is ignored. */
  setUserMetas(user) {
    const taken = new Set(builtinMetas.map((m) => m.id));
    metas = [...builtinMetas, ...user.filter((m) => !taken.has(m.id))];
  },
  isPage: (contents) => pages.has(contents),
  pages: () => [...pages],
  metas: () => metas,
  hasMain: (id) => mains.has(id),
  async rpc(id, method, args, sender) {
    const plugin2 = mains.get(id);
    const fn = plugin2?.rpc?.[method];
    if (!fn || !Object.hasOwn(plugin2.rpc, method)) throw new Error(`no such call: ${id}.${method}`);
    if (!isEnabled(id)) throw new Error(`${id} is turned off`);
    return await fn(ctxFor(id), Array.isArray(args) ? args : [], sender);
  }
};
var safeId = (id) => id.replace(/[^\w-]/g, "_");
var storeCache = /* @__PURE__ */ new Map();
function storeFile(id) {
  return import_node_path14.default.join(paths.pluginData, `${safeId(id)}.json`);
}
function loadStore(id) {
  let s = storeCache.get(id);
  if (s) return s;
  try {
    s = JSON.parse(import_node_fs11.default.readFileSync(storeFile(id), "utf8"));
    if (!s || typeof s !== "object" || Array.isArray(s)) s = {};
  } catch {
    s = {};
  }
  storeCache.set(id, s);
  return s;
}
var pluginStorage = {
  get(id, key) {
    return loadStore(id)[key];
  },
  set(id, key, value) {
    const text = JSON.stringify(value ?? null);
    if (text.length > 1e6) return false;
    const s = loadStore(id);
    if (value === void 0 || value === null) delete s[key];
    else s[key] = JSON.parse(text);
    try {
      import_node_fs11.default.mkdirSync(paths.pluginData, { recursive: true });
      const file2 = storeFile(id);
      import_node_fs11.default.writeFileSync(`${file2}.tmp`, JSON.stringify(s));
      import_node_fs11.default.renameSync(`${file2}.tmp`, file2);
      return true;
    } catch (e) {
      log.warn(`storage write for ${id} failed:`, e);
      return false;
    }
  }
};

// src/main/popouts.ts
var set = /* @__PURE__ */ new WeakSet();
var popouts = {
  add(contents) {
    set.add(contents);
  },
  has(contents) {
    return set.has(contents);
  }
};

// src/main/session.ts
var import_node_fs14 = __toESM(require("node:fs"));
var import_node_path17 = __toESM(require("node:path"));
var import_electron5 = require("electron");
var import_node_url = require("node:url");

// src/main/themesStore.ts
var import_node_fs12 = __toESM(require("node:fs"));
var import_node_path15 = __toESM(require("node:path"));
var builtins = [];
function setBuiltinThemes(list) {
  builtins = Object.entries(list).map(([id, theme]) => ({ id, source: "builtin", theme }));
}
function loadThemes() {
  const byId = new Map(builtins.map((t) => [t.id, t]));
  let names = [];
  try {
    names = import_node_fs12.default.readdirSync(paths.userThemes).filter((n) => n.toLowerCase().endsWith(".json"));
  } catch {
  }
  for (const name of names) {
    const id = name.slice(0, -5).toLowerCase().replace(/[^\w-]+/g, "-");
    try {
      const text = import_node_fs12.default.readFileSync(import_node_path15.default.join(paths.userThemes, name), "utf8").replace(/^﻿/, "");
      if (text.length > 512e3) throw new Error("too big");
      const theme = JSON.parse(text);
      if (!theme || typeof theme !== "object" || Array.isArray(theme)) throw new Error("not an object");
      byId.set(id, { id, source: "user", theme });
    } catch (e) {
      log.warn(`theme ${name} skipped:`, e instanceof Error ? e.message : e);
    }
  }
  return [...byId.values()].sort((a, b) => String(a.theme.name ?? a.id).localeCompare(String(b.theme.name ?? b.id)));
}

// src/main/userPlugins.ts
var import_node_fs13 = __toESM(require("node:fs"));
var import_node_path16 = __toESM(require("node:path"));
var USER_PREFIX = "user:";
var MAX_META_BYTES = 256e3;
var MAX_CODE_BYTES = 2e6;
var FOLDER_RE = /^[A-Za-z0-9][\w.-]{0,63}$/;
var KEY_RE = /^[A-Za-z_]\w{0,63}$/;
var record3 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function str(v, what, max, required = false) {
  if (v === void 0 || v === null) {
    if (required) throw new Error(`${what} is missing`);
    return void 0;
  }
  if (typeof v !== "string") throw new Error(`${what} has to be text`);
  if (required && !v.trim()) throw new Error(`${what} is empty`);
  if (v.length > max) throw new Error(`${what} is longer than ${max} characters`);
  return v;
}
function num(v, what) {
  if (v === void 0) return void 0;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${what} has to be a number`);
  return v;
}
function parseSetting(key, raw) {
  const at = `setting "${key}"`;
  if (!record3(raw)) throw new Error(`${at} has to be an object`);
  const base = {
    label: str(raw.label, `${at}: label`, 200, true),
    description: str(raw.description, `${at}: description`, 1e3),
    hidden: raw.hidden === void 0 ? void 0 : raw.hidden === true
  };
  let s;
  switch (raw.type) {
    case "boolean":
      if (typeof raw.default !== "boolean") throw new Error(`${at}: default has to be true or false`);
      s = { ...base, type: "boolean", default: raw.default };
      break;
    case "number":
      s = {
        ...base,
        type: "number",
        default: num(raw.default, `${at}: default`) ?? NaN,
        min: num(raw.min, `${at}: min`),
        max: num(raw.max, `${at}: max`),
        step: num(raw.step, `${at}: step`)
      };
      if (!Number.isFinite(s.default)) throw new Error(`${at}: default is missing`);
      break;
    case "text":
      s = {
        ...base,
        type: "text",
        default: str(raw.default, `${at}: default`, 1e4) ?? "",
        maxLength: num(raw.maxLength, `${at}: maxLength`),
        placeholder: str(raw.placeholder, `${at}: placeholder`, 200)
      };
      break;
    case "textarea":
      s = { ...base, type: "textarea", default: str(raw.default, `${at}: default`, 1e5) ?? "", placeholder: str(raw.placeholder, `${at}: placeholder`, 200) };
      break;
    case "color":
      s = { ...base, type: "color", default: str(raw.default, `${at}: default`, 9, true) };
      break;
    case "select": {
      const dynamic = raw.dynamicOptions === void 0 ? void 0 : raw.dynamicOptions;
      if (dynamic !== void 0 && dynamic !== "themes") throw new Error(`${at}: dynamicOptions can only be "themes"`);
      const list = raw.options ?? [];
      if (!Array.isArray(list) || list.length > 200) throw new Error(`${at}: options has to be a list (at most 200)`);
      const options = list.map((o, i) => {
        if (!record3(o)) throw new Error(`${at}: option ${i + 1} has to be an object`);
        return { value: str(o.value, `${at}: option ${i + 1} value`, 200, true), label: str(o.label, `${at}: option ${i + 1} label`, 200, true) };
      });
      if (!options.length && !dynamic) throw new Error(`${at}: has no options`);
      s = { ...base, type: "select", default: str(raw.default, `${at}: default`, 200, true), options, dynamicOptions: dynamic };
      break;
    }
    case "file":
      throw new Error(`${at}: user plugins can't have file settings`);
    default:
      throw new Error(`${at}: unknown type ${JSON.stringify(raw.type)}`);
  }
  for (const k of Object.keys(s)) if (s[k] === void 0) delete s[k];
  const allowed = normalizeValue(s, s.default) === s.default && (s.type !== "select" || !!s.dynamicOptions || s.options.some((o) => o.value === s.default)) && (s.type !== "color" || /^#[0-9a-f]{3,8}$/i.test(s.default));
  if (!allowed) throw new Error(`${at}: default isn't one of the allowed values`);
  return s;
}
function parseSchema(raw) {
  if (raw === void 0) return {};
  if (!record3(raw)) throw new Error("settings has to be an object");
  const keys = Object.keys(raw);
  if (keys.length > 100) throw new Error("too many settings (at most 100)");
  const out = {};
  for (const key of keys) {
    if (!KEY_RE.test(key) || key === "enabled") throw new Error(`"${key}" can't be a setting name`);
    out[key] = parseSetting(key, raw[key]);
  }
  return out;
}
function parseUserMeta(folder, raw) {
  if (!FOLDER_RE.test(folder)) throw new Error("the folder name can only have letters, digits, dots, dashes and underscores");
  if (!record3(raw)) throw new Error("plugin.json has to hold an object");
  if (raw.main !== void 0) throw new Error("user plugins run in the page only; there's no main half");
  const settings = parseSchema(raw.settings);
  const live = raw.liveSettings;
  if (live !== void 0 && (!Array.isArray(live) || live.some((k) => typeof k !== "string"))) throw new Error("liveSettings has to be a list of setting names");
  const meta = {
    id: USER_PREFIX + folder,
    pluginName: str(raw.name ?? raw.pluginName, "name", 80, true),
    description: str(raw.description, "description", 1e3) ?? "",
    defaultEnabled: false,
    settings,
    source: "user"
  };
  const liveKeys = live?.filter((k) => Object.hasOwn(settings, k));
  if (liveKeys?.length) meta.liveSettings = liveKeys;
  const note = str(raw.note, "note", 500);
  if (note) meta.note = note;
  if (raw.mainWindowOnly === true) meta.mainWindowOnly = true;
  const version = str(raw.version, "version", 40);
  if (version) meta.version = version;
  const author = str(raw.author, "author", 100);
  if (author) meta.author = author;
  return meta;
}
function readSmall(file2, max) {
  const st = import_node_fs13.default.statSync(file2);
  if (!st.isFile()) throw new Error(`${import_node_path16.default.basename(file2)} isn't a file`);
  if (st.size > max) throw new Error(`${import_node_path16.default.basename(file2)} is bigger than ${Math.round(max / 1e3)} KB`);
  return import_node_fs13.default.readFileSync(file2, "utf8").replace(/^﻿/, "");
}
function scanUserPlugins(dir) {
  const plugins = [];
  const problems = [];
  let entries = [];
  try {
    entries = import_node_fs13.default.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { plugins, problems };
  }
  const seen = /* @__PURE__ */ new Set();
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".")) continue;
    const full = import_node_path16.default.join(dir, e.name);
    let isDir = e.isDirectory();
    if (e.isSymbolicLink()) {
      try {
        isDir = import_node_fs13.default.statSync(full).isDirectory();
      } catch {
      }
    }
    if (!isDir) {
      if (/\.js$/i.test(e.name)) problems.push({ folder: e.name, error: "put it in a folder of its own, next to a plugin.json" });
      continue;
    }
    try {
      const key = e.name.toLowerCase();
      if (seen.has(key)) throw new Error("another folder has the same name");
      seen.add(key);
      let json;
      try {
        json = JSON.parse(readSmall(import_node_path16.default.join(full, "plugin.json"), MAX_META_BYTES));
      } catch (err) {
        if (err.code === "ENOENT") throw new Error("plugin.json is missing");
        throw new Error(`plugin.json: ${err instanceof Error ? err.message : String(err)}`);
      }
      const meta = parseUserMeta(e.name, json);
      if (import_node_fs13.default.existsSync(import_node_path16.default.join(full, "main.js"))) throw new Error("has a main.js; user plugins run in the page only");
      const entry = import_node_path16.default.join(full, "index.js");
      if (!import_node_fs13.default.existsSync(entry)) throw new Error("index.js is missing");
      plugins.push({ meta, folder: e.name, entry });
    } catch (err) {
      problems.push({ folder: e.name, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { plugins, problems };
}
function wrapUserCode(id, folder, code) {
  return `;(function(){var d=window.__claudiaUserDefine;if(typeof d!=='function')return;d(${JSON.stringify(id)},function(module,exports,require){
${code}
});})();
//# sourceURL=claudia-plugins/${encodeURIComponent(folder)}/index.js`;
}
var current3 = { plugins: [], problems: [] };
var userPlugins = {
  /** Reads the folder again. Takes effect for pages loaded after this. */
  rescan() {
    current3 = scanUserPlugins(paths.userPlugins);
    for (const p of current3.problems) log.warn(`user plugin ${p.folder} skipped: ${p.error}`);
    if (current3.plugins.length) log.info(`user plugins: ${current3.plugins.map((p) => p.folder).join(", ")}`);
    return current3.plugins.map((p) => p.meta);
  },
  problems: () => current3.problems,
  /** The page code for one user plugin (read fresh each time), or null. */
  code(id) {
    const p = current3.plugins.find((x) => x.meta.id === id);
    if (!p) return null;
    try {
      return wrapUserCode(id, p.folder, readSmall(p.entry, MAX_CODE_BYTES));
    } catch (e) {
      log.warn(`user plugin ${p.folder}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }
};

// src/main/session.ts
var SCHEME = "claudia";
function allowedOrigin(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol === "https:" && u.hostname === "claude.ai") return true;
  if (u.protocol === "app:" && u.hostname === "localhost") return true;
  const extra = process.env.CLAUDIA_EXTRA_ORIGIN;
  return !!extra && u.origin === extra;
}
function registerScheme() {
  import_electron5.protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true, stream: true }
    }
  ]);
}
function fileAccepted(file2, accept) {
  const ext = import_node_path17.default.extname(file2).replace(/^\./, "").toLowerCase();
  return !!ext && !!accept?.some((a) => a.replace(/^\./, "").toLowerCase() === ext);
}
function clampForPage(setting, value) {
  if (setting.type !== "number" || typeof value !== "number" || !Number.isFinite(value)) return value;
  return Math.min(setting.max ?? Infinity, Math.max(setting.min ?? -Infinity, value));
}
var userFiles = /* @__PURE__ */ new Map();
function shareUserFile(file2) {
  const key = Buffer.from(import_node_path17.default.resolve(file2)).toString("base64url").slice(-40) + import_node_path17.default.extname(file2).toLowerCase();
  userFiles.set(key, import_node_path17.default.resolve(file2));
  return `${SCHEME}://user/${encodeURIComponent(key)}`;
}
function serve(appDir3) {
  const assets = import_node_path17.default.join(appDir3, "assets");
  import_electron5.protocol.handle(SCHEME, (req) => {
    const u = new URL(req.url);
    let file2;
    if (u.hostname === "app") {
      file2 = import_node_path17.default.join(assets, decodeURIComponent(u.pathname));
      if (!file2.startsWith(assets + import_node_path17.default.sep)) file2 = void 0;
    } else if (u.hostname === "user") {
      file2 = userFiles.get(decodeURIComponent(u.pathname.slice(1)));
    }
    if (!file2 || !import_node_fs14.default.existsSync(file2)) return new Response("not found", { status: 404 });
    return import_electron5.net.fetch((0, import_node_url.pathToFileURL)(file2).toString());
  });
}
function setupSession(opts) {
  serve(opts.appDir);
  const preload = import_node_path17.default.join(opts.appDir, "preload.js");
  const ses = import_electron5.session.defaultSession;
  ses.registerPreloadScript({ type: "frame", id: "claudia", filePath: preload });
  let cachedCode = "";
  const rendererCode = () => {
    if (!cachedCode || process.env.CLAUDIA_DEV === "1") {
      cachedCode = import_node_fs14.default.readFileSync(import_node_path17.default.join(opts.appDir, "renderer.js"), "utf8");
    }
    return cachedCode;
  };
  const fromClaudePage = (e) => {
    const frame = e.senderFrame;
    if (!frame || frame !== e.sender.mainFrame || !allowedOrigin(frame.url)) return false;
    const origin = frame.origin;
    return typeof origin !== "string" || origin !== "null" && allowedOrigin(origin);
  };
  import_electron5.ipcMain.on("claudia:boot", (e) => {
    if (!fromClaudePage(e)) {
      e.returnValue = null;
      return;
    }
    try {
      const payload = {
        code: rendererCode(),
        data: {
          settings: settingsStore.get(),
          metas: pluginHost.metas().map((m) => ({ ...m, hasMain: pluginHost.hasMain(m.id) })),
          themes: loadThemes(),
          platform: process.platform,
          claudeVersion: opts.claudeVersion,
          claudiaVersion: opts.claudiaVersion,
          safeMode: opts.safeMode,
          assetBase: `${SCHEME}://app/`,
          popout: popouts.has(e.sender),
          hasUserPlugins: pluginHost.metas().some((m) => m.source === "user") || userPlugins.problems().length > 0
        }
      };
      pluginHost.addPage(e.sender);
      opts.onPageBoot(e.sender);
      e.returnValue = payload;
    } catch (err) {
      log.error("boot payload failed:", err);
      e.returnValue = null;
    }
  });
  import_electron5.ipcMain.handle("claudia:rpc", async (e, id, method, args) => {
    if (!fromClaudePage(e) || typeof id !== "string" || typeof method !== "string") throw new Error("refused");
    return pluginHost.rpc(id, method, Array.isArray(args) ? args : [], e.sender);
  });
  import_electron5.ipcMain.handle("claudia:user-plugin", (e, id) => {
    if (!fromClaudePage(e) || typeof id !== "string" || !id.startsWith(USER_PREFIX) || !isEnabled(id)) return null;
    return userPlugins.code(id);
  });
  import_electron5.ipcMain.handle("claudia:storage-get", (e, id, key) => {
    if (!fromClaudePage(e) || typeof id !== "string" || typeof key !== "string") return void 0;
    return pluginStorage.get(id, key);
  });
  import_electron5.ipcMain.handle("claudia:storage-set", (e, id, key, value) => {
    if (!fromClaudePage(e) || typeof id !== "string" || typeof key !== "string") return false;
    return pluginStorage.set(id, key, value);
  });
  import_electron5.ipcMain.handle("claudia:setting-set", (e, id, key, value) => {
    if (!fromClaudePage(e) || typeof id !== "string" || typeof key !== "string") return;
    const meta = pluginHost.metas().find((m) => m.id === id);
    if (!meta || !Object.hasOwn(meta.settings, key)) return;
    const setting = meta.settings[key];
    if (setting.type === "file") return;
    settingsStore.setPlugin(id, key, clampForPage(setting, value));
  });
  import_electron5.ipcMain.on("claudia:open-settings", (e) => {
    if (fromClaudePage(e)) opts.openSettings();
  });
  import_electron5.ipcMain.on("claudia:log", (e, level, text) => {
    if (!fromClaudePage(e)) return;
    const line = `[page] ${String(text).slice(0, 2e3)}`;
    if (level === "error") log.error(line);
    else if (level === "warn") log.warn(line);
    else log.info(line);
  });
  import_electron5.ipcMain.handle("claudia:user-file", (e, id, key) => {
    if (!fromClaudePage(e) || typeof id !== "string" || typeof key !== "string") return null;
    const meta = pluginHost.metas().find((m) => m.id === id);
    const setting = meta?.settings[key];
    if (setting?.type !== "file" || !isEnabled(id)) return null;
    const file2 = configFor(id)[key];
    if (typeof file2 !== "string" || !file2 || !fileAccepted(file2, setting.accept) || !import_node_fs14.default.existsSync(file2)) return null;
    return shareUserFile(file2);
  });
}

// src/main/settingsWindow.ts
var import_node_fs16 = __toESM(require("node:fs"));
var import_electron7 = require("electron");

// src/main/protocolOwner.ts
var import_node_child_process5 = require("node:child_process");
var import_node_fs15 = __toESM(require("node:fs"));
var import_electron6 = require("electron");
var KEY = "HKCU\\Software\\Classes\\claude";
function reg(args) {
  (0, import_node_child_process5.execFileSync)("reg.exe", args, { stdio: "ignore", windowsHide: true });
}
function writeHandler(exe, label) {
  reg(["add", KEY, "/ve", "/d", `URL:${label}`, "/f"]);
  reg(["add", KEY, "/v", "URL Protocol", "/d", "", "/f"]);
  reg(["add", `${KEY}\\DefaultIcon`, "/ve", "/d", `"${exe}",0`, "/f"]);
  reg(["add", `${KEY}\\shell\\open\\command`, "/ve", "/d", `"${exe}" "--" "%1"`, "/f"]);
}
function claimClaudeLinks() {
  if (process.platform !== "win32") return import_electron6.app.setAsDefaultProtocolClient("claude", process.execPath, ["--"]);
  try {
    writeHandler(process.execPath, "Claude (Claudia)");
    return true;
  } catch (e) {
    log.warn("could not claim claude:// links:", e);
    return false;
  }
}
function releaseClaudeLinks(claude) {
  if (process.platform !== "win32") return import_electron6.app.removeAsDefaultProtocolClient("claude", process.execPath, ["--"]);
  try {
    try {
      reg(["delete", KEY, "/f"]);
    } catch {
    }
    if (claude?.kind === "squirrel" && import_node_fs15.default.existsSync(claude.exe)) writeHandler(claude.exe, "Claude");
    return true;
  } catch (e) {
    log.warn("could not release claude:// links:", e);
    return false;
  }
}

// src/main/settingsWindow.ts
function swatches(theme) {
  const obj = (v) => v && typeof v === "object" ? v : void 0;
  const pal = obj(theme.palette) ?? obj(obj(theme.dark)?.palette) ?? obj(obj(theme.light)?.palette);
  if (!pal) return [];
  return ["background", "sidebar", "surface", "text", "accent"].map((k) => pal[k]).filter((c) => typeof c === "string");
}
var ui = (event, payload) => broadcast({ kind: "ui", event, payload });
function openSettings() {
  const pages3 = pluginHost.pages();
  const focused = import_electron7.webContents.getFocusedWebContents();
  const target2 = focused && pages3.includes(focused) ? focused : pages3[0];
  if (target2 && !target2.isDestroyed()) target2.send("claudia:event", { kind: "ui", event: "open" });
}
function setupSettingsWindow(opts) {
  const fromUi = (e) => pluginHost.pages().includes(e.sender);
  const ownerOf = (e) => import_electron7.BrowserWindow.fromWebContents(e.sender) ?? void 0;
  const readState2 = () => {
    let lastFailSafe = null;
    try {
      lastFailSafe = JSON.parse(import_node_fs16.default.readFileSync(paths.state, "utf8")).lastFailSafe ?? null;
    } catch {
    }
    return lastFailSafe;
  };
  import_electron7.ipcMain.handle("claudia-ui:get", (e) => {
    if (!fromUi(e)) return null;
    return {
      settings: settingsStore.get(),
      metas: pluginHost.metas().map((m) => ({ ...m, hasMain: pluginHost.hasMain(m.id) })),
      themes: loadThemes().map((t) => ({
        id: t.id,
        source: t.source,
        name: String(t.theme.name ?? t.id),
        description: String(t.theme.description ?? ""),
        swatches: swatches(t.theme)
      })),
      userPlugins: { folder: paths.userPlugins, problems: userPlugins.problems() },
      info: {
        claudiaVersion: opts.claudiaVersion,
        claudeVersion: opts.claude.version,
        claudeKind: opts.claude.kind,
        claudePath: opts.claude.resources,
        electron: process.versions.electron,
        platform: process.platform,
        safeMode: opts.safeMode,
        home: paths.home,
        lastFailSafe: readState2()
      }
    };
  });
  import_electron7.ipcMain.handle("claudia-ui:set-plugin", (e, id, key, value) => {
    if (!fromUi(e) || typeof id !== "string" || typeof key !== "string") return false;
    const meta = pluginHost.metas().find((m) => m.id === id);
    if (!meta || key !== "enabled" && !Object.hasOwn(meta.settings, key)) return false;
    settingsStore.setPlugin(id, key, value);
    return true;
  });
  import_electron7.ipcMain.handle("claudia-ui:pick-file", async (e, accept) => {
    const win = ownerOf(e);
    if (!fromUi(e) || !win) return null;
    const exts = Array.isArray(accept) ? accept.filter((x) => typeof x === "string").map((x) => x.replace(/^\./, "")) : [];
    const r = await import_electron7.dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: exts.length ? [{ name: "Files", extensions: exts }] : []
    });
    return r.canceled ? null : r.filePaths[0] ?? null;
  });
  import_electron7.ipcMain.handle("claudia-ui:app-icon", async (e, action, arg) => {
    if (!fromUi(e)) return null;
    switch (action) {
      case "tiles":
        return iconTiles(arg === "light" || arg === "dark" ? arg : "system");
      case "import": {
        const win = ownerOf(e);
        if (!win) return "failed";
        const r = await import_electron7.dialog.showOpenDialog(win, {
          title: "Choose a picture for Claudia’s icon",
          properties: ["openFile"],
          filters: [{ name: "Pictures", extensions: process.platform === "win32" ? ["png", "jpg", "jpeg", "ico"] : ["png", "jpg", "jpeg"] }]
        });
        const file2 = r.canceled ? void 0 : r.filePaths[0];
        if (!file2) return "cancelled";
        const result = importCustomIcon(file2);
        if (result === "saved") {
          refreshAppIcon();
          settingsStore.setPlugin("AppIcon", "icon", "custom");
          settingsStore.setPlugin("AppIcon", "enabled", true);
        }
        return result;
      }
      case "remove": {
        const ok = removeCustomIcon();
        if (ok && configFor("AppIcon").icon === "custom") settingsStore.setPlugin("AppIcon", "icon", "claudia");
        refreshAppIcon();
        return ok;
      }
      default:
        return null;
    }
  });
  import_electron7.ipcMain.handle("claudia-ui:set-loader", (e, key, value) => {
    if (!fromUi(e)) return false;
    if (key === "ownClaudeLinks" && typeof value === "boolean") {
      const ok = value ? claimClaudeLinks() : releaseClaudeLinks(opts.claude);
      if (ok) settingsStore.update((d) => void (d.loader.ownClaudeLinks = value));
      return ok;
    }
    return false;
  });
  import_electron7.ipcMain.handle("claudia-ui:action", async (e, name) => {
    if (!fromUi(e)) return false;
    switch (name) {
      case "open-themes-folder":
        import_node_fs16.default.mkdirSync(paths.userThemes, { recursive: true });
        return await import_electron7.shell.openPath(paths.userThemes) === "";
      case "open-plugins-folder":
        import_node_fs16.default.mkdirSync(paths.userPlugins, { recursive: true });
        return await import_electron7.shell.openPath(paths.userPlugins) === "";
      case "reload-user-plugins":
        opts.actions.rescanUserPlugins();
        opts.actions.reloadPages();
        return true;
      case "open-logs":
        import_node_fs16.default.mkdirSync(paths.logs, { recursive: true });
        return await import_electron7.shell.openPath(paths.logs) === "";
      case "open-home":
        return await import_electron7.shell.openPath(paths.home) === "";
      case "reload-pages":
        opts.actions.reloadPages();
        return true;
      case "restart":
        opts.actions.restart(false);
        return true;
      case "restart-safe":
        opts.actions.restart(true);
        return true;
      case "open-official":
        opts.actions.openOfficial();
        return true;
      default:
        return false;
    }
  });
  settingsStore.onChange((next) => ui("changed", next));
  const updater2 = opts.updater;
  import_electron7.ipcMain.handle("claudia-ui:updates", (e) => fromUi(e) ? updater2.status() : null);
  import_electron7.ipcMain.handle("claudia-ui:update", async (e, action, arg) => {
    if (!fromUi(e)) return null;
    switch (action) {
      case "check":
        void updater2.check();
        return true;
      case "install":
        void updater2.check({ install: true });
        return true;
      case "auto":
        if (typeof arg !== "boolean") return false;
        updater2.setAuto(arg);
        return true;
      case "switch": {
        const a = arg && typeof arg === "object" ? arg : {};
        if (!CHANNELS.includes(a.channel)) return false;
        const pr = typeof a.pr === "number" && Number.isInteger(a.pr) && a.pr > 0 ? a.pr : 0;
        if (a.channel === "pr" && !pr) return false;
        log.info(`updates: switching to ${a.channel}${pr ? ` #${pr}` : ""} (from Settings)`);
        const sha = typeof a.sha === "string" ? a.sha : void 0;
        if (a.channel === "pr" && !sha) return false;
        void updater2.switchTo({ channel: a.channel, pr, sha });
        return true;
      }
      case "approve":
        if (typeof arg !== "string") return false;
        return updater2.approve(arg);
      case "lookup-pr": {
        if (typeof arg !== "number" || !Number.isInteger(arg) || arg <= 0) return { error: "Type a pull request number." };
        try {
          const p = await updater2.lookupPull(arg);
          return p ?? { error: `There's no pull request #${arg}.` };
        } catch (err) {
          return { error: err instanceof Error ? err.message : String(err) };
        }
      }
      case "restart":
        opts.actions.restart(false);
        return true;
      default:
        return false;
    }
  });
  updater2.onStatus((s) => ui("updates", s));
}

// src/main/updaterApp.ts
var import_node_fs18 = __toESM(require("node:fs"));
var import_node_path19 = __toESM(require("node:path"));
var import_electron8 = require("electron");

// src/main/github.ts
var import_node_crypto4 = __toESM(require("node:crypto"));
var GITHUB = { api: "https://api.github.com", raw: "https://raw.githubusercontent.com", owner: REPO.owner, repo: REPO.name };
var LIMITS = { files: 400, bytes: 40 * 1024 * 1024 };
var UpdateError = class extends Error {
};
function gitBlobSha(data) {
  return import_node_crypto4.default.createHash("sha1").update(`blob ${data.byteLength}\0`).update(data).digest("hex");
}
var SHA2 = /^[0-9a-f]{40}$/;
function githubClient(fetcher2, ep = GITHUB, timeoutMs = 3e4) {
  const repoPath = `/repos/${encodeURIComponent(ep.owner)}/${encodeURIComponent(ep.repo)}`;
  async function get(url, accept) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      return await fetcher2(url, {
        headers: { Accept: accept, "User-Agent": "Claudia-updater", "X-GitHub-Api-Version": "2022-11-28" },
        signal: ctl.signal
      });
    } catch (e) {
      throw new UpdateError(`Couldn't reach GitHub (${e instanceof Error ? e.message : String(e)}).`);
    } finally {
      clearTimeout(t);
    }
  }
  async function api(pathname, allow404 = false) {
    const res = await get(ep.api + repoPath + pathname, "application/vnd.github+json");
    if (res.status === 404 && allow404) return null;
    if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(res.headers.get("x-ratelimit-reset")) * 1e3;
      const mins = reset ? Math.max(1, Math.round((reset - Date.now()) / 6e4)) : 60;
      throw new UpdateError(`GitHub's limit for checks without a login is used up; try again in about ${mins} min.`);
    }
    if (!res.ok) throw new UpdateError(`GitHub answered ${res.status} for ${pathname}.`);
    return res.json();
  }
  async function raw(sha, file2) {
    if (!SHA2.test(sha)) throw new UpdateError("bad commit id");
    const url = `${ep.raw}/${encodeURIComponent(ep.owner)}/${encodeURIComponent(ep.repo)}/${sha}/${file2.split("/").map(encodeURIComponent).join("/")}`;
    const res = await get(url, "*/*");
    if (res.status === 404) return null;
    if (!res.ok) throw new UpdateError(`GitHub answered ${res.status} for ${file2}.`);
    return new Uint8Array(await res.arrayBuffer());
  }
  const client = {
    /** The latest published release, or null when there is none yet. */
    async latestRelease() {
      const r = await api("/releases/latest", true);
      if (!r || typeof r.tag_name !== "string") return null;
      return { tag: r.tag_name, url: String(r.html_url ?? "") };
    },
    async commit(ref) {
      const c = await api(`/commits/${encodeURIComponent(ref)}`);
      if (!c || typeof c.sha !== "string" || !SHA2.test(c.sha)) throw new UpdateError(`GitHub gave no commit for ${ref}.`);
      return { sha: c.sha, message: String(c.commit?.message ?? "").split("\n")[0].slice(0, 200), date: String(c.commit?.committer?.date ?? "") };
    },
    async pull(n) {
      if (!Number.isInteger(n) || n <= 0) return null;
      const p = await api(`/pulls/${n}`, true);
      if (!p || typeof p.head?.sha !== "string" || !SHA2.test(p.head.sha)) return null;
      return {
        number: n,
        title: String(p.title ?? "").slice(0, 300),
        author: String(p.user?.login ?? "?"),
        state: p.merged_at ? "merged" : p.state === "open" ? "open" : "closed",
        sha: p.head.sha,
        url: String(p.html_url ?? "")
      };
    },
    /** app/package.json at a commit: its version and whether it can update itself. */
    async manifest(sha) {
      const data = await raw(sha, "app/package.json");
      if (!data) return null;
      try {
        const pkg = JSON.parse(new TextDecoder().decode(data));
        return { version: typeof pkg.version === "string" ? pkg.version : "0.0.0", updater: typeof pkg.claudiaUpdater === "number" ? pkg.claudiaUpdater : 0 };
      } catch {
        return null;
      }
    },
    /** Every file under app/ at a commit, with its git blob id. */
    async appFiles(sha) {
      const t = await api(`/git/trees/${sha}?recursive=1`);
      if (!t || !Array.isArray(t.tree)) throw new UpdateError("GitHub gave no file list.");
      if (t.truncated) throw new UpdateError("GitHub cut the file list short.");
      const files = [];
      let bytes = 0;
      for (const e of t.tree) {
        if (e?.type !== "blob" || typeof e.path !== "string" || !e.path.startsWith("app/")) continue;
        const p = safeAppPath(e.path);
        if (!p) throw new UpdateError(`Refusing a file with an unexpected name: ${String(e.path).slice(0, 100)}`);
        if (typeof e.sha !== "string" || !SHA2.test(e.sha)) throw new UpdateError(`No checksum for ${p}.`);
        if (e.mode === "120000") throw new UpdateError(`Refusing a symlink: ${p}`);
        bytes += Number(e.size) || 0;
        files.push({ path: p, sha: e.sha, size: Number(e.size) || 0 });
      }
      if (!files.some((f) => f.path === "app/main.js")) throw new UpdateError("That commit has no app/main.js.");
      if (files.length > LIMITS.files || bytes > LIMITS.bytes) throw new UpdateError("That build is suspiciously large; not downloading it.");
      return files;
    },
    /** One file, checked against its blob id. */
    async file(sha, f) {
      const data = await raw(sha, f.path);
      if (!data) throw new UpdateError(`GitHub has no ${f.path} at ${shortSha(sha)}.`);
      if (gitBlobSha(data) !== f.sha) throw new UpdateError(`${f.path} doesn't match GitHub's checksum; not using this download.`);
      return data;
    }
  };
  return client;
}
async function resolveChannel(gh, sel) {
  const withManifest = async (base) => {
    const m = await gh.manifest(base.sha);
    return { ...base, version: m?.version ?? "", updater: m?.updater ?? 0 };
  };
  const channel2 = sel.channel;
  if (channel2 === "stable") {
    const rel = await gh.latestRelease();
    if (!rel) return null;
    const c = await gh.commit(rel.tag);
    return withManifest({ channel: channel2, sha: c.sha, label: rel.tag, url: rel.url, title: c.message });
  }
  if (channel2 === "main") {
    const c = await gh.commit("main");
    return withManifest({ channel: channel2, sha: c.sha, label: `main · ${shortSha(c.sha)}`, title: c.message });
  }
  const p = await gh.pull(sel.pr);
  if (!p) throw new UpdateError(`There's no pull request #${sel.pr}.`);
  return withManifest({
    channel: channel2,
    sha: p.sha,
    label: `PR #${p.number} · ${shortSha(p.sha)}`,
    pr: p.number,
    title: p.title,
    author: p.author,
    url: p.url,
    state: p.state
  });
}

// src/main/updater.ts
var import_node_fs17 = __toESM(require("node:fs"));
var import_node_path18 = __toESM(require("node:path"));
async function pool(items, size, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}
function createUpdater(deps) {
  const now = deps.now ?? Date.now;
  const stateFile = import_node_path18.default.join(deps.versionsDir, "state.json");
  const listeners2 = /* @__PURE__ */ new Set();
  let busy = null;
  const readState2 = () => {
    let text = null;
    try {
      text = import_node_fs17.default.readFileSync(stateFile, "utf8");
    } catch {
    }
    return parseState(text);
  };
  const writeState2 = (s) => {
    import_node_fs17.default.mkdirSync(deps.versionsDir, { recursive: true });
    const tmp = `${stateFile}.${process.pid}.tmp`;
    import_node_fs17.default.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n");
    import_node_fs17.default.renameSync(tmp, stateFile);
  };
  const complete = (id) => import_node_fs17.default.existsSync(import_node_path18.default.join(deps.versionsDir, id, "build.json")) && import_node_fs17.default.existsSync(import_node_path18.default.join(deps.versionsDir, id, "app", "main.js"));
  const status = {
    supported: deps.supported,
    builtinVersion: deps.builtinVersion,
    running: deps.running,
    phase: "idle",
    progress: 0,
    message: deps.supported ? "" : "This Claudia was installed before it could update itself. Run install.cmd once more to turn updates on.",
    error: false,
    available: null,
    needsApproval: false,
    lastCheck: 0
  };
  function snapshot() {
    const st = readState2();
    const next = st.active;
    return {
      ...status,
      settings: deps.settings(),
      next,
      pendingRestart: deps.supported && (next?.id ?? null) !== (deps.running?.id ?? null),
      reverted: st.reverted
    };
  }
  const emit2 = () => {
    const s = snapshot();
    for (const l of listeners2) {
      try {
        l(s);
      } catch {
      }
    }
  };
  const say = (message, error = false) => {
    status.message = message;
    status.error = error;
    if (error) deps.log.warn("updates:", message);
    else deps.log.info("updates:", message);
    emit2();
  };
  async function download(remote) {
    const build = buildFrom(remote, now());
    const dir = import_node_path18.default.join(deps.versionsDir, build.id);
    if (!complete(build.id)) {
      status.phase = "downloading";
      status.progress = 0;
      say(`Downloading ${build.label}…`);
      const files = await deps.gh.appFiles(remote.sha);
      const part = `${dir}.part`;
      import_node_fs17.default.rmSync(part, { recursive: true, force: true });
      import_node_fs17.default.mkdirSync(part, { recursive: true });
      let done = 0;
      await pool(files, 6, async (f) => {
        const data = await deps.gh.file(remote.sha, f);
        const out = import_node_path18.default.join(part, ...f.path.split("/"));
        await import_node_fs17.default.promises.mkdir(import_node_path18.default.dirname(out), { recursive: true });
        await import_node_fs17.default.promises.writeFile(out, data);
        status.progress = ++done / files.length;
        if (done % 4 === 0) emit2();
      });
      import_node_fs17.default.writeFileSync(import_node_path18.default.join(part, "build.json"), JSON.stringify({ ...build, files: files.length }, null, 2) + "\n");
      import_node_fs17.default.rmSync(dir, { recursive: true, force: true });
      import_node_fs17.default.renameSync(part, dir);
    }
    writeState2(activate(readState2(), build));
    status.available = null;
    say(
      deps.running?.id === build.id ? `${build.label} is running.` : `${build.label} is downloaded. Claudia uses it from the next start.`
    );
    deps.onReady?.(build);
  }
  async function run(install) {
    status.phase = "checking";
    status.error = false;
    status.needsApproval = false;
    emit2();
    try {
      const sel = deps.settings();
      const remote = await resolveChannel(deps.gh, sel);
      const st = readState2();
      const d = decide(sel, { active: st.active, builtinVersion: deps.builtinVersion, bad: st.bad }, remote);
      if (!deps.supported) {
        status.available = d.action === "install" ? d.remote : null;
        say(d.action === "install" ? `${d.remote.label} is out, but this Claudia can't update itself. Run install.cmd once more to turn updates on.` : d.reason);
        return;
      }
      switch (d.action) {
        case "none":
          status.available = null;
          say(d.reason);
          break;
        case "relabel": {
          const r = d.remote;
          writeState2({ ...st, active: st.active && { ...st.active, channel: r.channel, label: r.label, pr: r.pr, title: r.title, author: r.author, url: r.url } });
          status.available = null;
          say(d.reason);
          break;
        }
        case "approve":
          status.available = d.remote;
          status.needsApproval = true;
          say(d.reason);
          break;
        case "builtin":
          writeState2(activate(st, null));
          status.available = null;
          say(deps.running ? `${d.reason} It's used from the next start.` : d.reason);
          if (deps.running) deps.onReady?.(null);
          break;
        case "install":
          if (!install && !sel.auto) {
            status.available = d.remote;
            say(`${d.remote.label} is available.`);
          } else {
            await download(d.remote);
          }
          break;
      }
    } catch (e) {
      say(e instanceof UpdateError ? e.message : `Update failed: ${e instanceof Error ? e.message : String(e)}`, true);
    } finally {
      status.phase = "idle";
      status.progress = 0;
      status.lastCheck = now();
      emit2();
    }
  }
  const updater2 = {
    status: snapshot,
    onStatus(cb) {
      listeners2.add(cb);
      return () => listeners2.delete(cb);
    },
    /** install: download even when automatic updates are off (someone clicked a button). */
    check(opts = {}) {
      busy ??= run(!!opts.install).finally(() => busy = null);
      return busy;
    },
    /** Change channel (from Settings) and get that build right away. */
    async switchTo(next) {
      await busy;
      const pr = next.channel === "pr" ? next.pr : 0;
      const prSha = pr && next.sha && /^[0-9a-f]{40}$/.test(next.sha) ? next.sha : "";
      deps.saveSettings({ ...deps.settings(), channel: next.channel, pr, prSha });
      return updater2.check({ install: true });
    },
    /** Approves the pull request commit Settings showed (sha) and installs it. */
    async approve(sha) {
      await busy;
      const sel = deps.settings();
      const a = status.available;
      if (sel.channel !== "pr" || !status.needsApproval || !a || a.sha !== sha || a.pr !== sel.pr) return false;
      deps.saveSettings({ ...sel, prSha: sha });
      deps.log.info(`updates: approved PR #${sel.pr} at ${sha}`);
      await updater2.check({ install: true });
      return true;
    },
    setAuto(auto) {
      deps.saveSettings({ ...deps.settings(), auto });
      emit2();
    },
    async lookupPull(n) {
      const p = await deps.gh.pull(n);
      if (!p) return null;
      const m = await deps.gh.manifest(p.sha);
      const problem = !m ? "This pull request has no Claudia build in it (no app folder)." : m.updater < 1 ? "This pull request is from before Claudia could update itself; once on it, you couldn't switch back from Settings." : p.state !== "open" ? `This pull request was ${p.state}.` : "";
      return { ...p, version: m?.version ?? "", installable: !problem, problem };
    },
    /** The running build reached claude.ai. */
    confirmStarted() {
      try {
        const next = confirmStarted(readState2(), deps.running?.id ?? null);
        if (next) {
          writeState2(next);
          deps.log.info("updates: this build started fine; keeping it");
        }
      } catch (e) {
        deps.log.warn("updates: could not record the good start:", e);
      }
    },
    /** Deletes downloaded builds nothing points at anymore. */
    cleanup() {
      if (busy) return;
      let names = [];
      try {
        names = import_node_fs17.default.readdirSync(deps.versionsDir);
      } catch {
        return;
      }
      for (const n of removable(names, readState2(), deps.running?.id ?? null)) {
        try {
          import_node_fs17.default.rmSync(import_node_path18.default.join(deps.versionsDir, n), { recursive: true, force: true });
          deps.log.info("updates: removed old build", n);
        } catch (e) {
          deps.log.warn("updates: could not remove", n, e);
        }
      }
    }
  };
  return updater2;
}

// src/main/updaterApp.ts
var FIRST_CHECK_MS = 2e4;
var CHECK_EVERY_MS = 6 * 36e5;
function endpoints() {
  const local = (v) => v && /^http:\/\/127\.0\.0\.1:\d+(\/[\w-]+)*$/.test(v) ? v : void 0;
  const api = local(process.env.CLAUDIA_UPDATE_API);
  const raw = local(process.env.CLAUDIA_UPDATE_RAW);
  return api && raw ? { ...GITHUB, api, raw } : GITHUB;
}
var fetcher = (url, init) => import_electron8.session.fromPartition("claudia-updates").fetch(url, { ...init, cache: "no-store", credentials: "omit" });
function readVersion(dir, fallback) {
  if (!dir) return fallback;
  try {
    const v = JSON.parse(import_node_fs18.default.readFileSync(import_node_path19.default.join(dir, "package.json"), "utf8")).version;
    return typeof v === "string" ? v : fallback;
  } catch {
    return fallback;
  }
}
var updater = null;
function initUpdater(opts) {
  const boot = globalThis.__claudiaBoot;
  if (boot?.note) log.warn("boot:", boot.note);
  const running2 = boot?.build ?? null;
  log.info(`running ${running2 ? `downloaded build ${running2.label}` : boot ? "the installed copy" : "without boot.js (no updates)"}`);
  updater = createUpdater({
    gh: githubClient(fetcher, endpoints()),
    versionsDir: boot?.versionsDir ?? paths.versions,
    builtinVersion: readVersion(boot?.builtinDir, opts.claudiaVersion),
    running: running2,
    supported: !!boot && boot.protocol >= 1,
    settings: () => settingsStore.get().loader.updates,
    saveSettings: (next) => settingsStore.update((d) => void (d.loader.updates = next)),
    log,
    onReady: (next) => {
      const what = next ? next.label : "the installed copy";
      const c = opts.page();
      if (c && !c.isDestroyed()) {
        c.send("claudia:event", {
          kind: "toast",
          text: `Claudia update ready: ${what}. It's used the next time Claudia starts.`,
          action: { label: "Restart now", id: "restart-for-update" },
          timeoutMs: 2e4
        });
      }
    }
  });
  import_electron8.ipcMain.on("claudia:toast-action", (e, id) => {
    if (!opts.isClaudePage(e.sender)) return;
    if (id === "restart-for-update") {
      log.info("restarting for the update");
      opts.restart();
    }
  });
  return updater;
}
function confirmBuild() {
  updater?.confirmStarted();
}
function startUpdateChecks() {
  const u = updater;
  if (!u) return;
  setTimeout(() => {
    u.cleanup();
    void u.check();
  }, FIRST_CHECK_MS).unref();
  setInterval(() => void u.check(), CHECK_EVERY_MS).unref();
}

// src/plugins/Themes/meta.ts
var meta_default = {
  id: "Themes",
  pluginName: "Themes",
  description: "Recolor Claude with a theme (Catppuccin, Nord, Gruvbox, AMOLED, or your own JSON files).",
  defaultEnabled: true,
  settings: {
    theme: {
      type: "select",
      label: "Theme",
      description: "Pick one here or on the Themes page.",
      default: "none",
      options: [{ value: "none", label: "None (Claude default)" }],
      dynamicOptions: "themes"
    },
    matchMode: {
      type: "boolean",
      label: "Switch Claude to the theme’s light/dark mode",
      description: "For themes with one palette, so code colors and the window frame match. Turning the theme off puts your setting back.",
      default: true
    },
    customCss: {
      type: "textarea",
      label: "Your own CSS",
      description: "Applied after the theme. Use claude.ai variables like --cds-surface-1.",
      default: "",
      placeholder: ":root { --cds-fill-brand: hotpink !important; }"
    }
  },
  liveSettings: ["theme", "customCss", "matchMode"]
};

// src/plugins/Themes/main.ts
var import_electron9 = require("electron");
var held = null;
var saved = null;
var native;
function rawSet(v) {
  if (native?.set) native.set.call(import_electron9.nativeTheme, v);
  else import_electron9.nativeTheme.themeSource = v;
}
function rawGet() {
  return native?.get ? native.get.call(import_electron9.nativeTheme) : import_electron9.nativeTheme.themeSource;
}
function intercept() {
  if (native) return;
  const d = Object.getOwnPropertyDescriptor(import_electron9.nativeTheme, "themeSource");
  if (!d?.get || !d.set || !d.configurable) return;
  native = d;
  Object.defineProperty(import_electron9.nativeTheme, "themeSource", {
    configurable: true,
    enumerable: d.enumerable,
    get: () => rawGet(),
    set: (v) => {
      if (held) saved = v;
      else rawSet(v);
    }
  });
}
function release() {
  if (held === null) return;
  held = null;
  if (saved !== null) rawSet(saved);
  saved = null;
}
function unintercept() {
  release();
  if (native) {
    Object.defineProperty(import_electron9.nativeTheme, "themeSource", native);
    native = void 0;
  }
}
var main_default = {
  id: "Themes",
  ready() {
    intercept();
    return unintercept;
  },
  rpc: {
    setMode(_ctx, [mode]) {
      if (mode !== "light" && mode !== "dark") {
        release();
        return import_electron9.nativeTheme.shouldUseDarkColors;
      }
      if (held === null) saved = rawGet();
      held = mode;
      if (rawGet() !== mode) rawSet(mode);
      return import_electron9.nativeTheme.shouldUseDarkColors;
    }
  }
};

// src/plugins/AppIcon/meta.ts
var meta_default2 = {
  id: "AppIcon",
  pluginName: "App Icon",
  description: "Claudia's icon on the taskbar, in Alt+Tab and in the tray: one of Claudia's designs, Claude's own, or a picture of yours. Pick one under Claudia Settings → Themes.",
  defaultEnabled: true,
  settings: {
    icon: {
      type: "select",
      label: "Icon",
      default: "claudia",
      hidden: true,
      options: [
        { value: "claudia", label: "Claudia" },
        { value: "inverted", label: "Claudia Inverted" },
        { value: "pride", label: "Pride" },
        { value: "pride-inverted", label: "Pride Inverted" },
        { value: "claude", label: "Claude" },
        { value: "custom", label: "Your picture" }
      ]
    },
    appearance: {
      type: "select",
      label: "Light or dark",
      description: "System follows your taskbar.",
      default: "system",
      options: [
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" }
      ]
    },
    tray: { type: "boolean", label: "In the tray too", description: "Shows it instead of Claude's tray icon.", default: true }
  }
};

// src/plugins/AppIcon/main.ts
function apply2(ctx) {
  const s = ctx.settings();
  setIconChoice({ icon: String(s.icon), appearance: s.appearance, tray: s.tray === true });
}
var main_default2 = {
  id: "AppIcon",
  ready(ctx) {
    apply2(ctx);
    return () => setIconChoice(null);
  },
  settingsChanged: apply2
};

// src/plugins/CustomFonts/meta.ts
var meta_default3 = {
  id: "CustomFonts",
  pluginName: "Custom Fonts",
  description: "Use any installed font (or a font file) for the interface, Claude’s replies and code.",
  defaultEnabled: false,
  settings: {
    sans: { type: "text", label: "Interface font", description: "Name of an installed font, e.g. Inter or Segoe UI.", default: "" },
    serif: { type: "text", label: "Reply font", description: "Font for Claude’s answers (Claude uses a serif by default).", default: "" },
    mono: { type: "text", label: "Code font", description: "e.g. JetBrains Mono, Cascadia Code, Consolas.", default: "" },
    sansFile: {
      type: "file",
      label: "Interface font file",
      description: "A .ttf/.otf/.woff/.woff2 file. Wins over the name above.",
      default: "",
      accept: ["ttf", "otf", "woff", "woff2"]
    },
    scale: { type: "number", label: "Text size (%)", description: "100 = Claude’s normal size.", default: 100, min: 75, max: 150, step: 5 }
  },
  liveSettings: ["sans", "serif", "mono", "sansFile", "scale"]
};

// src/plugins/AutoSend/meta.ts
var meta_default4 = {
  id: "AutoSend",
  pluginName: "Auto Send",
  description: "When you open a claude:// link that starts a new chat with a prompt (claude://claude.ai/new?q=…), send that prompt for you after a short countdown you can cancel. Only prompts from links you opened, never anything else. Prompts over 2,000 characters are left in the box for you to send.",
  defaultEnabled: false,
  mainWindowOnly: true,
  settings: {
    delay: {
      type: "number",
      label: "Countdown (seconds)",
      description: "Time to read the prompt and cancel. Typing or clicking in the box also cancels.",
      default: 3,
      min: 0,
      max: 30,
      step: 1
    }
  },
  liveSettings: ["delay"],
  note: 'Links have to open in Claudia (Claudia Settings → Updates → "Open claude:// links in Claudia"). A link from a web page can carry any prompt, so keep a delay you can react to.'
};

// src/plugins/AutoSend/main.ts
var import_electron10 = require("electron");
var CLAUDE_Q_LIMIT = 14336;
var MAX_AUTO_CHARS = 2e3;
var FRESH_MS = 6e4;
var pending = null;
var armed = null;
var log2 = () => {
};
function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}
function countdownMs(setting) {
  const delay = Number(setting);
  return Math.max(0, Math.min(30, Number.isFinite(delay) ? delay : 3)) * 1e3;
}
function linkPrompt(arg) {
  if (!/^claude:/i.test(arg)) return null;
  let url;
  try {
    url = new URL(arg);
  } catch {
    return null;
  }
  if (url.protocol !== "claude:" || url.host !== "claude.ai" || url.pathname !== "/new") return null;
  const q = url.searchParams.get("q");
  if (!q || !normalize(q)) return null;
  return q.slice(0, CLAUDE_Q_LIMIT);
}
function scan(argv) {
  for (const arg of argv) {
    const prompt = linkPrompt(arg);
    if (prompt !== null) {
      pending = { prompt, at: Date.now() };
      log2(`link prompt received (${prompt.length} chars)`);
    }
  }
}
function fresh() {
  if (pending && Date.now() - pending.at > FRESH_MS) pending = null;
  return pending;
}
var onSecondInstance = (_e, argv) => scan(argv);
var onOpenUrl = (_e, url) => scan([url]);
var listening = false;
function listen() {
  if (listening) return;
  listening = true;
  import_electron10.app.on("second-instance", onSecondInstance);
  import_electron10.app.on("open-url", onOpenUrl);
}
var main_default3 = {
  id: "AutoSend",
  boot(ctx) {
    log2 = ctx.log;
    scan(process.argv);
    listen();
  },
  ready(ctx) {
    log2 = ctx.log;
    listen();
    return () => {
      import_electron10.app.off("second-instance", onSecondInstance);
      import_electron10.app.off("open-url", onOpenUrl);
      listening = false;
      pending = null;
      armed = null;
    };
  },
  rpc: {
    /** Is a link prompt waiting? (No text: the page has to show it first.) */
    pending() {
      return !!fresh();
    },
    /** The page's composer holds `text`. If it's the link's prompt, it may be sent once. */
    claim(ctx, [text], sender) {
      const p = fresh();
      if (!p || typeof text !== "string") return null;
      if (normalize(text) !== normalize(p.prompt)) return null;
      pending = null;
      if (p.prompt.length > MAX_AUTO_CHARS) {
        log2(`link prompt is ${p.prompt.length} chars (over ${MAX_AUTO_CHARS}); not sending it by itself`);
        return null;
      }
      const delayMs = countdownMs(ctx.settings().delay);
      armed = { contentsId: sender.id, until: Date.now() + delayMs + 15e3 };
      return { delayMs };
    },
    /** Presses Enter in the page, as the keyboard would. Fallback when there's no send button. */
    enter(_ctx, _args, sender) {
      const ok = !!armed && armed.contentsId === sender.id && Date.now() < armed.until;
      armed = null;
      if (!ok) return false;
      for (const type of ["keyDown", "char", "keyUp"]) sender.sendInputEvent({ type, keyCode: type === "char" ? "\r" : "Enter" });
      return true;
    }
  }
};

// src/plugins/Tabs/meta.ts
var meta_default5 = {
  id: "Tabs",
  pluginName: "Tabs",
  description: "A tab bar for chats. Middle-click a chat in the sidebar, or right-click it → Open in New Tab (Ctrl/Cmd-click works on chat links). Drag tabs to reorder, middle-click or × to close, Ctrl+Tab to switch, Ctrl/Cmd+W closes the tab. Open tabs are remembered.",
  defaultEnabled: true,
  mainWindowOnly: true,
  settings: {
    chatNavigation: {
      type: "select",
      label: "Clicking a chat in the sidebar",
      default: "current-tab",
      options: [
        { value: "current-tab", label: "Opens it in the current tab (like a browser)" },
        { value: "new-tab", label: "Opens it in a new tab" }
      ]
    },
    showSingleTab: {
      type: "boolean",
      label: "Show the tab bar with only one tab",
      description: "Off: it appears once a second chat is open, so it doesn’t repeat the chat’s title above itself.",
      default: false
    },
    middleClickCloses: {
      type: "boolean",
      label: "Middle-click closes a tab",
      default: true
    }
  },
  liveSettings: ["chatNavigation", "showSingleTab", "middleClickCloses"]
};

// src/plugins/Tabs/main.ts
var import_node_fs19 = __toESM(require("node:fs"));
var import_node_path20 = __toESM(require("node:path"));

// src/plugins/Tabs/tabs.ts
var ID = "[A-Za-z0-9_-]{6,}";
var TABBABLE = new RegExp(`^/(?:(?:chat|project|cowork|code)/${ID}|new)$`);
function tabPath(pathname) {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return TABBABLE.test(p) ? p : null;
}

// src/plugins/Tabs/main.ts
var channel;
function findNavigateChannel(src) {
  const use = /([A-Za-z_$][\w$]*)\+"Navigation_\$_navigate"/.exec(src);
  const prefixes = [...src.matchAll(/([A-Za-z_$][\w$]*)="(\$eipc_message\$_[0-9a-f-]{36}_\$_claude\.web_\$_)"/g)];
  const named = use ? prefixes.find((m) => m[1] === use[1]) : void 0;
  const prefix = (named ?? prefixes[0])?.[2];
  return prefix && use ? `${prefix}Navigation_$_navigate` : null;
}
function navigateChannel(ctx) {
  if (channel !== void 0) return channel;
  try {
    const file2 = import_node_path20.default.join(process.resourcesPath, "app.asar", ".vite", "build", "mainView.js");
    channel = findNavigateChannel(import_node_fs19.default.readFileSync(file2, "utf8"));
  } catch (e) {
    ctx.log("could not read Claude’s preload:", e);
    channel = null;
  }
  ctx.log(channel ? "in-page navigation found" : "in-page navigation not found; tabs will reload the page");
  return channel;
}
function linkTab(link, contents) {
  try {
    const url = new URL(link);
    if (url.origin !== new URL(contents.getURL()).origin) return null;
    return tabPath(url.pathname);
  } catch {
    return null;
  }
}
var closeKeys = /* @__PURE__ */ new Map();
function stopCloseKey(contents) {
  closeKeys.get(contents)?.();
  closeKeys.delete(contents);
}
var main_default4 = {
  id: "Tabs",
  ready() {
    return () => {
      for (const c of [...closeKeys.keys()]) stopCloseKey(c);
    };
  },
  contextMenu(ctx, params, contents) {
    if (!ctx.isClaudePage(contents) || !params.linkURL) return [];
    const p = linkTab(params.linkURL, contents);
    if (!p) return [];
    const title = (params.linkText || "").trim().slice(0, 200);
    return [
      { label: "Open in New Tab", click: () => ctx.emitTo(contents, "open-tab", { path: p, title, focus: false }) }
    ];
  },
  rpc: {
    /** Go to `path` in the sending page without reloading. False if that isn't possible. */
    navigate(ctx, [target2], sender) {
      if (typeof target2 !== "string" || !target2.startsWith("/") || target2.startsWith("//") || target2.length > 600) return false;
      const ch = navigateChannel(ctx);
      if (!ch) return false;
      sender.send(ch, target2);
      return true;
    },
    /** Ctrl/Cmd+W closes the selected tab instead of the window while `on`. */
    closeShortcut(ctx, [on2], sender) {
      if (on2 !== true) return stopCloseKey(sender);
      if (closeKeys.has(sender)) return;
      const onInput = (event, input) => {
        if (input.type !== "keyDown" || input.key.toLowerCase() !== "w") return;
        const mod = process.platform === "darwin" ? input.meta && !input.control : input.control && !input.meta;
        if (!mod || input.alt || input.shift) return;
        event.preventDefault();
        if (!input.isAutoRepeat) ctx.emitTo(sender, "close-tab");
      };
      const gone = () => stopCloseKey(sender);
      sender.on("before-input-event", onInput);
      sender.once("destroyed", gone);
      closeKeys.set(sender, () => {
        sender.removeListener("before-input-event", onInput);
        sender.removeListener("destroyed", gone);
      });
    }
  }
};

// src/plugins/OpenInNewWindow/meta.ts
var meta_default6 = {
  id: "OpenInNewWindow",
  pluginName: "Open in New Window",
  description: "Right-click a chat in the sidebar (or any claude.ai chat link) → Open in New Window, to keep two chats side by side.",
  defaultEnabled: true,
  settings: {},
  note: "Extra windows show claude.ai with your login, themes and plugins, but local MCP servers and other desktop-only tools only work in the main window. Not available for Claude’s local (Cowork/gateway) chats."
};

// src/plugins/OpenInNewWindow/main.ts
var import_electron11 = require("electron");
var CLAUDE = "https://claude.ai";
var windows = /* @__PURE__ */ new Set();
function chatPath(link) {
  try {
    const u = new URL(link);
    if (u.origin !== CLAUDE) return null;
    return /^\/(?:chat|project)\/[A-Za-z0-9-]{8,}\/?$/.test(u.pathname) ? u.pathname.replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}
function openExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") void import_electron11.shell.openExternal(u.toString());
  } catch {
  }
}
function openChatWindow(ctx, path22, from) {
  const parent = from ? import_electron11.BrowserWindow.fromWebContents(from) : null;
  const [x, y] = parent ? parent.getPosition() : [void 0, void 0];
  const win = new import_electron11.BrowserWindow({
    width: 960,
    height: 820,
    ...x !== void 0 && y !== void 0 ? { x: x + 40, y: y + 40 } : {},
    title: "Claude",
    autoHideMenuBar: true,
    backgroundColor: import_electron11.nativeTheme.shouldUseDarkColors ? "#262624" : "#faf9f5",
    webPreferences: {
      // Claude's default session: same login, and Claudia's page runtime loads here too.
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });
  win.setMenu(null);
  windows.add(win);
  win.on("closed", () => windows.delete(win));
  const wc = win.webContents;
  popouts.add(wc);
  wc.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    try {
      if (new URL(url).origin === CLAUDE) return;
    } catch {
    }
    e.preventDefault();
    openExternal(url);
  });
  wc.on("page-title-updated", (e, title) => {
    e.preventDefault();
    win.setTitle(title || "Claude");
  });
  void win.loadURL(CLAUDE + path22).catch((err) => ctx.log("could not load", err));
  return win;
}
var main_default5 = {
  id: "OpenInNewWindow",
  ready() {
    return () => {
      windows.clear();
    };
  },
  contextMenu(ctx, params, contents) {
    if (!ctx.isClaudePage(contents)) return [];
    const path22 = chatPath(params.linkURL || "");
    if (!path22) return [];
    return [{ label: "Open in New Window", click: () => openChatWindow(ctx, path22, contents) }];
  },
  rpc: {
    open(ctx, [path22], sender) {
      if (typeof path22 !== "string") return false;
      const p = chatPath(CLAUDE + path22);
      if (!p) return false;
      openChatWindow(ctx, p, sender);
      return true;
    }
  }
};

// src/plugins/SlimComposer/meta.ts
var meta_default7 = {
  id: "SlimComposer",
  pluginName: "Slim Composer",
  description: "Hides the “Claude is AI and can make mistakes” line under the message box and can make the chat column wider.",
  defaultEnabled: false,
  settings: {
    hideDisclaimer: {
      type: "boolean",
      label: "Hide the “Claude can make mistakes” line",
      description: "It still applies. You just don’t have to read it every time.",
      default: true
    },
    chatWidth: {
      type: "select",
      label: "Chat width",
      description: "How wide the conversation and the message box can get.",
      default: "default",
      options: [
        { value: "default", label: "Claude’s default" },
        { value: "wide", label: "Wide" },
        { value: "wider", label: "Wider" },
        { value: "full", label: "Full window" }
      ]
    },
    composerMaxHeight: {
      type: "number",
      label: "Message box max height (% of window)",
      description: "How tall the message box grows while you type before it scrolls. 0 = Claude’s default.",
      default: 0,
      min: 0,
      max: 80,
      step: 5
    }
  },
  liveSettings: ["hideDisclaimer", "chatWidth", "composerMaxHeight"]
};

// src/plugins/StreamerMode/meta.ts
var meta_default8 = {
  id: "StreamerMode",
  pluginName: "Streamer Mode",
  description: "Blurs chat titles, your name and (optionally) the conversation while people can see your screen.",
  defaultEnabled: false,
  note: "Windows can’t tell an app that it’s being shared, so turn it on yourself: always on, or with the shortcut (it works even while Zoom or Teams is in front).",
  settings: {
    activation: {
      type: "select",
      label: "When",
      description: "The shortcut flips it either way.",
      default: "always",
      options: [
        { value: "always", label: "On whenever this plugin is enabled" },
        { value: "shortcut", label: "Off until I press the shortcut" }
      ]
    },
    shortcut: {
      type: "text",
      label: "Shortcut",
      description: "Works system-wide. Electron format, e.g. CommandOrControl+Shift+Alt+H. Empty = no shortcut.",
      default: "CommandOrControl+Shift+Alt+H",
      maxLength: 60
    },
    titles: { type: "boolean", label: "Hide chat titles", description: "Sidebar, tabs, header, search, the chats list and the window title.", default: true },
    account: { type: "boolean", label: "Hide your name", description: "The account button in the sidebar.", default: true },
    messages: { type: "boolean", label: "Hide the conversation", description: "Blurs every message. You can still type.", default: false },
    notifications: {
      type: "boolean",
      label: "Hide notification text",
      description: "Desktop notifications just say “Claude” while it’s on.",
      default: true
    },
    blur: { type: "number", label: "Blur strength (px)", description: "6 shows the shape without being readable.", default: 6, min: 2, max: 20 }
  },
  liveSettings: ["activation", "shortcut", "titles", "account", "messages", "notifications", "blur"]
};

// src/plugins/StreamerMode/main.ts
var import_electron12 = require("electron");
var HIDDEN_TITLE = "Claude";
var on = false;
var accel = "";
var accelOk = true;
var pages2 = /* @__PURE__ */ new Map();
var unpatch = null;
function windowOf(wc) {
  if (wc.isDestroyed()) return null;
  const w = import_electron12.BrowserWindow.fromWebContents(wc);
  return w && !w.isDestroyed() ? w : null;
}
function applyTitle(wc) {
  const w = windowOf(wc);
  if (w) w.setTitle(on ? HIDDEN_TITLE : wc.getTitle() || HIDDEN_TITLE);
}
function setOn(ctx, next) {
  if (next === on) return;
  on = next;
  for (const wc of pages2.keys()) applyTitle(wc);
  ctx.emit("state", on);
  ctx.log(`streamer mode ${on ? "on" : "off"}`);
}
function registerShortcut(ctx) {
  const want = String(ctx.settings().shortcut ?? "").trim();
  if (want === accel && accelOk) return { ok: true, accelerator: want };
  if (accel && accelOk) import_electron12.globalShortcut.unregister(accel);
  accel = want;
  accelOk = true;
  if (!want) return { ok: true, accelerator: "" };
  try {
    accelOk = import_electron12.globalShortcut.register(want, () => setOn(ctx, !on));
  } catch {
    accelOk = false;
  }
  if (!accelOk) ctx.log(`could not register shortcut ${want}`);
  return { ok: accelOk, accelerator: want };
}
function patchNotifications(ctx) {
  const proto = import_electron12.Notification.prototype;
  const original = proto.show;
  if (typeof original !== "function") return null;
  const patched = function() {
    if (on && ctx.settings().notifications) {
      try {
        this.title = HIDDEN_TITLE;
        this.subtitle = "";
        this.body = "New notification (hidden by Streamer Mode)";
        if (this.toastXml) this.toastXml = "";
      } catch {
        return;
      }
    }
    return original.call(this);
  };
  proto.show = patched;
  return () => {
    if (proto.show === patched) proto.show = original;
  };
}
var plugin = {
  id: "StreamerMode",
  ready(ctx) {
    on = ctx.settings().activation === "always";
    registerShortcut(ctx);
    unpatch = patchNotifications(ctx);
    return () => {
      if (accel && accelOk) import_electron12.globalShortcut.unregister(accel);
      accel = "";
      accelOk = true;
      unpatch?.();
      unpatch = null;
      on = false;
      for (const [wc, off] of pages2) {
        off();
        applyTitle(wc);
      }
      pages2.clear();
    };
  },
  contents(_ctx, wc) {
    if (pages2.has(wc)) return;
    const onTitle = () => {
      if (on) setImmediate(() => applyTitle(wc));
    };
    wc.on("page-title-updated", onTitle);
    const forget = () => pages2.delete(wc);
    wc.once("destroyed", forget);
    pages2.set(wc, () => {
      wc.removeListener("page-title-updated", onTitle);
      wc.removeListener("destroyed", forget);
    });
    if (on) applyTitle(wc);
  },
  rpc: {
    sync(ctx) {
      return { on, shortcut: registerShortcut(ctx) };
    },
    set(ctx, [value]) {
      if (typeof value !== "boolean") throw new Error("bad argument");
      setOn(ctx, value);
      return on;
    }
  }
};
var main_default6 = plugin;

// src/plugins/NoUpsell/meta.ts
var meta_default9 = {
  id: "NoUpsell",
  pluginName: "No Upsell",
  description: "Hides upgrade buttons and promos for other Anthropic products. Usage-limit warnings stay.",
  defaultEnabled: false,
  note: "Settings › Billing keeps its Upgrade button, so you can still upgrade on purpose.",
  settings: {
    paidPlans: {
      type: "boolean",
      label: "Hide upgrade prompts",
      description: "“Upgrade” buttons, links and plan cards outside Settings.",
      default: true
    },
    productPromos: {
      type: "boolean",
      label: "Hide product promos",
      description: "Nudges for Claude Code, Claude for Science, Code Review and similar.",
      default: true
    }
  },
  liveSettings: ["paidPlans", "productPromos"]
};

// src/plugins/SidebarTrim/meta.ts
var meta_default10 = {
  id: "SidebarTrim",
  pluginName: "Sidebar Trim",
  description: "Adds the Code tab’s “More” and “Edit sidebar” to the Chat sidebar: hover More, choose Edit sidebar…, and untick what you don’t use (Projects, Artifacts, Explore...).",
  defaultEnabled: true,
  settings: {
    hidden: {
      type: "text",
      label: "Hidden items",
      description: "Managed from Edit sidebar… under the sidebar’s More.",
      default: "[]",
      hidden: true
    }
  },
  liveSettings: ["hidden"]
};

// src/plugins/TidyAccountMenu/meta.ts
var item = (label) => ({ type: "boolean", label: `Move “${label}”`, default: true });
var meta_default11 = {
  id: "TidyAccountMenu",
  pluginName: "Tidy Account Menu",
  description: "Moves Language, Help, View all plans and Get apps out of the account menu (bottom-left) and into Claude’s Settings dialog.",
  defaultEnabled: false,
  settings: {
    language: item("Language"),
    help: item("Help"),
    plans: item("View all plans"),
    apps: item("Get apps and extensions"),
    feedback: { type: "boolean", label: "Hide “Send feedback”", default: true }
  },
  liveSettings: ["language", "help", "plans", "apps", "feedback"]
};

// src/plugins/Oneko/meta.ts
var meta_default12 = {
  id: "Oneko",
  pluginName: "oneko",
  description: "A little cat that chases your mouse around the window. From oneko.js by adryd (MIT), via Slick.",
  defaultEnabled: false,
  settings: {
    speed: { type: "number", label: "Speed", description: "Pixels the cat moves per frame.", default: 10, min: 1, max: 40 }
  },
  liveSettings: ["speed"]
};

// claudia:claudia:plugins/main
var metas2 = [meta_default, meta_default2, meta_default3, meta_default4, meta_default5, meta_default6, meta_default7, meta_default8, meta_default9, meta_default10, meta_default11, meta_default12];
var mains2 = [main_default, main_default2, main_default3, main_default4, main_default5, main_default6];

// claudia:claudia:themes
var claudia_themes_default = { "amoled": { "name": "AMOLED", "description": "True black, for OLED screens", "author": "Claudia", "palette": { "background": "#000000", "sidebar": "#000000", "surface": "#0a0a0a", "popover": "#121212", "text": "#ececec", "subtext": "#b4b4b4", "muted": "#7d7d7d", "border": "#222222", "accent": "#d97757", "brand": "#d97757", "userMessage": "#161616", "danger": "#ff6b6b", "success": "#5fd38d", "warning": "#f5c451" } }, "catppuccin-frappe": { "name": "Catppuccin Frappé", "description": "Soothing pastel, muted dark", "author": "Palette by Catppuccin (MIT), github.com/catppuccin", "palette": { "background": "#303446", "sidebar": "#292c3c", "surface": "#292c3c", "popover": "#414559", "text": "#c6d0f5", "subtext": "#b5bfe2", "muted": "#737994", "border": "#414559", "accent": "#ca9ee6", "brand": "#ef9f76", "userMessage": "#414559", "danger": "#e78284", "success": "#a6d189", "warning": "#e5c890" } }, "catppuccin-latte": { "name": "Catppuccin Latte", "description": "Soothing pastel, light", "author": "Palette by Catppuccin (MIT), github.com/catppuccin", "palette": { "background": "#eff1f5", "sidebar": "#e6e9ef", "surface": "#f5f6f9", "popover": "#ffffff", "text": "#4c4f69", "subtext": "#5c5f77", "muted": "#9ca0b0", "border": "#ccd0da", "accent": "#8839ef", "brand": "#fe640b", "userMessage": "#ccd0da", "danger": "#d20f39", "success": "#40a02b", "warning": "#df8e1d" } }, "catppuccin-macchiato": { "name": "Catppuccin Macchiato", "description": "Soothing pastel, medium dark", "author": "Palette by Catppuccin (MIT), github.com/catppuccin", "palette": { "background": "#24273a", "sidebar": "#1e2030", "surface": "#1e2030", "popover": "#363a4f", "text": "#cad3f5", "subtext": "#b8c0e0", "muted": "#6e738d", "border": "#363a4f", "accent": "#c6a0f6", "brand": "#f5a97f", "userMessage": "#363a4f", "danger": "#ed8796", "success": "#a6da95", "warning": "#eed49f" } }, "catppuccin-mocha": { "name": "Catppuccin Mocha", "description": "Soothing pastel, darkest", "author": "Palette by Catppuccin (MIT), github.com/catppuccin", "palette": { "background": "#1e1e2e", "sidebar": "#181825", "surface": "#181825", "popover": "#313244", "text": "#cdd6f4", "subtext": "#bac2de", "muted": "#6c7086", "border": "#313244", "accent": "#cba6f7", "brand": "#fab387", "userMessage": "#313244", "danger": "#f38ba8", "success": "#a6e3a1", "warning": "#f9e2af" } }, "catppuccin": { "name": "Catppuccin (follows light/dark)", "description": "Latte in light mode, Mocha in dark mode", "author": "Palette by Catppuccin (MIT), github.com/catppuccin", "light": { "palette": { "background": "#eff1f5", "sidebar": "#e6e9ef", "surface": "#f5f6f9", "popover": "#ffffff", "text": "#4c4f69", "subtext": "#5c5f77", "muted": "#9ca0b0", "border": "#ccd0da", "accent": "#8839ef", "brand": "#fe640b", "userMessage": "#ccd0da", "danger": "#d20f39", "success": "#40a02b", "warning": "#df8e1d" } }, "dark": { "palette": { "background": "#1e1e2e", "sidebar": "#181825", "surface": "#181825", "popover": "#313244", "text": "#cdd6f4", "subtext": "#bac2de", "muted": "#6c7086", "border": "#313244", "accent": "#cba6f7", "brand": "#fab387", "userMessage": "#313244", "danger": "#f38ba8", "success": "#a6e3a1", "warning": "#f9e2af" } } }, "gruvbox-dark": { "name": "Gruvbox Dark", "description": "Warm retro colors", "author": "Palette by Pavel Pertsev (MIT), github.com/morhetz/gruvbox", "palette": { "background": "#282828", "sidebar": "#1d2021", "surface": "#32302f", "popover": "#3c3836", "text": "#ebdbb2", "subtext": "#d5c4a1", "muted": "#928374", "border": "#504945", "accent": "#fabd2f", "brand": "#fe8019", "userMessage": "#3c3836", "danger": "#fb4934", "success": "#b8bb26", "warning": "#fabd2f" } }, "gruvbox-light": { "name": "Gruvbox Light", "description": "Warm retro colors, light", "author": "Palette by Pavel Pertsev (MIT), github.com/morhetz/gruvbox", "palette": { "background": "#fbf1c7", "sidebar": "#f2e5bc", "surface": "#f9f5d7", "popover": "#fbf1c7", "text": "#3c3836", "subtext": "#504945", "muted": "#7c6f64", "border": "#d5c4a1", "accent": "#076678", "brand": "#af3a03", "userMessage": "#ebdbb2", "danger": "#9d0006", "success": "#79740e", "warning": "#b57614" } }, "nord-light": { "name": "Nord Light", "description": "Snow Storm with Frost accents", "author": "Palette by Arctic Ice Studio (MIT), nordtheme.com", "palette": { "background": "#eceff4", "sidebar": "#e5e9f0", "surface": "#f2f4f8", "popover": "#ffffff", "text": "#2e3440", "subtext": "#3b4252", "muted": "#6c7a92", "border": "#d8dee9", "accent": "#5e81ac", "brand": "#d08770", "userMessage": "#e5e9f0", "danger": "#bf616a", "success": "#6b8f4e", "warning": "#c08a2e" } }, "nord": { "name": "Nord", "description": "Arctic, north-bluish (dark)", "author": "Palette by Arctic Ice Studio (MIT), nordtheme.com", "palette": { "background": "#2e3440", "sidebar": "#272c36", "surface": "#3b4252", "popover": "#3b4252", "text": "#eceff4", "subtext": "#d8dee9", "muted": "#8a93a6", "border": "#434c5e", "accent": "#88c0d0", "brand": "#d08770", "userMessage": "#3b4252", "danger": "#bf616a", "success": "#a3be8c", "warning": "#ebcb8b" } } };

// src/main/index.ts
var CLAUDIA_VERSION = true ? "0.3.0" : "dev";
var appDir2 = __dirname;
var OWN_FLAGS = ["--claudia-safe", "--claudia-official", "--claudia-retry", "--claudia-builtin", "--claudia-ready"];
var flags = new Set(process.argv.filter((a) => OWN_FLAGS.includes(a)));
process.argv = process.argv.filter((a) => !OWN_FLAGS.includes(a));
var safeMode2 = flags.has("--claudia-safe") || process.env.CLAUDIA_SAFE_MODE === "1";
function readState() {
  try {
    return JSON.parse(import_node_fs20.default.readFileSync(paths.state, "utf8"));
  } catch {
    return {};
  }
}
function writeState(patch) {
  try {
    import_node_fs20.default.mkdirSync(paths.home, { recursive: true });
    import_node_fs20.default.writeFileSync(paths.state, JSON.stringify({ ...readState(), ...patch }, null, 2));
  } catch (e) {
    log.warn("could not write state.json:", e);
  }
}
var major = (v) => Number.parseInt(v.split(".")[0] ?? "", 10);
function preflight(claude) {
  const ours = process.versions.electron;
  if (!claude.electron) {
    log.warn("couldn't read Claude's Electron version; trying anyway");
    return null;
  }
  if (major(claude.electron) !== major(ours)) {
    return `Claude ${claude.version} now runs on Electron ${claude.electron}; this Claudia has Electron ${ours}.`;
  }
  if (claude.electron !== ours) log.warn(`Electron ${ours} differs from Claude's ${claude.electron} (same major, should be fine)`);
  return null;
}
function crashLoop(claude) {
  if (flags.has("--claudia-retry")) return false;
  const boot = readState().boot;
  return !!boot && boot.claudeVersion === claude.version && boot.claudiaVersion === CLAUDIA_VERSION && boot.attempts >= 3 && Date.now() - boot.at < 6 * 36e5;
}
function main() {
  log.info(`Claudia ${CLAUDIA_VERSION} on Electron ${process.versions.electron}${safeMode2 ? " (safe mode)" : ""}`);
  const claude = findClaude();
  if (flags.has("--claudia-ready")) return readyMode(claude);
  if (flags.has("--claudia-official")) {
    launchOfficialClaude(claude, claudeLinksIn(process.argv));
    import_electron13.app.exit(0);
    return;
  }
  if (!claude) return failSafe("not-found", "Claude Desktop is not installed (or not where Claudia looks).", null);
  log.info(`Claude ${claude.version} (${claude.kind}, Electron ${claude.electron || "?"}) at ${claude.resources}`);
  const mismatch = preflight(claude);
  if (mismatch) return failSafe("electron-mismatch", mismatch, claude);
  if (crashLoop(claude)) {
    return failSafe("crash-loop", `Claude ${claude.version} failed to start in Claudia 3 times in a row.`, claude);
  }
  import_node_fs20.default.mkdirSync(paths.profile, { recursive: true });
  import_electron13.app.setPath("userData", paths.profile);
  import_electron13.app.setAppLogsPath(import_node_path21.default.join(paths.logs, "claude"));
  if (process.platform === "win32") import_electron13.app.setAppUserModelId(CLAUDIA_AUMID);
  const settings = settingsStore.load();
  try {
    prepareNatives(claude);
  } catch (e) {
    return failSafe("natives", `Could not copy Claude's native modules: ${String(e)}`, claude);
  }
  try {
    const mcp = startMcpSync();
    import_electron13.app.once("will-quit", () => mcp.stop());
  } catch (e) {
    log.warn("MCP config sync did not start:", e);
  }
  setBuiltinThemes(claudia_themes_default);
  pluginHost.init({ metas: metas2, mains: mains2, safeMode: safeMode2, isAllowed: allowedOrigin });
  const rescanUserPlugins = () => {
    try {
      pluginHost.setUserMetas(userPlugins.rescan());
    } catch (e) {
      log.warn("could not read the user plugins folder:", e);
    }
  };
  rescanUserPlugins();
  applyPatches(claude, { ownClaudeLinks: () => settingsStore.get().loader.ownClaudeLinks });
  registerScheme();
  let succeeded = false;
  const succeed = (why, reachedClaude) => {
    if (reachedClaude) confirmBuild();
    if (succeeded) return;
    succeeded = true;
    writeState({ boot: { claudeVersion: claude.version, claudiaVersion: CLAUDIA_VERSION, attempts: 0, at: Date.now() } });
    log.info("started fine:", why);
    startUpdateChecks();
  };
  let earlyError = null;
  process.on("uncaughtException", (e) => {
    if (!succeeded) earlyError ??= e;
    log.error("uncaught exception:", e);
  });
  process.on("unhandledRejection", (e) => {
    if (!succeeded) earlyError ??= e;
    log.warn("unhandled rejection:", e);
  });
  const focusedClaudePage = () => {
    const pages3 = pluginHost.pages();
    const focused = import_electron13.webContents.getFocusedWebContents();
    return focused && pages3.includes(focused) ? focused : pages3[0];
  };
  const restart = (safe = false) => {
    const args = process.argv.slice(1).filter((a) => !/^claude:\/\//i.test(a));
    import_electron13.app.relaunch({ args: safe ? [...args, "--claudia-safe"] : args });
    import_electron13.app.exit(0);
  };
  const openOfficial = () => launchOfficialClaude(claude);
  const updater2 = initUpdater({
    claudiaVersion: CLAUDIA_VERSION,
    page: focusedClaudePage,
    isClaudePage: (c) => pluginHost.pages().includes(c),
    restart: () => restart(false)
  });
  setMenuHandlers({
    openSettings,
    reload: () => focusedClaudePage()?.reload(),
    toggleDevTools: () => {
      const c = import_electron13.webContents.getFocusedWebContents() ?? focusedClaudePage();
      c?.toggleDevTools();
    },
    openOfficial,
    openLogs: () => void import_electron13.shell.openPath(paths.logs),
    safeMode: () => restart(true)
  });
  pluginHost.boot();
  import_electron13.app.once("ready", () => {
    if (import_electron13.app.hasSingleInstanceLock()) {
      const prev = readState().boot;
      const same = prev && prev.claudeVersion === claude.version && prev.claudiaVersion === CLAUDIA_VERSION;
      writeState({
        boot: { claudeVersion: claude.version, claudiaVersion: CLAUDIA_VERSION, attempts: (same ? prev.attempts : 0) + 1, at: Date.now() }
      });
      setTimeout(() => succeed("still running after a minute", !earlyError), 6e4).unref();
      setTimeout(() => {
        if (!succeeded && earlyError && import_electron13.BrowserWindow.getAllWindows().length === 0) {
          failSafe("no-window", `Claude did not open a window and threw: ${String(earlyError)}`, claude);
        }
      }, 45e3).unref();
    }
    try {
      setupSession({
        appDir: appDir2,
        claudeVersion: claude.version,
        claudiaVersion: CLAUDIA_VERSION,
        safeMode: safeMode2,
        openSettings,
        onPageBoot: () => succeed("claude.ai loaded", true)
      });
      setupSettingsWindow({
        appDir: appDir2,
        claude,
        claudiaVersion: CLAUDIA_VERSION,
        safeMode: safeMode2,
        updater: updater2,
        actions: {
          reloadPages: () => pluginHost.pages().forEach((p) => p.reload()),
          rescanUserPlugins,
          restart,
          openOfficial
        }
      });
      pluginHost.ready();
      const hook = process.env.CLAUDIA_TEST_HOOK;
      if (hook) require(hook)({ app: import_electron13.app, BrowserWindow: import_electron13.BrowserWindow, webContents: import_electron13.webContents, pluginHost, settingsStore, paths, log, openSettings });
    } catch (e) {
      log.error("Claudia setup after ready failed; continuing without plugins:", e);
    }
  });
  if (settings.loader.ownClaudeLinks === false) log.info("claude:// links stay with the official app");
  initAppIcon({ appDir: appDir2, claudeAsar: claude.asar, claudeExe: claude.exe });
  try {
    require(claude.asar);
  } catch (e) {
    return failSafe("claude-threw", `Claude failed to load: ${e instanceof Error ? e.stack || e.message : String(e)}`, claude);
  }
}
try {
  main();
} catch (e) {
  failSafe("claudia-threw", e instanceof Error ? e.stack || e.message : String(e), null);
}
