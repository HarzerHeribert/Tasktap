//! Shell startup integration for Tasktap shell terminals (Unix).
//!
//! System profiles (such as macOS `/etc/zprofile` running `path_helper`) and a
//! person's own shell profiles (`.zprofile`, `.zshrc`, `.bash_profile`,
//! `.bashrc`, `config.fish`) routinely prepend directories to `PATH` after
//! Tasktap sets it, pushing `<data>/shims` behind the real agent binaries.
//!
//! These small startup wrappers live inside `<data>/shell/` — never in the
//! person's home directory — so Tasktap shells restore `<data>/shims` to the
//! front of `PATH` after profile/rc files finish and before each prompt, while
//! shells outside Tasktap are untouched.

use std::ffi::OsString;
use std::io;
use std::path::{Path, PathBuf};

const SHELL_DIR: &str = "shell";

const ZSH_ENV: &str = r#"__tt_zdotdir=$ZDOTDIR
if [[ -n ${TASKTAP_ZDOTDIR+x} ]]; then
  ZDOTDIR=$TASKTAP_ZDOTDIR
else
  unset ZDOTDIR
fi
unset TASKTAP_ZDOTDIR
__tt_user_zdotdir=${ZDOTDIR:-$HOME}
if [[ -r "$__tt_user_zdotdir/.zshenv" ]]; then
  source "$__tt_user_zdotdir/.zshenv"
fi
if [[ -n ${ZDOTDIR+x} ]]; then
  __tt_saved_zdotdir=$ZDOTDIR
  __tt_had_zdotdir=1
else
  unset __tt_saved_zdotdir
  __tt_had_zdotdir=0
fi
if [[ -o interactive ]]; then
  ZDOTDIR=$__tt_zdotdir
else
  unset __tt_zdotdir __tt_user_zdotdir __tt_saved_zdotdir __tt_had_zdotdir
fi
"#;

const ZSH_PROFILE: &str = r#"if [[ ${__tt_had_zdotdir:-0} == 1 ]]; then
  ZDOTDIR=${__tt_saved_zdotdir:-}
else
  unset ZDOTDIR
fi
__tt_user_zdotdir=${ZDOTDIR:-$HOME}
if [[ -r "$__tt_user_zdotdir/.zprofile" ]]; then
  source "$__tt_user_zdotdir/.zprofile"
fi
if [[ -n ${ZDOTDIR+x} ]]; then
  __tt_saved_zdotdir=$ZDOTDIR
  __tt_had_zdotdir=1
else
  unset __tt_saved_zdotdir
  __tt_had_zdotdir=0
fi
ZDOTDIR=${__tt_zdotdir:-}
"#;

const ZSH_RC: &str = r#"__tasktap_shims_first() {
  emulate -L zsh
  [[ -n ${TASKTAP_SHIMS:-} && -d $TASKTAP_SHIMS ]] || return 0
  if [[ ${path[1]:-} != "$TASKTAP_SHIMS" ]]; then
    local -a __tt_rest
    local __tt_dir
    for __tt_dir in "${path[@]}"; do
      [[ -n $__tt_dir && $__tt_dir != "$TASKTAP_SHIMS" ]] && __tt_rest+=("$__tt_dir")
    done
    path=("$TASKTAP_SHIMS" "${__tt_rest[@]}")
    export PATH
  fi
}
__tasktap_register_shims() {
  emulate -L zsh
  __tasktap_shims_first
  typeset -ga precmd_functions
  if (( ${precmd_functions[(Ie)__tasktap_shims_first]} == 0 )); then
    precmd_functions+=(__tasktap_shims_first)
  fi
}
if [[ ${__tt_had_zdotdir:-0} == 1 ]]; then
  ZDOTDIR=${__tt_saved_zdotdir:-}
else
  unset ZDOTDIR
fi
__tt_user_zdotdir=${ZDOTDIR:-$HOME}
if [[ "${HISTFILE:-}" == "${__tt_zdotdir:-}/.zsh_history" ]]; then
  HISTFILE="$__tt_user_zdotdir/.zsh_history"
fi
if [[ -r "$__tt_user_zdotdir/.zshrc" ]]; then
  source "$__tt_user_zdotdir/.zshrc"
fi
if [[ -o login ]]; then
  __tasktap_shims_first
  if [[ -n ${ZDOTDIR+x} ]]; then
    __tt_saved_zdotdir=$ZDOTDIR
    __tt_had_zdotdir=1
  else
    unset __tt_saved_zdotdir
    __tt_had_zdotdir=0
  fi
  ZDOTDIR=${__tt_zdotdir:-}
else
  __tasktap_register_shims
  unset __tt_zdotdir __tt_user_zdotdir __tt_saved_zdotdir __tt_had_zdotdir
fi
"#;

const ZSH_LOGIN: &str = r#"if [[ ${__tt_had_zdotdir:-0} == 1 ]]; then
  ZDOTDIR=${__tt_saved_zdotdir:-}
else
  unset ZDOTDIR
fi
__tt_user_zdotdir=${ZDOTDIR:-$HOME}
if [[ -r "$__tt_user_zdotdir/.zlogin" ]]; then
  source "$__tt_user_zdotdir/.zlogin"
fi
if typeset -f __tasktap_register_shims >/dev/null 2>&1; then
  __tasktap_register_shims
fi
unset __tt_zdotdir __tt_user_zdotdir __tt_saved_zdotdir __tt_had_zdotdir
"#;

const BASH_INIT: &str = r#"__tasktap_shims_first() {
  local __tt_rc=$?
  if [ -n "${TASKTAP_SHIMS:-}" ] && [ -d "$TASKTAP_SHIMS" ]; then
    case "$PATH:" in
      "$TASKTAP_SHIMS:"*) ;;
      *)
        local __tt_rest="$PATH:" __tt_new="$TASKTAP_SHIMS" __tt_dir
        while [ -n "$__tt_rest" ]; do
          __tt_dir=${__tt_rest%%:*}
          __tt_rest=${__tt_rest#*:}
          if [ -n "$__tt_dir" ] && [ "$__tt_dir" != "$TASKTAP_SHIMS" ]; then
            __tt_new="$__tt_new:$__tt_dir"
          fi
        done
        PATH="$__tt_new"
        export PATH
        hash -r 2>/dev/null || true
        ;;
    esac
  fi
  return $__tt_rc
}
if [ "${TASKTAP_BASH_LOGIN:-0}" = "1" ]; then
  unset TASKTAP_BASH_LOGIN
  if [ -r /etc/profile ]; then
    . /etc/profile
  fi
  if [ -r "$HOME/.bash_profile" ]; then
    . "$HOME/.bash_profile"
  elif [ -r "$HOME/.bash_login" ]; then
    . "$HOME/.bash_login"
  elif [ -r "$HOME/.profile" ]; then
    . "$HOME/.profile"
  fi
else
  unset TASKTAP_BASH_LOGIN
  if [ -r /etc/bash.bashrc ]; then
    . /etc/bash.bashrc
  elif [ -r /etc/bashrc ]; then
    . /etc/bashrc
  fi
  if [ -r "$HOME/.bashrc" ]; then
    . "$HOME/.bashrc"
  fi
fi
__tasktap_shims_first
if [[ "$(declare -p PROMPT_COMMAND 2>/dev/null)" == "declare -a "* ]]; then
  PROMPT_COMMAND+=(__tasktap_shims_first)
elif [ -n "${PROMPT_COMMAND:-}" ]; then
  PROMPT_COMMAND="${PROMPT_COMMAND%;}; __tasktap_shims_first"
else
  PROMPT_COMMAND="__tasktap_shims_first"
fi
"#;

const FISH_INIT: &str = r#"function __tasktap_shims_first --on-event fish_prompt
    if set -q TASKTAP_SHIMS; and test -d "$TASKTAP_SHIMS"
        if test (count $PATH) -eq 0; or test "$PATH[1]" != "$TASKTAP_SHIMS"
            set -l rest
            for dir in $PATH
                if test "$dir" != "$TASKTAP_SHIMS"
                    set rest $rest $dir
                end
            end
            set -gx PATH "$TASKTAP_SHIMS" $rest
        end
    end
end
__tasktap_shims_first
"#;

const SH_INIT: &str = r#"if [ -n "${TASKTAP_ORIG_ENV:-}" ] && [ -r "$TASKTAP_ORIG_ENV" ]; then
  . "$TASKTAP_ORIG_ENV"
fi
if [ -n "${TASKTAP_ORIG_ENV+x}" ]; then
  ENV=$TASKTAP_ORIG_ENV
  export ENV
else
  unset ENV
fi
unset TASKTAP_ORIG_ENV
if [ -n "${TASKTAP_SHIMS:-}" ] && [ -d "$TASKTAP_SHIMS" ]; then
  case "$PATH:" in
    "$TASKTAP_SHIMS:"*) ;;
    *)
      __tt_rest="$PATH:"
      __tt_new="$TASKTAP_SHIMS"
      while [ -n "$__tt_rest" ]; do
        __tt_dir=${__tt_rest%%:*}
        __tt_rest=${__tt_rest#*:}
        if [ -n "$__tt_dir" ] && [ "$__tt_dir" != "$TASKTAP_SHIMS" ]; then
          __tt_new="$__tt_new:$__tt_dir"
        fi
      done
      PATH="$__tt_new"
      export PATH
      unset __tt_rest __tt_new __tt_dir
      hash -r 2>/dev/null || true
      ;;
  esac
fi
"#;

/// Writes the startup scripts for `shell` into `<data>/shell/` and returns the
/// extra environment variables that wire them into a Tasktap shell terminal.
pub fn env(data: &Path, shims: &Path, shell: &str) -> Vec<(String, OsString)> {
    let mut vars = vec![("TASKTAP_SHIMS".into(), shims.into())];
    let base = shell.rsplit('/').next().unwrap_or(shell);
    let root = data.join(SHELL_DIR);
    match base {
        "zsh" => {
            let dir = root.join("zsh");
            let ok = write(&dir.join(".zshenv"), ZSH_ENV).is_ok()
                && write(&dir.join(".zprofile"), ZSH_PROFILE).is_ok()
                && write(&dir.join(".zshrc"), ZSH_RC).is_ok()
                && write(&dir.join(".zlogin"), ZSH_LOGIN).is_ok();
            if ok {
                if let Some(orig) = std::env::var_os("ZDOTDIR").filter(|v| !v.is_empty()) {
                    vars.push(("TASKTAP_ZDOTDIR".into(), orig));
                }
                vars.push(("ZDOTDIR".into(), dir.into()));
            }
        }
        "bash" => {
            let file = root.join("bash").join("init.bash");
            if write(&file, BASH_INIT).is_ok() {
                vars.push(("TASKTAP_SHELL_INIT".into(), file.into()));
                if cfg!(target_os = "macos") {
                    vars.push(("TASKTAP_BASH_LOGIN".into(), "1".into()));
                }
            }
        }
        "fish" => {
            let file = root.join("fish").join("init.fish");
            if write(&file, FISH_INIT).is_ok() {
                vars.push(("TASKTAP_SHELL_INIT".into(), file.into()));
            }
        }
        "sh" | "dash" | "ksh" | "mksh" => {
            let file = root.join("sh").join("init.sh");
            if write(&file, SH_INIT).is_ok() {
                if let Some(orig) = std::env::var_os("ENV").filter(|v| !v.is_empty()) {
                    vars.push(("TASKTAP_ORIG_ENV".into(), orig));
                }
                vars.push(("ENV".into(), file.into()));
            }
        }
        _ => {}
    }
    vars
}

fn write(path: &Path, content: &str) -> io::Result<PathBuf> {
    if std::fs::read_to_string(path).ok().as_deref() == Some(content) {
        return Ok(path.to_path_buf());
    }
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension(format!("tmp.{}", std::process::id()));
    std::fs::write(&tmp, content)?;
    if let Err(e) = std::fs::rename(&tmp, path) {
        let _ = std::fs::remove_file(&tmp);
        return Err(e);
    }
    Ok(path.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_writes_only_under_data_folder_for_each_supported_shell() {
        let dir = std::env::temp_dir().join(format!("tt-shinit-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let shims = dir.join("shims");

        let zsh = env(&dir, &shims, "/bin/zsh");
        assert!(
            zsh.iter()
                .any(|(k, v)| k == "TASKTAP_SHIMS" && v == shims.as_os_str())
        );
        assert!(
            zsh.iter()
                .any(|(k, v)| k == "ZDOTDIR" && v == dir.join("shell/zsh").as_os_str())
        );
        for file in [".zshenv", ".zprofile", ".zshrc", ".zlogin"] {
            assert!(dir.join("shell/zsh").join(file).is_file(), "{file}");
        }

        let bash = env(&dir, &shims, "/opt/homebrew/bin/bash");
        assert!(bash.iter().any(|(k, v)| {
            k == "TASKTAP_SHELL_INIT" && v == dir.join("shell/bash/init.bash").as_os_str()
        }));
        assert!(dir.join("shell/bash/init.bash").is_file());

        let fish = env(&dir, &shims, "/opt/homebrew/bin/fish");
        assert!(fish.iter().any(|(k, v)| {
            k == "TASKTAP_SHELL_INIT" && v == dir.join("shell/fish/init.fish").as_os_str()
        }));
        assert!(dir.join("shell/fish/init.fish").is_file());

        let sh = env(&dir, &shims, "/bin/sh");
        assert!(
            sh.iter()
                .any(|(k, v)| k == "ENV" && v == dir.join("shell/sh/init.sh").as_os_str())
        );
        assert!(dir.join("shell/sh/init.sh").is_file());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
