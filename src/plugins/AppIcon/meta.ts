import type { PluginMeta } from '../../shared/Plugin.ts';

// Ids must match assets/brand/icons/icons.json (a unit test checks), plus Claude's own
// icon and your own picture.
export default {
  id: 'AppIcon',
  pluginName: 'App Icon',
  description: "Claudia's icon on the taskbar, in Alt+Tab and in the tray: one of Claudia's designs, Claude's own, or a picture of yours. Pick one under Claudia Settings → Themes.",
  defaultEnabled: true,
  settings: {
    icon: {
      type: 'select',
      label: 'Icon',
      default: 'claudia',
      hidden: true,
      options: [
        { value: 'claudia', label: 'Claudia' },
        { value: 'inverted', label: 'Claudia Inverted' },
        { value: 'pride', label: 'Pride' },
        { value: 'pride-inverted', label: 'Pride Inverted' },
        { value: 'claude', label: 'Claude' },
        { value: 'custom', label: 'Your picture' },
      ],
    },
    appearance: {
      type: 'select',
      label: 'Light or dark',
      description: 'System follows your taskbar.',
      default: 'system',
      options: [
        { value: 'system', label: 'System' },
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ],
    },
    tray: { type: 'boolean', label: 'In the tray too', description: "Shows it instead of Claude's tray icon.", default: true },
  },
} satisfies PluginMeta;
