import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { PluginMeta } from '../../src/shared/Plugin.ts';
import { normalizeValue } from '../../src/shared/settings.ts';
import AppIcon from '../../src/plugins/AppIcon/meta.ts';
import AutoSend from '../../src/plugins/AutoSend/meta.ts';
import CustomFonts from '../../src/plugins/CustomFonts/meta.ts';
import NoUpsell from '../../src/plugins/NoUpsell/meta.ts';
import SidebarTrim from '../../src/plugins/SidebarTrim/meta.ts';
import TidyAccountMenu from '../../src/plugins/TidyAccountMenu/meta.ts';
import { parseHidden } from '../../src/plugins/SidebarTrim/index.ts';
import Oneko from '../../src/plugins/Oneko/meta.ts';
import OpenInNewWindow from '../../src/plugins/OpenInNewWindow/meta.ts';
import SlimComposer from '../../src/plugins/SlimComposer/meta.ts';
import StreamerMode from '../../src/plugins/StreamerMode/meta.ts';
import Tabs from '../../src/plugins/Tabs/meta.ts';
import Themes from '../../src/plugins/Themes/meta.ts';
import { noUpsellCss } from '../../src/plugins/NoUpsell/index.ts';
import { slimCss } from '../../src/plugins/SlimComposer/index.ts';
import { streamerCss } from '../../src/plugins/StreamerMode/css.ts';

const metas: PluginMeta[] = [AppIcon, AutoSend, CustomFonts, NoUpsell, Oneko, OpenInNewWindow, SidebarTrim, SlimComposer, StreamerMode, Tabs, Themes, TidyAccountMenu];
const pluginsDir = path.join(process.env.CLAUDIA_ROOT!, 'src', 'plugins');

test('every plugin folder is in order.json and tested here', () => {
  const folders = fs.readdirSync(pluginsDir).filter((d) => fs.existsSync(path.join(pluginsDir, d, 'meta.ts'))).sort();
  const order = JSON.parse(fs.readFileSync(path.join(pluginsDir, 'order.json'), 'utf8')) as string[];
  assert.deepEqual([...order].sort(), folders);
  assert.deepEqual(metas.map((m) => m.id).sort(), folders);
});

for (const meta of metas) {
  test(`${meta.id}: defaults are valid and live settings exist`, () => {
    for (const [key, s] of Object.entries(meta.settings)) assert.deepEqual(normalizeValue(s, s.default), s.default, key);
    for (const key of meta.liveSettings ?? []) assert.ok(key in meta.settings, `live setting ${key} is not a setting`);
  });
}

test('only safe plugins are on by default', () => {
  const on = metas.filter((m) => m.defaultEnabled).map((m) => m.id).sort();
  assert.deepEqual(on, ['AppIcon', 'OpenInNewWindow', 'SidebarTrim', 'Tabs', 'Themes', 'TidyAccountMenu']);
});

test('slimCss', () => {
  assert.equal(slimCss({}), '');
  assert.match(slimCss({ hideDisclaimer: true }), /8525154[^{]*\{ display: none/);
  assert.match(slimCss({ chatWidth: 'wide' }), /--transcript-width: 64rem/);
  assert.doesNotMatch(slimCss({ chatWidth: 'default' }), /transcript-width/);
  assert.match(slimCss({ composerMaxHeight: 30 }), /max-height: 30vh/);
});

test('streamerCss only blurs under the root class', () => {
  assert.equal(streamerCss({ titles: false, account: false, messages: false, blur: 6 }), '');
  const css = streamerCss({ titles: true, account: true, messages: true, blur: 99 });
  assert.match(css, /blur\(20px\)/);
  for (const line of css.split(',\n').map((l) => l.trim()).filter((l) => l.includes('['))) assert.ok(line.startsWith('html.claudia-streamer '), line);
});

test('noUpsellCss leaves Settings alone', () => {
  assert.equal(noUpsellCss({}), '');
  const css = noUpsellCss({ paidPlans: true, productPromos: true });
  assert.match(css, /html:not\(\.claudia-noupsell-in-settings\) a\[href\^="\/upgrade"\]/);
  assert.doesNotMatch(css, /usage-credits|limit/);
});

test('SidebarTrim: hidden list survives junk', () => {
  assert.deepEqual(parseHidden('[{"key":"link:/projects","label":"Projects"},{"nope":1}]'), [{ key: 'link:/projects', label: 'Projects' }]);
  assert.deepEqual(parseHidden('not json'), []);
});
