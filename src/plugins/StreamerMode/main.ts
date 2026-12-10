// Main half: one on/off switch for every window, a system-wide shortcut, and the
// parts the page can't reach (window titles, desktop notifications).

import { BrowserWindow, Notification, globalShortcut } from 'electron';
import type { MainCtx, MainPlugin } from '../../shared/Plugin.ts';

const HIDDEN_TITLE = 'Claude';

let on = false;
let accel = '';
let accelOk = true;
const pages = new Map<Electron.WebContents, () => void>();
let unpatch: (() => void) | null = null;

function windowOf(wc: Electron.WebContents) {
  if (wc.isDestroyed()) return null;
  const w = BrowserWindow.fromWebContents(wc);
  return w && !w.isDestroyed() ? w : null;
}

function applyTitle(wc: Electron.WebContents) {
  const w = windowOf(wc);
  if (w) w.setTitle(on ? HIDDEN_TITLE : wc.getTitle() || HIDDEN_TITLE);
}

function setOn(ctx: MainCtx, next: boolean) {
  if (next === on) return;
  on = next;
  for (const wc of pages.keys()) applyTitle(wc);
  ctx.emit('state', on);
  ctx.log(`streamer mode ${on ? 'on' : 'off'}`);
}

function registerShortcut(ctx: MainCtx) {
  const want = String(ctx.settings().shortcut ?? '').trim();
  if (want === accel && accelOk) return { ok: true, accelerator: want };
  if (accel && accelOk) globalShortcut.unregister(accel);
  accel = want;
  accelOk = true;
  if (!want) return { ok: true, accelerator: '' };
  try {
    accelOk = globalShortcut.register(want, () => setOn(ctx, !on));
  } catch {
    accelOk = false;
  }
  if (!accelOk) ctx.log(`could not register shortcut ${want}`);
  return { ok: accelOk, accelerator: want };
}

// Claude builds its notifications in main; swap the text just before they show.
function patchNotifications(ctx: MainCtx) {
  const proto = Notification.prototype as Electron.Notification & { show(): void };
  const original = proto.show;
  if (typeof original !== 'function') return null;
  const patched = function (this: Electron.Notification) {
    if (on && ctx.settings().notifications) {
      try {
        this.title = HIDDEN_TITLE;
        this.subtitle = '';
        this.body = 'New notification (hidden by Streamer Mode)';
        if (this.toastXml) this.toastXml = '';
      } catch {
        // Unknown build: better to show nothing than the real text.
        return;
      }
    }
    return original.call(this);
  };
  proto.show = patched;
  return () => {
    if (proto.show === patched) proto.show = original;
  };
}

const plugin: MainPlugin = {
  id: 'StreamerMode',

  ready(ctx) {
    on = ctx.settings().activation === 'always';
    registerShortcut(ctx);
    unpatch = patchNotifications(ctx);
    return () => {
      if (accel && accelOk) globalShortcut.unregister(accel);
      accel = '';
      accelOk = true;
      unpatch?.();
      unpatch = null;
      on = false;
      for (const [wc, off] of pages) {
        off();
        applyTitle(wc);
      }
      pages.clear();
    };
  },

  contents(_ctx, wc) {
    if (pages.has(wc)) return;
    // Claude sets the window title from the page title; put ours back right after.
    const onTitle = () => {
      if (on) setImmediate(() => applyTitle(wc));
    };
    wc.on('page-title-updated', onTitle);
    const forget = () => pages.delete(wc);
    wc.once('destroyed', forget);
    pages.set(wc, () => {
      wc.removeListener('page-title-updated', onTitle);
      wc.removeListener('destroyed', forget);
    });
    if (on) applyTitle(wc);
  },

  rpc: {
    sync(ctx) {
      return { on, shortcut: registerShortcut(ctx) };
    },
    set(ctx, [value]) {
      if (typeof value !== 'boolean') throw new Error('bad argument');
      setOn(ctx, value);
      return on;
    },
  },
};

export default plugin;
