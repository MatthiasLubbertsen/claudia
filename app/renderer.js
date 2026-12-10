"use strict";
(() => {
  // src/shared/Plugin.ts
  var ClaudiaPlugin = class {
    constructor(api, config) {
      this.api = api;
      this.config = config;
    }
    stop() {
    }
    /** Called instead of a restart when every changed key is in meta.liveSettings. */
    onSettingsChange(_changed) {
    }
    log = (...args) => this.api.log(...args);
  };

  // src/plugins/Themes/compile.ts
  function parseColor(input) {
    const s = input.trim().toLowerCase();
    let m = /^#([0-9a-f]{3,8})$/.exec(s);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
      if (h.length !== 6 && h.length !== 8) return null;
      const n = (i) => Number.parseInt(h.slice(i, i + 2), 16);
      return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
    }
    m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
    if (m) {
      const a = m[4] === void 0 ? 1 : m[4].endsWith("%") ? Number.parseFloat(m[4]) / 100 : Number.parseFloat(m[4]);
      return [Number(m[1]), Number(m[2]), Number(m[3]), a];
    }
    return null;
  }
  var clamp = (n, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, n));
  var hex2 = (n) => Math.round(clamp(n)).toString(16).padStart(2, "0");
  function toHex([r, g, b, a]) {
    return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ""}`;
  }
  function mix(a, b, t) {
    const x = parseColor(a);
    const y = parseColor(b);
    if (!x || !y) return a;
    return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, 1]);
  }
  function withAlpha(color, alpha) {
    const c = parseColor(color);
    return c ? toHex([c[0], c[1], c[2], alpha]) : color;
  }
  function luminance(color) {
    const c = parseColor(color);
    if (!c) return 0;
    const lin = (v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }
  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }
  var isDark = (color) => luminance(color) < 0.2;
  function onColor(fill, dark = "#111111", light = "#ffffff") {
    return contrast(fill, light) >= contrast(fill, dark) ? light : dark;
  }
  var GRAY = {
    0: "#ffffff",
    10: "#fcfcfc",
    20: "#f9f9f9",
    30: "#f6f6f6",
    40: "#f3f3f3",
    50: "#efefef",
    60: "#ececec",
    70: "#e9e9e9",
    80: "#e6e6e6",
    90: "#e3e3e3",
    100: "#e0e0e0",
    150: "#d1d1d1",
    200: "#c2c2c2",
    250: "#b3b3b3",
    300: "#a4a4a4",
    350: "#959595",
    400: "#878787",
    450: "#797979",
    500: "#6b6b6b",
    550: "#5e5e5e",
    600: "#515151",
    650: "#444444",
    700: "#383838",
    750: "#2c2c2c",
    800: "#202020",
    810: "#1e1e1e",
    820: "#1c1c1c",
    830: "#1a1a1a",
    840: "#181818",
    850: "#151515",
    860: "#131313",
    870: "#111111",
    880: "#0f0f0f",
    890: "#0d0d0d",
    900: "#0b0b0b"
  };
  var STEPS = Object.keys(GRAY).map(Number);
  var stepT = (n) => (255 - parseColor(GRAY[n])[0]) / (255 - 11);
  var ACCENT_STEPS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900];
  function accentRamp(accent) {
    const out = {};
    for (const n of ACCENT_STEPS) {
      out[n] = n < 450 ? mix(accent, "#ffffff", (450 - n) / 400 * 0.92) : n === 450 ? accent : mix(accent, "#000000", (n - 450) / 450 * 0.8);
    }
    return out;
  }
  function roleRamp(name, color) {
    const ramp = accentRamp(color);
    return ACCENT_STEPS.map((n) => `--cds-role-${name}-${n}: ${ramp[n]}`);
  }
  function paletteVars(p) {
    const dark = isDark(p.background);
    const bg = p.background;
    const fg = p.text;
    const sidebar = p.sidebar ?? (dark ? mix(bg, "#000000", 0.25) : mix(bg, fg, 0.035));
    const surface = p.surface ?? (dark ? mix(bg, fg, 0.06) : mix(bg, "#ffffff", 0.6));
    const popover = p.popover ?? (dark ? mix(bg, fg, 0.09) : "#ffffff");
    const subtext = p.subtext ?? mix(fg, bg, 0.28);
    const muted = p.muted ?? mix(fg, bg, 0.5);
    const border = p.border ?? withAlpha(fg, 0.12);
    let accentText = p.accent;
    for (let i = 0; i < 6 && contrast(accentText, bg) < 3.2; i++) accentText = mix(accentText, fg, 0.25);
    const brand = p.brand ?? p.accent;
    const out = [];
    const [light, darkest] = dark ? [fg, bg] : [bg, fg];
    for (const n of STEPS) {
      const t = stepT(n);
      out.push(`--cds-neutral-${n}: ${mix(bg, fg, t)}`);
      out.push(`--cds-gray-${n}: ${mix(light, darkest, t)}`);
    }
    const ramp = accentRamp(p.accent);
    for (const n of ACCENT_STEPS) out.push(`--cds-role-accent-${n}: ${ramp[n]}`);
    out.push(`--cds-role-accent-fill: ${p.accent}`, `--cds-role-accent-fill-hover: ${mix(p.accent, dark ? "#ffffff" : "#000000", 0.12)}`);
    if (p.danger) out.push(...roleRamp("danger", p.danger));
    if (p.success) out.push(...roleRamp("success", p.success));
    if (p.warning) out.push(...roleRamp("warning", p.warning));
    [0.05, 0.1, 0.2, 0.35, 0.5, 0.6, 0.7, 0.85, 0.95].forEach((a, i) => out.push(`--cds-alpha-${i + 1}: ${withAlpha(fg, a)}`));
    out.push(
      `--cds-surface-0: ${sidebar}`,
      `--cds-surface-1: ${bg}`,
      `--cds-surface-2: ${surface}`,
      `--cds-surface-3: ${popover}`,
      `--cds-surface-popover: ${popover}`,
      `--cds-surface-panel: ${surface}`,
      `--cds-surface-sidebar: ${sidebar}`,
      `--cds-page-bg: ${bg}`,
      `--cds-wash-ink: ${fg}`,
      `--cds-text-primary: ${fg}`,
      `--cds-text-secondary: ${subtext}`,
      `--cds-text-muted: ${muted}`,
      `--cds-solid-primary: ${fg}`,
      `--cds-solid-secondary: ${subtext}`,
      `--cds-solid-muted: ${muted}`,
      `--cds-border: ${border}`,
      `--cds-border-strong: ${p.border ? mix(p.border, fg, 0.2) : withAlpha(fg, 0.2)}`,
      `--cds-border-stronger: ${withAlpha(fg, 0.4)}`,
      `--cds-text-accent: ${accentText}`,
      `--cds-fill-accent: ${p.accent}`,
      `--cds-fill-accent-hover: ${mix(p.accent, dark ? "#ffffff" : "#000000", 0.12)}`,
      `--cds-on-accent: ${p.onAccent ?? onColor(p.accent)}`,
      `--cds-fill-brand: ${brand}`,
      `--cds-fill-brand-hover: ${mix(brand, dark ? "#ffffff" : "#000000", 0.12)}`,
      `--cds-fill-brand-icon-only: ${brand}`,
      `--cds-on-brand: ${p.onBrand ?? onColor(brand)}`,
      `--cds-clay: ${brand}`,
      `--cds-clay-emphasized: ${brand}`,
      `--cds-tooltip-bg: ${fg}`,
      `--cds-tooltip-fg: ${bg}`,
      `color-scheme: ${dark ? "dark" : "light"}`
    );
    if (p.userMessage) out.push(`--cds-bg-user-message: ${p.userMessage}`);
    if (p.danger) out.push(`--cds-text-danger: ${p.danger}`, `--cds-fill-danger: ${p.danger}`, `--cds-on-danger: ${onColor(p.danger)}`);
    if (p.success) out.push(`--cds-text-success: ${p.success}`, `--cds-fill-success: ${p.success}`, `--cds-on-success: ${onColor(p.success)}`);
    if (p.warning) out.push(`--cds-text-warning: ${p.warning}`, `--cds-fill-warning: ${p.warning}`, `--cds-on-warning: ${onColor(p.warning)}`);
    return out;
  }
  var CSS_VALUE = /^[^;{}<>]*$/;
  var safeVar = (k, v) => /^--[\w-]+$/.test(k) && CSS_VALUE.test(v);
  function pickPalette(theme, mode) {
    const valid = (p) => !!p && typeof p === "object" && typeof p.background === "string" && typeof p.text === "string" && typeof p.accent === "string";
    const byMode = theme[mode]?.palette;
    if (valid(byMode)) return byMode;
    if (valid(theme.palette)) return theme.palette;
    const other = theme[mode === "light" ? "dark" : "light"]?.palette;
    return valid(other) ? other : null;
  }
  function tokenSelector(dark) {
    const list = [":root", ":root[data-mode]", ".cds-root", ".cds-root[data-mode]", "[data-cds-theme]", "[data-code-theme-ground]"];
    if (dark) list.push(".cds-dark-scope", ".cds-dark-scope[data-mode]");
    return list.join(",\n");
  }
  function compileTheme(theme, mode) {
    const palette = pickPalette(theme, mode);
    const decls = palette ? paletteVars(palette) : [];
    const fonts = theme.fonts ?? {};
    const font = (v) => v && CSS_VALUE.test(v) ? v : null;
    if (font(fonts.sans)) decls.push(`--cds-font-sans: ${fonts.sans}`, `--font-anthropic-sans: ${fonts.sans}`, `--font-ui: ${fonts.sans}`);
    if (font(fonts.serif)) decls.push(`--cds-font-voice: ${fonts.serif}`, `--font-anthropic-serif: ${fonts.serif}`, `--font-claude-response: ${fonts.serif}`);
    if (font(fonts.mono)) decls.push(`--cds-font-mono: ${fonts.mono}`, `--font-anthropic-mono: ${fonts.mono}`, `--font-mono: ${fonts.mono}`);
    for (const [k, v] of Object.entries(theme.vars ?? {})) if (typeof v === "string" && safeVar(k, v)) decls.push(`${k}: ${v}`);
    const dark = palette ? isDark(palette.background) : mode === "dark";
    let css = "";
    if (decls.length) css += `${tokenSelector(dark)} {
${decls.map((d) => `  ${d} !important;`).join("\n")}
}
`;
    if (palette) {
      const sel = palette.selection ?? withAlpha(palette.accent, 0.3);
      css += `::selection, :root:root:root *::selection { background: ${sel} !important; background-color: ${sel} !important; color: inherit !important; }
`;
      css += `${tokenSelector(dark)} { --selection-bg: ${sel} !important; --cds-selection: ${sel} !important; --cds-bg-selection: ${sel} !important; }
`;
      css += `html, body { background-color: ${palette.background} !important; }
`;
    }
    const extra = Array.isArray(theme.css) ? theme.css.join("\n") : typeof theme.css === "string" ? theme.css : "";
    if (extra) css += extra + "\n";
    return css;
  }

  // src/plugins/Themes/index.ts
  var Themes = class extends ClaudiaPlugin {
    media = matchMedia("(prefers-color-scheme: dark)");
    requested = void 0;
    start() {
      this.apply();
      const onMedia = () => this.apply();
      this.media.addEventListener("change", onMedia, { signal: this.api.signal });
      const mo = new MutationObserver(() => this.apply());
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
      this.api.signal.addEventListener("abort", () => mo.disconnect());
    }
    onSettingsChange() {
      this.apply();
    }
    mode() {
      const m = document.documentElement.dataset.mode;
      if (m === "light" || m === "dark") return m;
      return this.media.matches ? "dark" : "light";
    }
    apply() {
      const id = String(this.config.theme);
      const entry = this.api.env.themes.find((t) => t.id === id);
      const mode = this.mode();
      let css = "";
      if (entry) {
        try {
          css = compileTheme(entry.theme, mode);
        } catch (e) {
          this.log("theme failed to compile", id, e);
        }
      }
      this.api.setStyle(css || null, "theme");
      this.syncMode(entry?.theme);
      const custom = String(this.config.customCss ?? "").trim();
      this.api.setStyle(custom || null, "custom");
      document.documentElement.toggleAttribute("data-claudia-theme", !!css);
    }
    /** Single-palette theme: ask main to put Claude in that palette's mode. */
    syncMode(theme) {
      const single = theme && !theme.light && !theme.dark && theme.palette?.background;
      const want = this.config.matchMode && single ? isDark(theme.palette.background) ? "dark" : "light" : null;
      if (want === this.requested) return;
      this.requested = want;
      void this.api.main.call("setMode", want).catch((e) => this.log("could not set mode", e));
    }
    async stop() {
      document.documentElement.removeAttribute("data-claudia-theme");
      if (this.requested) await this.api.main.call("setMode", null).catch(() => {
      });
    }
  };

  // src/plugins/CustomFonts/index.ts
  var FILE_FAMILY = "ClaudiaCustomFont";
  var quote = (name) => /^[\w -]+$/.test(name) ? `"${name}"` : JSON.stringify(name);
  var clean = (v) => String(v ?? "").replace(/[;{}<>"\\]/g, "").trim();
  var CustomFonts = class extends ClaudiaPlugin {
    generation = 0;
    start() {
      void this.apply();
    }
    onSettingsChange() {
      void this.apply();
    }
    async apply() {
      const gen = ++this.generation;
      const fileUrl = clean(this.config.sansFile) ? await this.api.userFileUrl("sansFile") : null;
      if (gen !== this.generation || this.api.signal.aborted) return;
      const sansName = fileUrl ? FILE_FAMILY : clean(this.config.sans);
      const serif = clean(this.config.serif);
      const mono = clean(this.config.mono);
      const scale = Number(this.config.scale) || 100;
      const decls = [];
      if (sansName) {
        const stack = `${quote(sansName)}, system-ui, sans-serif`;
        decls.push(`--cds-font-sans: ${stack}`, `--font-anthropic-sans: ${stack}`, `--font-ui: ${stack}`, `--font-sans: ${stack}`);
      }
      if (serif) {
        const stack = `${quote(serif)}, Georgia, serif`;
        decls.push(`--cds-font-voice: ${stack}`, `--font-anthropic-serif: ${stack}`, `--font-claude-response: ${stack}`, `--font-serif: ${stack}`);
      }
      if (mono) {
        const stack = `${quote(mono)}, ui-monospace, monospace`;
        decls.push(`--cds-font-mono: ${stack}`, `--font-anthropic-mono: ${stack}`, `--font-mono: ${stack}`);
      }
      let css = "";
      if (fileUrl) css += `@font-face { font-family: "${FILE_FAMILY}"; src: url("${fileUrl}"); font-display: swap; }
`;
      if (decls.length) css += `:root, .cds-root, [data-cds-theme] {
${decls.map((d) => `  ${d} !important;`).join("\n")}
}
`;
      if (sansName) css += `body { font-family: var(--cds-font-sans) !important; }
`;
      if (scale !== 100) css += `html { zoom: ${scale / 100}; }
`;
      this.api.setStyle(css || null);
    }
  };

  // src/plugins/AutoSend/index.ts
  var COMPOSER = '[data-testid="chat-input"]';
  var SEND = '[data-testid="chat-input-send"]';
  var WAIT_MS = 15e3;
  var AutoSend = class extends ClaudiaPlugin {
    run = 0;
    // bumps when the page really changes, so an old attempt stops
    path = "";
    key = "";
    start() {
      this.api.onNavigate((url) => {
        const q = url.searchParams.get("q");
        if (url.pathname === this.path && !q) return;
        const key = url.pathname + (q ? `?${q}` : "");
        if (key === this.key) return;
        this.path = url.pathname;
        this.key = key;
        const id = ++this.run;
        if (/\/new\/?$/.test(url.pathname)) void this.attempt(id);
      });
    }
    alive(id) {
      return id === this.run && !this.api.signal.aborted;
    }
    composerText() {
      const el = document.querySelector(COMPOSER);
      if (!el) return null;
      return (el.innerText || el.textContent || "").trim() || null;
    }
    async attempt(id) {
      if (!await this.api.main.call("pending").catch(() => false)) return;
      const deadline = Date.now() + WAIT_MS;
      let claim = null;
      let text = null;
      while (this.alive(id) && Date.now() < deadline) {
        text = this.composerText();
        if (text) {
          claim = await this.api.main.call("claim", text).catch(() => null);
          if (claim) break;
        }
        await sleep(250);
      }
      if (!claim || !text || !this.alive(id)) return;
      const sent = await this.countdown(id, claim.delayMs);
      if (!sent) return;
      if (!this.alive(id) || this.composerText() !== text) return this.cancelled("the message changed");
      await this.send();
    }
    /** Resolves true when the countdown ran out, false if anything cancelled it. */
    countdown(id, ms) {
      if (ms <= 0) return Promise.resolve(true);
      return new Promise((resolve) => {
        const ac = new AbortController();
        let left = Math.ceil(ms / 1e3);
        const label = () => `Sending the prompt from your link in ${left}s`;
        const finish = (ok, why) => {
          ac.abort();
          clearInterval(tick);
          toast();
          if (!ok && why) this.cancelled(why);
          resolve(ok);
        };
        const toast = this.api.toast(label(), { timeoutMs: 0, action: { label: "Cancel", run: () => finish(false) } });
        const tick = setInterval(() => {
          if (!this.alive(id)) return finish(false);
          left -= 1;
          if (left <= 0) return finish(true);
          toast.update(label());
        }, 1e3);
        const opts = { capture: true, signal: ac.signal };
        document.addEventListener("keydown", (e) => {
          if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) finish(false, "you started typing");
        }, opts);
        document.addEventListener("pointerdown", (e) => {
          if (e.target?.closest?.(COMPOSER)) finish(false, "you clicked in the message");
        }, opts);
        this.api.signal.addEventListener("abort", () => finish(false), { signal: ac.signal });
      });
    }
    cancelled(why) {
      this.api.toast(`Not sent: ${why}.`, { timeoutMs: 2500 });
    }
    async send() {
      const btn = document.querySelector(SEND);
      if (btn && !btn.disabled) {
        btn.click();
        this.log("sent the link prompt");
        return;
      }
      const box = document.querySelector(COMPOSER);
      box?.focus();
      const ok = await this.api.main.call("enter").catch(() => false);
      this.log(ok ? "sent the link prompt (Enter)" : "could not send the link prompt");
    }
  };
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // src/plugins/Tabs/tabs.ts
  var MAX_TABS = 40;
  var NEW_CHAT = "/new";
  var ID = "[A-Za-z0-9_-]{6,}";
  var TABBABLE = new RegExp(`^/(?:(?:chat|project|cowork|code)/${ID}|new)$`);
  function tabPath(pathname) {
    const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    return TABBABLE.test(p) ? p : null;
  }
  function cleanTitle(docTitle, path) {
    if (path === NEW_CHAT) return "New chat";
    const t = docTitle.replace(/\s+[-–—|]\s+Claude\s*$/i, "").trim();
    return t && t.toLowerCase() !== "claude" ? t.slice(0, 200) : "";
  }
  function restoreState(value) {
    const out = { tabs: [], active: null };
    const v = value;
    if (!v || !Array.isArray(v.tabs)) return out;
    const seen = /* @__PURE__ */ new Set();
    for (const item of v.tabs) {
      const path = typeof item?.path === "string" ? tabPath(item.path) : null;
      if (!path || seen.has(path)) continue;
      seen.add(path);
      out.tabs.push({ path, title: typeof item.title === "string" ? item.title.slice(0, 200) : "" });
      if (out.tabs.length === MAX_TABS) break;
    }
    if (typeof v.active === "string" && seen.has(v.active)) out.active = v.active;
    return out;
  }
  var has = (tabs, path) => tabs.some((t) => t.path === path);
  function addTab(tabs, tab, after) {
    if (has(tabs, tab.path)) return tabs;
    const next = [...tabs];
    const i = after ? next.findIndex((t) => t.path === after) : -1;
    next.splice(i >= 0 ? i + 1 : next.length, 0, tab);
    while (next.length > MAX_TABS) next.splice(next[0].path === after ? 1 : 0, 1);
    return next;
  }
  function replaceTab(tabs, path, tab) {
    if (has(tabs, tab.path)) return tabs;
    const i = path ? tabs.findIndex((t) => t.path === path) : -1;
    if (i < 0) return addTab(tabs, tab);
    return tabs.map((t, j) => j === i ? tab : t);
  }
  function visit(tabs, path, previous, mode, forceNew = false) {
    const tab = { path, title: "" };
    if (has(tabs, path)) return tabs;
    if (forceNew) return addTab(tabs, tab, previous);
    if (previous === NEW_CHAT || mode === "current-tab") return replaceTab(tabs, previous, tab);
    return addTab(tabs, tab, previous);
  }
  function closeTab(tabs, path, active) {
    const i = tabs.findIndex((t) => t.path === path);
    if (i < 0) return { tabs, next: null };
    const rest = tabs.filter((t) => t.path !== path);
    if (path !== active) return { tabs: rest, next: null };
    const neighbor = rest[Math.min(i, rest.length - 1)];
    return { tabs: rest, next: neighbor ? neighbor.path : NEW_CHAT };
  }
  function closeOthers(tabs, path) {
    return tabs.filter((t) => t.path === path);
  }
  function moveTab(tabs, source, target, after = false) {
    if (source === target) return tabs;
    const moving = tabs.find((t) => t.path === source);
    if (!moving || !has(tabs, target)) return tabs;
    const rest = tabs.filter((t) => t.path !== source);
    const i = rest.findIndex((t) => t.path === target) + (after ? 1 : 0);
    rest.splice(i, 0, moving);
    return rest.every((t, j) => t === tabs[j]) ? tabs : rest;
  }
  function adjacent(tabs, active, step) {
    if (!tabs.length) return null;
    const i = tabs.findIndex((t) => t.path === active);
    if (i < 0) return tabs[step > 0 ? 0 : tabs.length - 1].path;
    return tabs[(i + step + tabs.length) % tabs.length].path;
  }
  function setTitle(tabs, path, title) {
    const i = tabs.findIndex((t) => t.path === path);
    if (i < 0 || !title || tabs[i].title === title) return tabs;
    return tabs.map((t, j) => j === i ? { ...t, title } : t);
  }

  // src/renderer/sidebarRows.ts
  var KINDS = { chat: "chat", project: "project", cowork: "cowork", code: "code" };
  var ID2 = /^[A-Za-z0-9_-]{6,}$/;
  function rowKeyPath(key) {
    if (!key) return null;
    const i = key.indexOf(":");
    if (i < 0) return null;
    const kind = KINDS[key.slice(0, i)];
    const id = key.slice(i + 1);
    return kind && ID2.test(id) ? `/${kind}/${id}` : null;
  }
  function rowAt(target) {
    const el = target?.closest?.("[data-row-key]");
    if (!el) return null;
    const path = rowKeyPath(el.getAttribute("data-row-key"));
    if (!path) return null;
    const label = el.querySelector('[data-cds="OverflowTooltip"]');
    const title = (label?.innerText || label?.textContent || "").trim().slice(0, 200);
    return { path, title, el };
  }
  var STYLE = `
[data-claudia-row-item] { cursor: default; user-select: none; }
[data-claudia-row-item]:hover, [data-claudia-row-item]:focus-visible {
  background: var(--df-hover, color-mix(in srgb, currentColor 10%, transparent)); outline: none;
}
`;
  function addRowMenuItems(api, owner, items) {
    let pending = null;
    const signal = api.signal;
    api.setStyle(STYLE, "row-menu");
    const remember = (e) => {
      const row = rowAt(e.target);
      if (row) pending = { row, until: Date.now() + 1500 };
    };
    document.addEventListener("contextmenu", remember, { capture: true, signal });
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (e.target?.closest?.("[data-row-controls]")) remember(e);
      },
      { capture: true, signal }
    );
    api.observe(
      () => {
        if (!pending || Date.now() > pending.until) return;
        const menu = [...document.querySelectorAll('[role="menu"]')].find((m) => m.querySelector('[role="menuitem"]'));
        if (!menu || menu.querySelector(`[data-claudia-row-item="${owner}"]`)) return;
        const row = pending.row;
        pending = null;
        const list = items(row);
        if (list.length) inject(menu, owner, row, list);
      },
      { root: document.body, debounceMs: 0 }
    );
  }
  function closeMenu(menu) {
    const esc = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true };
    menu.dispatchEvent(new KeyboardEvent("keydown", esc));
    document.dispatchEvent(new KeyboardEvent("keydown", esc));
  }
  function inject(menu, owner, row, list) {
    const template = menu.querySelector('[role="menuitem"]');
    const sep = menu.querySelector('[role="separator"]');
    const frag = document.createDocumentFragment();
    if (sep) {
      const s = sep.cloneNode(false);
      s.setAttribute("data-claudia-row-item", owner);
      frag.append(s);
    }
    for (const item of list) {
      const el = document.createElement("div");
      el.className = template.className;
      el.setAttribute("role", "menuitem");
      el.setAttribute("tabindex", "-1");
      el.setAttribute("data-claudia-row-item", owner);
      el.textContent = item.label;
      const activate = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(menu);
        item.run(row);
      };
      el.addEventListener("click", activate);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") activate(e);
      });
      frag.append(el);
    }
    const last = [...menu.querySelectorAll('[role="menuitem"]')].pop();
    const parent = last.parentElement === menu || !last.parentElement ? menu : last.parentElement;
    parent.append(frag);
  }

  // src/plugins/Tabs/index.ts
  var HOSTS = [".dframe-pane-host"];
  var DRAG_TYPE = "application/x-claudia-tab";
  var HEIGHT = 38;
  var STYLE2 = `
html:not([data-claudia-tabs-hidden]) :is(${HOSTS.join(",")}):has(> [data-claudia-tabs]) {
  position: relative;
  padding-top: ${HEIGHT}px !important;
  box-sizing: border-box !important;
}
html[data-claudia-tabs-hidden] [data-claudia-tabs] { display: none !important; }
[data-claudia-tabs] {
  position: absolute; top: 0; left: 0; right: 0; height: ${HEIGHT}px; z-index: 20;
  display: flex; align-items: center; gap: 2px; padding: 0 8px; box-sizing: border-box;
  overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
  font: 13px/1.2 var(--cds-font-sans, system-ui, sans-serif);
  color: var(--cds-text-secondary, inherit);
  background: var(--df-bg-page, var(--cds-surface-1, transparent));
  border-bottom: 1px solid var(--cds-border, color-mix(in srgb, currentColor 14%, transparent));
  user-select: none; -webkit-user-select: none; -webkit-app-region: no-drag;
}
[data-claudia-tabs]::-webkit-scrollbar { display: none; }
[data-claudia-tabs] .ct-tab {
  position: relative; flex: 0 1 210px; min-width: 72px; height: 28px; box-sizing: border-box;
  display: flex; align-items: center; gap: 4px; padding: 0 4px 0 10px; border-radius: 8px;
  cursor: default; outline: none;
}
[data-claudia-tabs] .ct-tab:hover { background: color-mix(in srgb, currentColor 7%, transparent); }
[data-claudia-tabs] .ct-tab:focus-visible { box-shadow: 0 0 0 2px var(--cds-text-accent, #c96442); }
[data-claudia-tabs] .ct-tab[aria-selected="true"] {
  color: var(--cds-text-primary, inherit);
  background: var(--cds-surface-2, color-mix(in srgb, currentColor 9%, transparent));
  box-shadow:
    inset 0 0 0 1px var(--cds-border, color-mix(in srgb, currentColor 14%, transparent)),
    inset 0 -2px 0 0 var(--cds-text-accent, #c96442);
}
[data-claudia-tabs] .ct-tab + .ct-tab:not([aria-selected="true"]):not(:hover)::after {
  content: ''; position: absolute; left: -2px; top: 8px; bottom: 8px; width: 1px;
  background: color-mix(in srgb, currentColor 14%, transparent);
}
[data-claudia-tabs] .ct-tab[aria-selected="true"] + .ct-tab::after,
[data-claudia-tabs] .ct-tab:hover + .ct-tab::after { display: none; }
[data-claudia-tabs] .ct-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
[data-claudia-tabs] .ct-tab[data-untitled] .ct-label { opacity: .6; }
[data-claudia-tabs] button {
  all: unset; box-sizing: border-box; display: grid; place-items: center; flex: none;
  width: 20px; height: 20px; border-radius: 6px; color: inherit; cursor: pointer; opacity: .65;
  font-size: 15px; line-height: 1;
}
[data-claudia-tabs] button:hover { opacity: 1; background: color-mix(in srgb, currentColor 12%, transparent); }
[data-claudia-tabs] .ct-tab:not([aria-selected="true"]):not(:hover) .ct-x { visibility: hidden; }
[data-claudia-tabs] .ct-new { width: 28px; height: 28px; font-size: 18px; margin-left: 2px; }
[data-claudia-tabs] .ct-tab.ct-drop-before::before,
[data-claudia-tabs] .ct-tab.ct-drop-after::before {
  content: ''; position: absolute; top: 4px; bottom: 4px; width: 2px; border-radius: 1px;
  background: var(--cds-text-accent, #c96442);
}
[data-claudia-tabs] .ct-tab.ct-drop-before::before { left: -2px; }
[data-claudia-tabs] .ct-tab.ct-drop-after::before { right: -2px; }
[data-claudia-tabs] .ct-tab.ct-dragging { opacity: .4; }
`;
  var Tabs = class extends ClaudiaPlugin {
    tabs = [];
    active = null;
    lastActive = null;
    forceNew = false;
    staleTitle = null;
    strip = document.createElement("div");
    navCount = 0;
    saveTimer = null;
    closeKeyOn = false;
    warnedNoHost = false;
    key = `tabs:${location.origin}`;
    async start() {
      this.strip.setAttribute("data-claudia-tabs", "");
      this.strip.setAttribute("role", "tablist");
      this.strip.setAttribute("aria-label", "Chats");
      this.api.setStyle(STYLE2);
      const saved = restoreState(await this.api.storage.get(this.key, null));
      if (this.api.signal.aborted) return;
      this.tabs = saved.tabs;
      this.api.onNavigate((url) => this.onNavigate(url));
      this.api.observe(() => this.mount(), { root: document.documentElement, debounceMs: 80 });
      this.watchTitle();
      this.listen();
      this.api.main.on("open-tab", (p) => {
        const { path, title, focus } = p ?? {};
        const tp = typeof path === "string" ? tabPath(path) : null;
        if (tp) this.open(tp, typeof title === "string" ? title : "", !!focus);
      });
      this.api.main.on("close-tab", () => this.active && this.close(this.active));
      this.mount();
      this.render();
    }
    onSettingsChange() {
      this.render();
    }
    async stop() {
      this.strip.remove();
      document.documentElement.removeAttribute("data-claudia-tabs-hidden");
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        await this.save();
      }
      if (this.closeKeyOn) await this.api.main.call("closeShortcut", false).catch(() => {
      });
    }
    // ---- state ------------------------------------------------------------
    get mode() {
      return this.config.chatNavigation === "new-tab" ? "new-tab" : "current-tab";
    }
    onNavigate(url) {
      this.navCount++;
      const p = tabPath(url.pathname);
      if (!p) {
        if (this.active) this.lastActive = this.active;
        this.active = null;
        return this.changed();
      }
      if (p === this.active) return;
      const previous = this.active ?? this.lastActive;
      this.tabs = visit(this.tabs, p, previous, this.mode, this.forceNew);
      this.forceNew = false;
      this.active = this.lastActive = p;
      this.staleTitle = document.title;
      if (p === NEW_CHAT) this.tabs = setTitle(this.tabs, p, cleanTitle("", p));
      this.changed();
    }
    watchTitle() {
      const update = () => {
        if (!this.active || document.title === this.staleTitle) return;
        this.staleTitle = null;
        const t = cleanTitle(document.title, this.active);
        if (!t) return;
        const next = setTitle(this.tabs, this.active, t);
        if (next !== this.tabs) {
          this.tabs = next;
          this.changed();
        }
      };
      const mo = new MutationObserver(update);
      const attach = () => {
        const head = document.head;
        if (head) mo.observe(head, { childList: true, subtree: true, characterData: true });
      };
      if (document.head) attach();
      else document.addEventListener("DOMContentLoaded", attach, { once: true, signal: this.api.signal });
      this.api.signal.addEventListener("abort", () => mo.disconnect());
      const iv = setInterval(update, 1500);
      this.api.signal.addEventListener("abort", () => clearInterval(iv));
    }
    changed() {
      this.render();
      this.scheduleSave();
      void this.syncCloseKey();
    }
    scheduleSave() {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        void this.save();
      }, 400);
    }
    save() {
      return this.api.storage.set(this.key, { tabs: this.tabs, active: this.active ?? this.lastActive });
    }
    async syncCloseKey() {
      const want = this.tabs.length > 1 && !!this.active;
      if (want === this.closeKeyOn) return;
      this.closeKeyOn = want;
      await this.api.main.call("closeShortcut", want).catch(() => {
      });
    }
    // ---- actions ----------------------------------------------------------
    /** Shows `path` in this window, the way the sidebar does. */
    async go(path) {
      if (path === tabPath(location.pathname)) return;
      const before = this.navCount;
      const ok = await this.api.main.call("navigate", path).catch(() => false);
      if (!ok) return this.fallbackGo(path);
      setTimeout(() => {
        if (this.navCount === before && !this.api.signal.aborted) this.fallbackGo(path);
      }, 2500);
    }
    fallbackGo(path) {
      const link = document.querySelector(`a[href="${CSS_escape(path)}"]`);
      if (link) link.click();
      else location.assign(path);
    }
    open(path, title, focus) {
      this.tabs = addTab(this.tabs, { path, title: title.split("\n")[0].trim().slice(0, 200) }, this.active);
      this.changed();
      if (focus) void this.go(path);
    }
    newTab() {
      if (tabPath(location.pathname) === NEW_CHAT) return;
      this.forceNew = true;
      void this.go(NEW_CHAT);
    }
    close(path) {
      const { tabs, next } = closeTab(this.tabs, path, this.active);
      this.tabs = tabs;
      if (path === this.lastActive) this.lastActive = null;
      this.changed();
      if (next) void this.go(next);
    }
    // ---- DOM --------------------------------------------------------------
    host() {
      for (const sel of HOSTS) {
        const el = document.querySelector(sel);
        if (el) return el;
      }
      return null;
    }
    mount() {
      const host2 = this.host();
      if (!host2) {
        if (!this.warnedNoHost && document.querySelector('[data-testid="chat-input"]')) {
          this.warnedNoHost = true;
          this.log("no place for the tab bar yet (Claude’s layout may have changed)");
        }
        return;
      }
      if (this.strip.parentElement !== host2 || host2.firstElementChild !== this.strip) host2.prepend(this.strip);
    }
    render() {
      const hidden = !this.config.showSingleTab && this.tabs.length <= 1;
      document.documentElement.toggleAttribute("data-claudia-tabs-hidden", hidden);
      const scroll = this.strip.scrollLeft;
      const nodes = this.tabs.map((tab) => this.tabNode(tab));
      const plus = document.createElement("button");
      plus.className = "ct-new";
      plus.type = "button";
      plus.title = "New tab";
      plus.setAttribute("aria-label", "New tab");
      plus.textContent = "+";
      plus.addEventListener("click", () => this.newTab());
      nodes.push(plus);
      this.strip.replaceChildren(...nodes);
      this.strip.scrollLeft = scroll;
      this.strip.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    tabNode(tab) {
      const el = document.createElement("div");
      const selected = tab.path === this.active;
      el.className = "ct-tab";
      el.setAttribute("role", "tab");
      el.setAttribute("aria-selected", String(selected));
      el.tabIndex = selected ? 0 : -1;
      el.draggable = true;
      el.dataset.path = tab.path;
      const title = tab.title || (tab.path === NEW_CHAT ? "New chat" : "Untitled chat");
      if (!tab.title) el.dataset.untitled = "";
      el.title = title;
      const label = document.createElement("span");
      label.className = "ct-label";
      label.textContent = title;
      const x = document.createElement("button");
      x.className = "ct-x";
      x.type = "button";
      x.tabIndex = -1;
      x.title = "Close tab";
      x.setAttribute("aria-label", `Close ${title}`);
      x.textContent = "×";
      el.append(label, x);
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        this.close(tab.path);
      });
      el.addEventListener("click", () => void this.go(tab.path));
      el.addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
      el.addEventListener("auxclick", (e) => {
        if (e.button === 1 && this.config.middleClickCloses) {
          e.preventDefault();
          this.close(tab.path);
        }
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") void this.go(tab.path);
        else if (e.key === "Delete") this.close(tab.path);
        else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          const next = adjacent(this.tabs, tab.path, e.key === "ArrowRight" ? 1 : -1);
          this.strip.querySelector(`[data-path="${CSS_escape(next ?? "")}"]`)?.focus();
        } else return;
        e.preventDefault();
      });
      el.addEventListener("contextmenu", (e) => {
        if (e.shiftKey) return;
        e.preventDefault();
        this.tabMenu(tab.path, e.clientX, e.clientY);
      });
      el.addEventListener("dragstart", (e) => {
        e.dataTransfer?.setData(DRAG_TYPE, tab.path);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        el.classList.add("ct-dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("ct-dragging");
        this.strip.querySelectorAll(".ct-drop-before, .ct-drop-after").forEach((n) => n.classList.remove("ct-drop-before", "ct-drop-after"));
      });
      const after = (e) => {
        const r = el.getBoundingClientRect();
        return e.clientX > r.left + r.width / 2;
      };
      el.addEventListener("dragover", (e) => {
        if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const a = after(e);
        el.classList.toggle("ct-drop-after", a);
        el.classList.toggle("ct-drop-before", !a);
      });
      el.addEventListener("dragleave", () => el.classList.remove("ct-drop-before", "ct-drop-after"));
      el.addEventListener("drop", (e) => {
        const source = e.dataTransfer?.getData(DRAG_TYPE);
        if (!source) return;
        e.preventDefault();
        const next = moveTab(this.tabs, source, tab.path, after(e));
        if (next !== this.tabs) {
          this.tabs = next;
          this.changed();
        }
      });
      return el;
    }
    /** A small menu for a tab, drawn in the page so it follows the theme. */
    tabMenu(path, x, y) {
      document.querySelector("[data-claudia-tab-menu]")?.remove();
      const menu = document.createElement("div");
      menu.setAttribute("data-claudia-tab-menu", "");
      menu.setAttribute("role", "menu");
      Object.assign(menu.style, {
        position: "fixed",
        left: `${x}px`,
        top: `${y}px`,
        zIndex: "2147483647",
        minWidth: "180px",
        padding: "4px",
        borderRadius: "10px",
        font: "13px/1.2 var(--cds-font-sans, system-ui, sans-serif)",
        color: "var(--cds-text-primary, #222)",
        background: "var(--cds-surface-popover, var(--cds-surface-2, #fff))",
        border: "1px solid var(--cds-border-strong, rgba(0,0,0,.2))",
        boxShadow: "0 8px 28px rgba(0,0,0,.2)"
      });
      const ac = new AbortController();
      const dismiss = () => {
        ac.abort();
        menu.remove();
      };
      const item = (label, run, disabled = false) => {
        const b = document.createElement("div");
        b.setAttribute("role", "menuitem");
        b.textContent = label;
        Object.assign(b.style, { padding: "7px 10px", borderRadius: "6px", cursor: "default", opacity: disabled ? ".45" : "1" });
        if (!disabled) {
          b.addEventListener("mouseenter", () => b.style.background = "color-mix(in srgb, currentColor 9%, transparent)");
          b.addEventListener("mouseleave", () => b.style.background = "");
          b.addEventListener("click", () => {
            dismiss();
            run();
          });
        }
        menu.append(b);
      };
      const i = this.tabs.findIndex((t) => t.path === path);
      item("Close tab", () => this.close(path));
      item(
        "Close other tabs",
        () => {
          this.tabs = closeOthers(this.tabs, path);
          this.changed();
          void this.go(path);
        },
        this.tabs.length < 2
      );
      item(
        "Close tabs to the right",
        () => {
          const keep = this.tabs.slice(0, i + 1);
          const goTo = this.active && !keep.some((t) => t.path === this.active) ? path : null;
          this.tabs = keep;
          this.changed();
          if (goTo) void this.go(goTo);
        },
        i < 0 || i === this.tabs.length - 1
      );
      document.body.append(menu);
      const r = menu.getBoundingClientRect();
      if (r.right > innerWidth - 4) menu.style.left = `${Math.max(4, innerWidth - r.width - 4)}px`;
      if (r.bottom > innerHeight - 4) menu.style.top = `${Math.max(4, y - r.height)}px`;
      const opts = { capture: true, signal: ac.signal };
      setTimeout(() => {
        document.addEventListener("pointerdown", (e) => !menu.contains(e.target) && dismiss(), opts);
        document.addEventListener("keydown", (e) => e.key === "Escape" && dismiss(), opts);
        window.addEventListener("blur", dismiss, { signal: ac.signal });
      });
      this.api.signal.addEventListener("abort", dismiss, { signal: ac.signal });
    }
    // ---- page-wide input --------------------------------------------------
    listen() {
      const opts = { capture: true, signal: this.api.signal };
      const linkTarget = (e) => {
        const a = e.target?.closest?.("a[href]");
        if (!a || a.closest("[data-claudia-tabs]")) return null;
        try {
          const url = new URL(a.href, location.href);
          if (url.origin !== location.origin) return null;
          const p = tabPath(url.pathname);
          return p ? { p, title: a.innerText || a.textContent || "" } : null;
        } catch {
          return null;
        }
      };
      document.addEventListener(
        "click",
        (e) => {
          if (e.button !== 0 || !(e.ctrlKey || e.metaKey) || e.altKey) return;
          const t = linkTarget(e);
          if (!t) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          this.open(t.p, t.title, e.shiftKey);
        },
        opts
      );
      const rowTarget = (e) => {
        const row = rowAt(e.target);
        const p = row ? tabPath(row.path) : null;
        return p ? { p, title: row.title } : null;
      };
      document.addEventListener(
        "mousedown",
        (e) => {
          if (e.button === 1 && rowTarget(e)) e.preventDefault();
        },
        opts
      );
      document.addEventListener(
        "auxclick",
        (e) => {
          if (e.button !== 1) return;
          const t = linkTarget(e) ?? rowTarget(e);
          if (!t) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          this.open(t.p, t.title, e.shiftKey);
        },
        opts
      );
      addRowMenuItems(
        this.api,
        "Tabs",
        (row) => tabPath(row.path) ? [{ label: "Open in New Tab", run: (r) => this.open(r.path, r.title, false) }] : []
      );
      document.addEventListener(
        "keydown",
        (e) => {
          const ctrlTab = e.ctrlKey && !e.metaKey && !e.altKey && e.key === "Tab";
          const ctrlPage = e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === "PageDown" || e.key === "PageUp");
          if (!ctrlTab && !ctrlPage) return;
          const step = ctrlTab ? e.shiftKey ? -1 : 1 : e.key === "PageDown" ? 1 : -1;
          const next = adjacent(this.tabs, this.active, step);
          if (!next || this.tabs.length < 2) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          void this.go(next);
        },
        opts
      );
    }
  };
  function CSS_escape(s) {
    return globalThis.CSS?.escape ? globalThis.CSS.escape(s) : s.replace(/["\\]/g, "\\$&");
  }

  // src/plugins/OpenInNewWindow/index.ts
  function windowPath(origin, path) {
    return origin === "https://claude.ai" && /^\/(?:chat|project)\/[A-Za-z0-9-]{8,}$/.test(path) ? path : null;
  }
  var OpenInNewWindow = class extends ClaudiaPlugin {
    start() {
      addRowMenuItems(this.api, "OpenInNewWindow", (row) => {
        const path = windowPath(location.origin, row.path);
        if (!path) return [];
        return [
          {
            label: "Open in New Window",
            run: () => {
              void this.api.main.call("open", path).then((ok) => {
                if (!ok) this.api.toast("Claudia couldn’t open that chat in a new window.");
              });
            }
          }
        ];
      });
    }
  };

  // src/plugins/SlimComposer/index.ts
  var DISCLAIMER = 'a[href*="/articles/8525154"]';
  var WIDTHS = {
    wide: "64rem",
    wider: "80rem",
    full: "calc(100vw - 4rem)"
  };
  function slimCss(cfg) {
    let css = "";
    if (cfg.hideDisclaimer) {
      css += `${DISCLAIMER} { display: none !important; }
`;
      css += `:is(div, p):has(> ${DISCLAIMER}):not(:has(> :not(${DISCLAIMER}))) { display: none !important; }
`;
    }
    const width = WIDTHS[String(cfg.chatWidth)];
    if (width) css += `:root, .dframe-root, .dframe-pane-host { --transcript-width: ${width} !important; }
`;
    const pct = Number(cfg.composerMaxHeight) || 0;
    if (pct > 0) {
      css += `[data-cds="ChatComposer"] [contenteditable="true"], [data-testid="chat-input"] { max-height: ${pct}vh !important; overflow-y: auto !important; }
`;
    }
    return css;
  }
  var SlimComposer = class extends ClaudiaPlugin {
    start() {
      this.apply();
    }
    onSettingsChange() {
      this.apply();
    }
    apply() {
      this.api.setStyle(slimCss(this.config) || null);
    }
  };

  // src/plugins/StreamerMode/css.ts
  var ROOT_CLASS = "claudia-streamer";
  var TITLE_SELECTORS = [
    // Sidebar chat and project rows (the nav rows at the top are left alone).
    '[data-testid="sidebar"] div.hit-row:not([data-testid="nav-pin-rows"] *) [data-cds="OverflowTooltip"]',
    // Title above the conversation.
    '[data-testid="session-title-split"] h2',
    "#cowork-title-slot h2",
    // Search (Ctrl+K) results and the "View all" chats table.
    '#command-palette-results [role="option"]',
    'table[data-cds="Table"] tbody td',
    // Claudia's own tab bar.
    "[data-claudia-tabs] .ct-label",
    // claude.ai's web layout: chat and project links.
    'a[href*="/chat/"]',
    'a[href*="/project/"]'
  ];
  var ACCOUNT_SELECTORS = ['[data-testid="user-menu-button"]'];
  var MESSAGE_SELECTORS = ['[role="feed"] [data-testid="transcript-row"]', '[data-testid="user-message"]'];
  function streamerCss(o) {
    const sel = [
      ...o.titles ? TITLE_SELECTORS : [],
      ...o.account ? ACCOUNT_SELECTORS : [],
      ...o.messages ? MESSAGE_SELECTORS : []
    ];
    if (!sel.length) return "";
    const px = Math.min(20, Math.max(2, Number(o.blur) || 6));
    const root = `html.${ROOT_CLASS}`;
    return `${sel.map((s) => `${root} ${s}`).join(",\n")} {
  filter: blur(${px}px) !important;
}
`;
  }

  // src/plugins/StreamerMode/index.ts
  var StreamerMode = class extends ClaudiaPlugin {
    async start() {
      this.restyle();
      this.api.main.on("state", (on) => this.show(!!on, true));
      const s = await this.api.main.call("sync");
      if (this.api.signal.aborted) return;
      this.show(s.on, false);
      this.reportShortcut(s.shortcut);
    }
    stop() {
      document.documentElement.classList.remove(ROOT_CLASS);
    }
    async onSettingsChange(changed) {
      this.restyle();
      if (changed.includes("activation")) await this.api.main.call("set", this.config.activation === "always");
      if (changed.includes("shortcut") || changed.includes("notifications")) {
        const s = await this.api.main.call("sync");
        if (changed.includes("shortcut")) this.reportShortcut(s.shortcut, true);
      }
    }
    restyle() {
      const c = this.config;
      this.api.setStyle(streamerCss({ titles: !!c.titles, account: !!c.account, messages: !!c.messages, blur: Number(c.blur) }) || null);
    }
    show(on, announce) {
      document.documentElement.classList.toggle(ROOT_CLASS, on);
      if (announce && document.hasFocus()) this.api.toast(on ? "Streamer Mode on" : "Streamer Mode off", { timeoutMs: 2e3 });
    }
    reportShortcut(s, always = false) {
      if (!s.ok) this.api.toast(`Streamer Mode can’t use the shortcut “${s.accelerator}”. Another app has it, or it isn’t a valid shortcut.`, { timeoutMs: 8e3 });
      else if (always && s.accelerator) this.api.toast(`Streamer Mode shortcut: ${s.accelerator}`, { timeoutMs: 3e3 });
    }
  };

  // src/plugins/NoUpsell/index.ts
  var SETTINGS_CLASS = "claudia-noupsell-in-settings";
  var tid = (ids) => ids.map((id) => `[data-testid="${id}"]`);
  var PAID_SELECTORS = [
    'a[href^="/upgrade"]',
    'a[href^="https://claude.ai/upgrade"]',
    ...tid(["pace-upgrade-plan", "model-guide-upgrade", "thread-link-upgrade-card", "share-team-upsell-row", "share-dialog-skeleton-team-upsell"])
  ];
  var PROMO_SELECTORS = tid([
    "claude-code-nudge-line",
    "claude-science-upsell-banner",
    "code-review-promo-banner",
    "agentic-promo-card",
    "discover-promo"
  ]);
  function noUpsellCss(cfg) {
    const sel = [...cfg.paidPlans ? PAID_SELECTORS : [], ...cfg.productPromos ? PROMO_SELECTORS : []];
    if (!sel.length) return "";
    return `${sel.map((s) => `html:not(.${SETTINGS_CLASS}) ${s}`).join(",\n")} {
  display: none !important;
}
`;
  }
  var NoUpsell = class extends ClaudiaPlugin {
    start() {
      this.api.setStyle(noUpsellCss(this.config) || null);
      this.api.onNavigate((url) => {
        document.documentElement.classList.toggle(SETTINGS_CLASS, url.pathname.startsWith("/settings"));
      });
    }
    stop() {
      document.documentElement.classList.remove(SETTINGS_CLASS);
    }
    onSettingsChange() {
      this.api.setStyle(noUpsellCss(this.config) || null);
    }
  };

  // src/plugins/SidebarTrim/index.ts
  var HIDE = "data-claudia-trim";
  var MENU = "data-claudia-trim-menu";
  var STYLE3 = `
[${HIDE}] { display: none !important; }
[${MENU}] {
  position: fixed; z-index: 2147483000; min-width: 190px; padding: 4px;
  background: var(--cds-surface-popover, var(--cds-surface-3, #2b2a27)); color: var(--cds-text-primary, inherit);
  border: 1px solid var(--cds-border, rgba(127,127,127,.25)); border-radius: 10px;
  box-shadow: 0 8px 28px rgba(0,0,0,.28); font: 13px/1.4 var(--cds-font-sans, system-ui, sans-serif);
}
[${MENU}] button {
  all: unset; display: block; box-sizing: border-box; width: 100%; padding: 6px 10px; border-radius: 6px; cursor: default;
}
[${MENU}] button:hover, [${MENU}] button:focus-visible { background: var(--cds-alpha-1, rgba(127,127,127,.15)); }
[${MENU}] hr { border: 0; border-top: 1px solid var(--cds-border, rgba(127,127,127,.25)); margin: 4px 2px; }
[${MENU}] small { display: block; padding: 4px 10px 2px; color: var(--cds-text-muted, #888); font-size: 11px; }
`;
  function itemAt(target) {
    const t = target;
    const el = t?.closest?.("a[href], button");
    if (!el) return null;
    const nav = el.closest("nav");
    if (!nav || nav.matches('[data-perf-region="settings_nav"]') || el.closest('[role="dialog"], [role="menu"]')) return null;
    if (el.closest("[data-row-key], [data-row-controls]") || el.matches('[data-testid="user-menu-button"], [aria-haspopup="menu"]')) return null;
    const label = (el.innerText || el.getAttribute("aria-label") || "").trim().split("\n")[0].slice(0, 60);
    const href = el.getAttribute("href");
    let key = null;
    if (href) {
      try {
        const u = new URL(href, location.href);
        if (u.origin === location.origin && !/^\/(chat|project)\/./.test(u.pathname)) key = `link:${u.pathname}`;
      } catch {
      }
    } else if (label) {
      key = `button:${el.getAttribute("aria-label") || label}`;
    }
    return key ? { key, label: label || key.slice(key.indexOf(":") + 1), el } : null;
  }
  function keyOf(el) {
    const href = el.getAttribute("href");
    if (href) {
      try {
        return `link:${new URL(href, location.href).pathname}`;
      } catch {
        return null;
      }
    }
    const label = (el.getAttribute("aria-label") || el.innerText || "").trim().split("\n")[0];
    return label ? `button:${label}` : null;
  }
  function parseHidden(raw) {
    try {
      const v = JSON.parse(String(raw ?? "[]"));
      return Array.isArray(v) ? v.filter((x) => x && typeof x.key === "string").map((x) => ({ key: x.key, label: String(x.label ?? x.key) })) : [];
    } catch {
      return [];
    }
  }
  var SidebarTrim = class extends ClaudiaPlugin {
    menu = null;
    start() {
      this.api.setStyle(STYLE3, "trim");
      const signal = this.api.signal;
      document.addEventListener(
        "contextmenu",
        (e) => {
          const item = itemAt(e.target);
          if (!item) return;
          e.preventDefault();
          e.stopPropagation();
          this.openMenu(e.clientX, e.clientY, item);
        },
        { capture: true, signal }
      );
      const close = (e) => {
        if (this.menu && !(e.target instanceof Node && this.menu.contains(e.target))) this.closeMenu();
      };
      document.addEventListener("pointerdown", close, { capture: true, signal });
      document.addEventListener("keydown", (e) => e.key === "Escape" && this.closeMenu(), { signal });
      window.addEventListener("blur", () => this.closeMenu(), { signal });
      this.api.observe(() => this.apply(), { root: document.body, debounceMs: 50 });
      this.apply();
    }
    onSettingsChange() {
      this.apply();
    }
    stop() {
      this.closeMenu();
      for (const el of document.querySelectorAll(`[${HIDE}]`)) el.removeAttribute(HIDE);
    }
    hidden() {
      return parseHidden(this.config.hidden);
    }
    save(list) {
      this.config.hidden = JSON.stringify(list);
      this.apply();
      void this.api.settings.set("hidden", JSON.stringify(list));
    }
    /** Marks the hidden items' wrappers (so the gap goes too). */
    apply() {
      const keys = new Set(this.hidden().map((h) => h.key));
      const want = /* @__PURE__ */ new Set();
      if (keys.size) {
        for (const nav of document.querySelectorAll('nav:not([data-perf-region="settings_nav"])')) {
          for (const el of nav.querySelectorAll("a[href], button")) {
            if (el.closest('[data-row-key], [role="dialog"], [role="menu"]')) continue;
            const k = keyOf(el);
            if (k && keys.has(k)) want.add(el.closest("li") && el.closest("li").querySelectorAll("a[href], button").length === 1 ? el.closest("li") : el);
          }
        }
      }
      for (const el of document.querySelectorAll(`[${HIDE}]`)) if (!want.has(el)) el.removeAttribute(HIDE);
      for (const el of want) if (!el.hasAttribute(HIDE)) el.setAttribute(HIDE, "");
    }
    closeMenu() {
      this.menu?.remove();
      this.menu = null;
    }
    openMenu(x, y, item) {
      this.closeMenu();
      const hidden = this.hidden();
      const menu = document.createElement("div");
      menu.setAttribute(MENU, "");
      menu.setAttribute("role", "menu");
      const add = (label, run) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "menuitem");
        b.textContent = label;
        b.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.closeMenu();
          run();
        });
        menu.append(b);
        return b;
      };
      add(`Hide “${item.label}”`, () => this.save([...hidden.filter((h) => h.key !== item.key), { key: item.key, label: item.label }]));
      if (hidden.length) {
        menu.append(document.createElement("hr"));
        const head = document.createElement("small");
        head.textContent = "Hidden";
        menu.append(head);
        for (const h of hidden) add(`Show “${h.label}”`, () => this.save(this.hidden().filter((x2) => x2.key !== h.key)));
        if (hidden.length > 1) add("Show all", () => this.save([]));
      }
      document.body.append(menu);
      const r = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
      menu.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
      menu.querySelector("button")?.focus();
      this.menu = menu;
    }
  };

  // src/renderer/entryPoints.ts
  var SVG_NS = "http://www.w3.org/2000/svg";
  var MARK = "data-claudia-entry";
  var STYLE4 = `
[${MARK}="account"]:hover { background: var(--df-hover, color-mix(in srgb, currentColor 8%, transparent)); }
[${MARK}] svg { width: 1em; height: 1em; display: block; }
`;
  function icon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", "M6 8h3a2 2 0 1 1 4 0h3v3a2 2 0 1 1 0 4v3h-3a2 2 0 1 0-4 0H6z");
    svg.append(p);
    return svg;
  }
  function swapIcon(el) {
    const glyph = el.querySelector('[data-cds="Icon"]');
    if (!glyph) return;
    glyph.textContent = "";
    glyph.append(icon());
  }
  function labelOf(el) {
    for (const c of el.querySelectorAll("span")) {
      if (c.querySelector("span, kbd, svg") || c.closest('[data-cds="Shortcut"], [data-cds="Icon"]')) continue;
      if (c.textContent?.trim()) return c;
    }
    return null;
  }
  function strip(el, attrs) {
    for (const a of attrs) el.removeAttribute(a);
    for (const d of el.querySelectorAll("[id]")) d.removeAttribute("id");
  }
  function closeMenu2(menu) {
    const esc = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true };
    menu.dispatchEvent(new KeyboardEvent("keydown", esc));
  }
  function addShift(shortcut) {
    const keys = shortcut.querySelectorAll("kbd");
    const last = keys[keys.length - 1];
    if (!last) return;
    const mac = /⌘/.test(shortcut.textContent ?? "");
    const shift = last.cloneNode(false);
    shift.textContent = mac ? "⇧" : "Shift";
    const plus = keys[0]?.nextElementSibling;
    if (!mac && plus && plus.tagName !== "KBD") {
      last.before(shift, plus.cloneNode(true));
    } else {
      keys[0].before(shift);
    }
  }
  function accountItem(menu, open) {
    if (menu.querySelector(`[${MARK}]`)) return;
    const settings = menu.querySelector('[role="menuitem"][data-testid="user-menu-settings"]');
    if (!settings) return;
    const item = settings.cloneNode(true);
    strip(item, ["id", "data-testid", "data-highlighted", "data-cds-opens-dialog", "aria-describedby"]);
    item.setAttribute(MARK, "account");
    item.setAttribute("aria-keyshortcuts", "Control+Shift+,");
    item.setAttribute("data-cds-shortcut", "Control+Shift+,");
    const label = labelOf(item);
    if (label) label.textContent = "Claudia Settings";
    swapIcon(item);
    const shortcut = item.querySelector('[data-cds="Shortcut"]');
    if (shortcut) addShift(shortcut);
    const activate = (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeMenu2(menu);
      open();
    };
    item.addEventListener("click", activate);
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") activate(e);
    });
    item.addEventListener("pointerenter", () => {
      for (const other of menu.querySelectorAll("[data-highlighted]")) other.removeAttribute("data-highlighted");
      item.setAttribute("data-highlighted", "");
    });
    item.addEventListener("pointerleave", () => item.removeAttribute("data-highlighted"));
    settings.after(item);
  }
  function addSettingsNavSection(nav, mark, entries) {
    if (!entries.length || nav.querySelector(`[${MARK}="${mark}"]`)) return;
    const lists = [...nav.querySelectorAll("ul")].filter((u) => !u.hasAttribute(MARK));
    const lastList = lists[lists.length - 1];
    if (!lastList) return;
    const sample = [...lastList.children].find((li) => li.querySelector("button") && !li.querySelector("[aria-current]")) ?? lastList.lastElementChild;
    const divider = [...nav.querySelectorAll('ul + div[aria-hidden="true"]')][0];
    if (!sample) return;
    const list = lastList.cloneNode(false);
    list.setAttribute(MARK, mark);
    for (const entry of entries) {
      const li = sample.cloneNode(true);
      strip(li, ["data-testid"]);
      const button = li.querySelector("button");
      if (!button) continue;
      strip(button, ["aria-current", "data-selected", "aria-controls"]);
      const label = labelOf(button);
      if (label) label.textContent = entry.label;
      if (entry.icon !== false) swapIcon(button);
      if (entry.title) button.title = entry.title;
      button.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        entry.run();
      });
      list.append(li);
    }
    const parts = [];
    if (divider) {
      const d = divider.cloneNode(true);
      d.setAttribute(MARK, `${mark}-divider`);
      parts.push(d);
    }
    parts.push(list);
    const claudia = nav.querySelector(`[${MARK}="settings-nav-divider"]`) ?? nav.querySelector(`[${MARK}="settings-nav"]`);
    if (claudia && mark !== "settings-nav") claudia.before(...parts);
    else ([...nav.querySelectorAll(`ul[${MARK}]`)].pop() ?? lastList).after(...parts);
  }
  function settingsNavEntry(nav, open) {
    addSettingsNavSection(nav, "settings-nav", [{ label: "Claudia", title: "Opens Claudia Settings", run: open }]);
  }
  function installEntryPoints(open) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE4);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    let queued = false;
    const scan = () => {
      queued = false;
      try {
        const menu = document.querySelector('[role="menu"][data-account-menu]');
        if (menu) accountItem(menu, open);
        const nav = document.querySelector('nav[data-perf-region="settings_nav"]');
        if (nav) settingsNavEntry(nav, open);
      } catch {
      }
    };
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(scan);
    });
    mo.observe(document.body ?? document.documentElement, { childList: true, subtree: true });
    scan();
  }

  // src/plugins/TidyAccountMenu/index.ts
  var KINDS2 = ["language", "help", "plans", "apps"];
  var LABELS = { language: "Language", help: "Help", plans: "View all plans", apps: "Get apps and extensions" };
  var ATTR = "data-claudia-tidy";
  var REVEAL = "data-claudia-tidy-reveal";
  var TEXT = {
    language: /^(language|taal|sprache|langue|idioma|lingua|言語|语言|언어)\b/i,
    help: /^(help|hulp|hilfe|aide|ayuda|aiuto|ajuda|ヘルプ|帮助|도움)/i,
    plans: /(plans|abonnementen|pläne|forfaits|planes|piani|プラン|套餐|요금제)/i,
    apps: /(apps|extensions|extensies|erweiterungen|aplicaciones|app\b|アプリ|应用|앱)/i
  };
  function classify(el) {
    const id = (el.getAttribute("data-testid") ?? "").toLowerCase();
    const href = (el.getAttribute("href") ?? el.querySelector("a[href]")?.getAttribute("href") ?? "").toLowerCase();
    if (/language|locale/.test(id)) return "language";
    if (/help/.test(id)) return "help";
    if (/plan|upgrade|pricing/.test(id) || /\/(upgrade|pricing|plans)/.test(href)) return "plans";
    if (/download|apps|extension/.test(id) || /\/download/.test(href)) return "apps";
    const text = (el.innerText ?? el.textContent ?? "").trim().split("\n")[0].trim();
    for (const k of KINDS2) if (TEXT[k].test(text)) return k;
    return null;
  }
  function itemsOf(menu) {
    return [...menu.querySelectorAll('[role="menuitem"], [role="menuitem"] + a, a[role="menuitem"]')].filter((el) => !el.hasAttribute("data-claudia-entry"));
  }
  var TidyAccountMenu = class extends ClaudiaPlugin {
    pending = null;
    start() {
      this.api.setStyle(`:root:not([${REVEAL}]) [${ATTR}] { display: none !important; }`, "tidy");
      this.api.observe(() => this.scan(), { root: document.body, debounceMs: 0 });
      this.scan();
    }
    onSettingsChange() {
      for (const el of document.querySelectorAll(`[${ATTR}]`)) el.removeAttribute(ATTR);
      for (const el of document.querySelectorAll('[data-claudia-entry="tidy"], [data-claudia-entry="tidy-divider"]')) el.remove();
      this.scan();
    }
    stop() {
      for (const el of document.querySelectorAll(`[${ATTR}]`)) el.removeAttribute(ATTR);
      for (const el of document.querySelectorAll('[data-claudia-entry="tidy"], [data-claudia-entry="tidy-divider"]')) el.remove();
      document.documentElement.removeAttribute(REVEAL);
    }
    enabled(k) {
      return !!this.config[k];
    }
    scan() {
      const menu = document.querySelector('[role="menu"][data-account-menu]');
      if (menu) {
        for (const el of itemsOf(menu)) {
          const k = classify(el);
          if (k && this.enabled(k)) el.setAttribute(ATTR, k);
        }
        if (this.pending) this.activate(menu, this.pending);
      } else if (document.documentElement.hasAttribute(REVEAL) && !this.pending) {
        document.documentElement.removeAttribute(REVEAL);
      }
      const nav = document.querySelector('nav[data-perf-region="settings_nav"]');
      if (nav) {
        const entries = KINDS2.filter((k) => this.enabled(k)).map((k) => ({ label: LABELS[k], icon: false, run: () => this.open(k) }));
        addSettingsNavSection(nav, "tidy", entries);
      }
    }
    /** Closes Settings, then opens the account menu to use the moved item. */
    open(k) {
      const esc = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true };
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", esc));
      document.dispatchEvent(new KeyboardEvent("keydown", esc));
      this.pending = k;
      setTimeout(() => {
        const trigger = document.querySelector('[data-testid="user-menu-button"]') ?? [...document.querySelectorAll('nav button[aria-haspopup="menu"]')].pop() ?? null;
        if (!trigger) {
          this.pending = null;
          this.log("account menu button not found");
          return;
        }
        document.documentElement.setAttribute(REVEAL, "");
        const opts = { bubbles: true, cancelable: true, pointerType: "mouse", button: 0 };
        trigger.dispatchEvent(new PointerEvent("pointerdown", opts));
        trigger.dispatchEvent(new PointerEvent("pointerup", opts));
        trigger.click();
        setTimeout(() => {
          if (this.pending === k) {
            this.pending = null;
            document.documentElement.removeAttribute(REVEAL);
          }
        }, 3e3);
      }, 150);
    }
    activate(menu, k) {
      const el = menu.querySelector(`[${ATTR}="${k}"]`);
      if (!el) return;
      this.pending = null;
      el.focus();
      if (el.getAttribute("aria-haspopup") || el.hasAttribute("aria-expanded")) {
        el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight", bubbles: true, cancelable: true }));
      } else {
        el.click();
      }
    }
  };

  // src/plugins/Oneko/index.ts
  var SPRITE_SETS = {
    idle: [[-3, -3]],
    alert: [[-7, -3]],
    scratchSelf: [
      [-5, 0],
      [-6, 0],
      [-7, 0]
    ],
    scratchWallN: [
      [0, 0],
      [0, -1]
    ],
    scratchWallS: [
      [-7, -1],
      [-6, -2]
    ],
    scratchWallE: [
      [-2, -2],
      [-2, -3]
    ],
    scratchWallW: [
      [-4, 0],
      [-4, -1]
    ],
    tired: [[-3, -2]],
    sleeping: [
      [-2, 0],
      [-2, -1]
    ],
    N: [
      [-1, -2],
      [-1, -3]
    ],
    NE: [
      [0, -2],
      [0, -3]
    ],
    E: [
      [-3, 0],
      [-3, -1]
    ],
    SE: [
      [-5, -1],
      [-5, -2]
    ],
    S: [
      [-6, -3],
      [-7, -2]
    ],
    SW: [
      [-5, -3],
      [-6, -1]
    ],
    W: [
      [-4, -2],
      [-4, -3]
    ],
    NW: [
      [-1, 0],
      [-1, -1]
    ]
  };
  var FRAME_MS = 100;
  var RESYNC_MS = 500;
  var Oneko = class extends ClaudiaPlugin {
    nekoEl = null;
    animationFrameId = null;
    lastFrameTimestamp = null;
    saveTimer = null;
    dirty = false;
    nekoPosX = 32;
    nekoPosY = 32;
    mousePosX = 0;
    mousePosY = 0;
    frameCount = 0;
    idleTime = 0;
    idleAnimation = null;
    idleAnimationFrame = 0;
    get speed() {
      const value = Number(this.config.speed);
      return Number.isFinite(value) && value > 0 ? value : 10;
    }
    async start() {
      const saved = await this.api.storage.get("state", null);
      if (this.api.signal.aborted) return;
      this.createElement();
      if (saved && Number.isFinite(saved.nekoPosX) && Number.isFinite(saved.nekoPosY)) {
        this.nekoPosX = Math.min(Math.max(16, saved.nekoPosX), window.innerWidth - 16);
        this.nekoPosY = Math.min(Math.max(16, saved.nekoPosY), window.innerHeight - 16);
        if (typeof saved.bgPos === "string") this.nekoEl.style.backgroundPosition = saved.bgPos;
      }
      this.place();
      this.mousePosX = this.nekoPosX;
      this.mousePosY = this.nekoPosY;
      const signal = this.api.signal;
      document.addEventListener(
        "mousemove",
        (event) => {
          this.mousePosX = event.clientX;
          this.mousePosY = event.clientY;
        },
        { signal, passive: true }
      );
      window.addEventListener("beforeunload", () => this.save(), { signal });
      this.saveTimer = setInterval(() => this.save(), 5e3);
      this.animationFrameId = window.requestAnimationFrame((t) => this.tick(t));
    }
    stop() {
      if (this.animationFrameId !== null) window.cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
      if (this.saveTimer) clearInterval(this.saveTimer);
      this.saveTimer = null;
      this.save();
      this.nekoEl?.remove();
      this.nekoEl = null;
    }
    createElement() {
      const el = document.createElement("div");
      el.setAttribute("data-claudia-oneko", "");
      el.ariaHidden = "true";
      Object.assign(el.style, {
        width: "32px",
        height: "32px",
        position: "fixed",
        pointerEvents: "none",
        imageRendering: "pixelated",
        zIndex: "2147483647",
        backgroundImage: `url("${this.api.assetUrl("oneko/oneko.gif")}")`
      });
      document.body.appendChild(el);
      this.nekoEl = el;
    }
    place() {
      if (!this.nekoEl) return;
      this.nekoEl.style.left = `${this.nekoPosX - 16}px`;
      this.nekoEl.style.top = `${this.nekoPosY - 16}px`;
    }
    save() {
      if (!this.nekoEl || !this.dirty) return;
      this.dirty = false;
      const state = { nekoPosX: this.nekoPosX, nekoPosY: this.nekoPosY, bgPos: this.nekoEl.style.backgroundPosition };
      void this.api.storage.set("state", state);
    }
    tick(timestamp) {
      if (!this.nekoEl) return;
      if (!this.nekoEl.isConnected) document.body.appendChild(this.nekoEl);
      this.lastFrameTimestamp ??= timestamp;
      if (timestamp - this.lastFrameTimestamp > FRAME_MS) {
        if (timestamp - this.lastFrameTimestamp > RESYNC_MS) this.lastFrameTimestamp = timestamp;
        else this.lastFrameTimestamp += FRAME_MS;
        this.frame();
      }
      this.animationFrameId = window.requestAnimationFrame((t) => this.tick(t));
    }
    setSprite(name, frame) {
      if (!this.nekoEl) return;
      const spriteSet = SPRITE_SETS[name];
      if (!spriteSet) return;
      const sprite = spriteSet[frame % spriteSet.length];
      if (!sprite) return;
      this.nekoEl.style.backgroundPosition = `${sprite[0] * 32}px ${sprite[1] * 32}px`;
    }
    resetIdleAnimation() {
      this.idleAnimation = null;
      this.idleAnimationFrame = 0;
    }
    idle() {
      this.idleTime += 1;
      if (this.idleTime > 10 && Math.floor(Math.random() * 200) === 0 && this.idleAnimation === null) {
        const available = ["sleeping", "scratchSelf"];
        if (this.nekoPosX < 32) available.push("scratchWallW");
        if (this.nekoPosY < 32) available.push("scratchWallN");
        if (this.nekoPosX > window.innerWidth - 32) available.push("scratchWallE");
        if (this.nekoPosY > window.innerHeight - 32) available.push("scratchWallS");
        this.idleAnimation = available[Math.floor(Math.random() * available.length)] ?? null;
      }
      switch (this.idleAnimation) {
        case "sleeping":
          if (this.idleAnimationFrame < 8) {
            this.setSprite("tired", 0);
            break;
          }
          this.setSprite("sleeping", Math.floor(this.idleAnimationFrame / 4));
          if (this.idleAnimationFrame > 192) this.resetIdleAnimation();
          break;
        case "scratchWallN":
        case "scratchWallS":
        case "scratchWallE":
        case "scratchWallW":
        case "scratchSelf":
          this.setSprite(this.idleAnimation, this.idleAnimationFrame);
          if (this.idleAnimationFrame > 9) this.resetIdleAnimation();
          break;
        default:
          this.setSprite("idle", 0);
          return;
      }
      this.idleAnimationFrame += 1;
    }
    frame() {
      if (!this.nekoEl) return;
      this.frameCount += 1;
      const diffX = this.nekoPosX - this.mousePosX;
      const diffY = this.nekoPosY - this.mousePosY;
      const distance = Math.sqrt(diffX ** 2 + diffY ** 2);
      if (distance < this.speed || distance < 48) {
        this.idle();
        return;
      }
      this.resetIdleAnimation();
      if (this.idleTime > 1) {
        this.setSprite("alert", 0);
        this.idleTime = Math.min(this.idleTime, 7);
        this.idleTime -= 1;
        return;
      }
      let direction = diffY / distance > 0.5 ? "N" : "";
      direction += diffY / distance < -0.5 ? "S" : "";
      direction += diffX / distance > 0.5 ? "W" : "";
      direction += diffX / distance < -0.5 ? "E" : "";
      this.setSprite(direction, this.frameCount);
      this.nekoPosX -= diffX / distance * this.speed;
      this.nekoPosY -= diffY / distance * this.speed;
      this.nekoPosX = Math.min(Math.max(16, this.nekoPosX), window.innerWidth - 16);
      this.nekoPosY = Math.min(Math.max(16, this.nekoPosY), window.innerHeight - 16);
      this.dirty = true;
      this.place();
    }
  };

  // claudia:claudia:plugins/renderer
  var plugins = { "Themes": Themes, "CustomFonts": CustomFonts, "AutoSend": AutoSend, "Tabs": Tabs, "OpenInNewWindow": OpenInNewWindow, "SlimComposer": SlimComposer, "StreamerMode": StreamerMode, "NoUpsell": NoUpsell, "SidebarTrim": SidebarTrim, "TidyAccountMenu": TidyAccountMenu, "Oneko": Oneko };

  // src/shared/updates.ts
  var DEFAULT_UPDATES = { channel: "stable", pr: 0, auto: true };

  // src/shared/settings.ts
  var DEFAULT_SETTINGS = {
    plugins: {},
    loader: { ownClaudeLinks: true, updates: { ...DEFAULT_UPDATES } }
  };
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
    return Object.assign(close, { update: (t) => void (label.textContent = t) });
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
        env: { platform: data.platform, claudeVersion: data.claudeVersion, claudiaVersion: data.claudiaVersion, themes: data.themes },
        userFileUrl: (key) => bridge.userFile(id, key).catch(() => null),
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
        toast: (text, opts) => {
          const t = showToast(text, opts);
          return Object.assign(track(t), { update: t.update });
        },
        log: (...args) => bridge.log("info", `[${id}] ${fmt(args)}`)
      };
    }
    async function startPlugin(id) {
      const meta = metaById.get(id);
      const Plugin = plugins[id];
      if (!meta || !Plugin || running.has(id)) return;
      const config = pluginConfig(meta.settings, meta.defaultEnabled, settings.plugins[id]);
      if (!config.enabled || data.safeMode) return;
      if (meta.mainWindowOnly && data.popout) return;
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
      else if (message?.kind === "toast" && typeof message.text === "string") {
        const action = message.action && typeof message.action.id === "string" ? { label: String(message.action.label), run: () => bridge.toastAction?.(message.action.id) } : void 0;
        showToast(message.text, { timeoutMs: typeof message.timeoutMs === "number" ? message.timeoutMs : 8e3, action });
      } else if (message?.kind === "plugin") {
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
    const go = () => {
      whenBody(() => installEntryPoints(() => bridge.openSettings()));
      for (const id of order) void startPlugin(id);
      bridge.log("info", `runtime up on ${location.origin}${location.pathname} with ${[...running.keys()].join(", ") || "no plugins"}`);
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
  function whenBody(fn) {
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
    console.error("[claudia] runtime failed", e);
  }
})();
