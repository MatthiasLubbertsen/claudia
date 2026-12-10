// Who answers claude:// links: Claudia or the official app. install.ps1 makes the
// first choice; the settings window can flip it later. Windows only for now (on
// macOS the choice is made by whichever app last claimed the scheme).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { app } from 'electron';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';

const KEY = 'HKCU\\Software\\Classes\\claude';

function reg(args: string[]) {
  execFileSync('reg.exe', args, { stdio: 'ignore', windowsHide: true });
}

function writeHandler(exe: string, label: string) {
  reg(['add', KEY, '/ve', '/d', `URL:${label}`, '/f']);
  reg(['add', KEY, '/v', 'URL Protocol', '/d', '', '/f']);
  reg(['add', `${KEY}\\DefaultIcon`, '/ve', '/d', `"${exe}",0`, '/f']);
  reg(['add', `${KEY}\\shell\\open\\command`, '/ve', '/d', `"${exe}" "--" "%1"`, '/f']);
}

export function claimClaudeLinks(): boolean {
  if (process.platform !== 'win32') return app.setAsDefaultProtocolClient('claude', process.execPath, ['--']);
  try {
    writeHandler(process.execPath, 'Claude (Claudia)');
    return true;
  } catch (e) {
    log.warn('could not claim claude:// links:', e);
    return false;
  }
}

/** Gives claude:// back: the MSIX app's own registration shows through again, a Squirrel install gets its entry back. */
export function releaseClaudeLinks(claude: ClaudeInstall | null): boolean {
  if (process.platform !== 'win32') return app.removeAsDefaultProtocolClient('claude', process.execPath, ['--']);
  try {
    try {
      reg(['delete', KEY, '/f']);
    } catch {}
    if (claude?.kind === 'squirrel' && fs.existsSync(claude.exe)) writeHandler(claude.exe, 'Claude');
    return true;
  } catch (e) {
    log.warn('could not release claude:// links:', e);
    return false;
  }
}
