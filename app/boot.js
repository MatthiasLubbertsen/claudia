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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/boot/index.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_module = require("node:module");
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

// src/shared/updates.ts
var MAX_ATTEMPTS = 3;
var UPDATER_PROTOCOL = 1;
var CHANNELS = ["stable", "main", "pr"];
var record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var EMPTY_STATE = { active: null, previous: null, trial: null, bad: [], reverted: null };
var SHA = /^[0-9a-f]{40}$/;
var buildId = (sha) => sha.slice(0, 12);
var shortSha = (sha) => sha.slice(0, 7);
function parseBuild(v) {
  if (!record(v)) return null;
  const { sha, channel } = v;
  if (typeof sha !== "string" || !SHA.test(sha) || !CHANNELS.includes(channel)) return null;
  const str = (x) => typeof x === "string" ? x.slice(0, 500) : void 0;
  return {
    id: buildId(sha),
    sha,
    channel,
    version: str(v.version) ?? "0.0.0",
    label: str(v.label) ?? shortSha(sha),
    pr: typeof v.pr === "number" ? v.pr : void 0,
    title: str(v.title),
    author: str(v.author),
    url: str(v.url),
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
function pickBoot(read, argv, exists2, now = Date.now()) {
  const state = structuredClone(read);
  if (argv.includes("--claudia-builtin")) return { build: null, state, changed: false, note: "started with --claudia-builtin" };
  const active = state.active;
  if (!active) return { build: null, state, changed: false };
  if (!exists2(active.id)) return { build: null, state, changed: false, note: `build ${active.label} is missing; using the installed copy` };
  if (state.trial && state.trial.id === active.id) {
    if (state.trial.attempts >= MAX_ATTEMPTS) {
      const next = dropActive(state, exists2, now);
      return {
        build: next.active,
        state: next,
        changed: true,
        note: `${active.label} didn't start ${MAX_ATTEMPTS} times; went back to ${next.active ? next.active.label : "the installed copy"}`
      };
    }
    const counts = !argv.some((a) => a === "--claudia-ready" || a === "--claudia-official");
    if (counts) {
      state.trial.attempts += 1;
      return { build: active, state, changed: true };
    }
  }
  return { build: active, state, changed: false };
}
function dropActive(read, exists2, now = Date.now()) {
  const state = structuredClone(read);
  const active = state.active;
  if (!active) return state;
  const back = state.previous && exists2(state.previous.id) ? state.previous : null;
  if (!state.bad.includes(active.id)) state.bad.push(active.id);
  state.reverted = { id: active.id, label: active.label, at: now };
  state.active = back;
  state.previous = null;
  state.trial = null;
  return state;
}

// src/boot/index.ts
var builtinDir = __dirname;
var versionsDir = paths.versions;
var stateFile = import_node_path2.default.join(versionsDir, "state.json");
var load = (0, import_node_module.createRequire)(__filename);
var exists = (id) => import_node_fs.default.existsSync(import_node_path2.default.join(versionsDir, id, "app", "main.js")) && import_node_fs.default.existsSync(import_node_path2.default.join(versionsDir, id, "build.json"));
function readState() {
  let text = null;
  try {
    text = import_node_fs.default.readFileSync(stateFile, "utf8");
  } catch {
  }
  return parseState(text);
}
function writeState(state) {
  try {
    const tmp = `${stateFile}.${process.pid}.tmp`;
    import_node_fs.default.writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n");
    import_node_fs.default.renameSync(tmp, stateFile);
  } catch {
  }
}
var pick = pickBoot(readState(), process.argv, exists);
if (pick.changed) writeState(pick.state);
var info = { protocol: UPDATER_PROTOCOL, builtinDir, versionsDir, build: pick.build, note: pick.note };
globalThis.__claudiaBoot = info;
if (!pick.build) {
  load(import_node_path2.default.join(builtinDir, "main.js"));
} else {
  try {
    load(import_node_path2.default.join(versionsDir, pick.build.id, "app", "main.js"));
  } catch (e) {
    const label = pick.build.label;
    writeState(dropActive(pick.state, exists));
    info.build = null;
    info.note = `${label} failed to load (${e instanceof Error ? e.message : String(e)}); using the installed copy`;
    load(import_node_path2.default.join(builtinDir, "main.js"));
  }
}
