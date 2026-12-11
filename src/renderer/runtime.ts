// Claudia's in-page runtime. Runs in claude.ai's main world (started by the
// preload), starts the enabled plugins and gives each one a ClaudiaAPI.
// Every plugin is isolated: one throwing never takes the others (or the page) down.

import { plugins } from 'claudia:plugins/renderer';
import type { ClaudiaAPI, ClaudiaPlugin, PluginMeta } from '../shared/Plugin.ts';
import { pluginConfig, type ClaudiaSettings, type PluginSettings } from '../shared/settings.ts';
import { showToast } from './toast.ts';
import { installEntryPoints } from './entryPoints.ts';
import { installSettingsPane, openClaudiaSettings, paneEvent } from './settingsPane.ts';
import { readKit } from './kit.ts';
import { userPluginLoader } from './userPlugins.ts';

type Bridge = {
  data: BootData;
  rpc(id: string, method: string, args: unknown[]): Promise<unknown>;
  loadUserPlugin(id: string): Promise<void>;
  storageGet(id: string, key: string): Promise<unknown>;
  storageSet(id: string, key: string, value: unknown): Promise<boolean>;
  setSetting(id: string, key: string, value: unknown): Promise<void>;
  userFile(id: string, key: string): Promise<string | null>;
  openSettings(): void;
  ui(name: string, ...args: unknown[]): Promise<any>;
  toastAction?(id: string): void;
  log(level: string, text: string): void;
  onEvent(cb: (message: any) => void): void;
};

export type BootData = {
  settings: ClaudiaSettings;
  metas: (PluginMeta & { hasMain: boolean })[];
  themes: { id: string; source: string; theme: Record<string, unknown> }[];
  platform: string;
  claudeVersion: string;
  claudiaVersion: string;
  safeMode: boolean;
  assetBase: string;
  /** A window Claudia opened (Open in New Window), not Claude's main window. */
  popout: boolean;
  hasUserPlugins: boolean;
};

declare global {
  interface Window {
    __claudia?: { claim(): Bridge | null };
    __claudiaRuntime?: { version: string; data: BootData; plugins(): string[]; readKit(): unknown };
  }
}

const fmt = (args: unknown[]) =>
  args.map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'string' ? a : safeJson(a))).join(' ');
const safeJson = (v: unknown) => {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
};

type Running = {
  meta: PluginMeta;
  instance: ClaudiaPlugin<any> | null;
  config: PluginSettings;
  abort: AbortController;
  cleanups: Set<() => void>;
  sheets: Map<string, CSSStyleSheet>;
  eventHandlers: Map<string, Set<(payload: unknown) => void>>;
};

function boot() {
  const claimed = window.__claudia?.claim();
  if (!claimed || window.__claudiaRuntime) return;
  const bridge: Bridge = claimed;
  const data = bridge.data;
  const running = new Map<string, Running>();
  let settings = data.settings;

  const metaById = new Map(data.metas.map((m) => [m.id, m]));
  const order = data.metas.map((m) => m.id).filter((id) => plugins[id] || metaById.get(id)?.source === 'user');
  const loadUserPlugin = userPluginLoader(window, (id) => bridge.loadUserPlugin(id));

  // Navigation: the Navigation API sees pushState/replaceState/back/forward alike.
  const navListeners = new Set<(url: URL) => void>();
  let lastHref = location.href;
  const fireNav = () => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    const url = new URL(location.href);
    for (const l of navListeners) {
      try {
        l(url);
      } catch (e) {
        bridge.log('warn', `navigation listener failed: ${fmt([e])}`);
      }
    }
  };
  const nav = (window as any).navigation;
  if (nav?.addEventListener) nav.addEventListener('currententrychange', () => queueMicrotask(fireNav));
  window.addEventListener('popstate', fireNav);
  setInterval(fireNav, 1000);

  function applySheets() {
    const ours = new Set<CSSStyleSheet>();
    for (const id of order) for (const sheet of running.get(id)?.sheets.values() ?? []) ours.add(sheet);
    const others = document.adoptedStyleSheets.filter((s) => !(s as any).__claudia);
    document.adoptedStyleSheets = [...others, ...ours];
  }

  function makeApi(r: Running): ClaudiaAPI {
    const id = r.meta.id;
    const track = (fn: () => void) => {
      r.cleanups.add(fn);
      return () => {
        r.cleanups.delete(fn);
        fn();
      };
    };
    return {
      id,
      env: { platform: data.platform, claudeVersion: data.claudeVersion, claudiaVersion: data.claudiaVersion, themes: data.themes },
      userFileUrl: (key) => bridge.userFile(id, key).catch(() => null),
      get signal() {
        return r.abort.signal;
      },
      setStyle(css, key = 'default') {
        if (css == null) r.sheets.delete(key);
        else {
          let sheet = r.sheets.get(key);
          if (!sheet) {
            sheet = new CSSStyleSheet();
            (sheet as any).__claudia = id;
            r.sheets.set(key, sheet);
          }
          sheet.replaceSync(css);
        }
        applySheets();
      },
      onNavigate(cb) {
        navListeners.add(cb);
        try {
          cb(new URL(location.href));
        } catch (e) {
          this.log('navigation callback failed', e);
        }
        return track(() => navListeners.delete(cb));
      },
      observe(cb, opts = {}) {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const wait = opts.debounceMs ?? 100;
        const run = () => {
          timer = null;
          try {
            cb();
          } catch (e) {
            bridge.log('warn', `[${id}] observer failed: ${fmt([e])}`);
          }
        };
        const mo = new MutationObserver(() => {
          if (wait <= 0) return run();
          if (!timer) timer = setTimeout(run, wait);
        });
        mo.observe(opts.root ?? document, { childList: true, subtree: true, attributes: !!opts.attributes });
        return track(() => {
          mo.disconnect();
          if (timer) clearTimeout(timer);
        });
      },
      waitFor<T extends Element>(selector: string, timeoutMs = 15000) {
        return new Promise<T | null>((resolve) => {
          const found = document.querySelector<T>(selector);
          if (found) return resolve(found);
          const mo = new MutationObserver(() => {
            const el = document.querySelector<T>(selector);
            if (el) done(el);
          });
          const timer = setTimeout(() => done(null), timeoutMs);
          const done = (el: T | null) => {
            mo.disconnect();
            clearTimeout(timer);
            r.abort.signal.removeEventListener('abort', onAbort);
            resolve(el);
          };
          const onAbort = () => done(null);
          r.abort.signal.addEventListener('abort', onAbort);
          mo.observe(document, { childList: true, subtree: true });
        });
      },
      storage: {
        async get<T>(key: string, fallback: T) {
          const v = await bridge.storageGet(id, key).catch(() => undefined);
          return (v === undefined || v === null ? fallback : v) as T;
        },
        set: (key, value) => bridge.storageSet(id, key, value).catch(() => false),
      },
      settings: { set: (key, value) => bridge.setSetting(id, key, value) },
      main: {
        call: <T,>(method: string, ...args: unknown[]) => bridge.rpc(id, method, args) as Promise<T>,
        on(event, cb) {
          let set = r.eventHandlers.get(event);
          if (!set) r.eventHandlers.set(event, (set = new Set()));
          set.add(cb);
          return track(() => set!.delete(cb));
        },
      },
      assetUrl: (p) => data.assetBase + p.split('/').map(encodeURIComponent).join('/'),
      toast: (text, opts) => {
        const t = showToast(text, opts);
        return Object.assign(track(t), { update: t.update });
      },
      log: (...args) => bridge.log('info', `[${id}] ${fmt(args)}`),
    };
  }

  async function startPlugin(id: string) {
    const meta = metaById.get(id);
    const builtin = plugins[id];
    const user = meta?.source === 'user';
    if (!meta || (!builtin && !user) || running.has(id)) return;
    const config = pluginConfig(meta.settings, meta.defaultEnabled, settings.plugins[id]);
    if (!config.enabled || data.safeMode) return;
    if (meta.mainWindowOnly && data.popout) return;
    const r: Running = {
      meta,
      instance: null,
      config,
      abort: new AbortController(),
      cleanups: new Set(),
      sheets: new Map(),
      eventHandlers: new Map(),
    };
    running.set(id, r);
    try {
      const Plugin = builtin ?? (await loadUserPlugin(id));
      // Turned off (or restarted) while its code was loading.
      if (running.get(id) !== r) return;
      const instance = new Plugin(makeApi(r), config);
      r.instance = instance;
      await instance.start();
    } catch (e) {
      bridge.log('error', `[${id}] failed to start: ${fmt([e])}`);
      if (running.get(id) === r) await stopPlugin(id);
      if (user && !data.popout) showToast(`${meta.pluginName} (your plugin) didn't start: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300), { timeoutMs: 8000 });
    }
  }

  async function stopPlugin(id: string) {
    const r = running.get(id);
    if (!r) return;
    running.delete(id);
    try {
      await r.instance?.stop();
    } catch (e) {
      bridge.log('warn', `[${id}] failed to stop cleanly: ${fmt([e])}`);
    }
    r.abort.abort();
    for (const fn of [...r.cleanups]) {
      try {
        fn();
      } catch {}
    }
    r.sheets.clear();
    applySheets();
  }

  async function onSettings(next: ClaudiaSettings) {
    const prev = settings;
    settings = next;
    for (const id of order) {
      const meta = metaById.get(id)!;
      const before = pluginConfig(meta.settings, meta.defaultEnabled, prev.plugins[id]);
      const after = pluginConfig(meta.settings, meta.defaultEnabled, next.plugins[id]);
      const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
      if (!changed.length) continue;
      const r = running.get(id);
      if (!after.enabled) {
        await stopPlugin(id);
      } else if (!r) {
        await startPlugin(id);
      } else if (changed.every((k) => meta.liveSettings?.includes(k)) && r.instance) {
        Object.assign(r.config, after);
        try {
          r.instance.onSettingsChange(changed);
        } catch (e) {
          bridge.log('warn', `[${id}] settings change failed: ${fmt([e])}`);
        }
      } else {
        await stopPlugin(id);
        await startPlugin(id);
      }
    }
  }

  bridge.onEvent((message) => {
    if (message?.kind === 'settings') void onSettings(message.settings);
    else if (message?.kind === 'toast' && typeof message.text === 'string') {
      // From Claudia itself (e.g. "update ready"); the button only names an action main knows.
      const action = message.action && typeof message.action.id === 'string'
        ? { label: String(message.action.label), run: () => bridge.toastAction?.(message.action.id) }
        : undefined;
      showToast(message.text, { timeoutMs: typeof message.timeoutMs === 'number' ? message.timeoutMs : 8000, action });
    } else if (message?.kind === 'ui' && typeof message.event === 'string') {
      paneEvent(message.event, message.payload);
    } else if (message?.kind === 'plugin') {
      for (const cb of running.get(message.plugin)?.eventHandlers.get(message.event) ?? []) {
        try {
          cb(message.payload);
        } catch (e) {
          bridge.log('warn', `[${message.plugin}] event handler failed: ${fmt([e])}`);
        }
      }
    }
  });

  installSettingsPane((name, ...args) => bridge.ui(name, ...args));

  // Ctrl/Cmd+Shift+, opens Claudia Settings from the page too.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ',' || e.code === 'Comma') {
        if (e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey) {
          e.preventDefault();
          void openClaudiaSettings();
        }
      }
    },
    true,
  );

  window.__claudiaRuntime = Object.freeze({
    version: data.claudiaVersion,
    data,
    plugins: () => [...running.keys()],
    readKit: () => readKit(document),
  });

  // The runtime starts before the page has an <html> element; plugins expect one.
  const go = () => {
    whenBody(() => installEntryPoints((tab) => void openClaudiaSettings(tab), { userPlugins: data.hasUserPlugins }));
    for (const id of order) void startPlugin(id);
    bridge.log('info', `runtime up on ${location.origin}${location.pathname} with ${[...running.keys()].join(', ') || 'no plugins'}`);
  };
  if (document.documentElement) go();
  else {
    const mo = new MutationObserver(() => {
      if (!document.documentElement) return;
      mo.disconnect();
      go();
    });
    mo.observe(document, { childList: true });
  }
}

function whenBody(fn: () => void) {
  if (document.body) return fn();
  const mo = new MutationObserver(() => {
    if (!document.body) return;
    mo.disconnect();
    fn();
  });
  mo.observe(document.documentElement, { childList: true });
}

try {
  boot();
} catch (e) {
  console.error('[claudia] runtime failed', e);
}
