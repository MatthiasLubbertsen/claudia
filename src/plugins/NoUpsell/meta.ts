import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'NoUpsell',
  pluginName: 'No Upsell',
  description: 'Hides upgrade buttons and promos for other Anthropic products. Usage-limit warnings stay.',
  defaultEnabled: false,
  note: 'Settings › Billing keeps its Upgrade button, so you can still upgrade on purpose.',
  settings: {
    paidPlans: {
      type: 'boolean',
      label: 'Hide upgrade prompts',
      description: '“Upgrade” buttons, links and plan cards outside Settings.',
      default: true,
    },
    productPromos: {
      type: 'boolean',
      label: 'Hide product promos',
      description: 'Nudges for Claude Code, Claude for Science, Code Review and similar.',
      default: true,
    },
  },
  liveSettings: ['paidPlans', 'productPromos'],
} satisfies PluginMeta;
