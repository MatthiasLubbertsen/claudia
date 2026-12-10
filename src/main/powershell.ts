// Windows PowerShell for the few things Node can't do itself (COM, Win32 calls).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { log } from './log.ts';

/**
 * A PowerShell single-quoted string literal. PowerShell also treats the curly quotes
 * ‘ ’ ‚ ‛ as single quotes (so a user name like D’Angelo would end the string
 * early): each of them is doubled too.
 */
export const psString = (s: string) => `'${s.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`;

/** Runs a PowerShell snippet hidden and returns what it printed. */
export function powershell(script: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const encoded = Buffer.from(`$ErrorActionPreference = 'Stop'\n${script}`, 'utf16le').toString('base64');
    let out = '';
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    } catch (e) {
      log.warn('could not run PowerShell:', e);
      return resolve('');
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout?.on('data', (d) => (out += d));
    child.stderr?.on('data', (d) => log.warn('PowerShell:', String(d).trim().slice(0, 500)));
    child.on('error', (e) => log.warn('PowerShell failed:', e));
    child.on('close', () => {
      clearTimeout(timer);
      resolve(out.trim());
    });
  });
}
