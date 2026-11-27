//! Package 0 (“The contract”): the real CLI and socket speak the same
//! contract that the checked-in samples give the parallel workers.

mod common;

use common::{Core, EXE, Folder, raw};
use serde_json::json;
use std::process::Command;
use tasktap_proto::{Auth, Code, Outcome, Secret, VERSION, Versions};

#[test]
fn command_help_works_without_a_project_or_session() {
    let folder = Folder::new("tt-command-help");
    for (command, expected) in [
        (
            "",
            vec!["tasktap package", "tasktap message", "tasktap project"],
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
            vec!["tasktap project show <file>", "--says"],
        ),
        ("project propose step", vec!["[--after <step>]"]),
        (
            "project challenge",
            vec!["challenge finish", "challenge finding"],
        ),
        ("message read", vec!["message read <package-key>"]),
        ("message heads-up", vec!["<package-key> <text>"]),
    ] {
        let output = Command::new(EXE)
            .args(command.split_whitespace())
            .arg("--help")
            .current_dir(&folder.0)
            .env("HOME", &folder.0)
            .env_remove("TASKTAP_SOCKET")
            .env_remove("TASKTAP_TOKEN")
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
    let report: tasktap_proto::BuildReport = serde_json::from_str(example).unwrap();
    assert!(!report.built.is_empty() || !report.waits.is_empty());
    assert!(help.contains("at least one sentence in built or waits"));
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
    assert!(help.contains("Pass the printed picture path to wait."));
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
        vec!["propose", "step", "Agree"],
        vec!["pin", "words", "--says", "Needs a place"],
    ] {
        let result = run(&args);
        assert_eq!(result.status.code(), Some(64), "{args:?}");
        assert!(result.stdout.is_empty());
        let error = String::from_utf8(result.stderr).unwrap();
        assert!(error.starts_with("tasktap: "));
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
        matches!(raw(&mut device, "picture.place", json!({"at":"Core"})), Outcome::Err(e) if e.code == Code::Invalid)
    );
    for name in [
        "plan.change",
        "plan.agree",
        "plan.draft",
        "plan.amend",
        "picture.draw",
        "picture.review",
        "plan.take",
        "settings.behaviour",
        "settings.models",
        "settings.project",
    ] {
        assert!(
            matches!(raw(&mut session, name, json!({})), Outcome::Err(e) if e.code == Code::Denied),
            "{name}"
        );
    }
}
