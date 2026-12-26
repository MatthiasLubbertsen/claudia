import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { pathInside } from '../../src/main/natives.ts';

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
