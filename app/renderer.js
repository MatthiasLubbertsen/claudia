"use strict";
(() => {
  // claudia:claudia:plugins/renderer
  var plugins = {};

  // src/shared/settings.ts
  var record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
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
    const src = record(stored) ? stored : {};
    const out = { enabled: typeof src.enabled === "boolean" ? src.enabled : defaultEnabled };
    for (const [key, setting] of Object.entries(schema)) out[key] = normalizeValue(setting, src[key]);
    return out;
  }

  // src/renderer/toast.ts
  var host = null;
  function ensureHost() {
    if (host?.isConnected) return host;
    host = document.createElement("div");
    host.setAttribute("data-claudia", "toasts");
    Object.assign(host.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483646",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      alignItems: "flex-end",
      pointerEvents: "none"
    });
    (document.body ?? document.documentElement).appendChild(host);
    return host;
  }
  function showToast(text, opts = {}) {
    const el = document.createElement("div");
    el.setAttribute("role", "status");
    Object.assign(el.style, {
      pointerEvents: "auto",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      maxWidth: "420px",
      padding: "10px 14px",
      borderRadius: "10px",
      font: "13px/1.4 var(--cds-font-sans, system-ui, sans-serif)",
      color: "var(--cds-text-primary, #222)",
      background: "var(--cds-surface-popover, var(--cds-surface-2, #fff))",
      border: "1px solid var(--cds-border-strong, rgba(0,0,0,.2))",
      boxShadow: "0 6px 24px rgba(0,0,0,.18)"
    });
    const label = document.createElement("span");
    label.textContent = text;
    el.appendChild(label);
    let timer = null;
    const close = () => {
      if (timer) clearTimeout(timer);
      el.remove();
    };
    if (opts.action) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = opts.action.label;
      Object.assign(btn.style, {
        font: "inherit",
        fontWeight: "600",
        padding: "4px 10px",
        borderRadius: "6px",
        border: "1px solid var(--cds-border-strong, rgba(0,0,0,.2))",
        background: "transparent",
        color: "inherit",
        cursor: "pointer"
      });
      btn.addEventListener("click", () => {
        close();
        opts.action.run();
      });
      el.appendChild(btn);
    }
    ensureHost().appendChild(el);
    if (opts.timeoutMs !== 0) timer = setTimeout(close, opts.timeoutMs ?? 4e3);
    return close;
  }

  // src/renderer/runtime.ts
  var fmt = (args) => args.map((a) => a instanceof Error ? a.stack || a.message : typeof a === "string" ? a : safeJson(a)).join(" ");
  var safeJson = (v) => {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  };
  function boot() {
    const claimed = window.__claudia?.claim();
    if (!claimed || window.__claudiaRuntime) return;
    const bridge = claimed;
    const data = bridge.data;
    const running = /* @__PURE__ */ new Map();
    let settings = data.settings;
    const metaById = new Map(data.metas.map((m) => [m.id, m]));
    const order = data.metas.map((m) => m.id).filter((id) => plugins[id]);
    const navListeners = /* @__PURE__ */ new Set();
    let lastHref = location.href;
    const fireNav = () => {
      if (location.href === lastHref) return;
      lastHref = location.href;
      const url = new URL(location.href);
      for (const l of navListeners) {
        try {
          l(url);
        } catch (e) {
          bridge.log("warn", `navigation listener failed: ${fmt([e])}`);
        }
      }
    };
    const nav = window.navigation;
    if (nav?.addEventListener) nav.addEventListener("currententrychange", () => queueMicrotask(fireNav));
    window.addEventListener("popstate", fireNav);
    setInterval(fireNav, 1e3);
    function applySheets() {
      const ours = /* @__PURE__ */ new Set();
      for (const id of order) for (const sheet of running.get(id)?.sheets.values() ?? []) ours.add(sheet);
      const others = document.adoptedStyleSheets.filter((s) => !s.__claudia);
      document.adoptedStyleSheets = [...others, ...ours];
    }
    function makeApi(r) {
      const id = r.meta.id;
      const track = (fn) => {
        r.cleanups.add(fn);
        return () => {
          r.cleanups.delete(fn);
          fn();
        };
      };
      return {
        id,
        get signal() {
          return r.abort.signal;
        },
        setStyle(css, key = "default") {
          if (css == null) r.sheets.delete(key);
          else {
            let sheet = r.sheets.get(key);
            if (!sheet) {
              sheet = new CSSStyleSheet();
              sheet.__claudia = id;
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
            this.log("navigation callback failed", e);
          }
          return track(() => navListeners.delete(cb));
        },
        observe(cb, opts = {}) {
          let timer = null;
          const wait = opts.debounceMs ?? 100;
          const run = () => {
            timer = null;
            try {
              cb();
            } catch (e) {
              bridge.log("warn", `[${id}] observer failed: ${fmt([e])}`);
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
        waitFor(selector, timeoutMs = 15e3) {
          return new Promise((resolve) => {
            const found = document.querySelector(selector);
            if (found) return resolve(found);
            const mo = new MutationObserver(() => {
              const el = document.querySelector(selector);
              if (el) done(el);
            });
            const timer = setTimeout(() => done(null), timeoutMs);
            const done = (el) => {
              mo.disconnect();
              clearTimeout(timer);
              r.abort.signal.removeEventListener("abort", onAbort);
              resolve(el);
            };
            const onAbort = () => done(null);
            r.abort.signal.addEventListener("abort", onAbort);
            mo.observe(document, { childList: true, subtree: true });
          });
        },
        storage: {
          async get(key, fallback) {
            const v = await bridge.storageGet(id, key).catch(() => void 0);
            return v === void 0 || v === null ? fallback : v;
          },
          set: (key, value) => bridge.storageSet(id, key, value).catch(() => false)
        },
        settings: { set: (key, value) => bridge.setSetting(id, key, value) },
        main: {
          call: (method, ...args) => bridge.rpc(id, method, args),
          on(event, cb) {
            let set = r.eventHandlers.get(event);
            if (!set) r.eventHandlers.set(event, set = /* @__PURE__ */ new Set());
            set.add(cb);
            return track(() => set.delete(cb));
          }
        },
        assetUrl: (p) => data.assetBase + p.split("/").map(encodeURIComponent).join("/"),
        toast: (text, opts) => track(showToast(text, opts)),
        log: (...args) => bridge.log("info", `[${id}] ${fmt(args)}`)
      };
    }
    async function startPlugin(id) {
      const meta = metaById.get(id);
      const Plugin = plugins[id];
      if (!meta || !Plugin || running.has(id)) return;
      const config = pluginConfig(meta.settings, meta.defaultEnabled, settings.plugins[id]);
      if (!config.enabled || data.safeMode) return;
      const r = {
        meta,
        instance: null,
        config,
        abort: new AbortController(),
        cleanups: /* @__PURE__ */ new Set(),
        sheets: /* @__PURE__ */ new Map(),
        eventHandlers: /* @__PURE__ */ new Map()
      };
      running.set(id, r);
      try {
        const instance = new Plugin(makeApi(r), config);
        r.instance = instance;
        await instance.start();
      } catch (e) {
        bridge.log("error", `[${id}] failed to start: ${fmt([e])}`);
        await stopPlugin(id);
      }
    }
    async function stopPlugin(id) {
      const r = running.get(id);
      if (!r) return;
      running.delete(id);
      try {
        await r.instance?.stop();
      } catch (e) {
        bridge.log("warn", `[${id}] failed to stop cleanly: ${fmt([e])}`);
      }
      r.abort.abort();
      for (const fn of [...r.cleanups]) {
        try {
          fn();
        } catch {
        }
      }
      r.sheets.clear();
      applySheets();
    }
    async function onSettings(next) {
      const prev = settings;
      settings = next;
      for (const id of order) {
        const meta = metaById.get(id);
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
            bridge.log("warn", `[${id}] settings change failed: ${fmt([e])}`);
          }
        } else {
          await stopPlugin(id);
          await startPlugin(id);
        }
      }
    }
    bridge.onEvent((message) => {
      if (message?.kind === "settings") void onSettings(message.settings);
      else if (message?.kind === "plugin") {
        for (const cb of running.get(message.plugin)?.eventHandlers.get(message.event) ?? []) {
          try {
            cb(message.payload);
          } catch (e) {
            bridge.log("warn", `[${message.plugin}] event handler failed: ${fmt([e])}`);
          }
        }
      }
    });
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "," || e.code === "Comma") {
          if (e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey) {
            e.preventDefault();
            bridge.openSettings();
          }
        }
      },
      true
    );
    window.__claudiaRuntime = Object.freeze({
      version: data.claudiaVersion,
      data,
      plugins: () => [...running.keys()]
    });
    for (const id of order) void startPlugin(id);
    bridge.log("info", `runtime up on ${location.origin}${location.pathname} with ${[...running.keys()].join(", ") || "no plugins"}`);
  }
  try {
    boot();
  } catch (e) {
    console.error("[claudia] runtime failed", e);
  }
})();
