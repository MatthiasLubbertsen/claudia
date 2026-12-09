// claude.ai reads its fonts from custom properties, so setting font-family alone
// would leave half the page on the old font. Override the properties instead.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';

const FILE_FAMILY = 'ClaudiaCustomFont';
const quote = (name: string) => (/^[\w -]+$/.test(name) ? `"${name}"` : JSON.stringify(name));
const clean = (v: unknown) => String(v ?? '').replace(/[;{}<>"\\]/g, '').trim();

export default class CustomFonts extends ClaudiaPlugin {
  private generation = 0;

  start() {
    void this.apply();
  }

  onSettingsChange() {
    void this.apply();
  }

  private async apply() {
    const gen = ++this.generation;
    const fileUrl = clean(this.config.sansFile) ? await this.api.userFileUrl('sansFile') : null;
    if (gen !== this.generation || this.api.signal.aborted) return;

    const sansName = fileUrl ? FILE_FAMILY : clean(this.config.sans);
    const serif = clean(this.config.serif);
    const mono = clean(this.config.mono);
    const scale = Number(this.config.scale) || 100;
    const decls: string[] = [];
    if (sansName) {
      const stack = `${quote(sansName)}, system-ui, sans-serif`;
      decls.push(`--cds-font-sans: ${stack}`, `--font-anthropic-sans: ${stack}`, `--font-ui: ${stack}`, `--font-sans: ${stack}`);
    }
    if (serif) {
      const stack = `${quote(serif)}, Georgia, serif`;
      decls.push(`--cds-font-voice: ${stack}`, `--font-anthropic-serif: ${stack}`, `--font-claude-response: ${stack}`, `--font-serif: ${stack}`);
    }
    if (mono) {
      const stack = `${quote(mono)}, ui-monospace, monospace`;
      decls.push(`--cds-font-mono: ${stack}`, `--font-anthropic-mono: ${stack}`, `--font-mono: ${stack}`);
    }
    let css = '';
    if (fileUrl) css += `@font-face { font-family: "${FILE_FAMILY}"; src: url("${fileUrl}"); font-display: swap; }\n`;
    if (decls.length) css += `:root, .cds-root, [data-cds-theme] {\n${decls.map((d) => `  ${d} !important;`).join('\n')}\n}\n`;
    if (sansName) css += `body { font-family: var(--cds-font-sans) !important; }\n`;
    if (scale !== 100) css += `html { zoom: ${scale / 100}; }\n`;
    this.api.setStyle(css || null);
  }
}
