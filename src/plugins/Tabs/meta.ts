import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'Tabs',
  pluginName: 'Tabs',
  description:
    'A tab bar for chats. Middle-click a chat in the sidebar, or right-click it → Open in New Tab (Ctrl/Cmd-click works on chat links). Drag tabs to reorder, middle-click or × to close, Ctrl+Tab to switch, Ctrl/Cmd+W closes the tab. Open tabs are remembered.',
  defaultEnabled: true,
  mainWindowOnly: true,
  settings: {
    chatNavigation: {
      type: 'select',
      label: 'Clicking a chat in the sidebar',
      default: 'current-tab',
      options: [
        { value: 'current-tab', label: 'Opens it in the current tab (like a browser)' },
        { value: 'new-tab', label: 'Opens it in a new tab' },
      ],
    },
    showSingleTab: {
      type: 'boolean',
      label: 'Show the tab bar with only one tab',
      description: 'Off: it appears once a second chat is open, so it doesn\u2019t repeat the chat\u2019s title above itself.',
      default: false,
    },
    middleClickCloses: {
      type: 'boolean',
      label: 'Middle-click closes a tab',
      default: true,
    },
  },
  liveSettings: ['chatNavigation', 'showSingleTab', 'middleClickCloses'],
} satisfies PluginMeta;
