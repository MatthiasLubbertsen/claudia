import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'Tabs',
  pluginName: 'Tabs',
  description:
    'A tab bar for chats. Middle-click or Ctrl/Cmd-click a chat in the sidebar (or right-click → Open in Claudia Tab) to open it in a new tab. Drag tabs to reorder, middle-click or × to close, Ctrl+Tab to switch, Ctrl/Cmd+W closes the tab. Open tabs are remembered.',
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
      default: true,
    },
    middleClickCloses: {
      type: 'boolean',
      label: 'Middle-click closes a tab',
      default: true,
    },
  },
  liveSettings: ['chatNavigation', 'showSingleTab', 'middleClickCloses'],
} satisfies PluginMeta;
