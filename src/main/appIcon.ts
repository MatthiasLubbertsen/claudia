// How Claudia shows up in the OS: its windows' icon and title, Claude's tray icon and (on
// Windows, through shortcuts.ts) the icon of shortcuts to Claudia.exe.
//
// Without the App Icon plugin, windows get Claudia's own icon in the taskbar's light or dark
// style and Claude's tray icon stays Claude's. The plugin picks another design, Claude's own
// icon or a picture of yours, and can put it in the tray too.
//
// Windows takes a running app's taskbar icon from its windows, Alt+Tab too. A pinned shortcut
// shows its own icon, which is why shortcuts.ts updates those.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import electron, { app, BrowserWindow, nativeImage, nativeTheme } from 'electron';
import { icoFromImage } from './ico.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { scheduleShortcutIcons } from './shortcuts.ts';

export type Appearance = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';
/** What the App Icon plugin picked. `icon` is a design id, 'claude' or 'custom'. */
export type IconChoice = { icon: string; appearance: Appearance; tray: boolean };
/** One of Claudia's designs (assets/brand/icons/icons.json, written by scripts/make-icon.mjs). */
export type Design = { id: string; label: string; light: string; dark: string; tray: string };
export type ImportResult = 'saved' | 'cancelled' | 'unreadable' | 'failed';

/** Without the plugin: Claudia's own icon, and Claude's tray icon left alone. */
export const DEFAULT_CHOICE: IconChoice = { icon: 'claudia', appearance: 'system', tray: false };
const CUSTOM_MAX = 1024;
const PREVIEW_SIZE = 128;

type AppIcon = {
  image: Electron.NativeImage;
  /** The same icon as an .ico (Windows). Images loaded from one stay crisp at every size. */
  ico: string | null;
};
/** What Claude's tray shows instead of its own icon: a design's tray style, or a picture. */
type TraySwap = { style: string } | { image: Electron.NativeImage };

// ---------------------------------------------------------------- pure helpers (tested)

export const themeFor = (appearance: Appearance, systemDark: boolean): Theme =>
  appearance === 'light' || appearance === 'dark' ? appearance : systemDark ? 'dark' : 'light';

/** Claude names its windows "Claude" and "Claude · <page>". Those get Claudia's name. */
export function renameTitle(title: string): string {
  if (title === 'Claude') return 'Claudia';
  if (title.startsWith('Claude · ')) return `Claudia${title.slice('Claude'.length)}`;
  return title;
}

/** Claude's own tray icon files (Windows and Linux; macOS's menu-bar template stays). */
export const isClaudeTrayFile = (file: string) =>
  /^(Tray-Win32(-Dark)?\.ico|TrayIconLinux(-Dark)?\.png)$/i.test(file.split(/[\\/]/).pop() ?? '');

/**
 * Which of Claudia's tray files stands in for Claude's `file`. "mono" follows Claude: its
 * -Dark file (for a dark taskbar) is a white spark, the other a black one.
 */
export function trayFileFor(style: string, file: string): string {
  if (style !== 'mono') return style;
  return /-Dark\.(ico|png)$/i.test(file) ? 'tray-white' : 'tray-black';
}

export function readDesigns(json: string): Design[] {
  try {
    const list = JSON.parse(json);
    if (!Array.isArray(list)) return [];
    const name = (v: unknown) => typeof v === 'string' && /^[\w-]+$/.test(v);
    return list.filter((d) => d && name(d.id) && typeof d.label === 'string' && name(d.light) && name(d.dark) && name(d.tray));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- state

let appDir = '';
let claudeAsar = '';
let claudeExe = '';
let designs: Design[] = [];
let choice: IconChoice = DEFAULT_CHOICE;
/** What Claudia's windows show; null until the first window needs it. */
let current: AppIcon | null = null;
let traySwap: TraySwap | null = null;
/** Windows whose icon Claudia sets, with their real setIcon. Claude setting one ends that. */
const managed = new WeakMap<Electron.BrowserWindow, (icon: Electron.NativeImage | string) => void>();

const iconsDir = () => path.join(paths.home, 'icons');
const customFile = () => path.join(iconsDir(), 'custom.png');
const loaded = new Map<string, AppIcon | null>();

function systemDark(): boolean {
  // Claude sets nativeTheme.themeSource to its own theme; the taskbar follows Windows' own setting.
  if (process.platform === 'win32') return nativeTheme.shouldUseDarkColorsForSystemIntegratedUI;
  return nativeTheme.shouldUseDarkColors;
}

/** One of Claudia's icon files (assets/brand/icons/<name>.ico or .png). */
function builtin(name: string): AppIcon | null {
  if (loaded.has(name)) return loaded.get(name)!;
  const dir = path.join(appDir, 'assets', 'brand', 'icons');
  const ico = path.join(dir, `${name}.ico`);
  let icon: AppIcon | null = null;
  try {
    const file = process.platform === 'win32' && fs.existsSync(ico) ? ico : path.join(dir, `${name}.png`);
    const image = nativeImage.createFromPath(file);
    if (!image.isEmpty()) icon = { image, ico: file === ico ? ico : null };
    else log.warn(`icon ${name} is missing or empty`);
  } catch (e) {
    log.warn(`could not load icon ${name}:`, e);
  }
  loaded.set(name, icon);
  return icon;
}

/** An icon from a picture. On Windows it's also written as an .ico, named after its contents. */
function iconFromImage(image: Electron.NativeImage, name: string): AppIcon | null {
  if (image.isEmpty()) return null;
  if (process.platform !== 'win32') return { image, ico: null };
  try {
    const data = icoFromImage(image);
    const hash = crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
    const file = path.join(iconsDir(), `${name}-${hash}.ico`);
    if (!fs.existsSync(file)) {
      fs.mkdirSync(iconsDir(), { recursive: true });
      for (const old of fs.readdirSync(iconsDir())) if (old.startsWith(`${name}-`) && old.endsWith('.ico')) fs.rmSync(path.join(iconsDir(), old), { force: true });
      fs.writeFileSync(file, data);
    }
    const fromIco = nativeImage.createFromPath(file);
    return { image: fromIco.isEmpty() ? image : fromIco, ico: fromIco.isEmpty() ? null : file };
  } catch (e) {
    log.warn(`could not write ${name}.ico:`, e);
    return { image, ico: null };
  }
}

// ---------------------------------------------------------------- Claude's own icon

let claudeImage: Electron.NativeImage | null | undefined;
let claudeLoading = false;

/** Claude's icon from the installed Claude's app.asar, so Claudia never ships Anthropic's logo. */
function claudeFromAsar(): Electron.NativeImage | null {
  try {
    const dir = path.join(claudeAsar, '.vite', 'renderer', 'about_window', 'assets');
    const name = fs.readdirSync(dir).find((f) => /^icon(-[\w-]+)?\.png$/i.test(f));
    if (!name) return null;
    const image = nativeImage.createFromBuffer(fs.readFileSync(path.join(dir, name)));
    return image.isEmpty() ? null : image;
  } catch {
    return null;
  }
}

/** Claude's icon, or null while it's still being read from claude.exe (or if it can't be). */
function claudeIcon(): Electron.NativeImage | null {
  if (claudeImage !== undefined) return claudeImage;
  const fromAsar = claudeFromAsar();
  if (fromAsar || process.platform === 'linux' || !claudeExe) return (claudeImage = fromAsar);
  // Not where it used to be: ask Windows (or macOS) for the exe's own icon instead.
  if (!claudeLoading) {
    claudeLoading = true;
    nativeImage
      .createThumbnailFromPath(claudeExe, { width: 256, height: 256 })
      .then((image) => (claudeImage = image.isEmpty() ? null : image))
      .catch(() => (claudeImage = null))
      .finally(() => {
        loaded.delete('claude');
        if (choice.icon === 'claude') apply();
      });
  }
  return null;
}

function claudeAppIcon(): AppIcon | null {
  if (loaded.has('claude')) return loaded.get('claude')!;
  const image = claudeIcon();
  if (!image) return null;
  const icon = iconFromImage(image, 'claude');
  loaded.set('claude', icon);
  return icon;
}

// ---------------------------------------------------------------- your own picture

function customAppIcon(): AppIcon | null {
  if (loaded.has('custom')) return loaded.get('custom')!;
  let icon: AppIcon | null = null;
  try {
    if (fs.existsSync(customFile())) icon = iconFromImage(nativeImage.createFromPath(customFile()), 'custom');
  } catch (e) {
    log.warn('could not load your icon:', e);
  }
  loaded.set('custom', icon);
  return icon;
}

/** `image` scaled to fit a square of at most `max` px, centred on transparent pixels. */
function fitSquare(image: Electron.NativeImage, max: number): Electron.NativeImage {
  const { width, height } = image.getSize();
  const side = Math.min(max, Math.max(width, height));
  const scale = side / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const resized = w === width && h === height ? image : image.resize({ width: w, height: h, quality: 'best' });
  if (w === side && h === side) return resized;
  const src = resized.toBitmap();
  const out = Buffer.alloc(side * side * 4);
  const [ox, oy] = [Math.floor((side - w) / 2), Math.floor((side - h) / 2)];
  for (let y = 0; y < h; y++) src.copy(out, ((y + oy) * side + ox) * 4, y * w * 4, (y + 1) * w * 4);
  return nativeImage.createFromBitmap(out, { width: side, height: side });
}

/** Keeps a copy of the picture at `file` as the custom icon (square, at most 1024 px). */
export function importCustomIcon(file: string): ImportResult {
  let image: Electron.NativeImage;
  try {
    image = nativeImage.createFromPath(file);
  } catch {
    return 'unreadable';
  }
  if (image.isEmpty()) return 'unreadable';
  try {
    const png = fitSquare(image, CUSTOM_MAX).toPNG();
    fs.mkdirSync(iconsDir(), { recursive: true });
    fs.writeFileSync(`${customFile()}.tmp`, png);
    fs.renameSync(`${customFile()}.tmp`, customFile());
    loaded.delete('custom');
    log.info('saved a custom app icon from', file);
    return 'saved';
  } catch (e) {
    log.warn('could not save the custom icon:', e);
    return 'failed';
  }
}

export function removeCustomIcon(): boolean {
  try {
    fs.rmSync(customFile(), { force: true });
    for (const f of fs.existsSync(iconsDir()) ? fs.readdirSync(iconsDir()) : []) {
      if (/^custom-[0-9a-f]+\.ico$/.test(f)) fs.rmSync(path.join(iconsDir(), f), { force: true });
    }
    loaded.delete('custom');
    return true;
  } catch (e) {
    log.warn('could not remove the custom icon:', e);
    return false;
  }
}

// ---------------------------------------------------------------- choosing and applying

/** The icon for windows and the tray for `c`; anything missing falls back to Claudia's own. */
function resolve(c: IconChoice): { icon: AppIcon | null; tray: TraySwap | null } {
  if (c.icon === 'custom') {
    const icon = customAppIcon();
    if (icon) return { icon, tray: c.tray ? { image: icon.image } : null };
  } else if (c.icon === 'claude') {
    // Claude's tray icon is Claude's already.
    const icon = claudeAppIcon();
    if (icon) return { icon, tray: null };
  }
  const design = designs.find((d) => d.id === c.icon) ?? designs[0];
  if (!design) return { icon: null, tray: null };
  const theme = themeFor(c.appearance, systemDark());
  return { icon: builtin(design[theme]), tray: c.tray ? { style: design.tray } : null };
}

function applyToWindow(win: Electron.BrowserWindow) {
  const set = managed.get(win);
  if (!set || !current || process.platform === 'darwin' || win.isDestroyed()) return;
  try {
    set(current.image);
  } catch (e) {
    log.warn('could not set a window icon:', e);
  }
}

/** apply(), but a failure only gets logged: it runs from timers and event handlers. */
function safeApply() {
  try {
    apply();
  } catch (e) {
    log.warn('could not apply the app icon:', e);
  }
}

function apply() {
  const { icon, tray } = resolve(choice);
  if (icon !== current) {
    current = icon;
    for (const win of BrowserWindow.getAllWindows()) applyToWindow(win);
    if (process.platform === 'darwin' && icon) app.dock?.setIcon(icon.image);
  }
  traySwap = tray;
  refreshTrays();
  if (process.platform === 'win32' && current?.ico) scheduleShortcutIcons(current.ico);
}

/** The App Icon plugin's choice; null goes back to Claudia's own icon. */
export function setIconChoice(next: IconChoice | null) {
  choice = next ?? DEFAULT_CHOICE;
  if (app.isReady()) apply();
}

/** Re-reads the custom picture (after importing or removing one). */
export function refreshAppIcon() {
  loaded.delete('custom');
  if (app.isReady()) apply();
}

/** Renames Claude's windows, and gives them Claudia's icon until Claude sets one itself. */
function adopt(win: Electron.BrowserWindow) {
  const setTitle = win.setTitle.bind(win);
  win.setTitle = (title: string) => setTitle(renameTitle(title));
  const rename = () => {
    const title = win.getTitle();
    if (renameTitle(title) !== title) setTitle(renameTitle(title));
  };
  // A page titled "Claude" only renames the window if the title actually reached it.
  // This listener is added while the window is being made, so it runs before Claude's
  // own: Claude keeps some windows' titles fixed (preventDefault), and those stay as
  // they are. So look once every listener ran and Electron applied the title, or not.
  win.on('page-title-updated', (e, next) => {
    if (renameTitle(next) === next) return;
    setImmediate(() => {
      try {
        if (win.isDestroyed() || e.defaultPrevented || win.getTitle() !== next) return;
        setTitle(renameTitle(next));
      } catch (err) {
        log.warn('could not rename a window:', err);
      }
    });
  });
  // Windows of artifacts installed as apps get their own icon from Claude: leave those be.
  // (macOS windows have no setIcon; the dock icon is set instead.)
  if (typeof win.setIcon === 'function') {
    const setIcon = win.setIcon.bind(win);
    managed.set(win, setIcon);
    win.setIcon = (icon: Electron.NativeImage | string) => {
      managed.delete(win);
      setIcon(icon);
    };
  }
  if (!current) current = resolve(choice).icon;
  rename();
  applyToWindow(win);
  // Electron applies the window's options (its title among them) after this event, so
  // once more when the window is made.
  process.nextTick(() => {
    try {
      if (win.isDestroyed()) return;
      rename();
      applyToWindow(win);
    } catch (e) {
      log.warn('could not adopt a window:', e);
    }
  });
}

/** Call once, before Claude opens any window. */
export function initAppIcon(opts: { appDir: string; claudeAsar: string; claudeExe?: string }) {
  appDir = opts.appDir;
  claudeAsar = opts.claudeAsar;
  claudeExe = opts.claudeExe ?? '';
  try {
    designs = readDesigns(fs.readFileSync(path.join(appDir, 'assets', 'brand', 'icons', 'icons.json'), 'utf8'));
  } catch (e) {
    log.warn('could not read the icon list:', e);
  }
  // This event fires inside Claude's `new BrowserWindow()`: nothing here may throw.
  app.on('browser-window-created', (_e, win) => {
    try {
      adopt(win);
    } catch (e) {
      log.warn('could not adopt a window:', e);
    }
  });
  void app.whenReady().then(() => {
    safeApply();
    nativeTheme.on('updated', () => {
      if (choice.appearance === 'system') safeApply();
    });
  });
}

// ---------------------------------------------------------------- Settings page

export type IconTile = { id: string; label: string; detail: string; src: string };

const dataUrl = (image: Electron.NativeImage | null) =>
  image && !image.isEmpty() ? image.resize({ width: PREVIEW_SIZE, height: PREVIEW_SIZE, quality: 'best' }).toDataURL() : null;

/** What the App Icon page shows, for the given appearance. */
export function iconTiles(appearance: Appearance): { theme: Theme; tiles: IconTile[]; custom: string | null } {
  const theme = themeFor(appearance, systemDark());
  const tiles: IconTile[] = designs.map((d) => ({ id: d.id, label: d.label, detail: 'Built in', src: `assets/brand/icons/${d[theme]}.png` }));
  const claude = dataUrl(claudeIcon());
  if (claude) tiles.push({ id: 'claude', label: 'Claude', detail: 'From your Claude', src: claude });
  let custom: string | null = null;
  try {
    if (fs.existsSync(customFile())) custom = dataUrl(nativeImage.createFromPath(customFile()));
  } catch {}
  return { theme, tiles, custom };
}

// ---------------------------------------------------------------- Claude's tray icon

/** Images Claude loaded from its tray icon files → which file. */
const trayFileImages = new WeakMap<object, string>();
/** Claude's trays that show one of those files, with the real setImage. */
const claudeTrays = new Map<Electron.Tray, { file: string; set: (image: Electron.NativeImage | string) => void }>();

function claudeTrayFile(image: unknown): string | null {
  if (typeof image === 'string') return isClaudeTrayFile(image) ? image : null;
  return image && typeof image === 'object' ? trayFileImages.get(image) ?? null : null;
}

function trayImageFor(file: string): Electron.NativeImage | null {
  if (!traySwap) return null;
  if ('image' in traySwap) return traySwap.image;
  return builtin(trayFileFor(traySwap.style, file))?.image ?? null;
}

function refreshTrays() {
  for (const [tray, t] of claudeTrays) {
    if (tray.isDestroyed()) {
      claudeTrays.delete(tray);
      continue;
    }
    try {
      t.set(trayImageFor(t.file) ?? nativeImage.createFromPath(t.file));
    } catch (e) {
      log.warn('could not change the tray icon:', e);
    }
  }
}

/**
 * Hands Claude wrapped nativeImage and Tray (through the electron module proxy in
 * patch.ts), so its own tray icon can be swapped. Trays Claude makes for anything else
 * (artifacts) are left alone.
 */
export function trayOverrides(): Record<string, unknown> {
  if (process.platform !== 'win32' && process.platform !== 'linux') return {};
  const real = electron.nativeImage;
  const fromPath = real.createFromPath.bind(real);
  const createFromPath = (file: string) => {
    const image = fromPath(file);
    if (typeof file === 'string' && isClaudeTrayFile(file)) trayFileImages.set(image, file);
    return image;
  };
  const wrappedNativeImage = new Proxy(real, {
    get(target, prop) {
      if (prop === 'createFromPath') return createFromPath;
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const WrappedTray = new Proxy(electron.Tray, {
    construct(Target, args: unknown[]) {
      // Any failure on Claudia's side falls back to exactly what Claude asked for.
      const [image, ...rest] = args;
      let file: string | null = null;
      let swap: Electron.NativeImage | null = null;
      try {
        file = claudeTrayFile(image);
        swap = file ? trayImageFor(file) : null;
      } catch (e) {
        log.warn('could not pick a tray icon:', e);
      }
      let tray: Electron.Tray;
      try {
        tray = new (Target as any)(swap || image, ...rest);
      } catch (e) {
        if (!swap) throw e;
        log.warn('could not show the App Icon in the tray:', e);
        swap = null;
        tray = new (Target as any)(image, ...rest);
      }
      try {
        const set = tray.setImage.bind(tray);
        if (file) {
          claudeTrays.set(tray, { file, set });
          log.info(`Claude's tray icon (${path.basename(file)}): ${swap ? 'showing the App Icon' : "Claude's own"}`);
        }
        tray.setImage = (next: Electron.NativeImage | string) => {
          let swapNext: Electron.NativeImage | null = null;
          try {
            const nextFile = claudeTrayFile(next);
            if (nextFile) claudeTrays.set(tray, { file: nextFile, set });
            else claudeTrays.delete(tray);
            swapNext = nextFile ? trayImageFor(nextFile) : null;
          } catch (e) {
            log.warn('could not pick a tray icon:', e);
          }
          return set(swapNext || next);
        };
      } catch (e) {
        log.warn('could not watch the tray icon:', e);
      }
      return tray;
    },
  });
  return { nativeImage: wrappedNativeImage, Tray: WrappedTray };
}
