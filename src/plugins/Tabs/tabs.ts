// Tab list logic, kept free of the DOM so it can be unit tested.
// A tab is a page in Claude: a chat, a project, a cowork/code session, or /new.

export type Tab = { path: string; title: string };
export type TabState = { tabs: Tab[]; active: string | null };

export const MAX_TABS = 40;
export const NEW_CHAT = '/new';

const ID = '[A-Za-z0-9_-]{6,}';
const TABBABLE = new RegExp(`^/(?:(?:chat|project|cowork|code)/${ID}|new)$`);

/** The tab path for a URL path, or null if that page doesn't get a tab (settings, lists...). */
export function tabPath(pathname: string): string | null {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return TABBABLE.test(p) ? p : null;
}

export function cleanTitle(docTitle: string, path: string): string {
  if (path === NEW_CHAT) return 'New chat';
  const t = docTitle.replace(/\s+[-–—|]\s+Claude\s*$/i, '').trim();
  return t && t.toLowerCase() !== 'claude' ? t.slice(0, 200) : '';
}

/**
 * Works out whether document.title is about the page on screen. Claude sometimes
 * updates it after the URL (so for a moment it still names the page you left) and
 * sometimes together with the URL (when it drew the chat on mouse-down). So the
 * title to ignore is the last one seen on the old page, not the one that's there
 * by the time we hear about the navigation.
 */
export class TitleTracker {
  private seen: string | null = null;
  private stale: string | null = null;

  /** The page changed. */
  navigated() {
    this.stale = this.seen;
  }

  /** `title` if it belongs to the current page, otherwise null. */
  read(title: string): string | null {
    if (title === this.stale) return null;
    this.stale = null;
    this.seen = title;
    return title;
  }
}

/** Saved state back from storage, dropping anything malformed. */
export function restoreState(value: unknown): TabState {
  const out: TabState = { tabs: [], active: null };
  const v = value as { tabs?: unknown; active?: unknown } | null;
  if (!v || !Array.isArray(v.tabs)) return out;
  const seen = new Set<string>();
  for (const item of v.tabs) {
    const path = typeof item?.path === 'string' ? tabPath(item.path) : null;
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.tabs.push({ path, title: typeof item.title === 'string' ? item.title.slice(0, 200) : '' });
    if (out.tabs.length === MAX_TABS) break;
  }
  if (typeof v.active === 'string' && seen.has(v.active)) out.active = v.active;
  return out;
}

const has = (tabs: Tab[], path: string) => tabs.some((t) => t.path === path);

/** Adds a tab at the end (or after `after`), unless it's already open. Oldest tabs drop off past the limit. */
export function addTab(tabs: Tab[], tab: Tab, after?: string | null): Tab[] {
  if (has(tabs, tab.path)) return tabs;
  const next = [...tabs];
  const i = after ? next.findIndex((t) => t.path === after) : -1;
  next.splice(i >= 0 ? i + 1 : next.length, 0, tab);
  while (next.length > MAX_TABS) next.splice(next[0]!.path === after ? 1 : 0, 1);
  return next;
}

/** Swaps the tab at `path` for `tab` in place. Falls back to adding it. */
export function replaceTab(tabs: Tab[], path: string | null, tab: Tab): Tab[] {
  if (has(tabs, tab.path)) return tabs;
  const i = path ? tabs.findIndex((t) => t.path === path) : -1;
  if (i < 0) return addTab(tabs, tab);
  return tabs.map((t, j) => (j === i ? tab : t));
}

export type Mode = 'current-tab' | 'new-tab';

/**
 * The page moved to `path`. `previous` is the tab that was selected before.
 * Opening a chat replaces the selected tab (current-tab mode) or adds one
 * (new-tab mode). A /new tab always turns into the chat started from it.
 */
export function visit(tabs: Tab[], path: string, previous: string | null, mode: Mode, forceNew = false): Tab[] {
  const tab = { path, title: '' };
  if (has(tabs, path)) return tabs;
  if (forceNew) return addTab(tabs, tab, previous);
  if (previous === NEW_CHAT || mode === 'current-tab') return replaceTab(tabs, previous, tab);
  return addTab(tabs, tab, previous);
}

/** Closes a tab. `next` is the tab to show when the closed one was selected. */
export function closeTab(tabs: Tab[], path: string, active: string | null): { tabs: Tab[]; next: string | null } {
  const i = tabs.findIndex((t) => t.path === path);
  if (i < 0) return { tabs, next: null };
  const rest = tabs.filter((t) => t.path !== path);
  if (path !== active) return { tabs: rest, next: null };
  const neighbor = rest[Math.min(i, rest.length - 1)];
  return { tabs: rest, next: neighbor ? neighbor.path : NEW_CHAT };
}

export function closeOthers(tabs: Tab[], path: string): Tab[] {
  return tabs.filter((t) => t.path === path);
}

/** Moves `source` before (or after) `target`. */
export function moveTab(tabs: Tab[], source: string, target: string, after = false): Tab[] {
  if (source === target) return tabs;
  const moving = tabs.find((t) => t.path === source);
  if (!moving || !has(tabs, target)) return tabs;
  const rest = tabs.filter((t) => t.path !== source);
  const i = rest.findIndex((t) => t.path === target) + (after ? 1 : 0);
  rest.splice(i, 0, moving);
  return rest.every((t, j) => t === tabs[j]) ? tabs : rest;
}

export function adjacent(tabs: Tab[], active: string | null, step: number): string | null {
  if (!tabs.length) return null;
  const i = tabs.findIndex((t) => t.path === active);
  if (i < 0) return tabs[step > 0 ? 0 : tabs.length - 1]!.path;
  return tabs[(i + step + tabs.length) % tabs.length]!.path;
}

export function setTitle(tabs: Tab[], path: string, title: string): Tab[] {
  const i = tabs.findIndex((t) => t.path === path);
  if (i < 0 || !title || tabs[i]!.title === title) return tabs;
  return tabs.map((t, j) => (j === i ? { ...t, title } : t));
}
