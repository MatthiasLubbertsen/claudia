# Claudia

A mod loader for **Claude Desktop**: themes, tabs and plugins.

Claudia works the way [Slick](https://github.com/3kh0/slick) by 3kh0 works for Slack. It
is a small app of its own that runs Claude Desktop's own code in the exact same Electron
version, then adds a plugin layer on top. Claude itself is never modified. The official
Claude app keeps working, and keeps updating, right next to it.

![Claude with the Catppuccin Mocha theme and two chat tabs](docs/screenshots/tabs-mocha-dark.png)

## Install (Windows)

1. Install Claude Desktop the normal way (`Claude_Setup.exe`). Start it once and let it
   finish updating.
2. Download `Claudia-v<version>.zip` from the newest
   [release](https://github.com/MatthiasLubbertsen/claudia/releases/latest). Right-click
   it, **Extract All**, and open the extracted folder. (**Code → Download ZIP** works too: it
   has the same `app/` folder, plus the sources.)
3. Double-click **`install.cmd`** in the extracted folder, not inside the zip.
   - If something goes wrong, the window stays open with the reason. Send that along.
   - Or run this in PowerShell: `powershell -ExecutionPolicy Bypass -File install.ps1`
   - The first install downloads the matching Electron from GitHub (about 150 MB). The
     download is checked against Electron's published SHA-256 sums.
4. Claudia opens. **Sign in to Claude once.** Claudia keeps its own login, separate from
   the official app, and never copies or reads the official app's login.

Installing again (`install.cmd`) updates Claudia in place.

### Installer options

Add these after `install.cmd` or `install.ps1`:

| Option | What it does |
| --- | --- |
| `-NoLinks` | Leave `claude://` links with the official Claude app. |
| `-RestoreHandler` | Give `claude://` links back to the official Claude app. |
| `-Repair` | Download the Electron that matches Claude again (needed after some Claude updates). |
| `-Uninstall` | Remove Claudia. Keeps your settings and Claudia's login. |
| `-Uninstall -Purge` | Remove Claudia and its settings and login. |
| `-Target <folder>` | Install somewhere other than `%LOCALAPPDATA%\Claudia`. The folder must be new, empty or an earlier Claudia; Repair and uninstall remember it. |
| `-NoLaunch` | Don't start Claudia when the installer is done. |

### Where things go

| What | Where |
| --- | --- |
| The app (`Claudia.exe`) | `%LOCALAPPDATA%\Claudia` |
| Settings, your themes, Claudia's login, logs | `%APPDATA%\Claudia` |
| Claudia updates it downloaded | `%LOCALAPPDATA%\Claudia\versions` |
| Downloaded Electron (cache) | `%LOCALAPPDATA%\Claudia-cache` |
| Shortcuts | Desktop and Start menu: **Claudia**. Start menu: **Repair Claudia (after a Claude update)** |

## Uninstall

Pick one:

- **Windows Settings → Apps → Installed apps → Claudia → Uninstall**
- Double-click **`uninstall.cmd`** in the downloaded folder
- `powershell -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\Claudia\install.ps1" -Uninstall`

Add `-Purge` to the last two to delete your Claudia settings and login as well. The official
Claude app is never touched and gets `claude://` links back.

## Using it

- **Claudia Settings:** open Claude's Settings (Ctrl+,) → the Claudia tabs at the bottom of the list, or press
  **Ctrl+Shift+,**. It's also in the **Claudia** menu under Claude's ☰ menu. At the bottom of
  Claude's own Settings dialog, after a divider line, Claudia adds four tabs, like Slick does
  in Slack's Preferences: **Claudia plugins**, **Your plugins** (plugins from your plugins folder), **Themes** (themes and the app icon) and
  **Updates** (updates and About, including who opens `claude://` links). They are made of
  Claude's own rows, switches and buttons (read from the dialog as it opens, so they stay in
  step with Claude), so they follow your theme.
- **Tidy sidebar:** in the Chat view, hover **More** (at the bottom of the sidebar list, like in the
  Code tab) → **Edit sidebar…** and untick what you don't use (Projects, Artifacts, Explore...).
  Hidden items stay one hover away under More.
- **Tidy account menu:** Language, Help, View all plans and Get apps are moved from the
  account menu (bottom-left) to the bottom of Claude's Settings. Each can be turned off in
  Claudia Settings → Claudia plugins → **Tidy Account Menu**. A greyed-out **Send feedback** is hidden too, and leftover double dividers are cleaned up.
- **App Icon:** Claudia Settings → **Themes** → App icon. Pick Claudia's spark (light, dark,
  inverted or pride), Claude's own icon, or a picture of yours (right-click it to remove
  it). It changes the taskbar, Alt+Tab and, if you like, the tray. Light or dark can follow
  your taskbar.
- **Updates:** Claudia Settings → **Updates**. See [Updating Claudia](#updating-claudia).
- **Something acting up?** Claudia menu → **Restart Without Plugins**. Logs are under
  Claudia menu → **Open Claudia Logs**.
- **Your own plugins:** put each in its own folder in `%APPDATA%\Claudia\plugins`, with a
  `plugin.json` and an `index.js`, then Claudia Settings → **Your plugins** → *Reload plugins* and
  turn it on. They run in the page only and start turned off. See [docs/USER_PLUGINS.md](docs/USER_PLUGINS.md).
- **Your own themes:** put a `.json` file in `%APPDATA%\Claudia\themes` (Settings → Themes →
  *Open themes folder*). Copy one from [`themes/`](themes) to start.

### Plugins

| Plugin | Default | What it does |
| --- | --- | --- |
| **Themes** | on | Recolors Claude. Ships Catppuccin (Latte, Frappé, Macchiato, Mocha, and one that follows light/dark), Nord, Nord Light, Gruvbox Dark/Light and AMOLED. Themes look the same in light and dark mode, and color the text selection everywhere, Claude Code's view included. |
| **App Icon** | on | Claudia's icon on the taskbar, in Alt+Tab and (optionally) in the tray: Claudia's spark in light, dark, inverted or pride, Claude's own icon, or your own picture. Pinned and Start menu shortcuts follow along. Pick it in Claudia Settings → **App Icon**. |
| **Tabs** | on | A tab bar above the chat, as soon as two chats are open (or always, in its settings). To open a chat in a new tab: middle-click it in the sidebar, or right-click it → **Open in New Tab**. Close with ×, middle-click or Ctrl+W. Drag to reorder, Ctrl+Tab to cycle. Open tabs are remembered. Switching tabs uses Claude's own navigation, so nothing reloads and local MCP servers stay connected. |
| **Sidebar Trim** | on | Adds the Code tab's **More** and **Edit sidebar…** to the Chat sidebar: untick items to hide them, and find them again under More. |
| **Tidy Account Menu** | off | Moves Language, Help, View all plans and Get apps and extensions out of the account menu and into Claude's Settings. |
| **Open in New Window** | on | Right-click a claude.ai chat in the sidebar (or use its **…** button) → **Open in New Window**, to keep two chats side by side. |
| **Custom Fonts** | off | Any installed font, or a font file, for the interface, Claude's replies and code. Plus a text size. |
| **Auto Send** | off | When a `claude://claude.ai/new?q=…` link opens a new chat with a prompt, Claudia sends it after a short countdown (3 s by default; prompts over 2,000 characters are left for you to send). Typing or clicking in the box cancels it. Only link prompts, never anything else. |
| **Slim Composer** | off | Hides the "Claude is AI and can make mistakes" line, makes the chat column wider, and caps how tall the message box grows. |
| **Streamer Mode** | off | Blurs chat titles, your name and (optionally) the whole conversation. It also hides the window title and the text of desktop notifications. Toggle it with **Ctrl+Shift+Alt+H**, which works even while Zoom or Teams is in front. |
| **No Upsell** | off | Hides upgrade buttons and promos for other Anthropic products. Usage-limit warnings and the Upgrade button in Settings stay. |
| **oneko** | off | A little cat that chases your mouse. |

| Claude default (light) | Nord | Streamer Mode |
| --- | --- | --- |
| ![](docs/screenshots/claude-default-light.png) | ![](docs/screenshots/nord.png) | ![](docs/screenshots/streamer-mode.png) |

| Claudia Settings | App Icon | Local MCP servers still work |
| --- | --- | --- |
| ![](docs/screenshots/settings-themes.png) | ![](docs/screenshots/app-icon.png) | ![](docs/screenshots/local-mcp-still-works.png) |

## After Claude updates

- **Claude updates itself through the official app, not through Claudia.** Claudia switches
  Claude's updater off inside Claudia, so the two apps never fight over the install. Open
  the official Claude now and then (Claudia menu → **Open Official Claude (updates it)**).
- Claudia always runs whatever Claude version is installed. There's nothing to rebuild.
- If an update moved Claude to a new Electron version, Claudia tells you on the next start
  and asks what to do:
  - **Use Claude now** (the default): the official Claude opens right away, and Claudia
    downloads the matching Electron in the background (about 150 MB). When it's done, a
    **Claudia is fixed** notification and a tray icon show up. Click either one when
    you're done: Claudia asks the official Claude to close (the same polite request
    installers use; Claude is never force-closed) and opens Claudia, with your tabs back.
    Drafts you haven't sent stay in the official Claude. If Claude won't close (say it's
    busy), Claudia opens next to it. Ignore the notice and it goes away once you open
    Claudia or close Claude yourself. If the repair fails, the notice says so and opens
    the log (`logs\repair.log`).
  - **Repair now**: the same download in a visible window, then Claudia opens.
  - **Just open Claude**: the official app, nothing else.

  You can also run the Start menu shortcut **Repair Claudia (after a Claude update)**
  yourself.
- **Fail-safe:** if Claudia can't start Claude for any reason, it opens the plain official
  Claude instead and writes the reason to the log. Reasons include: Claude not found, the
  wrong Electron, Claude throwing while it loads, no window appearing, or Claude crashing
  at startup three times in a row. A broken plugin only takes itself out. If the page
  itself acts up, use **Restart Without Plugins**.

## Updating Claudia

Claudia updates itself from this GitHub repo. No login and no token: the repo is public.
Everything is in **Claudia Settings → Updates**.

- **Channels:**
  - **Stable** (default): [GitHub releases](https://github.com/MatthiasLubbertsen/claudia/releases).
    Until there's a release newer than what you installed, you stay on what you installed.
  - **Latest main**: everything merged into `main`, as soon as it lands.
  - **Pull request**: type a PR number and click **Look up**. Claudia shows the PR's title,
    author and state, and warns you before you click **Switch to PR #…**. Switching installs
    exactly the commit you looked at. When someone pushes new commits to that PR (forks
    included), nothing is downloaded: the Updates page shows **See the new commits** and
    **Approve and download**, and only that click installs them. **Back to stable** takes you off it again.
- **When:** Claudia checks when it starts and every 6 hours, or when you click **Check
  now**. Turn off **Download updates by themselves** to only get told.
- **Applying:** a download is used from the next start. Claude shows a toast with
  **Restart now**, and the Updates page has the same button.
- **What it touches:** only Claudia's own files (the repo's `app/` folder), downloaded into
  `%LOCALAPPDATA%\Claudia\versions`. Every file is checked against the hash GitHub lists for
  it. Claude itself, its updates and your settings are never touched.
- **If an update is broken:** a build that can't reach claude.ai in 3 starts is dropped
  (a build counts as started when claude.ai loads, or when it's run for a minute without
  an early error, so starting offline doesn't count against it), and
  Claudia goes back to the version before it and tells you on the Updates page. A build
  that doesn't load at all is dropped on the spot. Dropped builds aren't installed again
  by themselves. Claudia refuses PRs that are too old to update themselves, since you
  couldn't switch back from them. Last resort: start `Claudia.exe --claudia-builtin` to
  run the installed copy once.
- **Installer changes** aren't part of updates. If `install.ps1` itself changes, run
  `install.cmd` from a new download once.

**Publishing a stable update** (for whoever maintains the repo): bump `version` in
`package.json`, run `npm run build`, and merge to `main`. The CI workflow
(`.github/workflows/ci.yml`) then publishes release `v<version>` with the install zip, and
everyone on Stable gets it within 6 hours. A merge that doesn't change the version publishes
nothing. A version with a dash (`0.2.0-beta.1`) becomes a pre-release, which Stable skips.

The same workflow checks every pull request: types, tests, and that the committed `app/` is
exactly what `npm run build` makes from `src/`. If it says `app/` is out of date, run
`npm run build` and commit `app/`.

## `claude://` links

By default Claudia opens `claude://` links, so links like "Open in Claude" land in Claudia
(and Auto Send can work). To give them back to the official app, use either:

- Claudia Settings → **Claudia** → turn off *Open claude:// links in Claudia*
- `install.cmd -RestoreHandler`

## What Claudia won't do

- **Auth:** Claudia never reads, copies or sends Claude's cookies or tokens. It makes no
  API calls to Anthropic of its own, and it never chats on its own. Everything goes through
  the normal claude.ai page, exactly as if you were using it. Auto Send only presses
  Send for a prompt that came from a `claude://` link you opened. It's off by default and
  you can cancel it.
- **Your login on disk:** Claudia.exe has the same Electron fuses as the official
  claude.exe: cookie encryption on (your claude.ai session in `%APPDATA%\Claudia\profile`
  is encrypted with Windows' DPAPI), and run-as-Node, `NODE_OPTIONS` and `--inspect` off.
  Cookie encryption is one-way: if a later install can't set the fuses (it warns), you
  sign in again.
- **Local MCP servers:** Claude starts them in its own main process, which Claudia leaves
  alone. Claudia keeps the `mcpServers` section of `claude_desktop_config.json` in sync
  both ways between the official app and Claudia, so a server you add in either app shows
  up in both. **This is the one thing Claudia writes in Claude's data folder:** only that
  section of that file, and only if the file already exists.
- **Updates and the official app:** Claudia never changes Claude's files or its updater,
  and nothing in Claude's data folder besides the MCP section above.
- **Pages can't pick files:** a claude.ai page can change its plugins' settings, but never
  a file setting (like Custom Fonts' font file); those are picked in Claudia Settings only,
  must have an accepted extension and are only served while the plugin is on.

## What's fragile or broken

Read this before you rely on Claudia for something important.

**Not tested yet**

- **Never run on real Windows yet.** Everything ran on Linux against the real Windows Claude
  18.57950.2 code (Electron 45.6.1), in Claude's "gateway" mode with a fake backend. The
  installer was checked and dry-run in PowerShell 7 on Linux, with the Windows-only parts
  (registry, shortcuts, icon) stubbed out. Your first install is the real test.
- **Updates, the background repair and the switch back never ran on real Windows.** The
  updater was tested end to end on Linux against a fake GitHub serving real commits
  (download, restart, PR switch, crash rollback, broken builds, back to stable), and
  against the real GitHub: switching to PR #1 downloaded it (byte for byte the same as
  git's copy), and the next start ran it. The Restart Manager part (politely closing the
  official Claude) only compiled; it can't run off Windows.
- **Never tested with a real claude.ai login.** claude.ai can't be reached from the test
  machine. Auto Send, Open in New Window, No Upsell and Streamer Mode on claude.ai pages
  are untested against a real account. No Upsell's selectors come from Claude's own
  frontend code and were only checked on fake elements.
- **The App Icon on Windows. Test this first.** Window titles, window and tray icons and the App Icon page
  ran on Linux. Updating pinned and Start menu shortcuts only ran in PowerShell 7 on Linux
  against fake shortcuts. If a pinned Claudia keeps its old icon, unpin it and pin it again.

**Known limits**

- **Cowork and the sandbox VM most likely don't work in Claudia.** Claude's VM service
  only accepts processes signed by Anthropic, and `Claudia.exe` isn't. Claudia does not
  try to get around that. Use the official app for Cowork.
- **Open in New Window:** extra windows only work for claude.ai chats (not local or Cowork
  sessions). Local MCP tools aren't available in them, only in the main window.
- **Claude doesn't update while you only use Claudia.** Open the official app now and then.
- **Gateway (third-party) mode:** Claude itself hardcodes that profile to
  `%LOCALAPPDATA%\Claude-3p` on Windows, so in that mode Claudia and the official app share
  it.
- **Only `mcpServers` sync** between the apps. Desktop extensions (.dxt) and gateway
  settings don't.
- **Auto Send skips Claude's own "Use caution before running this prompt" check.** A link
  someone sends you could submit a prompt in your name, with your MCP tools available.
  That's why it's off by default, has a countdown, and only works for links.
- **Streamer Mode can't detect screen sharing** (Windows doesn't tell apps that). You turn
  it on yourself. Its shortcut is system-wide while the plugin is on. Hover tooltips can
  still show a title.
- **The exe's name and icon come from the installer**, not from updates. Installed 0.1.x?
  Run `install.cmd` from the newest download once, or Windows keeps calling Claudia
  "Electron" (window and tray icons update without it). If writing the name and icon into
  `Claudia.exe` fails, the installer says so and falls back to a plain renamed
  `electron.exe`.
- **Installing and repairing need github.com** to download Electron.
- **Update checks use GitHub without a login**, which allows 60 requests an hour per
  network address. Behind a busy shared network you may see "GitHub's limit for checks
  without a login is used up"; Claudia just tries again later.

**Will break when Claude changes**

- **Themes** map onto claude.ai's `--cds-*` color tokens. If Claude redesigns its colors,
  themes can look half-applied. Switch to *Claude default* until Claudia is updated.
- **Page selectors:** the tab bar position, Streamer Mode, Slim Composer and No Upsell rely
  on today's claude.ai markup (`dframe-pane-host`, `data-testid` names). When that markup
  changes, the feature stops working, but the page keeps working.
- **Right-click items on sidebar chats** (Open in New Tab / New Window) are added to
  Claude's own in-page menu, found through `data-row-key` and `role="menu"`. If Claude
  changes that menu, the items disappear (middle-click still works). Ctrl+click on a sidebar
  chat stays Claude's multi-select, so it doesn't open a tab.
- **App Icon** spots Claude's tray icon by its file names (`Tray-Win32.ico` and
  `Tray-Win32-Dark.ico`). If Claude renames them, the tray keeps Claude's icon. The **Claude**
  tile reads its picture from the Claude you installed, so the tile disappears if Claude
  moves that file and can't be read from `claude.exe` either.
- **Tabs** switch chats with an IPC channel name that Claudia reads out of Claude's
  `mainView.js`. If Claude renames it, tabs fall back to normal navigation (a reload) and
  the log says so.
- **`claude://` ownership:** the MSIX Claude registers `claude://` in its package. Windows
  may ask which app to use, or keep using the official one. The older (Squirrel) Claude
  takes `claude://` back every time it runs. Fix: install again, or flip the switch in
  Claudia Settings.
- **A Claude update that changes the Electron major version** stops Claudia until the
  repair (background or not) is done. Until then you get the plain official Claude.

## For tinkerers

You don't need any of this to use Claudia. `app/` is prebuilt and committed.

```sh
npm install
npm run build      # src/ → app/
npm test           # unit tests (node:test)
npm run typecheck
```

- Plugins live in `src/plugins/<Id>/`:
  - `meta.ts` holds the name and settings.
  - `index.ts` runs in the page.
  - `main.ts` (optional) runs in Claude's main process.
  - `order.json` sets the order.
- Notes on how Claude Desktop is built: [docs/RESEARCH.md](docs/RESEARCH.md). The Linux
  test harness: [test/README.md](test/README.md).

## Credits and license

- Built on the ideas and structure of [Slick](https://github.com/3kh0/slick) by
  [3kh0](https://github.com/3kh0) (GPL-3.0): the "bring your own Electron" loader, the
  plugin layout, the installer approach, ChatTabs (the base for Tabs), the oneko port, and
  Custom App Icon (the idea and layout of the App Icon page). Claudia's spark is a riff on
  Claude's, the way Slick's icon riffs on Slack's.
- [oneko.js](https://github.com/adryd325/oneko.js) by adryd (MIT). See
  `assets/oneko/LICENSE.txt`.
- Theme palettes: [Catppuccin](https://catppuccin.com) (MIT),
  [Nord](https://www.nordtheme.com) (MIT), [Gruvbox](https://github.com/morhetz/gruvbox)
  (MIT).
- Claude and Claude Desktop belong to Anthropic. Claudia is not made by or affiliated with
  Anthropic, and it doesn't ship any of Claude's code. It runs the copy you installed.

Claudia is licensed under the **GNU General Public License v3.0**. See [LICENSE](LICENSE).
