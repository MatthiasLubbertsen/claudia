import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'SlimComposer',
  pluginName: 'Slim Composer',
  description: 'Hides the “Claude is AI and can make mistakes” line under the message box and can make the chat column wider.',
  defaultEnabled: false,
  settings: {
    hideDisclaimer: {
      type: 'boolean',
      label: 'Hide the “Claude can make mistakes” line',
      description: 'It still applies. You just don’t have to read it every time.',
      default: true,
    },
    chatWidth: {
      type: 'select',
      label: 'Chat width',
      description: 'How wide the conversation and the message box can get.',
      default: 'default',
      options: [
        { value: 'default', label: 'Claude’s default' },
        { value: 'wide', label: 'Wide' },
        { value: 'wider', label: 'Wider' },
        { value: 'full', label: 'Full window' },
      ],
    },
    composerMaxHeight: {
      type: 'number',
      label: 'Message box max height (% of window)',
      description: 'How tall the message box grows while you type before it scrolls. 0 = Claude’s default.',
      default: 0,
      min: 0,
      max: 80,
      step: 5,
    },
  },
  liveSettings: ['hideDisclaimer', 'chatWidth', 'composerMaxHeight'],
} satisfies PluginMeta;
