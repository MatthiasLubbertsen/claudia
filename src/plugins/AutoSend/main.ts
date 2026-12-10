// Remembers the prompt of the last claude://claude.ai/new?q=... link the
// operating system handed to Claude, so the page can prove the prompt in its
// composer came from that link before anything is sent. The page asks; it never
// gets to say what the prompt was.

import { app } from 'electron';
import type { MainCtx, MainPlugin } from '../../shared/Plugin.ts';

/** Claude cuts q to this many characters before putting it in the page URL (18.57950). */
const CLAUDE_Q_LIMIT = 14336;
/** The shortest countdown, whatever the setting says (a page can change the setting). */
export const MIN_DELAY_S = 2;
/**
 * Longer link prompts are left in the box for you to read and send yourself: a long one
 * can hide what it really asks for below what fits on screen during the countdown.
 */
export const MAX_AUTO_CHARS = 2000;
/** A link prompt that nobody claimed in this time is dropped. */
const FRESH_MS = 60_000;

let pending: { prompt: string; at: number } | null = null;
/** After a successful claim, that page may press Enter once, for a little while. */
let armed: { contentsId: number; until: number } | null = null;
let log: MainCtx['log'] = () => {};

export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function countdownMs(setting: unknown): number {
  const delay = Number(setting);
  return Math.max(MIN_DELAY_S, Math.min(30, Number.isFinite(delay) ? delay : 3)) * 1000;
}

/** The prompt of a claude://claude.ai/new?q=... link, or null. */
export function linkPrompt(arg: string): string | null {
  if (!/^claude:/i.test(arg)) return null;
  let url: URL;
  try {
    url = new URL(arg);
  } catch {
    return null;
  }
  if (url.protocol !== 'claude:' || url.host !== 'claude.ai' || url.pathname !== '/new') return null;
  const q = url.searchParams.get('q');
  if (!q || !normalize(q)) return null;
  return q.slice(0, CLAUDE_Q_LIMIT);
}

function scan(argv: readonly string[]) {
  for (const arg of argv) {
    const prompt = linkPrompt(arg);
    if (prompt !== null) {
      pending = { prompt, at: Date.now() };
      log(`link prompt received (${prompt.length} chars)`);
    }
  }
}

function fresh() {
  if (pending && Date.now() - pending.at > FRESH_MS) pending = null;
  return pending;
}

const onSecondInstance = (_e: unknown, argv: string[]) => scan(argv);
const onOpenUrl = (_e: unknown, url: string) => scan([url]);
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  // Added before Claude's own handlers (boot runs first), so the prompt is
  // known by the time Claude navigates the page.
  app.on('second-instance', onSecondInstance);
  app.on('open-url', onOpenUrl);
}

export default {
  id: 'AutoSend',
  boot(ctx) {
    log = ctx.log;
    scan(process.argv);
    listen();
  },
  ready(ctx) {
    log = ctx.log;
    listen();
    return () => {
      app.off('second-instance', onSecondInstance);
      app.off('open-url', onOpenUrl);
      listening = false;
      pending = null;
      armed = null;
    };
  },
  rpc: {
    /** Is a link prompt waiting? (No text: the page has to show it first.) */
    pending() {
      return !!fresh();
    },
    /** The page's composer holds `text`. If it's the link's prompt, it may be sent once. */
    claim(ctx, [text], sender) {
      const p = fresh();
      if (!p || typeof text !== 'string') return null;
      if (normalize(text) !== normalize(p.prompt)) return null;
      pending = null;
      if (p.prompt.length > MAX_AUTO_CHARS) {
        log(`link prompt is ${p.prompt.length} chars (over ${MAX_AUTO_CHARS}); not sending it by itself`);
        return null;
      }
      const delayMs = countdownMs(ctx.settings().delay);
      armed = { contentsId: sender.id, until: Date.now() + delayMs + 15_000 };
      return { delayMs };
    },
    /** Presses Enter in the page, as the keyboard would. Fallback when there's no send button. */
    enter(_ctx, _args, sender) {
      const ok = !!armed && armed.contentsId === sender.id && Date.now() < armed.until;
      armed = null;
      if (!ok) return false;
      for (const type of ['keyDown', 'char', 'keyUp'] as const) sender.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' });
      return true;
    },
  },
} satisfies MainPlugin;
