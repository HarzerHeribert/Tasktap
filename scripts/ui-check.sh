#!/bin/sh
# “Work packages 22 to 28”. Verify this checkout's window and saved evidence.
set -eu
cd "$(dirname "$0")/.."
node scripts/value-check.cjs
node scripts/motion-check.cjs
node scripts/row-check.cjs
node scripts/frames-check.cjs
node scripts/record-check.cjs
node scripts/window-join-check.cjs
node scripts/window-join-check.cjs --webkit
# Final joins leave picture regeneration to the joined window. Still run the live
# route and layout checks above and validate every saved picture below.
if [ "${1:-}" = "--existing-pictures" ]; then
  exec node scripts/states-check.cjs
fi
# A picture alone cannot prove the current route still opens. Keep regeneration
# disposable unless the caller explicitly asks to refresh a picture directory.
if [ -n "${TASKTAP_STATE_OUT:-}" ]; then
  pictures=$TASKTAP_STATE_OUT
else
  pictures=$(mktemp -d "${TMPDIR:-/tmp}/tasktap-states.XXXXXX")
  trap 'rm -rf "$pictures"' EXIT
fi
TASKTAP_STATE_OUT="$pictures" node scripts/state-pictures.cjs
node scripts/states-check.cjs "$pictures"
node scripts/states-check.cjs
