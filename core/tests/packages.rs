//! “Packages, send-off and results” through a real fixture terminal, a real
//! worktree and the same device calls as the Project tab.
mod common;
use align52_proto::*;
use common::returns::queued_return;
use common::*;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

fn git(root: &Path, args: &[&str]) {
    let out = Command::new("git")
        .current_dir(root)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_GLOBAL", root.join("absent"))
        .args([
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.invalid",
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "commit.gpgSign=false",
        ])
        .args(args)
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
}
fn setup() -> (Scene, PathBuf) {
    setup_with_patience(60)
}
fn setup_with_patience(seconds: u64) -> (Scene, PathBuf) {
    let data = Folder::new("pkg6");
    let root = data.0.join("app");
    let plan = root.join(".align52/project");
    fs::create_dir_all(plan.join("packages")).unwrap();
    fs::write(root.join(".gitignore"), "target/\n").unwrap();
    fs::write(root.join("clock.rs"), "Original").unwrap();
    fs::write(root.join("scratch.svg"), "<svg>rough sketch</svg>").unwrap();
    fs::write(root.join("agreed.svg"), "<svg/>").unwrap();
    fs::write(
        plan.join("purpose.md"),
        "# Purpose\n\nMake the clock readable.\n",
    )
    .unwrap();
    fs::write(plan.join("parts.md"),"# Parts\n\n## Clock\nKey: part/clock\nPicture: scratch.svg | The rough clock sketch.\nPicture: agreed.svg | The clock shows hours.\n\nThe clock shows time.\n").unwrap();
    for (name, key, dep) in [
        ("Clock face", "face", ""),
        ("Clock alarm", "alarm", "Depends: package/face\n"),
    ] {
        fs::write(plan.join(format!("packages/{key}.md")),format!("# {name}\nKey: package/{key}\nAt: part/clock\nState: ready\n{dep}\n## Outcome\n\nShow the hours.\n\n## Left out\n\nMinutes\n\n## Already settled\n\nClock agreed\n\n## Reuse\n\n`clock.rs`\n")).unwrap();
    }
    git(&root, &["init", "-q", "-b", "main"]);
    git(&root, &["add", "."]);
    git(&root, &["commit", "-qm", "Initial"]);
    let path = path_with(&agents(&data.0));
    let config = data.0.join("gitconfig");
    let pause = data.0.join("pause");
    fs::create_dir_all(&pause).unwrap();
    let core = Core::start_patient(
        &data.0,
        &[],
        &[
            ("PATH", &path),
            ("ALIGN52_FIXTURE_PAUSE", pause.to_str().unwrap()),
            ("GIT_CONFIG_GLOBAL", config.to_str().unwrap()),
            ("GIT_CONFIG_NOSYSTEM", "1"),
        ],
        std::time::Duration::from_secs(seconds),
    );
    let mut scene = Scene::in_folder(core, data, &root, "fixture");
    scene.w.ok::<call::Put>(&Put {
        target: PutTarget::Prefs(PrefPatch::AgentRoles(AgentRoles {
            build: "fixture".into(),
            ..Default::default()
        })),
        if_rev: None,
    });
    scene.w.ok::<call::Put>(&Put {
        target: PutTarget::Projects {
            id: scene.project,
            patch: ProjectPatch {
                isolate: Some(Isolate::Never),
                ..Default::default()
            },
        },
        if_rev: None,
    });
    let rev = scene
        .w
        .ok::<call::PlanRead>(&ReadPlan {
            since_record: None,
            project_id: Some(scene.project),
            since: None,
            cursor: None,
        })
        .rev;
    scene.w.ok::<call::PlanMarkAgreement>(&MarkAgreement {
        agreed: true,
        project_id: Some(scene.project),
        at: "part/clock".into(),
        if_rev: rev,
    });
    (scene, root)
}
fn request(project_id: ProjectId, key: &str) -> LaunchPackage {
    LaunchPackage {
        project_id: Some(project_id),
        package: format!("package/{key}"),
        attempt: AttemptId::mint(),
    }
}
fn returned(scene: &mut Scene, id: ThoughtId) -> (PathBuf, PackageResult) {
    return_worker(scene, id, "Build Clock face", None)
}

fn return_worker(
    scene: &mut Scene,
    id: ThoughtId,
    name: &str,
    new_file: Option<&str>,
) -> (PathBuf, PackageResult) {
    scene.w.until("the package worker gets a terminal", |m| {
        m.thought(id)
            .session_id
            .and_then(|s| m.session(s).terminal_id)
            .is_some()
    });
    let t = scene.w.model.thought(id).clone();
    assert!(t.text.contains("Changed from the plan"));
    assert!(!t.text.contains("\nReuse: \n"));
    let copy = PathBuf::from(t.workdir.unwrap().path);
    let s = scene.w.model.session(t.session_id.unwrap());
    assert_eq!(s.name.as_deref(), Some(name));
    let mut screen = Screen::open(&scene.core, s.terminal_id.unwrap());
    screen.until(name);
    screen.line("event:ready");
    screen.line("event:turn_started");
    if let Some(file) = new_file {
        screen.line(&format!(
            "plan-hook:{}",
            serde_json::to_string(&PlanHook::Tool {
                cwd: None,
                writes: vec![file.into()]
            })
            .unwrap()
        ));
        screen.until("hook answer:allowed");
        screen.line(&format!("write:{file}:fn show_hours() {{}}"));
        screen.until(&format!("wrote:{file}"));
        screen.line(&format!(
            "plan-hook:{}",
            serde_json::to_string(&PlanHook::Stop).unwrap()
        ));
        let report = BuildReport {
            built: vec!["Hours appear.".into()],
            turned: vec![ResultTurn {
                index: None,
                text: "The dial uses 24 hours.".into(),
                undo: None,
            }],
            matches_picture: Some(name == "Build Clock face"),
            ..Default::default()
        };
        screen.line(&format!(
            "report:{}",
            serde_json::to_string(&report).unwrap()
        ));
        screen.until("report accepted");
        assert_eq!(screen.text().matches("hook answer:allowed").count(), 2);
    }
    screen.line("write:clock.rs:Built");
    screen.line("write:target/product:temporary");
    screen.line("event:turn_finished:## Built\\nHours appear.\\n## Learned\\nThe clock is local.\\n## Turned\\nThe dial uses 24 hours.");
    scene.w.until("the worker returns its report", |m| {
        m.status(id) == Status::Done
    });
    screen.line("exit:0");
    let paused = scene.data.0.join("pause/package-plan.wait").is_file();
    scene
        .w
        .until("the worker exits and its result is kept", |m| {
            let t = m.thought(id);
            t.phase == Phase::Done
                && t.workdir
                    .as_ref()
                    .is_some_and(|w| paused || w.changes == Changes::Kept)
                && m.session(t.session_id.unwrap()).state == SessionState::Ended
        });
    let activity = scene.w.ok::<call::PackageActivity>(&Some(scene.project));
    let run = activity.runs.iter().find(|r| r.thought == id).unwrap();
    if !paused {
        assert_eq!(run.state, PackageState::Kept);
    }
    let result = scene.w.ok::<call::PackageReadResult>(&Ref {
        id: run.result.unwrap(),
    });
    assert_eq!(result.built, ["Hours appear."]);
    assert_eq!(result.turned[0].text, "The dial uses 24 hours.");
    assert_eq!(
        fs::read_to_string(run.picture_path.as_ref().unwrap()).unwrap(),
        "<svg/>"
    );
    (copy, result)
}
#[test]
fn worker_and_ready_dependency_keep_code_and_plan_together() {
    let (mut s, root) = setup();
    let page = s.w.ok::<call::PlanRead>(&ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    s.w.ok::<call::PlanMarkAgreement>(&MarkAgreement {
        agreed: true,
        project_id: Some(s.project),
        at: "package/face".into(),
        if_rev: page.rev,
    });
    let blocked = request(s.project, "alarm");
    assert!(
        s.w.refused::<call::PackageLaunch>(&blocked)
            .message
            .contains("waits for Clock face")
    );
    let a = request(s.project, "face");
    let id = s.w.ok::<call::PackageLaunch>(&a);
    assert_eq!(id, s.w.ok::<call::PackageLaunch>(&a));
    assert_eq!(
        s.w.refused::<call::PackageLaunch>(&request(s.project, "face"))
            .code,
        Code::Conflict
    );
    let (copy, r) = return_worker(&mut s, id, "Build Clock face", Some("hours.rs"));
    assert!(root.join("hours.rs").exists());
    assert_ne!(copy, root);
    assert_eq!(r.picture.unwrap().sentence, "The clock shows hours.");
    fs::write(root.join("agreed.svg"), "<svg>later</svg>").unwrap();
    let run =
        s.w.ok::<call::PackageActivity>(&Some(s.project))
            .runs
            .into_iter()
            .find(|r| r.thought == id)
            .unwrap();
    assert_eq!(
        fs::read_to_string(run.picture_path.unwrap()).unwrap(),
        "<svg/>"
    );
    fs::write(root.join("agreed.svg"), "<svg/>").unwrap();
    assert_eq!(fs::read_to_string(root.join("clock.rs")).unwrap(), "Built");
    assert!(
        fs::read_to_string(root.join(".align52/project/assumed.md"))
            .unwrap()
            .contains("The dial uses 24 hours.")
    );
    let kept = s.w.ok::<call::PlanRead>(&ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    assert_eq!(
        kept.items
            .iter()
            .find(|i| i.element.key == "package/face")
            .unwrap()
            .agreement,
        Agreement::Agreed
    );
    assert!(!copy.exists());
    assert!(!root.join("target").exists());
    let session = s.w.model.thought(id).session_id.unwrap();
    let registry = s.w.ok::<call::RegistryRead>(&ReadRegistry {
        project_id: s.project,
        cursor: None,
    });
    assert!(registry.entries.iter().any(|row| matches!(&row.code, CodePiece::File {path} if path == "hours.rs")
        && matches!(&row.ownership, CodeOwnership::WithPart {at, last_session:Some(writer), ..} if at == "part/clock" && *writer == session)));
    let second = s.w.ok::<call::PackageLaunch>(&blocked);
    let (copy, _) = return_worker(&mut s, second, "Build Clock alarm", Some("alarm.rs"));
    s.w.ok::<call::ThoughtSettle>(&Settle {
        id: second,
        attempt: AttemptId::mint(),
    });
    assert!(!copy.exists());
    assert!(!root.join("alarm.rs").exists());
    assert!(
        !fs::read_to_string(root.join(".align52/project/code.json"))
            .unwrap()
            .contains("alarm.rs")
    );

    s.w.ok::<call::ProjectClose>(&CloseProject {
        id: s.project,
        stop: true,
    });
}

#[test]
fn voice_uses_the_same_worker_and_discard_drops_the_turn() {
    let (mut s, root) = setup();
    let id = ThoughtId::mint();
    s.w.ok::<call::ThoughtCapture>(&Capture {
        project_id: Some(s.project),
        source: Source::Voice,
        agent: Some("fixture".into()),
        ..typed(id, "Build the clock face.")
    });
    let (copy, r) = return_worker(&mut s, id, "Build the clock face.", None);
    let turn = RevertTurn {
        result: r.id,
        index: r.turned[0].index.unwrap(),
    };
    s.w.ok::<call::PackageRevertTurn>(&turn);
    assert!(
        s.w.refused::<call::PackageRevertTurn>(&turn)
            .message
            .contains("Choose a turn")
    );
    assert!(
        s.w.ok::<call::PackageReadResult>(&Ref { id: r.id })
            .turned
            .is_empty()
    );
    s.w.ok::<call::ThoughtSettle>(&Settle {
        id,
        attempt: AttemptId::mint(),
    });
    assert!(!copy.exists());
    assert_eq!(
        fs::read_to_string(root.join("clock.rs")).unwrap(),
        "Original"
    );
    assert!(
        !fs::read_to_string(root.join(".align52/project/decided.md"))
            .unwrap_or_default()
            .contains("The dial uses 24 hours.")
    );
}

#[test]
fn a_board_read_still_works_when_package_messages_fill_a_protocol_frame() {
    let (mut s, root) = setup();
    s.agent = None;
    s.log();
    let (_, session, mut agent) = s.launch("Read Clock");
    let message = PostMessage {
        package: "package/face".into(),
        kind: MessageKind::Handoff,
        text: "h".repeat(MAX_TEXT - 16),
    };
    let count = MAX_FRAME / message.text.len() + 1;
    for _ in 0..count {
        agent
            .c
            .call::<call::PackagePost>(&message)
            .unwrap()
            .unwrap();
    }
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let token = serde_json::to_value(token).unwrap();
    let read = |args: &[&str]| {
        Command::new(common::EXE)
            .args(args)
            .current_dir(&root)
            .env("ALIGN52_SOCKET", s.data.0.join("core.sock"))
            .env("ALIGN52_TOKEN", token.as_str().unwrap())
            .output()
            .unwrap()
    };
    let out = read(&["project", "read", "--at", "part/clock"]);
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    let text = String::from_utf8(out.stdout).unwrap();
    assert!(text.contains("Sketched true") && text.contains("The clock shows time."));
    let messages = read(&["message", "read", "package/face"]);
    assert!(messages.status.success());
    let messages = String::from_utf8(messages.stdout).unwrap();
    assert_eq!(messages.lines().count(), count);
    assert!(messages.lines().all(|line| line.ends_with(&message.text)));
    let mut device = s.core.device();
    let summary = device
        .call::<call::PackageSummary>(&ReadPackageSummary {
            project_id: s.project,
            cursor: None,
        })
        .unwrap()
        .unwrap();
    assert_eq!(
        summary.message_counts.get("package/face"),
        Some(&(count as u32))
    );
    let mut request = ReadPackageMessages {
        project_id: Some(s.project),
        package: "package/face".into(),
        after: None,
    };
    let mut returned = 0;
    loop {
        let page = device
            .call::<call::PackageMessages>(&request)
            .unwrap()
            .unwrap();
        returned += page.messages.len();
        match page.next {
            Some(next) => {
                assert_ne!(request.after, Some(next));
                request.after = Some(next);
            }
            None => break,
        }
    }
    assert_eq!(returned, count);
    let empty = read(&["message", "read", "package/alarm"]);
    assert!(empty.status.success() && empty.stdout.is_empty());
    let missing = read(&["message", "read", "package/wrong"]);
    assert_eq!(missing.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&missing.stderr).contains("align52 project read"));
}

#[test]
fn agents_send_work_immediately_and_messages_stay_on_the_package() {
    let (mut s, root) = setup();
    s.agent = None;
    s.log();
    let (_, _, mut agent) = s.launch("Read the clock plan");
    for kind in [
        MessageKind::Handoff,
        MessageKind::HeadsUp,
        MessageKind::Claim,
    ] {
        let msg = PostMessage {
            package: "package/face".into(),
            kind,
            text: "The dial is ready.".into(),
        };
        agent.c.call::<call::PackagePost>(&msg).unwrap().unwrap();
    }
    let activity = agent
        .c
        .call::<call::PackageActivity>(&None)
        .unwrap()
        .unwrap();
    assert_eq!(activity.messages.len(), 3);
    assert!(
        activity
            .messages
            .iter()
            .all(|m| m.message.package == "package/face")
    );
    let send = LaunchPackage {
        project_id: None,
        package: "package/face".into(),
        attempt: AttemptId::mint(),
    };
    let build = agent.c.call::<call::PackageLaunch>(&send).unwrap().unwrap();
    assert_eq!(build.uuid(), send.attempt.uuid());
    s.w.sync();
    let session = s.w.model.thought(build).session_id.unwrap();
    let mut worker = s.agent(session);
    worker.ready();
    worker.begin();
    let blank = BuildReport {
        built: vec![" \n".into()],
        open: vec!["\t".into()],
        ..Default::default()
    };
    let error = worker
        .c
        .call::<call::PackageReport>(&blank)
        .unwrap()
        .unwrap_err();
    assert!(error.message.contains("Built or Open"));
    let report = BuildReport {
        built: vec!["The dial shows Roman numerals.".into()],
        plan_changes: vec![PlanEdit::Write {
            after: None,
            element: PlanElement {
                author: None,
                key: "decided/numerals".into(),
                name: "Numerals".into(),
                text: "Use Roman numerals.".into(),
                pictures: vec![],
                body: ElementBody::Decision {
                    at: Some("part/clock".into()),
                    ground: None,
                },
            },
        }],
        ..Default::default()
    };
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    queued_return(
        &s.data.0,
        &token,
        &["package", "report"],
        &serde_json::to_vec(&report).unwrap(),
    );
    worker.finish("Clock done.");
    let run =
        s.w.ok::<call::PackageActivity>(&Some(s.project))
            .runs
            .into_iter()
            .find(|r| r.thought == build)
            .unwrap();
    let result = s.w.ok::<call::PackageReadResult>(&Ref {
        id: run.result.unwrap(),
    });
    assert_eq!(result.built, report.built);
    assert!(result.plan_changes.contains(&report.plan_changes[0]));
    let note = Command::new(EXE)
        .args([
            "project",
            "--as",
            "codex",
            "note",
            "--at",
            "Clock",
            "The dial uses Roman numerals.",
            "--because",
            ".align52/project/parts.md:1",
        ])
        .env_remove("ALIGN52_SOCKET")
        .env_remove("ALIGN52_TOKEN")
        .env("HOME", s.data.0.join("home"))
        .current_dir(&root)
        .output()
        .unwrap();
    assert!(
        note.status.success(),
        "{}",
        String::from_utf8_lossy(&note.stderr)
    );
    let page = s.w.ok::<call::PlanRead>(&ReadPlan {
        since_record: None,
        project_id: Some(s.project),
        since: None,
        cursor: None,
    });
    assert!(
        page.items.iter().map(|i| &i.element).any(|element|
          matches!(&element.body, ElementBody::Decision {at: Some(at), ..} if at == "part/clock") && element.text.contains("Roman numerals"))
    );
    assert!(root.join(".align52/project/decided.md").exists());
}

#[test]
#[ignore = "uses the installed Ollama model on a temporary loopback server"]
fn returned_build_has_two_local_reviewers_and_one_result_line() {
    let (mut s, _) = setup_with_patience(200);
    s.w.ok::<call::OwnModelSet>(&SetOwnModel {
        address: std::env::var("ALIGN52_TEST_OLLAMA").unwrap(),
        model: std::env::var("ALIGN52_TEST_MODEL").unwrap(),
        key: None,
    });
    s.w.ok::<call::Put>(&Put {
        target: PutTarget::Prefs(PrefPatch::AgentRoles(AgentRoles {
            build: "fixture".into(),
            check: "claude/local".into(),
            ..Default::default()
        })),
        if_rev: None,
    });
    let id = s.w.ok::<call::PackageLaunch>(&request(s.project, "face"));
    let (_, result) = returned(&mut s, id);
    let end = std::time::Instant::now() + std::time::Duration::from_secs(160);
    loop {
        let activity = s.w.ok::<call::PackageActivity>(&Some(s.project));
        assert_eq!(activity.runs.len(), 1);
        if let Some(c) = activity.checks.iter().find(|c| c.result == Some(result.id)) {
            assert_eq!(c.error, None);
            assert_eq!(c.readers, 2);
            assert!(c.marks.len() <= 5);
            assert!(
                c.line
                    .as_ref()
                    .is_some_and(|s| !s.trim().is_empty() && s.lines().count() == 1)
            );
            eprintln!("Returned build: {:?}, {:?}", c.marks, c.line);
            break;
        }
        assert!(std::time::Instant::now() < end);
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
}

#[test]
fn restarting_after_git_advanced_finishes_keeping_the_plan_automatically() {
    let (mut s, root) = setup();
    let id = s.w.ok::<call::PackageLaunch>(&request(s.project, "face"));
    let pause = s.data.0.join("pause");
    fs::write(pause.join("package-plan.wait"), "").unwrap();
    let (copy, _) = returned(&mut s, id);
    let end = std::time::Instant::now() + std::time::Duration::from_secs(10);
    while !pause.join("package-plan.ready").exists() {
        assert!(std::time::Instant::now() < end);
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    assert_eq!(fs::read_to_string(root.join("clock.rs")).unwrap(), "Built");
    assert!(!root.join(".align52/project/decided.md").exists());
    let Scene { core, data, w, .. } = s;
    drop((w, core));
    let core = Core::with_agents(&data.0);
    let mut s = Scene::in_folder(core, data, &root, "fixture");
    let journal = copy.with_extension("package-keep");
    let end = std::time::Instant::now() + std::time::Duration::from_secs(12);
    while journal.exists() {
        assert!(
            std::time::Instant::now() < end,
            "the start sweep finishes the plan"
        );
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    assert!(
        fs::read_to_string(root.join(".align52/project/assumed.md"))
            .unwrap()
            .contains("24 hours")
    );
    s.w.until("the recovered package is kept", |m| {
        m.thought(id)
            .workdir
            .as_ref()
            .is_some_and(|w| w.changes == Changes::Kept)
    });
    while copy.exists() {
        assert!(std::time::Instant::now() < end, "the kept copy is released");
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
}

#[cfg(unix)]
#[test]
fn a_returned_build_uses_the_result_role_for_both_automatic_reads() {
    use std::os::unix::fs::PermissionsExt;
    let (mut scene, _) = setup();
    let reader = scene.data.0.join("agents/claude");
    fs::write(
        &reader,
        r#"#!/bin/sh
cat > "$HOME/role-read-$$"
printf '%s' '{"answer":[{"at":"package/face","text":"Which hours are shown?"}]}'
"#,
    )
    .unwrap();
    fs::set_permissions(&reader, fs::Permissions::from_mode(0o755)).unwrap();
    scene.w.ok::<call::OwnModelSet>(&SetOwnModel {
        address: "http://127.0.0.1:1/v1".into(),
        model: "unused".into(),
        key: None,
    });
    let mut choices = scene
        .w
        .ok::<call::SettingsModels>(&SettingsValues { set: None })
        .choices;
    choices.jobs.result_line = false;
    scene
        .w
        .ok::<call::SettingsModels>(&SettingsValues { set: Some(choices) });
    let build = request(scene.project, "face");
    let id = scene.w.ok::<call::PackageLaunch>(&build);
    assert_eq!(scene.w.model.thought(id).agent.as_deref(), Some("fixture"));
    let (_, result) = returned(&mut scene, id);
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(15);
    loop {
        let activity = scene.w.ok::<call::PackageActivity>(&Some(scene.project));
        if let Some(check) = activity.checks.iter().find(|c| c.result == Some(result.id)) {
            assert_eq!(check.error, None);
            assert_eq!(check.readers, 2);
            assert_eq!(check.marks[0].text, "Which hours are shown?");
            break;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "the configured result reader did not report"
        );
        std::thread::sleep(std::time::Duration::from_millis(25));
    }
    assert_eq!(
        fs::read_dir(scene.data.0.join("home"))
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().starts_with("role-read-"))
            .count(),
        2
    );
}

#[cfg(unix)]
#[test]
fn the_chosen_other_reviewer_gets_only_the_plan_and_named_code_in_two_fresh_processes() {
    use std::os::unix::fs::PermissionsExt;
    let (mut s, root) = setup();
    let script = s.data.0.join("agents/claude");
    // Only this fixture program is resolved on the temporary core's PATH.
    fs::write(
        &script,
        r#"#!/bin/sh
cat > "$HOME/prompt-$$"
pwd > "$HOME/cwd-$$"
printf '%s' '{"answer":[{"at":"package/face","text":"Which hours are shown?"}]}'
"#,
    )
    .unwrap();
    fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).unwrap();
    fs::write(root.join("unrelated.rs"), "SHOULD_STAY_UNREAD").unwrap();
    let mut a = ReviewPackage {
        check: FreshEyes {
            project_id: s.project,
            at: "package/face".into(),
            result: None,
        },
        worker: "claude".into(),
        reviewer: "claude".into(),
    };
    assert_eq!(s.w.refused::<call::PackageReview>(&a).code, Code::Invalid);
    a.worker = "codex".into();
    // The persisted result role wins over an old window's per-run picker.
    a.reviewer = "codex".into();
    let c = s.w.ok::<call::PackageReview>(&a);
    assert_eq!(c.readers, 2);
    assert_eq!(c.marks.len(), 1);
    let home = s.data.0.join("home");
    let prompts: Vec<_> = fs::read_dir(home)
        .unwrap()
        .flatten()
        .filter(|f| f.file_name().to_string_lossy().starts_with("prompt-"))
        .map(|f| fs::read_to_string(f.path()).unwrap())
        .collect();
    assert_eq!(prompts.len(), 2);
    assert_ne!(prompts[0], prompts[1]);
    assert!(
        prompts
            .iter()
            .all(|p| p.contains("Original") && !p.contains("SHOULD_STAY_UNREAD"))
    );
}

#[test]
fn stages_follow_the_active_build_and_the_kept_picture_on_disk() {
    let (mut s, root) = setup();
    let req = ReadStages {
        project_id: Some(s.project),
        after: None,
    };
    let before = s.w.ok::<call::PlanFacts>(&req);
    assert_eq!(before.current, ProjectStage::Plan);
    assert!(before.parts["part/clock"].changed.is_some());
    assert_eq!(
        before.parts["part/clock"],
        PartStage {
            drawn: Some(true),
            sketched: true,
            agreed: true,
            changed: before.parts["part/clock"].changed,
            ..Default::default()
        }
    );
    let build = s.w.ok::<call::PackageLaunch>(&request(s.project, "face"));
    let history = ReadRecord {
        project_id: Some(s.project),
        before: None,
        decisions: false,
    };
    let start = s.w.ok::<call::PlanRecord>(&history);
    assert_eq!(
        start
            .lines
            .iter()
            .filter(|l| l.tool == "Package"
                && l.action == "started"
                && l.place == "package/face"
                && l.who == "fixture")
            .count(),
        1
    );
    let active = s.w.ok::<call::PlanFacts>(&req);
    assert_eq!(active.current, ProjectStage::Build);
    assert_eq!(active.building_packages, 1);
    assert!(active.parts["part/clock"].building);
    assert!(!active.parts["part/clock"].tested);

    // A kept package from another machine carries the comparison in the file.
    // A returned departure still brings its own part back to Plan.
    let (_copy, _) = return_worker(&mut s, build, "Build Clock face", Some("dial.rs"));
    let history = s.w.ok::<call::PlanRecord>(&history);
    let runs: Vec<_> = history
        .lines
        .iter()
        .filter(|l| l.who == "fixture" && l.place == "package/face")
        .collect();
    assert!(runs.iter().any(|line| line.action == "kept"));
    let returned = s.w.ok::<call::PlanFacts>(&req);
    assert_eq!(returned.returned_packages, 0);
    assert_eq!(returned.current, ProjectStage::Plan);
    let pkg = root.join(".align52/project/packages");
    for p in fs::read_dir(pkg).unwrap() {
        let path = p.unwrap().path();
        let words = fs::read_to_string(&path)
            .unwrap()
            .replace("State: ready", "State: kept\nKept with picture: true")
            .replace("Kept with picture: false", "Kept with picture: true");
        fs::write(path, words).unwrap();
    }
    let output = Command::new(EXE)
        .args(["project", "read", "--at", "Clock"])
        .current_dir(&root)
        .env_remove("ALIGN52_SOCKET")
        .env_remove("ALIGN52_TOKEN")
        .output()
        .unwrap();
    assert!(output.status.success());
    assert!(
        String::from_utf8(output.stdout)
            .unwrap()
            .contains("Tested false, Building true, Built true")
    );
    let page = s.w.ok::<call::PlanFacts>(&ReadStages {
        after: Some("part/clock".into()),
        ..req
    });
    assert_eq!(page.total_parts, 1);
    assert!(page.parts.is_empty());
}

#[test]
fn build_usage_counts_each_worker_reading_once() {
    let (mut s, _) = setup();
    let id = s.w.ok::<call::PackageLaunch>(&request(s.project, "face"));
    s.w.until("the worker has its terminal", |m| {
        m.thought(id)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    let terminal =
        s.w.model
            .session(s.w.model.thought(id).session_id.unwrap())
            .terminal_id
            .unwrap();
    let mut screen = Screen::open(&s.core, terminal);
    screen.until("Build Clock face");
    let activity = |s: &mut Scene| {
        s.w.ok::<call::PackageActivity>(&Some(s.project))
            .runs
            .remove(0)
    };
    assert_eq!(activity(&mut s).used, None);
    for (reading, tokens) in [
        ("request-one", 0),
        ("request-one", 10),
        ("request-one", 8),
        ("request-two", 15),
    ] {
        let usage = PlanUsage {
            agent: "fixture".into(),
            plan: "Last request".into(),
            unit: "tokens".into(),
            used: tokens as f64,
            limit: None,
            resets: None,
            run: Some(RunUsage {
                reading: reading.into(),
                tokens,
            }),
        };
        screen.line(&format!("usage:{}", serde_json::to_string(&usage).unwrap()));
        screen.until(&format!("usage accepted:{tokens}"));
        if tokens == 0 {
            assert_eq!(activity(&mut s).used, Some(0));
        }
    }
    let run = activity(&mut s);
    assert_eq!(run.used, Some(25));
    assert_eq!(run.agent.as_deref(), Some("fixture"));
    assert!(
        s.w.ok::<call::AgentsUsage>(&Empty {})
            .iter()
            .all(|u| u.run.is_none())
    );
}

#[test]
fn a_ready_package_can_build_after_the_part_changes() {
    let (mut scene, root) = setup();
    fs::write(root.join("agreed.svg"), "<svg>new picture</svg>").unwrap();
    let job = scene
        .w
        .ok::<call::PackageLaunch>(&request(scene.project, "face"));
    let brief = &scene.w.model.thought(job).text;
    for label in [
        "Left out: Minutes",
        "Already settled: Clock agreed",
        "Reuse: `clock.rs`",
        "Changed from the plan",
    ] {
        assert!(brief.contains(label), "{brief}");
    }
    assert!(!brief.contains("Agreed picture:"));
}

#[test]
fn an_agent_can_send_a_ready_package_by_key_to_the_assigned_worker() {
    let (mut scene, _) = setup();
    scene.agent = None;
    scene.log();
    let (_, session, _agent) = scene.launch("Read the clock plan");
    let launch = scene
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap();
    let run = |args: &[&str]| {
        Command::new(EXE)
            .env("HOME", scene.data.0.join("home"))
            .env("ALIGN52_SOCKET", scene.data.0.join("core.sock"))
            .env(
                "ALIGN52_TOKEN",
                serde_json::to_value(&launch.token)
                    .unwrap()
                    .as_str()
                    .unwrap(),
            )
            .args(["package", "build"])
            .args(args)
            .output()
            .unwrap()
    };
    let started = run(&["package/face"]);
    assert!(
        started.status.success(),
        "{}",
        String::from_utf8_lossy(&started.stderr)
    );
    let extra = run(&["package/face", "obsolete-worker"]);
    assert_eq!(extra.status.code(), Some(64));
    assert!(extra.stdout.is_empty());
    assert!(String::from_utf8_lossy(&extra.stderr).contains("package build <package-key>"));
    let id: ThoughtId =
        serde_json::from_value(String::from_utf8(started.stdout).unwrap().trim().into()).unwrap();
    scene.w.sync();
    assert_eq!(scene.w.model.thought(id).agent.as_deref(), Some("fixture"));
}

#[test]
fn a_package_summary_cursor_keeps_its_snapshot_when_a_message_arrives() {
    let (mut s, _) = setup();
    let db = rusqlite::Connection::open(s.data.0.join("core.db")).unwrap();
    let append = |n| {
        let row = PackageMessage {
            session: SessionId::mint(),
            agent: "codex".into(),
            message: PostMessage {
                package: format!("package/set-{n:03}"),
                kind: MessageKind::Claim,
                text: "Started".into(),
            },
        };
        db.execute(
            "INSERT INTO package_messages(project,data) VALUES(?1,?2)",
            rusqlite::params![
                s.project.uuid().to_string(),
                serde_json::to_string(&row).unwrap()
            ],
        )
        .unwrap();
    };
    for n in 0..65 {
        append(n);
    }
    let mut req = ReadPackageSummary {
        project_id: s.project,
        cursor: None,
    };
    let first = s.w.ok::<call::PackageSummary>(&req);
    let mut counts = first.message_counts;
    req.cursor = first.next;
    assert!(req.cursor.is_some());
    append(64);
    while req.cursor.is_some() {
        let page = s.w.ok::<call::PackageSummary>(&req);
        counts.extend(page.message_counts);
        req.cursor = page.next;
    }
    assert_eq!(counts.len(), 65);
    assert_eq!(counts["package/set-064"], 1);
}

/// “The surface shows”. Exercise the same terminal command and socket calls
/// as both writers. The fixture worker stays alive across the automatic keep.
#[test]
fn unattended_outside_plan_challenge_build_dependency_and_discard() {
    let (mut scene, root) = setup();
    let outside = |args: &[&str]| {
        let output = Command::new(EXE)
            .args(["project", "--as", "codex"])
            .args(args)
            .current_dir(&root)
            .env_remove("ALIGN52_SOCKET")
            .env_remove("ALIGN52_TOKEN")
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        String::from_utf8(output.stdout).unwrap()
    };
    outside(&["part", "Bell", "--says", "The bell rings at noon."]);
    outside(&[
        "state",
        "Silent",
        "--at",
        "part/bell",
        "--says",
        "The bell is silent before noon.",
    ]);
    outside(&["question", "--at", "part/bell", "Which bell?"]);
    scene.w.ok::<call::Put>(&Put {
        target: PutTarget::Prefs(PrefPatch::AgentRoles(AgentRoles {
            challenge: "fixture".into(),
            build: "fixture".into(),
            ..Default::default()
        })),
        if_rev: None,
    });
    scene.w.ok::<call::ChallengeChange>(&ChangeChallenge {
        project_id: Some(scene.project),
        action: PointAction::Start {
            part: "part/bell".into(),
        },
    });
    let reading = scene
        .w
        .ok::<call::ChallengeRead>(&ChallengePart {
            project_id: scene.project,
            part: "part/bell".into(),
        })
        .running
        .unwrap();
    scene.w.until("the challenge terminal arrives", |m| {
        m.terminals
            .values()
            .any(|t| t.worker == Some(WorkerKind::Challenge))
    });
    let sid = scene.w.model.thought(reading).session_id.unwrap();
    let tid = scene.w.model.session(sid).terminal_id.unwrap();
    let mut challenge = Screen::open(&scene.core, tid);
    challenge.until("fixture-agent");
    for args in [
        vec![
            "challenge",
            "gap",
            "--at",
            "part/bell",
            "--says",
            "How many rings?",
        ],
        vec!["challenge", "finish"],
    ] {
        challenge.line(&format!(
            "project-cli:{}",
            serde_json::to_string(&args).unwrap()
        ));
    }
    challenge.until("project exit 0");
    challenge.line("exit:0");
    scene.w.until("the challenge has finished", |m| {
        m.session(sid).state == SessionState::Ended
    });
    let page = scene.w.ok::<call::PlanRead>(&ReadPlan {
        project_id: Some(scene.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    let point = page
        .challenges
        .iter()
        .find(|p| p.words == "How many rings?")
        .unwrap();
    outside(&[
        "challenge",
        "answer",
        &point.id.uuid().to_string(),
        "--says",
        "One ring.",
    ]);
    assert!(outside(&["read", "--at", "part/bell"]).contains("Tested true"));
    for (name, dep) in [("Hammer", None), ("Chime", Some("package/hammer"))] {
        let mut args = vec![
            "package",
            name,
            "--at",
            "part/bell",
            "--says",
            "Ring the bell.",
        ];
        if let Some(dep) = dep {
            args.extend(["--depends", dep]);
        }
        outside(&args);
        outside(&["ready", &format!("package/{}", name.to_lowercase())]);
    }
    let launch = |scene: &mut Scene, key: &str| {
        scene.w.ok::<call::PackageLaunch>(&LaunchPackage {
            project_id: Some(scene.project),
            package: key.into(),
            attempt: AttemptId::mint(),
        })
    };
    let id = launch(&mut scene, "package/hammer");
    scene.w.until("the hammer worker arrives", |m| {
        m.thought(id)
            .session_id
            .and_then(|s| m.session(s).terminal_id)
            .is_some()
    });
    let session = scene.w.model.thought(id).session_id.unwrap();
    let terminal = scene.w.model.session(session).terminal_id.unwrap();
    assert_eq!(
        scene.w.model.terminals[&terminal].worker,
        Some(WorkerKind::Package)
    );
    let mut screen = Screen::open(&scene.core, terminal);
    screen.until("fixture-agent");
    screen.line("event:ready");
    screen.line("event:turn_started");
    screen.line("write:hammer.txt:One ring");
    screen.line("event:turn_finished:Built: The hammer rings.");
    scene
        .w
        .until("a clean return keeps while the worker is idle", |m| {
            m.thought(id)
                .workdir
                .as_ref()
                .is_some_and(|w| w.changes == Changes::Kept)
        });
    assert_eq!(scene.w.model.session(session).state, SessionState::Idle);
    assert_eq!(
        fs::read_to_string(root.join("hammer.txt")).unwrap(),
        "One ring"
    );
    let second = launch(&mut scene, "package/chime");
    scene.w.until("the dependency's worker arrives", |m| {
        m.thought(second)
            .session_id
            .and_then(|s| m.session(s).terminal_id)
            .is_some()
    });
    assert!(
        scene
            .w
            .model
            .questions
            .values()
            .all(|q| q.state != QuestionState::Open)
    );
    fs::write(root.join("later.txt"), "Unrelated work").unwrap();
    git(&root, &["add", "later.txt"]);
    git(&root, &["commit", "-qm", "Unrelated work"]);
    scene.w.ok::<call::ThoughtSettle>(&Settle {
        id,
        attempt: AttemptId::mint(),
    });
    assert!(!root.join("hammer.txt").exists());
    assert_eq!(
        fs::read_to_string(root.join("later.txt")).unwrap(),
        "Unrelated work"
    );
    assert!(
        fs::read_to_string(root.join(".align52/project/packages/hammer.md"))
            .unwrap()
            .contains("State: ready")
    );
}

#[test]
fn automatic_keep_names_conflicts_in_the_worker_terminal_and_resumes_after_repair() {
    let (mut scene, root) = setup();
    let id = scene.w.ok::<call::PackageLaunch>(&LaunchPackage {
        project_id: Some(scene.project),
        package: "package/face".into(),
        attempt: AttemptId::mint(),
    });
    scene.w.until("the worker opens", |m| {
        m.thought(id)
            .session_id
            .and_then(|s| m.session(s).terminal_id)
            .is_some()
    });
    let session = scene.w.model.thought(id).session_id.unwrap();
    let terminal = scene.w.model.session(session).terminal_id.unwrap();
    let copy = PathBuf::from(&scene.w.model.thought(id).workdir.as_ref().unwrap().path);
    let mut screen = Screen::open(&scene.core, terminal);
    screen.until("fixture-agent");
    screen.line("event:ready");
    screen.line("event:turn_started");
    screen.line("write:clock.rs:Worker");
    screen.until("wrote:clock.rs");
    fs::write(root.join("clock.rs"), "Personal edit").unwrap();
    screen.line("event:turn_finished:Built: Clock.");
    scene.w.until("the session names its conflict", |m| {
        m.thought(id)
            .workdir
            .as_ref()
            .and_then(|w| w.conflict_files.as_deref())
            .is_some_and(|f| f == ["clock.rs"])
    });
    screen.until("Resolve the conflict in your working copy");
    assert_eq!(
        fs::read_to_string(root.join("clock.rs")).unwrap(),
        "Personal edit"
    );
    assert_eq!(fs::read_to_string(copy.join("clock.rs")).unwrap(), "Worker");
    assert!(
        scene
            .w
            .model
            .questions
            .values()
            .all(|q| q.state != QuestionState::Open)
    );
    // The destination edit becomes a commit. The fixture agent merges it into
    // its own branch and finishes the repair in its original visible terminal.
    git(&root, &["add", "clock.rs"]);
    git(&root, &["commit", "-qm", "Keep personal edit"]);
    git(&copy, &["merge", "-s", "ours", "--no-edit", "main"]);
    screen.line("write:clock.rs:Personal edit and worker change");
    screen.until("wrote:clock.rs");
    screen.line("event:turn_finished:Built: Clock reconciled.");
    scene.w.until("the repair is kept", |m| {
        m.thought(id)
            .workdir
            .as_ref()
            .is_some_and(|w| w.changes == Changes::Kept && w.conflict_files.is_none())
    });
    assert_eq!(
        fs::read_to_string(root.join("clock.rs")).unwrap(),
        "Personal edit and worker change"
    );
}

/// “Statistics”: a package run is named with its part, and the lines of the
/// project's commits are git's own numbers.
#[test]
fn statistics_name_each_run_by_its_part_and_count_the_lines_git_counts() {
    let (mut s, root) = setup();
    let id = s.w.ok::<call::PackageLaunch>(&request(s.project, "face"));
    returned(&mut s, id);
    let out = Command::new("git")
        .arg("-C")
        .arg(&root)
        .args(["log", "--numstat", "--format="])
        .output()
        .unwrap();
    let (mut added, mut removed) = (0u64, 0u64);
    for line in String::from_utf8(out.stdout).unwrap().lines() {
        let mut f = line.split('\t');
        if let (Some(Ok(a)), Some(Ok(d))) = (
            f.next().map(str::parse::<u64>),
            f.next().map(str::parse::<u64>),
        ) {
            added += a;
            removed += d;
        }
    }
    let args = align52_proto::ReadUsage {
        day: None,
        zone: 0,
        refresh: true,
        project: Some(s.project),
        from: None,
        to: None,
    };
    let until = std::time::Instant::now() + std::time::Duration::from_secs(20);
    let project = loop {
        let p = s.w.ok::<call::UsageRead>(&args).project.unwrap();
        let counted: u64 = p.lines.iter().map(|l| l.added).sum();
        if (p.runs.iter().any(|r| r.part.is_some()) && counted == added)
            || std::time::Instant::now() > until
        {
            break p;
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    };
    let run = project.runs.iter().find(|r| r.thought == id).unwrap();
    assert_eq!(
        (
            run.package.as_str(),
            run.part.as_deref(),
            run.agent.as_deref()
        ),
        ("package/face", Some("part/clock"), Some("fixture"))
    );
    assert!(run.started <= run.last);
    let commits = project
        .lines
        .iter()
        .filter(|l| l.from == align52_proto::LinesFrom::Commits);
    let counted = commits.fold((0, 0), |(a, d), l| (a + l.added, d + l.removed));
    assert_eq!(counted, (added, removed));
    assert!(added > 0);
}
