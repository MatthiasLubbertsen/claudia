#!/bin/bash
# Usage: ./harness.sh steps.json [shots-dir]   (runs under Xvfb, fresh profile)
cd "$(dirname "$0")"
steps=$(realpath "$1")
export CLAUDIA_TEST_HOOK=/home/user/claudia/test/harness/hook.cjs
export CLAUDIA_TEST_STEPS=$steps
export CLAUDIA_SHOTS=$(realpath -m "${2:-shots}")
[ -n "$KEEP_HOME" ] || rm -rf home
[ -n "$SEED" ] && mkdir -p home && cp -r "$SEED"/. home/
pgrep -f mock-gateway.mjs >/dev/null || (node /home/user/claudia/test/harness/mock-gateway.mjs > gateway.log 2>&1 &)
timeout ${TIMEOUT:-120} xvfb-run -a -s "-screen 0 ${SCREEN:-1400x900}x24" ./run.sh $ARGS > run.out 2>&1
grep "harness\|\[page\]\|error\]" home/logs/claudia.log | grep -v hookWindowMessage | cut -c1-400
