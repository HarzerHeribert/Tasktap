#!/usr/bin/env bash
# Independent lanes on each hosted Mac share the built pages.
# Run a single named lane at a desk, or the same group used by the workflow.
# The craft picture lanes are not run here: scripts/ui-check.sh --pictures default|small|large makes them by hand.
set -euo pipefail
out="${RUNNER_TEMP:?}/pages"
# Every page check names a size observer that resizes what it observes (scripts/ro-guard.cjs).
export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--require $(cd "$(dirname "$0")" && pwd)/ro-guard.cjs"
mkdir -p "$out"
check() { node "scripts/$1.cjs" "${@:2}"; }
both() { check "$@"; check "$@" --webkit; }
webkit() { check "$@" --webkit; }

lane() {
  case "$1" in
    flat)
      check media-range-check
      check media-canary-check
      check flat-check
      ;;
    alignment)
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
      webkit tools-check
      check part-view-check
      check part-delivery-shots "$out/part-delivery"
      webkit board-hands-check
      both connection-check
      webkit challenge-check
      webkit packages-check
      check vision-build-check
      # Against a real service, on a Mac, with the other real-core page checks: same-page in WebKit alone, the next two in both engines.
      webkit same-page-check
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
      both part-canvas-check
      # Against a real service: a fixture agent's writes drawn as who does what and how a choice was made.
      both two-drawings-check
      both name-reveal-check
      both beside-check
      both rules-check
      both keys-check
      both depth-check
      both document-check
      webkit one-entry-check
      # Against a real service: both Statistics windows on the figures `fixture.usage` gives.
      both statistics-check
      check look-project-check
      ;;
    countdown) webkit countdown-check ;;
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
# Run the first lane beside the remaining track.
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
    ALIGN52_FIXTURE_CORE=$(node scripts/fixture-core.cjs)
    export ALIGN52_FIXTURE_CORE
    pair flat board
    alone countdown
    ;;
  layout)
    pair settings alignment type
    ;;
  workspace-pages)
    pair rules workspace
    ;;
  *) lane "${1:?expected a page group or lane}"; exit ;;
esac
exit "$status"
