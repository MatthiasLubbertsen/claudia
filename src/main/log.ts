import fs from 'node:fs';
import path from 'node:path';
import { paths } from './paths.ts';

// Plain appendFileSync: few lines, and it must survive an immediate app.exit().
let file: string | null = null;

function target(): string | null {
  if (file) return file;
  try {
    fs.mkdirSync(paths.logs, { recursive: true });
    const f = path.join(paths.logs, 'claudia.log');
    // Keep one previous log around; logs hold Claudia's own events, never page content.
    try {
      if (fs.statSync(f).size > 2_000_000) fs.renameSync(f, f + '.old');
    } catch {}
    file = f;
  } catch {
    file = null;
  }
  return file;
}

function write(level: string, args: unknown[]) {
  const text = args
    .map((a) => (a instanceof Error ? `${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : safeJson(a)))
    .join(' ');
  (level === 'error' ? console.error : console.log)(`[claudia] ${text}`);
  const f = target();
  if (!f) return;
  try {
    fs.appendFileSync(f, `${new Date().toISOString()} [${level}] ${text}\n`);
  } catch {}
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export const log = {
  info: (...a: unknown[]) => write('info', a),
  warn: (...a: unknown[]) => write('warn', a),
  error: (...a: unknown[]) => write('error', a),
};
