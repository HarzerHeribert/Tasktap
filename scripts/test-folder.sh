# Each shell check owns one private root. Use the child for app copies so Spotlight
# skips them. Install the exit handler before any fixture program or copy is made.
fixture_folder() {
  fixture_parent=${TMPDIR:-/tmp}
  # Some checks nest sockets below their project. Keep their absolute paths short on the Mac.
  if [ -n "${2:-}" ]; then fixture_parent=$2
  elif [ "$(uname -s)" = Darwin ]; then fixture_parent=/private/tmp
  fi
  case "$1" in
    tasktap-*|ttup) fixture_name=$1 ;;
    *) fixture_name=ttup.$1 ;;
  esac
  fixture_root=$(mktemp -d "$fixture_parent/$fixture_name.XXXXXX") || exit 1
  fixture_root=$(cd "$fixture_root" && pwd -P)
  fixture_tmp="$fixture_root/test.noindex"
  fixture_end() {
    fixture_status=$?
    trap - EXIT
    trap '' HUP INT TERM
    if command -v fixture_stop >/dev/null; then fixture_stop || :; fi
    if ! rm -rf "$fixture_root" 2>/dev/null; then
      # An interrupted refusal test can leave a board directory read-only.
      # Change only directories under this root. Never follow a fixture link.
      find "$fixture_root" -type d -exec chmod u+rwx {} \; || exit 1
      rm -rf "$fixture_root" || exit 1
    fi
    exit "$fixture_status"
  }
  trap fixture_end EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  mkdir "$fixture_tmp"
}
