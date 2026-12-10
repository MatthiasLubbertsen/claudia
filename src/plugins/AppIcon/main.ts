// Main half only: hands the choice to src/main/appIcon.ts, which does the work (Claudia's
// windows, Claude's tray icon, shortcuts). Turning the plugin off goes back to Claudia's own icon.

import { setIconChoice, type Appearance } from '../../main/appIcon.ts';
import type { MainCtx, MainPlugin } from '../../shared/Plugin.ts';

function apply(ctx: MainCtx) {
  const s = ctx.settings();
  setIconChoice({ icon: String(s.icon), appearance: s.appearance as Appearance, tray: s.tray === true });
}

export default {
  id: 'AppIcon',
  ready(ctx) {
    apply(ctx);
    return () => setIconChoice(null);
  },
  settingsChanged: apply,
} satisfies MainPlugin;
