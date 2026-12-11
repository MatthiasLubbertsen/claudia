import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'SidebarTrim',
  pluginName: 'Sidebar Trim',
  description: 'Adds the Code tab’s “More” and “Edit sidebar” to the Chat sidebar: hover More, choose Edit sidebar…, and untick what you don’t use (Projects, Artifacts, Explore...).',
  defaultEnabled: true,
  settings: {
    hidden: {
      type: 'text',
      label: 'Hidden items',
      description: 'Managed from Edit sidebar… under the sidebar’s More.',
      default: '[]',
      hidden: true,
    },
  },
  liveSettings: ['hidden'],
} satisfies PluginMeta;
