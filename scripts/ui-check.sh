#!/bin/sh
# “Work packages 22 to 28”. Verify this checkout's window and saved evidence.
set -eu
cd "$(dirname "$0")/.."
case "${1:-}" in
  --pictures) case "${2:-}" in default|small|large) sizes=$2 ;; *) exit 2 ;; esac ;;
  ""|--rules|--existing-pictures) sizes="default small large" ;;
  *) echo "usage: ui-check.sh [--rules | --pictures default|small|large | --existing-pictures]" >&2; exit 2 ;;
esac
if [ "${1:-}" != --pictures ]; then
  node scripts/test-folder-check.cjs
  node scripts/value-check.cjs
  node scripts/motion-check.cjs
  node scripts/row-check.cjs
  node scripts/frames-check.cjs
  node scripts/record-check.cjs
  node scripts/window-join-check.cjs
  node scripts/window-join-check.cjs --webkit
fi
if [ "${1:-}" = --rules ]; then exit 0; fi
# Final joins leave picture regeneration to the joined window. Still run the live
# route and layout checks above and validate every saved picture below.
if [ "${1:-}" = "--existing-pictures" ]; then
  exec node scripts/states-check.cjs
fi
# A picture alone cannot prove the current route still opens. Keep regeneration
# disposable unless the caller explicitly asks to refresh a picture directory.
. ./scripts/test-folder.sh
fixture_folder tasktap-states
pictures=${TASKTAP_STATE_OUT:-"$fixture_tmp/pictures"}
review=${TASKTAP_STATE_REVIEW:-"$fixture_tmp/review"}
dist="$fixture_tmp/dist"
mkdir -p "$dist"
cp -R "${TASKTAP_SURFACE_DIST:-ui/dist}/." "$dist/"
capture() {
  engine=$1
  child=
  trap '[ -z "$child" ] || kill -TERM "$child" 2>/dev/null; wait; exit 1' HUP INT TERM
  for size in $sizes; do
    dir="$review/$engine/$size"
    if [ "$engine/$size" = chromium/default ]; then dir="$pictures"; fi
    set --
    if [ "$engine" = webkit ]; then set -- --webkit; fi
    echo "$engine $size"
    TEXT="$size" TASKTAP_SURFACE_DIST="$dist" TASKTAP_STATE_OUT="$dir" node scripts/state-pictures.cjs "$@" & child=$!
    wait "$child" || { echo "Failed $engine $size picture capture" >&2; return 1; }
    child=
    node scripts/states-check.cjs "$dir" || return 1
  done
}
# Stop both capture workers before removing their files if the parent alone
# receives a signal (for example a cancelled CI step).
chrome_job=
webkit_job=
fixture_stop() {
  for job in "$chrome_job" "$webkit_job"; do
    [ -z "$job" ] || kill -TERM "$job" 2>/dev/null || :
  done
  wait
}
capture chromium & chrome_job=$!
capture webkit & webkit_job=$!
status=0
wait "$chrome_job" || status=1
chrome_job=
wait "$webkit_job" || status=1
webkit_job=
exit "$status"
