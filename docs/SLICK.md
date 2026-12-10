# Slick: the project Claudia is built on

[Slick](https://github.com/3kh0/slick) (by [3kh0](https://github.com/3kh0), GPL-3.0, same as Claudia) is a mod for
the **Slack** desktop app. Claudia is the same idea for **Claude Desktop**: run the vendor's own `app.asar` inside
our own Electron ("bring your own Electron"), inject code before the app's own scripts, never edit the vendor's
files, and keep the vendor's own updates working. Slick is further along, so **before you design something new,
look at how Slick already solved it.** It has also hit most of the walls Claudia will hit.

## Get a copy to read

```sh
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/3kh0/slick /home/user/3kh0/slick
```

(In a Claude Code cloud session, `add_repo` for `3kh0/slick` tells you the same; read access is enough.) Read it, don't
edit it. If you copy code, keep the attribution (see "Credits" in the README). Slick moves fast, so it's a snapshot
of its `main`: check dates before trusting a detail.

## Read these first (in Slick)

| File | Why |
| --- | --- |
| `AGENTS.md` | The best single file. House rules, a map of the repo, a lot of hard-won notes on driving the real app and measuring performance. Claudia's own `AGENTS.md` is a small version of it. |
| `DEVELOPMENT.md` | Build targets, HMR dev loop, safe mode, `SLICK_SLACK_RESOURCES` (Claudia's equivalent is `CLAUDIA_CLAUDE_RESOURCES`). |
| `src/plugins/README.md` | The plugin guide: lifecycle, `settings` schema, `main.ts` (privileged half) vs the page half, cleanup rules. Claudia's plugins follow the same layout. |
| `src/app/settings.tsx` and `src/app/api/settingsTabs.ts` | How Slick puts its own tabs into Slack's Preferences. See below, Claudia should do the same. |
| `src/desktop/` | Electron main, the session preload, updater, app icon, profile handling. |
| `CHANGELOG.md` | Slick shows `## Unreleased` lines to users in its UI. |

## Mapping

| Slick | Claudia |
| --- | --- |
| `src/app/` (page code, plugin manager, settings UI) | `src/renderer/` (`runtime.ts`, `settingsPane.ts`, `entryPoints.ts`) |
| `src/desktop/` | `src/main/`, `src/preload/` |
| `src/plugins/<Id>/{meta.ts,index.ts,main.ts}` | `src/plugins/<Id>/{meta.ts,index.ts,main.ts}` (order in `order.json`) |
| `themes/*.json` | `themes/*.json` |
| `SLICK_SLACK_RESOURCES` | `CLAUDIA_CLAUDE_RESOURCES` |
| `bun run desktop:dev` (HMR, CDP on `--remote-debugging-port`) | `test/harness/` under Xvfb ([RUNNING_CLAUDE.md](RUNNING_CLAUDE.md)) |

## Things Slick does that Claudia should copy or at least check first

- **Settings live in the app's own settings, as a few tabs at the bottom.** Slick patches Slack's own `Tabs` component
  (`patchComponent('Tabs', …)`), recognises the Preferences list by a set of known tab ids, and **appends** its tabs
  at the end: *Slick* (overview), *Plugins*, *Themes*, *Install plugins*. The first one gets a thin divider line above it
  (`.p-prefs_dialog__menu > #slick::before { border-top: 1px solid … }`) so it reads as its own section. Picking a Slick tab
  keeps the vendor's router on a real tab (`advanced`), so the vendor never sees an unknown route. If fewer than three
  known ids match, it logs once and does nothing, instead of silently breaking. It hosts its own panels in the app's content
  area. It does **not** put plugin settings into the vendor's existing pages. Claudia does the same: a divider, then a
  few Claudia tabs, never mixed into Claude's own pages (`src/renderer/settingsPane.ts`).
- **Open from outside the dialog:** a main-process `onOpenSettings` event asks the page to open the vendor's Preferences
  (`dispatchThunk('openPrefsModal', …)`) on Slick's tab, with a plain modal as the fallback if that fails.
- **Plugin API:** `this.api.setStyle`, `settings.addTab`, `settings.panel`, `patchComponent`, `main.on`. Everything a
  plugin registers is undone on stop. Hot reload only undoes what went through `this.api`.
- **Never trust the vendor's internals to stay put.** Find things by display name, prop shape or source string, never by
  minified keys or module ids. Re-check when a plugin looks inert. Slick says so loudly in `AGENTS.md`. Claude's frontend is
  just as unstable, which is why Claudia reads Claude's live markup (`src/renderer/kit.ts`) instead of hardcoding it.
- **Performance rules (they matter, Slack and Claude are both huge pages):** no `ANCESTOR:has(X) .subject` selectors, no
  universal `transition`/`animation` overrides, no document-wide `subtree: true` observers (scope them and disconnect on stop),
  batch CSSOM rewrites. Details in Slick's `AGENTS.md` under "Performance rules".
- **Theming:** recolor the *semantic* tokens, never the base ramps. Some tokens are shared between surfaces, some exist only
  as `var(--x, #fallback)`. Windows Slick owns inside the vendor's process need an opaque body background from the same
  `prefers-color-scheme` block as their text. Same lessons apply to Claudia's themes.
- **Updates:** Slick updates itself *and* leaves the vendor's own updates alone (it replaces the vendor's in-process updater with a no-op, as Claudia does). Look at `src/desktop/` before changing Claudia's updater.
- **Testing:** "Green tests don't prove the vendor's components still have the props you patch", so test against the real app.
  Slick drives it over CDP; Claudia runs the real Claude under Xvfb with a mock gateway ([RUNNING_CLAUDE.md](RUNNING_CLAUDE.md)).
- **Housekeeping rules worth stealing:** never work on `main`, conventional commit subjects, one user-facing line under
  `## Unreleased` in the changelog, never hand-edit generated files, no code comments except for non-obvious constraints.

## Where Claudia is different (don't assume Slick's approach carries over)

- Slack's webpack modules, React and Redux are reachable from Slick (it hooks the chunk globals). Claudia works from Claude's
  rendered DOM and its main process; before you reach for `patchComponent` or a Redux hook, check that Claudia really has
  one. If it doesn't, adding a safe equivalent is a bigger decision than a plugin.
- Claude's account/sidebar/settings markup is not Slack's. Don't port selectors, port the *idea*.
- Claude Desktop is shipped from a different channel and installer than Slack. Slick's install scripts are a reference, not a
  drop-in.
