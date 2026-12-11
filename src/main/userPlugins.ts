// User plugins: folders the user drops into %APPDATA%\Claudia\plugins, each with a
// plugin.json (what meta.ts is for a built-in) and an index.js (what index.ts is).
// Like Slick's user plugins they run in the page only: no main.js, nothing of
// theirs ever runs in Claude's main process. They start turned off.

import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { normalizeValue, type Setting, type SettingsSchema } from '../shared/settings.ts';
import type { PluginMeta } from '../shared/Plugin.ts';

export const USER_PREFIX = 'user:';
export const MAX_META_BYTES = 256_000;
export const MAX_CODE_BYTES = 2_000_000;
const FOLDER_RE = /^[A-Za-z0-9][\w.-]{0,63}$/;
const KEY_RE = /^[A-Za-z_]\w{0,63}$/;

export type UserPlugin = { meta: PluginMeta; folder: string; entry: string };
export type UserPluginProblem = { folder: string; error: string };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function str(v: unknown, what: string, max: number, required = false): string | undefined {
  if (v === undefined || v === null) {
    if (required) throw new Error(`${what} is missing`);
    return undefined;
  }
  if (typeof v !== 'string') throw new Error(`${what} has to be text`);
  if (required && !v.trim()) throw new Error(`${what} is empty`);
  if (v.length > max) throw new Error(`${what} is longer than ${max} characters`);
  return v;
}

function num(v: unknown, what: string): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} has to be a number`);
  return v;
}

function parseSetting(key: string, raw: unknown): Setting {
  const at = `setting "${key}"`;
  if (!record(raw)) throw new Error(`${at} has to be an object`);
  const base = {
    label: str(raw.label, `${at}: label`, 200, true)!,
    description: str(raw.description, `${at}: description`, 1000),
    hidden: raw.hidden === undefined ? undefined : raw.hidden === true,
  };
  let s: Setting;
  switch (raw.type) {
    case 'boolean':
      if (typeof raw.default !== 'boolean') throw new Error(`${at}: default has to be true or false`);
      s = { ...base, type: 'boolean', default: raw.default };
      break;
    case 'number':
      s = {
        ...base,
        type: 'number',
        default: num(raw.default, `${at}: default`) ?? NaN,
        min: num(raw.min, `${at}: min`),
        max: num(raw.max, `${at}: max`),
        step: num(raw.step, `${at}: step`),
      };
      if (!Number.isFinite(s.default)) throw new Error(`${at}: default is missing`);
      break;
    case 'text':
      s = {
        ...base,
        type: 'text',
        default: str(raw.default, `${at}: default`, 10_000) ?? '',
        maxLength: num(raw.maxLength, `${at}: maxLength`),
        placeholder: str(raw.placeholder, `${at}: placeholder`, 200),
      };
      break;
    case 'textarea':
      s = { ...base, type: 'textarea', default: str(raw.default, `${at}: default`, 100_000) ?? '', placeholder: str(raw.placeholder, `${at}: placeholder`, 200) };
      break;
    case 'color':
      s = { ...base, type: 'color', default: str(raw.default, `${at}: default`, 9, true)! };
      break;
    case 'select': {
      const dynamic = raw.dynamicOptions === undefined ? undefined : raw.dynamicOptions;
      if (dynamic !== undefined && dynamic !== 'themes') throw new Error(`${at}: dynamicOptions can only be "themes"`);
      const list = raw.options ?? [];
      if (!Array.isArray(list) || list.length > 200) throw new Error(`${at}: options has to be a list (at most 200)`);
      const options = list.map((o, i) => {
        if (!record(o)) throw new Error(`${at}: option ${i + 1} has to be an object`);
        return { value: str(o.value, `${at}: option ${i + 1} value`, 200, true)!, label: str(o.label, `${at}: option ${i + 1} label`, 200, true)! };
      });
      if (!options.length && !dynamic) throw new Error(`${at}: has no options`);
      s = { ...base, type: 'select', default: str(raw.default, `${at}: default`, 200, true)!, options, dynamicOptions: dynamic };
      break;
    }
    case 'file':
      // A file setting makes Claudia serve a local file to the page. Built-ins only.
      throw new Error(`${at}: user plugins can't have file settings`);
    default:
      throw new Error(`${at}: unknown type ${JSON.stringify(raw.type)}`);
  }
  for (const k of Object.keys(s) as (keyof Setting)[]) if (s[k] === undefined) delete s[k];
  const allowed =
    normalizeValue(s, s.default) === s.default &&
    (s.type !== 'select' || !!s.dynamicOptions || s.options.some((o) => o.value === s.default)) &&
    (s.type !== 'color' || /^#[0-9a-f]{3,8}$/i.test(s.default));
  if (!allowed) throw new Error(`${at}: default isn't one of the allowed values`);
  return s;
}

export function parseSchema(raw: unknown): SettingsSchema {
  if (raw === undefined) return {};
  if (!record(raw)) throw new Error('settings has to be an object');
  const keys = Object.keys(raw);
  if (keys.length > 100) throw new Error('too many settings (at most 100)');
  const out: SettingsSchema = {};
  for (const key of keys) {
    if (!KEY_RE.test(key) || key === 'enabled') throw new Error(`"${key}" can't be a setting name`);
    out[key] = parseSetting(key, raw[key]);
  }
  return out;
}

/** plugin.json → a PluginMeta. Throws with a message for the user when it's wrong. */
export function parseUserMeta(folder: string, raw: unknown): PluginMeta {
  if (!FOLDER_RE.test(folder)) throw new Error('the folder name can only have letters, digits, dots, dashes and underscores');
  if (!record(raw)) throw new Error('plugin.json has to hold an object');
  if (raw.main !== undefined) throw new Error("user plugins run in the page only; there's no main half");
  const settings = parseSchema(raw.settings);
  const live = raw.liveSettings;
  if (live !== undefined && (!Array.isArray(live) || live.some((k) => typeof k !== 'string'))) throw new Error('liveSettings has to be a list of setting names');
  const meta: PluginMeta = {
    id: USER_PREFIX + folder,
    pluginName: str(raw.name ?? raw.pluginName, 'name', 80, true)!,
    description: str(raw.description, 'description', 1000) ?? '',
    defaultEnabled: false,
    settings,
    source: 'user',
  };
  const liveKeys = (live as string[] | undefined)?.filter((k) => Object.hasOwn(settings, k));
  if (liveKeys?.length) meta.liveSettings = liveKeys;
  const note = str(raw.note, 'note', 500);
  if (note) meta.note = note;
  if (raw.mainWindowOnly === true) meta.mainWindowOnly = true;
  const version = str(raw.version, 'version', 40);
  if (version) meta.version = version;
  const author = str(raw.author, 'author', 100);
  if (author) meta.author = author;
  return meta;
}

function readSmall(file: string, max: number): string {
  const st = fs.statSync(file);
  if (!st.isFile()) throw new Error(`${path.basename(file)} isn't a file`);
  if (st.size > max) throw new Error(`${path.basename(file)} is bigger than ${Math.round(max / 1000)} KB`);
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
}

/** Reads every plugin folder in dir. A broken one is reported, never thrown. */
export function scanUserPlugins(dir: string): { plugins: UserPlugin[]; problems: UserPluginProblem[] } {
  const plugins: UserPlugin[] = [];
  const problems: UserPluginProblem[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { plugins, problems };
  }
  const seen = new Set<string>();
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    let isDir = e.isDirectory();
    if (e.isSymbolicLink()) {
      try {
        isDir = fs.statSync(full).isDirectory();
      } catch {}
    }
    if (!isDir) {
      if (/\.js$/i.test(e.name)) problems.push({ folder: e.name, error: 'put it in a folder of its own, next to a plugin.json' });
      continue;
    }
    try {
      const key = e.name.toLowerCase();
      if (seen.has(key)) throw new Error('another folder has the same name');
      seen.add(key);
      let json: unknown;
      try {
        json = JSON.parse(readSmall(path.join(full, 'plugin.json'), MAX_META_BYTES));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new Error('plugin.json is missing');
        throw new Error(`plugin.json: ${err instanceof Error ? err.message : String(err)}`);
      }
      const meta = parseUserMeta(e.name, json);
      if (fs.existsSync(path.join(full, 'main.js'))) throw new Error("has a main.js; user plugins run in the page only");
      const entry = path.join(full, 'index.js');
      if (!fs.existsSync(entry)) throw new Error('index.js is missing');
      plugins.push({ meta, folder: e.name, entry });
    } catch (err) {
      problems.push({ folder: e.name, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { plugins, problems };
}

/**
 * The code the page runs for one user plugin. It hands a CommonJS-style factory to the
 * runtime, which only takes ids it's waiting for. require('claudia') is the only import.
 */
export function wrapUserCode(id: string, folder: string, code: string): string {
  return (
    `;(function(){var d=window.__claudiaUserDefine;if(typeof d!=='function')return;` +
    `d(${JSON.stringify(id)},function(module,exports,require){\n${code}\n});})();\n` +
    `//# sourceURL=claudia-plugins/${encodeURIComponent(folder)}/index.js`
  );
}

let current: { plugins: UserPlugin[]; problems: UserPluginProblem[] } = { plugins: [], problems: [] };

export const userPlugins = {
  /** Reads the folder again. Takes effect for pages loaded after this. */
  rescan(): PluginMeta[] {
    current = scanUserPlugins(paths.userPlugins);
    for (const p of current.problems) log.warn(`user plugin ${p.folder} skipped: ${p.error}`);
    if (current.plugins.length) log.info(`user plugins: ${current.plugins.map((p) => p.folder).join(', ')}`);
    return current.plugins.map((p) => p.meta);
  },
  problems: () => current.problems,
  /** The page code for one user plugin (read fresh each time), or null. */
  code(id: string): string | null {
    const p = current.plugins.find((x) => x.meta.id === id);
    if (!p) return null;
    try {
      return wrapUserCode(id, p.folder, readSmall(p.entry, MAX_CODE_BYTES));
    } catch (e) {
      log.warn(`user plugin ${p.folder}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  },
};
