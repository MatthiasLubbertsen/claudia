// Plugin contract, modeled on Slick's SlickPlugin (src/shared/Plugin.ts).
// Renderer halves run inside the claude.ai page. Optional main.ts halves run in
// Claude's main process with Node and Electron.

import type { PluginSettings, SettingsSchema } from './settings.ts';

export type { PluginSettings, SettingsSchema, Setting, SettingValue } from './settings.ts';

export type PluginMeta = {
  id: string;
  pluginName: string;
  description: string;
  defaultEnabled: boolean;
  settings: SettingsSchema;
  /** Keys that update without restarting the plugin. */
  liveSettings?: readonly string[];
  /** Shown in the settings window, e.g. "Needs a restart". */
  note?: string;
  /** Skip extra windows Claudia opens (Open in New Window); run in Claude's main window only. */
  mainWindowOnly?: boolean;
  /** 'user': loaded from Claudia's plugins folder (renderer-only, off until turned on). Missing means built-in. */
  source?: 'builtin' | 'user';
  version?: string;
  author?: string;
};

/** What a renderer plugin gets from Claudia. Everything registered here is undone on stop. */
export interface ClaudiaAPI {
  readonly id: string;
  /** Read-only facts about where the plugin runs. */
  readonly env: {
    platform: string;
    claudeVersion: string;
    claudiaVersion: string;
    /** Every theme Claudia knows (shipped + the user's). */
    themes: { id: string; source: string; theme: Record<string, unknown> }[];
  };
  /** URL for a file the user picked in one of this plugin's 'file' settings (null if none). */
  userFileUrl(key: string): Promise<string | null>;
  /** Aborted when the plugin stops. Pass it to addEventListener(..., { signal }). */
  readonly signal: AbortSignal;
  /** Add or replace an owned stylesheet; null removes it. CSP-proof (constructable sheets). */
  setStyle(css: string | null, key?: string): void;
  /** Called with the new URL after every in-app navigation (and once right away). */
  onNavigate(cb: (url: URL) => void): () => void;
  /** Watches the page for changes. Prefer narrow roots; it's disconnected on stop. */
  observe(cb: () => void, opts?: { root?: Node; debounceMs?: number; attributes?: boolean }): () => void;
  /** Resolves with the first element matching selector (or null after timeoutMs). */
  waitFor<T extends Element = Element>(selector: string, timeoutMs?: number): Promise<T | null>;
  /** Per-plugin JSON storage, kept in Claudia's folder (not in claude.ai's storage). */
  storage: {
    get<T>(key: string, fallback: T): Promise<T>;
    set(key: string, value: unknown): Promise<boolean>;
  };
  settings: { set(key: string, value: unknown): Promise<void> };
  /** Calls this plugin's main.ts rpc handlers. */
  main: {
    call<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
    on(event: string, cb: (payload: unknown) => void): () => void;
  };
  /** URL of a file in Claudia's app folder, served over claudia:// (bypasses CSP). */
  assetUrl(path: string): string;
  /** Small non-blocking notice in the corner of the window. timeoutMs 0 keeps it up. Call the result to close it. */
  toast(
    text: string,
    opts?: { timeoutMs?: number; action?: { label: string; run: () => void } },
  ): (() => void) & { update(text: string): void };
  log(...args: unknown[]): void;
}

export abstract class ClaudiaPlugin<Config extends PluginSettings = PluginSettings> {
  constructor(
    protected api: ClaudiaAPI,
    protected config: Config,
  ) {}
  abstract start(): void | Promise<void>;
  stop(): void | Promise<void> {}
  /** Called instead of a restart when every changed key is in meta.liveSettings. */
  onSettingsChange(_changed: string[]): void {}
  protected log = (...args: unknown[]) => this.api.log(...args);
}

export type PluginClass = new (api: ClaudiaAPI, config: any) => ClaudiaPlugin<any>;

/** Privileged half. Runs in Claude's main process. Keep it small and careful. */
export type MainCtx = {
  id: string;
  settings(): PluginSettings;
  /** Sends an event to this plugin's renderer halves in every claude.ai window. */
  emit(event: string, payload?: unknown): void;
  /** Like emit, but only to one page. */
  emitTo(contents: Electron.WebContents, event: string, payload?: unknown): void;
  /** True for webContents showing claude.ai with Claudia's runtime in it. */
  isClaudePage(contents: Electron.WebContents): boolean;
  log(...args: unknown[]): void;
};

export type MainPlugin = {
  id: string;
  /** Before app-ready. */
  boot?(ctx: MainCtx): void;
  /** After app-ready. Return a disposer for anything you set up. */
  ready?(ctx: MainCtx): void | (() => void);
  /** This plugin's settings changed while it runs (it isn't restarted for that). */
  settingsChanged?(ctx: MainCtx): void;
  /** Every claude.ai webContents (main window, popped-out chats). */
  contents?(ctx: MainCtx, contents: Electron.WebContents): void;
  /** Extra items for Claude's right-click menu (links, selections, ...). */
  contextMenu?(ctx: MainCtx, params: Electron.ContextMenuParams, contents: Electron.WebContents): Electron.MenuItemConstructorOptions[];
  /** Renderer → main calls. Validate arguments; return JSON-able values. */
  rpc?: Record<string, (ctx: MainCtx, args: unknown[], sender: Electron.WebContents) => unknown>;
};
