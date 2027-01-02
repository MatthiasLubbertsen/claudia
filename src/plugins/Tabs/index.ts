// A tab strip above the chat pane. Every tab is a page in the same window;
// switching tabs is an in-page navigation (see main.ts), the same thing that
// happens when you click a chat in the sidebar.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import {
  addTab,
  adjacent,
  cleanTitle,
  closeOthers,
  closeTab,
  moveTab,
  NEW_CHAT,
  restoreState,
  setTitle,
  tabPath,
  TitleTracker,
  visit,
  type Mode,
  type Tab,
} from './tabs.ts';
import { addRowMenuItems, rowAt, rowTitle } from '../../renderer/sidebarRows.ts';

const HOSTS = ['.dframe-pane-host'];
const DRAG_TYPE = 'application/x-claudia-tab';
const HEIGHT = 38;

const STYLE = `
html:not([data-claudia-tabs-hidden]) :is(${HOSTS.join(',')}):has(> [data-claudia-tabs]) {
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

type Config = { enabled: boolean; chatNavigation: string; showSingleTab: boolean; middleClickCloses: boolean };

export default class Tabs extends ClaudiaPlugin<Config> {
  private tabs: Tab[] = [];
  private active: string | null = null;
  private lastActive: string | null = null;
  private forceNew = false;
  private titles = new TitleTracker();
  private strip = document.createElement('div');
  private navCount = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private closeKeyOn = false;
  private warnedNoHost = false;
  private readonly key = `tabs:${location.origin}`;

  async start() {
    this.strip.setAttribute('data-claudia-tabs', '');
    this.strip.setAttribute('role', 'tablist');
    this.strip.setAttribute('aria-label', 'Chats');
    this.api.setStyle(STYLE);

    const saved = restoreState(await this.api.storage.get(this.key, null));
    if (this.api.signal.aborted) return;
    this.tabs = saved.tabs;

    this.api.onNavigate((url) => this.onNavigate(url));
    this.api.observe(() => this.mount(), { root: document.documentElement, debounceMs: 80 });
    this.watchTitle();
    this.listen();
    this.api.main.on('open-tab', (p) => {
      const { path, title, focus } = (p ?? {}) as { path?: string; title?: string; focus?: boolean };
      const tp = typeof path === 'string' ? tabPath(path) : null;
      if (tp) this.open(tp, typeof title === 'string' ? title : '', !!focus);
    });
    this.api.main.on('close-tab', () => this.active && this.close(this.active));
    this.mount();
    this.render();
  }

  onSettingsChange() {
    this.render();
  }

  async stop() {
    this.strip.remove();
    document.documentElement.removeAttribute('data-claudia-tabs-hidden');
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      await this.save();
    }
    if (this.closeKeyOn) await this.api.main.call('closeShortcut', false).catch(() => {});
  }

  // ---- state ------------------------------------------------------------

  private get mode(): Mode {
    return this.config.chatNavigation === 'new-tab' ? 'new-tab' : 'current-tab';
  }

  private onNavigate(url: URL) {
    this.navCount++;
    this.titles.navigated();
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
    if (p === NEW_CHAT) this.tabs = setTitle(this.tabs, p, cleanTitle('', p));
    this.readTitle();
    this.changed();
  }

  /** Names the selected tab after the page's title. True if that changed a tab. */
  private readTitle(): boolean {
    // The URL already moved but onNavigate hasn't run yet: this title isn't the old tab's.
    if (tabPath(location.pathname) !== this.active) return false;
    const title = this.titles.read(document.title);
    if (title === null || !this.active) return false;
    const before = this.tabs;
    this.tabs = setTitle(before, this.active, cleanTitle(title, this.active));
    return this.tabs !== before;
  }

  /** Names tabs that still have no title after their sidebar row. True if that changed a tab. */
  private nameFromSidebar(): boolean {
    const before = this.tabs;
    for (const tab of before) if (!tab.title) this.tabs = setTitle(this.tabs, tab.path, rowTitle(tab.path));
    return this.tabs !== before;
  }

  private watchTitle() {
    const update = () => {
      if (this.readTitle()) this.changed();
    };
    const mo = new MutationObserver(update);
    const attach = () => {
      const head = document.head;
      if (head) mo.observe(head, { childList: true, subtree: true, characterData: true });
    };
    if (document.head) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true, signal: this.api.signal });
    this.api.signal.addEventListener('abort', () => mo.disconnect());
    // In case the title changes without us seeing it (or matches the old one).
    const iv = setInterval(() => {
      const read = this.readTitle();
      if (this.nameFromSidebar() || read) this.changed();
    }, 1500);
    this.api.signal.addEventListener('abort', () => clearInterval(iv));
  }

  private changed() {
    this.render();
    this.scheduleSave();
    void this.syncCloseKey();
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.save();
    }, 400);
  }

  private save() {
    return this.api.storage.set(this.key, { tabs: this.tabs, active: this.active ?? this.lastActive });
  }

  private async syncCloseKey() {
    const want = this.tabs.length > 1 && !!this.active;
    if (want === this.closeKeyOn) return;
    this.closeKeyOn = want;
    await this.api.main.call('closeShortcut', want).catch(() => {});
  }

  // ---- actions ----------------------------------------------------------

  /** Shows `path` in this window, the way the sidebar does. */
  private async go(path: string) {
    if (path === tabPath(location.pathname)) return;
    const before = this.navCount;
    const ok = await this.api.main.call<boolean>('navigate', path).catch(() => false);
    if (!ok) return this.fallbackGo(path);
    // If Claude didn't move within a couple of seconds, do it the slow way.
    setTimeout(() => {
      if (this.navCount === before && !this.api.signal.aborted) this.fallbackGo(path);
    }, 2500);
  }

  private fallbackGo(path: string) {
    const link = document.querySelector<HTMLAnchorElement>(`a[href="${CSS_escape(path)}"]`);
    if (link) link.click();
    else location.assign(path);
  }

  private open(path: string, title: string, focus: boolean) {
    this.tabs = addTab(this.tabs, { path, title: title.split('\n')[0]!.trim().slice(0, 200) }, this.active);
    this.changed();
    if (focus) void this.go(path);
  }

  private newTab() {
    if (tabPath(location.pathname) === NEW_CHAT) return;
    this.forceNew = true;
    void this.go(NEW_CHAT);
  }

  private close(path: string) {
    const { tabs, next } = closeTab(this.tabs, path, this.active);
    this.tabs = tabs;
    if (path === this.lastActive) this.lastActive = null;
    this.changed();
    if (next) void this.go(next);
  }

  // ---- DOM --------------------------------------------------------------

  private host(): Element | null {
    for (const sel of HOSTS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  private mount() {
    const host = this.host();
    if (!host) {
      // Only worth a log line when a chat is on screen but the pane isn't where we expect.
      if (!this.warnedNoHost && document.querySelector('[data-testid="chat-input"]')) {
        this.warnedNoHost = true;
        this.log('no place for the tab bar yet (Claude\u2019s layout may have changed)');
      }
      return;
    }
    if (this.strip.parentElement !== host || host.firstElementChild !== this.strip) host.prepend(this.strip);
  }

  private render() {
    const hidden = !this.config.showSingleTab && this.tabs.length <= 1;
    document.documentElement.toggleAttribute('data-claudia-tabs-hidden', hidden);
    const scroll = this.strip.scrollLeft;
    const nodes: Node[] = this.tabs.map((tab) => this.tabNode(tab));
    const plus = document.createElement('button');
    plus.className = 'ct-new';
    plus.type = 'button';
    plus.title = 'New tab';
    plus.setAttribute('aria-label', 'New tab');
    plus.textContent = '+';
    plus.addEventListener('click', () => this.newTab());
    nodes.push(plus);
    this.strip.replaceChildren(...nodes);
    this.strip.scrollLeft = scroll;
    this.strip.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private tabNode(tab: Tab): HTMLElement {
    const el = document.createElement('div');
    const selected = tab.path === this.active;
    el.className = 'ct-tab';
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', String(selected));
    el.tabIndex = selected ? 0 : -1;
    el.draggable = true;
    el.dataset.path = tab.path;
    const title = tab.title || (tab.path === NEW_CHAT ? 'New chat' : 'Untitled chat');
    if (!tab.title) el.dataset.untitled = '';
    el.title = title;

    const label = document.createElement('span');
    label.className = 'ct-label';
    label.textContent = title;
    const x = document.createElement('button');
    x.className = 'ct-x';
    x.type = 'button';
    x.tabIndex = -1;
    x.title = 'Close tab';
    x.setAttribute('aria-label', `Close ${title}`);
    x.textContent = '\u00d7';
    el.append(label, x);

    x.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close(tab.path);
    });
    el.addEventListener('click', () => void this.go(tab.path));
    el.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault());
    el.addEventListener('auxclick', (e) => {
      if (e.button === 1 && this.config.middleClickCloses) {
        e.preventDefault();
        this.close(tab.path);
      }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') void this.go(tab.path);
      else if (e.key === 'Delete') this.close(tab.path);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = adjacent(this.tabs, tab.path, e.key === 'ArrowRight' ? 1 : -1);
        (this.strip.querySelector(`[data-path="${CSS_escape(next ?? '')}"]`) as HTMLElement | null)?.focus();
      } else return;
      e.preventDefault();
    });
    el.addEventListener('contextmenu', (e) => {
      // Shift+right-click keeps the normal menu.
      if (e.shiftKey) return;
      e.preventDefault();
      this.tabMenu(tab.path, e.clientX, e.clientY);
    });

    // Drag to reorder.
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData(DRAG_TYPE, tab.path);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      el.classList.add('ct-dragging');
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('ct-dragging');
      this.strip.querySelectorAll('.ct-drop-before, .ct-drop-after').forEach((n) => n.classList.remove('ct-drop-before', 'ct-drop-after'));
    });
    const after = (e: DragEvent) => {
      const r = el.getBoundingClientRect();
      return e.clientX > r.left + r.width / 2;
    };
    el.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const a = after(e);
      el.classList.toggle('ct-drop-after', a);
      el.classList.toggle('ct-drop-before', !a);
    });
    el.addEventListener('dragleave', () => el.classList.remove('ct-drop-before', 'ct-drop-after'));
    el.addEventListener('drop', (e) => {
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
  private tabMenu(path: string, x: number, y: number) {
    document.querySelector('[data-claudia-tab-menu]')?.remove();
    const menu = document.createElement('div');
    menu.setAttribute('data-claudia-tab-menu', '');
    menu.setAttribute('role', 'menu');
    Object.assign(menu.style, {
      position: 'fixed',
      left: `${x}px`,
      top: `${y}px`,
      zIndex: '2147483647',
      minWidth: '180px',
      padding: '4px',
      borderRadius: '10px',
      font: '13px/1.2 var(--cds-font-sans, system-ui, sans-serif)',
      color: 'var(--cds-text-primary, #222)',
      background: 'var(--cds-surface-popover, var(--cds-surface-2, #fff))',
      border: '1px solid var(--cds-border-strong, rgba(0,0,0,.2))',
      boxShadow: '0 8px 28px rgba(0,0,0,.2)',
    } satisfies Partial<CSSStyleDeclaration>);
    const ac = new AbortController();
    const dismiss = () => {
      ac.abort();
      menu.remove();
    };
    const item = (label: string, run: () => void, disabled = false) => {
      const b = document.createElement('div');
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      Object.assign(b.style, { padding: '7px 10px', borderRadius: '6px', cursor: 'default', opacity: disabled ? '.45' : '1' });
      if (!disabled) {
        b.addEventListener('mouseenter', () => (b.style.background = 'color-mix(in srgb, currentColor 9%, transparent)'));
        b.addEventListener('mouseleave', () => (b.style.background = ''));
        b.addEventListener('click', () => {
          dismiss();
          run();
        });
      }
      menu.append(b);
    };
    const i = this.tabs.findIndex((t) => t.path === path);
    item('Close tab', () => this.close(path));
    item(
      'Close other tabs',
      () => {
        this.tabs = closeOthers(this.tabs, path);
        this.changed();
        void this.go(path);
      },
      this.tabs.length < 2,
    );
    item(
      'Close tabs to the right',
      () => {
        const keep = this.tabs.slice(0, i + 1);
        const goTo = this.active && !keep.some((t) => t.path === this.active) ? path : null;
        this.tabs = keep;
        this.changed();
        if (goTo) void this.go(goTo);
      },
      i < 0 || i === this.tabs.length - 1,
    );
    document.body.append(menu);
    const r = menu.getBoundingClientRect();
    if (r.right > innerWidth - 4) menu.style.left = `${Math.max(4, innerWidth - r.width - 4)}px`;
    if (r.bottom > innerHeight - 4) menu.style.top = `${Math.max(4, y - r.height)}px`;
    const opts = { capture: true, signal: ac.signal };
    setTimeout(() => {
      document.addEventListener('pointerdown', (e) => !menu.contains(e.target as Node) && dismiss(), opts);
      document.addEventListener('keydown', (e) => e.key === 'Escape' && dismiss(), opts);
      window.addEventListener('blur', dismiss, { signal: ac.signal });
    });
    this.api.signal.addEventListener('abort', dismiss, { signal: ac.signal });
  }

  // ---- page-wide input --------------------------------------------------

  private listen() {
    const opts = { capture: true, signal: this.api.signal };
    const linkTarget = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.closest('[data-claudia-tabs]')) return null;
      try {
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin) return null;
        const p = tabPath(url.pathname);
        return p ? { p, title: a.innerText || a.textContent || '' } : null;
      } catch {
        return null;
      }
    };
    // Ctrl/Cmd-click: open in a background tab (add Shift to switch to it).
    document.addEventListener(
      'click',
      (e) => {
        if (e.button !== 0 || !(e.ctrlKey || e.metaKey) || e.altKey) return;
        const t = linkTarget(e);
        if (!t) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.open(t.p, t.title, e.shiftKey);
      },
      opts,
    );
    // Middle-click a chat link or a sidebar row: same. (Ctrl+click on sidebar rows
    // stays Claude's: it selects several rows.)
    const rowTarget = (e: MouseEvent) => {
      const row = rowAt(e.target);
      const p = row ? tabPath(row.path) : null;
      return p ? { p, title: row!.title } : null;
    };
    document.addEventListener(
      'mousedown',
      (e) => {
        // No autoscroll cursor when middle-clicking a row.
        if (e.button === 1 && rowTarget(e)) e.preventDefault();
      },
      opts,
    );
    document.addEventListener(
      'auxclick',
      (e) => {
        if (e.button !== 1) return;
        const t = linkTarget(e) ?? rowTarget(e);
        if (!t) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.open(t.p, t.title, e.shiftKey);
      },
      opts,
    );
    // Claude's own right-click menu on sidebar rows gets "Open in New Tab".
    addRowMenuItems(this.api, 'Tabs', (row) =>
      tabPath(row.path) ? [{ label: 'Open in New Tab', run: (r) => this.open(r.path, r.title, false) }] : [],
    );
    document.addEventListener(
      'keydown',
      (e) => {
        const ctrlTab = e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Tab';
        const ctrlPage = e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === 'PageDown' || e.key === 'PageUp');
        if (!ctrlTab && !ctrlPage) return;
        const step = ctrlTab ? (e.shiftKey ? -1 : 1) : e.key === 'PageDown' ? 1 : -1;
        const next = adjacent(this.tabs, this.active, step);
        if (!next || this.tabs.length < 2) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        void this.go(next);
      },
      opts,
    );
  }
}

function CSS_escape(s: string) {
  return globalThis.CSS?.escape ? globalThis.CSS.escape(s) : s.replace(/["\\]/g, '\\$&');
}
