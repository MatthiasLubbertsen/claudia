import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { compileTheme, contrast, parseColor, pickPalette, type Theme } from '../../src/plugins/Themes/compile.ts';

const dir = path.join(process.env.CLAUDIA_ROOT!, 'themes');
const themes = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));

test('parseColor', () => {
  assert.deepEqual(parseColor('#fff'), [255, 255, 255, 1]);
  assert.equal(parseColor('not a color'), null);
});

test('there are themes', () => assert.ok(themes.length >= 4));

for (const file of themes) {
  test(`theme ${file}: compiles and stays readable in light and dark`, () => {
    const theme = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as Theme;
    for (const mode of ['light', 'dark'] as const) {
      const p = pickPalette(theme, mode);
      assert.ok(p, `${mode}: no palette`);
      const css = compileTheme(theme, mode);
      assert.match(css, /--cds-/);
      assert.doesNotMatch(css, /undefined|NaN/);
      const ratio = contrast(p.text, p.background);
      assert.ok(ratio >= 4.5, `${mode}: text on background is ${ratio.toFixed(2)}:1`);
    }
  });
}

test('compileTheme refuses CSS injection in vars and fonts', () => {
  const css = compileTheme(
    { palette: { background: '#000', text: '#fff', accent: '#f00' }, vars: { '--x': 'red; } body { display:none', 'bad name': 'red' }, fonts: { sans: 'A}B' } },
    'dark',
  );
  assert.doesNotMatch(css, /display:none|bad name|A\}B/);
});
