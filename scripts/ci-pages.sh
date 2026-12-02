#!/usr/bin/env bash
# Independent lanes on each hosted Mac share the built pages.
# Run a single named lane at a desk, or the same group used by the workflow.
set -euo pipefail
out="${RUNNER_TEMP:?}/pages"
# Every page check names a size observer that resizes what it observes (scripts/ro-guard.cjs).
export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--require $(cd "$(dirname "$0")" && pwd)/ro-guard.cjs"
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
      both entries-check
      both board-hands-check
      both connection-check
      both challenge-check
      both packages-check
      check vision-build-check
      # Against a real service, in both engines: with the other real-core page checks, on a Mac.
      both same-page-check
      both arrivals-check
      both proof-check
      ;;
    workspace)
      check z-shell-check
      check rows-check
      check closing-check --pictures "$out/closing"
      both terminal-controls-check
      check composer-check
      both outline-check
      both glance-check
      both part-canvas-check
      both drawings-check
      # Against a real service: a fixture agent's writes drawn as who does what and how a choice was made.
      both two-drawings-check
      both name-reveal-check
      both beside-check
      both rules-check
      both keys-check
      both depth-check
      both document-check
      both one-entry-check
      # Against a real service: both Statistics windows on the figures `fixture.usage` gives.
      both statistics-check
      check look-project-check
      ;;
    countdown) both countdown-check ;;
    rules) scripts/ui-check.sh --rules ;;
    type) check type-check ;;
    behavior)
      check earlier-check
      check project-registry-check
      check same-page-service
      ;;
    *) echo "Unknown page lane: $1" >&2; return 2 ;;
  esac
}

# Each track runs in order. Invoke a lane in its own strict shell so a failed
# check stops that lane even while the parent collects the other results.
track() {
  local name started result failed=0
  for name in "$@"; do
    started=$SECONDS
    if "$0" "$name" > "$out/$name.log" 2>&1; then
      result=Passed
    else
      result=Failed
      failed=1
    fi
    echo "$result $name in $((SECONDS-started))s" >> "$out/$name.log"
  done
  return "$failed"
}

status=0
# Run the first lane beside the remaining track, then free the whole runner
# for the two picture engines (each photographs up to three pages at once).
pair() {
  local first=$1 pid name
  shift
  track "$first" & pid=$!
  track "$@" || status=1
  wait "$pid" || status=1
  for name in "$first" "$@"; do cat "$out/$name.log"; done
}
alone() {
  track "$1" || status=1
  cat "$out/$1.log"
}

case "${1:-}" in
  integration)
    case "${2:-}" in true|false) ;; *) echo "The path plan must select or skip default-text pictures." >&2; exit 2 ;; esac
    TASKTAP_FIXTURE_CORE=$(node scripts/fixture-core.cjs)
    export TASKTAP_FIXTURE_CORE
    pair flat board
    if [[ $2 == true ]]; then alone craft-default; fi
    alone countdown
    ;;
  layout)
    pair settings alignment type
    alone craft-small
    ;;
  workspace-pages)
    pair rules workspace
    alone craft-large
    ;;
  *) lane "${1:?expected a page group or lane}"; exit ;;
esac
exit "$status"
