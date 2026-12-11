// Turns a Claudia theme (a small palette) into CSS for claude.ai's design
// tokens (--cds-*). Same idea as Slick's themeToCss, aimed at claude.ai.
//
// claude.ai derives almost every color from a few ramps: --cds-gray-* (fixed
// light→dark), --cds-neutral-* (background→text, flipped between light and dark
// mode) and --cds-role-accent-*. We rebuild those ramps from the palette and set
// the main semantic tokens directly, on every element that declares them, with
// !important, so the theme looks the same whether claude.ai is in light or dark mode.

export type Palette = {
  /** Main chat pane. */
  background: string;
  /** Sidebar and window frame. Defaults to a shade of background. */
  sidebar?: string;
  /** Raised things: cards, inputs, code blocks. */
  surface?: string;
  /** Menus, dialogs, tooltips. */
  popover?: string;
  text: string;
  /** Secondary text. */
  subtext?: string;
  /** Hints, placeholders, timestamps. */
  muted?: string;
  border?: string;
  /** Links, focus rings, selected things. */
  accent: string;
  /** Text on accent-colored fills. */
  onAccent?: string;
  /** The send button and Claude's spark. Defaults to accent. */
  brand?: string;
  onBrand?: string;
  /** Your own message bubbles. */
  userMessage?: string;
  danger?: string;
  success?: string;
  warning?: string;
  /** Text selection highlight. */
  selection?: string;
};

export type Theme = {
  name?: string;
  description?: string;
  author?: string;
  /** One palette for both modes... */
  palette?: Palette;
  /** ...or one per mode (the page's light/dark setting picks). */
  light?: { palette: Palette };
  dark?: { palette: Palette };
  fonts?: { sans?: string; serif?: string; mono?: string };
  /** Raw custom properties, set after the generated ones. */
  vars?: Record<string, string>;
  /** Extra CSS. */
  css?: string | string[];
};

type RGBA = [number, number, number, number];

export function parseColor(input: string): RGBA | null {
  const s = input.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1]!;
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => Number.parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number.parseFloat(m[4]) / 100 : Number.parseFloat(m[4]);
    return [Number(m[1]), Number(m[2]), Number(m[3]), a];
  }
  return null;
}

const clamp = (n: number, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => Math.round(clamp(n)).toString(16).padStart(2, '0');

export function toHex([r, g, b, a]: RGBA): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

/** t=0 → a, t=1 → b (sRGB, opaque). */
export function mix(a: string, b: string, t: number): string {
  const x = parseColor(a);
  const y = parseColor(b);
  if (!x || !y) return a;
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, 1]);
}

export function withAlpha(color: string, alpha: number): string {
  const c = parseColor(color);
  return c ? toHex([c[0], c[1], c[2], alpha]) : color;
}

export function luminance(color: string): number {
  const c = parseColor(color);
  if (!c) return 0;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

export const isDark = (color: string) => luminance(color) < 0.2;

/** Readable text color for a fill. */
export function onColor(fill: string, dark = '#111111', light = '#ffffff'): string {
  return contrast(fill, light) >= contrast(fill, dark) ? light : dark;
}

// claude.ai's gray steps and how far each is from white (0) to its darkest (1).
const GRAY: Record<number, string> = {
  0: '#ffffff', 10: '#fcfcfc', 20: '#f9f9f9', 30: '#f6f6f6', 40: '#f3f3f3', 50: '#efefef', 60: '#ececec', 70: '#e9e9e9',
  80: '#e6e6e6', 90: '#e3e3e3', 100: '#e0e0e0', 150: '#d1d1d1', 200: '#c2c2c2', 250: '#b3b3b3', 300: '#a4a4a4',
  350: '#959595', 400: '#878787', 450: '#797979', 500: '#6b6b6b', 550: '#5e5e5e', 600: '#515151', 650: '#444444',
  700: '#383838', 750: '#2c2c2c', 800: '#202020', 810: '#1e1e1e', 820: '#1c1c1c', 830: '#1a1a1a', 840: '#181818',
  850: '#151515', 860: '#131313', 870: '#111111', 880: '#0f0f0f', 890: '#0d0d0d', 900: '#0b0b0b',
};
const STEPS = Object.keys(GRAY).map(Number);
const stepT = (n: number) => (255 - parseColor(GRAY[n]!)![0]) / (255 - 11);

const ACCENT_STEPS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900];

/** Light tints below 450, the accent itself at 450, darker shades above. */
function accentRamp(accent: string): Record<number, string> {
  const out: Record<number, string> = {};
  for (const n of ACCENT_STEPS) {
    out[n] = n < 450 ? mix(accent, '#ffffff', ((450 - n) / 400) * 0.92) : n === 450 ? accent : mix(accent, '#000000', ((n - 450) / 450) * 0.8);
  }
  return out;
}

function roleRamp(name: string, color: string): string[] {
  const ramp = accentRamp(color);
  return ACCENT_STEPS.map((n) => `--cds-role-${name}-${n}: ${ramp[n]}`);
}

/** Every declaration for one palette. */
export function paletteVars(p: Palette): string[] {
  const dark = isDark(p.background);
  const bg = p.background;
  const fg = p.text;
  const sidebar = p.sidebar ?? (dark ? mix(bg, '#000000', 0.25) : mix(bg, fg, 0.035));
  const surface = p.surface ?? (dark ? mix(bg, fg, 0.06) : mix(bg, '#ffffff', 0.6));
  const popover = p.popover ?? (dark ? mix(bg, fg, 0.09) : '#ffffff');
  const subtext = p.subtext ?? mix(fg, bg, 0.28);
  const muted = p.muted ?? mix(fg, bg, 0.5);
  const border = p.border ?? withAlpha(fg, 0.12);
  // Accent text must stay readable on the background.
  let accentText = p.accent;
  for (let i = 0; i < 6 && contrast(accentText, bg) < 3.2; i++) accentText = mix(accentText, fg, 0.25);
  const brand = p.brand ?? p.accent;
  const out: string[] = [];

  // Ramps. neutral runs background → text in both modes; gray runs lightest → darkest.
  const [light, darkest] = dark ? [fg, bg] : [bg, fg];
  for (const n of STEPS) {
    const t = stepT(n);
    out.push(`--cds-neutral-${n}: ${mix(bg, fg, t)}`);
    out.push(`--cds-gray-${n}: ${mix(light, darkest, t)}`);
  }
  const ramp = accentRamp(p.accent);
  for (const n of ACCENT_STEPS) out.push(`--cds-role-accent-${n}: ${ramp[n]}`);
  out.push(`--cds-role-accent-fill: ${p.accent}`, `--cds-role-accent-fill-hover: ${mix(p.accent, dark ? '#ffffff' : '#000000', 0.12)}`);
  if (p.danger) out.push(...roleRamp('danger', p.danger));
  if (p.success) out.push(...roleRamp('success', p.success));
  if (p.warning) out.push(...roleRamp('warning', p.warning));

  // Ink at the alpha steps claude.ai uses.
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
    `--cds-fill-accent-hover: ${mix(p.accent, dark ? '#ffffff' : '#000000', 0.12)}`,
    `--cds-on-accent: ${p.onAccent ?? onColor(p.accent)}`,
    `--cds-fill-brand: ${brand}`,
    `--cds-fill-brand-hover: ${mix(brand, dark ? '#ffffff' : '#000000', 0.12)}`,
    `--cds-fill-brand-icon-only: ${brand}`,
    `--cds-on-brand: ${p.onBrand ?? onColor(brand)}`,
    `--cds-clay: ${brand}`,
    `--cds-clay-emphasized: ${brand}`,
    `--cds-tooltip-bg: ${fg}`,
    `--cds-tooltip-fg: ${bg}`,
    `color-scheme: ${dark ? 'dark' : 'light'}`,
  );
  if (p.userMessage) out.push(`--cds-bg-user-message: ${p.userMessage}`);
  if (p.danger) out.push(`--cds-text-danger: ${p.danger}`, `--cds-fill-danger: ${p.danger}`, `--cds-on-danger: ${onColor(p.danger)}`);
  if (p.success) out.push(`--cds-text-success: ${p.success}`, `--cds-fill-success: ${p.success}`, `--cds-on-success: ${onColor(p.success)}`);
  if (p.warning) out.push(`--cds-text-warning: ${p.warning}`, `--cds-fill-warning: ${p.warning}`, `--cds-on-warning: ${onColor(p.warning)}`);
  return out;
}

const CSS_VALUE = /^[^;{}<>]*$/;
const safeVar = (k: string, v: string) => /^--[\w-]+$/.test(k) && CSS_VALUE.test(v);

/** Which palette applies for the page's current mode. */
export function pickPalette(theme: Theme, mode: 'light' | 'dark'): Palette | null {
  const valid = (p: unknown): p is Palette =>
    !!p && typeof p === 'object' && typeof (p as Palette).background === 'string' && typeof (p as Palette).text === 'string' && typeof (p as Palette).accent === 'string';
  const byMode = theme[mode]?.palette;
  if (valid(byMode)) return byMode;
  if (valid(theme.palette)) return theme.palette;
  const other = theme[mode === 'light' ? 'dark' : 'light']?.palette;
  return valid(other) ? other : null;
}

/** Elements that (re)declare the color tokens. Component-level overrides (focus fills etc.) are left alone. */
export function tokenSelector(dark: boolean): string {
  const list = [':root', ':root[data-mode]', '.cds-root', '.cds-root[data-mode]', '[data-cds-theme]', '[data-code-theme-ground]'];
  // Always-dark regions stay dark under light themes.
  if (dark) list.push('.cds-dark-scope', '.cds-dark-scope[data-mode]');
  return list.join(',\n');
}

/**
 * Claude Code's view doesn't show the browser's selection. It makes ::selection transparent
 * inside the reply, draws its own bands behind the selected text (.epitaxy-selection-band-layer,
 * in `highlight` / #0041c6 / `selecteditem` blues) or, anchored, paints it with the CSS Custom
 * Highlight API. All of that gets the theme's selection color here. The highlight names are the
 * ones Claude 19.x registers; the Themes plugin also scans Claude's stylesheets for new ones.
 */
export const KNOWN_HIGHLIGHTS = [
  'epitaxy-reply-selection',
  'epitaxy-plan-selection',
  'epitaxy-reply-selection-recolor-builtin',
  'epitaxy-plan-selection-recolor-builtin',
  'epitaxy-reply-selection-own-color',
  'epitaxy-plan-selection-own-color',
  'epitaxy-reply-selection-own-color-dark',
  'epitaxy-plan-selection-own-color-dark',
  'epitaxy-reply-selection-text',
  'epitaxy-plan-selection-text',
  'epitaxy-reply-selection-text-recolor-builtin',
  'epitaxy-plan-selection-text-recolor-builtin',
];

export function highlightCss(selection: string, text: string, extra: readonly string[] = []): string {
  const names = [...new Set([...KNOWN_HIGHLIGHTS, ...extra.filter((n) => /^[\w-]+$/.test(n))])];
  // "-text" highlights only carry the text color, the others the background.
  const bg = names.filter((n) => !/-text(-|$)/.test(n)).map((n) => `::highlight(${n})`);
  const fg = names.filter((n) => /-text(-|$)/.test(n)).map((n) => `::highlight(${n})`);
  return (
    `${bg.join(', ')} { background-color: ${selection} !important; color: ${text} !important; }\n` +
    `${fg.join(', ')} { color: ${text} !important; }\n` +
    // The bands sit behind the text, so the theme's (translucent) color is drawn like a normal selection.
    `.epitaxy-selection-band-layer > div, [data-epitaxy-band] > div { background-color: ${selection} !important; }\n` +
    `[data-epitaxy-band] { opacity: 1 !important; }\n` +
    `[data-epitaxy-live-selection]::selection, [data-epitaxy-live-selection] ::selection { color: ${text} !important; }\n`
  );
}

export function compileTheme(theme: Theme, mode: 'light' | 'dark', extraHighlights: readonly string[] = []): string {
  const palette = pickPalette(theme, mode);
  const decls: string[] = palette ? paletteVars(palette) : [];
  const fonts = theme.fonts ?? {};
  const font = (v?: string) => (v && CSS_VALUE.test(v) ? v : null);
  if (font(fonts.sans)) decls.push(`--cds-font-sans: ${fonts.sans}`, `--font-anthropic-sans: ${fonts.sans}`, `--font-ui: ${fonts.sans}`);
  if (font(fonts.serif)) decls.push(`--cds-font-voice: ${fonts.serif}`, `--font-anthropic-serif: ${fonts.serif}`, `--font-claude-response: ${fonts.serif}`);
  if (font(fonts.mono)) decls.push(`--cds-font-mono: ${fonts.mono}`, `--font-anthropic-mono: ${fonts.mono}`, `--font-mono: ${fonts.mono}`);
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (typeof v === 'string' && safeVar(k, v)) decls.push(`${k}: ${v}`);

  const dark = palette ? isDark(palette.background) : mode === 'dark';
  let css = '';
  if (decls.length) css += `${tokenSelector(dark)} {\n${decls.map((d) => `  ${d} !important;`).join('\n')}\n}\n`;
  if (palette) {
    const sel = palette.selection ?? withAlpha(palette.accent, 0.3);
    css += `::selection { background: ${sel} !important; }\n`;
    css += highlightCss(sel, palette.text, extraHighlights);
    css += `html, body { background-color: ${palette.background} !important; }\n`;
  }
  const extra = Array.isArray(theme.css) ? theme.css.join('\n') : typeof theme.css === 'string' ? theme.css : '';
  if (extra) css += extra + '\n';
  return css;
}
