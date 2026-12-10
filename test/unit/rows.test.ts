import assert from 'node:assert/strict';
import { test } from 'node:test';
import { windowPath } from '../../src/plugins/OpenInNewWindow/index.ts';
import { chatPath } from '../../src/plugins/OpenInNewWindow/main.ts';
import { rowKeyPath } from '../../src/renderer/sidebarRows.ts';

test('rowKeyPath maps Claude sidebar row keys to pages', () => {
  assert.equal(rowKeyPath('chat:0b8e5c1a-1111-2222-3333-444455556666'), '/chat/0b8e5c1a-1111-2222-3333-444455556666');
  assert.equal(rowKeyPath('cowork:local_2322ba66-100b-4856-abde-13c4164cb1e3'), '/cowork/local_2322ba66-100b-4856-abde-13c4164cb1e3');
  assert.equal(rowKeyPath('project:abcdef12'), '/project/abcdef12');
  assert.equal(rowKeyPath('code:session_abc123'), '/code/session_abc123');
  for (const bad of [null, '', 'chat', 'chat:', 'chat:abc', 'session:abcdef123', 'chat:../../settings', 'chat:a b c d e f']) assert.equal(rowKeyPath(bad), null, String(bad));
});

test('Open in New Window only takes claude.ai chats and projects', () => {
  assert.equal(windowPath('https://claude.ai', '/chat/0b8e5c1a-1111'), '/chat/0b8e5c1a-1111');
  assert.equal(windowPath('https://claude.ai', '/project/0b8e5c1a-1111'), '/project/0b8e5c1a-1111');
  assert.equal(windowPath('app://localhost', '/chat/0b8e5c1a-1111'), null);
  assert.equal(windowPath('https://claude.ai', '/cowork/local_0b8e5c1a'), null);
  assert.equal(chatPath('https://claude.ai/chat/0b8e5c1a-1111/'), '/chat/0b8e5c1a-1111');
  assert.equal(chatPath('https://evil.example/chat/0b8e5c1a-1111'), null);
  assert.equal(chatPath('https://claude.ai/settings'), null);
});
