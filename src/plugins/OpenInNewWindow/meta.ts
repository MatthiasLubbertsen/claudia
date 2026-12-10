import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'OpenInNewWindow',
  pluginName: 'Open in New Window',
  description:
    'Right-click a chat in the sidebar (or any claude.ai chat link) → Open in New Window, to keep two chats side by side.',
  defaultEnabled: true,
  settings: {},
  note: 'Extra windows show claude.ai with your login, themes and plugins, but local MCP servers and other desktop-only tools only work in the main window. Not available for Claude’s local (Cowork/gateway) chats.',
} satisfies PluginMeta;
