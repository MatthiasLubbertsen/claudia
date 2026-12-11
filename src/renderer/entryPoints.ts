// Ways into Claudia Settings from Claude's own UI, the way Slick sits inside
// Slack's Preferences (the page itself is settingsPane.ts):
//   - "Claudia Settings" in the account menu (bottom-left), under Settings;
//   - a "Claudia" entry at the bottom of Claude's Settings dialog.
// Both are copies of Claude's own items, so they look native. They're found by
// attributes, not text, so they work in any language. Part of the runtime,
// not a plugin: they're how you get back in after turning plugins off.

const SVG_NS = 'http://www.w3.org/2000/svg';
const MARK = 'data-claudia-entry';

const STYLE = `
[${MARK}="account"]:hover { background: var(--df-hover, color-mix(in srgb, currentColor 8%, transparent)); }
[${MARK}] svg { width: 1em; height: 1em; display: block; }
[${MARK}$="-label"] { font-size: 12px; line-height: 16px; letter-spacing: .02em; color: color-mix(in srgb, currentColor 55%, transparent); user-select: none; white-space: nowrap; }
`;

/** A small puzzle piece: Claudia's "mods" mark, drawn in the current text color. */
function icon(d = 'M3 6h4.5a3 3 0 1 1 6 0H18v4.5a3 3 0 1 1 0 6V21h-4.5a3 3 0 1 0-6 0H3z'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}

function swapIcon(el: Element, d?: string) {
  const glyph = el.querySelector('[data-cds="Icon"]');
  if (!glyph) return;
  glyph.textContent = '';
  glyph.append(icon(d));
}

/** The child that holds an item's text (not its icon or its shortcut). */
function labelOf(el: Element): Element | null {
  for (const c of el.querySelectorAll('span')) {
    if (c.querySelector('span, kbd, svg') || c.closest('[data-cds="Shortcut"], [data-cds="Icon"]')) continue;
    if (c.textContent?.trim()) return c;
  }
  return null;
}

function strip(el: Element, attrs: string[]) {
  for (const a of attrs) el.removeAttribute(a);
  for (const d of el.querySelectorAll('[id]')) d.removeAttribute('id');
}

function closeMenu(menu: Element) {
  const esc = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true };
  menu.dispatchEvent(new KeyboardEvent('keydown', esc));
}

/** Ctrl+, → Ctrl+Shift+, (⌘, → ⇧⌘, on a Mac), reusing Claude's own key caps. */
function addShift(shortcut: Element) {
  const keys = shortcut.querySelectorAll('kbd');
  const last = keys[keys.length - 1];
  if (!last) return;
  const mac = /⌘/.test(shortcut.textContent ?? '');
  const shift = last.cloneNode(false) as HTMLElement;
  shift.textContent = mac ? '⇧' : 'Shift';
  const plus = keys[0]?.nextElementSibling;
  if (!mac && plus && plus.tagName !== 'KBD') {
    last.before(shift, plus.cloneNode(true));
  } else {
    keys[0]!.before(shift);
  }
}

function accountItem(menu: Element, open: (tab?: string) => void) {
  if (menu.querySelector(`[${MARK}]`)) return;
  const settings = menu.querySelector('[role="menuitem"][data-testid="user-menu-settings"]');
  if (!settings) return;
  const item = settings.cloneNode(true) as HTMLElement;
  strip(item, ['id', 'data-testid', 'data-highlighted', 'data-cds-opens-dialog', 'aria-describedby']);
  item.setAttribute(MARK, 'account');
  item.setAttribute('aria-keyshortcuts', 'Control+Shift+,');
  item.setAttribute('data-cds-shortcut', 'Control+Shift+,');
  const label = labelOf(item);
  if (label) label.textContent = 'Claudia Settings';
  swapIcon(item);
  const shortcut = item.querySelector('[data-cds="Shortcut"]');
  if (shortcut) addShift(shortcut);

  const activate = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    closeMenu(menu);
    open();
  };
  item.addEventListener('click', activate);
  item.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') activate(e);
  });
  // Claude marks the item under the pointer with data-highlighted; do the same.
  item.addEventListener('pointerenter', () => {
    for (const other of menu.querySelectorAll('[data-highlighted]')) other.removeAttribute('data-highlighted');
    item.setAttribute('data-highlighted', '');
  });
  item.addEventListener('pointerleave', () => item.removeAttribute('data-highlighted'));
  settings.after(item);
}

/** `icon`: SVG path data (24x24, stroked) for the entry's glyph; default is Claudia's puzzle piece. */
export type NavSection = { heading?: string };
export type NavEntry = { id?: string; label: string; title?: string; icon?: string; run(): void };

/**
 * Adds a section of entries at the bottom of Claude's Settings dialog nav,
 * cloned from Claude's own buttons so they look native. `mark` names the section.
 */
export function addSettingsNavSection(nav: Element, mark: string, entries: NavEntry[], opts: NavSection = {}) {
  if (!entries.length || nav.querySelector(`[${MARK}="${mark}"]`)) return;
  const lists = [...nav.querySelectorAll('ul')].filter((u) => !u.hasAttribute(MARK));
  const lastList = lists[lists.length - 1];
  if (!lastList) return;
  const sample = [...lastList.children].find((li) => li.querySelector('button') && !li.querySelector('[aria-current]')) ?? lastList.lastElementChild;
  const divider = [...nav.querySelectorAll('ul + div[aria-hidden="true"]')][0];
  if (!sample) return;

  const list = lastList.cloneNode(false) as HTMLElement;
  list.setAttribute(MARK, mark);
  for (const entry of entries) {
    const li = sample.cloneNode(true) as HTMLElement;
    strip(li, ['data-testid']);
    const button = li.querySelector('button');
    if (!button) continue;
    strip(button, ['aria-current', 'data-selected', 'aria-controls']);
    const label = labelOf(button);
    if (label) label.textContent = entry.label;
    swapIcon(button, entry.icon);
    if (entry.id) button.setAttribute('data-claudia-tab', entry.id);
    if (entry.title) button.title = entry.title;
    button.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      entry.run();
    });
    list.append(li);
  }
  const parts: Node[] = [];
  if (divider) {
    const line = () => {
      const d = divider.cloneNode(true) as HTMLElement;
      strip(d, [MARK]);
      return d;
    };
    if (opts.heading) {
      // ---- Claudia ----: the label sits in the middle of the divider line, with a gap either side.
      const cs = getComputedStyle(divider);
      const row = document.createElement('div');
      row.setAttribute(MARK, `${mark}-divider`);
      row.setAttribute('aria-hidden', 'true');
      row.style.cssText = `display:flex;align-items:center;gap:8px;margin:0 ${cs.marginRight} 0 ${cs.marginLeft}`;
      const label = document.createElement('span');
      label.setAttribute(MARK, `${mark}-label`);
      label.textContent = opts.heading;
      const l = line();
      const r = line();
      for (const x of [l, r]) x.style.cssText = 'flex:1 1 0;min-width:0;margin:0';
      row.append(l, label, r);
      parts.push(row);
    } else {
      const d = line();
      d.setAttribute(MARK, `${mark}-divider`);
      parts.push(d);
    }
  }
  parts.push(list);
  // Claudia's own entry stays last.
  const claudia = nav.querySelector(`[${MARK}="settings-nav-divider"]`) ?? nav.querySelector(`[${MARK}="settings-nav"]`);
  if (claudia && mark !== 'settings-nav') claudia.before(...parts);
  else ([...nav.querySelectorAll(`ul[${MARK}]`)].pop() ?? lastList).after(...parts);
}

/** Claudia's own section at the very bottom of Claude's Settings nav, after a divider, like Slick's tabs in Slack's Preferences. */
export const CLAUDIA_TABS = [
  { id: 'plugins', label: 'Claudia plugins', icon: undefined },
  { id: 'themes', label: 'Themes', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7a5 5 0 0 1 0 10z' },
  { id: 'updates', label: 'Updates', icon: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8 M21 3v5h-5 M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16 M8 16H3v5' },
] as const;

function settingsNavEntry(nav: Element, open: (tab?: string) => void) {
  addSettingsNavSection(nav, 'settings-nav', CLAUDIA_TABS.map((t) => ({ id: t.id, label: t.label, icon: t.icon, run: () => open(t.id) })), { heading: 'Claudia' });
}

export function installEntryPoints(open: (tab?: string) => void) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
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
      // Claude changed its markup; the shortcut and the Claudia menu still work.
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
