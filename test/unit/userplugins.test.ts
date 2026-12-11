import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parseSchema, parseUserMeta, scanUserPlugins, wrapUserCode, USER_PREFIX } from '../../src/main/userPlugins.ts';
import { classFrom, userPluginLoader } from '../../src/renderer/userPlugins.ts';
import { ClaudiaPlugin } from '../../src/shared/Plugin.ts';
import { normalizeValue, pluginConfig } from '../../src/shared/settings.ts';

const good = {
  name: 'Hello',
  description: 'Says hi',
  version: '1.0.0',
  author: 'me',
  defaultEnabled: true,
  settings: {
    greeting: { type: 'text', label: 'Greeting', default: 'hi' },
    loud: { type: 'boolean', label: 'Loud', default: false },
    size: { type: 'number', label: 'Size', default: 3, min: 1, max: 5 },
    mode: { type: 'select', label: 'Mode', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
  },
  liveSettings: ['greeting', 'nope'],
};

test('parseUserMeta: namespaced id, always off by default, metadata kept', () => {
  const m = parseUserMeta('Hello', good);
  assert.equal(m.id, `${USER_PREFIX}Hello`);
  assert.equal(m.source, 'user');
  assert.equal(m.defaultEnabled, false);
  assert.equal(m.pluginName, 'Hello');
  assert.equal(m.version, '1.0.0');
  assert.equal(m.author, 'me');
  assert.deepEqual(m.liveSettings, ['greeting']);
  for (const [key, s] of Object.entries(m.settings)) assert.deepEqual(normalizeValue(s, s.default), s.default, key);
  assert.equal(pluginConfig(m.settings, m.defaultEnabled, undefined).enabled, false);
});

test('parseUserMeta: refuses what it should', () => {
  const bad: [string, unknown, RegExp][] = [
    ['ok', null, /object/],
    ['ok', { description: 'x' }, /name is missing/],
    ['../evil', good, /folder name/],
    ['ok', { ...good, main: 'main.js' }, /page only/],
    ['ok', { name: 'x', settings: { f: { type: 'file', label: 'F', default: '' } } }, /file settings/],
    ['ok', { name: 'x', settings: { enabled: { type: 'boolean', label: 'E', default: true } } }, /can't be a setting/],
    ['ok', { name: 'x', settings: { n: { type: 'number', label: 'N', default: 9, max: 5 } } }, /allowed values/],
    ['ok', { name: 'x', settings: { s: { type: 'select', label: 'S', default: 'z', options: [{ value: 'a', label: 'A' }] } } }, /allowed values/],
    ['ok', { name: 'x', settings: { c: { type: 'color', label: 'C', default: 'red' } } }, /allowed values/],
    ['ok', { name: 'x', settings: { w: { type: 'weird', label: 'W', default: 1 } } }, /unknown type/],
    ['ok', { name: 'x', settings: { b: { type: 'boolean', default: true } } }, /label is missing/],
  ];
  for (const [folder, raw, re] of bad) assert.throws(() => parseUserMeta(folder, raw), re, JSON.stringify(raw));
});

test('parseSchema: dynamic theme options accept any default', () => {
  const s = parseSchema({ t: { type: 'select', label: 'T', default: 'nord', options: [], dynamicOptions: 'themes' } });
  assert.equal(s.t!.type, 'select');
});

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'claudia-up-'));
}
function plugin(dir: string, folder: string, files: Record<string, string>) {
  fs.mkdirSync(path.join(dir, folder), { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, folder, name), text);
}

test('scanUserPlugins: loads good folders, reports broken ones, never throws', () => {
  const dir = tmp();
  try {
    plugin(dir, 'Hello', { 'plugin.json': '﻿' + JSON.stringify(good), 'index.js': 'module.exports = class { start() {} };' });
    plugin(dir, 'NoJson', { 'index.js': '' });
    plugin(dir, 'BadJson', { 'plugin.json': '{nope', 'index.js': '' });
    plugin(dir, 'NoIndex', { 'plugin.json': JSON.stringify({ name: 'x' }) });
    plugin(dir, 'WithMain', { 'plugin.json': JSON.stringify({ name: 'x' }), 'index.js': '', 'main.js': '' });
    fs.writeFileSync(path.join(dir, 'loose.js'), '');
    fs.writeFileSync(path.join(dir, 'readme.txt'), '');
    fs.mkdirSync(path.join(dir, '.hidden'));
    const r = scanUserPlugins(dir);
    assert.deepEqual(r.plugins.map((p) => p.meta.id), ['user:Hello']);
    const byFolder = Object.fromEntries(r.problems.map((p) => [p.folder, p.error]));
    assert.deepEqual(Object.keys(byFolder).sort(), ['BadJson', 'NoIndex', 'NoJson', 'WithMain', 'loose.js']);
    assert.match(byFolder.NoJson!, /plugin.json is missing/);
    assert.match(byFolder.BadJson!, /plugin.json:/);
    assert.match(byFolder.NoIndex!, /index.js is missing/);
    assert.match(byFolder.WithMain!, /main.js/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual(scanUserPlugins(path.join(os.tmpdir(), 'claudia-does-not-exist-xyz')), { plugins: [], problems: [] });
});

test('classFrom: require("claudia") only, and a plugin class has to come out', () => {
  const C = classFrom((module, _e, require) => {
    const { ClaudiaPlugin: Base } = require('claudia') as { ClaudiaPlugin: typeof ClaudiaPlugin };
    module.exports = class extends Base {
      start() {}
    };
  });
  assert.ok(C.prototype instanceof ClaudiaPlugin);
  assert.ok(classFrom((_m, exports) => void (exports.default = class { start() {} })));
  assert.throws(() => classFrom((_m, _e, require) => void require('fs')), /only require\('claudia'\)/);
  assert.throws(() => classFrom((module) => void (module.exports = { hi: 1 })), /export a plugin class/);
});

/** Runs wrapped code the way the page would, against a fake window. */
function pageWith(codeFor: (id: string) => string) {
  const win: any = {};
  const load = userPluginLoader(win, async (id) => {
    new Function('window', codeFor(id))(win);
  });
  return { win, load };
}

test('loader: wrapped index.js registers its class for that id only', async () => {
  const code = `const { ClaudiaPlugin } = require('claudia'); module.exports = class Hi extends ClaudiaPlugin { start() { this.ok = true; } };`;
  const { win, load } = pageWith((id) => wrapUserCode(id, 'Hi', code));
  const C = await load('user:Hi');
  assert.equal(C.name, 'Hi');
  assert.equal(await load('user:Hi'), C, 'cached per page');
  assert.throws(() => (win.__claudiaUserDefine = null), TypeError);
  // Nobody is waiting for this id: ignored.
  win.__claudiaUserDefine('user:Other', () => {
    throw new Error('should not run');
  });
});

test('loader: broken files reject, and can be retried', async () => {
  let code = 'this is not javascript';
  const { load } = pageWith((id) => wrapUserCode(id, 'X', code));
  await assert.rejects(load('user:X'), SyntaxError);
  code = 'module.exports = 42;';
  await assert.rejects(load('user:X'), /export a plugin class/);
  code = 'throw new Error("boom")';
  await assert.rejects(load('user:X'), /boom/);
  code = 'module.exports = class { start() {} };';
  assert.equal(typeof (await load('user:X')), 'function');
});

test('loader: code that never registers is an error, not a hang', async () => {
  const { load } = pageWith(() => '/* nothing */');
  await assert.rejects(load('user:Quiet'), /didn't register/);
});

test('wrapUserCode: a trailing line comment cannot swallow the wrapper', async () => {
  const { load } = pageWith((id) => wrapUserCode(id, 'C', 'module.exports = class { start() {} } // done'));
  assert.equal(typeof (await load('user:C')), 'function');
});

test('the Your plugins tab only shows when the plugins folder has something', async () => {
  const { visibleTabs } = await import('../../src/renderer/entryPoints.ts');
  assert.deepEqual(visibleTabs(false).map((t) => t.id), ['plugins', 'themes', 'updates']);
  assert.deepEqual(visibleTabs(true).map((t) => t.id), ['plugins', 'user-plugins', 'themes', 'updates']);
});
