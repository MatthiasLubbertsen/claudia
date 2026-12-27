// app/helper.js: runs first in every helper process Claude starts with utilityProcess.fork()
// (the Claude Code launcher, the terminal, ...). Those are separate processes, so the redirect
// in the main process doesn't reach them. Started by forkThroughHelper() as
//   helper.js <NativeCopy as JSON> <Claude's file> [its arguments]

import { createRequire } from 'node:module';
import { redirectNatives } from '../shared/nativeRedirect.ts';

const [copy, file, ...args] = process.argv.slice(2);
// Claude's file should see the arguments it would have had without us.
process.argv.splice(1, process.argv.length - 1, file!, ...args);
try {
  redirectNatives(JSON.parse(copy!));
} catch (e) {
  console.error('Claudia could not redirect native modules:', e);
}
createRequire(file!)(file!);
