// Claude Desktop's sidebar rows are buttons, not links, and right-clicking one
// opens Claude's own in-page menu (Rename, Pin, Delete...) instead of the
// native one. So plugins that want "open this chat somewhere else" add their
// items to Claude's menu. Every row carries data-row-key="<kind>:<id>".

import type { ClaudiaAPI } from '../shared/Plugin.ts';

const KINDS: Record<string, string> = { chat: 'chat', project: 'project', cowork: 'cowork', code: 'code' };
const ID = /^[A-Za-z0-9_-]{6,}$/;

/** "chat:<uuid>" → "/chat/<uuid>". Null for kinds without a page of their own. */
export function rowKeyPath(key: string | null | undefined): string | null {
  if (!key) return null;
  const i = key.indexOf(':');
  if (i < 0) return null;
  const kind = KINDS[key.slice(0, i)];
  const id = key.slice(i + 1);
  return kind && ID.test(id) ? `/${kind}/${id}` : null;
}

export type Row = { path: string; title: string; el: Element };

/** The sidebar row under `target`, if it is one. */
export function rowAt(target: EventTarget | null): Row | null {
  const el = (target as Element | null)?.closest?.('[data-row-key]');
  if (!el) return null;
  const path = rowKeyPath(el.getAttribute('data-row-key'));
  if (!path) return null;
  const label = el.querySelector('[data-cds="OverflowTooltip"]') as HTMLElement | null;
  const title = (label?.innerText || label?.textContent || '').trim().slice(0, 200);
  return { path, title, el };
}

/** The name the sidebar shows for a page ("/chat/<uuid>"), or '' if it has no row there. */
export function rowTitle(path: string): string {
  const [, kind, id] = path.split('/');
  if (!kind || !id || !KINDS[kind] || !ID.test(id)) return '';
  return rowAt(document.querySelector(`[data-row-key="${kind}:${id}"]`))?.title ?? '';
}

export type RowMenuItem = { label: string; run(row: Row): void };

const STYLE = `
[data-claudia-row-item] { cursor: default; user-select: none; }
[data-claudia-row-item]:hover, [data-claudia-row-item]:focus-visible {
  background: var(--df-hover, color-mix(in srgb, currentColor 10%, transparent)); outline: none;
}
`;

/**
 * Adds items to Claude's menu for a sidebar row (right-click or the row's "..." button).
 * `items` decides per row; return [] to add nothing. Undone when the plugin stops.
 */
export function addRowMenuItems(api: ClaudiaAPI, owner: string, items: (row: Row) => RowMenuItem[]) {
  let pending: { row: Row; until: number } | null = null;
  const signal = api.signal;
  api.setStyle(STYLE, 'row-menu');

  const remember = (e: Event) => {
    const row = rowAt(e.target);
    if (row) pending = { row, until: Date.now() + 1500 };
  };
  document.addEventListener('contextmenu', remember, { capture: true, signal });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if ((e.target as Element | null)?.closest?.('[data-row-controls]')) remember(e);
    },
    { capture: true, signal },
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
    { root: document.body, debounceMs: 0 },
  );
}

function closeMenu(menu: Element) {
  const esc = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true };
  menu.dispatchEvent(new KeyboardEvent('keydown', esc));
  document.dispatchEvent(new KeyboardEvent('keydown', esc));
}

function inject(menu: Element, owner: string, row: Row, list: RowMenuItem[]) {
  const template = menu.querySelector('[role="menuitem"]') as HTMLElement;
  const sep = menu.querySelector('[role="separator"]') as HTMLElement | null;
  const frag = document.createDocumentFragment();
  if (sep) {
    const s = sep.cloneNode(false) as HTMLElement;
    s.setAttribute('data-claudia-row-item', owner);
    frag.append(s);
  }
  for (const item of list) {
    const el = document.createElement('div');
    el.className = template.className;
    el.setAttribute('role', 'menuitem');
    el.setAttribute('tabindex', '-1');
    el.setAttribute('data-claudia-row-item', owner);
    el.textContent = item.label;
    const activate = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(menu);
      item.run(row);
    };
    el.addEventListener('click', activate);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') activate(e);
    });
    frag.append(el);
  }
  // Claude's items are sometimes wrapped in a group; add ours after the last one.
  const last = [...menu.querySelectorAll('[role="menuitem"]')].pop()!;
  const parent = last.parentElement === menu || !last.parentElement ? menu : last.parentElement;
  parent.append(frag);
}
