// Main-process side of plugins: settings per plugin, the optional privileged
// main.ts halves, per-plugin storage and the event channel to the page.

import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { addContextMenuHook } from './patch.ts';
import { settingsStore } from './settingsStore.ts';
import { pluginConfig, type PluginSettings } from '../shared/settings.ts';
import type { MainCtx, MainPlugin, PluginMeta } from '../shared/Plugin.ts';

export type HostOptions = {
  metas: PluginMeta[];
  mains: MainPlugin[];
  safeMode: boolean;
  isAllowed: (url: string) => boolean;
};

const pages = new Set<Electron.WebContents>();
let builtinMetas: PluginMeta[] = [];
let metas: PluginMeta[] = [];
const mains = new Map<string, MainPlugin>();
const ctxs = new Map<string, MainCtx>();
const disposers = new Map<string, () => void>();
const seenContents = new WeakSet<Electron.WebContents>();
let safeMode = false;
let isAllowed: (url: string) => boolean = () => false;

export function configFor(id: string): PluginSettings {
  const meta = metas.find((m) => m.id === id);
  if (!meta) return { enabled: false };
  const cfg = pluginConfig(meta.settings, meta.defaultEnabled, settingsStore.get().plugins[id]);
  if (safeMode) cfg.enabled = false;
  return cfg;
}

export const isEnabled = (id: string) => configFor(id).enabled;

function send(contents: Electron.WebContents, message: unknown) {
  if (!contents.isDestroyed()) contents.send('claudia:event', message);
}

export function broadcast(message: unknown) {
  for (const c of pages) send(c, message);
}

function ctxFor(id: string): MainCtx {
  let ctx = ctxs.get(id);
  if (ctx) return ctx;
  ctx = {
    id,
    settings: () => configFor(id),
    emit: (event, payload) => broadcast({ kind: 'plugin', plugin: id, event, payload }),
    emitTo: (contents, event, payload) => send(contents, { kind: 'plugin', plugin: id, event, payload }),
    isClaudePage: (contents) => pages.has(contents),
    log: (...a) => log.info(`[${id}]`, ...a),
  };
  ctxs.set(id, ctx);
  return ctx;
}

function guard<T>(id: string, what: string, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    log.error(`plugin ${id} ${what} failed:`, e);
    return undefined;
  }
}

function startMain(id: string) {
  const plugin = mains.get(id);
  if (!plugin || disposers.has(id)) return;
  const dispose = guard(id, 'ready', () => plugin.ready?.(ctxFor(id)));
  disposers.set(id, typeof dispose === 'function' ? dispose : () => {});
  for (const c of pages) guard(id, 'contents', () => plugin.contents?.(ctxFor(id), c));
}

function stopMain(id: string) {
  const dispose = disposers.get(id);
  if (!dispose) return;
  disposers.delete(id);
  guard(id, 'stop', dispose);
}

export const pluginHost = {
  init(opts: HostOptions) {
    builtinMetas = opts.metas;
    metas = [...builtinMetas];
    safeMode = opts.safeMode;
    isAllowed = opts.isAllowed;
    for (const m of opts.mains) mains.set(m.id, m);
    addContextMenuHook((params, contents) => {
      const items: Electron.MenuItemConstructorOptions[] = [];
      if (!pages.has(contents)) return items;
      for (const [id, plugin] of mains) {
        if (!plugin.contextMenu || !disposers.has(id)) continue;
        items.push(...(guard(id, 'contextMenu', () => plugin.contextMenu!(ctxFor(id), params, contents)) ?? []));
      }
      return items;
    });
  },
  /** Before app-ready. */
  boot() {
    for (const [id, plugin] of mains) if (isEnabled(id)) guard(id, 'boot', () => plugin.boot?.(ctxFor(id)));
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
          guard(id, 'settingsChanged', () => mains.get(id)?.settingsChanged?.(ctxFor(id)));
        }
      }
      broadcast({ kind: 'settings', settings: next });
    });
  },
  /** A page ran claudia:boot: it shows claude.ai with Claudia's runtime. */
  addPage(contents: Electron.WebContents) {
    pages.add(contents);
    if (seenContents.has(contents)) return;
    seenContents.add(contents);
    contents.once('destroyed', () => pages.delete(contents));
    contents.on('did-navigate', (_e, url) => {
      if (!isAllowed(url)) pages.delete(contents);
    });
    for (const [id, plugin] of mains) if (disposers.has(id)) guard(id, 'contents', () => plugin.contents?.(ctxFor(id), contents));
  },
  /** User plugins (renderer-only) next to the built-ins. An id a built-in has is ignored. */
  setUserMetas(user: PluginMeta[]) {
    const taken = new Set(builtinMetas.map((m) => m.id));
    metas = [...builtinMetas, ...user.filter((m) => !taken.has(m.id))];
  },
  isPage: (contents: Electron.WebContents) => pages.has(contents),
  pages: () => [...pages],
  metas: () => metas,
  hasMain: (id: string) => mains.has(id),
  async rpc(id: string, method: string, args: unknown[], sender: Electron.WebContents): Promise<unknown> {
    const plugin = mains.get(id);
    const fn = plugin?.rpc?.[method];
    if (!fn || !Object.hasOwn(plugin!.rpc!, method)) throw new Error(`no such call: ${id}.${method}`);
    if (!isEnabled(id)) throw new Error(`${id} is turned off`);
    return await fn(ctxFor(id), Array.isArray(args) ? args : [], sender);
  },
};

// Per-plugin storage: one small JSON file each, in Claudia's folder.
const safeId = (id: string) => id.replace(/[^\w-]/g, '_');
const storeCache = new Map<string, Record<string, unknown>>();

function storeFile(id: string) {
  return path.join(paths.pluginData, `${safeId(id)}.json`);
}

function loadStore(id: string): Record<string, unknown> {
  let s = storeCache.get(id);
  if (s) return s;
  try {
    s = JSON.parse(fs.readFileSync(storeFile(id), 'utf8'));
    if (!s || typeof s !== 'object' || Array.isArray(s)) s = {};
  } catch {
    s = {};
  }
  storeCache.set(id, s!);
  return s!;
}

export const pluginStorage = {
  get(id: string, key: string): unknown {
    return loadStore(id)[key];
  },
  set(id: string, key: string, value: unknown): boolean {
    const text = JSON.stringify(value ?? null);
    if (text.length > 1_000_000) return false;
    const s = loadStore(id);
    if (value === undefined || value === null) delete s[key];
    else s[key] = JSON.parse(text);
    try {
      fs.mkdirSync(paths.pluginData, { recursive: true });
      const file = storeFile(id);
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(s));
      fs.renameSync(`${file}.tmp`, file);
      return true;
    } catch (e) {
      log.warn(`storage write for ${id} failed:`, e);
      return false;
    }
  },
};
