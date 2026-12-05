#!/usr/bin/env bash
# Independent lanes on each hosted Mac share the built pages.
# Run a single named lane at a desk, or the same group used by the workflow.
# The craft picture lanes are not run here: scripts/ui-check.sh --pictures default|small|large makes them by hand.
set -euo pipefail
self="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
out="${RUNNER_TEMP:?}/pages"
# Every page check names a size observer that resizes what it observes (scripts/ro-guard.cjs).
ro_guard="$(cd "$(dirname "$0")" && pwd)/ro-guard.cjs"
case " ${NODE_OPTIONS:-} " in
  *"$ro_guard"*) ;;
  *) export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--require $ro_guard" ;;
esac
mkdir -p "$out"

# Generous per-check time limits (seconds), chosen from measured local runs (~3x+ local worst case, with headroom
# for hosted macos-26 runners). Set ALIGN52_CHECK_TIMEOUT=<seconds> to override all limits (e.g. in tests).
limit_for() {
  if [ -n "${ALIGN52_CHECK_TIMEOUT:-}" ]; then
    echo "$ALIGN52_CHECK_TIMEOUT"
    return
  fi
  case "$1" in
    flat-check)
      # Runs 12 browser/real-core drivers across both engines (143s local, ~690s on macos-26); each driver also has its own limit.
      echo 1500 ;;
    look-project-check)
      # Runs 24 look views across both engines in one process (162s local).
      echo 600 ;;
    outline-check|window-join-check|board-hands-check|connection-check|arrivals-check|proof-check|part-delivery-shots)
      # Heavy multi-view / real-core checks (25-73s local, up to ~250s on macos-26).
      echo 420 ;;
    media-range-check|media-canary-check|test-folder-check|value-check|motion-check|words-check|earlier-check|project-registry-check|same-page-service)
      # Pure Node / non-browser checks (<=5s local).
      echo 120 ;;
    closing-check|part-canvas-check|terminal-controls-check|two-drawings-check|name-reveal-check|\
    beside-check|rules-check|keys-check|depth-check|document-check|statistics-check|\
    same-page-check|tools-check|part-view-check|challenge-check|packages-check|vision-build-check|\
    windows-check|motion-pages|instrument-shots|settings-rows-check)
      # Medium browser / real-core checks (5-37s local).
      echo 300 ;;
    models-check|late-cleanup-check|starting-check|z-shell-check|rows-check|\
    composer-check|one-entry-check|countdown-check|type-check|frames-check|record-check)
      # Fast single-engine browser checks (3-17s local).
      echo 180 ;;
    *)
      echo 300 ;;
  esac
}

# Portable watchdog (macOS + Linux, no GNU timeout dependency): runs the command in its own process group so a
# timeout stops the check and every browser/core child it spawned, and names the timed-out check on stderr.
run_with_limit() {
  local limit=$1 label=$2
  shift 2
  perl -e '
    use strict;
    use warnings;
    use POSIX qw(:sys_wait_h setsid);
    use Time::HiRes qw(time);
    $| = 1;
    select((select(STDERR), $| = 1)[0]);

    my ($limit, $label, @cmd) = @ARGV;
    my $started = time();
    my $pid = fork();
    die "fork failed: $!" unless defined $pid;
    if ($pid == 0) {
      setsid() or setpgrp(0, 0);
      exec(@cmd) or do {
        warn "exec $cmd[0] failed: $!\n";
        POSIX::_exit(127);
      };
    }

    my $stop_group = sub {
      kill("TERM", -$pid);
      my $grace = time() + 2;
      while (time() < $grace) {
        my $r = waitpid($pid, WNOHANG);
        return if $r > 0 || $r == -1;
        select(undef, undef, undef, 0.05);
      }
      kill("KILL", -$pid);
      waitpid($pid, 0);
    };

    $SIG{CHLD} = sub {};
    for my $sig (qw(INT TERM HUP)) {
      $SIG{$sig} = sub {
        $stop_group->();
        exit(128 + ($sig eq "INT" ? 2 : $sig eq "HUP" ? 1 : 15));
      };
    }

    my $deadline = $started + $limit;
    my $status = 0;
    while (1) {
      my $r = waitpid($pid, WNOHANG);
      if ($r > 0) {
        $status = $?;
        last;
      }
      if ($r == -1) {
        $status = 256;
        last;
      }
      if (time() >= $deadline) {
        my $elapsed = int(time() - $started + 0.5);
        $stop_group->();
        print STDERR "TIMEOUT: $label exceeded ${limit}s limit (stopped after ${elapsed}s)\n";
        exit 124;
      }
      select(undef, undef, undef, 0.05);
    }

    if (WIFEXITED($status)) { exit WEXITSTATUS($status); }
    if (WIFSIGNALED($status)) { exit 128 + WTERMSIG($status); }
    exit 1;
  ' "$limit" "$label" "$@"
}

check() {
  local name=$1
  shift
  local label="$name${*:+ $*}"
  local limit started rc=0
  limit=$(limit_for "$name" "$@")
  started=$SECONDS
  echo "START $label (limit ${limit}s)"
  run_with_limit "$limit" "$label" node "scripts/$name.cjs" "$@" || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "PASS $label ($((SECONDS-started))s)"
  elif [ "$rc" -eq 124 ]; then
    echo "FAIL $label (timed out after $((SECONDS-started))s, limit ${limit}s)" >&2
  else
    echo "FAIL $label (exit $rc after $((SECONDS-started))s)" >&2
  fi
  return "$rc"
}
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
    rules) ALIGN52_CHECK_RUNNER="$self" scripts/ui-check.sh --rules ;;
    type) check type-check ;;
    behavior)
      check earlier-check
      check project-registry-check
      check same-page-service
      ;;
    *) echo "Unknown page lane: $1" >&2; return 2 ;;
  esac
}

# Flush every line live with its lane prefix while also saving a lane log under $out.
stream_lane() {
  local tag=$1 log=$2
  perl -MIO::Handle -e '
    use strict;
    use warnings;
    STDOUT->autoflush(1);
    my ($tag, $log) = @ARGV;
    open my $fh, ">", $log or die "open $log: $!";
    $fh->autoflush(1);
    while (my $line = <STDIN>) {
      my $text = "[$tag] $line";
      print STDOUT $text;
      print $fh $text;
    }
    close $fh;
  ' "$tag" "$log"
}

# Each track runs in order. Invoke a lane in its own strict shell so a failed
# check stops that lane even while the parent collects the other results.
track() {
  local name started result failed=0
  for name in "$@"; do
    started=$SECONDS
    echo "[$name] Starting lane $name"
    if "$self" "$name" 2>&1 | stream_lane "$name" "$out/$name.log"; then
      result=Passed
    else
      result=Failed
      failed=1
    fi
    echo "[$name] $result $name in $((SECONDS-started))s" | tee -a "$out/$name.log"
  done
  return "$failed"
}

status=0
# Run the first lane beside the remaining track.
pair() {
  local first=$1 pid
  shift
  track "$first" & pid=$!
  track "$@" || status=1
  wait "$pid" || status=1
}
alone() {
  track "$1" || status=1
}

case "${1:-}" in
  --check)
    shift
    check "$@"
    exit
    ;;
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
