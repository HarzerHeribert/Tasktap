# Sourced by the Fusion lifecycle scripts.
vmrun="$(dirname "$0")/vmrun.py"
vmx=${ALIGN52_VMX:-"$HOME/Virtual Machines.localized/align52-win.vmwarevm/align52-win.vmx"}
win_host=${ALIGN52_WIN_HOST:-align52-win}
tower_host=${ALIGN52_TOWER_HOST:-align52-tower}
win_root=${ALIGN52_WIN_ROOT:-"C:\\align52"}
win_root_posix=${win_root//\\//}
running() {
  local list
  list=$("$vmrun" list) || return 2
  grep -Fxq "$vmx" <<< "$list"
}
