#!/bin/sh
# Only registry crates are reusable. In particular Tauri embeds this checkout's UI
# through a procedural macro, whose filesystem reads are invisible to rustc dep-info.
for arg do
  case "$arg" in
    */registry/src/*/*.rs) exec sccache "$@" ;;
  esac
done
exec "$@"
