// Plugin settings schema. Shapes follow Slick's (src/shared/settings.ts), trimmed down.

import { DEFAULT_UPDATES, normalizeUpdates, type UpdateSettings } from './updates.ts';

type Base = { label: string; description?: string; hidden?: boolean };

export type Setting =
  | (Base & { type: 'boolean'; default: boolean })
  | (Base & { type: 'number'; default: number; min?: number; max?: number; step?: number })
  | (Base & { type: 'text'; default: string; maxLength?: number; placeholder?: string })
  | (Base & { type: 'textarea'; default: string; placeholder?: string })
  | (Base & { type: 'color'; default: string })
  | (Base & {
      type: 'select';
      default: string;
      options: { value: string; label: string }[];
      /** Options filled in at runtime (e.g. every installed theme). Any string is accepted. */
      dynamicOptions?: 'themes';
    })
  | (Base & { type: 'file'; default: string; accept?: string[] });

export type SettingsSchema = Record<string, Setting>;
export type SettingValue = string | number | boolean;
export type PluginSettings = { enabled: boolean; [key: string]: SettingValue };

export type ClaudiaSettings = {
  plugins: Record<string, Partial<PluginSettings>>;
  loader: {
    /** Claudia answers claude:// links (the installer's choice; kept in sync by it). */
    ownClaudeLinks: boolean;
    /** Claudia's own updates (Settings → Updates). */
    updates: UpdateSettings;
  };
};

export const DEFAULT_SETTINGS: ClaudiaSettings = {
  plugins: {},
  loader: { ownClaudeLinks: true, updates: { ...DEFAULT_UPDATES } },
};

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Coerce one value to what the schema allows; fall back to the default. */
export function normalizeValue(setting: Setting, value: unknown): SettingValue {
  switch (setting.type) {
    case 'boolean':
      return typeof value === 'boolean' ? value : setting.default;
    case 'number': {
      let n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
      if (!Number.isFinite(n)) return setting.default;
      if (setting.min !== undefined) n = Math.max(setting.min, n);
      if (setting.max !== undefined) n = Math.min(setting.max, n);
      return n;
    }
    case 'select':
      if (typeof value !== 'string') return setting.default;
      if (setting.dynamicOptions) return value.slice(0, 200);
      return setting.options.some((o) => o.value === value) ? value : setting.default;
    case 'color':
      return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : setting.default;
    case 'text':
      return typeof value === 'string' ? value.slice(0, setting.maxLength ?? 10_000) : setting.default;
    default:
      return typeof value === 'string' ? value : setting.default;
  }
}

/** Full, typed settings for one plugin: stored values over defaults. */
export function pluginConfig(
  schema: SettingsSchema,
  defaultEnabled: boolean,
  stored: unknown,
): PluginSettings {
  const src = record(stored) ? stored : {};
  const out: PluginSettings = { enabled: typeof src.enabled === 'boolean' ? src.enabled : defaultEnabled };
  for (const [key, setting] of Object.entries(schema)) out[key] = normalizeValue(setting, src[key]);
  return out;
}

/** Parse settings.json text. Returns null when it doesn't parse, so callers keep what they had. */
export function parseSettings(text: string): ClaudiaSettings | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!record(raw)) return null;
  const plugins = record(raw.plugins) ? (raw.plugins as ClaudiaSettings['plugins']) : {};
  const loader = record(raw.loader) ? raw.loader : {};
  return {
    plugins,
    loader: {
      ownClaudeLinks:
        typeof loader.ownClaudeLinks === 'boolean' ? loader.ownClaudeLinks : DEFAULT_SETTINGS.loader.ownClaudeLinks,
      updates: normalizeUpdates(loader.updates),
    },
  };
}
