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
  integration)
    lanes=(flat board)
    case "${2:-}" in
      true) lanes+=(craft-default) ;;
      false) ;;
      *) echo "The path plan must select or skip default-text pictures." >&2; exit 2 ;;
    esac
    ;;
  layout) lanes=(alignment settings craft-small) ;;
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
if [[ $1 == integration ]]; then
  # The close shortcut samples a real shell's foreground process. Keep this brief
  # check out of the burst of browser and fixture launches at the start of the job.
  started=$SECONDS
  "$0" countdown > "$out/countdown.log" 2>&1 || status=1
  cat "$out/countdown.log"
  echo "Countdown took $((SECONDS-started))s"
fi
exit "$status"
