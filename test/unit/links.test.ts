import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { app } from 'electron';
import AutoSend, { countdownMs, linkPrompt, MAX_AUTO_CHARS, normalize } from '../../src/plugins/AutoSend/main.ts';
import { findNavigateChannel } from '../../src/plugins/Tabs/main.ts';

test('linkPrompt only takes claude://claude.ai/new?q= links', () => {
  assert.equal(linkPrompt('claude://claude.ai/new?q=hello%20there'), 'hello there');
  assert.equal(linkPrompt('CLAUDE://claude.ai/new?q=x'), 'x');
  for (const bad of [
    'claude://claude.ai/new',
    'claude://claude.ai/new?q=%20%20',
    'claude://claude.ai/chat/abc?q=hi',
    'claude://evil.example/new?q=hi',
    'https://claude.ai/new?q=hi',
    '--some-flag',
    'claude://',
  ]) assert.equal(linkPrompt(bad), null, bad);
  assert.equal(linkPrompt('claude://claude.ai/new?q=' + 'a'.repeat(20000))!.length, 14336);
});

test('normalize collapses whitespace', () => {
  assert.equal(normalize('  a\n\n b\tc '), 'a b c');
});

test('findNavigateChannel reads the channel from a preload', () => {
  const uuid = '4f349447-ccdb-1e3c-04fa-5aa7f0a3a0f5';
  const src = `var X="$eipc_message$_${uuid}_$_claude.other_$_",Y="$eipc_message$_${uuid}_$_claude.web_$_";a.on(Y+"Navigation_$_navigate",f)`;
  assert.equal(findNavigateChannel(src), `$eipc_message$_${uuid}_$_claude.web_$_Navigation_$_navigate`);
  assert.equal(findNavigateChannel('nothing here'), null);
  assert.equal(findNavigateChannel(`Y="$eipc_message$_${uuid}_$_claude.web_$_"`), null, 'prefix without a navigate call');
});

// Optional: the real Claude preload, when a copy is around (CLAUDIA_MAINVIEW=path/to/mainView.js).
const real = process.env.CLAUDIA_MAINVIEW;
test('findNavigateChannel on the real mainView.js', { skip: !real || !fs.existsSync(real) }, () => {
  assert.match(findNavigateChannel(fs.readFileSync(real!, 'utf8')) ?? '', /^\$eipc_message\$_[0-9a-f-]{36}_\$_claude\.web_\$_Navigation_\$_navigate$/);
});

test('Auto Send: at least 2 seconds, whatever the setting says', () => {
  assert.equal(countdownMs(0), 2000);
  assert.equal(countdownMs(-5), 2000);
  assert.equal(countdownMs('x'), 3000);
  assert.equal(countdownMs(5), 5000);
  assert.equal(countdownMs(999), 30_000);
});

test('Auto Send: long link prompts are never sent by themselves', () => {
  Object.assign(app, { on: () => app, off: () => app });
  const ctx = { settings: () => ({ delay: 0 }), log: () => {} } as never;
  const sender = { id: 1 } as never;
  const receive = (q: string) => {
    process.argv.push(`claude://claude.ai/new?q=${encodeURIComponent(q)}`);
    try {
      AutoSend.boot!(ctx);
    } finally {
      process.argv.pop();
    }
  };
  const long = 'a'.repeat(MAX_AUTO_CHARS + 1);
  receive(long);
  assert.equal(AutoSend.rpc!.claim!(ctx, [long], sender), null);
  receive('short');
  assert.deepEqual(AutoSend.rpc!.claim!(ctx, ['short'], sender), { delayMs: 2000 }, 'a delay of 0 still counts down 2 s');
});
