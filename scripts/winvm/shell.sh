#!/bin/bash
set -eu
"$(dirname "$0")/up.sh"
win_host=${ALIGN52_WIN_HOST:-align52-win}
win_root=${ALIGN52_WIN_ROOT:-'C:\align52'}
exec ssh -t "$win_host" "
  \$ErrorActionPreference = 'Stop'
  \$lock = [IO.File]::Open('$win_root\checkout.lock', 'OpenOrCreate', 'ReadWrite', 'None')
  try { pwsh -NoLogo -WorkingDirectory '$win_root\checkout' } finally { \$lock.Dispose() }
"
