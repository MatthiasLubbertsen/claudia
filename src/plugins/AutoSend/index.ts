// After a claude://claude.ai/new?q=... link, Claude opens /new with the prompt
// already in the composer. This waits for that, lets Claudia's main process
// confirm the composer holds exactly the link's prompt, counts down, then
// presses Send like you would. Anything you do in the meantime cancels it.

import { ClaudiaPlugin } from '../../shared/Plugin.ts';

const COMPOSER = '[data-testid="chat-input"]';
const SEND = '[data-testid="chat-input-send"]';
const WAIT_MS = 15_000;

export default class AutoSend extends ClaudiaPlugin {
  private run = 0; // bumps when the page really changes, so an old attempt stops
  private path = '';
  private key = '';

  start() {
    this.api.onNavigate((url) => {
      const q = url.searchParams.get('q');
      // The page tidying its URL (dropping ?q=) isn't a new page.
      if (url.pathname === this.path && !q) return;
      const key = url.pathname + (q ? `?${q}` : '');
      if (key === this.key) return;
      this.path = url.pathname;
      this.key = key;
      const id = ++this.run;
      if (/\/new\/?$/.test(url.pathname)) void this.attempt(id);
    });
  }

  private alive(id: number) {
    return id === this.run && !this.api.signal.aborted;
  }

  private composerText(): string | null {
    const el = document.querySelector<HTMLElement>(COMPOSER);
    if (!el) return null;
    return (el.innerText || el.textContent || '').trim() || null;
  }

  private async attempt(id: number) {
    if (!(await this.api.main.call<boolean>('pending').catch(() => false))) return;

    // Wait for Claude to put the prompt in the box, then let main check it.
    const deadline = Date.now() + WAIT_MS;
    let claim: { delayMs: number } | null = null;
    let text: string | null = null;
    while (this.alive(id) && Date.now() < deadline) {
      text = this.composerText();
      if (text) {
        claim = await this.api.main.call<{ delayMs: number } | null>('claim', text).catch(() => null);
        if (claim) break;
      }
      await sleep(250);
    }
    if (!claim || !text || !this.alive(id)) return;

    const sent = await this.countdown(id, claim.delayMs);
    if (!sent) return;
    // Last look: still the same prompt, still on this page.
    if (!this.alive(id) || this.composerText() !== text) return this.cancelled('the message changed');
    await this.send();
  }

  /** Resolves true when the countdown ran out, false if anything cancelled it. */
  private countdown(id: number, ms: number): Promise<boolean> {
    if (ms <= 0) return Promise.resolve(true);
    return new Promise((resolve) => {
      const ac = new AbortController();
      let left = Math.ceil(ms / 1000);
      const label = () => `Sending the prompt from your link in ${left}s`;
      const finish = (ok: boolean, why?: string) => {
        ac.abort();
        clearInterval(tick);
        toast();
        if (!ok && why) this.cancelled(why);
        resolve(ok);
      };
      const toast = this.api.toast(label(), { timeoutMs: 0, action: { label: 'Cancel', run: () => finish(false) } });
      const tick = setInterval(() => {
        if (!this.alive(id)) return finish(false);
        left -= 1;
        if (left <= 0) return finish(true);
        toast.update(label());
      }, 1000);
      // You touched it, you send it.
      const opts = { capture: true, signal: ac.signal };
      document.addEventListener('keydown', (e) => {
        if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) finish(false, 'you started typing');
      }, opts);
      document.addEventListener('pointerdown', (e) => {
        if ((e.target as Element | null)?.closest?.(COMPOSER)) finish(false, 'you clicked in the message');
      }, opts);
      this.api.signal.addEventListener('abort', () => finish(false), { signal: ac.signal });
    });
  }

  private cancelled(why: string) {
    this.api.toast(`Not sent: ${why}.`, { timeoutMs: 2500 });
  }

  private async send() {
    const btn = document.querySelector<HTMLButtonElement>(SEND);
    if (btn && !btn.disabled) {
      btn.click();
      this.log('sent the link prompt');
      return;
    }
    // No send button found: focus the box and press Enter.
    const box = document.querySelector<HTMLElement>(COMPOSER);
    box?.focus();
    const ok = await this.api.main.call<boolean>('enter').catch(() => false);
    this.log(ok ? 'sent the link prompt (Enter)' : 'could not send the link prompt');
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
