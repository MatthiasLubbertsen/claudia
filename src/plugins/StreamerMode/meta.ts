import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'StreamerMode',
  pluginName: 'Streamer Mode',
  description: 'Blurs chat titles, your name and (optionally) the conversation while people can see your screen.',
  defaultEnabled: false,
  note:
    'Windows can’t tell an app that it’s being shared, so turn it on yourself: always on, or with the shortcut (it works even while Zoom or Teams is in front).',
  settings: {
    activation: {
      type: 'select',
      label: 'When',
      description: 'The shortcut flips it either way.',
      default: 'always',
      options: [
        { value: 'always', label: 'On whenever this plugin is enabled' },
        { value: 'shortcut', label: 'Off until I press the shortcut' },
      ],
    },
    shortcut: {
      type: 'text',
      label: 'Shortcut',
      description: 'Works system-wide. Electron format, e.g. CommandOrControl+Shift+Alt+H. Empty = no shortcut.',
      default: 'CommandOrControl+Shift+Alt+H',
      maxLength: 60,
    },
    titles: { type: 'boolean', label: 'Hide chat titles', description: 'Sidebar, tabs, header, search, the chats list and the window title.', default: true },
    account: { type: 'boolean', label: 'Hide your name', description: 'The account button in the sidebar.', default: true },
    messages: { type: 'boolean', label: 'Hide the conversation', description: 'Blurs every message. You can still type.', default: false },
    notifications: {
      type: 'boolean',
      label: 'Hide notification text',
      description: 'Desktop notifications just say “Claude” while it’s on.',
      default: true,
    },
    blur: { type: 'number', label: 'Blur strength (px)', description: '6 shows the shape without being readable.', default: 6, min: 2, max: 20 },
  },
  liveSettings: ['activation', 'shortcut', 'titles', 'account', 'messages', 'notifications', 'blur'],
} satisfies PluginMeta;
