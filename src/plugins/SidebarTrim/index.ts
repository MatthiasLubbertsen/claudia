// Chat view: a "More" row at the bottom of the sidebar list, like the Code view has. Hover it for the
// hidden items and "Edit sidebar…", which opens a dialog with a checkbox per item. The menu and dialog
// are copies of Claude's own (templates.json, captured from the Code view's), so they look native.
// Items are keyed by Claude's own data-nav-item id, so it works in any language. In the Code view Claude
// has its own More and Edit sidebar, so this stays out of the way there. Chat rows (data-row-key) are untouched.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import { press } from '../../renderer/press.ts';
import tpl from './templates.json';

const HIDE = 'data-claudia-trim';
const MORE = 'data-claudia-more';
const LAYER = 'data-claudia-trim-layer';
const NAV = '[data-nav-item]';
const STYLE = `[${HIDE}] { display: none !important; }`;
// Used only if the sidebar has no native "More" to copy the glyph from.
const DOTS = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';

type Item = { key: string; label: string; el: Element; wrap: Element; icon: string };

const wrapperOf = (el: Element) => el.closest('[data-row]') ?? el;
const iconOf = (el: Element) => el.querySelector('[data-cds="Icon"]')?.innerHTML ?? '';
// Claude draws its icons with an icon font, so an item's text starts with a private-use glyph: skip the icons and any badge ("Beta").
const PUA = /[\uE000-\uF8FF]/g;
function labelOf(el: Element): string {
  const leaves = [...el.querySelectorAll('*')].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.replace(PUA, '').trim());
  const text = leaves[0]?.textContent ?? el.getAttribute('aria-label') ?? el.textContent ?? '';
  return text.replace(PUA, '').trim().slice(0, 60);
}

function navItems(): Item[] {
  const out: Item[] = [];
  for (const el of document.querySelectorAll(NAV)) {
    const id = el.getAttribute('data-nav-item');
    if (!id || id === 'more' || el.closest('[data-row-key]') || el.closest(`[${MORE}]`)) continue;
    out.push({ key: `nav:${id}`, label: labelOf(el) || id, el, wrap: wrapperOf(el), icon: iconOf(el) });
  }
  return out;
}

export function parseHidden(raw: unknown): { key: string; label: string }[] {
  try {
    const v = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(v) ? v.filter((x) => x && typeof x.key === 'string').map((x) => ({ key: x.key, label: String(x.label ?? x.key) })) : [];
  } catch {
    return [];
  }
}

const parse = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

/** A Claude "portal": the wrapper its menus and dialogs sit in, carrying the theme scope. */
function portal(): HTMLElement {
  const p = document.createElement('div');
  p.className = tpl.portalClass;
  p.setAttribute(LAYER, '');
  p.setAttribute('data-cds-portal', '');
  p.setAttribute('data-mode', document.documentElement.getAttribute('data-mode') ?? 'light');
  p.setAttribute('data-platform', 'desktop');
  p.setAttribute('data-font', 'system');
  p.style.cssText = '--cds-layer-base:100;';
  return p;
}

export default class SidebarTrim extends ClaudiaPlugin {
  private menu: HTMLElement | null = null;
  private dialog: HTMLElement | null = null;
  private closeTimer = 0;
  private moreIcon = '';

  start() {
    this.api.setStyle(STYLE, 'trim');
    const signal = this.api.signal;
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (this.menu && !(e.target instanceof Node && (this.menu.contains(e.target) || (e.target as Element).closest?.(`[${MORE}]`)))) this.closeMenu();
      },
      { capture: true, signal },
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return;
        if (this.dialog) this.closeDialog();
        else this.closeMenu();
      },
      { signal },
    );
    window.addEventListener('blur', () => this.closeMenu(), { signal });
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

  private hidden() {
    return parseHidden(this.config.hidden);
  }

  private save(list: { key: string; label: string }[]) {
    (this.config as Record<string, unknown>).hidden = JSON.stringify(list);
    this.sync();
    void this.api.settings.set('hidden', JSON.stringify(list));
  }

  private sync() {
    this.apply();
    this.ensureMore();
  }

  /** Marks the hidden items' rows (so the gap goes too). */
  private apply() {
    const keys = new Set(this.hidden().map((h) => h.key));
    const want = new Set<Element>();
    if (keys.size) for (const it of navItems()) if (keys.has(it.key)) want.add(it.wrap);
    for (const el of document.querySelectorAll(`[${HIDE}]`)) if (!want.has(el)) el.removeAttribute(HIDE);
    for (const el of want) if (!el.hasAttribute(HIDE)) el.setAttribute(HIDE, '');
  }

  /** The Chat sidebar's own "More" row, after the last item (the Code view has a native one). */
  private ensureMore() {
    const mine = document.querySelector<HTMLElement>(`[${MORE}]`);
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
    const last = items[items.length - 1]!.wrap;
    if (mine && last.nextElementSibling === mine) return;
    mine?.remove();
    last.after(this.makeMore(items));
  }

  private makeMore(items: Item[]): HTMLElement {
    // Copy a plain row (one line of text, so no badge comes along).
    const src = items.find((i) => !i.wrap.hasAttribute(HIDE) && i.label && [...i.el.querySelectorAll('*')].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.replace(PUA, '').trim()).length === 1) ?? items[0]!;
    const row = src.wrap.cloneNode(true) as HTMLElement;
    row.removeAttribute(HIDE);
    row.setAttribute(MORE, '');
    for (const n of [row, ...row.querySelectorAll('*')]) {
      for (const a of ['data-nav-item', 'data-row-key', 'aria-current', 'data-selected', 'data-active', 'id', 'href', 'data-testid']) n.removeAttribute(a);
    }
    const icon = row.querySelector('[data-cds="Icon"]');
    if (icon) {
      if (this.moreIcon) icon.innerHTML = this.moreIcon;
      else icon.innerHTML = DOTS;
    }
    // Label: the first leaf of text outside the icon becomes "More"; any other text (a badge) goes.
    const leaves = [...row.querySelectorAll('*')].filter((e) => !e.children.length && !e.closest('[data-cds="Icon"]') && e.textContent?.trim());
    if (leaves[0]) leaves[0].textContent = 'More';
    for (const extra of leaves.slice(1)) extra.remove();
    const button = row.querySelector('button') ?? row;
    button.setAttribute('aria-haspopup', 'menu');
    row.addEventListener('pointerenter', () => {
      clearTimeout(this.closeTimer);
      this.openMenu(row);
    });
    row.addEventListener('pointerleave', () => this.scheduleClose());
    row.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openMenu(row);
      },
      true,
    );
    return row;
  }

  private scheduleClose() {
    clearTimeout(this.closeTimer);
    this.closeTimer = window.setTimeout(() => this.closeMenu(), 250);
  }

  private closeMenu() {
    this.menu?.closest(`[${LAYER}]`)?.remove();
    this.menu = null;
  }

  private openMenu(anchor: Element) {
    if (this.menu || this.dialog) return;
    const keys = new Set(this.hidden().map((h) => h.key));
    const hiddenNow = navItems().filter((i) => keys.has(i.key));
    const menu = parse(tpl.menu);
    const scroll = menu.querySelector('[data-cds-sheet-scroll]')!;
    const [itemT, editT] = [...menu.querySelectorAll('[role="menuitem"]')] as HTMLElement[];
    const sepT = menu.querySelector('[role="separator"]')!;
    scroll.replaceChildren();
    const wire = (el: HTMLElement, run: () => void) => {
      el.addEventListener('pointerenter', () => {
        for (const o of menu.querySelectorAll('[data-highlighted]')) o.removeAttribute('data-highlighted');
        el.setAttribute('data-highlighted', '');
      });
      el.addEventListener('pointerleave', () => el.removeAttribute('data-highlighted'));
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closeMenu();
        run();
      });
      el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && el.click());
    };
    const setLabel = (el: HTMLElement, text: string) => {
      const l = el.querySelector('.truncate');
      if (l) l.textContent = text;
    };
    for (const it of hiddenNow) {
      const el = itemT!.cloneNode(true) as HTMLElement;
      setLabel(el, it.label);
      const ic = el.querySelector('[data-cds="Icon"]');
      if (ic) ic.innerHTML = it.icon;
      wire(el, () => press(it.el as HTMLElement));
      scroll.append(el);
    }
    if (hiddenNow.length) scroll.append(sepT.cloneNode(true));
    const edit = editT!.cloneNode(true) as HTMLElement;
    setLabel(edit, 'Edit sidebar…');
    wire(edit, () => this.openDialog());
    scroll.append(edit);

    const layer = portal();
    layer.style.position = 'fixed';
    layer.style.zIndex = '140';
    layer.append(menu);
    layer.addEventListener('pointerenter', () => clearTimeout(this.closeTimer));
    layer.addEventListener('pointerleave', () => this.scheduleClose());
    document.body.append(layer);
    const a = anchor.getBoundingClientRect();
    const r = layer.getBoundingClientRect();
    layer.style.left = `${Math.min(a.right + 6, innerWidth - r.width - 8)}px`;
    layer.style.top = `${Math.max(8, Math.min(a.top - 6, innerHeight - r.height - 8))}px`;
    this.menu = menu;
  }

  private closeDialog() {
    this.dialog?.closest(`[${LAYER}]`)?.remove();
    this.dialog = null;
  }

  private openDialog() {
    this.closeDialog();
    const items = navItems();
    const keys = () => new Set(this.hidden().map((h) => h.key));
    const dlg = parse(tpl.dialog);
    const group = dlg.querySelector('[role="group"]')!;
    const spans = [...group.querySelectorAll(':scope > [role="checkbox"]')] as HTMLElement[];
    const inputs = [...group.querySelectorAll(':scope > input')] as HTMLInputElement[];
    const checkedIdx = spans.findIndex((s) => s.hasAttribute('data-checked'));
    const uncheckedIdx = spans.findIndex((s) => s.hasAttribute('data-unchecked'));
    const base = { span: spans[checkedIdx >= 0 ? checkedIdx : 0]!, input: inputs[checkedIdx >= 0 ? checkedIdx : 0]! };
    group.replaceChildren();
    const setState = (span: HTMLElement, input: HTMLInputElement, on: boolean) => {
      span.removeAttribute('data-checked');
      span.removeAttribute('data-unchecked');
      span.setAttribute(on ? 'data-checked' : 'data-unchecked', '');
      span.setAttribute('aria-checked', String(on));
      input.checked = on;
    };
    void uncheckedIdx;
    for (const it of items) {
      const span = base.span.cloneNode(true) as HTMLElement;
      const input = base.input.cloneNode(true) as HTMLInputElement;
      const lab = span.querySelector('.ps-1');
      if (lab) {
        const ic = lab.querySelector('[data-cds="Icon"]');
        if (ic) ic.innerHTML = it.icon;
        for (const n of [...lab.childNodes]) if (n.nodeType === Node.TEXT_NODE) n.remove();
        lab.append(it.label);
      }
      setState(span, input, !keys().has(it.key));
      const toggle = () => {
        const wasOn = span.hasAttribute('data-checked');
        const rest = this.hidden().filter((h) => h.key !== it.key);
        this.save(wasOn ? [...rest, { key: it.key, label: it.label }] : rest);
        setState(span, input, !wasOn);
      };
      span.addEventListener('click', (e) => {
        e.preventDefault();
        toggle();
      });
      span.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle();
        }
      });
      group.append(span, input);
    }
    const layer = portal();
    const backdrop = document.createElement('div');
    backdrop.className = tpl.backdropClass;
    backdrop.addEventListener('pointerdown', () => this.closeDialog());
    layer.append(backdrop, dlg);
    for (const b of dlg.querySelectorAll('button')) b.addEventListener('click', () => this.closeDialog());
    document.body.append(layer);
    this.dialog = dlg;
    dlg.focus();
  }
}
