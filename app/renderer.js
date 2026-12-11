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
      let h2 = m[1];
      if (h2.length === 3 || h2.length === 4) h2 = [...h2].map((c) => c + c).join("");
      if (h2.length !== 6 && h2.length !== 8) return null;
      const n = (i) => Number.parseInt(h2.slice(i, i + 2), 16);
      return [n(0), n(2), n(4), h2.length === 8 ? n(6) / 255 : 1];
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
  var KNOWN_HIGHLIGHTS = [
    "epitaxy-reply-selection",
    "epitaxy-plan-selection",
    "epitaxy-reply-selection-recolor-builtin",
    "epitaxy-plan-selection-recolor-builtin",
    "epitaxy-reply-selection-own-color",
    "epitaxy-plan-selection-own-color",
    "epitaxy-reply-selection-own-color-dark",
    "epitaxy-plan-selection-own-color-dark",
    "epitaxy-reply-selection-text",
    "epitaxy-plan-selection-text",
    "epitaxy-reply-selection-text-recolor-builtin",
    "epitaxy-plan-selection-text-recolor-builtin"
  ];
  function highlightCss(selection, text, extra = []) {
    const names = [.../* @__PURE__ */ new Set([...KNOWN_HIGHLIGHTS, ...extra.filter((n) => /^[\w-]+$/.test(n))])];
    const bg = names.filter((n) => !/-text(-|$)/.test(n)).map((n) => `::highlight(${n})`);
    const fg = names.filter((n) => /-text(-|$)/.test(n)).map((n) => `::highlight(${n})`);
    return `${bg.join(", ")} { background-color: ${selection} !important; color: ${text} !important; }
${fg.join(", ")} { color: ${text} !important; }
.epitaxy-selection-band-layer > div, [data-epitaxy-band] > div { background-color: ${selection} !important; }
[data-epitaxy-band] { opacity: 1 !important; }
[data-epitaxy-live-selection]::selection, [data-epitaxy-live-selection] ::selection { color: ${text} !important; }
`;
  }
  function compileTheme(theme, mode, extraHighlights = []) {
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
      css += `::selection { background: ${sel} !important; }
`;
      css += highlightCss(sel, palette.text, extraHighlights);
      css += `html, body { background-color: ${palette.background} !important; }
`;
    }
    const extra = Array.isArray(theme.css) ? theme.css.join("\n") : typeof theme.css === "string" ? theme.css : "";
    if (extra) css += extra + "\n";
    return css;
  }

  // src/plugins/Themes/index.ts
  function highlightNames() {
    const names = /* @__PURE__ */ new Set();
    const walk = (rules) => {
      for (const r of rules) {
        for (const m of r.cssText.matchAll(/::highlight\(([\w-]*selection[\w-]*)\)/g)) names.add(m[1]);
        if ("cssRules" in r) walk(r.cssRules);
      }
    };
    for (const sheet2 of document.styleSheets) {
      try {
        walk(sheet2.cssRules);
      } catch {
      }
    }
    return [...names];
  }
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
          css = compileTheme(entry.theme, mode, highlightNames());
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
  function closeTab(tabs, path, active2) {
    const i = tabs.findIndex((t) => t.path === path);
    if (i < 0) return { tabs, next: null };
    const rest = tabs.filter((t) => t.path !== path);
    if (path !== active2) return { tabs: rest, next: null };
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
  function adjacent(tabs, active2, step) {
    if (!tabs.length) return null;
    const i = tabs.findIndex((t) => t.path === active2);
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
      const host3 = this.host();
      if (!host3) {
        if (!this.warnedNoHost && document.querySelector('[data-testid="chat-input"]')) {
          this.warnedNoHost = true;
          this.log("no place for the tab bar yet (Claude’s layout may have changed)");
        }
        return;
      }
      if (this.strip.parentElement !== host3 || host3.firstElementChild !== this.strip) host3.prepend(this.strip);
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

  // src/renderer/press.ts
  function press(el) {
    const pointer = (type, buttons) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, pointerType: "mouse", isPrimary: true, pointerId: 1 }));
    const mouse = (type, buttons) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons }));
    pointer("pointerdown", 1);
    mouse("mousedown", 1);
    pointer("pointerup", 0);
    mouse("mouseup", 0);
    mouse("click", 0);
  }

  // src/plugins/SidebarTrim/templates.json
  var templates_default = { menu: '<div data-side="right" data-align="start" role="menu" data-cds-overlay="menu" data-cds="Menu" class="grow cds-reset draggable-none relative flex flex-col min-w-[128px] max-w-[320px] max-h-[var(--available-height)] bg-surface-popover shadow-panel forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText] text-body font-normal text-primary select-none outline-none focus-visible:outline-hidden rounded-[calc(var(--cds-radius)+var(--spacing,0.25rem)*1.5)]" data-cds-list="" style=""><div class="relative min-h-0 overflow-y-auto overflow-x-hidden scroll-fade-y rounded-[inherit] border-b-[length:var(--cds-ring-inner)] border-transparent forced-colors:border-b-0 p-1.5" data-cds-sheet-scroll="" style="--available-width: initial; --available-height: initial; --anchor-width: initial; --anchor-height: initial; --transform-origin: initial;"><div role="menuitem" tabindex="-1" data-cds-icon-row="" class="cds-reset flex w-full items-center gap-xs px-2.5 py-[calc((var(--cds-h-control)-var(--cds-leading-body))/2)] rounded text-body font-normal font-control [--cds-shortcut-cap-ink:var(--cds-text-secondary)] select-none outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none text-primary data-[disabled]:focus-visible:shadow-focus data-[highlighted]:bg-fill-ghost-selected contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:shadow-none contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-primary:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-secondary:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-accent:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-pro:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-warning:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-success:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-danger:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-tint-green:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-checkbox-edge:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:bg-fill-accent contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:text-on-accent contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-fill-ghost-hover:var(--cds-fill-accent-hover)] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_[data-cds=Icon]:not([data-cds=Button]_*)]:!text-on-accent not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:bg-current not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:[--cds-on-accent:var(--cds-fill-accent)] not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:[--cds-switch-knob:var(--cds-fill-accent)] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:text-neutral-900 contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:[--cds-on-accent:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:[--cds-on-danger:currentColor] active:bg-fill-ghost-selected active:![box-shadow:var(--tw-inset-shadow,0_0_#0000),var(--tw-inset-ring-shadow,0_0_#0000),var(--tw-ring-offset-shadow,0_0_#0000),var(--tw-ring-shadow,0_0_#0000),var(--tw-shadow,0_0_#0000),inset_0_0_0_999px_var(--menu-row-held-layer-override,var(--cds-fill-ghost-hover)),inset_0_0_0_999px_var(--menu-row-held-layer-override,var(--cds-fill-ghost-hover))] aria-disabled:active:[--menu-row-held-layer-override:transparent] data-[disabled]:active:[--menu-row-held-layer-override:transparent] disabled:active:[--menu-row-held-layer-override:transparent] has-[[data-cds=Button]:active]:[--menu-row-held-layer-override:transparent] has-[[data-cds=Switch]:active]:[--menu-row-held-layer-override:transparent] has-[[data-cds=Checkbox]:active]:[--menu-row-held-layer-override:transparent]"><span class="flex size-icon shrink-0 items-center justify-center -my-[max(0px,calc((var(--cds-icon)_-_1lh)_/_2))] ms-[calc((1rem*var(--cds-rem-scale,1)_-_var(--cds-icon))_/_2)]"><span data-cds="Icon" aria-hidden="true" style="font-size: calc(1.25rem * var(--cds-rem-scale, 1)); font-weight: 433.3;"></span></span><span class="min-w-0 flex-1 truncate">Scheduled</span><span class="ms-md flex shrink-0 items-center gap-xs"></span></div><div data-orientation="horizontal" role="separator" aria-orientation="horizontal" data-slot="menu-separator" class="mx-2.5 my-1 h-px bg-[color:var(--cds-border-line-muted,var(--cds-border))] forced-colors:bg-[color:CanvasText]"></div><div role="menuitem" tabindex="-1" data-cds-icon-row="" class="cds-reset flex w-full items-center gap-xs px-2.5 py-[calc((var(--cds-h-control)-var(--cds-leading-body))/2)] rounded text-body font-normal font-control [--cds-shortcut-cap-ink:var(--cds-text-secondary)] select-none outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none text-primary data-[disabled]:focus-visible:shadow-focus data-[highlighted]:bg-fill-ghost-selected contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:shadow-none contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-primary:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-secondary:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-accent:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-pro:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-warning:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-success:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-danger:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-text-tint-green:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-checkbox-edge:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:bg-fill-accent contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:text-on-accent contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])]:[--cds-fill-ghost-hover:var(--cds-fill-accent-hover)] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_[data-cds=Icon]:not([data-cds=Button]_*)]:!text-on-accent not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:bg-current not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:[--cds-on-accent:var(--cds-fill-accent)] not-forced-colors:contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is([data-cds=Switch],.bg-fill-accent):is([data-checked],[data-indeterminate])]:[--cds-switch-knob:var(--cds-fill-accent)] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:text-neutral-900 contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:[--cds-on-accent:currentColor] contrast-more:[&amp;[data-cds-focus-by]:is(:focus,:is([data-highlighted],[data-popup-open]):hover):not([data-disabled])_:is(.bg-surface-3,.bg-surface-popover):not([class*=bg-transparent])]:[--cds-on-danger:currentColor] active:bg-fill-ghost-selected active:![box-shadow:var(--tw-inset-shadow,0_0_#0000),var(--tw-inset-ring-shadow,0_0_#0000),var(--tw-ring-offset-shadow,0_0_#0000),var(--tw-ring-shadow,0_0_#0000),var(--tw-shadow,0_0_#0000),inset_0_0_0_999px_var(--menu-row-held-layer-override,var(--cds-fill-ghost-hover)),inset_0_0_0_999px_var(--menu-row-held-layer-override,var(--cds-fill-ghost-hover))] aria-disabled:active:[--menu-row-held-layer-override:transparent] data-[disabled]:active:[--menu-row-held-layer-override:transparent] disabled:active:[--menu-row-held-layer-override:transparent] has-[[data-cds=Button]:active]:[--menu-row-held-layer-override:transparent] has-[[data-cds=Switch]:active]:[--menu-row-held-layer-override:transparent] has-[[data-cds=Checkbox]:active]:[--menu-row-held-layer-override:transparent]"><span class="flex size-icon shrink-0 items-center justify-center -my-[max(0px,calc((var(--cds-icon)_-_1lh)_/_2))] ms-[calc((1rem*var(--cds-rem-scale,1)_-_var(--cds-icon))_/_2)]"></span><span class="min-w-0 flex-1 truncate">Edit sidebar…</span></div></div></div>', dialog: '<div role="dialog" tabindex="-1" data-cds-overlay="" data-cds="Dialog" class="cds-dialog-regions data-[cds-short-window]:[--cds-dialog-title-size:var(--cds-font-size-heading)] data-[cds-short-window]:[--cds-dialog-title-leading:var(--cds-leading-heading)] data-[cds-short-window]:[--cds-dialog-header-pad:var(--cds-toolbar-pad-block)] data-[cds-short-window]:[--cds-dialog-footer-gap:var(--cds-pad-lg)] draggable-none data-[closed]:pointer-events-none after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:[app-region:initial] after:bg-backdrop after:opacity-0 after:z-50 after:transition-opacity after:duration-base after:ease-out data-[nested-dialog-open]:after:opacity-100 data-[cds-nested-unseen]:!blur-none data-[cds-nested-unseen]:after:hidden fixed left-1/2 top-1/2 -translate-x-1/2 translate-y-[calc(var(--cds-dialog-shift,0px)_-_50%)] flex flex-col supports-[width:1dvw]:[--dialog-window-width:100dvw] w-[calc(var(--dialog-window-width,100vw)_-_2rem_-_2*max(env(safe-area-inset-left,0px),env(safe-area-inset-right,0px)))] max-h-[calc(100dvh_-_max(2rem,2*var(--desktop-titlebar-inset,0px))_-_2*max(env(safe-area-inset-top,0px),env(safe-area-inset-bottom,0px)))] bg-surface-popover forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText] rounded-dialog shadow-panel-lg cds-reset text-body font-normal text-primary outline-none focus-visible:outline-hidden [--cds-band-bleed:var(--cds-pad-xl)] transition-[opacity,scale,filter] duration-base ease-[var(--cds-ease-fade),var(--cds-ease-out),var(--cds-ease-out),var(--cds-ease-out),var(--cds-ease-out)] motion-reduce:transition-none data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.98] starting:opacity-0 starting:scale-[0.98] motion-reduce:data-[starting-style]:scale-100 data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:ease-out data-[nested-dialog-open]:blur-[2px] max-w-[400px]" data-cds-tall-window="" style="--nested-dialogs: 0;"><div class="isolate flex min-h-0 flex-1 flex-col overflow-y-auto scroll-fade-y rounded-[inherit] p-[var(--cds-band-bleed)] break-words m-[var(--cds-ring-inner)] [:where([data-cds-tall-window])_&amp;]:has-[[data-cds-part=band]]:scroll-fade-hide-top [scroll-timeline:--cds-dialog-scroll_block,--cds-scroll-fade-y_block] [:where([data-cds-tall-window])_&amp;]:scroll-pt-[calc(var(--cds-h-control)_+_3_*_var(--cds-dialog-header-pad))]"><div data-cds-part="band" class="[--cds-band-inset:var(--cds-band-bleed,var(--cds-pad-xl))] [--cds-band-pad:var(--cds-dialog-header-pad)] [--cds-band-leading:var(--cds-dialog-title-leading)] -mx-[var(--cds-band-bleed,0px)] first:-mt-[var(--cds-band-bleed,0px)] mb-1 flex shrink-0 items-center gap-1 self-stretch justify-self-stretch ps-[var(--cds-band-inset)] pe-[var(--cds-band-pad)] pt-[var(--cds-band-pad)] [--cds-band-described:0] [--cds-band-overhang:calc(var(--cds-band-described)_*_max(0px,(var(--cds-h-control)_-_var(--cds-band-leading))_/_2))] min-h-[calc(var(--cds-h-control)_+_(2_-_var(--cds-band-described))_*_var(--cds-band-pad)_-_var(--cds-band-overhang))] pb-[calc((1_-_var(--cds-band-described))_*_var(--cds-band-pad))] sticky [:where([data-cds-tall-window])_&amp;]:top-[calc(-1_*_var(--cds-band-bleed))] z-[calc(var(--cds-layer-base,0)_+_1000)] bg-[var(--cds-scroll-fade-strip-color,var(--cds-page-bg))] supports-[animation-timeline:scroll()]:has-[+[data-cds-part=band-description]:not(.sr-only,[hidden])]:[--cds-band-described:1] supports-[animation-timeline:scroll()]:has-[+[data-cds-part=band-description]:not(.sr-only,[hidden])]:items-end supports-[animation-timeline:scroll()]:has-[+[data-cds-part=band-description]:not(.sr-only,[hidden])]:mb-[max(1.5_*_var(--spacing),var(--cds-band-overhang))] [:where([data-cds-tall-window])_&amp;]:after:[--cds-band-strip:calc((var(--cds-band-described)_*_var(--cds-band-pad)_+_var(--cds-band-overhang))_*_var(--cds-sticky-edge-start)_*_var(--cds-sticky-edge-active))] after:-z-1 after:h-[var(--cds-band-strip,0px)] after:bg-inherit after:absolute after:inset-x-0 after:bottom-[calc(-1_*_var(--cds-band-strip,0px))] [:where([data-cds-tall-window])_&amp;]:after:border-b after:border-divider supports-[animation-timeline:scroll()]:after:opacity-[calc(var(--cds-sticky-edge-start)_*_var(--cds-sticky-edge-active))] supports-[animation-timeline:scroll()]:after:[animation-name:cds-sticky-edge-start,cds-sticky-edge-active] after:[animation-timing-function:linear] after:[animation-fill-mode:both,none] after:[animation-duration:auto] after:[animation-timeline:--cds-dialog-scroll] after:[animation-range:0px_var(--spacing),0px_101%]"><h2 class="pointer-events-auto [[data-closed]_&amp;]:pointer-events-none min-w-0 flex-1 last:me-[calc(var(--cds-band-inset)_-_var(--cds-band-pad))] break-words text-primary text-[length:var(--cds-dialog-title-size)] leading-[var(--cds-dialog-title-leading)] font-semibold">Edit sidebar</h2><button type="button" data-cds="Button" data-cds-icon-only="" data-cds-ghost="" class="cds-reset group/btn relative isolate inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none cursor-[var(--cds-cursor-interactive)] aria-disabled:cursor-default data-[disabled]:cursor-default border-0 outline-none focus-visible:outline-hidden [&amp;[data-initial-focus]:focus]:outline-hidden h-control font-sans text-body disabled:pointer-events-none transition-shadow duration-fast rounded text-primary font-normal font-control aria-pressed:text-accent focus-visible:shadow-focus [&amp;[data-initial-focus]:focus]:shadow-focus [&amp;:disabled:not([aria-busy])]:opacity-100 [&amp;:disabled:not([aria-busy])]:text-button-disabled [&amp;:disabled:not([aria-busy])]:[--cds-shortcut-cap-ink:currentColor] [&amp;:disabled:not([aria-busy])]:[--cds-text-secondary:var(--cds-text-button-disabled,var(--cds-text-disabled))] aspect-square w-control px-0 [&amp;:disabled:not([aria-busy])]:not-in-data-[cds=SplitDropdownButton]:[--cds-text-button-disabled:var(--cds-text-button-icon-disabled)] pointer-events-auto [[data-closed]_&amp;]:pointer-events-none self-start -mb-[var(--cds-band-overhang)]" aria-label="Close" data-cds-header-close="" data-testid="dialog-close" tabindex="0"><span aria-hidden="true" class="absolute -z-[1] rounded-[inherit] [contain:size_layout] inset-0"><span data-cds-part="paint" class="absolute inset-0 rounded-[inherit] transition-[box-shadow] duration-fast ease-out group-focus-visible/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] group-[[data-initial-focus]:focus]/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] bg-transparent group-hover/btn:bg-fill-button-ghost-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-button-ghost-hover group-hover/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:layers-1-fill-ghost-hover group-[:disabled:not([aria-busy])]/btn:bg-transparent group-[:disabled:not([aria-busy])]/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:bg-transparent group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:layers-1-accent-layer button-held:bg-fill-button-ghost-hover cds-btn-press-ghost not-forced-colors:button-held:after:content-(--_cds-held-box) button-held:bg-none! group-data-[cds-let-go]/btn:bg-transparent group-data-[cds-let-go]/btn:bg-none!  "></span></span><span class="inline-flex min-w-0 items-center gap-1 "><span data-cds="Icon" aria-hidden="true" style="font-size: calc(1.25rem * var(--cds-rem-scale, 1)); font-weight: 433.3;"></span></span></button></div><div role="group" aria-label="Choose which items appear in your sidebar." class="flex flex-col"><span data-unchecked="" role="checkbox" tabindex="0" aria-checked="false" data-cds="Checkbox" class="cds-reset group/cb border-0 outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled inline-flex gap-xs text-start font-sans text-body font-normal text-primary items-start -mx-2 w-auto rounded px-2 py-1 hover:bg-alpha-1"><span class="flex shrink-0 size-[var(--cds-checkbox)] items-center justify-center rounded-[var(--cds-checkbox-radius)] border border-[color:var(--cds-checkbox-edge,var(--cds-border-strong))] bg-transparent forced-colors:overflow-clip group-data-[unchecked]/cb:group-hover/cb:border-[color:var(--cds-checkbox-edge-hover,var(--cds-border-stronger))] group-data-[checked]/cb:bg-fill-accent group-data-[checked]/cb:border-transparent group-data-[indeterminate]/cb:bg-fill-accent group-data-[indeterminate]/cb:border-transparent group-data-[checked]/cb:group-hover/cb:bg-fill-accent-hover group-data-[indeterminate]/cb:group-hover/cb:bg-fill-accent-hover group-data-[disabled]/cb:group-data-[unchecked]/cb:group-hover/cb:border-[color:var(--cds-checkbox-edge,var(--cds-border-strong))] group-focus-visible/cb:shadow-focus mt-[calc((1lh_-_var(--cds-checkbox,1rem))_/_2)]"><span class="text-on-accent [clip-path:inset(0_100%_0_0)] group-data-[checked]/cb:[clip-path:inset(0)] group-data-[indeterminate]/cb:[clip-path:inset(0)]"><span data-cds="Icon" aria-hidden="true" style="font-size: var(--cds-checkbox-glyph); font-weight: var(--cds-checkbox-glyph-wght, 533.3);"></span></span></span><span class="min-w-0"><span class="flex items-center gap-sm ps-1"><span data-cds="Icon" aria-hidden="true" style="font-size: calc(1.25rem * var(--cds-rem-scale, 1)); font-weight: 433.3;"></span>Scheduled</span></span></span><input tabindex="-1" aria-hidden="true" type="checkbox" style="clip-path: inset(50%); overflow: hidden; white-space: nowrap; border: 0px; padding: 0px; width: 1px; height: 1px; margin: 0px; position: fixed; top: 0px; left: 0px;"><span data-checked="" role="checkbox" tabindex="0" aria-checked="true" data-cds="Checkbox" class="cds-reset group/cb border-0 outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled inline-flex gap-xs text-start font-sans text-body font-normal text-primary items-start -mx-2 w-auto rounded px-2 py-1 hover:bg-alpha-1"><span class="flex shrink-0 size-[var(--cds-checkbox)] items-center justify-center rounded-[var(--cds-checkbox-radius)] border border-[color:var(--cds-checkbox-edge,var(--cds-border-strong))] bg-transparent forced-colors:overflow-clip group-data-[unchecked]/cb:group-hover/cb:border-[color:var(--cds-checkbox-edge-hover,var(--cds-border-stronger))] group-data-[checked]/cb:bg-fill-accent group-data-[checked]/cb:border-transparent group-data-[indeterminate]/cb:bg-fill-accent group-data-[indeterminate]/cb:border-transparent group-data-[checked]/cb:group-hover/cb:bg-fill-accent-hover group-data-[indeterminate]/cb:group-hover/cb:bg-fill-accent-hover group-data-[disabled]/cb:group-data-[unchecked]/cb:group-hover/cb:border-[color:var(--cds-checkbox-edge,var(--cds-border-strong))] group-focus-visible/cb:shadow-focus mt-[calc((1lh_-_var(--cds-checkbox,1rem))_/_2)]"><span class="text-on-accent [clip-path:inset(0_100%_0_0)] group-data-[checked]/cb:[clip-path:inset(0)] group-data-[indeterminate]/cb:[clip-path:inset(0)]"><span data-cds="Icon" aria-hidden="true" style="font-size: var(--cds-checkbox-glyph); font-weight: var(--cds-checkbox-glyph-wght, 533.3);"></span></span></span><span class="min-w-0"><span class="flex items-center gap-sm ps-1"><span data-cds="Icon" aria-hidden="true" style="font-size: calc(1.25rem * var(--cds-rem-scale, 1)); font-weight: 433.3;"></span>Plugins</span></span></span><input tabindex="-1" aria-hidden="true" type="checkbox" checked="" style="clip-path: inset(50%); overflow: hidden; white-space: nowrap; border: 0px; padding: 0px; width: 1px; height: 1px; margin: 0px; position: fixed; top: 0px; left: 0px;"></div><div data-cds-part="dialog-footer" class="flex flex-col-reverse gap-2 sm:flex-row mt-[var(--cds-dialog-footer-gap)] max-sm:[&amp;&gt;[data-cds-disabled-reason-wrapper]]:flex-col sm:justify-end"><button type="button" data-cds="Button" class="cds-reset group/btn relative isolate inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none cursor-[var(--cds-cursor-interactive)] aria-disabled:cursor-default data-[disabled]:cursor-default border-0 outline-none focus-visible:outline-hidden [&amp;[data-initial-focus]:focus]:outline-hidden cds-btn-wraps py-[calc((var(--cds-h-control)-1lh)/2)] font-sans text-body disabled:pointer-events-none transition-shadow duration-fast rounded text-on-primary font-medium font-control [--cds-shortcut-cap-ink:currentColor] focus-visible:shadow-focus [&amp;[data-initial-focus]:focus]:shadow-focus [&amp;:disabled:not([aria-busy])]:opacity-100 [&amp;:disabled:not([aria-busy])]:text-button-disabled [&amp;:disabled:not([aria-busy])]:[--cds-shortcut-cap-ink:currentColor] [&amp;:disabled:not([aria-busy])]:[--cds-text-secondary:var(--cds-text-button-disabled,var(--cds-text-disabled))] px-[min(var(--cds-pad-md),var(--cds-button-pad-max,var(--cds-pad-md)))] cds-btn-cap" tabindex="0"><span aria-hidden="true" class="absolute -z-[1] rounded-[inherit] [contain:size_layout] inset-0"><span data-cds-part="paint" class="absolute inset-0 rounded-[inherit] transition-[box-shadow] duration-fast ease-out group-focus-visible/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] group-[[data-initial-focus]:focus]/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] bg-fill-primary group-hover/btn:bg-fill-primary-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-primary-hover group-[:disabled:not([aria-busy])]/btn:bg-fill-disabled group-[:disabled:not([aria-busy])]/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-disabled group-[:disabled:not([aria-busy])]/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:bg-none group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:bg-accent button-held:bg-fill-primary-hover cds-btn-press-primary not-forced-colors:button-held:after:content-(--_cds-held-box) group-data-[cds-let-go]/btn:bg-fill-primary  forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText]"></span></span><span class="inline-flex min-w-0 items-center gap-1 cds-btn-label ">Done</span></button></div></div></div>', portalClass: "cds-root pointer-events-auto relative", backdropClass: "draggable-none fixed inset-0 bg-backdrop data-[closed]:pointer-events-none transition-opacity duration-base ease-out motion-reduce:transition-none data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 has-[~[data-nested]]:bg-transparent has-[~[data-nested]]:backdrop-blur-none starting:opacity-0 data-[cds-waited]:starting:!opacity-0 [&[data-cds-waited][data-starting-style]:not(.opacity-0)]:opacity-100" };

  // src/plugins/SidebarTrim/index.ts
  var HIDE = "data-claudia-trim";
  var MORE = "data-claudia-more";
  var LAYER = "data-claudia-trim-layer";
  var NAV = "[data-nav-item]";
  var STYLE3 = `[${HIDE}] { display: none !important; }`;
  var DOTS = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  var wrapperOf = (el) => el.closest("[data-row]") ?? el;
  var iconOf = (el) => el.querySelector('[data-cds="Icon"]')?.innerHTML ?? "";
  var PUA = /[\uE000-\uF8FF]/g;
  function labelOf(el) {
    const leaves = [...el.querySelectorAll("*")].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.replace(PUA, "").trim());
    const text = leaves[0]?.textContent ?? el.getAttribute("aria-label") ?? el.textContent ?? "";
    return text.replace(PUA, "").trim().slice(0, 60);
  }
  function navItems() {
    const out = [];
    for (const el of document.querySelectorAll(NAV)) {
      const id = el.getAttribute("data-nav-item");
      if (!id || id === "more" || el.closest("[data-row-key]") || el.closest(`[${MORE}]`)) continue;
      out.push({ key: `nav:${id}`, label: labelOf(el) || id, el, wrap: wrapperOf(el), icon: iconOf(el) });
    }
    return out;
  }
  function parseHidden(raw) {
    try {
      const v = JSON.parse(String(raw ?? "[]"));
      return Array.isArray(v) ? v.filter((x) => x && typeof x.key === "string").map((x) => ({ key: x.key, label: String(x.label ?? x.key) })) : [];
    } catch {
      return [];
    }
  }
  var parse = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  function portal() {
    const p = document.createElement("div");
    p.className = templates_default.portalClass;
    p.setAttribute(LAYER, "");
    p.setAttribute("data-cds-portal", "");
    p.setAttribute("data-mode", document.documentElement.getAttribute("data-mode") ?? "light");
    p.setAttribute("data-platform", "desktop");
    p.setAttribute("data-font", "system");
    p.style.cssText = "--cds-layer-base:100;";
    return p;
  }
  var SidebarTrim = class extends ClaudiaPlugin {
    menu = null;
    dialog = null;
    closeTimer = 0;
    moreIcon = "";
    start() {
      this.api.setStyle(STYLE3, "trim");
      const signal = this.api.signal;
      document.addEventListener(
        "pointerdown",
        (e) => {
          if (this.menu && !(e.target instanceof Node && (this.menu.contains(e.target) || e.target.closest?.(`[${MORE}]`)))) this.closeMenu();
        },
        { capture: true, signal }
      );
      document.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "Escape") return;
          if (this.dialog) this.closeDialog();
          else this.closeMenu();
        },
        { signal }
      );
      window.addEventListener("blur", () => this.closeMenu(), { signal });
      this.api.observe(() => this.sync(), { root: document.body, debounceMs: 50 });
      this.sync();
    }
    onSettingsChange() {
      this.sync();
    }
    stop() {
      clearTimeout(this.closeTimer);
      this.closeMenu();
      this.closeDialog();
      for (const el of document.querySelectorAll(`[${HIDE}]`)) el.removeAttribute(HIDE);
      document.querySelector(`[${MORE}]`)?.remove();
    }
    hidden() {
      return parseHidden(this.config.hidden);
    }
    save(list) {
      this.config.hidden = JSON.stringify(list);
      this.sync();
      void this.api.settings.set("hidden", JSON.stringify(list));
    }
    sync() {
      this.apply();
      this.ensureMore();
    }
    /** Marks the hidden items' rows (so the gap goes too). */
    apply() {
      const keys = new Set(this.hidden().map((h2) => h2.key));
      const want = /* @__PURE__ */ new Set();
      if (keys.size) {
        for (const it of navItems()) if (keys.has(it.key)) want.add(it.wrap);
      }
      for (const el of document.querySelectorAll(`[${HIDE}]`)) if (!want.has(el)) el.removeAttribute(HIDE);
      for (const el of want) if (!el.hasAttribute(HIDE)) el.setAttribute(HIDE, "");
    }
    /** The Chat sidebar's own "More" row, after the last item (the Code view has a native one). */
    ensureMore() {
      const mine = document.querySelector(`[${MORE}]`);
      const native = document.querySelector(`${NAV}[data-nav-item="more"]`);
      if (native) {
        this.moreIcon = iconOf(native) || this.moreIcon;
        mine?.remove();
        return;
      }
      const items = navItems();
      if (!items.length) {
        mine?.remove();
        return;
      }
      const last = items[items.length - 1].wrap;
      if (mine && last.nextElementSibling === mine) return;
      mine?.remove();
      last.after(this.makeMore(items));
    }
    makeMore(items) {
      const src = items.find((i) => !i.wrap.hasAttribute(HIDE) && i.label && [...i.el.querySelectorAll("*")].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.replace(PUA, "").trim()).length === 1) ?? items[0];
      const row = src.wrap.cloneNode(true);
      row.removeAttribute(HIDE);
      row.setAttribute(MORE, "");
      for (const n of [row, ...row.querySelectorAll("*")]) {
        for (const a of ["data-nav-item", "data-row-key", "aria-current", "data-selected", "data-active", "id", "href", "data-testid"]) n.removeAttribute(a);
      }
      const icon2 = row.querySelector('[data-cds="Icon"]');
      if (icon2) {
        if (this.moreIcon) icon2.innerHTML = this.moreIcon;
        else icon2.innerHTML = DOTS;
      }
      const leaves = [...row.querySelectorAll("*")].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.trim());
      if (leaves[0]) leaves[0].textContent = "More";
      for (const extra of leaves.slice(1)) extra.remove();
      const button = row.querySelector("button") ?? row;
      button.setAttribute("aria-haspopup", "menu");
      row.addEventListener("pointerenter", () => {
        clearTimeout(this.closeTimer);
        this.openMenu(row);
      });
      row.addEventListener("pointerleave", () => this.scheduleClose());
      row.addEventListener(
        "click",
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openMenu(row);
        },
        true
      );
      return row;
    }
    scheduleClose() {
      clearTimeout(this.closeTimer);
      this.closeTimer = window.setTimeout(() => this.closeMenu(), 250);
    }
    closeMenu() {
      this.menu?.closest(`[${LAYER}]`)?.remove();
      this.menu = null;
    }
    openMenu(anchor) {
      if (this.menu || this.dialog) return;
      const keys = new Set(this.hidden().map((h2) => h2.key));
      const hiddenNow = navItems().filter((i) => keys.has(i.key));
      const menu = parse(templates_default.menu);
      const scroll = menu.querySelector("[data-cds-sheet-scroll]");
      const [itemT, editT] = [...menu.querySelectorAll('[role="menuitem"]')];
      const sepT = menu.querySelector('[role="separator"]');
      scroll.replaceChildren();
      const wire = (el, run) => {
        el.addEventListener("pointerenter", () => {
          for (const o of menu.querySelectorAll("[data-highlighted]")) o.removeAttribute("data-highlighted");
          el.setAttribute("data-highlighted", "");
        });
        el.addEventListener("pointerleave", () => el.removeAttribute("data-highlighted"));
        el.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.closeMenu();
          run();
        });
        el.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && el.click());
      };
      const setLabel = (el, text) => {
        const l = el.querySelector(".truncate");
        if (l) l.textContent = text;
      };
      for (const it of hiddenNow) {
        const el = itemT.cloneNode(true);
        setLabel(el, it.label);
        const ic = el.querySelector('[data-cds="Icon"]');
        if (ic) ic.innerHTML = it.icon;
        wire(el, () => press(it.el));
        scroll.append(el);
      }
      if (hiddenNow.length) scroll.append(sepT.cloneNode(true));
      const edit = editT.cloneNode(true);
      setLabel(edit, "Edit sidebar…");
      wire(edit, () => this.openDialog());
      scroll.append(edit);
      const layer = portal();
      layer.style.position = "fixed";
      layer.style.zIndex = "140";
      layer.append(menu);
      layer.addEventListener("pointerenter", () => clearTimeout(this.closeTimer));
      layer.addEventListener("pointerleave", () => this.scheduleClose());
      document.body.append(layer);
      const a = anchor.getBoundingClientRect();
      const r = layer.getBoundingClientRect();
      layer.style.left = `${Math.min(a.right + 6, innerWidth - r.width - 8)}px`;
      layer.style.top = `${Math.max(8, Math.min(a.top - 6, innerHeight - r.height - 8))}px`;
      this.menu = menu;
    }
    closeDialog() {
      this.dialog?.closest(`[${LAYER}]`)?.remove();
      this.dialog = null;
    }
    openDialog() {
      this.closeDialog();
      const items = navItems();
      const keys = () => new Set(this.hidden().map((h2) => h2.key));
      const dlg = parse(templates_default.dialog);
      const group = dlg.querySelector('[role="group"]');
      const spans = [...group.querySelectorAll(':scope > [role="checkbox"]')];
      const inputs = [...group.querySelectorAll(":scope > input")];
      const checkedIdx = spans.findIndex((s) => s.hasAttribute("data-checked"));
      const uncheckedIdx = spans.findIndex((s) => s.hasAttribute("data-unchecked"));
      const base = { span: spans[checkedIdx >= 0 ? checkedIdx : 0], input: inputs[checkedIdx >= 0 ? checkedIdx : 0] };
      group.replaceChildren();
      const setState = (span, input, on) => {
        span.removeAttribute("data-checked");
        span.removeAttribute("data-unchecked");
        span.setAttribute(on ? "data-checked" : "data-unchecked", "");
        span.setAttribute("aria-checked", String(on));
        input.checked = on;
      };
      void uncheckedIdx;
      for (const it of items) {
        const span = base.span.cloneNode(true);
        const input = base.input.cloneNode(true);
        const lab = span.querySelector(".ps-1");
        if (lab) {
          const ic = lab.querySelector('[data-cds="Icon"]');
          if (ic) ic.innerHTML = it.icon;
          for (const n of [...lab.childNodes]) if (n.nodeType === Node.TEXT_NODE) n.remove();
          lab.append(it.label);
        }
        setState(span, input, !keys().has(it.key));
        const toggle = () => {
          const wasOn = span.hasAttribute("data-checked");
          const rest = this.hidden().filter((h2) => h2.key !== it.key);
          this.save(wasOn ? [...rest, { key: it.key, label: it.label }] : rest);
          setState(span, input, !wasOn);
        };
        span.addEventListener("click", (e) => {
          e.preventDefault();
          toggle();
        });
        span.addEventListener("keydown", (e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            toggle();
          }
        });
        group.append(span, input);
      }
      const layer = portal();
      const backdrop = document.createElement("div");
      backdrop.className = templates_default.backdropClass;
      backdrop.addEventListener("pointerdown", () => this.closeDialog());
      layer.append(backdrop, dlg);
      for (const b of dlg.querySelectorAll("button")) b.addEventListener("click", () => this.closeDialog());
      document.body.append(layer);
      this.dialog = dlg;
      dlg.focus();
    }
  };

  // src/renderer/entryPoints.ts
  var SVG_NS = "http://www.w3.org/2000/svg";
  var MARK = "data-claudia-entry";
  var STYLE4 = `
[${MARK}] svg { width: 1em; height: 1em; display: block; }
[${MARK}$="-label"] { font-size: 12px; line-height: 16px; letter-spacing: .02em; color: color-mix(in srgb, currentColor 55%, transparent); user-select: none; white-space: nowrap; }
`;
  function icon(d = "M3 6h4.5a3 3 0 1 1 6 0H18v4.5a3 3 0 1 1 0 6V21h-4.5a3 3 0 1 0-6 0H3z") {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
    return svg;
  }
  function swapIcon(el, d) {
    const glyph = el.querySelector('[data-cds="Icon"]');
    if (!glyph) return;
    glyph.textContent = "";
    glyph.append(icon(d));
  }
  function labelOf2(el) {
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
  function addSettingsNavSection(nav, mark, entries, opts = {}) {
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
      const label = labelOf2(button);
      if (label) label.textContent = entry.label;
      swapIcon(button, entry.icon);
      if (entry.id) button.setAttribute("data-claudia-tab", entry.id);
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
      const line = () => {
        const d = divider.cloneNode(true);
        strip(d, [MARK]);
        return d;
      };
      if (opts.heading) {
        const cs = getComputedStyle(divider);
        const row = document.createElement("div");
        row.setAttribute(MARK, `${mark}-divider`);
        row.setAttribute("aria-hidden", "true");
        row.style.cssText = `display:flex;align-items:center;gap:8px;margin:0 ${cs.marginRight} 0 ${cs.marginLeft}`;
        const label = document.createElement("span");
        label.setAttribute(MARK, `${mark}-label`);
        label.textContent = opts.heading;
        const l = line();
        const r = line();
        for (const x of [l, r]) x.style.cssText = "flex:1 1 0;min-width:0;margin:0";
        row.append(l, label, r);
        parts.push(row);
      } else {
        const d = line();
        d.setAttribute(MARK, `${mark}-divider`);
        parts.push(d);
      }
    }
    parts.push(list);
    const claudia = nav.querySelector(`[${MARK}="settings-nav-divider"]`) ?? nav.querySelector(`[${MARK}="settings-nav"]`);
    if (claudia && mark !== "settings-nav") claudia.before(...parts);
    else ([...nav.querySelectorAll(`ul[${MARK}]`)].pop() ?? lastList).after(...parts);
  }
  var CLAUDIA_TABS = [
    { id: "plugins", label: "Claudia plugins", icon: void 0 },
    { id: "user-plugins", label: "Your plugins", icon: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M12 10v6 M9 13h6" },
    { id: "themes", label: "Themes", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7a5 5 0 0 1 0 10z" },
    { id: "updates", label: "Updates", icon: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8 M21 3v5h-5 M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16 M8 16H3v5" }
  ];
  var visibleTabs = (userPlugins) => CLAUDIA_TABS.filter((t) => userPlugins || t.id !== "user-plugins");
  function settingsNavEntry(nav, open, userPlugins) {
    addSettingsNavSection(nav, "settings-nav", visibleTabs(userPlugins).map((t) => ({ id: t.id, label: t.label, icon: t.icon, run: () => open(t.id) })), { heading: "Claudia" });
  }
  function installEntryPoints(open, opts = {}) {
    const sheet2 = new CSSStyleSheet();
    sheet2.replaceSync(STYLE4);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet2];
    let queued = false;
    const scan = () => {
      queued = false;
      try {
        const nav = document.querySelector('nav[data-perf-region="settings_nav"]');
        if (nav) settingsNavEntry(nav, open, !!opts.userPlugins);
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
  var ICONS = {
    language: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
    help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.5h.01",
    plans: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    apps: "M12 4v11m0 0-4-4m4 4 4-4M5 19h14"
  };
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
    if (/help|learn-more/.test(id)) return "help";
    if (/plan|upgrade|pricing/.test(id) || /\/(upgrade|pricing|plans)/.test(href)) return "plans";
    if (/download|apps|extension/.test(id) || /\/download/.test(href)) return "apps";
    const text = (el.innerText ?? el.textContent ?? "").trim().split("\n")[0].trim();
    for (const k of KINDS2) if (TEXT[k].test(text)) return k;
    return null;
  }
  function isDeadFeedback(el) {
    const id = (el.getAttribute("data-testid") ?? "").toLowerCase();
    const text = (el.innerText ?? el.textContent ?? "").replace(/[\uE000-\uF8FF]/g, "").trim().toLowerCase();
    if (!/feedback/.test(id) && !/^(send )?feedback\b/.test(text)) return false;
    return true;
  }
  var SEP = '[role="separator"]';
  var SEP_HIDDEN = "data-claudia-tidy-sep";
  function collapseSeparators(menu) {
    const parents = /* @__PURE__ */ new Set();
    for (const s of menu.querySelectorAll(SEP)) if (s.parentElement) parents.add(s.parentElement);
    for (const parent of parents) {
      let prev = "start";
      const seps = [];
      for (const c of [...parent.children]) {
        const isSep = c.matches(SEP);
        if (isSep) c.removeAttribute(SEP_HIDDEN);
        const gone = c.hasAttribute(ATTR) || !isSep && c.offsetParent === null && c.getClientRects().length === 0;
        if (gone) continue;
        if (isSep) {
          if (prev !== "item") c.setAttribute(SEP_HIDDEN, "");
          else {
            prev = "sep";
            seps.push(c);
          }
        } else prev = "item";
      }
      if (prev === "sep") seps[seps.length - 1]?.setAttribute(SEP_HIDDEN, "");
    }
  }
  function itemsOf(menu) {
    return [...menu.querySelectorAll('[role="menuitem"], [role="menuitem"] + a, a[role="menuitem"]')].filter((el) => !el.hasAttribute("data-claudia-entry"));
  }
  var TidyAccountMenu = class extends ClaudiaPlugin {
    pending = null;
    start() {
      this.api.setStyle(
        `:root:not([${REVEAL}]) [${ATTR}], [${SEP_HIDDEN}] { display: none !important; }
` + KINDS2.map((k) => `:root[${REVEAL}="${k}"] [${ATTR}]:not([${ATTR}="${k}"]) { display: none !important; }`).join("\n"),
        "tidy"
      );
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
          else if (this.config.feedback && isDeadFeedback(el)) el.setAttribute(ATTR, "feedback");
        }
        collapseSeparators(menu);
        if (this.pending) this.activate(menu, this.pending);
      } else if (document.documentElement.hasAttribute(REVEAL) && !this.pending) {
        document.documentElement.removeAttribute(REVEAL);
      }
      const nav = document.querySelector('nav[data-perf-region="settings_nav"]');
      if (nav) {
        const entries = KINDS2.filter((k) => this.enabled(k)).map((k) => ({ label: LABELS[k], icon: ICONS[k], run: () => this.open(k) }));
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
        document.documentElement.setAttribute(REVEAL, k);
        press(trigger);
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
        press(el);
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
  var DEFAULT_UPDATES = { channel: "stable", pr: 0, prSha: "", auto: true };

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

  // src/renderer/kit.snapshot.json
  var kit_snapshot_default = {
    titled: "mb-xl last:mb-0 ",
    outer: "flex flex-col",
    scroll: "relative min-h-0 flex-1 overflow-x-hidden [&_.settings-row-title]:scroll-mt-(--cds-pad-lg) overflow-y-auto p-lg focus-visible:rounded-b-dialog focus-visible:-outline-offset-2 [scrollbar-gutter:stable] [&_[data-settings-section]]:gap-4 [&_[data-settings-section]]:mb-4 [&_[data-settings-section]]:pb-4 max-sm:@container/settings-pane",
    groupHeader: '<div data-settings-group-header="" class="settings-group-header flex items-start justify-between gap-lg @max-md/settings-pane:flex-col @max-md/settings-pane:items-stretch @max-md/settings-pane:justify-start @max-md/settings-pane:gap-sm"><div class="flex min-w-0 flex-col gap-1"><h3 data-settings-group-title="" class="text-heading-semibold text-primary settings-row-title self-start rounded outline-none focus-visible:shadow-focus focus-visible:outline-hidden">{{title}}</h3></div></div>',
    groupBody: "settings-group-body settings-group-dividers [&>:not([role=group]):not([data-cds=DataTable]):not([data-settings-table]):not([role=treegrid]):not([data-settle-slot])]:py-md",
    row: "flex items-center justify-between gap-lg @max-md/settings-pane:flex-col @max-md/settings-pane:items-stretch @max-md/settings-pane:justify-start @max-md/settings-pane:gap-sm  py-md  ",
    text: "flex flex-col justify-center gap-1 min-w-0 flex-1 break-words",
    titleWrap: "max-w-full text-body text-primary",
    titleSpan: "settings-row-title inline-block max-w-full align-top",
    control: "flex shrink-0 items-center",
    desc: "text-body text-secondary",
    switchHtml: '<span data-unchecked="" role="switch" tabindex="0" aria-checked="false" data-cds="Switch" class="cds-reset relative inline-flex shrink-0 rounded-full border-0 outline-none focus-visible:outline-hidden bg-[var(--cds-switch-track)] hover:bg-[var(--cds-switch-track-hover)] data-[checked]:bg-fill-accent data-[checked]:hover:bg-fill-accent-hover data-[disabled]:opacity-disabled data-[disabled]:hover:bg-[var(--cds-switch-track)] data-[checked]:data-[disabled]:hover:bg-fill-accent focus-visible:shadow-focus forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText] forced-colors:data-[checked]:border-[color:Highlight] forced-colors:data-[checked]:!bg-[color:Highlight] h-[var(--cds-switch-h)] w-[calc(var(--cds-switch-h,1.25rem)*1.8)] p-[2px] forced-colors:p-px"><span data-unchecked="" class="block rounded-full bg-[var(--cds-switch-knob)] shadow-sm transition-transform duration-snap ease-overshoot motion-reduce:transition-none forced-colors:bg-[color:CanvasText] forced-colors:data-[checked]:bg-[color:HighlightText] size-[calc(var(--cds-switch-h,1.25rem)-4px)] data-[checked]:translate-x-[calc(var(--cds-switch-h,1.25rem)*0.8)] data-[checked]:[&amp;:where(:root[dir=rtl]_:dir(rtl))]:-translate-x-[calc(var(--cds-switch-h,1.25rem)*0.8)]"></span></span>',
    buttonHtml: '<button type="button" data-cds="Button" class="cds-reset group/btn relative isolate inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none cursor-[var(--cds-cursor-interactive)] aria-disabled:cursor-default data-[disabled]:cursor-default border-0 outline-none focus-visible:outline-hidden [&amp;[data-initial-focus]:focus]:outline-hidden cds-btn-wraps py-[calc((var(--cds-h-control)-1lh)/2)] font-sans text-body disabled:pointer-events-none transition-shadow duration-fast rounded text-primary font-normal font-control aria-pressed:text-accent focus-visible:shadow-focus [&amp;[data-initial-focus]:focus]:shadow-focus [&amp;:disabled:not([aria-busy])]:opacity-100 [&amp;:disabled:not([aria-busy])]:text-button-disabled [&amp;:disabled:not([aria-busy])]:[--cds-shortcut-cap-ink:currentColor] [&amp;:disabled:not([aria-busy])]:[--cds-text-secondary:var(--cds-text-button-disabled,var(--cds-text-disabled))] px-[min(var(--cds-pad-md),var(--cds-button-pad-max,var(--cds-pad-md)))] cds-btn-cap"><span aria-hidden="true" class="absolute -z-[1] rounded-[inherit] [contain:size_layout] inset-0"><span data-cds-part="paint" class="absolute inset-0 rounded-[inherit] transition-[box-shadow] duration-fast ease-out group-focus-visible/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] group-[[data-initial-focus]:focus]/btn:shadow-[inset_0_0_0_1px_var(--cds-ground-line,var(--cds-page-bg))] bg-fill-secondary group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-secondary group-hover/btn:layers-1-fill-ghost-hover group-[[aria-haspopup][aria-expanded=true]]/btn:layers-2-fill-ghost-hover group-hover/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:layers-3-fill-ghost-hover group-[:disabled:not([aria-busy])]/btn:bg-fill-disabled group-[:disabled:not([aria-busy])]/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-disabled group-[:disabled:not([aria-busy])]/btn:group-[[aria-haspopup][aria-expanded=true]]/btn:bg-none group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:layers-1-accent-layer button-held:layers-2-fill-ghost-hover group-data-[cds-let-go]/btn:bg-none! shadow-[0_0_0_var(--cds-flat-edge,0)_var(--cds-border)] forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText]"></span></span><span class="inline-flex min-w-0 items-center gap-1 cds-btn-label ">{{label}}</span></button>',
    inputHtml: '<input data-cds="TextInput" class="cds-input cds-reset h-control ps-md rounded bg-fill-field shadow-field-ring field-fill data-[invalid]:shadow-field-invalid forced-colors:[&amp;:not(:focus-visible)]:[outline:1px_solid_CanvasText] forced-colors:[&amp;:not(:focus-visible)]:[outline-offset:-1px] forced-colors:data-[invalid]:[&amp;:not(:focus-visible)]:[outline-width:2px] forced-colors:data-[invalid]:[&amp;:not(:focus-visible)]:[outline-offset:-2px] font-sans text-body font-normal text-primary transition duration-fast pe-md placeholder:text-placeholder outline-none focus-visible:outline-hidden enabled:[&amp;:hover:not(:focus):not([data-invalid])]:shadow-field-hover disabled:opacity-disabled field-fill-hover focus-visible:shadow-focus data-[invalid]:focus-visible:shadow-focus-danger w-56">',
    menu: "grow cds-reset draggable-none relative flex flex-col min-w-[128px] max-h-[var(--available-height)] bg-surface-popover shadow-panel forced-colors:border forced-colors:border-solid forced-colors:border-[color:CanvasText] text-body font-normal text-primary select-none outline-none focus-visible:outline-hidden rounded-[calc(var(--cds-radius)+var(--spacing,0.25rem)*1.5)] max-w-[min(26rem,var(--available-width))]",
    menuScroll: "relative min-h-0 overflow-y-auto overflow-x-hidden scroll-fade-y rounded-[inherit] border-b-[length:var(--cds-ring-inner)] border-transparent forced-colors:border-b-0 p-1.5",
    menuItem: "cds-reset flex w-full items-center gap-xs px-2.5 py-[calc((var(--cds-h-control)-var(--cds-leading-body))/2)] rounded text-body font-normal font-control select-none outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none text-primary data-[highlighted]:bg-fill-ghost-selected"
  };

  // src/renderer/kit.ts
  var clean2 = (el) => {
    const c = el.cloneNode(true);
    for (const n of [c, ...c.querySelectorAll("*")]) {
      for (const a of [...n.attributes]) {
        if (/^(id|for|aria-labelledby|aria-describedby|data-base-ui-.*|data-drill-in-opener|data-initial-focus|data-highlighted|data-pressed|data-popup-open)$/.test(a.name)) n.removeAttribute(a.name);
      }
    }
    return c;
  };
  var cls = (el) => el?.getAttribute("class") ?? "";
  function readKit(root) {
    const out = {};
    try {
      const titled = root.querySelector("section[data-settings-section-titled]");
      if (titled) {
        out.titled = cls(titled);
        out.outer = cls(titled.parentElement);
        out.scroll = cls(titled.parentElement?.parentElement);
        const header = titled.querySelector("[data-settings-group-header]");
        if (header) {
          const h2 = clean2(header);
          const title = h2.querySelector("[data-settings-group-title]");
          if (title) title.textContent = "{{title}}";
          out.groupHeader = h2.outerHTML;
          out.groupBody = cls(header.nextElementSibling);
        }
      }
      const row = [...root.querySelectorAll("[data-settings-row]")].find(
        (r) => r.querySelector(":scope > [data-settings-text]") && r.querySelector(":scope > [data-settings-control]")
      );
      if (row) {
        const text = row.querySelector(":scope > [data-settings-text]");
        out.row = cls(row);
        out.text = cls(text);
        out.titleWrap = cls(text.firstElementChild);
        out.titleSpan = cls(text.firstElementChild?.querySelector("span"));
        out.control = cls(row.querySelector(":scope > [data-settings-control]"));
        const desc = root.querySelector("[data-settings-desc]");
        if (desc) out.desc = cls(desc);
      }
      const sw = root.querySelector('[data-cds="Switch"]');
      if (sw) out.switchHtml = clean2(sw).outerHTML;
      const btn = [...root.querySelectorAll('button[data-cds="Button"]')].find(
        (b) => !b.hasAttribute("data-cds-icon-only") && !b.hasAttribute("aria-haspopup") && !b.querySelector('[data-cds="Icon"]') && (b.textContent ?? "").trim() && b.querySelector('[data-cds-part="paint"]')
      );
      if (btn) {
        const b = clean2(btn);
        const label = [...b.querySelectorAll("span")].reverse().find((s) => !s.children.length && s.textContent?.trim());
        if (label) label.textContent = "{{label}}";
        out.buttonHtml = b.outerHTML;
      }
      const input = root.querySelector('input[data-cds="TextInput"]');
      if (input) {
        const i = clean2(input);
        i.removeAttribute("value");
        i.removeAttribute("placeholder");
        i.removeAttribute("aria-label");
        out.inputHtml = i.outerHTML;
      }
    } catch {
    }
    return out;
  }
  var fresh = {};
  function currentKit(root) {
    if (root) {
      const live = readKit(root);
      if (live.scroll && !/overflow-y-auto/.test(live.scroll)) delete live.scroll;
      if (live.outer && !/\bflex\b/.test(live.outer)) delete live.outer;
      for (const [k, v] of Object.entries(live)) if (v) fresh[k] = v;
    }
    return { ...kit_snapshot_default, ...fresh };
  }
  var tpl = document.createElement("template");
  function fromHtml(html, vars = {}) {
    tpl.innerHTML = html.trim();
    const el = tpl.content.firstElementChild.cloneNode(true);
    for (const [k, v] of Object.entries(vars)) {
      const mark = `{{${k}}}`;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue?.includes(mark)) n.nodeValue = n.nodeValue.replace(mark, v);
    }
    return el;
  }

  // src/renderer/settingsPane.ts
  var MARK2 = "data-claudia-pane";
  var HIDDEN = "data-claudia-hidden";
  var STYLE5 = `
[${HIDDEN}] { display: none !important; }
[${MARK2}] .claudia-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; padding-block: 12px; }
[${MARK2}] .claudia-tile {
  all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 2px; padding: 10px; border-radius: 12px;
  background: var(--cds-surface-2, transparent); box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); color: var(--cds-text-primary, inherit);
}
[${MARK2}] .claudia-tile:hover { box-shadow: inset 0 0 0 1px var(--cds-border-strong, rgba(127,127,127,.5)); }
[${MARK2}] .claudia-tile[aria-checked="true"] { box-shadow: inset 0 0 0 2px var(--cds-fill-accent, currentColor); }
[${MARK2}] .claudia-tile:focus-visible { outline: 2px solid var(--cds-fill-accent, currentColor); outline-offset: 2px; }
[${MARK2}] .claudia-tile small, [${MARK2}] .claudia-note { color: var(--cds-text-secondary, inherit); font-size: 12px; }
[${MARK2}] .claudia-swatches { display: flex; height: 30px; border-radius: 8px; overflow: hidden; margin-bottom: 6px; box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); }
[${MARK2}] .claudia-swatches i { flex: 1; }
[${MARK2}] .claudia-tile img { width: 56px; height: 56px; margin-bottom: 4px; }
[${MARK2}] .claudia-tile.add .plus { width: 56px; height: 56px; margin-bottom: 4px; display: grid; place-items: center; font-size: 26px; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.4)); }
[${MARK2}] .claudia-sub { padding-inline-start: 16px; border-inline-start: 2px solid var(--cds-border, rgba(127,127,127,.25)); margin-inline-start: 4px; }
[${MARK2}] .claudia-controls { display: flex; align-items: center; gap: 10px; }
[${MARK2}] .claudia-warn { color: var(--cds-text-warning, var(--cds-text-accent, inherit)); font-size: 12px; margin: 6px 0 0; }
[${MARK2}] .claudia-pull { box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); border-radius: 10px; padding: 10px 12px; margin-top: 8px; }
[${MARK2}] .claudia-banner { background: var(--cds-surface-2, transparent); box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); border-radius: 10px; padding: 10px 14px; margin-bottom: 12px; }
[${MARK2}] textarea.claudia-area { height: auto; min-height: 110px; padding-block: 8px; width: 100%; font-family: var(--cds-font-mono, monospace); font-size: 12px; resize: vertical; }
[${MARK2}] select.claudia-select { width: 14rem; }
[${MARK2}] button.claudia-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; text-align: start; cursor: pointer; }
[${MARK2}] button.claudia-select:disabled { opacity: .5; cursor: default; }
[${MARK2}] button.claudia-select svg { flex: none; opacity: .7; }
[data-claudia-menu] { position: fixed; z-index: 2147483001; }
[${MARK2}] progress { width: 160px; accent-color: var(--cds-fill-accent, currentColor); }
[${MARK2}] dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; padding-block: 12px; }
[${MARK2}] dt { color: var(--cds-text-secondary, inherit); }
[${MARK2}] dd { margin: 0; word-break: break-all; }
[${MARK2}] input[type=color] { width: 44px; height: 28px; padding: 2px; border-radius: 8px; border: 0; background: transparent; }
[data-claudia-overlay] { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; background: rgba(0,0,0,.45); }
[data-claudia-overlay] > div {
  width: min(880px, 92vw); height: min(720px, 86vh); display: flex; flex-direction: column; overflow: hidden; border-radius: 16px;
  background: var(--cds-surface-popover, var(--cds-surface-2, Canvas)); color: var(--cds-text-primary, CanvasText);
  box-shadow: 0 24px 80px rgba(0,0,0,.4), inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.3)); font: 14px/1.5 var(--cds-font-sans, system-ui, sans-serif);
}
[data-claudia-overlay] header { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; font-weight: 600; font-size: 16px; }
[data-claudia-overlay] header button { all: unset; cursor: pointer; padding: 4px 10px; border-radius: 8px; }
[data-claudia-overlay] header button:hover { background: var(--cds-alpha-1, rgba(127,127,127,.15)); }
`;
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === void 0 || v === null || v === false) continue;
      if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "className") el.className = v;
      else if (k in el && k !== "list") el[k] = v;
      else el.setAttribute(k, String(v));
    }
    for (const c of children.flat()) if (c !== null && c !== void 0 && c !== false) el.append(c);
    return el;
  }
  var IMPORT_ERRORS = {
    unreadable: "That file isn't a picture Claudia can read. Try a PNG or JPEG.",
    failed: "Couldn't save that picture. See the logs."
  };
  var TAB_IDS = ["plugins", "user-plugins", "themes", "updates"];
  var asTab = (t) => TAB_IDS.includes(t ?? "") ? t : "plugins";
  var Pane = class {
    /** One page per Claudia tab in Claude's Settings nav; the fallback overlay shows them all ('all'). */
    constructor(ui2, dialog, tab = "plugins") {
      this.ui = ui2;
      this.tab = tab;
      this.kit = currentKit(dialog);
      this.scroll = h("div", { className: this.kit.scroll, style: "flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:var(--cds-pad-lg,16px);scrollbar-gutter:stable" });
    }
    state;
    updates = null;
    kit;
    scroll;
    expanded = /* @__PURE__ */ new Set();
    query = "";
    pr = { open: false, input: "", busy: false, info: null, error: "" };
    icons = { data: null, key: "", loading: "", error: "" };
    timer = 0;
    async start() {
      const [s, u] = await Promise.all([this.ui("get"), this.ui("updates")]);
      if (!s) {
        this.scroll.replaceChildren(h("p", {}, "Claudia Settings could not load. See the logs."));
        return;
      }
      this.state = s;
      this.updates = u;
      this.render();
    }
    onEvent(event, payload) {
      if (!this.state) return;
      if (event === "changed") {
        this.state.settings = payload;
        const a = document.activeElement;
        if (a && this.scroll.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox") return;
        this.render();
      } else if (event === "updates") {
        this.updates = payload;
        const a = document.activeElement;
        if (a && this.scroll.contains(a) && a.tagName === "INPUT" && a.type === "text") return;
        this.render();
      }
    }
    dispose() {
      clearTimeout(this.timer);
      this.closeMenu();
    }
    // ---- A dropdown like Claude's model selector ----
    // A native <select> opens an OS popup that ignores the theme. This is Claude's own menu markup
    // (copied into the kit) under a button, so it follows the theme and looks like the model selector.
    closeMenu = () => {
    };
    dropdown(options, value, onChange, opts = {}) {
      const current = options.find((o) => o.value === value)?.label ?? value;
      const chevron = '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>';
      const check = '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>';
      const field = fromHtml(this.kit.inputHtml);
      const trigger = h("button", { type: "button", className: `${field.className} claudia-select`, disabled: !!opts.disabled, "aria-haspopup": "menu", "aria-expanded": "false" });
      if (field.hasAttribute("data-cds")) trigger.setAttribute("data-cds", field.getAttribute("data-cds"));
      trigger.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>${chevron}`;
      trigger.firstElementChild.textContent = current;
      const open = () => {
        this.closeMenu();
        const items = [];
        const scroll = h("div", { className: this.kit.menuScroll, role: "group" });
        for (const o of options) {
          const item = h("div", { className: this.kit.menuItem, role: "menuitemradio", "aria-checked": String(o.value === value), tabindex: "-1" });
          item.innerHTML = `<span style="flex:1;min-width:0"></span><span style="display:flex;width:16px;margin-inline-start:12px;color:var(--cds-fill-accent)">${o.value === value ? check : ""}</span>`;
          item.firstElementChild.textContent = o.label;
          item.addEventListener("mouseenter", () => highlight(item));
          item.addEventListener("click", () => (close(), o.value !== value && onChange(o.value)));
          items.push(item);
          scroll.append(item);
        }
        const menu = h("div", { className: this.kit.menu, role: "menu", "data-claudia-menu": "", tabindex: "-1" }, scroll);
        const highlight = (item) => {
          for (const i of items) i.toggleAttribute("data-highlighted", i === item);
          item?.scrollIntoView({ block: "nearest" });
        };
        const rect = trigger.getBoundingClientRect();
        menu.style.minWidth = `${Math.round(rect.width)}px`;
        menu.style.maxHeight = `${Math.max(120, window.innerHeight - rect.bottom - 16)}px`;
        menu.style.left = `${Math.round(rect.left)}px`;
        menu.style.top = `${Math.round(rect.bottom + 4)}px`;
        (dialogEl() ?? document.body).append(menu);
        trigger.setAttribute("aria-expanded", "true");
        highlight(items[Math.max(0, options.findIndex((o) => o.value === value))]);
        const onDown = (e) => {
          if (!menu.contains(e.target) && !trigger.contains(e.target)) close();
        };
        const onKey = (e) => {
          const at = items.findIndex((i) => i.hasAttribute("data-highlighted"));
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
            trigger.focus();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            highlight(items[Math.min(items.length - 1, at + 1)]);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            highlight(items[Math.max(0, at - 1)]);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            items[Math.max(0, at)]?.click();
          } else if (e.key === "Tab") close();
        };
        const onScroll = (e) => !menu.contains(e.target) && close();
        const close = () => {
          document.removeEventListener("pointerdown", onDown, true);
          document.removeEventListener("keydown", onKey, true);
          document.removeEventListener("scroll", onScroll, true);
          window.removeEventListener("resize", close);
          menu.remove();
          trigger.setAttribute("aria-expanded", "false");
          this.closeMenu = () => {
          };
        };
        document.addEventListener("pointerdown", onDown, true);
        document.addEventListener("keydown", onKey, true);
        document.addEventListener("scroll", onScroll, true);
        window.addEventListener("resize", close);
        this.closeMenu = close;
      };
      trigger.addEventListener("click", () => trigger.getAttribute("aria-expanded") === "true" ? this.closeMenu() : open());
      return trigger;
    }
    // ---- Claude's parts ----
    group(title, ...children) {
      const k = this.kit;
      const section = h("section", { className: k.titled, "data-settings-section-titled": "" });
      section.append(fromHtml(k.groupHeader, { title }), h("div", { className: k.groupBody }, children));
      return section;
    }
    row(title, desc, control, opts = {}) {
      const k = this.kit;
      const text = h(
        "div",
        { className: k.text, "data-settings-text": "" },
        h("div", { className: k.titleWrap }, h("span", { className: k.titleSpan }, title)),
        desc ? h("div", { className: k.desc, "data-settings-desc": "" }, desc) : null,
        opts.note ? h("div", { className: "claudia-note" }, opts.note) : null
      );
      const ctl = h("div", { className: k.control, "data-settings-control": "" }, control);
      const row = h("div", { className: k.row, role: "group", "data-settings-row": "", "data-settings-item": "" });
      if (opts.wide) {
        row.style.flexDirection = "column";
        row.style.alignItems = "stretch";
        ctl.style.display = "block";
        ctl.style.width = "100%";
      }
      row.append(text, ctl);
      return row;
    }
    toggle(checked, onChange, label) {
      const el = fromHtml(this.kit.switchHtml);
      let on = checked;
      const paint = () => {
        for (const n of [el, ...el.querySelectorAll("span")]) {
          n.toggleAttribute("data-checked", on);
          n.toggleAttribute("data-unchecked", !on);
        }
        el.setAttribute("aria-checked", String(on));
      };
      el.setAttribute("aria-label", label);
      el.setAttribute("tabindex", "0");
      paint();
      const flip = () => {
        on = !on;
        paint();
        onChange(on);
      };
      el.addEventListener("click", flip);
      el.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          flip();
        }
      });
      return el;
    }
    button(label, onclick, opts = {}) {
      const b = fromHtml(this.kit.buttonHtml, { label });
      if (opts.title) b.title = opts.title;
      if (opts.disabled) {
        b.disabled = true;
        b.setAttribute("data-disabled", "");
      }
      b.addEventListener("click", (e) => {
        e.preventDefault();
        if (!opts.disabled) onclick();
      });
      return b;
    }
    /** Claude's text input, as an <input>, <select> or <textarea>. */
    field(tag, props = {}) {
      const base = fromHtml(this.kit.inputHtml);
      const el = h(tag, props);
      el.className = base.className;
      for (const a of ["data-cds"]) if (base.hasAttribute(a)) el.setAttribute(a, base.getAttribute(a));
      return el;
    }
    // ---- Controls for plugin settings ----
    control(meta, key, s, value) {
      const set = (v) => void this.ui("set-plugin", meta.id, key, v);
      switch (s.type) {
        case "boolean":
          return this.toggle(value, set, s.label);
        case "number": {
          const el = this.field("input", { type: "number", value: String(value), min: s.min, max: s.max, step: s.step ?? 1, onchange: (e) => set(Number(e.target.value)) });
          el.style.width = "8rem";
          return el;
        }
        case "text":
          return this.field("input", { type: "text", value: String(value), placeholder: s.placeholder ?? "", maxLength: s.maxLength ?? 1e4, onchange: (e) => set(e.target.value) });
        case "textarea":
          return this.field("textarea", { value: String(value), placeholder: s.placeholder ?? "", spellcheck: false, className: "claudia-area", onchange: (e) => set(e.target.value) });
        case "color":
          return h("input", { type: "color", value: String(value), onchange: (e) => set(e.target.value) });
        case "select": {
          const options = s.dynamicOptions === "themes" ? [{ value: "none", label: "None (Claude default)" }, ...this.state.themes.map((t) => ({ value: t.id, label: t.name + (t.source === "user" ? " (yours)" : "") }))] : s.options;
          return this.dropdown(options, String(value), set);
        }
        case "file": {
          const input = this.field("input", { type: "text", value: String(value), placeholder: "No file chosen", onchange: (e) => set(e.target.value) });
          return h("div", { className: "claudia-controls" }, input, this.button("Browse…", async () => {
            const file = await this.ui("pick-file", s.accept ?? []);
            if (file) set(file);
          }));
        }
      }
    }
    // ---- Groups ----
    pluginsGroup() {
      const rows = [];
      const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
      const matches = (meta) => {
        const hay = [meta.pluginName, meta.description, ...Object.values(meta.settings).flatMap((x) => [x.label, x.description ?? ""])].join(" ").toLowerCase();
        return words.every((w) => hay.includes(w));
      };
      const search = this.field("input", {
        type: "search",
        value: this.query,
        placeholder: "Search plugins",
        "aria-label": "Search plugins",
        "data-claudia-search": "",
        oninput: (e) => {
          this.query = e.target.value;
          this.render();
          const el = this.scroll.querySelector("[data-claudia-search]");
          el?.focus();
          el?.setSelectionRange(el.value.length, el.value.length);
        }
      });
      rows.push(this.row("Search", null, search));
      if (!words.length && !this.state.metas.some((m) => m.source === "user")) {
        rows.push(this.row("Your own plugins", "Plugins you add yourself live in a folder. Once it has one, a Your plugins tab shows up here.", this.button("Open plugins folder", () => void this.ui("action", "open-plugins-folder"))));
      }
      for (const meta of this.state.metas) {
        if (meta.source === "user" || words.length && !matches(meta)) continue;
        rows.push(...this.pluginRows(meta));
      }
      if (words.length && rows.length === 1) rows.push(h("p", { className: "claudia-note" }, "No plugin matches that."));
      return this.group("Claudia plugins", ...rows);
    }
    /** A plugin's row (switch, settings button) and, when open, its settings. */
    pluginRows(meta, opts = {}) {
      const rows = [];
      const cfg = pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins[meta.id]);
      const keys = Object.keys(meta.settings).filter((k) => !meta.settings[k].hidden);
      const open = this.expanded.has(meta.id);
      const more = keys.length ? this.button(open ? "Hide settings" : `Settings (${keys.length})`, () => {
        if (open) this.expanded.delete(meta.id);
        else this.expanded.add(meta.id);
        this.render();
      }) : null;
      rows.push(
        this.row(meta.pluginName, meta.description, h("div", { className: "claudia-controls" }, more, this.toggle(cfg.enabled, (v) => void this.ui("set-plugin", meta.id, "enabled", v), `Turn ${meta.pluginName} on or off`)), { note: [opts.note, meta.note].filter(Boolean).join(" · ") || void 0 })
      );
      if (open) {
        rows.push(
          h("div", { className: "claudia-sub" }, keys.map((k) => {
            const s = meta.settings[k];
            return this.row(s.label, s.description ?? null, this.control(meta, k, s, cfg[k]), { wide: s.type === "textarea" });
          }))
        );
      }
      return rows;
    }
    userPluginsGroup() {
      const user = this.state.metas.filter((m) => m.source === "user");
      const { folder, problems } = this.state.userPlugins;
      const a = (label, name) => this.button(label, () => void this.ui("action", name));
      return this.group(
        "Your plugins",
        this.state.info.safeMode ? h("div", { className: "claudia-banner" }, "Running without plugins (safe mode). Restart Claudia to turn them back on.") : null,
        h(
          "p",
          { className: "claudia-note", style: "padding-block:8px" },
          "Plugins you add yourself, each in its own folder in the plugins folder, with a plugin.json and an index.js. They run inside the Claude page with the same access as Claudia's own plugins, so only add plugins you trust. A new plugin starts turned off."
        ),
        ...user.flatMap((meta) => this.pluginRows(meta, { note: [meta.version && `v${meta.version}`, meta.author && `by ${meta.author}`, meta.id.replace(/^user:/, "") + "/"].filter(Boolean).join(" · ") })),
        !user.length && !problems.length ? h("p", { className: "claudia-note" }, "No plugins in the folder yet.") : null,
        ...problems.map((p) => this.row(p.folder, h("span", { className: "claudia-warn" }, `Not loaded: ${p.error}.`), null)),
        this.row("Plugins folder", folder, h("div", { className: "claudia-controls" }, a("Open folder", "open-plugins-folder"), a("Reload plugins", "reload-user-plugins")), { note: "Reload plugins reads the folder again and reloads Claude." })
      );
    }
    themesGroup() {
      const meta = this.state.metas.find((m) => m.id === "Themes");
      const cfg = meta && pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins.Themes);
      const current = cfg?.enabled ? String(cfg.theme) : "none";
      const pick = async (id) => {
        await this.ui("set-plugin", "Themes", "theme", id);
        if (id !== "none" && !cfg?.enabled) await this.ui("set-plugin", "Themes", "enabled", true);
      };
      const tile = (id, name, desc, swatches) => h(
        "button",
        { type: "button", role: "radio", "aria-checked": String(id === current), className: "claudia-tile", onclick: () => void pick(id) },
        h("div", { className: "claudia-swatches" }, (swatches.length ? swatches : ["#faf9f5", "#f0eee6", "#1f1e1d", "#c96442"]).map((c) => {
          const i = h("i");
          i.style.background = c;
          return i;
        })),
        h("b", {}, name),
        h("small", {}, desc)
      );
      return this.group(
        "Themes",
        h("div", { className: "claudia-grid", role: "radiogroup", "aria-label": "Theme" }, tile("none", "Claude default", "No theme", []), this.state.themes.map((t) => tile(t.id, t.name, t.description || (t.source === "user" ? "Your theme" : ""), t.swatches))),
        this.row("Your own themes", "Drop .json theme files into the themes folder. They show up here after you reopen Settings.", this.button("Open themes folder", () => void this.ui("action", "open-themes-folder")))
      );
    }
    async loadIcons(appearance, force = false) {
      const ic = this.icons;
      if (!force && (ic.key === appearance || ic.loading === appearance)) return;
      ic.loading = appearance;
      const data = await this.ui("app-icon", "tiles", appearance);
      ic.loading = "";
      ic.data = data;
      ic.key = appearance;
      this.render();
    }
    appIconGroup() {
      const meta = this.state.metas.find((m) => m.id === "AppIcon");
      if (!meta) return null;
      const cfg = pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins.AppIcon);
      const appearance = String(cfg.appearance);
      const selected = cfg.enabled ? String(cfg.icon) : "claudia";
      const ic = this.icons;
      if (ic.key !== appearance) void this.loadIcons(appearance);
      const data = ic.key === appearance ? ic.data : null;
      const set = (key, value) => this.ui("set-plugin", "AppIcon", key, value);
      const pick = async (id) => {
        await set("icon", id);
        if (!cfg.enabled) await set("enabled", true);
      };
      const upload = async () => {
        const r = await this.ui("app-icon", "import");
        ic.error = IMPORT_ERRORS[r] ?? "";
        await this.loadIcons(appearance, true);
      };
      const remove = async () => {
        if (!confirm("Remove your picture? Claudia goes back to its own icon if you were using it.")) return;
        const ok = await this.ui("app-icon", "remove");
        ic.error = ok ? "" : "Couldn't remove your picture. See the logs.";
        await this.loadIcons(appearance, true);
      };
      const tile = (id, label, detail, src, onMenu) => h(
        "button",
        { type: "button", role: "radio", "aria-checked": String(selected === id), className: "claudia-tile", onclick: () => void pick(id), oncontextmenu: onMenu && ((e) => (e.preventDefault(), onMenu())) },
        h("img", { src, alt: "" }),
        h("b", {}, label),
        h("small", {}, detail)
      );
      const grid = data ? h(
        "div",
        { className: "claudia-grid", role: "radiogroup", "aria-label": "App icon" },
        data.tiles.map((t) => tile(t.id, t.label, t.detail, this.assetSrc(t.src))),
        data.custom && tile("custom", "Your picture", "Right-click to remove", data.custom, () => void remove()),
        h("button", { type: "button", className: "claudia-tile add", onclick: () => void upload() }, h("span", { className: "plus" }, "+"), h("b", {}, data.custom ? "Another picture…" : "Your picture…"), h("small", {}, "PNG or JPEG, square works best"))
      ) : h("p", { className: "claudia-note" }, "Loading…");
      const light = this.dropdown([{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }], String(appearance), (v) => void set("appearance", v));
      return this.group(
        "App icon",
        grid,
        ic.error ? h("p", { className: "claudia-warn" }, ic.error) : null,
        this.row("Light or dark", "System follows your taskbar, and switches when it does.", light),
        this.row("In the tray too", "Shows it instead of Claude's tray icon. Claude's own icon keeps Claude's.", this.toggle(cfg.tray === true, (v) => void set("tray", v), "Use it in the tray too")),
        this.row("Use the App Icon plugin", "Off: Claudia's own icon, and Claude's tray icon.", this.toggle(cfg.enabled, (v) => void set("enabled", v), "Use the App Icon plugin")),
        this.state.info.platform === "win32" ? h("p", { className: "claudia-note" }, "Pinned and Start menu shortcuts follow a few seconds later. If a pinned Claudia keeps its old icon, unpin it and pin it again.") : null
      );
    }
    /** Built-in tiles name files in Claudia's app folder; the page reaches them over claudia://. */
    assetSrc(src) {
      if (/^(data:|https?:|claudia:)/.test(src)) return src;
      return (window.__claudiaRuntime?.data.assetBase ?? "") + src.replace(/^assets\//, "").split("/").map(encodeURIComponent).join("/");
    }
    ago(t) {
      if (!t) return "";
      const m = Math.round((Date.now() - t) / 6e4);
      return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
    }
    buildLine(b, builtin) {
      if (!b) return `v${builtin}, the installed copy`;
      return b.label + (b.title ? ` · ${b.title}` : "") + (b.author ? ` (by ${b.author})` : "");
    }
    async lookupPr() {
      const pr = this.pr;
      const n = Number(pr.input.replace(/^#/, "").trim());
      pr.info = null;
      pr.error = "";
      if (!Number.isInteger(n) || n <= 0) {
        pr.error = "Type a pull request number, like 12.";
        return this.render();
      }
      pr.busy = true;
      this.render();
      const r = await this.ui("update", "lookup-pr", n);
      pr.busy = false;
      if (r && typeof r === "object" && "error" in r) pr.error = String(r.error);
      else pr.info = r;
      this.render();
    }
    pullCard(p) {
      return h(
        "div",
        { className: "claudia-pull" },
        h("b", {}, `#${p.number} ${p.title}`),
        h("div", { className: "claudia-note" }, `by ${p.author} · ${p.state} · ${p.sha.slice(0, 7)}`, p.url && " · ", p.url && h("a", { href: p.url, target: "_blank" }, "view on GitHub")),
        h("p", { className: "claudia-warn" }, p.problem || "This runs the code from this pull request inside your Claude window, with full access to the page. Only switch to pull requests you trust."),
        h("div", { style: "margin-top:8px" }, this.button(`Switch to PR #${p.number}`, () => {
          this.pr.open = false;
          this.pr.info = null;
          void this.ui("update", "switch", { channel: "pr", pr: p.number, sha: p.sha });
        }, { disabled: !p.installable }))
      );
    }
    updatesGroup() {
      const u = this.updates;
      if (!u) return this.group("Updates", h("p", { className: "claudia-note" }, "Loading…"));
      const sel = u.settings;
      const busy = u.phase !== "idle";
      const recentRevert = u.reverted && Date.now() - u.reverted.at < 7 * 864e5;
      const pr = this.pr;
      const shown = sel.channel === "pr" || pr.open ? "pr" : sel.channel;
      const channel = this.dropdown(
        [{ value: "stable", label: "Stable" }, { value: "main", label: "Latest main" }, { value: "pr", label: "Pull request" }],
        shown,
        (v) => {
          const ch = v;
          if (ch === "pr") {
            pr.open = true;
            if (!pr.input && sel.pr) pr.input = String(sel.pr);
            this.render();
          } else {
            pr.open = false;
            void this.ui("update", "switch", { channel: ch });
          }
        },
        { disabled: !u.supported || busy }
      );
      const prField = (sel.channel === "pr" || pr.open) && h(
        "div",
        { style: "padding-block:8px" },
        h(
          "div",
          { className: "claudia-controls" },
          this.field("input", { type: "text", value: pr.input, placeholder: "Pull request number, like 12", disabled: !u.supported, oninput: (e) => pr.input = e.target.value, onkeydown: (e) => e.key === "Enter" && void this.lookupPr() }),
          this.button(pr.busy ? "Looking…" : "Look up", () => void this.lookupPr(), { disabled: pr.busy || !u.supported })
        ),
        pr.error ? h("p", { className: "claudia-warn" }, pr.error) : null,
        pr.info ? this.pullCard(pr.info) : null
      );
      const status = h(
        "div",
        { className: "claudia-controls", style: "padding-block:8px" },
        u.phase === "downloading" ? h("progress", { max: 1, value: u.progress }) : null,
        h("span", { className: u.error ? "claudia-warn" : "claudia-note" }, u.phase === "checking" ? "Checking…" : u.message || "Not checked yet.", u.lastCheck > 0 && u.phase === "idle" ? ` · checked ${this.ago(u.lastCheck)}` : "")
      );
      return this.group(
        "Updates",
        !u.supported ? h("div", { className: "claudia-banner" }, u.message) : null,
        recentRevert ? h("div", { className: "claudia-banner" }, `${u.reverted.label} couldn't start, so Claudia went back to the version before it (${new Date(u.reverted.at).toLocaleString()}). It won't be installed again by itself.`) : null,
        this.row(
          "Running now",
          this.buildLine(u.running, u.builtinVersion) + (u.pendingRestart ? ` — next start: ${this.buildLine(u.next, u.builtinVersion)}` : ""),
          h(
            "div",
            { className: "claudia-controls" },
            sel.channel !== "stable" && u.supported ? this.button("Back to stable", () => {
              pr.open = false;
              void this.ui("update", "switch", { channel: "stable" });
            }, { disabled: busy }) : null,
            u.pendingRestart ? this.button("Restart now", () => void this.ui("update", "restart")) : null
          )
        ),
        this.row("Channel", "Stable is releases published on GitHub (recommended). Latest main is everything merged, as soon as it lands.", channel),
        prField || null,
        this.row("Download updates by themselves", "Off: Claudia only tells you when there's one. Claudia checks GitHub when it starts and every 6 hours, and updates only replace Claudia's own files, never Claude.", this.toggle(sel.auto, (v) => void this.ui("update", "auto", v), "Download updates by themselves")),
        status,
        this.row("Check for updates", null, h(
          "div",
          { className: "claudia-controls" },
          this.button("Check now", () => void this.ui("update", "check"), { disabled: busy }),
          u.available && u.supported && !u.needsApproval ? this.button(`Download ${u.available.label}`, () => void this.ui("update", "install"), { disabled: busy }) : null,
          u.available && u.supported && u.needsApproval && u.available.url ? h("a", { href: `${u.available.url}/commits`, target: "_blank", className: "claudia-note" }, "See the new commits") : null,
          u.available && u.supported && u.needsApproval ? this.button(`Approve and download ${u.available.label}`, () => void this.ui("update", "approve", u.available.sha), { disabled: busy }) : null
        ))
      );
    }
    aboutGroup() {
      const i = this.state.info;
      const fs = i.lastFailSafe;
      const a = (label, name) => this.button(label, () => void this.ui("action", name));
      return this.group(
        "About Claudia",
        this.state.info.safeMode ? h("div", { className: "claudia-banner" }, "Running without plugins (safe mode). Restart Claudia to turn them back on.") : null,
        fs && Date.now() - fs.at < 3 * 864e5 ? h("div", { className: "claudia-banner" }, `Last time Claudia stepped aside and opened plain Claude (${new Date(fs.at).toLocaleString()}): ${fs.detail}`) : null,
        this.row("Open claude:// links in Claudia", "Off gives links back to the official Claude app.", this.toggle(this.state.settings.loader.ownClaudeLinks, async (v) => {
          if (!await this.ui("set-loader", "ownClaudeLinks", v)) alert("Could not change the link handler. See the logs.");
        }, "Open claude:// links in Claudia")),
        this.row("Reload Claude", null, a("Reload", "reload-pages")),
        this.row("Restart Claudia", null, h("div", { className: "claudia-controls" }, a("Restart", "restart"), a("Restart without plugins", "restart-safe"))),
        this.row("Official Claude", "Opens the official app, which updates Claude itself.", a("Open official Claude", "open-official")),
        this.row("Files", null, h("div", { className: "claudia-controls" }, a("Open logs", "open-logs"), a("Open Claudia folder", "open-home"))),
        h("dl", {}, h("dt", {}, "Claudia"), h("dd", {}, i.claudiaVersion), h("dt", {}, "Claude"), h("dd", {}, `${i.claudeVersion} (${i.claudeKind})`), h("dt", {}, "Claude folder"), h("dd", {}, i.claudePath), h("dt", {}, "Electron"), h("dd", {}, i.electron), h("dt", {}, "Claudia folder"), h("dd", {}, i.home)),
        h("p", { className: "claudia-note" }, "Claudia is GPL-3.0 and is based on Slick by 3kh0 (github.com/3kh0/slick).")
      );
    }
    render() {
      if (!this.state) return;
      const top = this.scroll.scrollTop;
      const t = this.tab;
      const groups = [];
      if (t === "plugins" || t === "all") groups.push(this.pluginsGroup());
      if (t === "user-plugins" || t === "all") groups.push(this.userPluginsGroup());
      if (t === "themes" || t === "all") groups.push(this.themesGroup(), this.appIconGroup());
      if (t === "updates" || t === "all") groups.push(this.updatesGroup(), this.aboutGroup());
      const list = h("section", { className: this.kit.outer }, ...groups);
      this.scroll.replaceChildren(list);
      this.scroll.scrollTop = top;
    }
  };
  var sheet = null;
  function ensureStyle() {
    if (sheet) return;
    sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE5);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  var active = null;
  var ui = null;
  function installSettingsPane(call) {
    ui = call;
  }
  function paneEvent(event, payload) {
    if (event === "open") void openClaudiaSettings();
    else active?.pane.onEvent(event, payload);
  }
  var NAV2 = 'nav[data-perf-region="settings_nav"]';
  var PANEL = '[data-perf-region="settings_panel"]';
  var dialogEl = () => document.querySelector('[data-perf-overlay="settings_modal"]');
  var sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(get, ms) {
    for (let t = 0; t < ms; t += 50) {
      const v = get();
      if (v) return v;
      await sleep2(50);
    }
    return get();
  }
  async function ensureClaudeDialog() {
    let d = dialogEl();
    if (d) return d;
    const key = { key: ",", code: "Comma", ctrlKey: true, bubbles: true, cancelable: true };
    document.dispatchEvent(new KeyboardEvent("keydown", key));
    d = await waitFor(dialogEl, 1200);
    if (d) return d;
    const mac = /Mac/.test(navigator.platform);
    window.dispatchEvent(new KeyboardEvent("keydown", { ...key, ctrlKey: !mac, metaKey: mac }));
    d = await waitFor(dialogEl, 600);
    if (d) return d;
    const trigger = document.querySelector('[data-testid="user-menu-button"]');
    if (!trigger) return null;
    press(trigger);
    const item = await waitFor(() => document.querySelector('[role="menu"][data-account-menu] [data-testid="user-menu-settings"]'), 1500);
    if (item) press(item);
    return waitFor(dialogEl, 1500);
  }
  async function openClaudiaSettings(tabId) {
    const tab = asTab(tabId);
    if (!ui) return;
    if (active) {
      active.close();
      active = null;
    }
    ensureStyle();
    const dialog = await ensureClaudeDialog();
    const nav = dialog?.querySelector(NAV2);
    const panel = dialog?.querySelector(PANEL);
    if (dialog && nav && panel) return showInDialog(dialog, nav, panel, tab);
    showOverlay();
  }
  function showInDialog(dialog, nav, panel, tab) {
    const pane = new Pane(ui, dialog, tab);
    const container = h("div", { [MARK2]: "", className: "flex min-h-0 flex-1 flex-col", style: "display:flex;flex-direction:column;flex:1 1 auto;min-height:0" }, pane.scroll);
    const hidden = [];
    for (const c of [...panel.children]) {
      c.setAttribute(HIDDEN, "");
      hidden.push(c);
    }
    panel.append(container);
    const mine = nav.querySelector(`[data-claudia-entry="settings-nav"] button[data-claudia-tab="${tab}"]`);
    const was = nav.querySelector('[aria-current="page"]');
    const mineClass = mine?.getAttribute("class") ?? "";
    const wasClass = was?.getAttribute("class") ?? "";
    if (was && mine && was !== mine) {
      was.removeAttribute("aria-current");
      was.setAttribute("class", mineClass);
      mine.setAttribute("class", wasClass);
    }
    mine?.setAttribute("aria-current", "page");
    const ac = new AbortController();
    let closed = false;
    const close = (clicked) => {
      if (closed) return;
      closed = true;
      ac.abort();
      pane.dispose();
      container.remove();
      for (const c of hidden) c.removeAttribute(HIDDEN);
      mine?.removeAttribute("aria-current");
      mine?.setAttribute("class", mineClass);
      if (was && (!clicked || clicked === was)) {
        was.setAttribute("class", wasClass);
        was.setAttribute("aria-current", "page");
      } else if (was) {
        was.setAttribute("class", mineClass);
      }
      if (active?.pane === pane) active = null;
    };
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b && b !== mine && !b.closest('[data-claudia-entry="settings-nav"]')) close(b);
    }, { capture: true, signal: ac.signal });
    new MutationObserver(() => {
      if (!dialog.isConnected) close();
    }).observe(document.body, { childList: true, subtree: true });
    const keep = new MutationObserver(() => {
      if (closed) return;
      for (const b of nav.querySelectorAll('[aria-current="page"]')) if (b !== mine) b.removeAttribute("aria-current");
      if (mine && !mine.hasAttribute("aria-current")) mine.setAttribute("aria-current", "page");
    });
    keep.observe(nav, { attributes: true, attributeFilter: ["aria-current"], subtree: true });
    ac.signal.addEventListener("abort", () => keep.disconnect());
    active = { pane, close };
    void pane.start();
  }
  function showOverlay() {
    const pane = new Pane(ui, null, "all");
    const close = () => {
      pane.dispose();
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      if (active?.pane === pane) active = null;
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    const body = h("div", { [MARK2]: "", style: "flex:1;min-height:0;display:flex;flex-direction:column" }, pane.scroll);
    const overlay = h(
      "div",
      { "data-claudia-overlay": "", role: "presentation", onmousedown: (e) => e.target === overlay && close() },
      h("div", { role: "dialog", "aria-label": "Claudia Settings" }, h("header", {}, "Claudia Settings", h("button", { type: "button", "aria-label": "Close", onclick: close }, "✕")), body)
    );
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    active = { pane, close };
    void pane.start();
  }

  // src/renderer/userPlugins.ts
  var host2 = Object.freeze({ __esModule: true, ClaudiaPlugin, default: ClaudiaPlugin });
  function classFrom(factory) {
    const module = { exports: {} };
    factory(module, module.exports, (name) => {
      if (name === "claudia") return host2;
      throw new Error(`user plugins can only require('claudia'), not ${JSON.stringify(name)}`);
    });
    const mod = module.exports;
    const C = mod && typeof mod === "object" && "default" in mod ? mod.default : mod;
    if (typeof C !== "function" || typeof C.prototype?.start !== "function") {
      throw new Error("index.js has to export a plugin class (module.exports = class extends ClaudiaPlugin { start() {…} })");
    }
    return C;
  }
  function userPluginLoader(target, run) {
    const pending = /* @__PURE__ */ new Map();
    const loaded = /* @__PURE__ */ new Map();
    Object.defineProperty(target, "__claudiaUserDefine", {
      value: (id, factory) => {
        const p = typeof id === "string" ? pending.get(id) : void 0;
        if (!p || typeof factory !== "function") return;
        pending.delete(id);
        try {
          p.resolve(classFrom(factory));
        } catch (e) {
          p.reject(e);
        }
      },
      writable: false,
      configurable: false
    });
    return function load(id) {
      let promise = loaded.get(id);
      if (promise) return promise;
      promise = new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        run(id).then(
          () => {
            if (pending.get(id)?.resolve === resolve) {
              pending.delete(id);
              reject(new Error("index.js ran but didn't register a plugin"));
            }
          },
          (e) => {
            pending.delete(id);
            reject(e);
          }
        );
      });
      loaded.set(id, promise);
      promise.catch(() => loaded.delete(id));
      return promise;
    };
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
    const order = data.metas.map((m) => m.id).filter((id) => plugins[id] || metaById.get(id)?.source === "user");
    const loadUserPlugin = userPluginLoader(window, (id) => bridge.loadUserPlugin(id));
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
      for (const id of order) for (const sheet2 of running.get(id)?.sheets.values() ?? []) ours.add(sheet2);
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
            let sheet2 = r.sheets.get(key);
            if (!sheet2) {
              sheet2 = new CSSStyleSheet();
              sheet2.__claudia = id;
              r.sheets.set(key, sheet2);
            }
            sheet2.replaceSync(css);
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
      const builtin = plugins[id];
      const user = meta?.source === "user";
      if (!meta || !builtin && !user || running.has(id)) return;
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
        const Plugin = builtin ?? await loadUserPlugin(id);
        if (running.get(id) !== r) return;
        const instance = new Plugin(makeApi(r), config);
        r.instance = instance;
        await instance.start();
      } catch (e) {
        bridge.log("error", `[${id}] failed to start: ${fmt([e])}`);
        if (running.get(id) === r) await stopPlugin(id);
        if (user && !data.popout) showToast(`${meta.pluginName} (your plugin) didn't start: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300), { timeoutMs: 8e3 });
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
      } else if (message?.kind === "ui" && typeof message.event === "string") {
        paneEvent(message.event, message.payload);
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
    installSettingsPane((name, ...args) => bridge.ui(name, ...args));
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "," || e.code === "Comma") {
          if (e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey) {
            e.preventDefault();
            void openClaudiaSettings();
          }
        }
      },
      true
    );
    window.__claudiaRuntime = Object.freeze({
      version: data.claudiaVersion,
      data,
      plugins: () => [...running.keys()],
      readKit: () => readKit(document)
    });
    const go = () => {
      whenBody(() => installEntryPoints((tab) => void openClaudiaSettings(tab), { userPlugins: data.hasUserPlugins }));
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
