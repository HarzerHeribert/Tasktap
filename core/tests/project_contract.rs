//! Package 0 (“The contract”): the real CLI and socket speak the same
//! contract that the checked-in samples give the parallel workers.

mod common;

use common::{Core, EXE, Folder, raw};
use serde_json::json;
use std::path::Path;
use std::process::Command;
use tasktap_proto::{Auth, Code, Control, Error, Outcome, Secret, VERSION, Versions};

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
        vec!["read"],
        vec!["propose", "part", "Project surface"],
        vec!["propose", "step", "Agree", "--after", "Point"],
        vec![
            "ask",
            "--at",
            "Core",
            "Which model?",
            "--answer",
            "Local",
            "--answer",
            "ChatGPT",
        ],
        vec![
            "show",
            "drawing.svg",
            "--at",
            "Core",
            "--says",
            "The service starts agents.",
        ],
    ] {
        let result = run(&args);
        assert_eq!(result.status.code(), Some(1), "{args:?}");
        assert_eq!(result.stderr, b"tasktap: not built yet\n");
        assert!(result.stdout.is_empty());
    }
    for args in [
        vec!["plan"],
        vec!["read", "another-project"],
        vec!["ask", "Which model?"],
        vec!["propose", "step", "Agree"],
        vec!["read", "--at", "Core"],
    ] {
        let result = run(&args);
        assert_eq!(result.status.code(), Some(64), "{args:?}");
        assert!(result.stdout.is_empty());
        let error = String::from_utf8(result.stderr).unwrap();
        assert!(error.starts_with("tasktap: "));
    }
}

#[test]
fn registered_contract_calls_check_access_and_shape_then_report_the_stand_in() {
    let folder = Folder::new("tt-project-wire");
    let token = Secret([0x19; 32]);
    let hex = "19".repeat(32);
    let core = Core::start_with(&folder, &["--fixture-token", &hex]);
    let mut device = core.device();
    let mut session = core
        .hello_with(Versions(VERSION, VERSION), Some(Auth::Session { token }))
        .unwrap();
    let samples = Path::new(env!("CARGO_MANIFEST_DIR")).join("proto/samples");
    // Each owner replaces their line with tests of the operation they build.
    let groups: &[&[&str]] = &[
        &[
            "plan.read",
            "plan.change",
            "plan.propose",
            "plan.draft",
            "plan.amend",
            "plan.take",
            "plan.leave",
            "plan.agree",
            "plan.ask",
            "picture.place",
            "settings.project",
        ],
        &["session.plan_changes", "settings.behaviour"],
        &[
            "helper.draft",
            "helper.part",
            "helper.picture",
            "helper.review",
            "helper.result",
            "settings.models",
        ],
        &["package.build", "package.result"],
        &["registry.read"],
        &["home.numbers"],
    ];
    for &name in groups.iter().flat_map(|group| group.iter()) {
        let sample = std::fs::read(samples.join(format!("call-{name}.json"))).unwrap();
        let Control::Call(request) = serde_json::from_slice(&sample).unwrap() else {
            panic!("{name}")
        };
        let caller = if name == "session.plan_changes" {
            &mut session
        } else {
            &mut device
        };
        assert!(caller.welcome.calls.contains(&request.name));
        assert_eq!(
            raw(caller, name, request.args),
            Outcome::Err(Error::new(Code::Failed, "not built yet")),
            "{name}"
        );
    }
    assert!(
        matches!(raw(&mut device, "picture.place", json!({"at":"Core"})), Outcome::Err(e) if e.code == Code::Invalid)
    );
    for name in [
        "plan.change",
        "plan.agree",
        "plan.draft",
        "plan.amend",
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
