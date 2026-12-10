// app/boot.js: the entry point Electron starts (resources/app/package.json "main").
// Picks which Claudia to run: a build the updater downloaded, or the installed copy
// next to this file. This file itself is never updated, only reinstalled, so it stays
// small and boring. See src/shared/updates.ts for the folder layout.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { paths } from '../main/paths.ts';
import { dropActive, parseState, pickBoot, UPDATER_PROTOCOL, type BootInfo, type UpdateState } from '../shared/updates.ts';

const builtinDir = __dirname;
const versionsDir = paths.versions;
const stateFile = path.join(versionsDir, 'state.json');
const load = createRequire(__filename);

const exists = (id: string) =>
  fs.existsSync(path.join(versionsDir, id, 'app', 'main.js')) && fs.existsSync(path.join(versionsDir, id, 'build.json'));

function readState(): UpdateState {
  let text: string | null = null;
  try {
    text = fs.readFileSync(stateFile, 'utf8');
  } catch {}
  return parseState(text);
}

function writeState(state: UpdateState) {
  try {
    const tmp = `${stateFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
    fs.renameSync(tmp, stateFile);
  } catch {
    // Read-only or gone: run anyway, the updater sorts it out later.
  }
}

const pick = pickBoot(readState(), process.argv, exists);
if (pick.changed) writeState(pick.state);

const info: BootInfo = { protocol: UPDATER_PROTOCOL, builtinDir, versionsDir, build: pick.build, note: pick.note };
globalThis.__claudiaBoot = info;

if (!pick.build) {
  load(path.join(builtinDir, 'main.js'));
} else {
  try {
    load(path.join(versionsDir, pick.build.id, 'app', 'main.js'));
  } catch (e) {
    // The build doesn't even load (main.js catches everything after that). Drop it and
    // run the installed copy now; nothing of the broken build has run yet.
    const label = pick.build.label;
    writeState(dropActive(pick.state, exists));
    info.build = null;
    info.note = `${label} failed to load (${e instanceof Error ? e.message : String(e)}); using the installed copy`;
    load(path.join(builtinDir, 'main.js'));
  }
}
