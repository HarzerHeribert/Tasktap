#!/bin/sh
# The release, both installers and the public links must name the same assets.
set -eu
cd "$(dirname "$0")/.."
for name in Align52_aarch64.dmg Align52_x64-setup.exe SHA256SUMS; do
  for file in .github/workflows/release.yml site/install.sh site/install.ps1 scripts/verify-pages.cjs site/index.html; do
    case "$name:$file" in Align52_x64-setup.exe:site/install.sh | Align52_aarch64.dmg:site/install.ps1 | SHA256SUMS:scripts/verify-pages.cjs | SHA256SUMS:site/index.html) continue ;; esac
    grep -qF "$name" "$file" || { echo "$file does not name $name"; exit 1; }
  done
done
