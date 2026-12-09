import type { PluginMeta } from '../../shared/Plugin.ts';

export default {
  id: 'CustomFonts',
  pluginName: 'Custom Fonts',
  description: 'Use any installed font (or a font file) for the interface, Claude\u2019s replies and code.',
  defaultEnabled: false,
  settings: {
    sans: { type: 'text', label: 'Interface font', description: 'Name of an installed font, e.g. Inter or Segoe UI.', default: '' },
    serif: { type: 'text', label: 'Reply font', description: 'Font for Claude\u2019s answers (Claude uses a serif by default).', default: '' },
    mono: { type: 'text', label: 'Code font', description: 'e.g. JetBrains Mono, Cascadia Code, Consolas.', default: '' },
    sansFile: {
      type: 'file',
      label: 'Interface font file',
      description: 'A .ttf/.otf/.woff/.woff2 file. Wins over the name above.',
      default: '',
      accept: ['ttf', 'otf', 'woff', 'woff2'],
    },
    scale: { type: 'number', label: 'Text size (%)', description: '100 = Claude\u2019s normal size.', default: 100, min: 75, max: 150, step: 5 },
  },
  liveSettings: ['sans', 'serif', 'mono', 'sansFile', 'scale'],
} satisfies PluginMeta;
