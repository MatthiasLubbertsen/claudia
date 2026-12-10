import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'AutoSend',
  pluginName: 'Auto Send',
  description:
    'When you open a claude:// link that starts a new chat with a prompt (claude://claude.ai/new?q=…), send that prompt for you after a short countdown you can cancel. Only prompts from links you opened, never anything else. Prompts over 2,000 characters are left in the box for you to send.',
  defaultEnabled: false,
  mainWindowOnly: true,
  settings: {
    delay: {
      type: 'number',
      label: 'Countdown (seconds)',
      description: 'Time to read the prompt and cancel. Typing or clicking in the box also cancels.',
      default: 3,
      min: 0,
      max: 30,
      step: 1,
    },
  },
  liveSettings: ['delay'],
  note: 'Links have to open in Claudia (Claudia Settings → Claudia → "Open claude:// links in Claudia"). A link from a web page can carry any prompt, so keep a delay you can react to.',
} satisfies PluginMeta;
