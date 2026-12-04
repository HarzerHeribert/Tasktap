//! “The plan in the core” from a second process: a window, an external
//! editor and the actual command all use one temporary project's files.
mod common;
use common::{Core, EXE, Folder};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
    time::Duration,
};
use tasktap_core::client::Client;
use tasktap_proto::*;

fn cli(cwd: &Path, args: &[&str]) -> Output {
    Command::new(EXE)
        .arg("project")
        .env("CODEX_THREAD_ID", "fixture-drawer")
        .env_remove("CLAUDECODE")
        .env_remove("CURSOR_AGENT")
        .env_remove("GEMINI_CLI")
        .env_remove("OPENCODE")
        .args(args)
        .current_dir(cwd)
        .env_remove("TASKTAP_SOCKET")
        .env_remove("TASKTAP_TOKEN")
        .output()
        .unwrap()
}
fn stdout(out: Output) -> String {
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).unwrap()
}
fn copy(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let dest = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &dest)
        } else {
            fs::copy(entry.path(), dest).unwrap();
        }
    }
}
fn example(root: &Path) {
    copy(
        // A frozen sample, not the repository's own plan: that plan is in use and changes with every proposal and pin.
        &Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/project-plan"),
        &root.join(".tasktap/project"),
    );
    // The repository's own board is the owner's working state, not part of the example.
    let _ = fs::remove_dir_all(root.join(".tasktap/project/board"));
}
fn git(root: &Path, args: &[&str]) -> String {
    stdout(
        Command::new("git")
            .arg("-c")
            .arg("user.name=Test")
            .arg("-c")
            .arg("user.email=test@example.invalid")
            .arg("-c")
            .arg("commit.gpgsign=false")
            .arg("-c")
            .arg("core.hooksPath=/nonexistent")
            .args(args)
            .current_dir(root)
            .output()
            .unwrap(),
    )
}
fn ok<C: Call>(client: &mut Client, args: &C::Args) -> C::Result {
    client.call::<C>(args).unwrap().unwrap()
}
struct Bench {
    device: Client,
    id: ProjectId,
    root: PathBuf,
    _core: Core,
    _data: Folder,
}
impl Bench {
    fn new() -> Self {
        let data = Folder::new("tt-plan");
        let root = data.0.join("app");
        example(&root);
        Self::open(root, data)
    }
    fn open(root: PathBuf, data: Folder) -> Self {
        let core = Core::start(&data);
        let mut device = core.device();
        let id = ok::<call::ProjectAdd>(
            &mut device,
            &AddProject {
                id: ProjectId::mint(),
                folder: root.to_str().unwrap().into(),
                name: None,
                create: false,
            },
        );
        Self {
            device,
            id,
            root,
            _core: core,
            _data: data,
        }
    }
    fn read(&mut self) -> PlanPage {
        ok::<call::PlanRead>(
            &mut self.device,
            &ReadPlan {
                since_record: None,
                project_id: Some(self.id),
                since: None,
                cursor: None,
            },
        )
    }
    fn wait(&mut self, rev: Rev) {
        self.device
            .send(&call::PlanRead::request(
                CallId(900),
                &ReadPlan {
                    since_record: None,
                    project_id: Some(self.id),
                    since: Some(rev),
                    cursor: None,
                },
            ))
            .unwrap();
    }
    fn updated(&mut self) -> PlanPage {
        let Frame::Control(Control::Reply(reply)) = self.device.recv().unwrap() else {
            panic!("expected plan reply")
        };
        assert_eq!(reply.id, CallId(900));
        call::PlanRead::result(reply.outcome).unwrap()
    }
}
fn item<'a>(page: &'a PlanPage, key: &str) -> &'a PlanItem {
    page.items.iter().find(|i| i.element.key == key).unwrap()
}

#[test]
fn main_worker_and_independent_clone_read_their_owning_project() {
    let tmp = Folder::new("tt-plan-worker");
    let main = tmp.0.join("main");
    example(&main);
    fs::write(
        main.join(".tasktap/project/flow/._project-surface.md"),
        [0xff],
    )
    .unwrap();
    git(&main, &["init", "-b", "main"]);
    git(&main, &["add", ".tasktap"]);
    git(&main, &["commit", "-m", "Tasktap plan"]);
    let copy = tmp.0.join("worktrees/abcdef012345");
    git(
        &main,
        &[
            "worktree",
            "add",
            "-b",
            "tasktap/abcdef012345",
            copy.to_str().unwrap(),
        ],
    );
    let other = tmp.0.join("another");
    git(&main, &["clone", ".", other.to_str().unwrap()]);
    let parts = ".tasktap/project/parts.md";
    let original = fs::read_to_string(main.join(parts)).unwrap();
    fs::write(
        main.join(parts),
        format!("{original}\n## Main only\nKey: part/main-only\n\nA new part.\n"),
    )
    .unwrap();
    let main_text = stdout(cli(&main, &["read"]));
    for (folder, present) in [(&copy, true), (&other, false)] {
        let text = stdout(cli(&folder.join(".tasktap/project"), &["read"]));
        assert_eq!(text.contains("## Main only"), present);
        assert!(text.contains("## Workspace window") && text.contains("The contract"));
        if present {
            assert_eq!(text, main_text);
        }
    }
    fs::write(copy.join("test.svg"), "<svg/>").unwrap();
    stdout(cli(
        &copy,
        &[
            "show",
            "test.svg",
            "--at",
            "Core",
            "--says",
            "The core appears.",
        ],
    ));
    assert!(!main.join(".tasktap/project/proposals").exists());
    assert!(
        fs::read_to_string(main.join(parts))
            .unwrap()
            .contains("The core appears.")
    );
    assert!(!copy.join(".tasktap/project/proposals").exists());
}

#[test]
fn external_save_wakes_the_window_and_only_the_changed_agreement_breaks() {
    let mut b = Bench::new();
    let original = "Owner first\r\n\r\n<!-- tasktap:project -->\r\nObsolete.\r\n<!-- /tasktap:project -->\r\nOwner last";
    fs::write(b.root.join("AGENTS.md"), original).unwrap();
    let first = b.read();
    let rev = ok::<call::PlanMarkAgreement>(
        &mut b.device,
        &MarkAgreement {
            agreed: true,
            project_id: Some(b.id),
            at: "part/core".into(),
            if_rev: first.rev,
        },
    )
    .rev;
    let initial = b.read();
    assert_eq!(item(&initial, "part/core").agreement, Agreement::Agreed);
    b.wait(rev);
    // Ensure the read is already waiting when a different process saves by rename.
    std::thread::sleep(Duration::from_millis(150));
    let file = b.root.join(".tasktap/project/parts.md");
    let raw = fs::read_to_string(&file)
        .unwrap()
        .replace("The Rust service", "The local service");
    fs::write(
        file.with_extension("new"),
        format!("{raw}\n## Editor\nKey: part/editor\n\nFrom a file.\n"),
    )
    .unwrap();
    fs::rename(file.with_extension("new"), file).unwrap();
    let updated = b.updated();
    assert_eq!(item(&updated, "part/editor").element.text, "From a file.");
    assert_eq!(item(&updated, "part/core").agreement, Agreement::Changed);
    let agents = fs::read_to_string(b.root.join("AGENTS.md")).unwrap();
    assert_eq!(
        agents
            .matches("Show the plan where a picture says it faster")
            .count(),
        1
    );
    for line in [
        "Ask in your terminal, in plain words, and only what only the person can answer.",
        "A rule needs a ground",
        // The owner's rule from an earlier project: a point says what would go wrong if it were ignored.
        "A point says what would go wrong if it were ignored.",
    ] {
        assert_eq!(agents.matches(line).count(), 1, "{line} in {agents}");
    }
    assert!(agents.starts_with("Owner first\r\n\r\n<!-- tasktap:project -->\r\n"));
    assert!(agents.ends_with("<!-- /tasktap:project -->\r\nOwner last"));
    assert!(agents.contains("Workspace window, Editor.") && !agents.contains("Obsolete."));
    let mut purpose = item(&updated, "purpose").element.clone();
    purpose.text = "Give every part a name.".into();
    let change = EditPlan {
        project_id: Some(b.id),
        if_rev: Some(updated.rev),
        edit: PlanEdit::Write {
            element: purpose,
            after: None,
        },
    };
    ok::<call::PlanWrite>(&mut b.device, &change);
    assert_eq!(
        fs::read_to_string(b.root.join(".tasktap/project/purpose.md")).unwrap(),
        "# Purpose\nBy: person\n\nGive every part a name.\n"
    );
    assert_eq!(
        b.device
            .call::<call::PlanWrite>(&change)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
}

#[test]
fn pictures_keep_the_agreed_bytes_until_take_and_name_each_refusal() {
    let mut b = Bench::new();
    for (flags, message) in [
        (
            vec![],
            "The picture needs a place and a sentence. Use --at <element> and --says <sentence>.",
        ),
        (
            vec!["--at", "Core"],
            "The picture needs a sentence. Use --says <sentence>.",
        ),
        (
            vec!["--says", "A service."],
            "The picture needs a place. Use --at <element>.",
        ),
    ] {
        let mut args = vec!["show", "absent.svg"];
        args.extend(flags);
        let out = cli(&b.root, &args);
        assert_eq!(out.status.code(), Some(1));
        assert!(out.stdout.is_empty());
        assert_eq!(out.stderr, format!("tasktap: {message}\n").as_bytes());
    }
    let show = |root: &Path, caption: &str| {
        cli(
            root,
            &["show", "map.svg", "--at", "Core", "--says", caption],
        )
    };
    fs::write(b.root.join("map.svg"), "one").unwrap();
    stdout(show(&b.root, "One service."));
    assert_eq!(item(&b.read(), "part/core").element.pictures.len(), 1);
    stdout(cli(&b.root, &["agree", "part/core"]));
    let agreed = b.read();
    let original = &item(&agreed, "part/core").element.pictures[0].file;
    assert_eq!(item(&agreed, "part/core").agreement, Agreement::Agreed);
    fs::write(b.root.join("map.svg"), "two").unwrap();
    assert_eq!(
        show(&b.root, " One service. ").stderr,
        b"tasktap: The picture changed. Change its sentence with --says <sentence>.\n"
    );
    stdout(show(&b.root, "Two services."));
    assert_eq!(fs::read_to_string(b.root.join(original)).unwrap(), "one");
    assert_eq!(item(&b.read(), "part/core").agreement, Agreement::Changed);
    stdout(cli(&b.root, &["agree", "part/core"]));
    let page = b.read();
    let picture = &item(&page, "part/core").element.pictures[0];
    assert_eq!(picture.sentence, "Two services.");
    b.wait(page.rev);
    fs::write(b.root.join(&picture.file), "external").unwrap();
    assert_eq!(
        item(&b.updated(), "part/core").agreement,
        Agreement::Changed
    );
}

#[test]
fn writes_keep_keys_anchors_and_order_and_can_be_taken_back() {
    let mut b = Bench::new();
    stdout(cli(&b.root, &["part", "Core", "--says", "Another part."]));
    let ambiguous = cli(
        &b.root,
        &["show", "unused", "--at", "Core", "--says", "A picture."],
    );
    assert_eq!(ambiguous.stderr,b"tasktap: Several elements are named Core. Use one of these keys: part/core, part/core-2.\n");
    stdout(cli(&b.root, &["step", "Compare", "--after", "Point"]));
    let page = b.read();
    let keys: Vec<_> = page.items.iter().map(|i| i.element.key.as_str()).collect();
    let at = keys
        .iter()
        .position(|k| *k == "flow/project-surface/point")
        .unwrap();
    assert_eq!(
        &keys[at + 1..at + 3],
        ["flow/project-surface/compare", "flow/project-surface/agree"]
    );
    stdout(cli(&b.root, &["step", "Inspect", "--at", "part/core"]));
    let latest: ProjectRecord =
        serde_json::from_str(stdout(cli(&b.root, &["record"])).lines().next().unwrap()).unwrap();
    stdout(cli(&b.root, &["take-back", &latest.id]));
    assert!(!b.read().items.iter().any(|i| i.element.name == "Inspect"));
}

#[test]
fn agent_instructions_follow_the_last_plan_file_and_missing_keys_explain_recovery() {
    let mut b = Bench::new();
    let agents = b.root.join("AGENTS.md");
    fs::write(&agents, "Meine Regeln.\n").unwrap();
    let settings = ProjectOptions {
        project_id: b.id,
        set: Some(ProjectSettings {
            agents_md: true,
            plan_in_git: true,
        }),
    };
    ok::<call::SettingsProject>(&mut b.device, &settings);
    assert!(fs::read_to_string(&agents).unwrap().contains("Purpose:"));
    let no_key = cli(&b.root, &["read", "--at", "part/l’été\n欠席"]);
    assert_eq!(no_key.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&no_key.stderr).contains("tasktap project read"));
    assert_eq!(String::from_utf8_lossy(&no_key.stderr).lines().count(), 1);
    let record = ReadRecord {
        project_id: Some(b.id),
        before: None,
        decisions: false,
    };
    // Observe both sides of the deletion even if the watcher coalesces its events.
    ok::<call::PlanRecord>(&mut b.device, &record);
    fs::remove_dir_all(b.root.join(".tasktap/project")).unwrap();
    let removed = ok::<call::PlanRecord>(&mut b.device, &record);
    let outside = cli(&b.root, &["read"]);
    assert_eq!(outside.status.code(), Some(78), "{outside:?}");
    assert!(String::from_utf8_lossy(&outside.stderr).contains("Run it from"));
    assert!(!b.root.join(".tasktap/project").exists());
    assert!(
        removed
            .lines
            .iter()
            .any(|row| row.place == "purpose" && row.who == "outside" && row.action == "removed")
    );
    ok::<call::SettingsProject>(&mut b.device, &settings);
    assert_eq!(fs::read_to_string(&agents).unwrap(), "Meine Regeln.\n");
}

#[test]
fn a_full_read_includes_a_written_part_and_its_multiline_sentence() {
    let b = Bench::new();
    let title = "L’été à Köln";
    stdout(cli(
        &b.root,
        &["part", title, "--says", "Première ligne\nDeuxième ligne."],
    ));
    let read = stdout(cli(&b.root, &["read"]));
    assert!(read.contains(title) && read.contains("Première ligne\nDeuxième ligne."));
    assert!(!read.contains("## Proposal"));
}

#[test]
fn git_options_preserve_personal_files_and_the_plan_follows_checkout() {
    let mut b = Bench::new();
    b.read();
    git(&b.root, &["init", "-b", "main"]);
    fs::write(b.root.join("AGENTS.md"), "Keep my words.\n").unwrap();
    fs::write(b.root.join(".gitignore"), "mine\n").unwrap();
    let set = |b: &mut Bench, on| {
        ok::<call::SettingsProject>(
            &mut b.device,
            &ProjectOptions {
                project_id: b.id,
                set: Some(ProjectSettings {
                    agents_md: on,
                    plan_in_git: on,
                }),
            },
        )
    };
    set(&mut b, false);
    assert!(
        Command::new("git")
            .args(["check-ignore", "-q", ".tasktap/project/purpose.md"])
            .current_dir(&b.root)
            .status()
            .unwrap()
            .success()
    );
    assert_eq!(
        fs::read_to_string(b.root.join("AGENTS.md")).unwrap(),
        "Keep my words.\n"
    );
    set(&mut b, true);
    assert_eq!(
        fs::read_to_string(b.root.join(".gitignore")).unwrap(),
        "mine\n"
    );
    git(&b.root, &["add", ".tasktap"]);
    git(&b.root, &["commit", "-m", "First"]);
    git(&b.root, &["switch", "-c", "second"]);
    fs::write(
        b.root.join(".tasktap/project/purpose.md"),
        "# Purpose\n\nSecond branch.\n",
    )
    .unwrap();
    git(&b.root, &["add", ".tasktap"]);
    git(&b.root, &["commit", "-m", "Second"]);
    let page = b.read();
    assert_eq!(item(&page, "purpose").element.text, "Second branch.");
    let mut revision = page.rev;
    for (branch, purpose) in [
        ("main", "Tasktap gives"),
        ("second", "Second branch."),
        ("main", "Tasktap gives"),
    ] {
        b.wait(revision);
        git(&b.root, &["switch", branch]);
        let updated = b.updated();
        assert!(item(&updated, "purpose").element.text.starts_with(purpose));
        revision = updated.rev;
    }
}

#[test]
fn a_checkout_does_not_publish_the_gap_between_two_versions_of_purpose() {
    let mut b = Bench::new();
    git(&b.root, &["init", "-b", "main"]);
    let first = b.read();
    let mut record_device = b._core.device();
    let args = ReadRecord {
        project_id: Some(b.id),
        before: None,
        decisions: false,
    };
    ok::<call::PlanRecord>(&mut record_device, &args);
    let lock = b.root.join(".git/index.lock");
    fs::write(&lock, "").unwrap();
    let path = b.root.join(".tasktap/project/purpose.md");
    fs::remove_file(&path).unwrap();
    b.wait(first.rev);
    record_device
        .send(&call::PlanRecord::request(CallId(54), &args))
        .unwrap();
    // Leave the old path absent long enough for the registered watcher to read it.
    std::thread::sleep(Duration::from_millis(120));
    fs::write(&path, "# Purpose\n\nUse the new branch.\n").unwrap();
    fs::remove_file(lock).unwrap();
    let next = b.updated();
    assert_eq!(item(&next, "purpose").element.text, "Use the new branch.");
    let Frame::Control(Control::Reply(reply)) = record_device.recv().unwrap() else {
        panic!("expected Record")
    };
    let observed = call::PlanRecord::result(reply.outcome).unwrap();
    assert!(
        !observed
            .lines
            .iter()
            .any(|r| r.place == "purpose" && r.action == "removed")
    );
    let record = ok::<call::PlanRecord>(
        &mut b.device,
        &ReadRecord {
            project_id: Some(b.id),
            before: None,
            decisions: false,
        },
    );
    assert!(
        !record
            .lines
            .iter()
            .any(|r| r.place == "purpose" && r.action == "removed")
    );
}

#[test]
fn an_abandoned_git_index_lock_still_allows_a_stable_plan_to_open() {
    let mut b = Bench::new();
    git(&b.root, &["init", "-b", "main"]);
    fs::write(b.root.join(".git/index.lock"), "").unwrap();
    let page = b.read();
    assert!(
        item(&page, "purpose")
            .element
            .text
            .starts_with("Tasktap gives")
    );
}

#[test]
fn questions_have_a_sentence_and_reject_answer_options() {
    let mut b = Bench::new();
    let refused = cli(
        &b.root,
        &[
            "question",
            "--at",
            "part/core",
            "Which colour?",
            "--answer",
            "Blue",
        ],
    );
    assert!(!refused.status.success());
    assert!(String::from_utf8_lossy(&refused.stderr).contains("--answer"));
    let output = stdout(cli(
        &b.root,
        &["question", "--at", "part/core", "Which colour?"],
    ));
    let page = b.read();
    let e = page
        .items
        .iter()
        .find(|i| i.element.name == "Which colour?")
        .unwrap();
    assert!(output.contains(&e.element.key));
    assert_eq!(e.element.text, "Which colour?");
    assert!(matches!(&e.element.body, ElementBody::Question{at} if at=="part/core"));
    let path = b.root.join(".tasktap/project/open.md");
    let words = fs::read_to_string(&path).unwrap().replace(
        "Key: open/large-media",
        "Key: open/large-media\nAnswer: Old choice",
    );
    fs::write(&path, &words).unwrap();
    let page = b.read();
    let old = item(&page, "open/large-media");
    assert!(!serde_json::to_string(old).unwrap().contains("Old choice"));
    assert_eq!(fs::read_to_string(path).unwrap(), words);
}

#[test]
fn a_real_terminal_uses_its_project_and_publishes_its_picture() {
    let mut b = Bench::new();
    let terminal = TerminalId::mint();
    let start = |args: &[&str]| {
        // The terminal has no shared temporary folder in which to open a
        // writer lock. It can still ask the service to place its picture.
        #[cfg(unix)]
        let prefix = vec![
            "/usr/bin/env".into(),
            format!("TMPDIR={}", b.root.join("absent-temp-folder").display()),
        ];
        #[cfg(not(unix))]
        let prefix = Vec::<String>::new();
        Some(StartTerminal {
            project: Some(b.id),
            argv: prefix
                .into_iter()
                .chain(std::iter::once(EXE.to_owned()))
                .chain(args.iter().map(|s| s.to_string()))
                .collect(),
            title: None,
            agent: None,
        })
    };
    let mut read = common::Screen::start(&b._core, terminal, start(&["project", "read"]));
    read.until_bytes(b"## Workspace window");
    fs::write(b.root.join("screen.svg"), "<svg/>").unwrap();
    let terminal = TerminalId::mint();
    let mut show = common::Screen::start(
        &b._core,
        terminal,
        start(&[
            "project",
            "show",
            "screen.svg",
            "--at",
            "Core",
            "--says",
            "The core has a terminal.",
        ]),
    );
    show.until_bytes(b"on part/core.");
    let mut view = b._core.watch();
    view.until("the terminal has its picture", |m| {
        m.previews.values().any(|p| p.terminal_id == terminal)
    });
    let page = b.read();
    assert_eq!(item(&page, "part/core").element.pictures.len(), 1);
}

// “The picture panel”: Codex may keep Tasktap credentials out of its shell.
// Only its authenticated hook sees the terminal. The CLI's receipt is public.
#[cfg(unix)]
#[test]
fn a_codex_hook_opens_the_existing_external_picture_in_its_own_terminal() {
    let mut b = Bench::new();
    fs::write(b.root.join("key.svg"), "<svg/>").unwrap();
    let output = stdout(cli(
        &b.root,
        &["show", "key.svg", "--at", "Core", "--says", "A key."],
    ));
    assert_eq!(output.lines().count(), 1);
    let event = serde_json::json!({
        "hook_event_name":"PostToolUse", "tool_name":"Bash",
        "tool_input":{"command":"tasktap project show key.svg --at Core --says 'A key.'"},
        "tool_response":output
    });
    fs::write(b.root.join("posted.json"), event.to_string()).unwrap();
    let terminal = TerminalId::mint();
    let mut screen = common::Screen::start(
        &b._core,
        terminal,
        Some(StartTerminal {
            project: Some(b.id),
            argv: vec![
                "/bin/sh".into(),
                "-c".into(),
                r#""$1" hook codex < posted.json"#.into(),
                "hook".into(),
                EXE.into(),
            ],
            title: None,
            agent: None,
        }),
    );
    screen.ended();
    let mut view = b._core.watch();
    view.until("the posted drawing belongs beside this terminal", |m| {
        m.previews.values().any(|p| p.terminal_id == terminal)
    });
    let preview = view
        .model
        .previews
        .values()
        .find(|p| p.terminal_id == terminal)
        .unwrap();
    let panel = ok::<call::PictureReview>(&mut b.device, &Ref { id: preview.id }).unwrap();
    assert!(
        b.read()
            .items
            .iter()
            .any(|item| item.element.key == panel.shown.at)
    );
    assert_eq!(panel.shown.at, "part/core");
}

#[test]
fn page_cursors_cover_the_whole_revision_and_a_new_read_replaces_the_wait() {
    let mut b = Bench::new();
    let mut text = String::from("# Parts\n");
    for i in 0..80 {
        text.push_str(&format!(
            "\n## Part {i}\nKey: part/item-{i}\n\n{}\n",
            "a".repeat(15500)
        ));
    }
    fs::write(b.root.join(".tasktap/project/parts.md"), text).unwrap();
    let first = b.read();
    let cursor = first.next.unwrap();
    let mut next = ReadPlan {
        since_record: None,
        project_id: Some(b.id),
        since: None,
        cursor: Some(cursor),
    };
    let second = ok::<call::PlanRead>(&mut b.device, &next);
    assert!(second.next.is_none());
    assert_eq!(
        first
            .items
            .iter()
            .chain(&second.items)
            .filter(|i| i.element.body == ElementBody::Part)
            .count(),
        80
    );
    fs::write(
        b.root.join(".tasktap/project/purpose.md"),
        "# Purpose\n\nAnother revision.\n",
    )
    .unwrap();
    assert_eq!(
        b.device
            .call::<call::PlanRead>(&next)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    let current = b.read();
    b.wait(current.rev);
    next.cursor = None;
    b.device
        .send(&call::PlanRead::request(CallId(901), &next))
        .unwrap();
    let Frame::Control(Control::Reply(old)) = b.device.recv().unwrap() else {
        panic!()
    };
    assert_eq!(old.id, CallId(900));
    assert_eq!(
        call::PlanRead::result(old.outcome).unwrap_err().code,
        Code::Gone
    );
    let Frame::Control(Control::Reply(fresh)) = b.device.recv().unwrap() else {
        panic!()
    };
    assert_eq!(fresh.id, CallId(901));
    assert_eq!(
        call::PlanRead::result(fresh.outcome).unwrap().rev,
        current.rev
    );
}

#[test]
fn named_outside_question_is_visible_only_at_its_element() {
    let mut b = Bench::new();
    stdout(cli(
        &b.root,
        &["--as", "claude", "question", "--at", "Core", "Which form?"],
    ));
    let page = b.read();
    let entry = page
        .items
        .iter()
        .find(|i| i.element.name == "Which form?")
        .unwrap();
    assert_eq!(
        entry.element.author,
        Some(PlanAuthor::Agent {
            agent: "claude".into()
        })
    );
    assert!(b._core.watch().model.questions.is_empty());
}

#[test]
fn take_can_move_a_step_to_another_parts_file_and_seal_it() {
    let mut b = Bench::new();
    let page = b.read();
    let key = "flow/project-surface/point";
    let mut step = item(&page, key).element.clone();
    step.body = ElementBody::Step {
        part: "part/core".into(),
        flow: None,
        ties: vec![],
        by: None,
        with: None,
    };
    let edit = EditPlan {
        project_id: Some(b.id),
        if_rev: Some(page.rev),
        edit: PlanEdit::Write {
            element: step,
            after: None,
        },
    };
    ok::<call::PlanWrite>(&mut b.device, &edit);
    let page = b.read();
    assert_eq!(item(&page, key).agreement, Agreement::Unagreed);
    assert!(
        !fs::read_to_string(b.root.join(".tasktap/project/flow/project-surface.md"))
            .unwrap()
            .contains(key)
    );
    assert!(
        fs::read_to_string(b.root.join(".tasktap/project/flow/core.md"))
            .unwrap()
            .contains(key)
    );
}

#[test]
fn an_empty_project_creates_its_first_files_and_keeps_its_local_settings() {
    let data = Folder::new("tt-plan-empty");
    let root = data.0.join("project");
    let id = ProjectId::mint();
    let read = ReadPlan {
        since_record: None,
        project_id: Some(id),
        since: None,
        cursor: None,
    };
    {
        let core = Core::start(&data);
        let mut c = core.device();
        ok::<call::ProjectAdd>(
            &mut c,
            &AddProject {
                id,
                folder: root.to_string_lossy().into_owned(),
                name: None,
                create: true,
            },
        );
        let empty = ok::<call::PlanRead>(&mut c, &read);
        assert!(empty.items.is_empty());
        assert_eq!(std::fs::read_dir(&root).unwrap().count(), 0);
        let write = EditPlan {
            project_id: Some(id),
            if_rev: Some(empty.rev),
            edit: PlanEdit::Write {
                element: PlanElement {
                    author: None,
                    key: "purpose".into(),
                    name: "Purpose".into(),
                    text: "Read a new project.".into(),
                    body: ElementBody::Purpose,
                    pictures: vec![],
                },
                after: None,
            },
        };
        ok::<call::PlanWrite>(&mut c, &write);
        ok::<call::SettingsProject>(
            &mut c,
            &ProjectOptions {
                project_id: id,
                set: Some(ProjectSettings {
                    agents_md: false,
                    plan_in_git: false,
                }),
            },
        );
        assert!(!root.join("AGENTS.md").exists());
    }
    let core = Core::start(&data);
    let mut c = core.device();
    let set = ok::<call::SettingsProject>(
        &mut c,
        &ProjectOptions {
            project_id: id,
            set: None,
        },
    );
    assert!(!set.agents_md && !set.plan_in_git);
    assert_eq!(
        item(&ok::<call::PlanRead>(&mut c, &read), "purpose")
            .element
            .text,
        "Read a new project."
    );
    assert!(!root.join(".git").exists() && !root.join("AGENTS.md").exists());
    assert!(stdout(cli(&root, &["read"])).contains("Read a new project."));
}

#[test]
fn unfinished_ink_is_in_the_project_and_an_old_window_cannot_overwrite_it() {
    let mut b = Bench::new();
    let request = EditPad {
        project_id: b.id,
        set: None,
    };
    assert!(ok::<call::PicturePad>(&mut b.device, &request).is_none());
    let edit = EditPad {
        project_id: b.id,
        set: Some(ScratchPad {
            labels: vec![ScratchLabel {
                x: 12,
                y: 35,
                color: 1,
                text: "Has marks".into(),
            }],
            drawing: BoardId::mint(),
            part: String::new(),
            caption: String::new(),
            colors: vec![],
            names: vec![],
            shapes: vec![],
            strokes: vec![ScratchStroke {
                color: 0,
                weight: None,
                points: vec![(12, 35)],
            }],
            version: 0,
        }),
    };
    let saved = ok::<call::PicturePad>(&mut b.device, &edit).unwrap();
    assert_eq!(saved.version, 1);
    assert_eq!(
        b.device
            .call::<call::PicturePad>(&edit)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    assert_eq!(ok::<call::PicturePad>(&mut b.device, &request), Some(saved));
    assert!(b.root.join(".tasktap/project/scratch/pad.json").is_file());
    assert!(item(&b.read(), "part/core").element.pictures.is_empty());
}

#[test]
fn scratch_and_caption_survive_reopening_and_a_stale_scratch_cannot_replace_them() {
    let mut b = Bench::new();
    let mut draw = DrawPicture {
        project_id: b.id,
        drawing: BoardId::mint(),
        if_rev: b.read().rev,
        at: "part/core".into(),
        sentence: "The violet box is the service.".into(),
        svg: r#"<svg xmlns="http://www.w3.org/2000/svg"><rect width="20" height="10"/></svg>"#
            .into(),
    };
    let pic = ok::<call::PictureDraw>(&mut b.device, &draw);
    assert_eq!(
        fs::read_to_string(b.root.join(&pic.file)).unwrap(),
        draw.svg
    );
    assert_eq!(
        item(&b.read(), "part/core").element.pictures.as_slice(),
        std::slice::from_ref(&pic)
    );
    draw.svg = draw.svg.replace("20", "25");
    assert_eq!(
        b.device
            .call::<call::PictureDraw>(&draw)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    draw.if_rev = b.read().rev;
    assert_eq!(
        b.device
            .call::<call::PictureDraw>(&draw)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Invalid
    );
    draw.sentence = "The violet service is wider.".into();
    let revised = ok::<call::PictureDraw>(&mut b.device, &draw);
    assert_ne!(pic.file, revised.file);
    assert_eq!(item(&b.read(), "part/core").element.pictures, [revised]);
}

#[test]
fn taking_two_faces_with_the_same_export_name_keeps_both_views() {
    let mut b = Bench::new();
    for (view, caption) in [
        (DrawingView::Flow, "Review branches."),
        (DrawingView::Looks, "The review screen."),
    ] {
        fs::write(
            b.root.join("review.svg"),
            format!(
                "<svg data-view=\"{}\"><title>{caption}</title></svg>",
                serde_json::to_value(view).unwrap().as_str().unwrap()
            ),
        )
        .unwrap();
        stdout(cli(
            &b.root,
            &["show", "review.svg", "--at", "part/core", "--says", caption],
        ));
    }
    let page = b.read();
    let part = item(&page, "part/core");
    assert_eq!(part.agreement, Agreement::Unagreed);
    let views: Vec<_> = part.element.pictures.iter().map(|p| p.view).collect();
    assert_eq!(views, [Some(DrawingView::Flow), Some(DrawingView::Looks)]);
}

#[test]
fn token_file_save_wakes_the_look_strip() {
    let mut b = Bench::new();
    let file = b.root.join("ui/src/tokens.css");
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(&file, ":root{--ink:#000}").unwrap();
    let rev = b.read().rev;
    b.wait(rev);
    fs::write(file, ":root{--ink:#111}").unwrap();
    assert_ne!(b.updated().rev, rev);
}

#[test]
fn a_scoped_read_gives_the_drawer_its_steps_and_nested_decisions_once() {
    let b = Bench::new();
    let path = b.root.join(".tasktap/project/decided.md");
    let existing = fs::read_to_string(&path).unwrap_or_default();
    fs::write(path, format!("{existing}\n## One reply\nKey: decision/one-reply\nAt: flow/project-surface/agree\n\nKeep the person's reply.\n")).unwrap();
    let words = stdout(cli(&b.root, &["read", "--at", "Project surface"]));
    for line in [
        "flow/project-surface/agree",
        "The person takes the picture",
        "Keep the person's reply.",
    ] {
        assert!(words.contains(line), "missing {line}: {words}");
    }
    assert_eq!(words.matches("Keep the person's reply.").count(), 1);
    assert!(!words.contains("## Speech"));
}

#[test]
fn board_writes_share_the_plan_revision_and_pins_are_immediately_readable() {
    let mut b = Bench::new();
    let before = b.read();
    assert!(!b.root.join(".tasktap/project/board").exists());
    let out = stdout(cli(
        &b.root,
        &[
            "pin",
            "Keep the label",
            "--at",
            "Core",
            "--says",
            "Review the label",
        ],
    ));
    let key = out.trim();
    assert!(key.starts_with("pin/"));
    let after = b.read();
    assert_ne!(before.rev, after.rev);
    let pin = after.board.iter().find(|i| i.key == key).unwrap();
    assert_eq!(pin.part.as_deref(), Some("part/core"));
    assert_eq!(pin.pin.as_ref().unwrap().agent.as_deref(), Some("codex"));
    for args in [vec!["read"], vec!["read", "--at", key]] {
        let words = stdout(cli(&b.root, &args));
        assert!(
            words.contains(key) && words.contains("Keep the label") && words.contains("From codex")
        );
    }
    let words = stdout(cli(&b.root, &["read", "--at", "part/core"]));
    assert!(words.contains("Keep the label") && words.contains("board/pins/"));
    let mut edit = EditBoard {
        action: None,
        restore_order: None,
        plan: None,
        project_id: Some(b.id),
        if_rev: before.rev,
        put: vec![],
        remove: vec![key.into()],
    };
    assert_eq!(
        b.device
            .call::<call::BoardWrite>(&edit)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    edit.if_rev = after.rev;
    let removed = ok::<call::BoardWrite>(&mut b.device, &edit);
    assert!(!b.read().board.iter().any(|i| i.key == key));
    edit.if_rev = removed.rev;
    edit.put = vec![pin.clone()];
    edit.remove.clear();
    ok::<call::BoardWrite>(&mut b.device, &edit);
    let mut restored = after.board.clone();
    restored
        .iter_mut()
        .find(|p| p.key == key)
        .unwrap()
        .pin
        .as_mut()
        .unwrap()
        .author = Some(PlanAuthor::Person);
    assert_eq!(b.read().board, restored);
    edit.if_rev = b.read().rev;
    edit.remove = vec!["part/core".into()];
    assert_eq!(
        b.device
            .call::<call::BoardWrite>(&edit)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Invalid
    );
}

#[test]
fn shapes_put_through_the_board_edit_are_read_as_sentences() {
    let mut b = Bench::new();
    let shape = |key: &str, kind, at: (i32, i32), size: (i32, i32), says: &str| BoardItem {
        key: key.into(),
        x: at.0,
        y: at.1,
        part: None,
        by_person: None,
        scope: None,
        group: None,
        title: None,
        pin: Some(BoardPin {
            author: None,
            placed_by_person: None,
            says: says.into(),
            agent: None,
            body: PinBody::Shape {
                shape: kind,
                w: size.0,
                h: size.1,
                color: "blue".into(),
                weight: 2,
            },
            follows: None,
        }),
    };
    let rev = b.read().rev;
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            action: None,
            restore_order: None,
            plan: None,
            project_id: Some(b.id),
            if_rev: rev,
            put: vec![
                shape(
                    "pin/signed-in",
                    ShapeKind::Diamond,
                    (0, 0),
                    (120, 80),
                    "Signed in?",
                ),
                shape("pin/home", ShapeKind::Box, (300, 0), (120, 80), "Home"),
                shape("pin/yes", ShapeKind::Arrow, (125, 40), (170, 0), ""),
            ],
            remove: vec![],
        },
    );
    let words = stdout(cli(&b.root, &["read"]));
    assert!(
        words.contains("a diamond \"Signed in?\" with an arrow to the box \"Home\""),
        "{words}"
    );
    assert!(words.contains("an arrow from the diamond \"Signed in?\" to the box \"Home\""));
    let at = stdout(cli(&b.root, &["read", "--at", "pin/signed-in"]));
    assert!(
        at.contains("pin/signed-in — a diamond \"Signed in?\" with an arrow to the box \"Home\""),
        "{at}"
    );
    assert!(!at.contains("pin/home"));
}

#[test]
fn agreed_draw_back_keeps_the_board_position_and_reuses_the_part_picture() {
    let mut b = Bench::new();
    let rev = b.read().rev;
    let key = "pin/tea-sketch";
    let sketch = BoardItem {
        key: key.into(),
        x: 612,
        y: 318,
        part: Some("part/core".into()),
        by_person: None,
        scope: None,
        group: None,
        title: None,
        pin: Some(BoardPin {
            author: None,
            placed_by_person: None,
            agent: None,
            says: "The connection".into(),
            body: PinBody::Drawing {
                width: 180,
                pad: ScratchPad {
                    drawing: BoardId::mint(),
                    part: "part/core".into(),
                    version: 0,
                    caption: "The connection".into(),
                    labels: vec![],
                    colors: vec![],
                    names: vec!["Review".into()],
                    shapes: vec![],
                    strokes: vec![ScratchStroke {
                        color: 0,
                        weight: None,
                        points: vec![(10, 10), (15, 20)],
                    }],
                },
            },
            follows: None,
        }),
    };
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            action: None,
            restore_order: None,
            plan: None,
            project_id: Some(b.id),
            if_rev: rev,
            put: vec![sketch.clone()],
            remove: vec![],
        },
    );
    fs::write(
        b.root.join("clean.svg"),
        "<svg data-view=\"flow\"><title>Review</title></svg>",
    )
    .unwrap();
    stdout(cli(
        &b.root,
        &[
            "show",
            "clean.svg",
            "--at",
            "part/core",
            "--says",
            "Review the drawing",
        ],
    ));
    let page = b.read();
    let mut placed = page.board.iter().find(|i| i.key == key).unwrap().clone();
    placed.pin.as_mut().unwrap().body = PinBody::Picture {
        file: item(&page, "part/core").element.pictures[0].file.clone(),
    };
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            project_id: Some(b.id),
            if_rev: page.rev,
            put: vec![placed],
            remove: vec![],
            plan: None,
            action: None,
            restore_order: None,
        },
    );
    let after = b.read();
    let agreed = after.board.iter().find(|i| i.key == key).unwrap();
    assert_eq!(
        (agreed.x, agreed.y, agreed.part.as_ref()),
        (sketch.x, sketch.y, sketch.part.as_ref())
    );
    let pics = &item(&after, "part/core").element.pictures;
    assert_eq!(pics.len(), 1);
    assert_eq!(pics[0].view, Some(DrawingView::Flow));
    assert_eq!(
        agreed.pin.as_ref().unwrap().body,
        PinBody::Picture {
            file: pics[0].file.clone()
        }
    );
    let mut card = after
        .board
        .iter()
        .find(|i| i.key == "part/core")
        .unwrap()
        .clone();
    card.x += 77;
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            action: None,
            restore_order: None,
            plan: None,
            project_id: Some(b.id),
            if_rev: after.rev,
            put: vec![card],
            remove: vec![],
        },
    );
    assert_eq!(
        b.read().board.iter().find(|i| i.key == key).unwrap().x,
        sketch.x + 77
    );
}

#[test]
fn the_picture_tool_keeps_a_recording_on_its_part() {
    let mut b = Bench::new();
    let bytes = b"recorded frames";
    fs::write(b.root.join("timer.mp4"), bytes).unwrap();
    let key = stdout(cli(
        &b.root,
        &[
            "pin",
            "timer.mp4",
            "--at",
            "Core",
            "--says",
            "The timer rings.",
        ],
    ));
    let page = b.read();
    let pin = page.board.iter().find(|p| p.key == key.trim()).unwrap();
    assert_eq!(pin.part.as_deref(), Some("part/core"));
    let PinBody::Picture { file } = &pin.pin.as_ref().unwrap().body else {
        panic!("The recording should be a picture pin");
    };
    assert!(file.ends_with(".mp4"));
    assert_eq!(fs::read(b.root.join(file)).unwrap(), bytes);
}

#[test]
fn connections_survive_reopen_and_scoped_reads_include_attached_ends() {
    let mut b = Bench::new();
    let pin = stdout(cli(
        &b.root,
        &["pin", "Timer note", "--at", "Core", "--says", "Timer note"],
    ));
    assert!(b.read().board.iter().any(|item| item.key == pin.trim()));
    let key = stdout(cli(
        &b.root,
        &[
            "join",
            "Workspace window",
            pin.trim(),
            "--as",
            "refers",
            "to",
            "--says",
            "reads",
        ],
    ));
    b._core.stop();
    b._core = Core::start(&b._data);
    b.device = b._core.device();
    let line = b
        .read()
        .board
        .into_iter()
        .find(|i| i.key == key.trim())
        .unwrap();
    assert_eq!(line.pin.as_ref().unwrap().agent.as_deref(), Some("codex"));
    for part in ["Core", "Workspace window"] {
        let words = stdout(cli(&b.root, &["read", "--at", part]));
        assert!(
            words
                .trim_end()
                .ends_with("Workspace window refers to Timer note: reads"),
            "{words}"
        );
    }
    let file = b.root.join(format!(
        ".tasktap/project/board/pins/{}.json",
        key.trim().strip_prefix("pin/").unwrap()
    ));
    let mut old: serde_json::Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    old["body"].as_object_mut().unwrap().remove("relation");
    fs::write(file, serde_json::to_vec(&old).unwrap()).unwrap();
    assert!(
        stdout(cli(&b.root, &["read", "--at", "Core"]))
            .trim_end()
            .ends_with("Workspace window joins Timer note: reads")
    );
    assert!(
        !cli(
            &b.root,
            &["join", "Core", "Core", "--as", "joins", "--says", "self"]
        )
        .status
        .success()
    );
}

#[test]
fn an_agent_drafts_three_vision_lines_beside_an_existing_purpose() {
    let mut b = Bench::new();
    for (slug, sentence) in [
        ("for-whom", "The harbour crew."),
        ("done-when", "The next tide is visible."),
        ("left-out", "Weather forecasts."),
    ] {
        stdout(cli(&b.root, &["vision", slug, "--says", sentence]));
    }
    stdout(cli(
        &b.root,
        &["part", "Navigation light", "--says", "Find the beacon."],
    ));
    let page = b.read();
    assert!(
        page.items
            .iter()
            .any(|i| i.element.name == "Navigation light")
    );
    let read = stdout(cli(&b.root, &["read"]));
    for line in [
        "The harbour crew.",
        "The next tide is visible.",
        "Weather forecasts.",
    ] {
        assert!(read.contains(line));
    }
    let mut element = item(&page, "purpose").element.clone();
    element.text = "Track the next tide.".into();
    ok::<call::PlanWrite>(
        &mut b.device,
        &EditPlan {
            project_id: Some(b.id),
            if_rev: Some(page.rev),
            edit: PlanEdit::Write {
                element,
                after: None,
            },
        },
    );
    let count = |b: &mut Bench| {
        ok::<call::PlanFacts>(
            &mut b.device,
            &ReadStages {
                project_id: Some(b.id),
                after: None,
            },
        )
        .vision_lines_written
        .unwrap()
    };
    assert_eq!(count(&mut b), 4);
    let file = b.root.join(".tasktap/project/vision.md");
    fs::write(
        &file,
        fs::read_to_string(&file)
            .unwrap()
            .replace("Weather forecasts.", "Fishing forecasts."),
    )
    .unwrap();
    assert_eq!(count(&mut b), 4);
}

#[test]
fn record_keeps_writes_decisions_replacements_and_observed_edits_once() {
    let mut b = Bench::new();
    let record = |root: &Path, decisions| -> Vec<ProjectRecord> {
        let words = if decisions {
            vec!["record", "decisions"]
        } else {
            vec!["record"]
        };
        stdout(cli(root, &words))
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect()
    };
    b.read();
    assert!(record(&b.root, false).is_empty());
    assert!(!b.root.join(".tasktap/project/record").exists());
    stdout(cli(
        &b.root,
        &[
            "note",
            "--at",
            "Core",
            "Keep the timer running.",
            "--because",
            ".tasktap/project/parts.md:1",
        ],
    ));
    let first = record(&b.root, true);
    assert_eq!(first.len(), 1);
    assert_eq!(first[0].who, "codex");
    let key = first[0].place.clone();
    stdout(cli(
        &b.root,
        &["change", &key, "--says", "Pause the timer."],
    ));
    let page = b.read();
    let decisions = record(&b.root, true);
    assert_eq!(decisions.len(), 2);
    assert_eq!(
        decisions[0].replaces.as_deref(),
        Some("Keep the timer running.")
    );
    assert_eq!(
        (
            &*decisions[0].thing,
            &*decisions[0].place,
            &*decisions[0].who
        ),
        ("Pause the timer.", key.as_str(), "codex")
    );
    let mut read = ReadRecord {
        project_id: Some(b.id),
        before: None,
        decisions: true,
    };
    assert_eq!(
        ok::<call::PlanRecord>(&mut b.device, &read).lines,
        decisions
    );
    read.before = Some(decisions[0].id.clone());
    assert_eq!(
        ok::<call::PlanRecord>(&mut b.device, &read).lines,
        &decisions[1..]
    );
    assert!(page.record_version.is_some());
    b.wait(page.rev);
    let file = b.root.join(".tasktap/project/decided.md");
    fs::write(
        &file,
        fs::read_to_string(&file)
            .unwrap()
            .replace("Pause the timer.", "Keep counting."),
    )
    .unwrap();
    b.updated();
    let all = record(&b.root, false);
    assert_eq!(
        all.len(),
        3,
        "Each successful action wrote one entry: {all:#?}"
    );
    assert_eq!(
        (&*all[0].who, all[0].replaces.as_deref()),
        ("outside", Some("Pause the timer."))
    );
    let pin = stdout(cli(
        &b.root,
        &[
            "pin",
            "Keep counting",
            "--at",
            "Core",
            "--says",
            "Read the clock",
        ],
    ));
    let page = b.read();
    let all = record(&b.root, false);
    assert_eq!(all.len(), 4);
    assert_eq!((&*all[0].tool, &*all[0].place), ("Note", pin.trim()));
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            action: None,
            plan: None,
            restore_order: None,
            project_id: Some(b.id),
            if_rev: page.rev,
            put: vec![],
            remove: vec![pin.trim().into()],
        },
    );
    b.read();
    let all = record(&b.root, false);
    assert_eq!(all.len(), 5);
    assert_eq!((&*all[0].who, &*all[0].action), ("you", "removed"));
}

#[test]
fn two_cores_observing_one_external_edit_keep_one_record_line() {
    let mut first = Bench::new();
    let mut second = Bench::open(first.root.clone(), Folder::new("tt-second"));
    let prior = first.read().rev;
    assert_eq!(second.read().rev, prior);
    first.wait(prior);
    second.wait(prior);
    let file = first.root.join(".tasktap/project/purpose.md");
    let old = fs::read_to_string(&file).unwrap();
    fs::write(file, format!("{old}\nKeep the newest tide.\n")).unwrap();
    assert_eq!(first.updated().rev, second.updated().rev);
    let saved = stdout(cli(&first.root, &["record"]));
    let rows: Vec<ProjectRecord> = saved
        .lines()
        .map(|s| serde_json::from_str(s).unwrap())
        .collect();
    assert_eq!(rows.len(), 1, "{saved}");
    assert_eq!((&*rows[0].who, &*rows[0].place), ("outside", "purpose"));
}

#[test]
fn a_board_transfer_with_an_invalid_pin_leaves_its_part_and_files_alone() {
    let mut b = Bench::new();
    let before = b.read();
    let mut copy = before
        .items
        .iter()
        .find(|i| i.element.key == "part/core")
        .unwrap()
        .element
        .clone();
    copy.key = "part/core-copy".into();
    let directory = b.root.join(".tasktap/project");
    let original = fs::read(directory.join("parts.md")).unwrap();
    let args = EditBoard {
        action: None,
        restore_order: None,
        project_id: Some(b.id),
        if_rev: before.rev,
        plan: Some(vec![PlanEdit::Write {
            element: copy,
            after: None,
        }]),
        put: vec![BoardItem {
            key: "pin/quote".into(),
            x: 20,
            y: 30,
            part: Some("part/missing".into()),
            by_person: None,
            scope: None,
            group: None,
            title: None,
            pin: Some(BoardPin {
                author: None,
                placed_by_person: None,
                says: "Keep the words.".into(),
                agent: Some("codex".into()),
                body: PinBody::Note {
                    words: "Keep the words.".into(),
                    file: None,
                },
                follows: None,
            }),
        }],
        remove: vec![],
    };
    assert!(b.device.call::<call::BoardWrite>(&args).unwrap().is_err());
    assert_eq!(fs::read(directory.join("parts.md")).unwrap(), original);
    assert_eq!(b.read().board, before.board);
}

#[test]
fn a_broken_agents_block_reports_the_saved_edit_and_the_plan_is_still_readable() {
    let mut b = Bench::new();
    let page = b.read();
    let mut purpose = item(&page, "purpose").element.clone();
    purpose.text = "Read the hour.".into();
    fs::write(
        b.root.join("AGENTS.md"),
        "<!-- tasktap:project -->\nPersonal words.",
    )
    .unwrap();
    let error = b
        .device
        .call::<call::PlanWrite>(&EditPlan {
            project_id: Some(b.id),
            if_rev: Some(page.rev),
            edit: PlanEdit::Write {
                element: purpose,
                after: None,
            },
        })
        .unwrap()
        .unwrap_err();
    assert!(
        error.message.contains("plan was saved") && error.message.contains("AGENTS.md"),
        "{error}"
    );
    assert_eq!(item(&b.read(), "purpose").element.text, "Read the hour.");
    assert!(
        fs::read_to_string(b.root.join("AGENTS.md"))
            .unwrap()
            .contains("Personal words.")
    );
}

#[test]
fn pins_disambiguate_files_from_words_and_refuse_a_missing_file() {
    let folder = Folder::new("tt-pin-form");
    example(&folder.0);
    let run = |form: &str| {
        cli(
            &folder.0,
            &[
                "pin",
                form,
                "picture.svg",
                "--at",
                "part/core",
                "--says",
                "Clock picture.",
            ],
        )
    };
    assert!(!run("--file").status.success());
    fs::write(folder.0.join("picture.svg"), "<svg/>").unwrap();
    for (form, kind) in [("--text", "note"), ("--file", "picture")] {
        let key = stdout(run(form));
        let path = folder
            .0
            .join(".tasktap/project/board/pins")
            .join(format!("{}.json", key.trim().strip_prefix("pin/").unwrap()));
        let pin: BoardPin = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
        assert_eq!(serde_json::to_value(pin.body).unwrap()["kind"], kind);
    }
}

#[test]
fn an_upload_is_private_until_used_and_history_tickets_are_consumed_once() {
    let mut b = Bench::new();
    let project = b.id;
    let file = ok::<call::BoardUploadFile>(
        &mut b.device,
        &BoardUpload {
            asset_name: None,
            project_id: project,
            id: BoardId::mint(),
            extension: "svg".into(),
            offset: 0,
            bytes: b"<svg/>".to_vec(),
            last: true,
        },
    );
    assert!(!b.root.join(&file).exists());
    let mut item = BoardItem {
        key: "pin/one".into(),
        x: 0,
        y: 0,
        part: None,
        by_person: None,
        scope: None,
        group: None,
        title: None,
        pin: Some(BoardPin {
            author: None,
            placed_by_person: Some(true),
            agent: None,
            says: "Dial".into(),
            body: PinBody::Picture { file: file.clone() },
            follows: None,
        }),
    };
    let mut edit = EditBoard {
        action: Some(BoardAction::Drop),
        plan: None,
        restore_order: None,
        project_id: Some(project),
        if_rev: b.read().rev,
        put: vec![item.clone()],
        remove: vec![],
    };
    edit.put[0].part = Some("part/missing".into());
    assert!(b.device.call::<call::BoardWrite>(&edit).unwrap().is_err());
    assert!(!b.root.join(&file).exists());
    edit.put[0] = item.clone();
    let first = ok::<call::BoardWrite>(&mut b.device, &edit);
    assert_eq!(fs::read(b.root.join(&file)).unwrap(), b"<svg/>");
    item.key = "pin/another".into();
    edit.put = vec![item];
    edit.if_rev = first.rev;
    ok::<call::BoardWrite>(&mut b.device, &edit);
    let undo = BoardHistory {
        project_id: project,
        action_id: first.action_id.unwrap(),
        direction: BoardDirection::Undo,
    };
    let reverse = ok::<call::BoardHistory>(&mut b.device, &undo);
    assert!(b.root.join(&file).is_file());
    assert!(b.read().board.iter().any(|i| i.key == "pin/another"));
    assert!(!b.read().board.iter().any(|i| i.key == "pin/one"));
    assert_eq!(
        b.device
            .call::<call::BoardHistory>(&undo)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    ok::<call::BoardHistory>(
        &mut b.device,
        &BoardHistory {
            direction: BoardDirection::Redo,
            action_id: reverse.action_id.unwrap(),
            ..undo
        },
    );
    assert!(b.read().board.iter().any(|i| i.key == "pin/one"));
    let record = ok::<call::PlanRecord>(
        &mut b.device,
        &ReadRecord {
            project_id: Some(project),
            before: None,
            decisions: false,
        },
    );
    for verb in ["undid", "redid"] {
        assert!(record.lines.iter().any(|r| r.action == verb));
    }
}

#[test]
fn go_back_restores_just_the_saved_vision_line_and_its_prior_agreement() {
    let mut b = Bench::new();
    let id = b.id;
    let old = b.read();
    let prior = item(&old, "purpose").clone();
    let mut next = prior.element.clone();
    next.text = "Edit the purpose".into();
    let saved = ok::<call::PlanWrite>(
        &mut b.device,
        &EditPlan {
            project_id: Some(id),
            if_rev: Some(old.rev),
            edit: PlanEdit::Write {
                element: next,
                after: None,
            },
        },
    );
    let new = PlanElement {
        author: None,
        key: "vision/done-when".into(),
        name: "A separate line".into(),
        text: "New line".into(),
        pictures: vec![],
        body: ElementBody::Vision,
    };
    let second = ok::<call::PlanWrite>(
        &mut b.device,
        &EditPlan {
            project_id: Some(id),
            if_rev: Some(saved.rev),
            edit: PlanEdit::Write {
                element: new.clone(),
                after: None,
            },
        },
    );
    let restore = RestoreLine {
        project_id: id,
        at: "purpose".into(),
        change_rev: saved.rev,
        if_rev: second.rev,
    };
    let wrong = RestoreLine {
        change_rev: old.rev,
        ..restore.clone()
    };
    assert_eq!(
        b.device
            .call::<call::PlanRestore>(&wrong)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    ok::<call::PlanRestore>(&mut b.device, &restore);
    let current = b.read();
    assert_eq!(item(&current, "purpose").element, prior.element);
    assert_eq!(item(&current, "purpose").agreement, prior.agreement);
    assert_eq!(
        item(&current, &new.key).element,
        PlanElement {
            author: Some(PlanAuthor::Person),
            ..new.clone()
        }
    );
    ok::<call::PlanRestore>(
        &mut b.device,
        &RestoreLine {
            at: new.key.clone(),
            change_rev: second.rev,
            if_rev: current.rev,
            ..restore
        },
    );
    assert!(
        !b.read()
            .items
            .iter()
            .any(|item| item.element.key == new.key)
    );
}

#[test]
fn replacing_a_pin_by_an_identical_new_action_invalidates_the_old_undo() {
    let mut b = Bench::new();
    let id = b.id;
    let pin = BoardItem {
        key: "pin/clock".into(),
        x: 10,
        y: 20,
        part: None,
        by_person: None,
        scope: None,
        group: None,
        title: None,
        pin: Some(BoardPin {
            author: None,
            says: "Clock".into(),
            agent: None,
            placed_by_person: Some(true),
            body: PinBody::Note {
                words: "Read the time".into(),
                file: None,
            },
            follows: None,
        }),
    };
    let mut edit = EditBoard {
        project_id: Some(id),
        if_rev: b.read().rev,
        put: vec![pin.clone()],
        remove: vec![],
        plan: None,
        restore_order: None,
        action: None,
    };
    let first = ok::<call::BoardWrite>(&mut b.device, &edit);
    edit.if_rev = first.rev;
    edit.put.clear();
    edit.remove.push(pin.key.clone());
    let cut = ok::<call::BoardWrite>(&mut b.device, &edit);
    edit.if_rev = cut.rev;
    edit.remove.clear();
    edit.put.push(pin);
    ok::<call::BoardWrite>(&mut b.device, &edit);
    assert_eq!(
        b.device
            .call::<call::BoardHistory>(&BoardHistory {
                project_id: id,
                action_id: first.action_id.unwrap(),
                direction: BoardDirection::Undo
            })
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    assert!(b.read().board.iter().any(|i| i.key == "pin/clock"));
}

#[test]
fn written_facts_credit_the_file_and_keep_agreement_independent() {
    let data = Folder::new("tt-written-facts");
    let root = data.0.join("app");
    example(&root);
    let folder = root.join(".tasktap/project");
    fs::write(
        folder.join("purpose.md"),
        "# Purpose\nBy: codex\n\nTime the tea.\n",
    )
    .unwrap();
    let mut b = Bench::open(root, data);
    let read = b.read();
    assert_eq!(
        item(&read, "purpose").element.author,
        Some(PlanAuthor::Agent {
            agent: "codex".into()
        })
    );
    let args = ReadStages {
        project_id: Some(b.id),
        after: None,
    };
    let actual = ok::<call::PlanFacts>(&mut b.device, &args);
    assert_eq!(actual.vision_lines_written, Some(1));
    assert_eq!(actual.parts["part/project-surface"].drawn, Some(true));
    assert!(!actual.parts["part/project-surface"].agreed);
    assert_eq!(actual.parts["part/core"].drawn, Some(false));
    let old = ok::<call::PlanFacts>(&mut b.device, &args);
    assert_eq!(old.parts["part/project-surface"].drawn, Some(true));
    assert_eq!(
        ok::<call::ProjectStartup>(
            &mut b.device,
            &StartupProject {
                last: Some(ProjectId::mint())
            }
        ),
        Some(b.id)
    );
    assert!(ok::<call::AgentsUsage>(&mut b.device, &Empty {}).is_empty());
    let read = SettingsValues { set: None };
    let sentences = ok::<call::SettingsSentences>(&mut b.device, &read);
    assert!(!sentences.is_empty());
    let update = SettingsValues {
        set: Some(SetSentences {
            sentences: vec![],
            expected_sentences: Some(sentences),
        }),
    };
    assert!(ok::<call::SettingsSentences>(&mut b.device, &update).is_empty());
    assert_eq!(
        b.device
            .call::<call::SettingsSentences>(&update)
            .unwrap()
            .unwrap_err()
            .code,
        Code::Conflict
    );
    assert!(ok::<call::SettingsSentences>(&mut b.device, &read).is_empty());
}

#[test]
fn direct_writes_can_be_seen_per_device_and_stale_receipts_do_not_revive() {
    let mut b = Bench::new();
    stdout(cli(
        &b.root,
        &["part", "Infuser", "--says", "Holds the leaves."],
    ));
    let page = b.read();
    let mark = page
        .unseen
        .unwrap()
        .into_iter()
        .find(|m| m.at == "part/infuser")
        .unwrap();
    ok::<call::PlanSeen>(
        &mut b.device,
        &SeeWrites {
            project_id: b.id,
            writes: vec![mark.clone()],
        },
    );
    assert!(!b.read().unseen.unwrap().contains(&mark));
    let mut second = b._core.device();
    assert!(
        ok::<call::PlanRead>(
            &mut second,
            &ReadPlan {
                project_id: Some(b.id),
                since: None,
                since_record: None,
                cursor: None
            }
        )
        .unseen
        .unwrap()
        .contains(&mark)
    );
    stdout(cli(
        &b.root,
        &["change", "part/infuser", "--says", "Holds the bag."],
    ));
    stdout(cli(
        &b.root,
        &["change", "part/infuser", "--says", "Holds the leaves."],
    ));
    let stale = cli(&b.root, &["take-back", &mark.record]);
    assert_eq!(stale.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&stale.stderr).contains("entry changed"));
    assert_eq!(
        cli(&b.root, &["part", "Tea", "--clear"]).status.code(),
        Some(64)
    );
}

/// “The project's folder”. The optional path names a legacy plan directory.
/// Even the first read happens on the disposable copy.
#[test]
fn twelve_historical_proposals_migrate_exactly_once_on_a_copy() {
    let temp = Folder::new("tt-migrate-writes");
    let root = temp.0.join("copy");
    let folder = root.join(".tasktap/project");
    if let Some(source) = std::env::var_os("TASKTAP_TEST_LEGACY_PLAN") {
        copy(Path::new(&source), &folder);
    } else {
        example(&root);
        let pending = folder.join("proposals");
        fs::create_dir_all(&pending).unwrap();
        for n in 0..12 {
            let id = BoardId::mint();
            let sample = serde_json::json!({"id":id,"author":{"kind":"agent","agent":"external"},
                "edit":{"kind":"write","element":{"key":format!("part/lamp-{n}"),"name":format!("Lamp {n}"),"text":"Show the hour.","pictures":[],"body":{"kind":"part"}},"after":null}});
            fs::write(
                pending.join(format!("{}.json", id.uuid())),
                sample.to_string(),
            )
            .unwrap();
        }
    }
    #[derive(serde::Deserialize)]
    struct OldEntry {
        edit: PlanEdit,
    }
    let pending: Vec<OldEntry> = fs::read_dir(folder.join("proposals"))
        .unwrap()
        .map(|f| serde_json::from_slice(&fs::read(f.unwrap().path()).unwrap()).unwrap())
        .collect();
    assert_eq!(pending.len(), 12);
    let before = stdout(cli(&root, &["read"]));
    let history = || stdout(cli(&root, &["record"]));
    let rows = history();
    for p in pending {
        let PlanEdit::Write { element, .. } = p.edit else {
            panic!("expected a legacy element")
        };
        assert!(before.contains(&element.key));
        assert!(
            rows.lines()
                .map(|r| serde_json::from_str::<ProjectRecord>(r).unwrap())
                .any(|r| r.who == "external"
                    && r.action == "wrote"
                    && r.place == element.key
                    && r.blocks.is_some())
        );
    }
    assert!(!folder.join("proposals").exists());
    assert_eq!(stdout(cli(&root, &["read"])), before);
    assert_eq!(history(), rows);
}

#[test]
fn taking_back_a_new_part_preserves_later_steps_attached_to_it() {
    let b = Bench::new();
    stdout(cli(&b.root, &["part", "Pot"]));
    let rows = stdout(cli(&b.root, &["record"]));
    let part: ProjectRecord = rows
        .lines()
        .map(|line| serde_json::from_str::<ProjectRecord>(line).unwrap())
        .find(|row| row.place == "part/pot")
        .unwrap();
    stdout(cli(&b.root, &["step", "Pour", "--at", "Pot"]));
    let result = cli(&b.root, &["take-back", &part.id]);
    assert_eq!(result.status.code(), Some(1));
    assert!(stdout(cli(&b.root, &["read", "--at", "Pot"])).contains("Pour"));
}

#[test]
fn an_unknown_document_pin_and_record_stay_readable_and_byte_identical() {
    let data = Folder::new("tt-newer-plan");
    let root = data.0.join("project");
    example(&root);
    let folder = root.join(".tasktap/project");
    let doc = "# Orbit\nKey: orbit/moon\nBy: nova\n\nShow the lunar period.\n";
    let pin = r#"{ "agent":null,"author":{"kind":"agent","agent":"nova"},"says":"Moon phase","body":{"kind":"dial","period":29.5} }"#;
    let line = r#"{"kind":"observation","id":"future","author":"nova","words":"The moon is full","extra":{"phase":1}}"#;
    let entries = [
        ("orbits/outer/moon.md", doc),
        (
            "orbits/tide.md",
            "# Future tide\nKey: part/core\nBy: nova\n\nSigned twice.\n",
        ),
        ("board/pins/moon.json", pin),
        ("record/future.jsonl", line),
    ];
    for (file, raw) in entries {
        let path = folder.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, raw).unwrap();
    }
    fs::write(
        folder.join("board/places.jsonl"),
        "{\"key\":\"pin/moon\",\"x\":0,\"y\":0}\n",
    )
    .unwrap();
    let mut bench = Bench::open(root, data);
    let page = bench.read();
    let orbit = &page
        .items
        .iter()
        .find(|i| i.element.key == "orbit/moon")
        .unwrap()
        .element;
    assert!(
        page.items
            .iter()
            .any(|item| item.element.text == "Signed twice." && item.element.key != "part/core")
    );
    assert_eq!(orbit.body, ElementBody::Other);
    assert_eq!(orbit.text, "Show the lunar period.");
    assert_eq!(
        orbit.author,
        Some(PlanAuthor::Agent {
            agent: "nova".into()
        })
    );
    assert!(page.board.iter().any(|i| i.key == orbit.key));
    let dial = page.board.iter().find_map(|i| i.pin.as_ref()).unwrap();
    assert_eq!(dial.says, "Moon phase");
    assert_eq!(dial.body, PinBody::Other);
    assert_eq!(dial.author, orbit.author);
    let history = stdout(cli(&bench.root, &["record"]));
    let row = history
        .lines()
        .map(|l| serde_json::from_str::<ProjectRecord>(l).unwrap())
        .find(|r| r.id == "future")
        .unwrap();
    assert_eq!(
        (row.who.as_str(), row.thing.as_str()),
        ("nova", "The moon is full")
    );
    stdout(cli(&bench.root, &["part", "Tides"]));
    for (file, raw) in entries {
        assert_eq!(fs::read_to_string(folder.join(file)).unwrap(), raw);
    }
}

#[test]
fn passing_work_is_visible_to_late_windows_without_changing_plan_or_record() {
    fn bytes(dir: &Path) -> std::collections::BTreeMap<PathBuf, Vec<u8>> {
        let mut all = std::collections::BTreeMap::new();
        for item in fs::read_dir(dir).unwrap() {
            let path = item.unwrap().path();
            if path.is_dir() {
                all.extend(bytes(&path));
            } else {
                all.insert(path.clone(), fs::read(path).unwrap());
            }
        }
        all
    }
    let mut b = Bench::new();
    let initial = b.read();
    let before = bytes(&b.root.join(".tasktap/project"));
    let request = WatchCode {
        project_id: b.id,
        since: None,
    };
    let live = ok::<call::ProjectLive>(&mut b.device, &request);
    assert!(live.marks.is_empty());
    b.device
        .send(&call::ProjectLive::request(
            CallId(700),
            &WatchCode {
                since: Some(live.version),
                ..request.clone()
            },
        ))
        .unwrap();
    let cmd = |args: &[&str]| {
        Command::new(EXE)
            .args(["project", "--as", "Fixture reader"])
            .args(args)
            .current_dir(&b.root)
            .env_remove("TASKTAP_TOKEN")
            .env_remove("TASKTAP_SOCKET")
            .env("HOME", &b._data.0)
            .env("TASKTAP_DATA", &b._data.0)
            .output()
            .unwrap()
    };
    let start = std::time::Instant::now();
    stdout(cmd(&["read", "--at", "part/core"]));
    let Frame::Control(Control::Reply(reply)) = b.device.recv().unwrap() else {
        panic!("expected live page")
    };
    assert_eq!(reply.id, CallId(700));
    let page = call::ProjectLive::result(reply.outcome).unwrap();
    assert_eq!(page.marks[0].agent, "Fixture reader");
    assert_eq!(page.marks[0].at, "part/core");
    assert!(start.elapsed() < Duration::from_secs(1));
    let mut second = b._core.device();
    assert_eq!(
        ok::<call::ProjectLive>(&mut second, &request).marks,
        page.marks
    );
    let failure = cmd(&[
        "show",
        "missing.svg",
        "--at",
        "part/site",
        "--says",
        "Show the site.",
    ]);
    assert!(!failure.status.success());
    let marked = ok::<call::ProjectLive>(&mut second, &request);
    let refusal = marked
        .marks
        .iter()
        .find(|m| m.at == "part/site")
        .unwrap()
        .refusal
        .as_ref()
        .unwrap();
    assert!(String::from_utf8_lossy(&failure.stderr).contains(refusal));
    let view = ProjectView {
        stage: "plan".into(),
        part: Some("part/site".into()),
        entries: vec!["step/one".into(), "step/two".into()],
    };
    let mut open = ShowProjectView {
        project_id: b.id,
        window: "board-window".into(),
        view: Some(view),
    };
    ok::<call::ProjectViewSet>(&mut second, &open);
    let seen = stdout(cmd(&["where"]));
    for word in ["plan", "part/site", "step/one", "step/two"] {
        assert!(seen.contains(word));
    }
    open.view = None;
    ok::<call::ProjectViewSet>(&mut second, &open);
    assert_eq!(stdout(cmd(&["where"])).trim(), "nothing selected");
    std::thread::sleep(Duration::from_millis(2400));
    assert!(
        !ok::<call::ProjectLive>(&mut second, &request)
            .marks
            .is_empty()
    );
    let deadline = start + Duration::from_millis(3800);
    while !ok::<call::ProjectLive>(&mut second, &request)
        .marks
        .is_empty()
    {
        assert!(
            std::time::Instant::now() < deadline,
            "mark outlived its grace period"
        );
        std::thread::sleep(Duration::from_millis(25));
    }
    assert!(start.elapsed() >= Duration::from_secs(3));
    let after = b.read();
    assert_eq!(after.rev, initial.rev);
    assert_eq!(after.record_version, initial.record_version);
    assert_eq!(bytes(&b.root.join(".tasktap/project")), before);
}

fn outside(b: &Bench, agent: &str, args: &[&str]) -> Output {
    let mut all = vec!["--as", agent];
    all.extend_from_slice(args);
    cli(&b.root, &all)
}
fn latest_record(b: &Bench) -> ProjectRecord {
    serde_json::from_str(stdout(cli(&b.root, &["record"])).lines().next().unwrap()).unwrap()
}
fn point_detail(point: &ChallengePoint) -> Option<String> {
    point.detail.clone()
}

#[test]
fn an_outside_agent_raises_a_point_and_only_the_drawer_answers_it() {
    let mut b = Bench::new();
    stdout(outside(
        &b,
        "claude",
        &[
            "challenge",
            "assumption",
            "--at",
            "Core",
            "--says",
            "The socket is always there.",
        ],
    ));
    let page = b.read();
    let [point] = page.challenges.as_slice() else {
        panic!("one point expected")
    };
    assert_eq!(point.agent, "claude");
    assert_eq!(point.part, "part/core");
    assert_eq!(point.at, "part/core");
    assert_eq!(point.resolution, ChallengeState::Open);
    let id = point.id.uuid().to_string();
    let refused = outside(
        &b,
        "claude",
        &[
            "challenge",
            "answer",
            &id,
            "--says",
            "Answered by the raiser.",
        ],
    );
    assert!(!refused.status.success());
    assert!(
        String::from_utf8_lossy(&refused.stderr).contains("Only the agent that drew this part"),
        "{}",
        String::from_utf8_lossy(&refused.stderr)
    );
    let missing = outside(
        &b,
        "claude",
        &[
            "challenge",
            "gap",
            "--at",
            "No such element",
            "--says",
            "Nothing.",
        ],
    );
    assert!(!missing.status.success());
    assert_eq!(b.read().challenges.len(), 1);
}

#[test]
fn a_point_keeps_its_evidence_through_read_change_and_take_back() {
    let mut b = Bench::new();
    fs::write(b.root.join("evidence.md"), "Line one.\nLine two.\n").unwrap();
    stdout(outside(
        &b,
        "claude",
        &[
            "challenge",
            "gap",
            "--at",
            "Core",
            "--says",
            "The comment scan misses block comments.",
            "--detail-file",
            "evidence.md",
        ],
    ));
    let raised = latest_record(&b);
    let page = b.read();
    let point = &page.challenges[0];
    assert_eq!(
        point_detail(point).as_deref(),
        Some("Line one.\nLine two.\n")
    );
    let id = point.id.uuid().to_string();
    let words = stdout(cli(&b.root, &["read", "--at", "Core"]));
    let sentence = words
        .find("The comment scan misses block comments.")
        .unwrap();
    assert!(words[sentence..].contains("Line two."), "{words}");
    stdout(outside(
        &b,
        "claude",
        &[
            "change",
            &id,
            "--detail",
            "Block comments start with a slash and a star.",
        ],
    ));
    let changed = latest_record(&b);
    assert_ne!(changed.id, raised.id);
    assert_eq!(
        point_detail(&b.read().challenges[0]).as_deref(),
        Some("Block comments start with a slash and a star.")
    );
    stdout(cli(&b.root, &["take-back", &changed.id]));
    assert_eq!(
        point_detail(&b.read().challenges[0]).as_deref(),
        Some("Line one.\nLine two.\n")
    );
    stdout(cli(&b.root, &["take-back", &raised.id]));
    assert!(b.read().challenges.is_empty());
}

#[test]
fn a_pinned_text_file_keeps_its_words_and_other_kinds_name_what_is_accepted() {
    let b = Bench::new();
    fs::write(b.root.join("backlog.md"), "# Findings\n\nNine of them.\n").unwrap();
    fs::write(b.root.join("tool.bin"), [0u8, 159, 146, 150]).unwrap();
    let key = stdout(cli(
        &b.root,
        &[
            "pin",
            "--file",
            "backlog.md",
            "--at",
            "Core",
            "--says",
            "The backlog of the scan.",
        ],
    ));
    let path = b
        .root
        .join(".tasktap/project/board/pins")
        .join(format!("{}.json", key.trim().strip_prefix("pin/").unwrap()));
    let pin: BoardPin = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
    assert_eq!(
        pin.body,
        PinBody::Note {
            words: "# Findings\n\nNine of them.\n".into(),
            file: Some("backlog.md".into()),
        }
    );
    let read = stdout(cli(&b.root, &["read"]));
    assert!(
        read.contains("backlog.md") && read.contains("Nine of them."),
        "{read}"
    );
    let refused = cli(
        &b.root,
        &[
            "pin",
            "--file",
            "tool.bin",
            "--at",
            "Core",
            "--says",
            "Unreadable.",
        ],
    );
    assert!(!refused.status.success());
    let words = String::from_utf8_lossy(&refused.stderr).into_owned();
    assert!(
        words.contains("image")
            && words.contains("mock")
            && words.contains("recording")
            && words.contains("text"),
        "{words}"
    );
}

#[test]
fn remove_takes_away_a_pin_and_a_note_that_read_lists() {
    let mut b = Bench::new();
    let key = stdout(cli(
        &b.root,
        &[
            "pin",
            "--text",
            "Detail of the note",
            "--at",
            "Core",
            "--says",
            "A note.",
        ],
    ))
    .trim()
    .to_owned();
    let file = b
        .root
        .join(".tasktap/project/board/pins")
        .join(format!("{}.json", key.strip_prefix("pin/").unwrap()));
    assert!(file.is_file());
    assert!(stdout(cli(&b.root, &["read"])).contains(&key));
    stdout(cli(&b.root, &["remove", &key]));
    assert!(!file.exists());
    assert!(!b.read().board.iter().any(|i| i.key == key));
    assert!(!stdout(cli(&b.root, &["read"])).contains(&key));
    let removed = latest_record(&b);
    assert_eq!(removed.action, "removed");
    stdout(cli(&b.root, &["take-back", &removed.id]));
    assert!(file.is_file());
    assert!(b.read().board.iter().any(|i| i.key == key));
}

#[test]
fn a_creation_can_be_taken_back_after_its_later_changes_were_taken_back() {
    let mut b = Bench::new();
    let key = stdout(cli(
        &b.root,
        &["pin", "--text", "Words", "--at", "Core", "--says", "A pin."],
    ))
    .trim()
    .to_owned();
    let created = latest_record(&b);
    let page = b.read();
    let mut moved = page.board.iter().find(|i| i.key == key).unwrap().clone();
    moved.x += 400;
    moved.part = None;
    ok::<call::BoardWrite>(
        &mut b.device,
        &EditBoard {
            action: None,
            restore_order: None,
            plan: None,
            project_id: Some(b.id),
            if_rev: page.rev,
            put: vec![moved],
            remove: vec![],
        },
    );
    let move_record = latest_record(&b);
    assert_ne!(move_record.id, created.id);
    let refused = cli(&b.root, &["take-back", &created.id]);
    assert!(!refused.status.success(), "a live move protects the pin");
    stdout(cli(&b.root, &["take-back", &move_record.id]));
    stdout(cli(&b.root, &["take-back", &created.id]));
    assert!(!b.read().board.iter().any(|i| i.key == key));
}

/// “Same page”: a refusal's sentence on stderr after the command's prefix.
fn refusal(out: Output) -> String {
    assert!(
        !out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stdout)
    );
    let err = String::from_utf8(out.stderr).unwrap();
    err.trim_end().trim_start_matches("tasktap: ").to_owned()
}

/// “Same page”: a part with two parts' worth of plan, written only through the command.
fn canvas_bench(prefix: &str) -> Bench {
    let data = Folder::new(prefix);
    let root = data.0.join("app");
    fs::create_dir_all(root.join(".tasktap/project")).unwrap();
    fs::write(
        root.join(".tasktap/project/parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShows the hours.\n\n## Alarm\nKey: part/alarm\n\nRings.\n",
    )
    .unwrap();
    Bench::open(root, data)
}

#[test]
fn components_proofs_groups_flows_and_ties_draw_a_parts_canvas_ready_to_lay_out() {
    let mut b = canvas_bench("tt-canvas");
    let root = b.root.clone();
    let run = |args: &[&str]| stdout(cli(&root, args));
    assert_eq!(
        run(&[
            "component",
            "Dial",
            "--at",
            "Clock",
            "--says",
            "Shows the hours.",
            "--in",
            "Face"
        ]),
        "Wrote Dial (components/clock/dial).\n"
    );
    run(&["component", "Hand", "--at", "Clock"]);
    assert_eq!(
        run(&["join", "Dial", "Hand", "--as", "joins", "--says", "moves"]),
        "components/clock/dial\n"
    );
    run(&["state", "Still", "--at", "Clock", "--says", "It stands."]);
    run(&[
        "state",
        "Ticking",
        "--at",
        "Clock",
        "--says",
        "It ticks.",
        "--in",
        "Running",
    ]);
    run(&["state", "Ringing", "--at", "Alarm", "--says", "It rings."]);
    run(&[
        "join", "Still", "Ticking", "--as", "leads-to", "--says", "wound",
    ]);
    assert_eq!(
        refusal(cli(
            &b.root,
            &[
                "join", "Still", "Ticking", "--as", "joins", "--says", "wound"
            ]
        )),
        "A transition between states and a branch between steps lead to: use --as leads-to."
    );
    assert_eq!(
        refusal(cli(
            &b.root,
            &["join", "Dial", "Still", "--as", "joins", "--says", "shows"]
        )),
        "A tie between entries joins two states, two steps or two components of one part."
    );
    assert_eq!(
        refusal(cli(
            &b.root,
            &[
                "join", "Still", "Ringing", "--as", "leads-to", "--says", "wakes"
            ]
        )),
        "states/clock/still and states/alarm/ringing belong to different parts: a tie stays inside one part."
    );
    run(&["step", "Wind", "--at", "Clock", "--says", "Wind it."]);
    run(&[
        "step",
        "Ring",
        "--at",
        "Clock",
        "--says",
        "It rings.",
        "--in",
        "Errors",
    ]);
    // A step after a step of a named flow continues that flow.
    run(&[
        "step",
        "Snooze",
        "--after",
        "Ring",
        "--says",
        "Five more minutes.",
    ]);
    // A new step's key passes the named flow's board key by.
    assert_eq!(
        run(&[
            "step",
            "Errors",
            "--at",
            "Clock",
            "--says",
            "Something broke."
        ]),
        "Wrote Errors (flow/clock/errors-2).\n"
    );
    assert_eq!(
        refusal(cli(
            &b.root,
            &[
                "step", "Late", "--at", "Clock", "--says", "Late.", "--in", "Wind"
            ]
        )),
        "The flow name Wind is taken by the step Wind. Choose another flow name."
    );
    assert_eq!(
        run(&[
            "proof",
            "Ticks",
            "--at",
            "Clock",
            "--run",
            "cargo test ticks",
            "--says",
            "The clock ticks once a second.",
            "--in",
            "Checks"
        ]),
        "Wrote Ticks (proofs/clock/ticks).\n"
    );
    assert_eq!(
        run(&["group", "Later", "--at", "Clock"]),
        "Wrote Later (groups/clock/later).\n"
    );
    assert_eq!(
        run(&["assume", "--at", "Dial", "The dial is round."]),
        "Wrote The dial is round. (assumed/the-dial-is-round).\n"
    );
    fs::write(
        b.root.join("dial.svg"),
        "<svg xmlns=\"http://www.w3.org/2000/svg\"/>",
    )
    .unwrap();
    run(&[
        "show",
        "dial.svg",
        "--at",
        "Dial",
        "--says",
        "The round dial.",
        "--in",
        "Faces",
    ]);
    let docked = run(&[
        "pin",
        "--text",
        "Oil the hand every year.",
        "--at",
        "flow/clock",
        "--says",
        "Care",
    ]);
    let docked = docked.trim();
    let free = run(&[
        "pin",
        "--text",
        "Ask a clockmaker.",
        "--at",
        "Clock",
        "--says",
        "Help",
        "--in",
        "Notes",
    ]);
    let free = free.trim();
    assert_eq!(
        refusal(cli(
            &b.root,
            &[
                "pin",
                "--text",
                "No.",
                "--at",
                "flow/clock",
                "--says",
                "No",
                "--in",
                "Notes"
            ]
        )),
        "A pin docked under a board stands in that board's group: leave out --in."
    );
    assert_eq!(
        run(&["change", "assumed/the-dial-is-round", "--as", "title"]),
        "Placed assumed/the-dial-is-round as a title.\n"
    );
    // The entries keep their files in the style of the plan's others.
    let file = |name: &str| fs::read_to_string(root.join(".tasktap/project").join(name)).unwrap();
    let components = file("components/clock.md");
    let picture = components
        .split("Picture: ")
        .nth(1)
        .unwrap()
        .split('\n')
        .next()
        .unwrap();
    assert_eq!(
        components,
        format!(
            "# Components\n\n## Dial\nKey: components/clock/dial\nBy: codex\nIn: Face\nJoins: components/clock/hand | moves\nPicture: {picture}\n\nShows the hours.\n\n## Hand\nKey: components/clock/hand\nBy: codex\n\nHand\n"
        )
    );
    assert!(file("states/clock.md").contains(
        "## Still\nKey: states/clock/still\nBy: codex\nLeads to: states/clock/ticking | wound\n"
    ));
    assert!(
        file("states/clock.md")
            .contains("## Ticking\nKey: states/clock/ticking\nBy: codex\nIn: Running\n")
    );
    assert!(
        file("flow/clock.md").contains("## Ring\nKey: flow/clock/ring\nBy: codex\nIn: Errors\n")
    );
    assert_eq!(
        file("proofs/clock.md"),
        "# Proofs\n\n## Ticks\nKey: proofs/clock/ticks\nBy: codex\nRun: cargo test ticks\n\nThe clock ticks once a second.\n"
    );
    assert_eq!(
        file("groups/clock.md"),
        "# Groups\n\n## Later\nKey: groups/clock/later\nBy: codex\n\nLater\n"
    );
    assert_eq!(
        file("assumed.md"),
        "# Assumed\n\n## The dial is round.\nKey: assumed/the-dial-is-round\nBy: codex\nAt: components/clock/dial\n\nThe dial is round.\n"
    );
    let page = b.read();
    let item = |key: &str| {
        page.board
            .iter()
            .find(|i| i.key == key)
            .unwrap_or_else(|| panic!("{key} is on the board"))
    };
    let pin = item(docked);
    assert_eq!(
        (
            pin.scope.as_deref(),
            pin.part.as_deref(),
            pin.group.as_deref()
        ),
        (Some("part/clock"), Some("flow/clock"), None)
    );
    let pin = item(free);
    assert_eq!(
        (
            pin.scope.as_deref(),
            pin.part.as_deref(),
            pin.group.as_deref()
        ),
        (Some("part/clock"), None, Some("Notes"))
    );
    let title = item("assumed/the-dial-is-round");
    assert_eq!(
        (title.scope.as_deref(), title.title),
        (Some("part/clock"), Some(true))
    );
    assert_eq!(item("proofs/clock/ticks").group.as_deref(), Some("Checks"));
    let canvas = page
        .canvases
        .iter()
        .find(|c| c.part == "part/clock")
        .unwrap();
    assert_eq!(
        canvas.groups,
        [
            "Later",
            "Flow",
            "States",
            "Architecture",
            "Checks",
            "Faces",
            "Notes"
        ]
    );
    let boards: Vec<_> = canvas
        .boards
        .iter()
        .map(|b| (b.key.as_str(), b.kind, b.name.as_str(), b.group.as_str()))
        .collect();
    let picture = page
        .items
        .iter()
        .find(|i| i.element.key == "components/clock/dial")
        .unwrap()
        .element
        .pictures[0]
        .file
        .clone();
    let picture = format!("picture/{picture}");
    assert_eq!(
        boards,
        [
            ("flow/clock", CanvasKind::Flow, "Flow", "Flow"),
            ("flow/clock/errors", CanvasKind::Flow, "Errors", "Flow"),
            ("states/clock", CanvasKind::States, "States", "States"),
            (
                "architecture/clock",
                CanvasKind::Architecture,
                "Architecture",
                "Architecture"
            ),
            ("proofs/clock/ticks", CanvasKind::Proof, "Ticks", "Checks"),
            (
                picture.as_str(),
                CanvasKind::Mock,
                "The round dial.",
                "Faces"
            ),
            (free, CanvasKind::Text, "Help", "Notes"),
        ]
    );
    let drawing = |key: &str| {
        canvas
            .boards
            .iter()
            .find(|b| b.key == key)
            .unwrap()
            .drawing
            .clone()
            .unwrap()
    };
    let errors = drawing("flow/clock/errors");
    assert_eq!(
        errors
            .nodes
            .iter()
            .map(|n| n.key.as_str())
            .collect::<Vec<_>>(),
        ["flow/clock/ring", "flow/clock/snooze"]
    );
    assert_eq!(
        errors.edges,
        [DrawnEdge {
            from: "flow/clock/ring".into(),
            to: "flow/clock/snooze".into(),
            kind: EdgeKind::Next,
            says: String::new()
        }]
    );
    let states = drawing("states/clock");
    assert_eq!(states.nodes[1].group.as_deref(), Some("Running"));
    assert_eq!(
        states.edges,
        [DrawnEdge {
            from: "states/clock/still".into(),
            to: "states/clock/ticking".into(),
            kind: EdgeKind::LeadsTo,
            says: "wound".into()
        }]
    );
    let architecture = drawing("architecture/clock");
    assert_eq!(
        architecture
            .nodes
            .iter()
            .map(|n| (n.key.as_str(), n.role))
            .collect::<Vec<_>>(),
        [
            ("part/clock", NodeRole::Subject),
            ("components/clock/dial", NodeRole::Entry),
            ("components/clock/hand", NodeRole::Entry)
        ]
    );
    assert_eq!(architecture.edges[0].kind, EdgeKind::Joins);
    // The command reads a board the app draws in words, and a part names the boards on its canvas.
    let errors = run(&["read", "--at", "flow/clock/errors"]);
    assert!(
        errors.contains("\"Ring\" is followed by \"Snooze\""),
        "{errors}"
    );
    let clock = run(&["read", "--at", "Clock"]);
    assert!(
        clock.contains("Board Errors (flow/clock/errors) in group Flow"),
        "{clock}"
    );
    assert!(clock.contains("Oil the hand every year."), "{clock}");
    let proof = run(&["read", "--at", "proofs/clock/ticks"]);
    assert!(proof.contains("Run: cargo test ticks"), "{proof}");
    // Back to its badge, the title leaves the canvas.
    run(&["change", "assumed/the-dial-is-round", "--as", "badge"]);
    assert!(
        !b.read()
            .board
            .iter()
            .any(|i| i.key == "assumed/the-dial-is-round")
    );
}

/// “Same page”: outside a Tasktap terminal, the running Tasktap checks the quoted words against what the person
/// typed in the folder's project, and the command writes the rule on the person's original words.
#[test]
fn an_outside_agent_grounds_a_rule_on_words_the_running_tasktap_finds() {
    let mut b = canvas_bench("tt-said-outside");
    let mut note = common::typed(
        ThoughtId::mint(),
        "The clock must never skip a second when it is wound. Thanks",
    );
    (note.mode, note.project_id) = (Some(Mode::Note), Some(b.id));
    ok::<call::ThoughtCapture>(&mut b.device, &note);
    let data = b.root.parent().unwrap().to_owned();
    let decide = |quote: &str| {
        Command::new(EXE)
            .arg("project")
            .args([
                "--as",
                "codex",
                "decide",
                "--at",
                "Clock",
                "The clock never skips.",
                "--said",
                quote,
            ])
            .env("TASKTAP_DATA", &data)
            .env_remove("TASKTAP_SOCKET")
            .env_remove("TASKTAP_TOKEN")
            .env_remove("CODEX_THREAD_ID")
            .env_remove("CLAUDECODE")
            .current_dir(&b.root)
            .output()
            .unwrap()
    };
    assert_eq!(
        refusal(decide("the clock may skip a second when wound")),
        "These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume)."
    );
    assert_eq!(
        stdout(decide("the clock must never skip a second")),
        "Wrote The clock never skips. (decided/the-clock-never-skips).\n"
    );
    let decided = fs::read_to_string(b.root.join(".tasktap/project/decided.md")).unwrap();
    assert!(
        decided.contains(&format!(
            "Said: The clock must never skip a second when it is wound.\nSaid in: {}\n",
            note.id.uuid()
        )),
        "{decided}"
    );
}

/// “Same page”: the command's other refusals, each in its own words.
#[test]
fn the_canvas_and_rule_refusals_say_what_to_do() {
    let mut b = canvas_bench("tt-refusals");
    let root = b.root.clone();
    let run = |args: &[&str]| cli(&root, args);
    stdout(run(&[
        "step",
        "Ring",
        "--at",
        "Clock",
        "--says",
        "It rings.",
        "--in",
        "Errors",
    ]));
    stdout(run(&["component", "Dial", "--at", "Clock"]));
    assert_eq!(
        refusal(run(&["change", "Clock", "--as", "tile"])),
        "Use --as title or --as badge."
    );
    assert_eq!(
        refusal(run(&[
            "decide",
            "--at",
            "Clock",
            "It ticks.",
            "--said",
            "it ticks once a second",
            "--because",
            "parts.md:1"
        ])),
        "Give one ground: --said <the person's words> or --because <proof, record or path:line>."
    );
    assert_eq!(
        refusal(run(&[
            "change",
            "Clock",
            "--says",
            "It shows the hours.",
            "--because",
            ".tasktap/project/parts.md:1"
        ])),
        "Only a rule has a ground."
    );
    assert_eq!(
        refusal(run(&[
            "component",
            "Hand",
            "--at",
            "Clock",
            "--in",
            "Face\nBack"
        ])),
        "The group is one line."
    );
    assert_eq!(
        refusal(run(&[
            "proof",
            "Ticks",
            "--at",
            "Clock",
            "--run",
            "cargo test\nrm",
            "--says",
            "It ticks."
        ])),
        "The command is one line."
    );
    assert_eq!(
        refusal(run(&["change", "Clock", "--as", "title"])),
        "Only a decision, an assumption, a point or a note stands as a title."
    );
    // Outside a terminal, without a running Tasktap for this data folder, the person's words cannot be checked.
    let nowhere = root.parent().unwrap().join("no-core");
    fs::create_dir_all(&nowhere).unwrap();
    let out = Command::new(EXE)
        .arg("project")
        .args([
            "--as",
            "codex",
            "decide",
            "--at",
            "Clock",
            "It ticks.",
            "--said",
            "it ticks once every second",
        ])
        .env("TASKTAP_DATA", &nowhere)
        .env_remove("TASKTAP_SOCKET")
        .env_remove("TASKTAP_TOKEN")
        .current_dir(&root)
        .output()
        .unwrap();
    assert_eq!(
        refusal(out),
        "The person's words are checked by the running Tasktap, which this command cannot reach. Run it with Tasktap open, or write an assumption (assume)."
    );
    // The window writes entries with their keys: a key that names a board, and two ties to one entry, are refused.
    let page = b.read();
    let write = |element: PlanElement, rev: Rev| EditPlan {
        project_id: Some(b.id),
        if_rev: Some(rev),
        edit: PlanEdit::Write {
            element,
            after: None,
        },
    };
    let step = PlanElement {
        author: None,
        key: "flow/clock/errors".into(),
        name: "Errors".into(),
        text: "Errors.".into(),
        body: ElementBody::Step {
            part: "part/clock".into(),
            flow: None,
            ties: vec![],
            by: None,
            with: None,
        },
        pictures: vec![],
    };
    let refused = b
        .device
        .call::<call::PlanWrite>(&write(step, page.rev))
        .unwrap()
        .unwrap_err();
    assert_eq!(
        refused.message,
        "The key flow/clock/errors names a board. Choose another name."
    );
    let tie = || ElementTie {
        to: "components/clock/dial".into(),
        relation: ConnectionKind::Joins,
        says: "turns".into(),
    };
    let hand = PlanElement {
        author: None,
        key: "components/clock/hand".into(),
        name: "Hand".into(),
        text: "Hand.".into(),
        body: ElementBody::Component {
            part: "part/clock".into(),
            group: None,
            ties: vec![tie(), tie()],
        },
        pictures: vec![],
    };
    let refused = b
        .device
        .call::<call::PlanWrite>(&write(hand, page.rev))
        .unwrap()
        .unwrap_err();
    assert_eq!(
        refused.message,
        "components/clock/hand has two ties to components/clock/dial."
    );
    // A title is true or absent, and only a pin, a title or a place inside a part leaves the board.
    let mut card = page
        .board
        .iter()
        .find(|i| i.key == "part/clock")
        .unwrap()
        .clone();
    card.title = Some(false);
    let board = |put: Vec<BoardItem>, remove: Vec<String>| EditBoard {
        action: None,
        plan: None,
        restore_order: None,
        project_id: Some(b.id),
        if_rev: page.rev,
        put,
        remove,
    };
    let refused = b
        .device
        .call::<call::BoardWrite>(&board(vec![card], vec![]))
        .unwrap()
        .unwrap_err();
    assert_eq!(refused.message, "A title is marked with true or left out.");
    let refused = b
        .device
        .call::<call::BoardWrite>(&board(vec![], vec!["part/clock".into()]))
        .unwrap()
        .unwrap_err();
    assert_eq!(
        refused.message,
        "Only a pin, a title or a place inside a part leaves the board."
    );
}

#[test]
fn an_unseen_write_says_whether_it_added_the_entry_and_a_take_back_is_taken_back() {
    let mut b = Bench::new();
    let text = |b: &mut Bench, key: &str| {
        b.read()
            .items
            .iter()
            .find(|i| i.element.key == key)
            .map(|i| i.element.text.clone())
    };
    let mark = |b: &mut Bench, key: &str| {
        b.read()
            .unseen
            .unwrap()
            .into_iter()
            .find(|m| m.at == key)
            .unwrap()
    };
    stdout(outside(
        &b,
        "claude",
        &["part", "Infuser", "--says", "Holds the leaves."],
    ));
    assert!(
        mark(&mut b, "part/infuser").added,
        "the write that added the part says so"
    );
    stdout(outside(
        &b,
        "claude",
        &["change", "part/infuser", "--says", "Holds the bag."],
    ));
    let changed = mark(&mut b, "part/infuser");
    assert!(!changed.added, "a change does not say it added the part");
    // Undoing the change restores the earlier sentence; taking that back puts the change back.
    stdout(cli(&b.root, &["take-back", &changed.record]));
    assert_eq!(
        text(&mut b, "part/infuser").as_deref(),
        Some("Holds the leaves.")
    );
    let undone = latest_record(&b);
    assert_eq!(undone.action, "took back");
    stdout(cli(&b.root, &["take-back", &undone.id]));
    assert_eq!(
        text(&mut b, "part/infuser").as_deref(),
        Some("Holds the bag.")
    );
    // Taking back the write that added a part removes it; taking that back puts the part back as it was.
    stdout(outside(
        &b,
        "claude",
        &["part", "Kettle", "--says", "Heats the water."],
    ));
    let added = mark(&mut b, "part/kettle");
    assert!(added.added);
    stdout(cli(&b.root, &["take-back", &added.record]));
    assert_eq!(text(&mut b, "part/kettle"), None);
    stdout(cli(&b.root, &["take-back", &latest_record(&b).id]));
    assert_eq!(
        text(&mut b, "part/kettle").as_deref(),
        Some("Heats the water.")
    );
}

/// “Document”: what one more window reads of the plan as one text.
fn document_of(client: &mut Client, id: ProjectId) -> Vec<DocumentPart> {
    ok::<call::PlanRead>(
        client,
        &ReadPlan {
            since_record: None,
            project_id: Some(id),
            since: None,
            cursor: None,
        },
    )
    .document
}

#[test]
fn the_plan_reads_as_one_document_in_the_same_order_in_every_window() {
    let mut b = canvas_bench("tt-document");
    let root = b.root.clone();
    let id = b.id;
    let run = |args: &[&str]| stdout(cli(&root, args));
    run(&["step", "Wind", "--at", "Clock", "--says", "Wind it."]);
    run(&["step", "Set", "--at", "Clock", "--says", "Set the time."]);
    run(&["state", "Still", "--at", "Clock", "--says", "It stands."]);
    run(&[
        "component",
        "Dial",
        "--at",
        "Clock",
        "--says",
        "Shows the hours.",
    ]);
    run(&["component", "Hand", "--at", "Clock", "--says", "Points."]);
    run(&[
        "proof",
        "Ticks",
        "--at",
        "Clock",
        "--run",
        "cargo test ticks",
        "--says",
        "The clock ticks once a second.",
    ]);
    run(&["group", "Later", "--at", "Clock"]);
    run(&[
        "decide",
        "--at",
        "Clock",
        "The clock keeps time.",
        "--because",
        "proofs/clock/ticks",
    ]);
    run(&[
        "decide",
        "Nothing rings at night.",
        "--because",
        "proofs/clock/ticks",
    ]);
    run(&["assume", "--at", "Dial", "The dial is round."]);
    // Each package has a file of its own: they read as they were added, not by name.
    run(&[
        "package",
        "Face",
        "--at",
        "Clock",
        "--says",
        "Draw the face.",
    ]);
    run(&[
        "package",
        "Bell",
        "--at",
        "Clock",
        "--says",
        "Ring the bell.",
    ]);
    run(&[
        "package",
        "Case",
        "--at",
        "Clock",
        "--says",
        "Build the case.",
    ]);
    let oil = run(&[
        "pin",
        "Oil the hands",
        "--at",
        "Clock",
        "--says",
        "Oil the hands",
    ]);
    let oil = oil.trim().to_owned();
    stdout(outside(
        &b,
        "claude",
        &[
            "challenge",
            "gap",
            "--at",
            "Clock",
            "--says",
            "Nobody winds it on Sundays.",
        ],
    ));
    run(&["question", "--at", "Clock", "Which hour rings?"]);
    run(&["state", "Ringing", "--at", "Alarm", "--says", "It rings."]);

    // The person puts a package at the top of the part and a note at the top of its pins, moves the states into a
    // group of their own and drags the proof to the canvas's upper left: groups reorder the reading, places do not.
    let page = b.read();
    let mut gear = item(&page, "package/face").element.clone();
    gear.key = "package/gear".into();
    gear.name = "Gear".into();
    gear.text = "Cut the gear.".into();
    let ElementBody::Package { follows, .. } = &mut gear.body else {
        panic!("a package expected")
    };
    *follows = Some("part/clock".into());
    let write = |element: PlanElement, rev: Rev| EditPlan {
        project_id: Some(id),
        edit: PlanEdit::Write {
            element,
            after: None,
        },
        if_rev: Some(rev),
    };
    let mut elsewhere = gear.clone();
    elsewhere.key = "package/spring".into();
    let ElementBody::Package { follows, .. } = &mut elsewhere.body else {
        unreachable!()
    };
    *follows = Some("package/ringing".into());
    let refused = b
        .device
        .call::<call::PlanWrite>(&write(elsewhere, page.rev))
        .unwrap()
        .unwrap_err();
    assert_eq!(
        refused.message,
        "A package follows its part or another package of its part."
    );
    ok::<call::PlanWrite>(&mut b.device, &write(gear, page.rev));
    assert!(
        fs::read_to_string(root.join(".tasktap/project/packages/gear.md"))
            .unwrap()
            .contains("\nFollows: part/clock\n")
    );
    let note = |key: &str, follows: &str| BoardItem {
        key: key.into(),
        x: 0,
        y: 400,
        part: Some("part/clock".into()),
        by_person: None,
        scope: None,
        group: None,
        title: None,
        pin: Some(BoardPin {
            author: None,
            placed_by_person: None,
            says: "Wind it on Sundays.".into(),
            agent: None,
            body: PinBody::Note {
                words: "Wind it on Sundays.".into(),
                file: None,
            },
            follows: Some(follows.into()),
        }),
    };
    let board = |put: Vec<BoardItem>, rev: Rev| EditBoard {
        action: None,
        plan: None,
        restore_order: None,
        project_id: Some(id),
        if_rev: rev,
        put,
        remove: vec![],
    };
    let rev = b.read().rev;
    let refused = b
        .device
        .call::<call::BoardWrite>(&board(vec![note("pin/sunday", "part/alarm")], rev))
        .unwrap()
        .unwrap_err();
    assert_eq!(
        refused.message,
        "A pin follows its part or another pin of its part."
    );
    ok::<call::BoardWrite>(
        &mut b.device,
        &board(vec![note("pin/sunday", "part/clock")], rev),
    );
    let placed = |key: &str, group: Option<&str>, x: i32, y: i32| BoardItem {
        key: key.into(),
        x,
        y,
        part: None,
        by_person: Some(true),
        scope: Some("part/clock".into()),
        group: group.map(Into::into),
        title: None,
        pin: None,
    };
    let rev = b.read().rev;
    ok::<call::BoardWrite>(
        &mut b.device,
        &board(
            vec![
                placed("states/clock", Some("Face"), 900, 40),
                placed("proofs/clock/ticks", None, 0, 0),
            ],
            rev,
        ),
    );

    let page = b.read();
    let key = |pick: &dyn Fn(&ElementBody) -> bool| {
        page.items
            .iter()
            .find(|i| pick(&i.element.body))
            .map(|i| i.element.key.clone())
            .unwrap()
    };
    let project_rule = key(&|b| matches!(b, ElementBody::Decision { at: None, .. }));
    let clock_rule = key(&|b| matches!(b, ElementBody::Decision { at: Some(_), .. }));
    let question = key(&|b| matches!(b, ElementBody::Question { .. }));
    let [point] = page.challenges.as_slice() else {
        panic!("one point expected")
    };
    let point = format!("challenge/{}", point.id.uuid());
    use DocumentSection::*;
    let entry = |key: &str, section, on: Option<(&str, &str)>| DocumentEntry {
        key: key.into(),
        section,
        group: on.map(|(g, _)| g.into()),
        board: on.map(|(_, b)| b.into()),
    };
    let flow = Some(("Flow", "flow/clock"));
    let face = Some(("Face", "states/clock"));
    let architecture = Some(("Architecture", "architecture/clock"));
    let proofs = Some(("Proofs", "proofs/clock/ticks"));
    let expected = vec![
        DocumentPart {
            part: None,
            entries: vec![entry(&project_rule, Rules, None)],
        },
        DocumentPart {
            part: Some("part/clock".into()),
            entries: vec![
                entry("part/clock", About, None),
                entry("package/gear", Built, None),
                entry("package/face", Built, None),
                entry("package/bell", Built, None),
                entry("package/case", Built, None),
                entry("flow/clock/wind", Looks, flow),
                entry("flow/clock/set", Looks, flow),
                entry("states/clock/still", Looks, face),
                entry("components/clock/dial", Looks, architecture),
                entry("components/clock/hand", Looks, architecture),
                entry("proofs/clock/ticks", Looks, proofs),
                entry("pin/sunday", Pinned, None),
                entry(&oil, Pinned, None),
                entry(&clock_rule, Rules, None),
                entry("assumed/the-dial-is-round", Assumed, None),
                entry(&point, Open, None),
                entry(&question, Open, None),
            ],
        },
        DocumentPart {
            part: Some("part/alarm".into()),
            entries: vec![
                entry("part/alarm", About, None),
                entry(
                    "states/alarm/ringing",
                    Looks,
                    Some(("States", "states/alarm")),
                ),
            ],
        },
    ];
    assert_eq!(page.document, expected);
    // A second window, as on another device, reads the same order.
    let mut other = b._core.device();
    assert_eq!(document_of(&mut other, id), expected);
    // An agent's change of the package keeps where the person put it.
    run(&[
        "package",
        "package/gear",
        "--at",
        "Clock",
        "--says",
        "Cut the brass gear.",
    ]);
    assert_eq!(document_of(&mut other, id), {
        let mut again = expected.clone();
        again[1].entries.retain(|e| e.key != "package/gear");
        again[1]
            .entries
            .insert(1, entry("package/gear", Built, None));
        again
    });
    assert!(
        fs::read_to_string(root.join(".tasktap/project/packages/gear.md"))
            .unwrap()
            .contains("\nFollows: part/clock\n")
    );
}
