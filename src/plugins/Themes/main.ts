// Single-palette themes look right only if Claude's light/dark mode matches
// them (code highlighting and Claude's window frame pick colors by mode). This
// sets Claude's appearance the way its own Light/Dark setting would, and puts
// the previous value back when the theme is turned off.
//
// While a theme holds the mode, Claude can still try to change it (its own
// Appearance setting, or the page re-applying the saved choice at startup).
// Those writes are remembered instead of applied, so turning the theme off
// lands on whatever the user picked last.

import { nativeTheme } from 'electron';
import type { MainPlugin } from '../../shared/Plugin.ts';

type Source = typeof nativeTheme.themeSource;

let held: Source | null = null; // the mode the theme wants, null when not holding
let saved: Source | null = null; // what Claude asked for most recently
let native: PropertyDescriptor | undefined;

function rawSet(v: Source) {
  if (native?.set) native.set.call(nativeTheme, v);
  else nativeTheme.themeSource = v;
}
function rawGet(): Source {
  return native?.get ? native.get.call(nativeTheme) : nativeTheme.themeSource;
}

function intercept() {
  if (native) return;
  const d = Object.getOwnPropertyDescriptor(nativeTheme, 'themeSource');
  if (!d?.get || !d.set || !d.configurable) return; // unexpected shape: just set it directly
  native = d;
  Object.defineProperty(nativeTheme, 'themeSource', {
    configurable: true,
    enumerable: d.enumerable,
    get: () => rawGet(),
    set: (v: Source) => {
      if (held) saved = v;
      else rawSet(v);
    },
  });
}

function release() {
  if (held === null) return;
  held = null;
  if (saved !== null) rawSet(saved);
  saved = null;
}

function unintercept() {
  release();
  if (native) {
    Object.defineProperty(nativeTheme, 'themeSource', native);
    native = undefined;
  }
}

export default {
  id: 'Themes',
  ready() {
    intercept();
    return unintercept;
  },
  rpc: {
    setMode(_ctx, [mode]) {
      if (mode !== 'light' && mode !== 'dark') {
        release();
        return nativeTheme.shouldUseDarkColors;
      }
      if (held === null) saved = rawGet();
      held = mode;
      if (rawGet() !== mode) rawSet(mode);
      return nativeTheme.shouldUseDarkColors;
    },
  },
} satisfies MainPlugin;
