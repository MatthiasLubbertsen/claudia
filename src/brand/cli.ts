// install.ps1 runs this with Electron's own Node (ELECTRON_RUN_AS_NODE=1 electron.exe brand.js ...)
// to turn electron.exe into Claudia.exe with Claudia's name and icon:
//   brand.js <source exe> <dest exe> <icon.ico>
//   brand.js --read <exe>        prints the exe's name and icon sizes as JSON
// The source can be the exe that runs this: it's only read.
import fs from 'node:fs';
import { brandExe, readExe } from './exe';

function main(): number {
  const args = process.argv.slice(2);
  if (args[0] === '--read' && args[1]) {
    process.stdout.write(JSON.stringify(readExe(fs.readFileSync(args[1]))) + '\n');
    return 0;
  }
  const [source, dest, icon] = args;
  if (!source || !dest) {
    process.stderr.write('usage: brand.js <source exe> <dest exe> [icon.ico]\n');
    return 2;
  }
  const ico = icon ? fs.readFileSync(icon) : null;
  const out = new Uint8Array(brandExe(fs.readFileSync(source), ico, { name: 'Claudia', fileName: 'Claudia.exe' }));
  const check = readExe(out);
  if (check.description !== 'Claudia') throw new Error(`the new exe still says "${check.description}"`);
  const tmp = `${dest}.brand-tmp`;
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, dest);
  process.stdout.write(`branded ${dest}: "${check.description}", icon ${check.iconSizes.join('/')}\n`);
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  process.stderr.write(`brand.js: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
}
