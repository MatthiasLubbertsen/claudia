// Hides the less-used items of the account menu and lists them at the bottom
// of Claude's Settings dialog instead. Picking one there opens the account menu
// with only that item shown and activates it, so Claude still does the work
// (its Language picker, Help submenu, plans page...).

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import { addSettingsNavSection } from '../../renderer/entryPoints.ts';
import { press } from '../../renderer/press.ts';

export type Kind = 'language' | 'help' | 'plans' | 'apps';
export const KINDS: Kind[] = ['language', 'help', 'plans', 'apps'];
const LABELS: Record<Kind, string> = { language: 'Language', help: 'Help', plans: 'View all plans', apps: 'Get apps and extensions' };
// 24x24 stroked glyphs, in the style of Claude's own icons.
const ICONS: Record<Kind, string> = {
  language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.5h.01',
  plans: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  apps: 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14',
};

const ATTR = 'data-claudia-tidy';
const REVEAL = 'data-claudia-tidy-reveal';

const TEXT: Record<Kind, RegExp> = {
  language: /^(language|taal|sprache|langue|idioma|lingua|言語|语言|언어)\b/i,
  help: /^(help|hulp|hilfe|aide|ayuda|aiuto|ajuda|ヘルプ|帮助|도움)/i,
  plans: /(plans|abonnementen|pläne|forfaits|planes|piani|プラン|套餐|요금제)/i,
  apps: /(apps|extensions|extensies|erweiterungen|aplicaciones|app\b|アプリ|应用|앱)/i,
};

/** Which of our kinds a menu item is (testid / link first, English-ish text last). */
export function classify(el: Element): Kind | null {
  const id = (el.getAttribute('data-testid') ?? '').toLowerCase();
  const href = (el.getAttribute('href') ?? el.querySelector('a[href]')?.getAttribute('href') ?? '').toLowerCase();
  if (/language|locale/.test(id)) return 'language';
  if (/help|learn-more/.test(id)) return 'help';
  if (/plan|upgrade|pricing/.test(id) || /\/(upgrade|pricing|plans)/.test(href)) return 'plans';
  if (/download|apps|extension/.test(id) || /\/download/.test(href)) return 'apps';
  const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').trim().split('\n')[0]!.trim();
  for (const k of KINDS) if (TEXT[k].test(text)) return k;
  return null;
}

/** "Send feedback" greyed out (it can't be used on this account): no point showing it. */
function isDeadFeedback(el: Element): boolean {
  const id = (el.getAttribute('data-testid') ?? '').toLowerCase();
  const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').trim().toLowerCase();
  if (!/feedback/.test(id) && !/^(send )?feedback\b/.test(text)) return false;
  return el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled');
}

const SEP = '[role="separator"]';
const SEP_HIDDEN = 'data-claudia-tidy-sep';

/** Hiding items can leave two dividers in a row, or one at the very top or bottom: hide the extra ones. */
function collapseSeparators(menu: Element) {
  const parents = new Set<Element>();
  for (const s of menu.querySelectorAll(SEP)) if (s.parentElement) parents.add(s.parentElement);
  for (const parent of parents) {
    let prev: 'start' | 'sep' | 'item' = 'start';
    const seps: Element[] = [];
    for (const c of [...parent.children]) {
      const isSep = c.matches(SEP);
      if (isSep) c.removeAttribute(SEP_HIDDEN);
      const gone = c.hasAttribute(ATTR) || (!isSep && (c as HTMLElement).offsetParent === null && c.getClientRects().length === 0);
      if (gone) continue;
      if (isSep) {
        if (prev !== 'item') c.setAttribute(SEP_HIDDEN, '');
        else {
          prev = 'sep';
          seps.push(c);
        }
      } else prev = 'item';
    }
    if (prev === 'sep') seps[seps.length - 1]?.setAttribute(SEP_HIDDEN, '');
  }
}

function itemsOf(menu: Element) {
  return [...menu.querySelectorAll('[role="menuitem"], [role="menuitem"] + a, a[role="menuitem"]')].filter((el) => !el.hasAttribute('data-claudia-entry'));
}

export default class TidyAccountMenu extends ClaudiaPlugin {
  private pending: Kind | null = null;

  start() {
    // Hidden, except the one a Settings entry asked for (reveal=<kind>).
    this.api.setStyle(
      `:root:not([${REVEAL}]) [${ATTR}], [${SEP_HIDDEN}] { display: none !important; }\n` +
        KINDS.map((k) => `:root[${REVEAL}="${k}"] [${ATTR}]:not([${ATTR}="${k}"]) { display: none !important; }`).join('\n'),
      'tidy',
    );
    this.api.observe(() => this.scan(), { root: document.body, debounceMs: 0 });
    this.scan();
  }

  onSettingsChange() {
    for (const el of document.querySelectorAll(`[${ATTR}]`)) el.removeAttribute(ATTR);
    for (const el of document.querySelectorAll('[data-claudia-entry="tidy"], [data-claudia-entry="tidy-divider"]')) el.remove();
    this.scan();
  }

  stop() {
    for (const el of document.querySelectorAll(`[${ATTR}]`)) el.removeAttribute(ATTR);
    for (const el of document.querySelectorAll('[data-claudia-entry="tidy"], [data-claudia-entry="tidy-divider"]')) el.remove();
    document.documentElement.removeAttribute(REVEAL);
  }

  private enabled(k: Kind) {
    return !!this.config[k];
  }

  private scan() {
    const menu = document.querySelector('[role="menu"][data-account-menu]');
    if (menu) {
      for (const el of itemsOf(menu)) {
        const k = classify(el);
        if (k && this.enabled(k)) el.setAttribute(ATTR, k);
        else if (isDeadFeedback(el)) el.setAttribute(ATTR, 'feedback');
      }
      collapseSeparators(menu);
      if (this.pending) this.activate(menu, this.pending);
    } else if (document.documentElement.hasAttribute(REVEAL) && !this.pending) {
      document.documentElement.removeAttribute(REVEAL);
    }
    const nav = document.querySelector('nav[data-perf-region="settings_nav"]');
    if (nav) {
      const entries = KINDS.filter((k) => this.enabled(k)).map((k) => ({ label: LABELS[k], icon: ICONS[k], run: () => this.open(k) }));
      addSettingsNavSection(nav, 'tidy', entries);
    }
  }

  /** Closes Settings, then opens the account menu to use the moved item. */
  private open(k: Kind) {
    const esc = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true };
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', esc));
    document.dispatchEvent(new KeyboardEvent('keydown', esc));
    this.pending = k;
    setTimeout(() => {
      const trigger =
        document.querySelector<HTMLElement>('[data-testid="user-menu-button"]') ??
        [...document.querySelectorAll<HTMLElement>('nav button[aria-haspopup="menu"]')].pop() ??
        null;
      if (!trigger) {
        this.pending = null;
        this.log('account menu button not found');
        return;
      }
      document.documentElement.setAttribute(REVEAL, k);
      press(trigger);
      setTimeout(() => {
        if (this.pending === k) {
          this.pending = null;
          document.documentElement.removeAttribute(REVEAL);
        }
      }, 3000);
    }, 150);
  }

  private activate(menu: Element, k: Kind) {
    const el = menu.querySelector<HTMLElement>(`[${ATTR}="${k}"]`);
    if (!el) return;
    this.pending = null;
    el.focus();
    if (el.getAttribute('aria-haspopup') || el.hasAttribute('aria-expanded')) {
      // A submenu (Help, Language): open it the way the keyboard does.
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
    } else {
      press(el);
    }
  }
}
