//! Package 0 (“The contract”): the real CLI and socket speak the same
//! contract that the checked-in samples give the parallel workers.

mod common;

use common::{Core, EXE, Folder, raw};
use serde_json::json;
use std::process::Command;
use tasktap_proto::{Auth, Code, Outcome, Secret, VERSION, Versions};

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
