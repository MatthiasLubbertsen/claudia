// settings.json in Claudia's folder. Written atomically; edits made by hand while
// Claudia runs are picked up. A file that doesn't parse is left alone (and logged)
// so one typo never wipes everyone's settings.

import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.ts';
import { paths } from './paths.ts';
import { DEFAULT_SETTINGS, parseSettings, type ClaudiaSettings } from '../shared/settings.ts';

type Listener = (next: ClaudiaSettings, prev: ClaudiaSettings) => void;

let current: ClaudiaSettings = structuredClone(DEFAULT_SETTINGS);
let lastWritten = '';
const listeners = new Set<Listener>();

function read(): ClaudiaSettings | null {
  let text: string;
  try {
    text = fs.readFileSync(paths.settings, 'utf8');
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const parsed = parseSettings(text.replace(/^﻿/, ''));
  if (!parsed) log.warn('settings.json does not parse; keeping the previous settings');
  return parsed;
}

function write(next: ClaudiaSettings) {
  const text = JSON.stringify(next, null, 2) + '\n';
  fs.mkdirSync(path.dirname(paths.settings), { recursive: true });
  const tmp = `${paths.settings}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, paths.settings);
  lastWritten = text;
}

function emit(next: ClaudiaSettings, prev: ClaudiaSettings) {
  for (const l of listeners) {
    try {
      l(next, prev);
    } catch (e) {
      log.warn('settings listener failed:', e);
    }
  }
}

export const settingsStore = {
  load(): ClaudiaSettings {
    current = read() ?? current;
    fs.watchFile(paths.settings, { interval: 1500 }, () => {
      let text = '';
      try {
        text = fs.readFileSync(paths.settings, 'utf8');
      } catch {}
      if (text === lastWritten) return;
      const next = read();
      if (!next) return;
      const prev = current;
      current = next;
      emit(next, prev);
    });
    return current;
  },
  get(): ClaudiaSettings {
    return current;
  },
  update(mutate: (draft: ClaudiaSettings) => void) {
    const prev = current;
    const draft = structuredClone(current);
    mutate(draft);
    current = draft;
    try {
      write(draft);
    } catch (e) {
      log.error('could not save settings:', e);
    }
    emit(draft, prev);
  },
  setPlugin(id: string, key: string, value: unknown) {
    settingsStore.update((d) => {
      d.plugins[id] = { ...d.plugins[id], [key]: value as never };
    });
  },
  onChange(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
