import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_TABS, NEW_CHAT, addTab, adjacent, cleanTitle, closeOthers, closeTab, moveTab, restoreState, setTitle, tabPath, TitleTracker, visit, type Tab,
} from '../../src/plugins/Tabs/tabs.ts';

const t = (path: string, title = ''): Tab => ({ path, title });
const paths = (tabs: Tab[]) => tabs.map((x) => x.path);
const A = '/chat/aaaaaaaa', B = '/chat/bbbbbbbb', C = '/project/cccccccc', L = '/cowork/local_1234abcd';

test('tabPath accepts chats, projects, sessions and /new only', () => {
  assert.equal(tabPath(A), A);
  assert.equal(tabPath(A + '/'), A);
  assert.equal(tabPath(L), L);
  assert.equal(tabPath('/new'), '/new');
  for (const bad of ['/', '/settings', '/chat/', '/chat/abc', '/chat/aaaaaaaa/x', '/recents', '/chat/../settings']) assert.equal(tabPath(bad), null, bad);
});

test('cleanTitle strips the app name', () => {
  assert.equal(cleanTitle('Secret plans - Claude', A), 'Secret plans');
  assert.equal(cleanTitle('Claude', A), '');
  assert.equal(cleanTitle('anything', NEW_CHAT), 'New chat');
});

test('restoreState drops junk, duplicates and unknown actives', () => {
  assert.deepEqual(restoreState(null), { tabs: [], active: null });
  assert.deepEqual(restoreState({ tabs: 'nope' }), { tabs: [], active: null });
  const s = restoreState({ tabs: [t(A, 'a'), t(A, 'dup'), { path: '/settings' }, { path: 5 }, t(B)], active: '/settings' });
  assert.deepEqual(paths(s.tabs), [A, B]);
  assert.equal(s.active, null);
  assert.equal(restoreState({ tabs: [t(A)], active: A }).active, A);
  const many = Array.from({ length: 60 }, (_, i) => t(`/chat/x${String(i).padStart(6, '0')}`));
  assert.equal(restoreState({ tabs: many }).tabs.length, MAX_TABS);
});

test('visit: current-tab replaces, new-tab adds, /new always turns into the chat', () => {
  assert.deepEqual(paths(visit([t(A)], B, A, 'current-tab')), [B]);
  assert.deepEqual(paths(visit([t(A)], B, A, 'new-tab')), [A, B]);
  assert.deepEqual(paths(visit([t(A), t(NEW_CHAT)], B, NEW_CHAT, 'new-tab')), [A, B]);
  assert.deepEqual(paths(visit([t(A)], B, A, 'current-tab', true)), [A, B]);
  const same = [t(A), t(B)];
  assert.equal(visit(same, B, A, 'current-tab'), same, 'already open: unchanged');
});

test('addTab respects the limit and keeps the anchor', () => {
  let tabs: Tab[] = [];
  for (let i = 0; i < MAX_TABS + 5; i++) tabs = addTab(tabs, t(`/chat/y${String(i).padStart(6, '0')}`));
  assert.equal(tabs.length, MAX_TABS);
  assert.equal(tabs[0]!.path, '/chat/y000005');
});

test('closeTab picks the right neighbour', () => {
  assert.deepEqual(closeTab([t(A), t(B), t(C)], B, B), { tabs: [t(A), t(C)], next: C });
  assert.deepEqual(closeTab([t(A), t(B)], B, B), { tabs: [t(A)], next: A });
  assert.deepEqual(closeTab([t(A)], A, A), { tabs: [], next: NEW_CHAT });
  assert.deepEqual(closeTab([t(A), t(B)], A, B), { tabs: [t(B)], next: null });
  assert.deepEqual(paths(closeOthers([t(A), t(B), t(C)], B)), [B]);
});

test('moveTab, adjacent, setTitle', () => {
  assert.deepEqual(paths(moveTab([t(A), t(B), t(C)], C, A)), [C, A, B]);
  assert.deepEqual(paths(moveTab([t(A), t(B), t(C)], A, C, true)), [B, C, A]);
  const tabs = [t(A), t(B)];
  assert.equal(moveTab(tabs, A, A), tabs);
  assert.equal(adjacent(tabs, B, 1), A);
  assert.equal(adjacent(tabs, A, -1), B);
  assert.equal(adjacent(tabs, null, -1), B);
  assert.equal(adjacent([], null, 1), null);
  assert.equal(setTitle(tabs, A, 'Hi')[0]!.title, 'Hi');
  assert.equal(setTitle(tabs, A, ''), tabs);
});

test('TitleTracker ignores the old page\'s title when Claude updates it after the URL', () => {
  const titles = new TitleTracker();
  assert.equal(titles.read('First - Claude'), 'First - Claude');
  titles.navigated();
  assert.equal(titles.read('First - Claude'), null);
  assert.equal(titles.read('Second - Claude'), 'Second - Claude');
});

test('TitleTracker accepts a title that is already there when the navigation is noticed', () => {
  const titles = new TitleTracker();
  // The first page: nothing seen before, so its title counts right away.
  titles.navigated();
  assert.equal(titles.read('First - Claude'), 'First - Claude');
  // Claude changed the URL and the title in one go.
  titles.navigated();
  assert.equal(titles.read('Second - Claude'), 'Second - Claude');
});
