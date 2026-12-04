//! `tasktap`: one binary, several roles (design §4). The program's name
//! names a shim; otherwise the first argument names the role.

use std::ffi::OsString;
use std::io::{self, Write};
use std::path::PathBuf;
use std::process::ExitCode;
use tasktap_core::roles::{self, shim};
use tasktap_core::serve::{self, Options};

const COMMAND_HELP: &[(&str, &str)] = &[
    ("project", "tasktap project --help"),
    ("package", "tasktap package --help"),
    ("message", "tasktap message --help"),
    (
        "ask",
        "tasktap ask [--request <key>] [--detail <text>] [--choice <answer> ... | --text] [prompt ...]\nWithout a prompt, the first line of standard input supplies the question and the remaining lines supply details.",
    ),
    ("preview", "tasktap preview <file or local web address>"),
    (
        "event",
        "tasktap event <kind> [text] [--id <id>] [--turn <number>] [--subagent]\nKinds: ready, turn_started, activity, question, continued, turn_finished, turn_failed, turn_interrupted, exited.\nA question also accepts --request <key>, --detail <text>, repeated --choice <answer> or --text.",
    ),
    (
        "hook",
        "tasktap hook <agent> [argument ...]\nThe hook reads the agent’s payload from standard input.",
    ),
    ("serve", "tasktap serve --data <folder>"),
    (
        "move-data",
        "tasktap move-data --from <folder> --data <folder>",
    ),
    ("--version", "tasktap --version"),
];

fn main() -> ExitCode {
    let mut args = std::env::args_os();
    let program = args.next();
    #[cfg(feature = "fixtures")]
    if program.as_deref().is_some_and(roles::fixture::named) {
        return roles::fixture::run(args.collect());
    }
    // A shim is this file named `claude`, `codex`, …
    if let Some(rules) = program.as_deref().and_then(shim::named) {
        return shim::run(rules, args.collect());
    }
    let role = args.next();
    let role = role.as_deref().and_then(|word| word.to_str());
    let mut args = args.peekable();
    if matches!(role, Some("--version" | "-V")) && args.len() == 0 {
        println!("{}", env!("TASKTAP_APP_VERSION"));
        return ExitCode::SUCCESS;
    }
    if matches!(role, Some("--help" | "-h")) && args.len() == 0 {
        for (_, help) in COMMAND_HELP {
            println!("{}", help.lines().next().unwrap_or(help));
        }
        return ExitCode::SUCCESS;
    }
    // Project, package and message print their own subcommand help.
    if !matches!(role, Some("project" | "package" | "message"))
        && args.len() == 1
        && args.peek().is_some_and(|arg| arg == "--help")
        && let Some((_, help)) = COMMAND_HELP.iter().find(|(name, _)| Some(*name) == role)
    {
        println!("{help}");
        return ExitCode::SUCCESS;
    }
    let result = match role {
        #[cfg(unix)]
        Some("terminal-owner") => return tasktap_core::terminal_owner::run(args),
        Some("serve") => serve(args),
        Some("review-driver") => return roles::review_driver(args),
        #[cfg(feature = "fixtures")]
        Some("fixture-terminal") => tasktap_core::fixture_terminal(args),
        Some("event") => return roles::event(args.collect()),
        Some("hook") => return roles::hook(args.collect()),
        Some("ask") => return roles::ask(args.collect()),
        Some(role @ ("message" | "package")) => return roles::message::run(role, args.collect()),
        Some("project") => return roles::project::run(args.collect()),
        Some("preview") => return roles::preview(args.collect()),
        Some("move-data") => return move_data(args),
        #[cfg(feature = "fixtures")]
        Some("fixture-agent") => return roles::fixture::run(args.collect()),
        _ => {
            let _ = writeln!(
                io::stderr(),
                "tasktap: run tasktap --help for the command list."
            );
            return ExitCode::from(roles::USAGE);
        }
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(why) => {
            // `client::start` reports the first line of this.
            let _ = writeln!(io::stderr(), "tasktap: {why}");
            ExitCode::FAILURE
        }
    }
}

/// `serve --data <folder>`; with the test fixtures also `--idle-ms <ms>`,
/// `--hello-ms <ms>`, `--check-ms <ms>` (each folder check, search for a
/// launch's program and history write waits that long first),
/// `--second-ms <ms>` (how long a second of a dictation's deadline and of
/// a web call's limit lasts),
/// `--fixture-token <64 hex digits>` and `--detect` (detect the fixture
/// agents as it starts, as a normal build detects every agent).
fn serve(mut args: impl Iterator<Item = OsString>) -> Result<(), String> {
    let mut data = None;
    let mut locked = false;
    #[cfg_attr(not(feature = "fixtures"), allow(unused_mut))]
    let mut idle = serve::IDLE;
    #[cfg_attr(not(feature = "fixtures"), allow(unused_mut))]
    let mut hello = serve::HELLO;
    #[cfg(feature = "fixtures")]
    let mut token = None;
    #[cfg(feature = "fixtures")]
    let mut check = std::time::Duration::ZERO;
    #[cfg(feature = "fixtures")]
    let mut second = std::time::Duration::from_secs(1);
    #[cfg_attr(not(feature = "fixtures"), allow(unused_mut))]
    let mut detect = !cfg!(feature = "fixtures");
    while let Some(flag) = args.next() {
        let mut value = || {
            args.next()
                .ok_or(format!("{} needs a value", flag.display()))
        };
        match flag.to_str() {
            Some("--data") => data = Some(PathBuf::from(value()?)),
            // Only `client::admit` passes it: it holds `start.lock` for this core.
            Some("--locked") => locked = true,
            #[cfg(feature = "fixtures")]
            Some("--idle-ms") => idle = ms(value()?)?,
            #[cfg(feature = "fixtures")]
            Some("--hello-ms") => hello = ms(value()?)?,
            #[cfg(feature = "fixtures")]
            Some("--check-ms") => check = ms(value()?)?,
            #[cfg(feature = "fixtures")]
            Some("--second-ms") => second = ms(value()?)?,
            #[cfg(feature = "fixtures")]
            Some("--detect") => detect = true,
            #[cfg(feature = "fixtures")]
            Some("--fixture-token") => {
                let hex = value()?.into_string().unwrap_or_default();
                token = Some(serde_json::from_value(hex.into()).map_err(|e| e.to_string())?);
            }
            _ => return Err(format!("unknown argument {}", flag.display())),
        }
    }
    let data = data.ok_or("serve needs --data <folder>; there is no default")?;
    let opts = Options {
        data,
        idle,
        hello,
        locked,
        #[cfg(feature = "fixtures")]
        token,
        #[cfg(feature = "fixtures")]
        check,
        #[cfg(feature = "fixtures")]
        second,
        detect,
    };
    serve::run(opts).map_err(|e| e.to_string())
}

/// `move-data --from <folder> --data <folder>`: moves a data folder whole
/// (`relocate`) and prints what it did as one line of JSON. Exits 77 when a
/// core runs in the folder or is starting there, having changed nothing.
fn move_data(mut args: impl Iterator<Item = OsString>) -> ExitCode {
    let (mut from, mut to, mut bad) = (None, None, false);
    while let Some(flag) = args.next() {
        match (flag.to_str(), args.next()) {
            (Some("--from"), Some(v)) => from = Some(PathBuf::from(v)),
            (Some("--data"), Some(v)) => to = Some(PathBuf::from(v)),
            _ => bad = true,
        }
    }
    let (Some(from), Some(to), false) = (from, to, bad) else {
        let _ = writeln!(
            io::stderr(),
            "Usage: tasktap move-data --from <folder> --data <folder>"
        );
        return ExitCode::from(roles::USAGE);
    };
    match tasktap_core::relocate::run(&from, &to) {
        Ok(moved) => {
            let _ = writeln!(
                io::stdout(),
                "{}",
                serde_json::to_string(&moved).unwrap_or_default()
            );
            ExitCode::SUCCESS
        }
        Err(tasktap_core::relocate::Refused::Running) => {
            let _ = writeln!(io::stderr(), "tasktap: a core runs in {}", from.display());
            ExitCode::from(roles::REFUSED)
        }
        Err(tasktap_core::relocate::Refused::Failed(why)) => {
            let _ = writeln!(io::stderr(), "tasktap: {why}");
            ExitCode::from(roles::FAILED)
        }
    }
}

/// A delay given in milliseconds.
#[cfg(feature = "fixtures")]
fn ms(value: OsString) -> Result<std::time::Duration, String> {
    let ms = value.to_str().and_then(|ms| ms.parse().ok());
    let ms = ms.ok_or("a delay is given in milliseconds")?;
    Ok(std::time::Duration::from_millis(ms))
}
