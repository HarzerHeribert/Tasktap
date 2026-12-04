# Sourced by test.sh and host.sh: which Windows machine a run goes to, and how a job gets there.
# The VM is the default. The tower (--tower) is a person's PC that may be in use: a run there
# takes half the cores at low priority unless --no-polite is given (--polite asks the VM for
# the same). Both keep the same folders: C:\align52\repo.git, checkout and target.
machine=vm polite=''
machine_option() {
  case $1 in
    --vm) machine=vm ;;
    --tower) machine=tower ;;
    --polite) polite=1 ;;
    --no-polite) polite=0 ;;
    *) return 1 ;;
  esac
}

# submit SCRIPT.ps1 COMMIT [name=value ...] [-- arguments...]: pushes the commit to the machine
# and runs the script there with those values as its job.
submit() {
  local script=$1 sha=$2 host remote win_host tower_host win_root win_root_posix
  shift 2
  win_host=${ALIGN52_WIN_HOST:-align52-win}
  tower_host=${ALIGN52_TOWER_HOST:-align52-tower}
  win_root=${ALIGN52_WIN_ROOT:-'C:\align52'}
  win_root_posix=${win_root//\\//}
  if [[ $machine == tower ]]; then
    host=$tower_host remote="${tower_host}:${win_root_posix}/repo.git"
    : "${polite:=1}"
  else
    host=$win_host
    if [[ -n ${ALIGN52_WIN_REMOTE:-} ]]; then
      remote=$ALIGN52_WIN_REMOTE
    elif [[ -n ${ALIGN52_WIN_HOST:-} || -n ${ALIGN52_WIN_ROOT:-} ]]; then
      remote="${win_host}:${win_root_posix}/repo.git"
    else
      remote=winvm
    fi
    : "${polite:=0}"
    "$here/up.sh"
  fi
  # Immutable refs let several worktrees submit jobs without racing on a branch.
  git push --no-follow-tags "$remote" "$sha:refs/align52/tests/$sha"
  python3 - "$script" "commit=$sha" "polite=$polite" "root=$win_root" "$@" <<'PY' | ssh -T -o BatchMode=yes "$host" '$j = [Console]::In.ReadToEnd() | ConvertFrom-Json; & ([scriptblock]::Create($j.script)) $j; exit $LASTEXITCODE'
import json, pathlib, sys
script, *rest = sys.argv[1:]
cut = rest.index('--') if '--' in rest else len(rest)
job = dict(pair.split('=', 1) for pair in rest[:cut])
job = {k: int(v) if v.isdigit() and k != 'commit' else v for k, v in job.items()}
script = pathlib.Path(script)
text = script.with_name('checkout.ps1').read_text() + script.read_text()
print(json.dumps(dict(job, script=text, args=rest[cut + 1:])))
PY
}
