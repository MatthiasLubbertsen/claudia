// `Claudia.exe --claudia-ready`: started by install.ps1 -Background when a background
// repair is done. No Claude in this process: it only says so, with a notification and
// a tray icon, while you keep working in the official Claude. Clicking either asks the
// official Claude to close (never forced) and starts Claudia, which brings your tabs
// back. It goes away by itself once you've opened Claudia or closed Claude yourself.

import fs from 'node:fs';
import path from 'node:path';
import { app, Menu, nativeImage, Notification, shell, Tray } from 'electron';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';
import { closeOfficial, officialExes, officialRunning } from './officialClaude.ts';
import { CLAUDIA_AUMID } from './patch.ts';
import { paths } from './paths.ts';

type RepairResult = { ok: boolean; message: string; at: number };

const POLL_MS = 60_000;
const LINGER_MS = 10 * 60_000; // with nothing to switch away from
const MAX_MS = 12 * 3600_000;

export function readRepairResult(): RepairResult | null {
  try {
    const r = JSON.parse(fs.readFileSync(paths.repairResult, 'utf8').replace(/^﻿/, ''));
    if (typeof r?.ok !== 'boolean') return null;
    return { ok: r.ok, message: String(r.message ?? ''), at: Number(r.at) || 0 };
  } catch {
    return null;
  }
}

/** Claudia started normally after `since` (it records every good start in state.json). */
function claudiaStartedSince(since: number): boolean {
  try {
    const boot = JSON.parse(fs.readFileSync(paths.state, 'utf8')).boot;
    return typeof boot?.at === 'number' && boot.at > since && boot.attempts === 0;
  } catch {
    return false;
  }
}

export function readyMode(claude: ClaudeInstall | null) {
  // This helper's own Chromium folder, so it never touches Claude's profile.
  app.setPath('userData', path.join(paths.home, 'helper'));
  if (process.platform === 'win32') app.setAppUserModelId(CLAUDIA_AUMID);
  if (!app.requestSingleInstanceLock()) {
    app.exit(0);
    return;
  }

  const started = Date.now();
  const result = readRepairResult() ?? { ok: false, message: "The repair didn't say how it went.", at: 0 };
  const exes = officialExes(claude);
  const testing = process.env.CLAUDIA_NO_FAILSAFE_LAUNCH === '1';
  // Claudia's own icon, from the app folder this runs from (app/assets/brand/icons).
  const iconFile = path.join(__dirname, 'assets', 'brand', 'icons', process.platform === 'win32' ? 'claudia-dark.ico' : 'claudia-dark.png');
  const icon = fs.existsSync(iconFile) ? nativeImage.createFromPath(iconFile) : undefined;
  let tray: Tray | null = null;
  let note: Notification | null = null;
  let switching = false;

  const quit = (why: string) => {
    log.info(`ready helper: done (${why})`);
    tray?.destroy();
    app.exit(0);
  };

  const openClaudia = () => {
    if (testing) return quit('would start Claudia now');
    app.relaunch({ args: [] });
    quit('starting Claudia');
  };

  const act = async () => {
    if (!result.ok) {
      void shell.openPath(path.join(paths.logs, 'repair.log'));
      return quit('opened the repair log');
    }
    if (switching) return;
    switching = true;
    tray?.setToolTip('Claudia: closing Claude…');
    const closed = await closeOfficial(exes);
    if (!closed) {
      log.warn('ready helper: the official Claude is still open');
      new Notification({
        title: 'Claude is still open',
        body: "It didn't close by itself (it may be busy). Claudia opens anyway; close Claude when you're done.",
        icon,
      }).show();
    }
    openClaudia();
  };

  app.whenReady().then(async () => {
    const claudeOpen = await officialRunning(exes);
    const title = result.ok ? 'Claudia is fixed' : "Claudia couldn't fix itself";
    const body = result.ok
      ? claudeOpen
        ? "Click to close Claude and switch to Claudia. Your tabs come back; drafts you haven't sent stay in Claude."
        : 'Click to open Claudia.'
      : `${result.message || 'Something went wrong.'} Click to see what happened.`;
    log.info(`ready helper: ${title} (official Claude ${claudeOpen ? 'open' : 'closed'})`);

    try {
      tray = new Tray(icon ?? nativeImage.createEmpty());
      tray.setToolTip(`Claudia: ${title.toLowerCase()}`);
      tray.on('click', () => void act());
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: result.ok ? 'Switch to Claudia now' : 'Show what went wrong', click: () => void act() },
          { label: 'Not now', click: () => quit('not now') },
        ]),
      );
    } catch (e) {
      log.warn('ready helper: no tray icon:', e);
    }
    if (Notification.isSupported()) {
      note = new Notification({ title, body, icon, timeoutType: 'never' });
      note.on('click', () => void act());
      note.show();
    }
    if (process.env.CLAUDIA_READY_TEST_CLICK === '1') setTimeout(() => void act(), 1500);

    const poll = async () => {
      if (switching) return;
      const age = Date.now() - started;
      if (age > MAX_MS) return quit('waited long enough');
      if (claudiaStartedSince(started)) return quit('Claudia was started');
      if (age > LINGER_MS && !(result.ok && (await officialRunning(exes)))) return quit('nothing left to switch');
    };
    setInterval(() => void poll(), Number(process.env.CLAUDIA_READY_POLL_MS) || POLL_MS);
  });
}
