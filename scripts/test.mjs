// Runs test/unit/*.test.ts with node:test. esbuild bundles each test first, with
// 'electron' swapped for a stub, so plugin main.ts files can be imported outside Electron.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'test', 'unit');
const out = path.join(root, 'node_modules', '.cache', 'claudia-tests');
const only = process.argv.slice(2);
const entries = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.test.ts') && (!only.length || only.some((o) => f.includes(o))))
  .map((f) => path.join(dir, f));

const NAMES = ['app', 'BrowserWindow', 'BaseWindow', 'Notification', 'globalShortcut', 'Menu', 'MenuItem', 'shell', 'webContents',
  'nativeTheme', 'nativeImage', 'ipcMain', 'protocol', 'session', 'dialog', 'screen', 'clipboard', 'net', 'contextBridge',
  'ipcRenderer', 'webFrame', 'autoUpdater', 'crashReporter', 'powerMonitor'];
const electronStub = {
  name: 'electron-stub',
  setup(b) {
    b.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
      contents: NAMES.map((n) => `export const ${n} = {};`).join('\n') + `\nexport default { ${NAMES.join(', ')} };`,
      loader: 'js',
    }));
  },
};

fs.rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: entries,
  outdir: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outExtension: { '.js': '.mjs' },
  packages: 'external',
  plugins: [electronStub],
  define: { 'process.env.CLAUDIA_ROOT': JSON.stringify(root) },
  logLevel: 'warning',
});
const files = entries.map((e) => path.join(out, path.basename(e).replace(/\.ts$/, '.mjs')));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
