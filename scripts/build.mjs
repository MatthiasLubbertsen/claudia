// Builds Claudia into app/ (committed, so installing needs no Node).
//   node scripts/build.mjs          one build
//   node scripts/build.mjs --watch  rebuild on change
import { build, context } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep in sync with UPDATER_PROTOCOL in src/shared/updates.ts (a unit test checks).
const UPDATER_PROTOCOL = 1;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'app');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const watch = process.argv.includes('--watch');
const rel = (p) => './' + path.relative(root, p).split(path.sep).join('/');

function pluginDirs() {
  const dir = path.join(root, 'src', 'plugins');
  const order = JSON.parse(fs.readFileSync(path.join(dir, 'order.json'), 'utf8'));
  const found = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'meta.ts')));
  for (const d of found) if (!order.includes(d)) order.push(d);
  return order.filter((d) => found.includes(d)).map((d) => ({ id: d, dir: path.join(dir, d) }));
}

const imp = (p) => JSON.stringify(p.split(path.sep).join('/'));

const virtual = {
  name: 'claudia-virtual',
  setup(b) {
    b.onResolve({ filter: /^claudia:/ }, (args) => ({ path: args.path, namespace: 'claudia' }));
    b.onLoad({ filter: /.*/, namespace: 'claudia' }, (args) => {
      const dirs = pluginDirs();
      const watchFiles = [];
      let contents = '';
      if (args.path === 'claudia:plugins/main') {
        dirs.forEach((p, i) => {
          contents += `import meta${i} from ${imp(path.join(p.dir, 'meta.ts'))};\n`;
          watchFiles.push(path.join(p.dir, 'meta.ts'));
          if (fs.existsSync(path.join(p.dir, 'main.ts'))) {
            contents += `import main${i} from ${imp(path.join(p.dir, 'main.ts'))};\n`;
            watchFiles.push(path.join(p.dir, 'main.ts'));
          }
        });
        contents += `export const metas = [${dirs.map((_, i) => `meta${i}`).join(', ')}];\n`;
        contents += `export const mains = [${dirs
          .map((p, i) => (fs.existsSync(path.join(p.dir, 'main.ts')) ? `main${i}` : null))
          .filter(Boolean)
          .join(', ')}];\n`;
      } else if (args.path === 'claudia:plugins/renderer') {
        // Plugins without index.ts only have a main-process half.
        const withPage = dirs.filter((p) => fs.existsSync(path.join(p.dir, 'index.ts')));
        withPage.forEach((p, i) => {
          contents += `import P${i} from ${imp(path.join(p.dir, 'index.ts'))};\n`;
          watchFiles.push(path.join(p.dir, 'index.ts'));
        });
        contents += `export const plugins = {${withPage.map((p, i) => `${JSON.stringify(p.id)}: P${i}`).join(', ')}};\n`;
      } else if (args.path === 'claudia:themes') {
        const tdir = path.join(root, 'themes');
        const themes = {};
        for (const f of fs.readdirSync(tdir).filter((f) => f.endsWith('.json')).sort()) {
          themes[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(tdir, f), 'utf8'));
          watchFiles.push(path.join(tdir, f));
        }
        contents = `export default ${JSON.stringify(themes)};`;
      } else return null;
      return { contents, loader: 'ts', resolveDir: root, watchFiles, watchDirs: [path.join(root, 'src', 'plugins'), path.join(root, 'themes')] };
    });
  },
};

const common = {
  bundle: true,
  logLevel: 'info',
  sourcemap: false,
  legalComments: 'none',
  define: { __CLAUDIA_VERSION__: JSON.stringify(pkg.version) },
  plugins: [virtual],
  charset: 'utf8',
};

const targets = [
  // Never updated by the updater (it picks which build runs), so it only changes on reinstall.
  { ...common, entryPoints: ['src/boot/index.ts'], outfile: 'app/boot.js', platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] },
  { ...common, entryPoints: ['src/main/index.ts'], outfile: 'app/main.js', platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] },
  // install.ps1 runs this with Electron's Node to give Claudia.exe its name and icon.
  { ...common, entryPoints: ['src/brand/cli.ts'], outfile: 'app/brand.js', platform: 'node', format: 'cjs', target: 'node22' },
  { ...common, entryPoints: ['src/preload/index.ts'], outfile: 'app/preload.js', platform: 'node', format: 'cjs', target: 'chrome140', external: ['electron'] },
  { ...common, entryPoints: ['src/settings-ui/preload.ts'], outfile: 'app/settingsPreload.js', platform: 'node', format: 'cjs', target: 'chrome140', external: ['electron'] },
  { ...common, entryPoints: ['src/renderer/runtime.ts'], outfile: 'app/renderer.js', platform: 'browser', format: 'iife', target: 'chrome140' },
  { ...common, entryPoints: ['src/settings-ui/app.ts'], outfile: 'app/settings.js', platform: 'browser', format: 'iife', target: 'chrome140' },
];

function copyStatic() {
  fs.mkdirSync(out, { recursive: true });
  for (const f of ['settings.html', 'settings.css']) fs.copyFileSync(path.join(root, 'src', 'settings-ui', f), path.join(out, f));
  fs.rmSync(path.join(out, 'assets'), { recursive: true, force: true });
  fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
  fs.writeFileSync(
    path.join(out, 'package.json'),
    JSON.stringify(
      {
        name: 'claudia',
        productName: 'Claudia',
        version: pkg.version,
        private: true,
        main: 'boot.js',
        license: pkg.license,
        // The updater only installs builds that can update (and so go back) themselves.
        claudiaUpdater: UPDATER_PROTOCOL,
      },
      null,
      2,
    ) + '\n',
  );
  fs.writeFileSync(
    path.join(out, 'README.txt'),
    'Built by scripts/build.mjs from src/. Do not edit by hand.\nThis folder becomes Claudia\'s resources/app.\n',
  );
}

process.chdir(root);
copyStatic();
if (watch) {
  for (const t of targets) await (await context(t)).watch();
  console.log('watching…');
} else {
  await Promise.all(targets.map((t) => build(t)));
  console.log('built', rel(out));
}
