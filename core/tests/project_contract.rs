//! Package 0 (“The contract”): the real CLI and socket speak the same
//! contract that the checked-in samples give the parallel workers.

mod common;

use align52_proto::{Auth, Code, Outcome, Secret, VERSION, Versions};
use common::{Core, EXE, Folder, raw};
use serde_json::json;
use std::process::Command;

#[test]
fn command_help_works_without_a_project_or_session() {
    let folder = Folder::new("tt-command-help");
    for (command, expected) in [
        (
            "",
            vec!["align52 package", "align52 message", "align52 project"],
        ),
        ("ask", vec!["--choice", "--text", "standard input"]),
        ("event", vec!["--turn", "turn_finished", "--request"]),
        ("hook", vec!["<agent>", "standard input"]),
        ("preview", vec!["<file", "local"]),
        ("serve", vec!["--data"]),
        ("move-data", vec!["--from", "--data"]),
        ("package report", vec!["standard input", "matches_picture"]),
        (
            "project show",
            vec!["align52 project show <file>", "--says"],
        ),
        ("project step", vec!["[--after <step>]"]),
        (
            "project challenge",
            vec![
                "challenge finish",
                "challenge finding",
                "A point says what would go wrong if it were ignored.",
            ],
        ),
        ("message read", vec!["message read <package-key>"]),
        ("message heads-up", vec!["<package-key> <text>"]),
    ] {
        let output = Command::new(EXE)
            .args(command.split_whitespace())
            .arg("--help")
            .current_dir(&folder.0)
            .env("HOME", &folder.0)
            .env_remove("ALIGN52_SOCKET")
            .env_remove("ALIGN52_TOKEN")
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{command}: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert!(output.stderr.is_empty(), "{command}");
        let help = String::from_utf8(output.stdout).unwrap();
        for words in expected {
            assert!(help.contains(words), "{command} is missing {words}");
        }
    }
    assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 0);
}

#[test]
fn version_flag_prints_the_app_version_without_a_project_or_session() {
    let folder = Folder::new("tt-command-version");
    let conf: serde_json::Value =
        serde_json::from_str(include_str!("../../host/tauri.conf.json")).unwrap();
    let expected = option_env!("ALIGN52_BUILD")
        .and_then(|b| b.split('+').next())
        .or(option_env!("ALIGN52_VERSION"))
        .unwrap_or_else(|| conf["version"].as_str().unwrap());
    for flag in ["--version", "-V"] {
        let output = Command::new(EXE)
            .arg(flag)
            .current_dir(&folder.0)
            .env("HOME", &folder.0)
            .env_remove("ALIGN52_SOCKET")
            .env_remove("ALIGN52_TOKEN")
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{flag}: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert!(output.stderr.is_empty(), "{flag}");
        assert_eq!(String::from_utf8(output.stdout).unwrap().trim(), expected);
    }
    assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 0);
}

#[test]
fn the_report_help_example_supplies_a_build_outcome() {
    let output = Command::new(EXE)
        .args(["package", "--help"])
        .output()
        .unwrap();
    let help = String::from_utf8(output.stdout).unwrap();
    let example = help
        .lines()
        .find_map(|line| line.strip_prefix("Example: "))
        .unwrap();
    let report: align52_proto::BuildReport = serde_json::from_str(example).unwrap();
    assert!(!report.built.is_empty() || !report.open.is_empty());
    assert!(help.contains("at least one sentence in built or open"));
    assert_eq!(
        help.matches("The worker comes from Builds packages in Settings.")
            .count(),
        1
    );
}

#[test]
fn help_and_the_guide_name_the_project_commands_before_a_project_exists() {
    let folder = Folder::new("tt-project-help");
    let run = |args: &[&str]| {
        Command::new(EXE)
            .arg("project")
            .args(args)
            .current_dir(&folder.0)
            .output()
            .unwrap()
    };
    let help = run(&["--help"]);
    assert!(help.status.success());
    assert!(help.stderr.is_empty());
    let help = String::from_utf8(help.stdout).unwrap();
    assert!(help.contains("The show command copies the picture into the plan."));
    let manual = include_str!("../../docs/project-command.md");
    let listed: Vec<_> = help
        .lines()
        .filter_map(|line| line.strip_prefix("  "))
        .collect();
    let documented = manual
        .lines()
        .skip_while(|line| *line != "```text")
        .skip(1)
        .take_while(|line| *line != "```")
        .collect::<Vec<_>>();
    assert_eq!(listed, documented);
    for args in [
        vec!["plan"],
        vec!["read", "another-project"],
        vec!["ask", "Which model?"],
        vec!["publish", "step", "Agree"],
        vec!["pin", "words", "--says", "Needs a place"],
    ] {
        let result = run(&args);
        assert_eq!(result.status.code(), Some(64), "{args:?}");
        assert!(result.stdout.is_empty());
        let error = String::from_utf8(result.stderr).unwrap();
        assert!(error.starts_with("align52: "));
    }
}

#[test]
fn registered_project_calls_check_access_and_shape() {
    let folder = Folder::new("tt-project-wire");
    let token = Secret([0x19; 32]);
    let hex = "19".repeat(32);
    let core = Core::start_with(&folder, &["--fixture-token", &hex]);
    let mut device = core.device();
    let mut session = core
        .hello_with(Versions(VERSION, VERSION), Some(Auth::Session { token }))
        .unwrap();
    assert!(
        matches!(raw(&mut device, "picture.write", json!({"at":"Core"})), Outcome::Err(e) if e.code == Code::Invalid)
    );
    for name in [
        "plan.seen",
        "plan.write_draft",
        "picture.draw",
        "picture.review",
        "settings.sentences",
        "settings.models",
        "settings.project",
    ] {
        assert!(
            matches!(raw(&mut session, name, json!({})), Outcome::Err(e) if e.code == Code::Denied),
            "{name}"
        );
    }
}

#[test]
fn a_worker_can_find_report_help_and_fix_its_input_before_connecting() {
    use std::io::Write;
    use std::process::Stdio;
    let run = |args: &[&str], data: &[u8]| {
        let mut child = Command::new(EXE)
            .args(args)
            .env_remove("ALIGN52_SOCKET")
            .env_remove("ALIGN52_TOKEN")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let _ = child.stdin.take().unwrap().write_all(data);
        child.wait_with_output().unwrap()
    };
    let help = run(&["--help"], b"");
    assert!(help.status.success());
    let help = String::from_utf8(help.stdout).unwrap();
    assert!(help.contains("package") && help.contains("message"));
    let help = run(&["package", "report", "--help"], b"");
    assert!(help.status.success());
    let help = String::from_utf8(help.stdout).unwrap();
    let example = help
        .lines()
        .find_map(|line| line.strip_prefix("Example: "))
        .unwrap();
    let report: align52_proto::BuildReport = serde_json::from_str(example).unwrap();
    assert!(!report.built.is_empty() || !report.open.is_empty());
    for args in [
        &["package", "retorn"][..],
        &["package", "build", "package/clock", "codex"],
        &["message", "read"],
        &["message", "unknown", "a", "b"],
    ] {
        let out = run(args, b"");
        assert_eq!(out.status.code(), Some(64));
        assert!(out.stdout.is_empty());
        assert!(String::from_utf8(out.stderr).unwrap().contains(args[0]));
    }
    assert_eq!(
        run(&["package", "build", "package/clock"], b"")
            .status
            .code(),
        Some(78)
    );
    let mut trailing = example.as_bytes().to_vec();
    trailing.resize(align52_proto::MAX_TEXT + 1, b' ');
    trailing.extend_from_slice(b"another object");
    for bad in [&b"{broken"[..], &trailing] {
        let out = run(&["package", "report"], bad);
        assert_eq!(out.status.code(), Some(64));
        assert!(
            String::from_utf8(out.stderr)
                .unwrap()
                .contains("package report --help")
        );
    }
    let out = run(&["package", "report"], example.as_bytes());
    assert_eq!(out.status.code(), Some(78));
}

#[test]
fn a_long_ask_on_stdin_cannot_silently_lose_the_end_of_its_detail() {
    use std::io::Write;
    use std::process::Stdio;
    let mut child = Command::new(EXE)
        .arg("ask")
        .env_remove("ALIGN52_TOKEN")
        .env_remove("ALIGN52_SOCKET")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = b"Which one?\nFirst".to_vec();
    input.resize((16 << 20) + 1, b' ');
    input.extend_from_slice(b"Second");
    let _ = child.stdin.take().unwrap().write_all(&input);
    let out = child.wait_with_output().unwrap();
    assert_eq!(out.status.code(), Some(64));
    assert!(String::from_utf8(out.stderr).unwrap().contains("shorten"));
}
