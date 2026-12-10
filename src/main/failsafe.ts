// When anything about running Claude inside Claudia looks wrong, Claudia steps
// aside: it starts the official, unmodified Claude (passing along any claude://
// link) and quits. Nothing here touches Claude's data.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, dialog } from 'electron';
import type { ClaudeInstall } from './claudeFinder.ts';
import { MSIX_FAMILY } from './claudeFinder.ts';
import { log } from './log.ts';
import { paths } from './paths.ts';

export function claudeLinksIn(argv: string[]): string[] {
  return argv.filter((a) => /^claude:\/\//i.test(a));
}

function recordFailure(reason: string, detail: string) {
  try {
    const prev = JSON.parse(fs.readFileSync(paths.state, 'utf8'));
    fs.writeFileSync(paths.state, JSON.stringify({ ...prev, lastFailSafe: { at: Date.now(), reason, detail } }, null, 2));
  } catch {
    try {
      fs.mkdirSync(paths.home, { recursive: true });
      fs.writeFileSync(paths.state, JSON.stringify({ lastFailSafe: { at: Date.now(), reason, detail } }, null, 2));
    } catch {}
  }
}

/** Starts the official Claude. Returns false if it couldn't find a way to. */
export function launchOfficialClaude(claude: ClaudeInstall | null, links: string[] = []): boolean {
  const link = links[0];
  const run = (cmd: string, args: string[]) => {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false });
    child.on('error', (e) => log.error('fail-safe launch failed:', cmd, e));
    child.unref();
  };
  try {
    if (process.platform === 'win32') {
      const alias = path.join(
        process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
        'Microsoft',
        'WindowsApps',
        'claude-desktop.exe',
      );
      if ((!claude || claude.kind === 'msix') && fs.existsSync(alias)) {
        // Same arguments the package's own claude:// registration passes.
        run(alias, link ? ['--', link] : []);
        return true;
      }
      if (claude && claude.kind !== 'msix' && fs.existsSync(claude.exe)) {
        run(claude.exe, link ? [link] : []);
        return true;
      }
      if (!link) {
        run('explorer.exe', [`shell:AppsFolder\\${MSIX_FAMILY}!Claude`]);
        return true;
      }
      return false;
    }
    if (process.platform === 'darwin') {
      const bundle = claude?.exe ?? '/Applications/Claude.app';
      run('/usr/bin/open', ['-a', bundle, ...(link ? [link] : [])]);
      return true;
    }
    if (claude && fs.existsSync(claude.exe)) {
      run(claude.exe, link ? [link] : []);
      return true;
    }
  } catch (e) {
    log.error('fail-safe launch threw:', e);
  }
  return false;
}

let stepping = false;

/** install.ps1 copies itself next to Claudia.exe; it can fetch the Electron a new Claude needs. */
function repairScript(): string | null {
  if (process.platform !== 'win32') return null;
  const script = path.join(path.dirname(process.execPath), 'install.ps1');
  return fs.existsSync(script) ? script : null;
}

/** install.ps1 from before background repairs only knows the visible one. */
function canRepairInBackground(script: string): boolean {
  try {
    return /\[switch\]\$Background/.test(fs.readFileSync(script, 'utf8'));
  } catch {
    return false;
  }
}

/** A background repair started in the last 20 minutes that hasn't finished. */
function repairInProgress(): boolean {
  try {
    const at = JSON.parse(fs.readFileSync(paths.repairRunning, 'utf8')).at;
    return typeof at === 'number' && Date.now() - at < 20 * 60_000;
  } catch {
    return false;
  }
}

function runRepair(script: string, background: boolean) {
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  // -Target: the folder this Claudia runs from, which may not be the default one.
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...(background ? ['-NonInteractive'] : []), '-File', script, '-Repair', '-Target', path.dirname(script)];
  let stdio: 'ignore' | ['ignore', number, number] = 'ignore';
  if (background) {
    args.push('-Background');
    try {
      fs.mkdirSync(paths.logs, { recursive: true });
      fs.rmSync(paths.repairResult, { force: true });
      fs.writeFileSync(paths.repairRunning, JSON.stringify({ at: Date.now(), pid: process.pid }));
      const fd = fs.openSync(path.join(paths.logs, 'repair.log'), 'w');
      stdio = ['ignore', fd, fd];
    } catch (e) {
      log.warn('could not prepare the repair log:', e);
    }
  }
  const child = spawn(ps, args, { detached: true, stdio, windowsHide: background });
  child.on('error', (e) => log.error('could not start the repair:', e));
  child.unref();
}

/** Claude updated to a new Electron: offer to fetch it instead of silently opening plain Claude. */
function offerRepair(detail: string, claude: ClaudeInstall | null, argv: string[], script: string) {
  void app.whenReady().then(() => {
    const links = claudeLinksIn(argv);
    const openClaude = () => {
      const launched = launchOfficialClaude(claude, links);
      app.exit(launched ? 0 : 1);
    };
    if (repairInProgress()) {
      log.info('a background repair is still running; opening the official Claude meanwhile');
      return openClaude();
    }
    const background = canRepairInBackground(script);
    const intro = `${detail}\n\nClaudia needs the Electron that matches (about 150 MB) before it can run Claude again.`;
    // 0: repair in the background, 1: repair now (visible), 2: just open Claude.
    let choice: number;
    if (background) {
      choice = dialog.showMessageBoxSync({
        type: 'info',
        title: 'Claudia',
        message: 'Claude was updated',
        detail: intro,
        buttons: [
          "Use Claude now\nOpens the official Claude right away and fixes Claudia in the background. A notification tells you when it's ready.",
          'Repair now\nFixes Claudia while you wait (about a minute), then opens it.',
          'Just open Claude\nOpens the official Claude and leaves Claudia as it is for now.',
        ],
        defaultId: 0,
        cancelId: 2,
      });
    } else {
      const old = dialog.showMessageBoxSync({
        type: 'info',
        title: 'Claudia',
        message: 'Claude was updated',
        detail: `${intro}\n\nRepair takes about a minute and restarts Claudia. Until then, Claude opens without Claudia.`,
        buttons: ['Repair now', 'Open Claude without Claudia'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      choice = old === 0 ? 1 : 2;
    }
    if (choice === 0) {
      log.info('repairing in the background; the official Claude opens meanwhile');
      runRepair(script, true);
      return openClaude();
    }
    if (choice === 1) {
      log.info('starting the repair');
      runRepair(script, false);
      app.exit(0);
      return;
    }
    openClaude();
  });
}

/** Logs why, starts official Claude, quits Claudia. */
export function failSafe(reason: string, detail: string, claude: ClaudeInstall | null, argv = process.argv) {
  if (stepping) return;
  stepping = true;
  log.error(`fail-safe (${reason}): ${detail}`);
  recordFailure(reason, detail);
  const script = reason === 'electron-mismatch' && process.env.CLAUDIA_NO_FAILSAFE_LAUNCH !== '1' ? repairScript() : null;
  if (script) return offerRepair(detail, claude, argv, script);
  const launched = process.env.CLAUDIA_NO_FAILSAFE_LAUNCH === '1' ? false : launchOfficialClaude(claude, claudeLinksIn(argv));
  if (!launched) log.error('could not start the official Claude either');
  app.exit(launched ? 0 : 1);
}
