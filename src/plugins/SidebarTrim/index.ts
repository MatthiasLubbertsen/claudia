// Right-click a top-level sidebar item (Projects, Artifacts, Plugins...) to hide
// it. Items are keyed by Claude's own data-nav-item id, so it works in any
// language. Chat rows (data-row-key) are left to Claude's menu.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';

const HIDE = 'data-claudia-trim';
const MENU = 'data-claudia-trim-menu';

const STYLE = `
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

type Item = { key: string; label: string; el: Element };

/** Claude's sidebar entries are <button data-nav-item="projects"> inside a [data-row]. */
const NAV = '[data-nav-item]';
const labelOf = (el: Element) =>
  ((el as HTMLElement).innerText || el.textContent || el.getAttribute('aria-label') || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .pop()
    ?.slice(0, 60) ?? '';
const wrapperOf = (el: Element) => el.closest('[data-row]') ?? el;

/** The top-level sidebar item under target, if it is one. */
function itemAt(target: EventTarget | null): Item | null {
  const el = (target as Element | null)?.closest?.(NAV);
  const id = el?.getAttribute('data-nav-item');
  if (!el || !id || el.closest('[data-row-key]')) return null;
  return { key: `nav:${id}`, label: labelOf(el) || id, el };
}

export function parseHidden(raw: unknown): { key: string; label: string }[] {
  try {
    const v = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(v) ? v.filter((x) => x && typeof x.key === 'string').map((x) => ({ key: x.key, label: String(x.label ?? x.key) })) : [];
  } catch {
    return [];
  }
}

export default class SidebarTrim extends ClaudiaPlugin {
  private menu: HTMLElement | null = null;

  start() {
    this.api.setStyle(STYLE, 'trim');
    const signal = this.api.signal;
    document.addEventListener(
      'contextmenu',
      (e) => {
        const item = itemAt(e.target);
        if (!item) return;
        e.preventDefault();
        e.stopPropagation();
        this.openMenu(e.clientX, e.clientY, item);
      },
      { capture: true, signal },
    );
    const close = (e: Event) => {
      if (this.menu && !(e.target instanceof Node && this.menu.contains(e.target))) this.closeMenu();
    };
    document.addEventListener('pointerdown', close, { capture: true, signal });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && this.closeMenu(), { signal });
    window.addEventListener('blur', () => this.closeMenu(), { signal });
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

  private hidden() {
    return parseHidden(this.config.hidden);
  }

  private save(list: { key: string; label: string }[]) {
    (this.config as Record<string, unknown>).hidden = JSON.stringify(list);
    this.apply();
    void this.api.settings.set('hidden', JSON.stringify(list));
  }

  /** Marks the hidden items' rows (so the gap goes too). */
  private apply() {
    const keys = new Set(this.hidden().map((h) => h.key));
    const want = new Set<Element>();
    if (keys.size) {
      for (const el of document.querySelectorAll(NAV)) {
        if (keys.has(`nav:${el.getAttribute('data-nav-item')}`)) want.add(wrapperOf(el));
      }
    }
    for (const el of document.querySelectorAll(`[${HIDE}]`)) if (!want.has(el)) el.removeAttribute(HIDE);
    for (const el of want) if (!el.hasAttribute(HIDE)) el.setAttribute(HIDE, '');
  }

  private closeMenu() {
    this.menu?.remove();
    this.menu = null;
  }

  private openMenu(x: number, y: number, item: Item) {
    this.closeMenu();
    const hidden = this.hidden();
    const menu = document.createElement('div');
    menu.setAttribute(MENU, '');
    menu.setAttribute('role', 'menu');
    const add = (label: string, run: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      b.addEventListener('click', (e) => {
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
      menu.append(document.createElement('hr'));
      const head = document.createElement('small');
      head.textContent = 'Hidden';
      menu.append(head);
      for (const h of hidden) add(`Show “${h.label}”`, () => this.save(this.hidden().filter((x) => x.key !== h.key)));
      if (hidden.length > 1) add('Show all', () => this.save([]));
    }
    document.body.append(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
    (menu.querySelector('button') as HTMLElement | null)?.focus();
    this.menu = menu;
  }
}
