// MCP server sync between the official profile and Claudia's.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { startMcpSync } from '../../src/main/mcpSync.ts';

const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f: string, v: unknown) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
};

test("an edit made in Claudia right before it quit isn't lost at the next launch", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claudia-mcp-'));
  process.env.CLAUDIA_HOME = home;
  try {
    const official = path.join(home, 'official', 'claude_desktop_config.json');
    const local = path.join(home, 'profile', 'claude_desktop_config.json');
    write(official, { mcpServers: { a: { command: 'a' } }, theme: 'dark' });

    let s = startMcpSync(official);
    s.stop();
    assert.deepEqual(read(local).mcpServers, { a: { command: 'a' } }, 'first launch: official → Claudia');

    // Claudia quit before its poll saw this edit.
    write(local, { mcpServers: { a: { command: 'a' }, b: { command: 'b' } } });
    s = startMcpSync(official);
    s.stop();
    assert.deepEqual(read(official).mcpServers, { a: { command: 'a' }, b: { command: 'b' } }, 'Claudia → official');
    assert.equal(read(official).theme, 'dark', 'the rest of the official file is kept');

    // Then the official side changes while Claudia is closed.
    write(official, { mcpServers: { c: { command: 'c' } } });
    s = startMcpSync(official);
    s.stop();
    assert.deepEqual(read(local).mcpServers, { c: { command: 'c' } });
  } finally {
    delete process.env.CLAUDIA_HOME;
    fs.rmSync(home, { recursive: true, force: true });
  }
});
