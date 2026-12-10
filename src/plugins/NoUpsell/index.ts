// CSS only. The test ids come from Claude's own frontend bundle; anything that
// tells you about a limit you've hit is deliberately left alone.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';

const SETTINGS_CLASS = 'claudia-noupsell-in-settings';
const tid = (ids: string[]) => ids.map((id) => `[data-testid="${id}"]`);

export const PAID_SELECTORS = [
  'a[href^="/upgrade"]',
  'a[href^="https://claude.ai/upgrade"]',
  ...tid(['pace-upgrade-plan', 'model-guide-upgrade', 'thread-link-upgrade-card', 'share-team-upsell-row', 'share-dialog-skeleton-team-upsell']),
];

export const PROMO_SELECTORS = tid([
  'claude-code-nudge-line',
  'claude-science-upsell-banner',
  'code-review-promo-banner',
  'agentic-promo-card',
  'discover-promo',
]);

export function noUpsellCss(cfg: Record<string, unknown>): string {
  const sel = [...(cfg.paidPlans ? PAID_SELECTORS : []), ...(cfg.productPromos ? PROMO_SELECTORS : [])];
  if (!sel.length) return '';
  return `${sel.map((s) => `html:not(.${SETTINGS_CLASS}) ${s}`).join(',\n')} {\n  display: none !important;\n}\n`;
}

export default class NoUpsell extends ClaudiaPlugin {
  start() {
    this.api.setStyle(noUpsellCss(this.config) || null);
    this.api.onNavigate((url) => {
      document.documentElement.classList.toggle(SETTINGS_CLASS, url.pathname.startsWith('/settings'));
    });
  }

  stop() {
    document.documentElement.classList.remove(SETTINGS_CLASS);
  }

  onSettingsChange() {
    this.api.setStyle(noUpsellCss(this.config) || null);
  }
}
