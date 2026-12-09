// Single-palette themes look right only if Claude's light/dark mode matches
// them (code highlighting and Claude's window frame pick colors by mode). This
// sets Claude's appearance the way its own Light/Dark setting would, and puts
// the previous value back when the theme is turned off.

import { nativeTheme } from 'electron';
import type { MainPlugin } from '../../shared/Plugin.ts';

let original: typeof nativeTheme.themeSource | null = null;

function restore() {
  if (original !== null) {
    nativeTheme.themeSource = original;
    original = null;
  }
}

export default {
  id: 'Themes',
  ready() {
    return restore;
  },
  rpc: {
    setMode(_ctx, [mode]) {
      if (mode !== 'light' && mode !== 'dark') {
        restore();
        return nativeTheme.shouldUseDarkColors;
      }
      if (original === null) original = nativeTheme.themeSource;
      if (nativeTheme.themeSource !== mode) nativeTheme.themeSource = mode;
      return nativeTheme.shouldUseDarkColors;
    },
  },
} satisfies MainPlugin;
