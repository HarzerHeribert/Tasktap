//! `host.open`: what a page may have the system open, and nothing else. The rule is here, not in
//! the page, which only passes on what a terminal printed:
//!
//! - a web address, `http` or `https`: in the default browser;
//! - something that exists inside a folder the person opened in Tasktap, or inside a copy of one
//!   that Tasktap made for a run, after every link on the way to it is followed: a file of text
//!   in the default text editor (on Windows in Notepad, which every Windows has and which runs
//!   nothing); anything else, any folder, and anything with `reveal`, shown in Finder (on Windows
//!   in File Explorer, selected).
//!
//! Everything else is refused in a sentence. Nothing is ever run: a file is opened as text or
//! shown, never handed to the application that would launch it.
//!
//! What a web address is, which whole path a target names and whether that is inside a folder the
//! person opened are the protocol crate's rules (`rules.rs`), the same ones the core applies to what
//! it reads and shows beside a terminal (design §12).
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};
use tasktap_proto::{inside, web, whole, Web};

#[derive(Debug, PartialEq)]
pub enum Target {
    Web(String),
    Text(PathBuf),
    Show(PathBuf),
}

/// What `target` is under the rule above. A path is taken from `cwd` unless it is whole, and
/// from `home` when it begins with `~/`.
pub fn target(
    target: &str,
    cwd: Option<&str>,
    reveal: bool,
    roots: &[PathBuf],
    home: Option<&Path>,
) -> Result<Target, String> {
    match web(target) {
        Web::Local | Web::Remote => return Ok(Target::Web(target.to_owned())),
        Web::Broken => return Err(format!("Tasktap could not open the address {target}.")),
        Web::No => {}
    }
    if target.is_empty() || target.contains("://") || target.chars().any(char::is_control) {
        return Err(format!("Tasktap could not open {target} as a project file or web address."));
    }
    let asked = whole(target, cwd, home)
        .ok_or_else(|| format!("{target} is not a whole path, and its terminal's folder is not known"))?;
    let found = inside(&asked, roots).map_err(|why| why.sentence(&asked))?;
    Ok(if reveal || found.is_dir() || !text(&found) { Target::Show(found) } else { Target::Text(found) })
}

/// Whether a file reads as text: its first 8 KiB hold no zero byte and are UTF-8.
fn text(file: &Path) -> bool {
    let mut head = Vec::new();
    let read = std::fs::File::open(file).and_then(|f| f.take(8 << 10).read_to_end(&mut head));
    read.is_ok() && !head.contains(&0) && std::str::from_utf8(&head).map_or_else(|e| e.error_len().is_none(), |_| true)
}

/// The call. With `probe` nothing is opened: the reply is what would be, or nothing. Otherwise the
/// reply is what was opened, and a refusal is the error. `quiet`: a check runs the app, so
/// without an opener of the check's own (`TASKTAP_OPEN`) nothing leaves it.
pub fn open(args: &Value, roots: &[PathBuf], quiet: bool) -> Result<Value, tasktap_proto::Error> {
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from);
    let (probe, reveal) = (args["probe"].as_bool() == Some(true), args["reveal"].as_bool() == Some(true));
    let found =
        target(args["target"].as_str().unwrap_or_default(), args["cwd"].as_str(), reveal, roots, home.as_deref());
    let found = match (found, probe) {
        (Err(_), true) => return Ok(Value::Null),
        (found, _) => found?,
    };
    let (flag, what) = match &found {
        Target::Web(address) => ("-u", address.clone()),
        Target::Text(path) => ("-t", path.display().to_string()),
        Target::Show(path) => ("-R", path.display().to_string()),
    };
    let opener = std::env::var_os("TASKTAP_OPEN");
    if !probe && (opener.is_some() || !quiet) {
        let mut command = match opener {
            Some(opener) => {
                let mut command = std::process::Command::new(opener);
                command.args([flag, &what]);
                command
            }
            None => system(&found),
        };
        launch(&mut command, &what)?;
    }
    Ok(json!(what))
}

fn launch(command: &mut std::process::Command, what: &str) -> Result<(), tasktap_proto::Error> {
    let mut child = command.spawn().map_err(|e| tasktap_proto::Error {
        code: tasktap_proto::Code::Failed,
        message: format!("The system could not open {what}."),
        details: Some(e.to_string()),
    })?;
    std::thread::spawn(move || drop(child.wait()));
    Ok(())
}

/// The system's own way to open each: `open` on a Mac.
#[cfg(not(windows))]
fn system(found: &Target) -> std::process::Command {
    let mut command = std::process::Command::new("/usr/bin/open");
    match found {
        Target::Web(address) => command.args(["-u", address]),
        Target::Text(path) => command.arg("-t").arg(path),
        Target::Show(path) => command.arg("-R").arg(path),
    };
    command
}

/// On Windows, each by a program of the system's own that is given the target and runs nothing of it: a web
/// address by the handler of web addresses, which is the default browser; a file of text by Notepad; anything
/// shown by File Explorer, with it selected. Never the shell's "open", which would run a script or a program.
#[cfg(windows)]
fn system(found: &Target) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    match found {
        Target::Web(address) => {
            let mut command = std::process::Command::new("rundll32.exe");
            command.args(["url.dll,FileProtocolHandler", address]);
            command
        }
        Target::Text(path) => {
            let mut command = std::process::Command::new("notepad.exe");
            command.arg(path);
            command
        }
        Target::Show(path) => {
            let mut command = std::process::Command::new("explorer.exe");
            // Explorer reads its own line: the path in quotes after the comma. A path of Windows holds no quote.
            command.raw_arg(format!("/select,\"{}\"", path.display()));
            command
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn folders() -> (PathBuf, PathBuf, PathBuf) {
        let base = tasktap_test_folder::root().join(format!(
            "tasktap-open-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = fs::remove_dir_all(&base);
        let (project, outside) = (base.join("project"), base.join("outside"));
        fs::create_dir_all(project.join("src")).unwrap();
        fs::create_dir_all(&outside).unwrap();
        fs::write(project.join("src/timer.css"), ".timer { }\n").unwrap();
        fs::write(project.join("logo.png"), [0x89, b'P', b'N', b'G', 0, 0, 0]).unwrap();
        fs::write(outside.join("secret.txt"), "no").unwrap();
        (base, project.canonicalize().unwrap(), outside)
    }

    #[test]
    fn a_missing_opener_names_the_target_and_keeps_the_os_error_in_details() {
        let (base, _, _) = folders();
        let mut opener = std::process::Command::new(base.join("missing-opener"));
        let err = launch(&mut opener, "timer.css").unwrap_err();
        assert_eq!(err.message, "The system could not open timer.css.");
        assert!(err.details.is_some_and(|d| !d.is_empty()));
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn a_web_address_is_http_or_https_and_whole() {
        let web = |t: &str| target(t, None, false, &[], None);
        assert_eq!(web("https://example.com/a?b=1#c"), Ok(Target::Web("https://example.com/a?b=1#c".into())));
        assert_eq!(web("HTTP://example.com"), Ok(Target::Web("HTTP://example.com".into())));
        for no in [
            "https://",
            "https:///etc/passwd",
            "https://exa mple.com",
            "https://example.com/\n",
            "file:///etc/passwd",
            "ftp://example.com",
            "javascript:alert(1)",
            "x-apple.systempreferences://",
            "",
        ] {
            assert!(web(no).is_err(), "{no}");
        }
    }

    #[test]
    fn a_path_must_exist_inside_a_folder_the_person_opened() {
        let (base, project, outside) = folders();
        let roots = [project.clone()];
        let at = |t: &str, cwd: Option<&str>, reveal: bool| target(t, cwd, reveal, &roots, Some(&base));
        let css = project.join("src/timer.css");
        // Whole, from the terminal's folder, from the home folder, and through `..` that stays inside.
        assert_eq!(at(css.to_str().unwrap(), None, false), Ok(Target::Text(css.clone())));
        assert_eq!(at("src/timer.css", project.to_str(), false), Ok(Target::Text(css.clone())));
        assert_eq!(at("./src/../src/timer.css", project.to_str(), false), Ok(Target::Text(css.clone())));
        assert_eq!(at("~/project/src/timer.css", None, false), Ok(Target::Text(css.clone())));
        // Shown in Finder: on request, a folder, and a file that is not text.
        assert_eq!(at("src/timer.css", project.to_str(), true), Ok(Target::Show(css)));
        assert_eq!(at("src", project.to_str(), false), Ok(Target::Show(project.join("src"))));
        assert_eq!(at("logo.png", project.to_str(), false), Ok(Target::Show(project.join("logo.png"))));
        // Refused: what does not exist, what is outside, by name or through `..`, and a path with no folder to start from.
        assert!(at("src/missing.css", project.to_str(), false).unwrap_err().ends_with("does not exist"));
        assert!(at(outside.join("secret.txt").to_str().unwrap(), None, false)
            .unwrap_err()
            .contains("outside the folders"));
        assert!(at("../outside/secret.txt", project.to_str(), false).unwrap_err().contains("outside the folders"));
        assert!(at("/etc/hosts", None, false).is_err());
        assert!(at("src/timer.css", None, false).is_err());
        assert!(at("src/timer.css", Some("project"), false).is_err());
        // A link inside the folder that leads out of it is followed first, and so refused.
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(outside.join("secret.txt"), project.join("link.txt")).unwrap();
            assert!(at("link.txt", project.to_str(), false).unwrap_err().contains("outside the folders"));
        }
        // With no folder opened nothing on disk is.
        assert!(target("src/timer.css", project.to_str(), false, &[], None).is_err());
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn a_probe_opens_nothing_and_a_refusal_is_said() {
        let (base, project, _) = folders();
        let roots = [project.clone()];
        let ask = |v: Value| open(&v, &roots, true);
        assert_eq!(
            ask(json!({"target": "src/timer.css", "cwd": project, "probe": true})),
            Ok(json!(project.join("src/timer.css")))
        );
        assert_eq!(ask(json!({"target": "src/none.css", "cwd": project, "probe": true})), Ok(Value::Null));
        assert_eq!(ask(json!({"target": "file:///etc/passwd", "probe": true})), Ok(Value::Null));
        assert!(ask(json!({"target": "/etc/passwd"})).is_err());
        let _ = fs::remove_dir_all(base);
    }
}
