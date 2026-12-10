// Modules generated at build time by scripts/build.mjs from src/plugins/* and themes/*.

declare module 'claudia:plugins/main' {
  import type { MainPlugin, PluginMeta } from '../shared/Plugin.ts';
  export const metas: PluginMeta[];
  export const mains: MainPlugin[];
}

declare module 'claudia:plugins/renderer' {
  import type { PluginClass } from '../shared/Plugin.ts';
  export const plugins: Record<string, PluginClass>;
}

declare module 'claudia:themes' {
  const themes: Record<string, Record<string, unknown>>;
  export default themes;
}
