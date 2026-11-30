#!/usr/bin/env bash
# Independent lanes on each hosted Mac share the built pages and Cargo's locked target.
# Run a single named lane at a desk, or the same group used by the workflow.
set -euo pipefail
out="${RUNNER_TEMP:?}/pages"
mkdir -p "$out"
check() { node "scripts/$1.cjs" "${@:2}"; }
both() { check "$@"; check "$@" --webkit; }

lane() {
  case "$1" in
    craft-default|craft-small|craft-large) scripts/ui-check.sh --pictures "${1#craft-}" ;;
    flat) check flat-check ;;
    alignment)
      check align-check
      check status-window-check
      check models-check
      check windows-check --pictures "$out/windows"
      check motion-pages "$out/states"
      check instrument-shots "$out/instrument" 1
      ;;
    settings)
      check settings-rows-check "$out/rows"
      check late-cleanup-check
      check starting-check
      check words-check
      ;;
    board)
      both tools-check
      check part-view-check
      check part-delivery-shots "$out/part-delivery"
      both challenge-check
      both packages-check
      check vision-build-check
      ;;
    workspace)
      check z-shell-check
      check rows-check
      check closing-check --pictures "$out/closing"
      both terminal-controls-check
      check composer-check
      ;;
    countdown) both countdown-check ;;
    craft-pair) scripts/ui-check.sh --pictures default; scripts/ui-check.sh --pictures small ;;
    rules) scripts/ui-check.sh --rules ;;
    type) check type-check ;;
    behavior)
      check earlier-check
      check project-registry-check
      ;;
    *) echo "Unknown page lane: $1" >&2; return 2 ;;
  esac
}

case "${1:-}" in
  integration) lanes=(flat board countdown) ;;
  layout) lanes=(alignment settings craft-pair) ;;
  workspace-pages) lanes=(workspace rules type craft-large) ;;
  *) lane "${1:?expected a page group or lane}"; exit ;;
esac
pids=()
for name in "${lanes[@]}"; do
  (echo "Starting $name"; lane "$name"; echo "Passed $name in ${SECONDS}s") > "$out/$name.log" 2>&1 &
  pids+=("$!")
done
status=0
for i in "${!lanes[@]}"; do
  wait "${pids[i]}" || status=1
  cat "$out/${lanes[i]}.log"
done
exit "$status"
