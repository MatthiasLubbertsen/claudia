// Loaded by Claudia when CLAUDIA_TEST_HOOK points here (test harness only).
// Runs the steps in CLAUDIA_TEST_STEPS (a JSON file) against the first claude.ai page:
//   {"wait": ms} | {"waitFor": "css selector", "timeout": ms} | {"eval": "js"} | {"shot": "name"}
//   {"plugin": "Id", "key": "enabled", "value": true} | {"mode": "light"|"dark"|"system"}
//   {"settings": true} (opens Claudia Settings) | {"quit": true}
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { nativeTheme } = require('electron');

// This Claude build is the Windows one; stub the Windows-only window APIs it calls.
function stubWindowsApis(BrowserWindow) {
  const { BaseWindow } = require('electron');
  const noop = () => {};
  const stubs = {
    hookWindowMessage: noop,
    unhookWindowMessage: noop,
    unhookAllWindowMessages: noop,
    isWindowMessageHooked: () => false,
    setThumbarButtons: () => true,
    setThumbnailClip: () => true,
    setThumbnailToolTip: noop,
    setAppDetails: noop,
    setOverlayIcon: noop,
  };
  for (const proto of [BaseWindow.prototype, BrowserWindow.prototype]) {
    for (const [k, v] of Object.entries(stubs)) if (typeof proto[k] !== 'function') proto[k] = v;
  }
}

module.exports = ({ app, BrowserWindow, pluginHost, settingsStore, log, openSettings }) => {
  stubWindowsApis(BrowserWindow);
  app.on('web-contents-created', (_e, c) => {
    c.on('preload-error', (_ev, file, err) => log.error('[harness] preload-error', file, err));
    c.on('console-message', (ev) => {
      const m = ev.message ?? '';
      if (/claudia|preload|error/i.test(m)) log.info('[harness] console', ev.level, m.slice(0, 500));
    });
  });
  const steps = JSON.parse(fs.readFileSync(process.env.CLAUDIA_TEST_STEPS, 'utf8'));
  const outDir = process.env.CLAUDIA_SHOTS || path.join(process.cwd(), 'shots');
  fs.mkdirSync(outDir, { recursive: true });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const page = () => pluginHost.pages()[0];

  async function waitForPage(timeout = 60000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (page()) return page();
      await sleep(250);
    }
    throw new Error('no claude.ai page booted Claudia');
  }

  async function run() {
    await waitForPage();
    log.info('[harness] page is up:', page().getURL());
    for (const step of steps) {
      try {
        if (step.wait) await sleep(step.wait);
        else if (step.waitFor) {
          const end = Date.now() + (step.timeout ?? 20000);
          while (Date.now() < end && !(await page().executeJavaScript(`!!document.querySelector(${JSON.stringify(step.waitFor)})`))) await sleep(250);
        } else if (step.eval) {
          const r = await page().executeJavaScript(step.eval, true);
          log.info('[harness] eval →', JSON.stringify(r)?.slice(0, 2000));
        } else if (step.plugin) settingsStore.setPlugin(step.plugin, step.key, step.value);
        else if (step.mode) nativeTheme.themeSource = step.mode;
        else if (step.settings) openSettings();
        else if (step.shot) {
          const file = path.join(outDir, `${step.shot}.png`);
          if (step.window === 'settings') {
            const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Claudia Settings');
            const img = await w.webContents.capturePage();
            fs.writeFileSync(file, img.toPNG());
          } else {
            execFileSync('import', ['-window', 'root', file], { env: process.env });
          }
          log.info('[harness] shot', file);
        } else if (step.quit) {
          app.quit();
          return;
        }
      } catch (e) {
        log.error('[harness] step failed', JSON.stringify(step), e);
      }
    }
  }
  run().catch((e) => {
    log.error('[harness] failed', e);
    app.quit();
  });
};
