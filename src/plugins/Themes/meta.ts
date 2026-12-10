import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'Themes',
  pluginName: 'Themes',
  description: 'Recolor Claude with a theme (Catppuccin, Nord, Gruvbox, AMOLED, or your own JSON files).',
  defaultEnabled: true,
  settings: {
    theme: {
      type: 'select',
      label: 'Theme',
      description: 'Pick one here or on the Themes page.',
      default: 'none',
      options: [{ value: 'none', label: 'None (Claude default)' }],
      dynamicOptions: 'themes',
    },
    matchMode: {
      type: 'boolean',
      label: 'Switch Claude to the theme\u2019s light/dark mode',
      description: 'For themes with one palette, so code colors and the window frame match. Turning the theme off puts your setting back.',
      default: true,
    },
    customCss: {
      type: 'textarea',
      label: 'Your own CSS',
      description: 'Applied after the theme. Use claude.ai variables like --cds-surface-1.',
      default: '',
      placeholder: ':root { --cds-fill-brand: hotpink !important; }',
    },
  },
  liveSettings: ['theme', 'customCss', 'matchMode'],
} satisfies PluginMeta;
