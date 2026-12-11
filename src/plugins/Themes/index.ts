// Applies the chosen theme to claude.ai. Themes with separate light and dark
// palettes follow the page's mode; single-palette themes look the same in both.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import { compileTheme, isDark, type Theme } from './compile.ts';

/** Selection highlight names Claude's own stylesheets define (so a renamed one is still themed). */
function highlightNames(): string[] {
  const names = new Set<string>();
  const walk = (rules: CSSRuleList) => {
    for (const r of rules) {
      for (const m of r.cssText.matchAll(/::highlight\(([\w-]*selection[\w-]*)\)/g)) names.add(m[1]!);
      if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules);
    } catch {
      // cross-origin sheet
    }
  }
  return [...names];
}

export default class Themes extends ClaudiaPlugin {
  private media = matchMedia('(prefers-color-scheme: dark)');
  private requested: string | null | undefined = undefined;

  start() {
    this.apply();
    const onMedia = () => this.apply();
    this.media.addEventListener('change', onMedia, { signal: this.api.signal });
    // claude.ai's own appearance setting lives on <html data-mode>.
    const mo = new MutationObserver(() => this.apply());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    this.api.signal.addEventListener('abort', () => mo.disconnect());
  }

  onSettingsChange() {
    this.apply();
  }

  private mode(): 'light' | 'dark' {
    const m = document.documentElement.dataset.mode;
    if (m === 'light' || m === 'dark') return m;
    return this.media.matches ? 'dark' : 'light';
  }

  private apply() {
    const id = String(this.config.theme);
    const entry = this.api.env.themes.find((t) => t.id === id);
    const mode = this.mode();
    let css = '';
    if (entry) {
      try {
        css = compileTheme(entry.theme as Theme, mode, highlightNames());
      } catch (e) {
        this.log('theme failed to compile', id, e);
      }
    }
    this.api.setStyle(css || null, 'theme');
    this.syncMode(entry?.theme as Theme | undefined);
    const custom = String(this.config.customCss ?? '').trim();
    this.api.setStyle(custom || null, 'custom');
    document.documentElement.toggleAttribute('data-claudia-theme', !!css);
  }

  /** Single-palette theme: ask main to put Claude in that palette's mode. */
  private syncMode(theme: Theme | undefined) {
    const single = theme && !theme.light && !theme.dark && theme.palette?.background;
    const want = this.config.matchMode && single ? (isDark(theme.palette!.background) ? 'dark' : 'light') : null;
    if (want === this.requested) return;
    this.requested = want;
    void this.api.main.call('setMode', want).catch((e) => this.log('could not set mode', e));
  }

  async stop() {
    document.documentElement.removeAttribute('data-claudia-theme');
    if (this.requested) await this.api.main.call('setMode', null).catch(() => {});
  }
}
