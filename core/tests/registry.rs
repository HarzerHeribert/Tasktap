//! “The code registry”: drive a real core and its CLI through project and session calls.
mod common;
use common::{Agent, EXE, Scene};
use std::{fs, path::Path, process::Command};
use tasktap_proto::*;

fn file(path: &str) -> CodePiece {
    CodePiece::File { path: path.into() }
}
fn put(root: &Path, path: &str, body: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, body).unwrap();
}
fn plan(root: &Path) {
    put(
        root,
        ".tasktap/project/parts.md",
        include_str!("fixtures/project-plan/parts.md"),
    );
}
fn map(s: &mut Scene, code: CodePiece, at: &str) {
    s.w.ok::<call::RegistryMap>(&MapCode {
        project_id: Some(s.project),
        code,
        at: at.into(),
    });
}
fn read(s: &mut Scene) -> RegistryPage {
    s.w.ok::<call::RegistryRead>(&ReadRegistry {
        project_id: s.project,
        cursor: None,
    })
}
fn hook(agent: &mut Agent, hook: PlanHook) -> PlanHookAnswer {
    agent
        .c
        .call::<call::SessionPlanHook>(&hook)
        .unwrap()
        .unwrap()
}
fn pre(agent: &mut Agent, paths: &[&str]) {
    assert!(
        hook(
            agent,
            PlanHook::Tool {
                cwd: None,
                writes: paths.iter().map(|p| p.to_string()).collect()
            }
        )
        .refuse
        .is_none()
    );
}
fn agree(s: &mut Scene, at: &str) {
    let rev =
        s.w.ok::<call::PlanRead>(&ReadPlan {
            since_record: None,
            project_id: Some(s.project),
            cursor: None,
            since: None,
        })
        .rev;
    s.w.ok::<call::PlanMarkAgreement>(&MarkAgreement {
        agreed: true,
        project_id: Some(s.project),
        at: at.into(),
        if_rev: rev,
    });
}

#[test]
fn a_single_tool_across_three_parts_inherits_without_naming_and_outside_edits_remain_visible() {
    let mut s = Scene::new("tt-registry");
    let root = s.data.0.join("app");
    plan(&root);
    for path in ["core/src.rs", "ui/tab.tsx", "speech.py", "old.rs"] {
        put(&root, path, "// original");
    }
    map(
        &mut s,
        CodePiece::Folder {
            path: "core/".into(),
        },
        "Core",
    );
    map(
        &mut s,
        CodePiece::Folder { path: "ui/".into() },
        "Workspace window",
    );
    map(&mut s, file("speech.py"), "Speech");
    agree(&mut s, "part/speech");
    let (_, session, mut agent) = s.launch("Edit three parts");
    pre(
        &mut agent,
        &["core/new.rs", "ui/tab.tsx", "speech.py", "old.rs"],
    );
    for path in ["core/new.rs", "ui/tab.tsx", "speech.py"] {
        put(&root, path, "// changed in session");
    }
    assert_eq!(hook(&mut agent, PlanHook::Stop).refuse, None);
    let rows = read(&mut s);
    for (path, owner) in [
        ("core/new.rs", "part/core"),
        ("ui/tab.tsx", "part/workspace-window"),
        ("speech.py", "part/speech"),
    ] {
        let row = rows.entries.iter().find(|r| r.code == file(path)).unwrap();
        assert!(
            matches!(&row.ownership, CodeOwnership::WithPart{at,last_session:Some(id),..} if at==owner && *id==session),
            "{row:?}"
        );
    }
    assert_eq!(rows.no_part_yet, 1);
    put(&root, "speech.py", "external = True");
    assert!(read(&mut s).entries.iter().any(|r|matches!(&r.ownership,CodeOwnership::ChangedOutside{at,agreed_hash:Some(h)} if at=="part/speech" && h.len()==64)));
    agree(&mut s, "part/speech");
    assert!(
        read(&mut s)
            .entries
            .iter()
            .all(|r| !matches!(r.ownership, CodeOwnership::ChangedOutside { .. }))
    );
    let portable = fs::read_to_string(root.join(".tasktap/project/code.json")).unwrap();
    assert!(!portable.contains(&session.uuid().to_string()) && !portable.contains("last_session"));
}

#[test]
fn a_stop_finishes_and_files_leave_when_placed_or_restored() {
    let mut s = Scene::new("tt-registry-stop");
    let root = s.data.0.join("app");
    plan(&root);
    put(&root, "existing.rs", "fn old() {}");
    let (_, _, mut agent) = s.launch("Add loose code");
    pre(&mut agent, &["new file.rs", "existing.rs"]);
    put(&root, "new file.rs", "fn new() {}");
    let stop = hook(&mut agent, PlanHook::Stop);
    assert_eq!(stop, PlanHookAnswer::default());
    let page = ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    };
    assert_eq!(
        s.w.ok::<call::PlanRead>(&page).activity.unwrap().unplaced["new file.rs"].len(),
        1
    );
    {
        let reason = hook(&mut agent, PlanHook::Prompt).context.unwrap();
        assert!(
            reason.contains("new file.rs")
                && reason.contains("tasktap project map")
                && !reason.contains("existing.rs")
        );
    }
    assert!(hook(&mut agent, PlanHook::Prompt).context.is_none());
    let output = Command::new(EXE)
        .current_dir(&root)
        .args([
            "project",
            "--as",
            "codex",
            "map",
            "./new file.rs",
            "--at",
            "Core",
        ])
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    assert_eq!(hook(&mut agent, PlanHook::Stop).refuse, None);
    assert!(
        s.w.ok::<call::PlanRead>(&page)
            .activity
            .is_none_or(|a| a.unplaced.is_empty())
    );
    assert_eq!(read(&mut s).no_part_yet, 1);
    pre(&mut agent, &["named.rs"]);
    put(&root, "named.rs", "fn sample() {}\n");
    assert_eq!(hook(&mut agent, PlanHook::Stop), PlanHookAnswer::default());
    assert!(
        hook(&mut agent, PlanHook::Prompt)
            .context
            .unwrap()
            .contains("named.rs")
    );
    map(
        &mut s,
        CodePiece::Symbol {
            path: "named.rs".into(),
            name: "sample".into(),
        },
        "Core",
    );
    assert_eq!(hook(&mut agent, PlanHook::Stop).refuse, None);
    assert_eq!(read(&mut s).no_part_yet, 1);
    pre(&mut agent, &["existing.rs"]);
    put(&root, "existing.rs", "fn changed() {}");
    assert_eq!(hook(&mut agent, PlanHook::Stop), PlanHookAnswer::default());
    assert!(
        s.w.ok::<call::PlanRead>(&page)
            .activity
            .unwrap()
            .unplaced
            .contains_key("existing.rs")
    );
    put(&root, "existing.rs", "fn old() {}");
    assert!(
        s.w.ok::<call::PlanRead>(&page)
            .activity
            .is_none_or(|a| a.unplaced.is_empty())
    );
    put(&root, "existing.rs", "fn someone_else() {}");
    assert!(
        s.w.ok::<call::PlanRead>(&page)
            .activity
            .is_none_or(|a| a.unplaced.is_empty())
    );
    pre(&mut agent, &["restart.rs"]);
    put(&root, "restart.rs", "fn saved() {}");
    assert_eq!(hook(&mut agent, PlanHook::Stop), PlanHookAnswer::default());
    drop(agent);
    drop(s.w);
    s.core.stop();
    let restarted = common::Core::start(&s.data.0);
    let files = restarted
        .watch()
        .ok::<call::PlanRead>(&page)
        .activity
        .unwrap()
        .unplaced;
    assert_eq!(
        files.keys().map(String::as_str).collect::<Vec<_>>(),
        ["restart.rs"]
    );
}

#[test]
fn symbols_follow_their_declaration_and_an_edit_marks_only_its_owner() {
    let mut s = Scene::new("tt-registry-symbol");
    let root = s.data.0.join("app");
    plan(&root);
    let body = "struct Clock;\nimpl Clock {\n    fn tick() {\n        println!(\"}\");\n    }\n}\nfn other() {}\n";
    put(&root, "clock.rs", body);
    map(&mut s, file("clock.rs"), "Core");
    let code = CodePiece::Symbol {
        path: "clock.rs".into(),
        name: "Clock::tick".into(),
    };
    map(&mut s, code.clone(), "Speech");
    agree(&mut s, "part/core");
    agree(&mut s, "part/speech");
    put(
        &root,
        "clock.rs",
        &format!("// extra line\n{}", body.replace("println!", "print!")),
    );
    let excerpt = s.w.ok::<call::RegistryShow>(&ShowCode {
        project_id: s.project,
        code: code.clone(),
    });
    assert_eq!(excerpt.first_line, 4);
    assert!(excerpt.text.contains("print!") && !excerpt.text.contains("other"));
    put(&root, "clock.rs", &body.replace("println!", "print!"));
    let rows = read(&mut s);
    assert!(
        rows.entries
            .iter()
            .any(|r| r.code == code && matches!(r.ownership, CodeOwnership::ChangedOutside { .. }))
    );
    assert!(rows.entries.iter().any(
        |r| r.code == file("clock.rs") && matches!(r.ownership, CodeOwnership::WithPart { .. })
    ));
}

#[test]
fn git_ignores_stay_out_and_tasktaps_own_unmapped_sources_are_counted_without_writing_a_map() {
    let mut s = Scene::new("tt-registry-open");
    let root = s.data.0.join("app");
    plan(&root);
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    // Use a disposable copy of exactly the source files Git lists in this checkout.
    let git = Command::new("git")
        .current_dir(repo)
        .args(["ls-files", "-z"])
        .output()
        .unwrap();
    assert!(git.status.success());
    let mut minimum = 0;
    for path in git
        .stdout
        .split(|c| *c == 0)
        .filter_map(|p| std::str::from_utf8(p).ok())
    {
        if path.ends_with(".rs") || path.ends_with(".tsx") || path.ends_with(".ts") {
            put(&root, path, "");
            minimum += 1;
        }
    }
    assert!(minimum > 100);
    assert!(
        Command::new("git")
            .current_dir(&root)
            .args(["init", "-q"])
            .status()
            .unwrap()
            .success()
    );
    put(&root, "core/.gitignore", "/target/\n");
    put(&root, "core/target/build.rs", "ignored");
    let first = read(&mut s);
    assert_eq!(first.no_part_yet, minimum);
    let mut total = first.entries.len();
    let mut next = first.next;
    while next.is_some() {
        let page = s.w.ok::<call::RegistryRead>(&ReadRegistry {
            project_id: s.project,
            cursor: next,
        });
        assert_eq!(page.no_part_yet, minimum);
        assert!(
            page.entries
                .iter()
                .all(|r| r.code != file("core/target/build.rs"))
        );
        total += page.entries.len();
        next = page.next;
    }
    assert_eq!(total, minimum as usize);
    assert!(!root.join(".tasktap/project/code.json").exists());
    let (_, _, mut agent) = s.launch("Read the plan");
    pre(&mut agent, &["core/target/build.rs"]);
    put(&root, "core/target/build.rs", "changed build output");
    assert_eq!(hook(&mut agent, PlanHook::Stop).refuse, None);
    let rejected = s.w.refused::<call::RegistryMap>(&MapCode {
        project_id: Some(s.project),
        code: file("core/target/build.rs"),
        at: "Core".into(),
    });
    assert!(rejected.to_string().contains("Git ignores"), "{rejected:?}");
}

#[test]
fn interleaved_tools_keep_both_files_and_a_failed_write_does_not_claim_an_external_edit() {
    let mut s = Scene::new("tt-registry-tools");
    let root = s.data.0.join("app");
    plan(&root);
    put(&root, "same.rs", "// before");
    map(&mut s, file("same.rs"), "Core");
    let (_, _, mut agent) = s.launch("Parallel tools");
    pre(&mut agent, &["one.rs"]);
    pre(&mut agent, &["two.rs"]);
    put(&root, "one.rs", "fn first() {}");
    put(&root, "two.rs", "fn second() {}");
    for path in ["two.rs", "one.rs"] {
        hook(
            &mut agent,
            PlanHook::Wrote {
                cwd: None,
                writes: vec![path.into()],
                failed: false,
            },
        );
    }
    pre(&mut agent, &["same.rs"]);
    let live = s.w.ok::<call::ProjectLive>(&WatchCode {
        project_id: s.project,
        since: None,
    });
    assert!(
        live.marks
            .iter()
            .any(|m| m.at == "part/core" && m.word == LiveWord::Building && m.terminal.is_some())
    );
    hook(
        &mut agent,
        PlanHook::Wrote {
            cwd: None,
            writes: vec!["same.rs".into()],
            failed: true,
        },
    );
    put(&root, "same.rs", "// saved by editor");
    assert_eq!(hook(&mut agent, PlanHook::Stop), PlanHookAnswer::default());
    let note = hook(&mut agent, PlanHook::Prompt).context.unwrap();
    assert!(note.contains("one.rs") && note.contains("two.rs"));
    assert!(
        read(&mut s)
            .entries
            .iter()
            .any(|r| r.code == file("same.rs")
                && matches!(r.ownership, CodeOwnership::ChangedOutside { .. }))
    );
}
