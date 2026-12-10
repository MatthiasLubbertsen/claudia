// Themes: the ones shipped with Claudia plus any *.json dropped into
// %APPDATA%\Claudia\themes (same id = the user's file wins).

import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.ts';
import { paths } from './paths.ts';

export type ThemeFile = { id: string; source: 'builtin' | 'user'; theme: Record<string, unknown> };

let builtins: ThemeFile[] = [];

export function setBuiltinThemes(list: Record<string, Record<string, unknown>>) {
  builtins = Object.entries(list).map(([id, theme]) => ({ id, source: 'builtin', theme }));
}

export function loadThemes(): ThemeFile[] {
  const byId = new Map(builtins.map((t) => [t.id, t]));
  let names: string[] = [];
  try {
    names = fs.readdirSync(paths.userThemes).filter((n) => n.toLowerCase().endsWith('.json'));
  } catch {}
  for (const name of names) {
    const id = name.slice(0, -5).toLowerCase().replace(/[^\w-]+/g, '-');
    try {
      const text = fs.readFileSync(path.join(paths.userThemes, name), 'utf8').replace(/^﻿/, '');
      if (text.length > 512_000) throw new Error('too big');
      const theme = JSON.parse(text);
      if (!theme || typeof theme !== 'object' || Array.isArray(theme)) throw new Error('not an object');
      byId.set(id, { id, source: 'user', theme });
    } catch (e) {
      log.warn(`theme ${name} skipped:`, e instanceof Error ? e.message : e);
    }
  }
  return [...byId.values()].sort((a, b) => String(a.theme.name ?? a.id).localeCompare(String(b.theme.name ?? b.id)));
}
