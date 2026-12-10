#!/bin/bash
# One-time setup for the harness: gets the real Windows Claude code and builds the Linux Electron
# that runs Claudia against it. Safe to re-run. See docs/RUNNING_CLAUDE.md.
#   CLAUDE_VERSION=19.9903.0   which Claude release to fetch
#   NUPKG=/path/to/file.nupkg  use a nupkg you already have instead of downloading
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
repo=$(cd ../.. && pwd)
cache=$here/.cache
version=${CLAUDE_VERSION:-19.9903.0}

# 1. The real Claude (frontend, main process). A nupkg is just a zip.
if [ ! -f "$cache/claude/lib/net45/resources/app.asar" ]; then
  mkdir -p "$cache/claude"
  nupkg=${NUPKG:-$cache/claude.nupkg}
  if [ ! -f "$nupkg" ]; then
    curl -fL -o "$nupkg" "https://downloads.claude.ai/releases/win32/x64/AnthropicClaude-$version-full.nupkg"
  fi
  unzip -q -o "$nupkg" -d "$cache/claude"
fi

# 2. Linux Electron (the one Claudia's package.json pins), copied and renamed so it is "claudia".
if [ ! -x "$repo/node_modules/electron/dist/electron" ]; then
  (cd "$repo" && npm ci --ignore-scripts && node node_modules/electron/install.js)
fi
rm -rf claudia-linux
cp -r "$repo/node_modules/electron/dist" claudia-linux
mv claudia-linux/electron claudia-linux/claudia
mkdir -p claudia-linux/resources
ln -sfn "$repo/app" claudia-linux/resources/app   # Claudia's built output; rebuild with npm run build

echo "ok: Claude $(ls "$cache/claude/lib/net45/resources" | grep -c .) resource files, Electron $(cat claudia-linux/version)"
echo "next: (cd $repo && npm run build) && SEED=seed-3p test/harness/harness.sh test/harness/steps/steps-chat.json"
