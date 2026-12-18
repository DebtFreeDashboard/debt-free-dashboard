#!/bin/bash
# Run the whole test suite the way the push gate expects (Project_Instructions.md,
# "Testing"). Sets up the scaffolding the tests assume, serves the repo on 8911 and
# 8912, runs every tools/test-*.js plus verify-dev and the reminders worker, and
# compares failures with tools/known-failures.txt. Exit 0 = no NEW failures.
#   bash tools/run-tests.sh            # everything (~10-15 min)
#   bash tools/run-tests.sh ask range  # only tests whose name contains these words
# Scaffolding is git-ignored; nothing it creates can be committed by accident.
set -u
cd "$(dirname "$0")/.."
ROOT=$(pwd)
export NODE_PATH="$(npm root -g)"
node -e "require('playwright')" 2>/dev/null || { echo "Playwright is not installed globally (npm i -g playwright). Do not install it into the repo."; exit 2; }
node -e "require('axe-core')" 2>/dev/null || npm i -g axe-core >/dev/null 2>&1
[ -f tools/node_modules/chart.js/dist/chart.umd.js ] || (cd tools && npm install --no-save --no-package-lock chart.js@4.4.0 >/dev/null 2>&1)
mkdir -p node_modules && cp -r tools/node_modules/chart.js node_modules/ 2>/dev/null
# The app's font, installed on this machine, so width checks measure the real
# text from the first frame (a web font that is blocked or still loading falls
# back to whatever the machine has, which differs between the sandbox and CI).
if ! fc-list 2>/dev/null | grep -qi "Atkinson Hyperlegible"; then
  FT=$(mktemp -d) && (cd "$FT" && npm install --no-save --no-package-lock @fontsource/atkinson-hyperlegible@5.3.1 >/dev/null 2>&1) \
    && mkdir -p "$HOME/.local/share/fonts" \
    && cp "$FT"/node_modules/@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-{400,700}-{normal,italic}.woff2 "$HOME/.local/share/fonts/" \
    && fc-cache -f >/dev/null 2>&1
  fc-list | grep -qi "Atkinson Hyperlegible" || echo "warning: Atkinson Hyperlegible not installed; width checks use a fallback font"
fi
cp test-fixtures/test-primary.json test-primary.json
cp test-fixtures/test-primary.json tools/test-primary.json
mkdir -p tools/site && ln -sfn ../../app tools/site/app && ln -sfn ../app tools/app && ln -sfn ../app/dashboard.html tools/dashboard.html
# Servers: 8911 (most browser tests, verify-dev) and 8912 (test-sw), both from the repo root.
for P in 8911 8912; do pkill -f "http.server $P" 2>/dev/null; (python3 -m http.server $P --directory "$ROOT" >/dev/null 2>&1 &); done
sleep 1
OUT=tools/test-results; rm -rf "$OUT"; mkdir -p "$OUT"; : > "$OUT/summary.md"
LIST=$(ls tools/test-*.js; echo tools/verify-dev.js; echo tools/reminders-worker/test-worker.mjs)
if [ $# -gt 0 ]; then LIST=$(for t in $LIST; do for w in "$@"; do case "$t" in *"$w"*) echo "$t";; esac; done; done | sort -u); fi
KNOWN=$(grep -v '^#' tools/known-failures.txt | awk '{print $1}')
# Extra known failures for one environment only (CI sets KNOWN_EXTRA in the
# workflow). The local gate doesn't have them, so they still block a push.
KNOWN="$KNOWN ${KNOWN_EXTRA:-}"
KNOWN=$(echo $KNOWN | tr ' ' '\n')
pass=0; fail=0; new=""; known=""
for t in $LIST; do
  b=$(basename "$t")
  t0=$(date +%s)
  timeout 300 node "$t" > "$OUT/$b.log" 2>&1
  rc=$?; secs=$(( $(date +%s) - t0 )); [ $rc -eq 124 ] && echo "TIMED OUT after 300 s" >> "$OUT/$b.log"
  if [ $rc -eq 0 ]; then pass=$((pass+1)); res=pass; echo "PASS $b (${secs}s)"
  else fail=$((fail+1))
    if echo "$KNOWN" | grep -qx "$b"; then known="$known $b"; res=known; echo "known $b (${secs}s)"
    else new="$new $b"; res=FAIL; echo "FAIL $b (${secs}s)  (log: $OUT/$b.log)"
      # On GitHub: an annotation on the run page, readable without signing in.
      [ -n "${GITHUB_ACTIONS:-}" ] && echo "::error title=New test failure: $b::$(grep -E 'FAIL|Error|TIMED OUT' "$OUT/$b.log" | grep -v '^ *at ' | head -3 | tr '\n' ' ' | cut -c1-400)"
    fi
  fi
  echo "| $b | $res | ${secs}s |" >> "$OUT/summary.md"
done
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  { echo "| Test | Result | Time |"; echo "|---|---|---|"; cat "$OUT/summary.md"
    for b in $new; do
      echo; echo "<details><summary>$b log (last 60 lines)</summary>"; echo; echo '```'
      grep -v '^ *at ' "$OUT/$b.log" | tail -60 | cut -c1-300; echo '```'; echo "</details>"
    done; } >> "$GITHUB_STEP_SUMMARY"
fi
for P in 8911 8912; do pkill -f "http.server $P" 2>/dev/null; done
echo; echo "$pass passed, $fail failed (known:${known:- none})"
if [ -n "$new" ]; then echo "NEW FAILURES:$new  -> do not push"; exit 1; fi
echo "No new failures."
