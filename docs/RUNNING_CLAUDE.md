# Running the real Claude with Claudia (for agents and humans)

You can't log in to claude.ai in a container, so the harness runs Claude in its **gateway** (third-party
inference) mode and points it at `test/harness/mock-gateway.mjs`, a fake model API. Everything else is
the real Claude: its real frontend, its real Code tab, its real Settings. Claudia is injected into it the
same way as on a user's machine.

## How the pieces fit

| Piece | What it is |
| --- | --- |
| `test/harness/.cache/claude/` | The real Claude, extracted from Anthropic's Windows installer (`.nupkg`, which is a zip). Its `resources/app.asar` is the main process and `ion-dist.asar` is the web frontend. |
| `test/harness/claudia-linux/` | A copy of Linux Electron (same version as `package.json`) renamed to `claudia`. `resources/app` is a symlink to this repo's `app/`, so **`npm run build` is all it takes to test your changes**. |
| `test/harness/mock-gateway.mjs` | Fake Anthropic API on `127.0.0.1:8787`. Every message gets the same short markdown reply. |
| `test/harness/seed-3p/` | A profile that switches Claude into gateway mode and points it at the mock gateway. Pass it as `SEED=seed-3p`. |
| `test/harness/hook.cjs` | Loaded by Claudia (`CLAUDIA_TEST_HOOK`). Reads a steps file and drives the app. |
| `harness.sh` | Runs it all under Xvfb with a fresh profile and prints the log lines that matter. |

Gateway mode is why there is a "You're using Gateway" banner and a "Setup" item in the account menu in
screenshots. That is the harness, not Claudia. It also means anything that needs a real account (cloud
sessions, connectors, real model answers) can't be tested here.

## Setup (once)

```sh
test/harness/setup.sh      # downloads the latest Claude, builds claudia-linux; re-run any time
```

Needs `xvfb-run` and ImageMagick's `import` (for screenshots), `unzip`, `curl`, Node. Options:
`CLAUDE_VERSION=<x.y.z>` pins a release instead of the latest, `NUPKG=<file>` uses a file you already have.
The latest version is read from `https://downloads.claude.ai/releases/win32/x64/RELEASES` (a Squirrel manifest
with each package's SHA1, which `setup.sh` checks). Re-running is cheap: it only re-downloads when the version
changed. Newer Claude releases can change the markup, so if a step stops working after an update, probe the DOM
again (below) and pin the old version meanwhile.

## Run

```sh
npm run build                                   # always, so app/ has your changes (or keep `npm run dev` running)
SEED=seed-3p test/harness/harness.sh test/harness/steps/steps-chat.json   # optional 2nd arg: shots dir
```

- Screenshots go to `test/harness/shots/<name>.png`. Look at them with the Read tool. They are 1400x900.
- `TIMEOUT=<seconds>` (default 120) for long flows. `KEEP_HOME=1` keeps the profile between runs.
- The harness output is filtered. The full log is `test/harness/home/logs/claudia.log`, and Electron's
  own output is `test/harness/run.out`.
- It starts a mock gateway in the background if none runs. Stop it with `pkill -f mock-gateway.mjs` (only
  the one you started).
- A run is a fresh profile, so Claude shows its first-run **Continue** screen. Steps start with
  `waitText: Continue` then `click: Continue`.

## Steps

A steps file is a JSON array. Types: `wait`, `waitFor`, `waitText`, `click` (by text, or `selector`),
`type`, `key`, `eval` (JS in the page), `mainEval` (JS in the main process), `plugin` (set a plugin
setting, e.g. the theme), `mode` (light or dark), `shot`, `maximize`, `quit`. More in `test/README.md`.

Minimal example:

```json
[
 {"maximize": true},
 {"waitText": "Continue"}, {"click": "Continue"}, {"wait": 4000},
 {"plugin": "Themes", "key": "theme", "value": "nord"},
 {"mode": "dark"}, {"wait": 1000},
 {"shot": "home"},
 {"quit": true}
]
```

### The Code tab

Claude Desktop has a **Chat / Cowork / Code** switch (radio buttons) at the top of the sidebar. Code needs a
folder, and the folder picker is a native dialog you can't click, so stub it first. This is
`test/harness/steps/steps-code-session.json`, which ends with a real Code session answered by the mock
gateway (a real agent transcript: user message, reply, code block, footer):

1. `mainEval`: replace `dialog.showOpenDialog` so it returns a folder.
2. `eval`: `[...document.querySelectorAll('[role=radio]')].find(r=>r.getAttribute('aria-label')==='Code').click()`
3. `click: Choose a folder`, then `click: Trust workspace` (only shows the first time for a folder).
4. Click the textarea (`selector: "textarea, [contenteditable=true]"`), `type` a prompt, `key: Enter`.
5. `wait` ~15 s, then `shot`.

The Code view is route `/epitaxy`. It has a "Claude Code notice" about a missing sandbox in the container.
That is expected. To select text for a screenshot, use `mainEval` with `webContents.sendInputEvent`
(mouseDown with `clickCount: 3` selects a paragraph); see the git history for `steps-code-selection.json`.

### Probing Claude's DOM

Claude's markup changes between releases and is not documented. Don't guess selectors. Add an `eval` step
that returns what you need, and read the result in the log, for example:

```json
{"eval": "[...document.querySelectorAll('[data-nav-item]')].map(e => e.dataset.navItem)"}
```

Known facts (Claude 19.9903.0): sidebar items are `button[data-nav-item]`, not a `<nav>`. The account menu
is `[role=menu][data-account-menu]`, opened by `[data-testid=user-menu-button]`. Menus only open on a full
pointer sequence (pointerdown, mousedown, pointerup, mouseup, click), a bare `.click()` isn't enough; see
`src/renderer/press.ts`. Settings is a dialog with `[data-perf-overlay=settings_modal]`. Claude's own
selection colors in the Code view come from `.epitaxy-selection-band-layer` bands and
`::highlight(epitaxy-*)`, not `::selection`.

To read Claude's frontend source, extract it: `npx asar extract <resources>/ion-dist.asar <dir>` and grep.

## Gotchas

- This is the **Windows** Claude on Linux. Windows-only APIs are stubbed at the top of `hook.cjs`. Black
  corners or odd window shapes in screenshots are usually Xvfb, not a bug.
- Windows-specific behaviour (installer, registry, `claude://` ownership) can't be checked here. Say so in
  a PR instead of claiming it works.
- Don't commit screenshots or `.cache/`. Both are gitignored.
- Claudia's updater, the installer and the unit tests have their own recipes in `test/README.md`.
