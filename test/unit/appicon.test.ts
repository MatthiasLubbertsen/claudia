// The App Icon's pure parts: which icon for which taskbar, Claude's window titles, the tray
// files, and the shortcut updater's script.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isClaudeTrayFile, readDesigns, renameTitle, themeFor, trayFileFor } from '../../src/main/appIcon.ts';
import { parseShortcutResult, shortcutScript } from '../../src/main/shortcuts.ts';
import { officialExes } from '../../src/main/officialClaude.ts';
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

test('shortcutScript: a curly apostrophe in the profile path stays inside the string', () => {
  const script = shortcutScript('C:\\Users\\O\u2019Brien\\Claudia\\Claudia.exe', 'C:\\Users\\O\u2018Brien\\x.ico', 'Claudia.Claudia');
  assert.match(script, /\$exe = 'C:\\Users\\O\u2019\u2019Brien\\Claudia\\Claudia\.exe'/);
  assert.match(script, /\$icon = 'C:\\Users\\O\u2018\u2018Brien\\x\.ico'/);
});

test('parseShortcutResult: no output is a failure, not success', () => {
  assert.equal(parseShortcutResult(''), null);
  assert.equal(parseShortcutResult('Add-Type : something broke'), null);
  assert.equal(parseShortcutResult('{}'), null);
  assert.deepEqual(parseShortcutResult('noise\r\n{"changed":2,"failed":0}\r\n'), { changed: 2, failed: 0 });
  assert.deepEqual(parseShortcutResult('{"changed":0,"failed":1}'), { changed: 0, failed: 1 });
});

test("officialExes: Squirrel's running claude.exe is the app-x.y.z one, not the stub", () => {
  const base = 'C:\\Users\\a\\AppData\\Local\\AnthropicClaude';
  const claude = {
    kind: 'squirrel' as const,
    resources: `${base}\\app-1.2.0\\resources`,
    asar: `${base}\\app-1.2.0\\resources\\app.asar`,
    exe: `${base}\\claude.exe`,
    version: '1.2.0',
    electron: '',
  };
  const exes = officialExes(claude, () => ['app-1.1.0', 'app-1.2.0', 'packages', 'Update.exe'], 'win32');
  assert.deepEqual(exes.sort(), [`${base}\\app-1.1.0\\claude.exe`, `${base}\\app-1.2.0\\claude.exe`, `${base}\\claude.exe`].sort());
  assert.deepEqual(officialExes(claude, () => [], 'linux'), []);
});
