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
