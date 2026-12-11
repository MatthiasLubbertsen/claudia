#!/bin/bash
# One-time setup for the harness: gets the real Windows Claude code and builds the Linux Electron
# that runs Claudia against it. Safe to re-run. See docs/RUNNING_CLAUDE.md.
#   CLAUDE_VERSION=19.9903.0   pin a release (default: the latest one Anthropic publishes)
#   NUPKG=/path/to/file.nupkg  use a nupkg you already have instead of downloading
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
repo=$(cd ../.. && pwd)
cache=$here/.cache
base=https://downloads.claude.ai/releases/win32/x64

# 1. The real Claude (frontend, main process). A nupkg is just a zip.
#    <base>/RELEASES is a Squirrel manifest: "<sha1> AnthropicClaude-<version>-full.nupkg <size>" per line.
mkdir -p "$cache/claude"
if [ -n "${NUPKG:-}" ]; then
  nupkg=$NUPKG; version=local-$(basename "$NUPKG"); sha=""
else
  line=$(curl -fsS "$base/RELEASES" | tr -d '\r\357\273\277' | grep -- '-full.nupkg' \
    | { [ -n "${CLAUDE_VERSION:-}" ] && grep -F "AnthropicClaude-$CLAUDE_VERSION-full" || tail -n 1; })
  [ -n "$line" ] || { echo "no matching release in $base/RELEASES" >&2; exit 1; }
  sha=$(echo "$line" | awk '{print tolower($1)}')
  file=$(echo "$line" | awk '{print $2}')
  version=$(echo "$file" | sed 's/^AnthropicClaude-//; s/-full\.nupkg$//')
  nupkg=$cache/$file
fi
if [ "$(cat "$cache/claude/.version" 2>/dev/null)" != "$version" ]; then
  if [ ! -f "$nupkg" ]; then
    echo "downloading Claude $version"
    curl -fsSL -o "$nupkg" "$base/$file"
  fi
  [ -z "$sha" ] || [ "$(sha1sum "$nupkg" | cut -d' ' -f1)" = "$sha" ] || { echo "checksum mismatch for $nupkg" >&2; rm -f "$nupkg"; exit 1; }
  rm -rf "$cache/claude" && mkdir -p "$cache/claude"
  unzip -q -o "$nupkg" -d "$cache/claude"
  echo "$version" > "$cache/claude/.version"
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

echo "ok: Claude $version, Electron $(cat claudia-linux/version)"
echo "next: (cd $repo && npm run build) && SEED=seed-3p test/harness/harness.sh test/harness/steps/steps-chat.json"
