#!/bin/bash
# Runs the Linux test build of Claudia against the extracted Windows Claude.
cd "$(dirname "$0")"
export CLAUDIA_HOME=${CLAUDIA_HOME:-$PWD/home}
export CLAUDIA_CLAUDE_RESOURCES=${CLAUDIA_CLAUDE_RESOURCES:-$PWD/.cache/claude/lib/net45/resources}
export CLAUDIA_NO_FAILSAFE_LAUNCH=1
unset NODE_OPTIONS
exec ./claudia-linux/claudia --no-sandbox "$@"
