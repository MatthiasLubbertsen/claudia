// Claudia Settings window. Plain DOM, no framework: the page is small.

import type { ClaudiaSettings, Setting, SettingValue } from '../shared/settings.ts';
import { pluginConfig } from '../shared/settings.ts';
import type { PluginMeta } from '../shared/Plugin.ts';
import type { PullInfo, UpdaterStatus } from '../main/updater.ts';
import type { Channel } from '../shared/updates.ts';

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
      updates(): Promise<UpdaterStatus | null>;
      update(action: string, arg?: unknown): Promise<any>;
      onUpdates(cb: (status: UpdaterStatus) => void): void;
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
let page: 'plugins' | 'themes' | 'updates' | 'about' = 'plugins';
let updates: UpdaterStatus | null = null;
// The pull request picker: what's typed, what GitHub said about it.
const prPick: { open: boolean; input: string; busy: boolean; info: PullInfo | null; error: string } = { open: false, input: '', busy: false, info: null, error: '' };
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

function ago(t: number): string {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

function buildLine(b: UpdaterStatus['running'], builtin: string): string {
  if (!b) return `v${builtin}, the installed copy`;
  return b.label + (b.title ? ` · ${b.title}` : '') + (b.author ? ` (by ${b.author})` : '');
}

async function lookupPr() {
  const n = Number(prPick.input.replace(/^#/, '').trim());
  prPick.info = null;
  prPick.error = '';
  if (!Number.isInteger(n) || n <= 0) {
    prPick.error = 'Type a pull request number, like 12.';
    return render();
  }
  prPick.busy = true;
  render();
  const r = await ui.update('lookup-pr', n);
  prPick.busy = false;
  if (r && typeof r === 'object' && 'error' in r) prPick.error = String(r.error);
  else prPick.info = r as PullInfo;
  render();
}

function pullCard(p: PullInfo) {
  return h(
    'div',
    { className: 'pull' },
    h('b', {}, `#${p.number} ${p.title}`),
    h('span', { className: 'desc' }, `by ${p.author} · ${p.state} · ${p.sha.slice(0, 7)}`, p.url && ' · ', p.url && h('a', { href: p.url, target: '_blank' }, 'view on GitHub')),
    p.problem
      ? h('p', { className: 'warn' }, p.problem)
      : h('p', { className: 'warn' }, 'This runs the code from this pull request inside your Claude window, with full access to the page. Only switch to pull requests you trust.'),
    h('div', { className: 'actions' },
      h('button', {
        className: 'btn primary',
        type: 'button',
        disabled: !p.installable,
        onclick: () => {
          prPick.open = false;
          prPick.info = null;
          void ui.update('switch', { channel: 'pr', pr: p.number });
        },
      }, `Switch to PR #${p.number}`),
    ),
  );
}

function updatesPage(): (Node | false | undefined | null)[] {
  const u = updates;
  if (!u) return [h('h2', {}, 'Updates'), h('p', { className: 'lead' }, 'Loading…')];
  const sel = u.settings;
  const busy = u.phase !== 'idle';
  const recentRevert = u.reverted && Date.now() - u.reverted.at < 7 * 86400_000;
  const choice = (ch: Channel, title: string, desc: string, extra?: Node | false) =>
    h(
      'label',
      { className: 'choice' },
      h('input', {
        type: 'radio',
        name: 'channel',
        checked: ch === 'pr' ? sel.channel === 'pr' || prPick.open : sel.channel === ch && !prPick.open,
        disabled: !u.supported || busy,
        onchange: () => {
          if (ch === 'pr') {
            prPick.open = true;
            if (!prPick.input && sel.pr) prPick.input = String(sel.pr);
            render();
          } else {
            prPick.open = false;
            void ui.update('switch', { channel: ch });
          }
        },
      }),
      h('div', {}, h('b', {}, title), h('span', { className: 'desc' }, desc), extra),
    );
  const prField = (sel.channel === 'pr' || prPick.open) &&
    h(
      'div',
      { className: 'prpick' },
      h('div', { className: 'file' },
        h('input', {
          type: 'text',
          value: prPick.input,
          placeholder: 'Pull request number, like 12',
          disabled: !u.supported,
          oninput: (e: Event) => (prPick.input = (e.target as HTMLInputElement).value),
          onkeydown: (e: KeyboardEvent) => e.key === 'Enter' && void lookupPr(),
        }),
        h('button', { className: 'btn', type: 'button', disabled: prPick.busy || !u.supported, onclick: () => void lookupPr() }, prPick.busy ? 'Looking…' : 'Look up'),
      ),
      prPick.error && h('p', { className: 'warn' }, prPick.error),
      prPick.info && pullCard(prPick.info),
    );

  return [
    h('h2', {}, 'Updates'),
    h('p', { className: 'lead' }, "Claudia checks GitHub when it starts and every 6 hours. Updates only replace Claudia's own files, never Claude, and they're used from the next start."),
    !u.supported && h('div', { className: 'banner' }, u.message),
    recentRevert && h('div', { className: 'banner' }, `${u.reverted!.label} couldn't start, so Claudia went back to the version before it (${new Date(u.reverted!.at).toLocaleString()}). It won't be installed again by itself.`),
    h(
      'section',
      { className: 'card' },
      h('header', {},
        h('div', { className: 'text' },
          h('h3', {}, 'Running now'),
          h('p', {}, buildLine(u.running, u.builtinVersion)),
          u.pendingRestart && h('p', { className: 'next' }, `Next start: ${buildLine(u.next, u.builtinVersion)}`),
        ),
        u.pendingRestart && h('button', { className: 'btn primary', type: 'button', onclick: () => void ui.update('restart') }, 'Restart now'),
      ),
      sel.channel !== 'stable' && u.supported &&
        h('div', { className: 'actions' }, h('button', {
          className: 'btn',
          type: 'button',
          disabled: busy,
          onclick: () => {
            prPick.open = false;
            void ui.update('switch', { channel: 'stable' });
          },
        }, 'Back to stable')),
    ),
    h(
      'section',
      { className: 'card' },
      h('h3', {}, 'Channel'),
      h('div', { className: 'choices' },
        choice('stable', 'Stable', 'Releases published on GitHub. Recommended.'),
        choice('main', 'Latest main', 'Everything merged into main, as soon as it lands.'),
        choice('pr', 'Pull request', 'Try a pull request before it gets merged.', prField),
      ),
    ),
    h(
      'section',
      { className: 'card' },
      h('header', {},
        h('div', { className: 'text' }, h('h3', {}, 'Download updates by themselves'), h('p', {}, "Off: Claudia only tells you when there's one.")),
        toggle(sel.auto, (v) => void ui.update('auto', v), 'Download updates by themselves'),
      ),
    ),
    h(
      'div',
      { className: 'status' },
      u.phase === 'downloading' && h('progress', { max: 1, value: u.progress }),
      h('span', { className: u.error ? 'warn' : '' }, u.phase === 'checking' ? 'Checking…' : u.message || 'Not checked yet.'),
      u.lastCheck > 0 && u.phase === 'idle' && h('span', { className: 'desc' }, ` · checked ${ago(u.lastCheck)}`),
    ),
    h('div', { className: 'actions' },
      h('button', { className: 'btn', type: 'button', disabled: busy, onclick: () => void ui.update('check') }, 'Check now'),
      u.available && u.supported && h('button', { className: 'btn primary', type: 'button', disabled: busy, onclick: () => void ui.update('install') }, `Download ${u.available.label}`),
    ),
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
    ...(page === 'plugins' ? pluginsPage() : page === 'themes' ? themesPage() : page === 'updates' ? updatesPage() : aboutPage()).flat(),
  );
  root.replaceChildren(
    h('nav', {}, h('h1', {}, 'Claudia', h('small', {}, `v${state.info.claudiaVersion} · Claude ${state.info.claudeVersion}`)), nav('plugins', 'Plugins'), nav('themes', 'Themes'), nav('updates', 'Updates'), nav('about', 'Claudia')),
    main,
  );
  main.scrollTop = scroll;
}

async function start() {
  const s = await ui.get();
  if (!s) return;
  state = s;
  updates = await ui.updates();
  render();
  ui.onUpdates((u) => {
    updates = u;
    if (page !== 'updates') return;
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && (active as HTMLInputElement).type === 'text') return;
    render();
  });
  ui.onChanged((settings) => {
    state.settings = settings;
    // Don't rebuild while someone is typing in a field.
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName) && (active as HTMLInputElement).type !== 'checkbox') return;
    render();
  });
}

void start();
