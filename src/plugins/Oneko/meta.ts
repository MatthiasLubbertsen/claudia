import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'Oneko',
  pluginName: 'oneko',
  description: 'A little cat that chases your mouse around the window. From oneko.js by adryd (MIT), via Slick.',
  defaultEnabled: false,
  settings: {
    speed: { type: 'number', label: 'Speed', description: 'Pixels the cat moves per frame.', default: 10, min: 1, max: 40 },
  },
  liveSettings: ['speed'],
} satisfies PluginMeta;
