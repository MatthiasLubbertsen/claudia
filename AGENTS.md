# Agent notes for Claudia

Claudia is a mod loader for Claude Desktop (TypeScript, esbuild). Built output is committed in `app/`.

## Always
- `npm run build` after any change in `src/` (it writes `app/`, which is committed), then `npm run typecheck` and `npm test`.
- Write "Hack Club" with that exact spelling in docs and UI text.

## Running the real Claude with Claudia (screenshots, UI checks)
Unit tests don't show you what the real Claude does. To see or drive the real app (chat, the Code tab,
Settings, plugins) headlessly, read **[docs/RUNNING_CLAUDE.md](docs/RUNNING_CLAUDE.md)** first. Short version:

```sh
test/harness/setup.sh                 # once: real Claude code + Linux Electron (needs network)
npm run build
SEED=seed-3p test/harness/harness.sh test/harness/steps/steps-code-session.json
```

Claudia is built on [Slick](https://github.com/3kh0/slick) (the same thing for Slack). Before designing a feature,
read how Slick does it: **[docs/SLICK.md](docs/SLICK.md)** says what to read and which parts map to Claudia.

Screenshots land in `test/harness/shots/` (gitignored). Don't commit them.
Don't guess Claude's DOM: probe it with an `eval` step (see the doc), because it changes between releases.
