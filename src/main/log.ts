import fs from 'node:fs';
import path from 'node:path';
import { paths } from './paths.ts';

let stream: fs.WriteStream | null = null;

function open(): fs.WriteStream | null {
  if (stream) return stream;
  try {
    fs.mkdirSync(paths.logs, { recursive: true });
    const file = path.join(paths.logs, 'claudia.log');
    // Keep one previous log around; logs never hold page content, only Claudia's own events.
    try {
      if (fs.statSync(file).size > 2_000_000) fs.renameSync(file, file + '.old');
    } catch {}
    stream = fs.createWriteStream(file, { flags: 'a' });
  } catch {
    stream = null;
  }
  return stream;
}

function write(level: string, args: unknown[]) {
  const text = args
    .map((a) => (a instanceof Error ? `${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : safeJson(a)))
    .join(' ');
  const line = `${new Date().toISOString()} [${level}] ${text}`;
  (level === 'error' ? console.error : console.log)(`[claudia] ${text}`);
  open()?.write(line + '\n');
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
