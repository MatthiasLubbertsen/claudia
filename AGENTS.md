# Agent notes for Claudia

Claudia is a mod loader for Claude Desktop (TypeScript, esbuild). Built output is committed in `app/`.

## Always
- `npm run build` after any change in `src/` (it writes `app/`, which is committed), then `npm run typecheck` and `npm test`.
- Write "Hack Club" with that exact spelling in docs and UI text.
- **Every pull request bumps the version** (patch by default, minor for a new feature). Change `version` in `package.json` and in both places in `package-lock.json` (the root and `packages[""]`), then `npm run build` so `app/package.json` follows. Merging to `main` publishes `v<version>` as a GitHub release (`.github/workflows/ci.yml`) and Stable users get it; with no bump, nothing is released. A version with a dash (`0.3.0-beta.1`) is a pre-release, which Stable skips.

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
