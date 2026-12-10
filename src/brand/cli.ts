// install.ps1 runs this with Electron's own Node (ELECTRON_RUN_AS_NODE=1 electron.exe brand.js ...)
// to turn electron.exe into Claudia.exe with Claudia's name and icon:
//   brand.js <source exe> <dest exe> <icon.ico>
//   brand.js --read <exe>        prints the exe's name, icon sizes and fuses as JSON
//   brand.js --fuses <exe>       sets Claudia's fuses in that exe (in place)
// The source can be the exe that runs this: it's only read. --fuses must not be run by
// the exe it changes: it turns off RunAsNode, which this script needs.
import fs from 'node:fs';
import { brandExe, readExe } from './exe';
import { CLAUDIA_FUSES, readFuses, setFuses } from './fuses';

function main(): number {
  const args = process.argv.slice(2);
  if (args[0] === '--read' && args[1]) {
    const data = fs.readFileSync(args[1]);
    let fuses: unknown = null;
    try {
      fuses = readFuses(data);
    } catch {}
    process.stdout.write(JSON.stringify({ ...readExe(data), fuses }) + '\n');
    return 0;
  }
  if (args[0] === '--fuses' && args[1]) {
    const dest = args[1];
    const data = new Uint8Array(fs.readFileSync(dest));
    setFuses(data, CLAUDIA_FUSES);
    const got = readFuses(data);
    for (const [k, v] of Object.entries(CLAUDIA_FUSES)) {
      if (got[k as keyof typeof got] !== v) throw new Error(`fuse ${k} is still ${got[k as keyof typeof got]}`);
    }
    const tmp = `${dest}.fuses-tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, dest);
    process.stdout.write(`set fuses in ${dest}: ${JSON.stringify(got)}\n`);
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
