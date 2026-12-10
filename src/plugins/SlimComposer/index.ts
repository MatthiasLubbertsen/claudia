// CSS only. Claude sizes the chat column from --transcript-width (falls back to
// 48rem), so widening is one custom property instead of fighting class names.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';

/** The disclaimer links to this support article in every Claude build seen so far. */
const DISCLAIMER = 'a[href*="/articles/8525154"]';

const WIDTHS: Record<string, string> = {
  wide: '64rem',
  wider: '80rem',
  full: 'calc(100vw - 4rem)',
};

export function slimCss(cfg: Record<string, unknown>): string {
  let css = '';
  if (cfg.hideDisclaimer) {
    css += `${DISCLAIMER} { display: none !important; }\n`;
    // The web layout wraps it in its own line; drop the line when that's all it holds.
    css += `:is(div, p):has(> ${DISCLAIMER}):not(:has(> :not(${DISCLAIMER}))) { display: none !important; }\n`;
  }
  const width = WIDTHS[String(cfg.chatWidth)];
  if (width) css += `:root, .dframe-root, .dframe-pane-host { --transcript-width: ${width} !important; }\n`;
  const pct = Number(cfg.composerMaxHeight) || 0;
  if (pct > 0) {
    css += `[data-cds="ChatComposer"] [contenteditable="true"], [data-testid="chat-input"] { max-height: ${pct}vh !important; overflow-y: auto !important; }\n`;
  }
  return css;
}

export default class SlimComposer extends ClaudiaPlugin {
  start() {
    this.apply();
  }

  onSettingsChange() {
    this.apply();
  }

  private apply() {
    this.api.setStyle(slimCss(this.config) || null);
  }
}
