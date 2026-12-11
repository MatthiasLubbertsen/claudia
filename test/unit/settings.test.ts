import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeValue, parseSettings, pluginConfig } from '../../src/shared/settings.ts';

test('normalizeValue clamps and falls back', () => {
  const n = { type: 'number', label: '', default: 3, min: 0, max: 30 } as const;
  assert.equal(normalizeValue(n, 99), 30);
  assert.equal(normalizeValue(n, '5'), 5);
  assert.equal(normalizeValue(n, 'x'), 3);
  const s = { type: 'select', label: '', default: 'a', options: [{ value: 'a', label: '' }, { value: 'b', label: '' }] } as const;
  assert.equal(normalizeValue(s, 'b'), 'b');
  assert.equal(normalizeValue(s, 'zzz'), 'a');
  assert.equal(normalizeValue({ type: 'color', label: '', default: '#000' }, 'red; x'), '#000');
  assert.equal(normalizeValue({ type: 'boolean', label: '', default: true }, 'false'), true);
});

test('pluginConfig fills defaults', () => {
  const cfg = pluginConfig({ a: { type: 'boolean', label: '', default: true } }, false, { enabled: true, junk: 1 });
  assert.deepEqual(cfg, { enabled: true, a: true });
  assert.equal(pluginConfig({}, true, 'garbage').enabled, true);
});

test('parseSettings returns null for broken JSON', () => {
  assert.equal(parseSettings('{nope'), null);
  assert.ok(parseSettings('{}'));
});

test("a page can't point a file setting at any file", async () => {
  const { fileAccepted, clampForPage } = await import('../../src/main/session.ts');
  const fonts = ['ttf', 'otf', 'woff', 'woff2'];
  assert.equal(fileAccepted('C:\\Fonts\\Inter.TTF', fonts), true);
  assert.equal(fileAccepted('C:\\Users\\a\\AppData\\Roaming\\Claudia\\profile\\Network\\Cookies', fonts), false);
  assert.equal(fileAccepted('/home/a/.ssh/id_ed25519', fonts), false);
  assert.equal(fileAccepted('/x/font.ttf', undefined), false, 'no accept list: nothing');
  const delay = { type: 'number' as const, label: 'd', default: 3, min: 0, max: 30 };
  assert.equal(clampForPage(delay, -4), 0);
  assert.equal(clampForPage(delay, 99), 30);
  assert.equal(clampForPage(delay, 'x'), 'x');
});
