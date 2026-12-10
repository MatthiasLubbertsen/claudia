import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'SidebarTrim',
  pluginName: 'Sidebar Trim',
  description: 'Right-click an item in the sidebar (Projects, Artifacts, Design, Explore...) to hide it, like “Edit sidebar” in the Code tab.',
  defaultEnabled: true,
  settings: {
    hidden: {
      type: 'text',
      label: 'Hidden items',
      description: 'Managed from the sidebar’s right-click menu.',
      default: '[]',
      hidden: true,
    },
  },
  liveSettings: ['hidden'],
} satisfies PluginMeta;
