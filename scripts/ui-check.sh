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
# Rule 8. Keep one canonical inventory. Other engine and text-size frames are
# review evidence and can be retained by giving the run a review directory.
review=${TASKTAP_STATE_REVIEW:-}
if [ -z "$review" ]; then review=$(mktemp -d "${TMPDIR:-/tmp}/tasktap-state-review.XXXXXX"); fi
# Every picture in the matrix must read the same build, even if a concurrent
# native build refreshes ui/dist while its browser is loading the page.
dist=$(mktemp -d "${TMPDIR:-/tmp}/tasktap-state-dist.XXXXXX")
cleanup() {
  rm -rf "$dist"
  if [ -z "${TASKTAP_STATE_OUT:-}" ]; then rm -rf "$pictures"; fi
  if [ -z "${TASKTAP_STATE_REVIEW:-}" ]; then rm -rf "$review"; fi
}
trap cleanup EXIT
cp -R "${TASKTAP_SURFACE_DIST:-ui/dist}/." "$dist/"
capture() {
  engine=$1
  for size in default small large; do
    dir="$review/$engine/$size"
    if [ "$engine/$size" = chromium/default ]; then dir="$pictures"; fi
    set --
    if [ "$engine" = webkit ]; then set -- --webkit; fi
    echo "$engine $size"
    TEXT="$size" TASKTAP_SURFACE_DIST="$dist" TASKTAP_STATE_OUT="$dir" node scripts/state-pictures.cjs "$@" || return 1
    node scripts/states-check.cjs "$dir" || return 1
  done
}
capture chromium & chrome_job=$!
capture webkit & webkit_job=$!
status=0
wait "$chrome_job" || status=1
wait "$webkit_job" || status=1
exit "$status"
