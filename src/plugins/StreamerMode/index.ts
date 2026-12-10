// The on/off state lives in main, so the shortcut flips every window at once.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import { ROOT_CLASS, streamerCss } from './css.ts';

type Sync = { on: boolean; shortcut: { ok: boolean; accelerator: string } };

export default class StreamerMode extends ClaudiaPlugin {
  async start() {
    this.restyle();
    this.api.main.on('state', (on) => this.show(!!on, true));
    const s = await this.api.main.call<Sync>('sync');
    if (this.api.signal.aborted) return;
    this.show(s.on, false);
    this.reportShortcut(s.shortcut);
  }

  stop() {
    document.documentElement.classList.remove(ROOT_CLASS);
  }

  async onSettingsChange(changed: string[]) {
    this.restyle();
    if (changed.includes('activation')) await this.api.main.call('set', this.config.activation === 'always');
    if (changed.includes('shortcut') || changed.includes('notifications')) {
      const s = await this.api.main.call<Sync>('sync');
      if (changed.includes('shortcut')) this.reportShortcut(s.shortcut, true);
    }
  }

  private restyle() {
    const c = this.config;
    this.api.setStyle(streamerCss({ titles: !!c.titles, account: !!c.account, messages: !!c.messages, blur: Number(c.blur) }) || null);
  }

  private show(on: boolean, announce: boolean) {
    document.documentElement.classList.toggle(ROOT_CLASS, on);
    if (announce && document.hasFocus()) this.api.toast(on ? 'Streamer Mode on' : 'Streamer Mode off', { timeoutMs: 2000 });
  }

  private reportShortcut(s: Sync['shortcut'], always = false) {
    if (!s.ok) this.api.toast(`Streamer Mode can’t use the shortcut “${s.accelerator}”. Another app has it, or it isn’t a valid shortcut.`, { timeoutMs: 8000 });
    else if (always && s.accelerator) this.api.toast(`Streamer Mode shortcut: ${s.accelerator}`, { timeoutMs: 3000 });
  }
}
