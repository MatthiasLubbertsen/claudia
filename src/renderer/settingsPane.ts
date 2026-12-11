// Claudia Settings, shown inside Claude's own Settings dialog as one more page
// ("Claudia" at the bottom of its list), built from Claude's own Settings parts
// (see kit.ts) so it looks like Claude and follows its theme. If the dialog can't
// be found (Claude changed it), it opens in a dialog of its own instead.

import type { ClaudiaSettings, Setting, SettingValue } from '../shared/settings.ts';
import { pluginConfig } from '../shared/settings.ts';
import type { PluginMeta } from '../shared/Plugin.ts';
import type { PullInfo, UpdaterStatus } from '../main/updater.ts';
import type { Channel } from '../shared/updates.ts';
import { currentKit, fromHtml, type Kit } from './kit.ts';
import { press } from './press.ts';

type ThemeInfo = { id: string; source: string; name: string; description: string; swatches: string[] };
type IconData = { theme: 'light' | 'dark'; tiles: { id: string; label: string; detail: string; src: string }[]; custom: string | null };
type State = {
  settings: ClaudiaSettings;
  metas: (PluginMeta & { hasMain: boolean })[];
  themes: ThemeInfo[];
  userPlugins: { folder: string; problems: { folder: string; error: string }[] };
  info: {
    claudiaVersion: string;
    claudeVersion: string;
    claudeKind: string;
    claudePath: string;
    electron: string;
    platform: string;
    safeMode: boolean;
    home: string;
    lastFailSafe: { at: number; reason: string; detail: string } | null;
  };
};

export type UiCall = (name: string, ...args: unknown[]) => Promise<any>;

const MARK = 'data-claudia-pane';
const HIDDEN = 'data-claudia-hidden';

const STYLE = `
[${HIDDEN}] { display: none !important; }
[${MARK}] .claudia-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; padding-block: 12px; }
[${MARK}] .claudia-tile {
  all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 2px; padding: 10px; border-radius: 12px;
  background: var(--cds-surface-2, transparent); box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); color: var(--cds-text-primary, inherit);
}
[${MARK}] .claudia-tile:hover { box-shadow: inset 0 0 0 1px var(--cds-border-strong, rgba(127,127,127,.5)); }
[${MARK}] .claudia-tile[aria-checked="true"] { box-shadow: inset 0 0 0 2px var(--cds-fill-accent, currentColor); }
[${MARK}] .claudia-tile:focus-visible { outline: 2px solid var(--cds-fill-accent, currentColor); outline-offset: 2px; }
[${MARK}] .claudia-tile small, [${MARK}] .claudia-note { color: var(--cds-text-secondary, inherit); font-size: 12px; }
[${MARK}] .claudia-swatches { display: flex; height: 30px; border-radius: 8px; overflow: hidden; margin-bottom: 6px; box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); }
[${MARK}] .claudia-swatches i { flex: 1; }
[${MARK}] .claudia-tile img { width: 56px; height: 56px; margin-bottom: 4px; }
[${MARK}] .claudia-tile.add .plus { width: 56px; height: 56px; margin-bottom: 4px; display: grid; place-items: center; font-size: 26px; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.4)); }
[${MARK}] .claudia-sub { padding-inline-start: 16px; border-inline-start: 2px solid var(--cds-border, rgba(127,127,127,.25)); margin-inline-start: 4px; }
[${MARK}] .claudia-controls { display: flex; align-items: center; gap: 10px; }
[${MARK}] .claudia-warn { color: var(--cds-text-warning, var(--cds-text-accent, inherit)); font-size: 12px; margin: 6px 0 0; }
[${MARK}] .claudia-pull { box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); border-radius: 10px; padding: 10px 12px; margin-top: 8px; }
[${MARK}] .claudia-banner { background: var(--cds-surface-2, transparent); box-shadow: inset 0 0 0 1px var(--cds-border, rgba(127,127,127,.25)); border-radius: 10px; padding: 10px 14px; margin-bottom: 12px; }
[${MARK}] textarea.claudia-area { height: auto; min-height: 110px; padding-block: 8px; width: 100%; font-family: var(--cds-font-mono, monospace); font-size: 12px; resize: vertical; }
[${MARK}] select.claudia-select { width: 14rem; }
[${MARK}] button.claudia-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; text-align: start; cursor: pointer; }
[${MARK}] button.claudia-select:disabled { opacity: .5; cursor: default; }
[${MARK}] button.claudia-select svg { flex: none; opacity: .7; }
[data-claudia-menu] { position: fixed; z-index: 2147483001; }
[${MARK}] progress { width: 160px; accent-color: var(--cds-fill-accent, currentColor); }
[${MARK}] dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; padding-block: 12px; }
[${MARK}] dt { color: var(--cds-text-secondary, inherit); }
[${MARK}] dd { margin: 0; word-break: break-all; }
[${MARK}] input[type=color] { width: 44px; height: 28px; padding: 2px; border-radius: 8px; border: 0; background: transparent; }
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

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'className') el.className = v;
    else if (k in el && k !== 'list') (el as any)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

type PullState = { open: boolean; input: string; busy: boolean; info: PullInfo | null; error: string };
const IMPORT_ERRORS: Record<string, string> = {
  unreadable: "That file isn't a picture Claudia can read. Try a PNG or JPEG.",
  failed: "Couldn't save that picture. See the logs.",
};

/** The page itself: state, rendering, and talking to main. One instance per open. */
export type TabId = 'plugins' | 'user-plugins' | 'themes' | 'updates';
const TAB_IDS: readonly string[] = ['plugins', 'user-plugins', 'themes', 'updates'];
const asTab = (t?: string): TabId => (TAB_IDS.includes(t ?? '') ? (t as TabId) : 'plugins');

class Pane {
  state!: State;
  updates: UpdaterStatus | null = null;
  kit: Kit;
  scroll: HTMLElement;
  expanded = new Set<string>();
  query = '';
  pr: PullState = { open: false, input: '', busy: false, info: null, error: '' };
  icons: { data: IconData | null; key: string; loading: string; error: string } = { data: null, key: '', loading: '', error: '' };
  private timer = 0;

  /** One page per Claudia tab in Claude's Settings nav; the fallback overlay shows them all ('all'). */
  constructor(
    private ui: UiCall,
    dialog: ParentNode | null,
    private tab: TabId | 'all' = 'plugins',
  ) {
    this.kit = currentKit(dialog);
    // The layout is inline too: if Claude's utility classes aren't in this page's CSS the pane must still scroll and have padding.
    this.scroll = h('div', { className: this.kit.scroll, style: 'flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:var(--cds-pad-lg,16px);scrollbar-gutter:stable' });
  }

  async start() {
    const [s, u] = await Promise.all([this.ui('get'), this.ui('updates')]);
    if (!s) {
      this.scroll.replaceChildren(h('p', {}, 'Claudia Settings could not load. See the logs.'));
      return;
    }
    this.state = s;
    this.updates = u;
    this.render();
  }

  onEvent(event: string, payload: any) {
    if (!this.state) return;
    if (event === 'changed') {
      this.state.settings = payload;
      // Don't rebuild while someone is typing in a field.
      const a = document.activeElement;
      if (a && this.scroll.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && (a as HTMLInputElement).type !== 'checkbox') return;
      this.render();
    } else if (event === 'updates') {
      this.updates = payload;
      const a = document.activeElement;
      if (a && this.scroll.contains(a) && a.tagName === 'INPUT' && (a as HTMLInputElement).type === 'text') return;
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

  private closeMenu: () => void = () => {};

  dropdown(options: { value: string; label: string }[], value: string, onChange: (v: string) => void, opts: { disabled?: boolean } = {}): HTMLButtonElement {
    const current = options.find((o) => o.value === value)?.label ?? value;
    const chevron = '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>';
    const check = '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>';
    const field = fromHtml<HTMLInputElement>(this.kit.inputHtml);
    const trigger = h('button', { type: 'button', className: `${field.className} claudia-select`, disabled: !!opts.disabled, 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
    if (field.hasAttribute('data-cds')) trigger.setAttribute('data-cds', field.getAttribute('data-cds')!);
    trigger.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>${chevron}`;
    trigger.firstElementChild!.textContent = current;

    const open = () => {
      this.closeMenu();
      const items: HTMLElement[] = [];
      const scroll = h('div', { className: this.kit.menuScroll, role: 'group' });
      for (const o of options) {
        const item = h('div', { className: this.kit.menuItem, role: 'menuitemradio', 'aria-checked': String(o.value === value), tabindex: '-1' });
        item.innerHTML = `<span style="flex:1;min-width:0"></span><span style="display:flex;width:16px;margin-inline-start:12px;color:var(--cds-fill-accent)">${o.value === value ? check : ''}</span>`;
        item.firstElementChild!.textContent = o.label;
        item.addEventListener('mouseenter', () => highlight(item));
        item.addEventListener('click', () => (close(), o.value !== value && onChange(o.value)));
        items.push(item);
        scroll.append(item);
      }
      const menu = h('div', { className: this.kit.menu, role: 'menu', 'data-claudia-menu': '', tabindex: '-1' }, scroll);
      const highlight = (item: HTMLElement | undefined) => {
        for (const i of items) i.toggleAttribute('data-highlighted', i === item);
        item?.scrollIntoView({ block: 'nearest' });
      };
      const rect = trigger.getBoundingClientRect();
      menu.style.minWidth = `${Math.round(rect.width)}px`;
      menu.style.maxHeight = `${Math.max(120, window.innerHeight - rect.bottom - 16)}px`;
      menu.style.left = `${Math.round(rect.left)}px`;
      menu.style.top = `${Math.round(rect.bottom + 4)}px`;
      // Inside Claude's Settings dialog: it makes everything outside itself inert.
      (dialogEl() ?? document.body).append(menu);
      trigger.setAttribute('aria-expanded', 'true');
      highlight(items[Math.max(0, options.findIndex((o) => o.value === value))]);
      const onDown = (e: Event) => {
        if (!menu.contains(e.target as Node) && !trigger.contains(e.target as Node)) close();
      };
      const onKey = (e: KeyboardEvent) => {
        const at = items.findIndex((i) => i.hasAttribute('data-highlighted'));
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); trigger.focus(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); highlight(items[Math.min(items.length - 1, at + 1)]); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(items[Math.max(0, at - 1)]); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); items[Math.max(0, at)]?.click(); }
        else if (e.key === 'Tab') close();
      };
      const onScroll = (e: Event) => !menu.contains(e.target as Node) && close();
      const close = () => {
        document.removeEventListener('pointerdown', onDown, true);
        document.removeEventListener('keydown', onKey, true);
        document.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', close);
        menu.remove();
        trigger.setAttribute('aria-expanded', 'false');
        this.closeMenu = () => {};
      };
      document.addEventListener('pointerdown', onDown, true);
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', close);
      this.closeMenu = close;
    };
    trigger.addEventListener('click', () => (trigger.getAttribute('aria-expanded') === 'true' ? this.closeMenu() : open()));
    return trigger;
  }

  // ---- Claude's parts ----

  group(title: string, ...children: Child[]) {
    const k = this.kit;
    const section = h('section', { className: k.titled, 'data-settings-section-titled': '' });
    section.append(fromHtml(k.groupHeader, { title }), h('div', { className: k.groupBody }, children));
    return section;
  }

  row(title: string, desc: string | null | Node, control: Child, opts: { wide?: boolean; note?: string } = {}) {
    const k = this.kit;
    const text = h(
      'div',
      { className: k.text, 'data-settings-text': '' },
      h('div', { className: k.titleWrap }, h('span', { className: k.titleSpan }, title)),
      desc ? h('div', { className: k.desc, 'data-settings-desc': '' }, desc) : null,
      opts.note ? h('div', { className: 'claudia-note' }, opts.note) : null,
    );
    const ctl = h('div', { className: k.control, 'data-settings-control': '' }, control);
    const row = h('div', { className: k.row, role: 'group', 'data-settings-row': '', 'data-settings-item': '' });
    if (opts.wide) {
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      ctl.style.display = 'block';
      ctl.style.width = '100%';
    }
    row.append(text, ctl);
    return row;
  }

  toggle(checked: boolean, onChange: (v: boolean) => void, label: string) {
    const el = fromHtml(this.kit.switchHtml);
    let on = checked;
    const paint = () => {
      for (const n of [el, ...el.querySelectorAll('span')]) {
        n.toggleAttribute('data-checked', on);
        n.toggleAttribute('data-unchecked', !on);
      }
      el.setAttribute('aria-checked', String(on));
    };
    el.setAttribute('aria-label', label);
    el.setAttribute('tabindex', '0');
    paint();
    const flip = () => {
      on = !on;
      paint();
      onChange(on);
    };
    el.addEventListener('click', flip);
    el.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flip();
      }
    });
    return el;
  }

  button(label: string, onclick: () => void, opts: { disabled?: boolean; title?: string } = {}) {
    const b = fromHtml<HTMLButtonElement>(this.kit.buttonHtml, { label });
    if (opts.title) b.title = opts.title;
    if (opts.disabled) {
      b.disabled = true;
      b.setAttribute('data-disabled', '');
    }
    b.addEventListener('click', (e) => {
      e.preventDefault();
      if (!opts.disabled) onclick();
    });
    return b;
  }

  /** Claude's text input, as an <input>, <select> or <textarea>. */
  field<T extends 'input' | 'select' | 'textarea'>(tag: T, props: Record<string, any> = {}): HTMLElementTagNameMap[T] {
    const base = fromHtml<HTMLInputElement>(this.kit.inputHtml);
    const el = h(tag, props);
    el.className = base.className;
    for (const a of ['data-cds']) if (base.hasAttribute(a)) el.setAttribute(a, base.getAttribute(a)!);
    return el;
  }

  // ---- Controls for plugin settings ----

  control(meta: PluginMeta, key: string, s: Setting, value: SettingValue): Node {
    const set = (v: unknown) => void this.ui('set-plugin', meta.id, key, v);
    switch (s.type) {
      case 'boolean':
        return this.toggle(value as boolean, set, s.label);
      case 'number': {
        const el = this.field('input', { type: 'number', value: String(value), min: s.min, max: s.max, step: s.step ?? 1, onchange: (e: Event) => set(Number((e.target as HTMLInputElement).value)) });
        el.style.width = '8rem';
        return el;
      }
      case 'text':
        return this.field('input', { type: 'text', value: String(value), placeholder: s.placeholder ?? '', maxLength: s.maxLength ?? 10000, onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
      case 'textarea':
        return this.field('textarea', { value: String(value), placeholder: s.placeholder ?? '', spellcheck: false, className: 'claudia-area', onchange: (e: Event) => set((e.target as HTMLTextAreaElement).value) });
      case 'color':
        return h('input', { type: 'color', value: String(value), onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
      case 'select': {
        const options = s.dynamicOptions === 'themes'
          ? [{ value: 'none', label: 'None (Claude default)' }, ...this.state.themes.map((t) => ({ value: t.id, label: t.name + (t.source === 'user' ? ' (yours)' : '') }))]
          : s.options;
        return this.dropdown(options, String(value), set);
      }
      case 'file': {
        const input = this.field('input', { type: 'text', value: String(value), placeholder: 'No file chosen', onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
        return h('div', { className: 'claudia-controls' }, input, this.button('Browse…', async () => {
          const file = await this.ui('pick-file', s.accept ?? []);
          if (file) set(file);
        }));
      }
    }
  }

  // ---- Groups ----

  pluginsGroup() {
    const rows: Child[] = [];
    const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (meta: PluginMeta) => {
      const hay = [meta.pluginName, meta.description, ...Object.values(meta.settings).flatMap((x) => [x.label, x.description ?? ''])].join(' ').toLowerCase();
      return words.every((w) => hay.includes(w));
    };
    const search = this.field('input', {
      type: 'search',
      value: this.query,
      placeholder: 'Search plugins',
      'aria-label': 'Search plugins',
      'data-claudia-search': '',
      oninput: (e: Event) => {
        this.query = (e.target as HTMLInputElement).value;
        this.render();
        const el = this.scroll.querySelector<HTMLInputElement>('[data-claudia-search]');
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      },
    });
    rows.push(this.row('Search', null, search));
    if (!words.length && !this.state.metas.some((m) => m.source === 'user')) {
      rows.push(this.row('Your own plugins', 'Plugins you add yourself live in a folder. Once it has one, a Your plugins tab shows up here.', this.button('Open plugins folder', () => void this.ui('action', 'open-plugins-folder'))));
    }
    for (const meta of this.state.metas) {
      if (meta.source === 'user' || (words.length && !matches(meta))) continue;
      rows.push(...this.pluginRows(meta));
    }
    if (words.length && rows.length === 1) rows.push(h('p', { className: 'claudia-note' }, 'No plugin matches that.'));
    return this.group('Claudia plugins', ...rows);
  }

  /** A plugin's row (switch, settings button) and, when open, its settings. */
  pluginRows(meta: PluginMeta, opts: { note?: string } = {}): Child[] {
    const rows: Child[] = [];
    const cfg = pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins[meta.id]);
    const keys = Object.keys(meta.settings).filter((k) => !meta.settings[k]!.hidden);
    const open = this.expanded.has(meta.id);
    const more = keys.length
      ? this.button(open ? 'Hide settings' : `Settings (${keys.length})`, () => {
          if (open) this.expanded.delete(meta.id);
          else this.expanded.add(meta.id);
          this.render();
        })
      : null;
    rows.push(
      this.row(meta.pluginName, meta.description, h('div', { className: 'claudia-controls' }, more, this.toggle(cfg.enabled, (v) => void this.ui('set-plugin', meta.id, 'enabled', v), `Turn ${meta.pluginName} on or off`)), { note: [opts.note, meta.note].filter(Boolean).join(' · ') || undefined }),
    );
    if (open) {
      rows.push(
        h('div', { className: 'claudia-sub' }, keys.map((k) => {
          const s = meta.settings[k]!;
          return this.row(s.label, s.description ?? null, this.control(meta, k, s, cfg[k] as SettingValue), { wide: s.type === 'textarea' });
        })),
      );
    }
    return rows;
  }

  userPluginsGroup() {
    const user = this.state.metas.filter((m) => m.source === 'user');
    const { folder, problems } = this.state.userPlugins;
    const a = (label: string, name: string) => this.button(label, () => void this.ui('action', name));
    return this.group(
      'Your plugins',
      this.state.info.safeMode ? h('div', { className: 'claudia-banner' }, 'Running without plugins (safe mode). Restart Claudia to turn them back on.') : null,
      h('p', { className: 'claudia-note', style: 'padding-block:8px' },
        'Plugins you add yourself, each in its own folder in the plugins folder, with a plugin.json and an index.js. They run inside the Claude page with the same access as Claudia\'s own plugins, so only add plugins you trust. A new plugin starts turned off.'),
      ...user.flatMap((meta) => this.pluginRows(meta, { note: [meta.version && `v${meta.version}`, meta.author && `by ${meta.author}`, meta.id.replace(/^user:/, '') + '/'].filter(Boolean).join(' · ') })),
      !user.length && !problems.length ? h('p', { className: 'claudia-note' }, 'No plugins in the folder yet.') : null,
      ...problems.map((p) => this.row(p.folder, h('span', { className: 'claudia-warn' }, `Not loaded: ${p.error}.`), null)),
      this.row('Plugins folder', folder, h('div', { className: 'claudia-controls' }, a('Open folder', 'open-plugins-folder'), a('Reload plugins', 'reload-user-plugins')), { note: 'Reload plugins reads the folder again and reloads Claude.' }),
    );
  }

  themesGroup() {
    const meta = this.state.metas.find((m) => m.id === 'Themes');
    const cfg = meta && pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins.Themes);
    const current = cfg?.enabled ? String(cfg.theme) : 'none';
    const pick = async (id: string) => {
      await this.ui('set-plugin', 'Themes', 'theme', id);
      if (id !== 'none' && !cfg?.enabled) await this.ui('set-plugin', 'Themes', 'enabled', true);
    };
    const tile = (id: string, name: string, desc: string, swatches: string[]) =>
      h(
        'button',
        { type: 'button', role: 'radio', 'aria-checked': String(id === current), className: 'claudia-tile', onclick: () => void pick(id) },
        h('div', { className: 'claudia-swatches' }, (swatches.length ? swatches : ['#faf9f5', '#f0eee6', '#1f1e1d', '#c96442']).map((c) => {
          const i = h('i');
          i.style.background = c;
          return i;
        })),
        h('b', {}, name),
        h('small', {}, desc),
      );
    return this.group(
      'Themes',
      h('div', { className: 'claudia-grid', role: 'radiogroup', 'aria-label': 'Theme' }, tile('none', 'Claude default', 'No theme', []), this.state.themes.map((t) => tile(t.id, t.name, t.description || (t.source === 'user' ? 'Your theme' : ''), t.swatches))),
      this.row('Your own themes', 'Drop .json theme files into the themes folder. They show up here after you reopen Settings.', this.button('Open themes folder', () => void this.ui('action', 'open-themes-folder'))),
    );
  }

  private async loadIcons(appearance: string, force = false) {
    const ic = this.icons;
    if (!force && (ic.key === appearance || ic.loading === appearance)) return;
    ic.loading = appearance;
    const data = await this.ui('app-icon', 'tiles', appearance);
    ic.loading = '';
    ic.data = data;
    ic.key = appearance;
    this.render();
  }

  appIconGroup() {
    const meta = this.state.metas.find((m) => m.id === 'AppIcon');
    if (!meta) return null;
    const cfg = pluginConfig(meta.settings, meta.defaultEnabled, this.state.settings.plugins.AppIcon);
    const appearance = String(cfg.appearance);
    const selected = cfg.enabled ? String(cfg.icon) : 'claudia';
    const ic = this.icons;
    if (ic.key !== appearance) void this.loadIcons(appearance);
    const data = ic.key === appearance ? ic.data : null;
    const set = (key: string, value: unknown) => this.ui('set-plugin', 'AppIcon', key, value);
    const pick = async (id: string) => {
      await set('icon', id);
      if (!cfg.enabled) await set('enabled', true);
    };
    const upload = async () => {
      const r = await this.ui('app-icon', 'import');
      ic.error = IMPORT_ERRORS[r] ?? '';
      await this.loadIcons(appearance, true);
    };
    const remove = async () => {
      if (!confirm('Remove your picture? Claudia goes back to its own icon if you were using it.')) return;
      const ok = await this.ui('app-icon', 'remove');
      ic.error = ok ? '' : "Couldn't remove your picture. See the logs.";
      await this.loadIcons(appearance, true);
    };
    const tile = (id: string, label: string, detail: string, src: string, onMenu?: () => void) =>
      h(
        'button',
        { type: 'button', role: 'radio', 'aria-checked': String(selected === id), className: 'claudia-tile', onclick: () => void pick(id), oncontextmenu: onMenu && ((e: Event) => (e.preventDefault(), onMenu())) },
        h('img', { src, alt: '' }),
        h('b', {}, label),
        h('small', {}, detail),
      );
    const grid = data
      ? h(
          'div',
          { className: 'claudia-grid', role: 'radiogroup', 'aria-label': 'App icon' },
          data.tiles.map((t) => tile(t.id, t.label, t.detail, this.assetSrc(t.src))),
          data.custom && tile('custom', 'Your picture', 'Right-click to remove', data.custom, () => void remove()),
          h('button', { type: 'button', className: 'claudia-tile add', onclick: () => void upload() }, h('span', { className: 'plus' }, '+'), h('b', {}, data.custom ? 'Another picture…' : 'Your picture…'), h('small', {}, 'PNG or JPEG, square works best')),
        )
      : h('p', { className: 'claudia-note' }, 'Loading…');
    const light = this.dropdown([{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], String(appearance), (v) => void set('appearance', v));
    return this.group(
      'App icon',
      grid,
      ic.error ? h('p', { className: 'claudia-warn' }, ic.error) : null,
      this.row('Light or dark', 'System follows your taskbar, and switches when it does.', light),
      this.row('In the tray too', "Shows it instead of Claude's tray icon. Claude's own icon keeps Claude's.", this.toggle(cfg.tray === true, (v) => void set('tray', v), 'Use it in the tray too')),
      this.row('Use the App Icon plugin', "Off: Claudia's own icon, and Claude's tray icon.", this.toggle(cfg.enabled, (v) => void set('enabled', v), 'Use the App Icon plugin')),
      this.state.info.platform === 'win32' ? h('p', { className: 'claudia-note' }, 'Pinned and Start menu shortcuts follow a few seconds later. If a pinned Claudia keeps its old icon, unpin it and pin it again.') : null,
    );
  }

  /** Built-in tiles name files in Claudia's app folder; the page reaches them over claudia://. */
  private assetSrc(src: string) {
    if (/^(data:|https?:|claudia:)/.test(src)) return src;
    return (window.__claudiaRuntime?.data.assetBase ?? '') + src.replace(/^assets\//, '').split('/').map(encodeURIComponent).join('/');
  }

  private ago(t: number): string {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60_000);
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
  }

  private buildLine(b: UpdaterStatus['running'], builtin: string): string {
    if (!b) return `v${builtin}, the installed copy`;
    return b.label + (b.title ? ` · ${b.title}` : '') + (b.author ? ` (by ${b.author})` : '');
  }

  private async lookupPr() {
    const pr = this.pr;
    const n = Number(pr.input.replace(/^#/, '').trim());
    pr.info = null;
    pr.error = '';
    if (!Number.isInteger(n) || n <= 0) {
      pr.error = 'Type a pull request number, like 12.';
      return this.render();
    }
    pr.busy = true;
    this.render();
    const r = await this.ui('update', 'lookup-pr', n);
    pr.busy = false;
    if (r && typeof r === 'object' && 'error' in r) pr.error = String(r.error);
    else pr.info = r as PullInfo;
    this.render();
  }

  private pullCard(p: PullInfo) {
    return h(
      'div',
      { className: 'claudia-pull' },
      h('b', {}, `#${p.number} ${p.title}`),
      h('div', { className: 'claudia-note' }, `by ${p.author} · ${p.state} · ${p.sha.slice(0, 7)}`, p.url && ' · ', p.url && h('a', { href: p.url, target: '_blank' }, 'view on GitHub')),
      h('p', { className: 'claudia-warn' }, p.problem || 'This runs the code from this pull request inside your Claude window, with full access to the page. Only switch to pull requests you trust.'),
      h('div', { style: 'margin-top:8px' }, this.button(`Switch to PR #${p.number}`, () => {
        this.pr.open = false;
        this.pr.info = null;
        void this.ui('update', 'switch', { channel: 'pr', pr: p.number, sha: p.sha });
      }, { disabled: !p.installable })),
    );
  }

  updatesGroup() {
    const u = this.updates;
    if (!u) return this.group('Updates', h('p', { className: 'claudia-note' }, 'Loading…'));
    const sel = u.settings;
    const busy = u.phase !== 'idle';
    const recentRevert = u.reverted && Date.now() - u.reverted.at < 7 * 86400_000;
    const pr = this.pr;
    const shown = sel.channel === 'pr' || pr.open ? 'pr' : sel.channel;
    const channel = this.dropdown(
      [{ value: 'stable', label: 'Stable' }, { value: 'main', label: 'Latest main' }, { value: 'pr', label: 'Pull request' }],
      shown,
      (v) => {
        const ch = v as Channel;
        if (ch === 'pr') {
          pr.open = true;
          if (!pr.input && sel.pr) pr.input = String(sel.pr);
          this.render();
        } else {
          pr.open = false;
          void this.ui('update', 'switch', { channel: ch });
        }
      },
      { disabled: !u.supported || busy },
    );
    const prField = (sel.channel === 'pr' || pr.open) && h(
      'div',
      { style: 'padding-block:8px' },
      h('div', { className: 'claudia-controls' },
        this.field('input', { type: 'text', value: pr.input, placeholder: 'Pull request number, like 12', disabled: !u.supported, oninput: (e: Event) => (pr.input = (e.target as HTMLInputElement).value), onkeydown: (e: KeyboardEvent) => e.key === 'Enter' && void this.lookupPr() }),
        this.button(pr.busy ? 'Looking…' : 'Look up', () => void this.lookupPr(), { disabled: pr.busy || !u.supported }),
      ),
      pr.error ? h('p', { className: 'claudia-warn' }, pr.error) : null,
      pr.info ? this.pullCard(pr.info) : null,
    );
    const status = h(
      'div',
      { className: 'claudia-controls', style: 'padding-block:8px' },
      u.phase === 'downloading' ? h('progress', { max: 1, value: u.progress }) : null,
      h('span', { className: u.error ? 'claudia-warn' : 'claudia-note' }, u.phase === 'checking' ? 'Checking…' : u.message || 'Not checked yet.', u.lastCheck > 0 && u.phase === 'idle' ? ` · checked ${this.ago(u.lastCheck)}` : ''),
    );
    return this.group(
      'Updates',
      !u.supported ? h('div', { className: 'claudia-banner' }, u.message) : null,
      recentRevert ? h('div', { className: 'claudia-banner' }, `${u.reverted!.label} couldn't start, so Claudia went back to the version before it (${new Date(u.reverted!.at).toLocaleString()}). It won't be installed again by itself.`) : null,
      this.row('Running now', this.buildLine(u.running, u.builtinVersion) + (u.pendingRestart ? ` — next start: ${this.buildLine(u.next, u.builtinVersion)}` : ''),
        h('div', { className: 'claudia-controls' },
          sel.channel !== 'stable' && u.supported ? this.button('Back to stable', () => {
            pr.open = false;
            void this.ui('update', 'switch', { channel: 'stable' });
          }, { disabled: busy }) : null,
          u.pendingRestart ? this.button('Restart now', () => void this.ui('update', 'restart')) : null)),
      this.row('Channel', "Stable is releases published on GitHub (recommended). Latest main is everything merged, as soon as it lands.", channel),
      prField || null,
      this.row('Download updates by themselves', "Off: Claudia only tells you when there's one. Claudia checks GitHub when it starts and every 6 hours, and updates only replace Claudia's own files, never Claude.", this.toggle(sel.auto, (v) => void this.ui('update', 'auto', v), 'Download updates by themselves')),
      status,
      this.row('Check for updates', null, h('div', { className: 'claudia-controls' },
        this.button('Check now', () => void this.ui('update', 'check'), { disabled: busy }),
        u.available && u.supported && !u.needsApproval ? this.button(`Download ${u.available.label}`, () => void this.ui('update', 'install'), { disabled: busy }) : null,
        u.available && u.supported && u.needsApproval && u.available.url
          ? h('a', { href: `${u.available.url}/commits`, target: '_blank', className: 'claudia-note' }, 'See the new commits')
          : null,
        u.available && u.supported && u.needsApproval
          ? this.button(`Approve and download ${u.available.label}`, () => void this.ui('update', 'approve', u.available!.sha), { disabled: busy })
          : null)),
    );
  }

  aboutGroup() {
    const i = this.state.info;
    const fs = i.lastFailSafe;
    const a = (label: string, name: string) => this.button(label, () => void this.ui('action', name));
    return this.group(
      'About Claudia',
      this.state.info.safeMode ? h('div', { className: 'claudia-banner' }, 'Running without plugins (safe mode). Restart Claudia to turn them back on.') : null,
      fs && Date.now() - fs.at < 3 * 86400_000 ? h('div', { className: 'claudia-banner' }, `Last time Claudia stepped aside and opened plain Claude (${new Date(fs.at).toLocaleString()}): ${fs.detail}`) : null,
      this.row('Open claude:// links in Claudia', 'Off gives links back to the official Claude app.', this.toggle(this.state.settings.loader.ownClaudeLinks, async (v) => {
        if (!(await this.ui('set-loader', 'ownClaudeLinks', v))) alert('Could not change the link handler. See the logs.');
      }, 'Open claude:// links in Claudia')),
      this.row('Reload Claude', null, a('Reload', 'reload-pages')),
      this.row('Restart Claudia', null, h('div', { className: 'claudia-controls' }, a('Restart', 'restart'), a('Restart without plugins', 'restart-safe'))),
      this.row('Official Claude', 'Opens the official app, which updates Claude itself.', a('Open official Claude', 'open-official')),
      this.row('Files', null, h('div', { className: 'claudia-controls' }, a('Open logs', 'open-logs'), a('Open Claudia folder', 'open-home'))),
      h('dl', {}, h('dt', {}, 'Claudia'), h('dd', {}, i.claudiaVersion), h('dt', {}, 'Claude'), h('dd', {}, `${i.claudeVersion} (${i.claudeKind})`), h('dt', {}, 'Claude folder'), h('dd', {}, i.claudePath), h('dt', {}, 'Electron'), h('dd', {}, i.electron), h('dt', {}, 'Claudia folder'), h('dd', {}, i.home)),
      h('p', { className: 'claudia-note' }, 'Claudia is GPL-3.0 and is based on Slick by 3kh0 (github.com/3kh0/slick).'),
    );
  }

  render() {
    if (!this.state) return;
    const top = this.scroll.scrollTop;
    const t = this.tab;
    const groups: Child[] = [];
    if (t === 'plugins' || t === 'all') groups.push(this.pluginsGroup());
    if (t === 'user-plugins' || t === 'all') groups.push(this.userPluginsGroup());
    if (t === 'themes' || t === 'all') groups.push(this.themesGroup(), this.appIconGroup());
    if (t === 'updates' || t === 'all') groups.push(this.updatesGroup(), this.aboutGroup());
    const list = h('section', { className: this.kit.outer }, ...groups);
    this.scroll.replaceChildren(list);
    this.scroll.scrollTop = top;
  }
}

// ---- Showing it ----

let sheet: CSSStyleSheet | null = null;
function ensureStyle() {
  if (sheet) return;
  sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

let active: { pane: Pane; close(clicked?: Element | null): void } | null = null;
let ui: UiCall | null = null;

export function installSettingsPane(call: UiCall) {
  ui = call;
}

/** Called for 'ui' events from main. */
export function paneEvent(event: string, payload: unknown) {
  if (event === 'open') void openClaudiaSettings();
  else active?.pane.onEvent(event, payload);
}

const NAV = 'nav[data-perf-region="settings_nav"]';
const PANEL = '[data-perf-region="settings_panel"]';
const dialogEl = () => document.querySelector<HTMLElement>('[data-perf-overlay="settings_modal"]');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor<T>(get: () => T | null, ms: number): Promise<T | null> {
  for (let t = 0; t < ms; t += 50) {
    const v = get();
    if (v) return v;
    await sleep(50);
  }
  return get();
}

/** Opens Claude's Settings dialog if it isn't open (the same way a person would). */
async function ensureClaudeDialog(): Promise<HTMLElement | null> {
  let d = dialogEl();
  if (d) return d;
  const key = { key: ',', code: 'Comma', ctrlKey: true, bubbles: true, cancelable: true };
  document.dispatchEvent(new KeyboardEvent('keydown', key));
  d = await waitFor(dialogEl, 1200);
  if (d) return d;
  const mac = /Mac/.test(navigator.platform);
  window.dispatchEvent(new KeyboardEvent('keydown', { ...key, ctrlKey: !mac, metaKey: mac }));
  d = await waitFor(dialogEl, 600);
  if (d) return d;
  // The way a person does it: account menu, then Settings.
  const trigger = document.querySelector<HTMLElement>('[data-testid="user-menu-button"]');
  if (!trigger) return null;
  press(trigger);
  const item = await waitFor(() => document.querySelector<HTMLElement>('[role="menu"][data-account-menu] [data-testid="user-menu-settings"]'), 1500);
  if (item) press(item);
  return waitFor(dialogEl, 1500);
}

export async function openClaudiaSettings(tabId?: string) {
  const tab = asTab(tabId);
  if (!ui) return;
  if (active) {
    active.close();
    active = null;
  }
  ensureStyle();
  const dialog = await ensureClaudeDialog();
  const nav = dialog?.querySelector(NAV);
  const panel = dialog?.querySelector<HTMLElement>(PANEL);
  if (dialog && nav && panel) return showInDialog(dialog, nav, panel, tab);
  showOverlay();
}

function showInDialog(dialog: HTMLElement, nav: Element, panel: HTMLElement, tab: TabId) {
  const pane = new Pane(ui!, dialog, tab);
  const container = h('div', { [MARK]: '', className: 'flex min-h-0 flex-1 flex-col', style: 'display:flex;flex-direction:column;flex:1 1 auto;min-height:0' }, pane.scroll);
  const hidden: Element[] = [];
  for (const c of [...panel.children]) {
    c.setAttribute(HIDDEN, '');
    hidden.push(c);
  }
  panel.append(container);

  const mine = nav.querySelector(`[data-claudia-entry="settings-nav"] button[data-claudia-tab="${tab}"]`);
  // Claude highlights its current page with a class (and aria-current): hand both to ours.
  const was = nav.querySelector<HTMLElement>('[aria-current="page"]');
  const mineClass = mine?.getAttribute('class') ?? '';
  const wasClass = was?.getAttribute('class') ?? '';
  if (was && mine && was !== mine) {
    was.removeAttribute('aria-current');
    was.setAttribute('class', mineClass);
    mine.setAttribute('class', wasClass);
  }
  mine?.setAttribute('aria-current', 'page');

  const ac = new AbortController();
  let closed = false;
  const close = (clicked?: Element | null) => {
    if (closed) return;
    closed = true;
    ac.abort();
    pane.dispose();
    container.remove();
    for (const c of hidden) c.removeAttribute(HIDDEN);
    mine?.removeAttribute('aria-current');
    mine?.setAttribute('class', mineClass);
    // Claude restyles the page that was picked; only put its old highlight back if that one was re-picked (or none was).
    if (was && (!clicked || clicked === was)) {
      was.setAttribute('class', wasClass);
      was.setAttribute('aria-current', 'page');
    } else if (was) {
      was.setAttribute('class', mineClass);
    }
    if (active?.pane === pane) active = null;
  };
  // Picking one of Claude's own pages brings it back.
  nav.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (b && b !== mine && !b.closest('[data-claudia-entry="settings-nav"]')) close(b);
  }, { capture: true, signal: ac.signal });
  new MutationObserver(() => {
    if (!dialog.isConnected) close();
  }).observe(document.body, { childList: true, subtree: true });
  // Claude re-renders its list now and then and puts its own highlight back: keep ours the only one.
  const keep = new MutationObserver(() => {
    if (closed) return;
    for (const b of nav.querySelectorAll('[aria-current="page"]')) if (b !== mine) b.removeAttribute('aria-current');
    if (mine && !mine.hasAttribute('aria-current')) mine.setAttribute('aria-current', 'page');
  });
  keep.observe(nav, { attributes: true, attributeFilter: ['aria-current'], subtree: true });
  ac.signal.addEventListener('abort', () => keep.disconnect());
  active = { pane, close };
  void pane.start();
}

function showOverlay() {
  const pane = new Pane(ui!, null, 'all');
  const close = () => {
    pane.dispose();
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (active?.pane === pane) active = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  const body = h('div', { [MARK]: '', style: 'flex:1;min-height:0;display:flex;flex-direction:column' }, pane.scroll);
  const overlay = h(
    'div',
    { 'data-claudia-overlay': '', role: 'presentation', onmousedown: (e: MouseEvent) => e.target === overlay && close() },
    h('div', { role: 'dialog', 'aria-label': 'Claudia Settings' }, h('header', {}, 'Claudia Settings', h('button', { type: 'button', 'aria-label': 'Close', onclick: close }, '✕')), body),
  );
  document.addEventListener('keydown', onKey, true);
  document.body.append(overlay);
  active = { pane, close };
  void pane.start();
}
