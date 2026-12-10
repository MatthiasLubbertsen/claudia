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
  const settingsWin = () => BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Claudia Settings')?.webContents;
  // Steps with "window": "settings" act on the Claudia Settings window instead.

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
        } else if (step.waitText) {
          const end = Date.now() + (step.timeout ?? 30000);
          const js = `[...document.querySelectorAll(${JSON.stringify(step.selector || 'button, a, [role=button]')})].some((e) => (e.innerText || '').toLowerCase().includes(${JSON.stringify(step.waitText.toLowerCase())}))`;
          while (Date.now() < end && !(await page().executeJavaScript(js).catch(() => false))) await sleep(250);
        } else if (step.mainEval) {
          // {"mainEval": "js"}: runs in Claudia's main process with require and electron in scope.
          const fn = new Function('require', 'electron', `return (async () => { ${step.mainEval} })()`);
          const r = await fn(require, require('electron'));
          log.info('[harness] mainEval →', JSON.stringify(r)?.slice(0, 2000));
        } else if (step.rpc) {
          // {"rpc": ["PluginId", "method", [args]]} as if the first page called it.
          const [id, method, args] = step.rpc;
          const r = await pluginHost.rpc(id, method, args || [], page());
          log.info('[harness] rpc →', JSON.stringify(r));
        } else if (step.eval) {
          const target = step.target === 'last' ? pluginHost.pages().at(-1) : step.window === 'settings' ? settingsWin() : page();
          const r = await target.executeJavaScript(step.eval, true);
          log.info('[harness] eval →', JSON.stringify(r)?.slice(0, 2000));
          if (step.out) fs.writeFileSync(path.join(outDir, step.out), typeof r === 'string' ? r : JSON.stringify(r, null, 2));
        } else if (step.plugin) settingsStore.setPlugin(step.plugin, step.key, step.value);
        else if (step.mode) nativeTheme.themeSource = step.mode;
        else if (step.maximize) BrowserWindow.getAllWindows().filter((w) => w.isVisible() && w.getTitle() !== 'Claudia Settings').forEach((w) => w.maximize());
        else if (step.click) {
          // Click the first button/link whose text matches (a real input event, like a person would).
          const c = step.window === 'settings' ? settingsWin() : page();
          const r = await c.executeJavaScript(`(() => {
            const want = ${JSON.stringify(step.click)}.toLowerCase();
            const el = [...document.querySelectorAll(${JSON.stringify(step.selector || 'button, a, [role=button], [role=menuitem], [role=option]')})]
              .find((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().toLowerCase().includes(want) && e.getBoundingClientRect().width > 0);
            if (!el) return null;
            el.scrollIntoView({ block: 'center' });
            const b = el.getBoundingClientRect();
            return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
          })()`);
          if (!r) log.warn('[harness] nothing to click for', step.click);
          else {
            c.sendInputEvent({ type: 'mouseDown', x: r.x, y: r.y, button: step.button || 'left', clickCount: 1 });
            c.sendInputEvent({ type: 'mouseUp', x: r.x, y: r.y, button: step.button || 'left', clickCount: 1 });
          }
        } else if (step.type) {
          for (const ch of step.type) page().sendInputEvent({ type: 'char', keyCode: ch });
        } else if (step.key) {
          page().sendInputEvent({ type: 'keyDown', keyCode: step.key, modifiers: step.modifiers || [] });
          page().sendInputEvent({ type: 'keyUp', keyCode: step.key, modifiers: step.modifiers || [] });
        }
        else if (step.settings) openSettings();
        else if (step.spawn) {
          // A second Claudia with these args, like the OS does for a claude:// link.
          const child = require('child_process').spawn(process.execPath, ['--no-sandbox', ...step.spawn], { env: process.env, stdio: 'ignore', detached: true });
          child.unref();
        }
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
