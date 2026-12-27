import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { forkThroughHelper, pathInside } from '../../src/shared/nativeRedirect.ts';

const root = 'C:\\Program Files\\WindowsApps\\Claude_1.0.0.0_x64__abc\\app\\resources';
const rel = 'app.asar.unpacked\\node_modules\\@ant\\claude-native\\claude-native-binding.node';
const inside = (file: string) => pathInside(root, file, path.win32);

test('a native module maps to its place in the copy, with or without the \\\\?\\ prefix', () => {
  assert.equal(inside(`${root}\\${rel}`), rel);
  assert.equal(inside(`\\\\?\\${root}\\${rel}`), rel);
  assert.equal(inside(`\\\\?\\${root.toUpperCase()}\\${rel}`), rel);
});

test('files outside Claude are left alone', () => {
  assert.equal(inside('C:\\Windows\\System32\\cmd.exe'), null);
  assert.equal(inside(`${root}-other\\x.node`), null);
  assert.equal(inside('\\\\?\\UNC\\server\\share\\x.node'), null);
  assert.equal(inside('git'), null);
});

test("Claude's helpers start through helper.js with their arguments and options kept", () => {
  const copy = { resources: '/claude/resources', mirror: '/claudia/native' };
  const calls: unknown[][] = [];
  const fork = forkThroughHelper((...a: unknown[]) => calls.push(a), '/claudia/helper.js', copy);
  const worker = '/claude/resources/app.asar/worker.js';
  const options = { stdio: 'pipe' };
  fork(worker, ['a', 'b'], options);
  fork(worker, options);
  fork(worker);
  fork('/elsewhere/worker.js', ['a'], options);
  const json = JSON.stringify(copy);
  assert.deepEqual(calls, [
    ['/claudia/helper.js', [json, worker, 'a', 'b'], options],
    ['/claudia/helper.js', [json, worker], options],
    ['/claudia/helper.js', [json, worker], undefined],
    ['/elsewhere/worker.js', ['a'], options],
  ]);
});
