// Claudia's entry point. Order matters:
//  1. find the installed Claude and check it can run on this Electron
//  2. point userData at Claudia's own profile, mirror native modules (MSIX)
//  3. patch require('electron') for Claude, boot plugins
//  4. require Claude's app.asar, exactly as the official launcher would
// Anything going wrong in 1-4 (or Claude crashing at start three times in a
// row) makes Claudia step aside and start the official Claude instead.

import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, shell, webContents } from 'electron';
import { initAppIcon } from './appIcon.ts';
import { findClaude, type ClaudeInstall } from './claudeFinder.ts';
import { failSafe, launchOfficialClaude, claudeLinksIn } from './failsafe.ts';
import { log } from './log.ts';
import { startMcpSync } from './mcpSync.ts';
import { prepareNatives } from './natives.ts';
import { readyMode } from './readyMode.ts';
import { applyPatches, CLAUDIA_AUMID, setMenuHandlers } from './patch.ts';
import { paths } from './paths.ts';
import { pluginHost } from './pluginHost.ts';
import { allowedOrigin, registerScheme, setupSession } from './session.ts';
import { openSettings, setupSettingsWindow } from './settingsWindow.ts';
import { settingsStore } from './settingsStore.ts';
import { setBuiltinThemes } from './themesStore.ts';
import { userPlugins } from './userPlugins.ts';
import { confirmBuild, initUpdater, startUpdateChecks } from './updaterApp.ts';
import { metas, mains } from 'claudia:plugins/main';
import builtinThemes from 'claudia:themes';

declare const __CLAUDIA_VERSION__: string;
const CLAUDIA_VERSION = typeof __CLAUDIA_VERSION__ === 'string' ? __CLAUDIA_VERSION__ : 'dev';
const appDir = __dirname;

// Claudia's own flags never reach Claude.
const OWN_FLAGS = ['--claudia-safe', '--claudia-official', '--claudia-retry', '--claudia-builtin', '--claudia-ready'];
const flags = new Set(process.argv.filter((a) => OWN_FLAGS.includes(a)));
process.argv = process.argv.filter((a) => !OWN_FLAGS.includes(a));
const safeMode = flags.has('--claudia-safe') || process.env.CLAUDIA_SAFE_MODE === '1';

type BootState = { claudeVersion: string; claudiaVersion: string; attempts: number; at: number };

function readState(): Record<string, any> {
  try {
    return JSON.parse(fs.readFileSync(paths.state, 'utf8'));
  } catch {
    return {};
  }
}
function writeState(patch: Record<string, unknown>) {
  try {
    fs.mkdirSync(paths.home, { recursive: true });
    fs.writeFileSync(paths.state, JSON.stringify({ ...readState(), ...patch }, null, 2));
  } catch (e) {
    log.warn('could not write state.json:', e);
  }
}

const major = (v: string) => Number.parseInt(v.split('.')[0] ?? '', 10);

function preflight(claude: ClaudeInstall): string | null {
  const ours = process.versions.electron;
  if (!claude.electron) {
    log.warn("couldn't read Claude's Electron version; trying anyway");
    return null;
  }
  if (major(claude.electron) !== major(ours)) {
    return `Claude ${claude.version} now runs on Electron ${claude.electron}; this Claudia has Electron ${ours}.`;
  }
  if (claude.electron !== ours) log.warn(`Electron ${ours} differs from Claude's ${claude.electron} (same major, should be fine)`);
  return null;
}

function crashLoop(claude: ClaudeInstall): boolean {
  if (flags.has('--claudia-retry')) return false;
  const boot = readState().boot as BootState | undefined;
  return (
    !!boot &&
    boot.claudeVersion === claude.version &&
    boot.claudiaVersion === CLAUDIA_VERSION &&
    boot.attempts >= 3 &&
    Date.now() - boot.at < 6 * 3600_000
  );
}

function main() {
  log.info(`Claudia ${CLAUDIA_VERSION} on Electron ${process.versions.electron}${safeMode ? ' (safe mode)' : ''}`);

  const claude = findClaude();
  if (flags.has('--claudia-ready')) return readyMode(claude);
  if (flags.has('--claudia-official')) {
    launchOfficialClaude(claude, claudeLinksIn(process.argv));
    app.exit(0);
    return;
  }
  if (!claude) return failSafe('not-found', 'Claude Desktop is not installed (or not where Claudia looks).', null);
  log.info(`Claude ${claude.version} (${claude.kind}, Electron ${claude.electron || '?'}) at ${claude.resources}`);

  const mismatch = preflight(claude);
  if (mismatch) return failSafe('electron-mismatch', mismatch, claude);
  if (crashLoop(claude)) {
    return failSafe('crash-loop', `Claude ${claude.version} failed to start in Claudia 3 times in a row.`, claude);
  }

  // From here on Claude's data lives in Claudia's profile, never the official one.
  fs.mkdirSync(paths.profile, { recursive: true });
  app.setPath('userData', paths.profile);
  app.setAppLogsPath(path.join(paths.logs, 'claude'));
  if (process.platform === 'win32') app.setAppUserModelId(CLAUDIA_AUMID);

  const settings = settingsStore.load();

  try {
    prepareNatives(claude);
  } catch (e) {
    return failSafe('natives', `Could not copy Claude's native modules: ${String(e)}`, claude);
  }

  try {
    const mcp = startMcpSync();
    app.once('will-quit', () => mcp.stop());
  } catch (e) {
    log.warn('MCP config sync did not start:', e);
  }

  setBuiltinThemes(builtinThemes);
  pluginHost.init({ metas, mains, safeMode, isAllowed: allowedOrigin });
  const rescanUserPlugins = () => {
    try {
      pluginHost.setUserMetas(userPlugins.rescan());
    } catch (e) {
      log.warn('could not read the user plugins folder:', e);
    }
  };
  rescanUserPlugins();
  applyPatches(claude, { ownClaudeLinks: () => settingsStore.get().loader.ownClaudeLinks });
  // After applyPatches: its scheme merger has to see this call, or Claude's own
  // registerSchemesAsPrivileged replaces it and claudia:// loses bypassCSP.
  registerScheme();

  // Count this launch as an attempt once we know we are the main instance;
  // reaching claude.ai, or a minute without dying, counts as success here. Both also
  // confirm a downloaded update, unless something threw before then: a build that
  // throws and never gets a claude.ai page up still rolls back, while a good build
  // started offline (no claude.ai page) isn't penalized.
  let succeeded = false;
  const succeed = (why: string, reachedClaude: boolean) => {
    if (reachedClaude) confirmBuild();
    if (succeeded) return;
    succeeded = true;
    writeState({ boot: { claudeVersion: claude.version, claudiaVersion: CLAUDIA_VERSION, attempts: 0, at: Date.now() } });
    log.info('started fine:', why);
    startUpdateChecks();
  };
  let earlyError: unknown = null;
  process.on('uncaughtException', (e) => {
    if (!succeeded) earlyError ??= e;
    log.error('uncaught exception:', e);
  });
  process.on('unhandledRejection', (e) => {
    if (!succeeded) earlyError ??= e;
    log.warn('unhandled rejection:', e);
  });

  const focusedClaudePage = () => {
    const pages = pluginHost.pages();
    const focused = webContents.getFocusedWebContents();
    return focused && pages.includes(focused) ? focused : pages[0];
  };
  const restart = (safe = false) => {
    const args = process.argv.slice(1).filter((a) => !/^claude:\/\//i.test(a));
    app.relaunch({ args: safe ? [...args, '--claudia-safe'] : args });
    app.exit(0);
  };
  const openOfficial = () => launchOfficialClaude(claude);

  const updater = initUpdater({
    claudiaVersion: CLAUDIA_VERSION,
    page: focusedClaudePage,
    isClaudePage: (c) => pluginHost.pages().includes(c),
    restart: () => restart(false),
  });

  setMenuHandlers({
    openSettings,
    reload: () => focusedClaudePage()?.reload(),
    toggleDevTools: () => {
      const c = webContents.getFocusedWebContents() ?? focusedClaudePage();
      c?.toggleDevTools();
    },
    openOfficial,
    openLogs: () => void shell.openPath(paths.logs),
    safeMode: () => restart(true),
  });

  pluginHost.boot();

  app.once('ready', () => {
    if (app.hasSingleInstanceLock()) {
      const prev = readState().boot as BootState | undefined;
      const same = prev && prev.claudeVersion === claude.version && prev.claudiaVersion === CLAUDIA_VERSION;
      writeState({
        boot: { claudeVersion: claude.version, claudiaVersion: CLAUDIA_VERSION, attempts: (same ? prev.attempts : 0) + 1, at: Date.now() },
      });
      setTimeout(() => succeed('still running after a minute', !earlyError), 60_000).unref();
      setTimeout(() => {
        if (!succeeded && earlyError && BrowserWindow.getAllWindows().length === 0) {
          failSafe('no-window', `Claude did not open a window and threw: ${String(earlyError)}`, claude);
        }
      }, 45_000).unref();
    }
    try {
      setupSession({
        appDir,
        claudeVersion: claude.version,
        claudiaVersion: CLAUDIA_VERSION,
        safeMode,
        openSettings,
        onPageBoot: () => succeed('claude.ai loaded', true),
      });
      setupSettingsWindow({
        appDir,
        claude,
        claudiaVersion: CLAUDIA_VERSION,
        safeMode,
        updater,
        actions: {
          reloadPages: () => pluginHost.pages().forEach((p) => p.reload()),
          rescanUserPlugins,
          restart,
          openOfficial,
        },
      });
      pluginHost.ready();
      // Test harness only (test/harness): drives the app for screenshots.
      const hook = process.env.CLAUDIA_TEST_HOOK;
      if (hook) require(hook)({ app, BrowserWindow, webContents, pluginHost, settingsStore, paths, log, openSettings });
    } catch (e) {
      // Plugins are optional: Claude keeps running without them.
      log.error('Claudia setup after ready failed; continuing without plugins:', e);
    }
  });

  if (settings.loader.ownClaudeLinks === false) log.info('claude:// links stay with the official app');
  // Claudia's name and icon on Claude's windows (and the App Icon plugin's choice).
  initAppIcon({ appDir, claudeAsar: claude.asar, claudeExe: claude.exe });

  try {
    require(claude.asar);
  } catch (e) {
    return failSafe('claude-threw', `Claude failed to load: ${e instanceof Error ? e.stack || e.message : String(e)}`, claude);
  }
}

try {
  main();
} catch (e) {
  failSafe('claudia-threw', e instanceof Error ? e.stack || e.message : String(e), null);
}
