# How Claude Desktop is put together (and what that means for Claudia)

Notes from taking apart Claude Desktop **18.57950.2** for Windows x64 (Electron **45.6.1**,
Chromium 156), both the Squirrel `.nupkg` and the MSIX. Re-check these when Claude updates;
the "Fragile" list in the README points back here.

## Install kinds on Windows

| Kind | Where `app.asar` lives | How it updates |
| --- | --- | --- |
| MSIX (what `Claude_Setup.exe` installs by default now) | `C:\Program Files\WindowsApps\Claude_<ver>_x64__pzs8sxrjxfjjc\app\resources\app.asar` | In-app updater installs a newer `.msix` |
| Squirrel (`.exe`, older / fallback) | `%LOCALAPPDATA%\AnthropicClaude\app-<ver>\resources\app.asar` | Squirrel `Update.exe` |

- Package family name: `Claude_pzs8sxrjxfjjc`. Execution alias: `claude-desktop.exe`.
- The MSIX registers `claude://` through its manifest (`windows.protocol`).
- `WindowsApps` can be read by other processes, but code (`.node` files) can't be loaded
  from there by them, so Claudia mirrors `app.asar.unpacked` to its own folder (same trick
  Slick uses for MSIX Slack).

## Main process

- Entry: `.vite/build/launcher.js` → `index.pre.js` (uses a V8 code cache in
  `compile-cache/*.jsc` when `app.isPackaged`; a mismatching cache is simply rejected).
- Claude decides "MSIX or not" with `process.windowsStore || execPath contains WindowsApps`.
  Under Claudia that is false, so Claude runs its "exe install" code paths.
- `userData` is read once at load (`z9 = app.getPath("userData")`) and Claude moves it
  around itself in some cases (MSIX data moves, 3P mode → `%LOCALAPPDATA%\Claude-3p`).
  Claudia pins `userData` to its own profile and redirects any later `setPath("userData")`
  that points outside it.
- Fuses on the official `claude.exe`: RunAsNode **off**, NODE_OPTIONS **off**, inspector
  args **off**, asar integrity **on**, only-load-from-asar **on**. Claude also treats
  `--remote-debugging-port/pipe` as dangerous switches. So the official binary can't be
  modded from the outside, by design. Claudia doesn't try: it runs Claude's code in its own
  Electron of the same version ("bring your own Electron", exactly like Slick).
- Native modules: `@ant/claude-native` (napi, load is wrapped in try/catch by Claude),
  `node-pty` (napi), `office365-mcp/msal-node-runtime.node`.

## The window

- Main window = a `BaseWindow`/`BrowserWindow` with a `WebContentsView` for claude.ai:
  default session, `sandbox: true`, `contextIsolation: true`, preload
  `.vite/build/mainView.js`. Claudia adds its own preload with
  `session.registerPreloadScript`, which leaves Claude's preload alone.
- The claude.ai frontend is also shipped locally in `resources/ion-dist.asar` (used for
  third-party-inference mode and fast boot). Same DOM/CSS as the website.

## claude.ai styling (Dec 2026)

- Design tokens are `--cds-*` on `.cds-root` (the `<html>`), with modes in `data-mode`
  (`light` / `dark` / `system`).
- Primitive ramps: `--cds-gray-0` (white) … `--cds-gray-900` (#0b0b0b), plus
  `--cds-{blue,red,green,…}-*`. `--cds-neutral-N` = `gray-N` in light and
  `gray-(900-N)` in dark.
- Semantic tokens: `--cds-surface-0..3`, `--cds-surface-popover`, `--cds-page-bg`,
  `--cds-text-primary/secondary/muted`, `--cds-fill-*`, `--cds-bg-*`, `--cds-border*`,
  `--cds-role-accent-*` (= blue ramp), `--cds-bg-user-message`.
- Light: surface-0 = gray-20, surface-1 = gray-10, surface-2/3/popover = gray-0.
  Dark: surface-0 = gray-900, 1 = gray-850, 2 = gray-830, 3/popover = gray-800.
- Claudia's Themes plugin compiles a small palette onto these (see
  `src/plugins/Themes/compile.ts`), so when Anthropic renames tokens only that file changes.

## Cowork sandbox VM

- Runs as the Windows service `CoworkVMService` (`app\resources\cowork-svc.exe`, MSIX only),
  reached over `\\.\pipe\cowork-vm-service`.
- The service **verifies the caller's code signature / package identity**
  (`verifyClientSignature`, "clients are admitted on signature alone"). A process that is
  not Anthropic-signed (that includes Claudia, which runs on stock Electron) is refused.
  That's a security boundary; Claudia does not try to get around it. Cowork/VM features keep
  working in the official app, and Claudia keeps its data in its own profile so it can't
  disturb the official app's VM files.

## Updates

- Inside Claudia, Claude's in-process updater is replaced with a no-op (same as Slick), so
  Claudia never installs, moves or migrates the official Claude. The official app keeps
  updating itself whenever it runs. Claudia always loads the newest installed Claude.
- If Claude moves to a different Electron major, Claudia refuses to boot it and launches
  the official Claude instead (fail safe). Rerun `install.ps1` to fetch the matching Electron.

## Network

- Live `claude.ai` sits behind a Cloudflare challenge from the build sandbox, so the live
  site couldn't be loaded there. Testing used the frontend bundle Claude ships
  (`ion-dist.asar`) served locally with a fake backend; see `test/README.md`.
