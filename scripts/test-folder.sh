# Each shell check owns one private root. Use the child for app copies so Spotlight
# skips them. Install the exit handler before any fixture program or copy is made.
fixture_folder() {
  fixture_parent=${TMPDIR:-/tmp}
  # Some checks nest sockets below their project. Keep their absolute paths short on the Mac.
  if [ "$(uname -s)" = Darwin ]; then fixture_parent=/private/tmp; fi
  fixture_root=$(mktemp -d "$fixture_parent/${1}.XXXXXX") || exit 1
  fixture_root=$(cd "$fixture_root" && pwd -P)
  fixture_tmp="$fixture_root/test.noindex"
  fixture_end() {
    fixture_status=$?
    trap - EXIT
    trap '' HUP INT TERM
    if command -v fixture_stop >/dev/null; then fixture_stop || :; fi
    rm -rf "$fixture_root" || exit 1
    exit "$fixture_status"
  }
  trap fixture_end EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  mkdir "$fixture_tmp"
}
