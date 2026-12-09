// Claudia Settings window. Plain DOM, no framework: the page is small.

import type { ClaudiaSettings, Setting, SettingValue } from '../shared/settings.ts';
import { pluginConfig } from '../shared/settings.ts';
import type { PluginMeta } from '../shared/Plugin.ts';

type ThemeInfo = { id: string; source: string; name: string; description: string; swatches: string[] };
type State = {
  settings: ClaudiaSettings;
  metas: (PluginMeta & { hasMain: boolean })[];
  themes: ThemeInfo[];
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

declare global {
  interface Window {
    claudiaUI: {
      get(): Promise<State | null>;
      setPlugin(id: string, key: string, value: unknown): Promise<boolean>;
      setLoader(key: string, value: unknown): Promise<boolean>;
      action(name: string): Promise<boolean>;
      pickFile(accept: string[]): Promise<string | null>;
      onChanged(cb: (settings: ClaudiaSettings) => void): void;
    };
  }
}

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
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

const ui = window.claudiaUI;
let state: State;
let page: 'plugins' | 'themes' | 'about' = 'plugins';
const expanded = new Set<string>();

function toggle(checked: boolean, onChange: (v: boolean) => void, label: string) {
  return h(
    'label',
    { className: 'switch', title: label },
    h('input', { type: 'checkbox', checked, 'aria-label': label, onchange: (e: Event) => onChange((e.target as HTMLInputElement).checked) }),
    h('span'),
  );
}

function control(meta: PluginMeta, key: string, s: Setting, value: SettingValue) {
  const set = (v: unknown) => void ui.setPlugin(meta.id, key, v);
  switch (s.type) {
    case 'boolean':
      return toggle(value as boolean, set, s.label);
    case 'number':
      return h('input', { type: 'number', value: String(value), min: s.min, max: s.max, step: s.step ?? 1, onchange: (e: Event) => set(Number((e.target as HTMLInputElement).value)) });
    case 'text':
      return h('input', { type: 'text', value: String(value), placeholder: s.placeholder ?? '', maxLength: s.maxLength ?? 10000, onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
    case 'textarea':
      return h('textarea', { value: String(value), placeholder: s.placeholder ?? '', spellcheck: false, onchange: (e: Event) => set((e.target as HTMLTextAreaElement).value) });
    case 'color':
      return h('input', { type: 'color', value: String(value), onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
    case 'select': {
      const options = s.dynamicOptions === 'themes'
        ? [{ value: 'none', label: 'None (Claude default)' }, ...state.themes.map((t) => ({ value: t.id, label: t.name + (t.source === 'user' ? ' (yours)' : '') }))]
        : s.options;
      return h('select', { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
    }
    case 'file': {
      const input = h('input', { type: 'text', value: String(value), placeholder: 'No file chosen', onchange: (e: Event) => set((e.target as HTMLInputElement).value) });
      return h(
        'div',
        { className: 'file' },
        input,
        h('button', {
          className: 'btn',
          type: 'button',
          onclick: async () => {
            const file = await ui.pickFile(s.accept ?? []);
            if (file) set(file);
          },
        }, 'Browse…'),
      );
    }
  }
}

function pluginCard(meta: State['metas'][number]) {
  const cfg = pluginConfig(meta.settings, meta.defaultEnabled, state.settings.plugins[meta.id]);
  const keys = Object.keys(meta.settings).filter((k) => !meta.settings[k]!.hidden);
  const open = expanded.has(meta.id);
  return h(
    'section',
    { className: 'card' },
    h(
      'header',
      {},
      h('div', { className: 'text' }, h('h3', {}, meta.pluginName), h('p', {}, meta.description), meta.note && h('div', { className: 'note' }, meta.note)),
      toggle(cfg.enabled, (v) => void ui.setPlugin(meta.id, 'enabled', v), `Turn ${meta.pluginName} on or off`),
    ),
    keys.length > 0 &&
      h('button', {
        className: 'more',
        type: 'button',
        onclick: () => {
          if (open) expanded.delete(meta.id);
          else expanded.add(meta.id);
          render();
        },
      }, open ? 'Hide settings' : `Settings (${keys.length})`),
    open &&
      h(
        'div',
        { className: 'settings' },
        keys.map((k) => {
          const s = meta.settings[k]!;
          return h(
            'div',
            { className: s.type === 'textarea' ? 'row wide' : 'row' },
            h('label', {}, s.label, s.description && h('span', { className: 'desc' }, s.description)),
            control(meta, k, s, cfg[k] as SettingValue),
          );
        }),
      ),
  );
}

function pluginsPage(): (Node | false | undefined)[] {
  return [
    h('h2', {}, 'Plugins'),
    h('p', { className: 'lead' }, 'Changes apply right away. Plugins only touch the claude.ai page and never your account.'),
    ...state.metas.map(pluginCard),
  ];
}

function themesPage(): Node[] {
  const meta = state.metas.find((m) => m.id === 'Themes');
  const cfg = meta && pluginConfig(meta.settings, meta.defaultEnabled, state.settings.plugins.Themes);
  const current = cfg?.enabled ? String(cfg.theme) : 'none';
  const pick = async (id: string) => {
    await ui.setPlugin('Themes', 'theme', id);
    if (id !== 'none' && !cfg?.enabled) await ui.setPlugin('Themes', 'enabled', true);
  };
  const tile = (id: string, name: string, desc: string, swatches: string[]) =>
    h(
      'button',
      { type: 'button', className: id === current ? 'theme active' : 'theme', onclick: () => void pick(id) },
      h('div', { className: 'swatches' }, (swatches.length ? swatches : ['#faf9f5', '#f0eee6', '#1f1e1d', '#c96442']).map((c) => {
        const i = h('i');
        i.style.background = c;
        return i;
      })),
      h('b', {}, name),
      h('small', {}, desc),
    );
  return [
    h('h2', {}, 'Themes'),
    h('p', { className: 'lead' }, 'Drop your own .json themes into the themes folder; they show up here after you reopen this window.'),
    h('div', { className: 'actions' }, h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('open-themes-folder') }, 'Open themes folder')),
    h('div', { className: 'themes' }, tile('none', 'Claude default', 'No theme', []), state.themes.map((t) => tile(t.id, t.name, t.description || (t.source === 'user' ? 'Your theme' : ''), t.swatches))),
  ];
}

function aboutPage(): Node[] {
  const i = state.info;
  return [
    h('h2', {}, 'Claudia'),
    h('p', { className: 'lead' }, 'Runs your installed Claude with plugins. Claude itself is not modified.'),
    h(
      'section',
      { className: 'card' },
      h(
        'header',
        {},
        h('div', { className: 'text' }, h('h3', {}, 'Open claude:// links in Claudia'), h('p', {}, 'Off gives links back to the official Claude app.')),
        toggle(state.settings.loader.ownClaudeLinks, async (v) => {
          if (!(await ui.setLoader('ownClaudeLinks', v))) alert('Could not change the link handler. See the logs.');
        }, 'Open claude:// links in Claudia'),
      ),
    ),
    h(
      'div',
      { className: 'actions' },
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('reload-pages') }, 'Reload Claude'),
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('restart') }, 'Restart Claudia'),
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('restart-safe') }, 'Restart without plugins'),
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('open-official') }, 'Open official Claude (updates it)'),
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('open-logs') }, 'Open logs'),
      h('button', { className: 'btn', type: 'button', onclick: () => void ui.action('open-home') }, 'Open Claudia folder'),
    ),
    h(
      'section',
      { className: 'card' },
      h(
        'dl',
        {},
        h('dt', {}, 'Claudia'), h('dd', {}, i.claudiaVersion),
        h('dt', {}, 'Claude'), h('dd', {}, `${i.claudeVersion} (${i.claudeKind})`),
        h('dt', {}, 'Claude folder'), h('dd', {}, i.claudePath),
        h('dt', {}, 'Electron'), h('dd', {}, i.electron),
        h('dt', {}, 'Claudia folder'), h('dd', {}, i.home),
      ),
    ),
    h('p', { className: 'lead' }, 'Claudia is GPL-3.0 and is based on Slick by 3kh0 (github.com/3kh0/slick).'),
  ];
}

function render() {
  const root = document.getElementById('root')!;
  const scroll = root.querySelector('main')?.scrollTop ?? 0;
  const nav = (id: typeof page, label: string) =>
    h('button', { className: page === id ? 'active' : '', type: 'button', onclick: () => ((page = id), render()) }, label);
  const fs = state.info.lastFailSafe;
  const main = h(
    'main',
    {},
    state.info.safeMode && h('div', { className: 'banner' }, 'Running without plugins (safe mode). Restart Claudia to turn them back on.'),
    fs && Date.now() - fs.at < 3 * 86400_000 &&
      h('div', { className: 'banner' }, `Last time Claudia stepped aside and opened plain Claude (${new Date(fs.at).toLocaleString()}): ${fs.detail}`),
    ...(page === 'plugins' ? pluginsPage() : page === 'themes' ? themesPage() : aboutPage()).flat(),
  );
  root.replaceChildren(
    h('nav', {}, h('h1', {}, 'Claudia', h('small', {}, `v${state.info.claudiaVersion} · Claude ${state.info.claudeVersion}`)), nav('plugins', 'Plugins'), nav('themes', 'Themes'), nav('about', 'Claudia')),
    main,
  );
  main.scrollTop = scroll;
}

async function start() {
  const s = await ui.get();
  if (!s) return;
  state = s;
  render();
  ui.onChanged((settings) => {
    state.settings = settings;
    // Don't rebuild while someone is typing in a field.
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName) && (active as HTMLInputElement).type !== 'checkbox') return;
    render();
  });
}

void start();
