// The App Icon's pure parts: which icon for which taskbar, Claude's window titles, the tray
// files, and the shortcut updater's script.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isClaudeTrayFile, readDesigns, renameTitle, themeFor, trayFileFor } from '../../src/main/appIcon.ts';
import { shortcutScript } from '../../src/main/shortcuts.ts';
import { psString } from '../../src/main/powershell.ts';

test('themeFor: an explicit choice wins, System follows the taskbar', () => {
  assert.equal(themeFor('light', true), 'light');
  assert.equal(themeFor('dark', false), 'dark');
  assert.equal(themeFor('system', true), 'dark');
  assert.equal(themeFor('system', false), 'light');
});

test("renameTitle: only Claude's own window names change", () => {
  assert.equal(renameTitle('Claude'), 'Claudia');
  assert.equal(renameTitle('Claude \u00b7 Snake game'), 'Claudia \u00b7 Snake game');
  for (const t of ['Claudia', 'Claudia Settings', 'Claude Code', 'Quick Entry', 'Talking to Claude', '']) assert.equal(renameTitle(t), t);
});

test("isClaudeTrayFile: Claude's tray icons, not anything else", () => {
  for (const f of ['C:\\Claude\\resources\\Tray-Win32.ico', 'C:\\Claude\\resources\\Tray-Win32-Dark.ico', '/opt/Claude/TrayIconLinux.png', 'TrayIconLinux-Dark.png']) {
    assert.ok(isClaudeTrayFile(f), f);
  }
  for (const f of ['TrayIconTemplate.png', 'TrayIconTemplate@2x.png', 'icon.ico', 'artifact-tray.png', 'Tray-Win32.ico.bak']) assert.ok(!isClaudeTrayFile(f), f);
});

test('trayFileFor: mono follows Claude, others are fixed', () => {
  assert.equal(trayFileFor('mono', 'Tray-Win32.ico'), 'tray-black');
  assert.equal(trayFileFor('mono', 'Tray-Win32-Dark.ico'), 'tray-white');
  assert.equal(trayFileFor('mono', 'TrayIconLinux-Dark.png'), 'tray-white');
  assert.equal(trayFileFor('tray-pride', 'Tray-Win32-Dark.ico'), 'tray-pride');
});

test('readDesigns drops anything malformed', () => {
  const ok = { id: 'a', label: 'A', light: 'a-light', dark: 'a-dark', tray: 'mono' };
  assert.deepEqual(readDesigns(JSON.stringify([ok, { ...ok, id: '../x' }, { ...ok, dark: 5 }, null])), [ok]);
  assert.deepEqual(readDesigns('not json'), []);
  assert.deepEqual(readDesigns('{}'), []);
});

test('shortcutScript quotes paths and keeps the taskbar ID', () => {
  const script = shortcutScript("C:\\Users\\O'Neil\\Claudia\\Claudia.exe", "C:\\Users\\O'Neil\\AppData\\Roaming\\Claudia\\icons\\app-1.ico", 'Claudia.Claudia');
  assert.match(script, /\$exe = 'C:\\Users\\O''Neil\\Claudia\\Claudia\.exe'/);
  assert.match(script, /\$icon = 'C:\\Users\\O''Neil\\AppData\\Roaming\\Claudia\\icons\\app-1\.ico'/);
  assert.match(script, /\$id = 'Claudia\.Claudia'/);
  // Only shortcuts that start Claudia.exe with no arguments (not the Repair one).
  assert.match(script, /\$sc\.TargetPath -ne \$exe -or \$sc\.Arguments/);
  assert.match(script, /User Pinned/);
  // The C# here-string's end marker has to start its line.
  assert.match(script, /\n'@\n/);
});

test('appIcon: PowerShell strings double curly quotes too (PowerShell ends strings at them)', () => {
  assert.equal(psString("O'Neil"), "'O''Neil'");
  assert.equal(psString('D’Angelo ‘a‚b‛c'), "'D’’Angelo ‘‘a‚‚b‛‛c'");
  assert.equal(psString('plain $x `y'), "'plain $x `y'");
});
