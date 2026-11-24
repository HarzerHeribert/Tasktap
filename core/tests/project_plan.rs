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
        &Path::new(env!("CARGO_MANIFEST_DIR")).join("../.tasktap/project"),
        &root.join(".tasktap/project"),
    );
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
    fn take(&mut self, index: usize) -> Revision {
        let page = self.read();
        ok::<call::PlanTake>(
            &mut self.device,
            &ReviewProposal {
                project_id: self.id,
                proposal: page.proposals[index].id,
                if_rev: page.rev,
            },
        )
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
    assert!(main.join(".tasktap/project/proposals").is_dir());
    assert!(!copy.join(".tasktap/project/proposals").exists());
}

#[test]
fn external_save_wakes_the_window_and_only_the_changed_agreement_breaks() {
    let mut b = Bench::new();
    let original = "Owner first\r\n\r\n<!-- tasktap:project -->\r\nObsolete.\r\n<!-- /tasktap:project -->\r\nOwner last";
    fs::write(b.root.join("AGENTS.md"), original).unwrap();
    let first = b.read();
    let rev = ok::<call::PlanAgree>(
        &mut b.device,
        &AgreeElement {
            project_id: b.id,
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
    ok::<call::PlanChange>(&mut b.device, &change);
    assert_eq!(
        fs::read_to_string(b.root.join(".tasktap/project/purpose.md")).unwrap(),
        "# Purpose\n\nGive every part a name.\n"
    );
    assert_eq!(
        b.device
            .call::<call::PlanChange>(&change)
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
    assert!(item(&b.read(), "part/core").element.pictures.is_empty());
    b.take(0);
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
    assert_eq!(item(&b.read(), "part/core").agreement, Agreement::Agreed);
    b.take(0);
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
fn proposals_keep_keys_anchors_and_order_and_can_be_left() {
    let mut b = Bench::new();
    stdout(cli(
        &b.root,
        &["propose", "part", "Core", "--says", "Another part."],
    ));
    b.take(0);
    let ambiguous = cli(
        &b.root,
        &["show", "unused", "--at", "Core", "--says", "A picture."],
    );
    assert_eq!(ambiguous.stderr,b"tasktap: Several elements are named Core. Use one of these keys: part/core, part/core-2.\n");
    stdout(cli(
        &b.root,
        &["propose", "step", "Compare", "--after", "Point"],
    ));
    b.take(0);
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
    stdout(cli(
        &b.root,
        &["propose", "step", "Inspect", "--at", "part/core"],
    ));
    let page = b.read();
    ok::<call::PlanLeave>(
        &mut b.device,
        &ReviewProposal {
            project_id: b.id,
            proposal: page.proposals[0].id,
            if_rev: page.rev,
        },
    );
    assert!(b.read().proposals.is_empty());
}

#[test]
fn git_options_preserve_personal_files_and_the_plan_follows_checkout() {
    let mut b = Bench::new();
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
    b.wait(page.rev);
    git(&b.root, &["switch", "main"]);
    assert!(
        item(&b.updated(), "purpose")
            .element
            .text
            .starts_with("Tasktap gives")
    );
}

#[test]
fn pinned_question_waits_for_the_windows_choice() {
    let mut b = Bench::new();
    let mut asker = b._core.device();
    asker
        .send(&call::PlanAsk::request(
            CallId(80),
            &AskAt {
                project_id: Some(b.id),
                at: "part/core".into(),
                prompt: "Which colour?".into(),
                answers: vec!["Amber".into(), "Grey".into()],
            },
        ))
        .unwrap();
    let mut page = b.read();
    while !page.items.iter().any(|i| i.element.name == "Which colour?") {
        b.wait(page.rev);
        page = b.updated();
    }
    let e = &page
        .items
        .iter()
        .find(|i| i.element.name == "Which colour?")
        .unwrap()
        .element;
    let id = serde_json::from_value(e.key.trim_start_matches("open/").into()).unwrap();
    ok::<call::QuestionAnswer>(
        &mut b.device,
        &AnswerQuestion {
            id,
            response: Response::Choice { choice: 1 },
        },
    );
    let Frame::Control(Control::Reply(reply)) = asker.recv().unwrap() else {
        panic!()
    };
    assert_eq!(
        call::PlanAsk::result(reply.outcome).unwrap().response,
        Response::Choice { choice: 1 }
    );
}
