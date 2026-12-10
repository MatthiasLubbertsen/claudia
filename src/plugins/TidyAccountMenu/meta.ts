import type { PluginMeta } from '../../shared/Plugin.ts';

const item = (label: string) => ({ type: 'boolean' as const, label: `Move “${label}”`, default: true });

export default {
  id: 'TidyAccountMenu',
  pluginName: 'Tidy Account Menu',
  description: 'Moves Language, Help, View all plans and Get apps out of the account menu (bottom-left) and into Claude’s Settings dialog.',
  defaultEnabled: true,
  settings: {
    language: item('Language'),
    help: item('Help'),
    plans: item('View all plans'),
    apps: item('Get apps and extensions'),
  },
  liveSettings: ['language', 'help', 'plans', 'apps'],
} satisfies PluginMeta;
