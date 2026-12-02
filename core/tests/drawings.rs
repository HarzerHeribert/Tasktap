//! “Two drawings”: who does what, in order, and how a choice was made, written with the real command and read back
//! as the canvas the service gives the window.
mod common;
use common::{Core, EXE, Folder};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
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
fn refusal(out: Output) -> String {
    assert!(
        !out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stdout)
    );
    let err = String::from_utf8(out.stderr).unwrap();
    err.trim_end().trim_start_matches("tasktap: ").to_owned()
}
fn ok<C: Call>(client: &mut Client, args: &C::Args) -> C::Result {
    client.call::<C>(args).unwrap().unwrap()
}

/// A plan of two parts, a source file to stand as a proof, and the service that reads it.
struct Bench {
    device: Client,
    id: ProjectId,
    root: PathBuf,
    _core: Core,
    _data: Folder,
}
impl Bench {
    fn new(prefix: &str) -> Self {
        let data = Folder::new(prefix);
        let root = data.0.join("app");
        fs::create_dir_all(root.join(".tasktap/project")).unwrap();
        fs::create_dir_all(root.join("core/src")).unwrap();
        fs::write(
            root.join(".tasktap/project/parts.md"),
            "# Parts\n\n## Build\nKey: part/build\n\nBuilds a part.\n\n## Core\nKey: part/core\n\nRuns the agents.\n",
        )
        .unwrap();
        let lines: String = (1..=30).map(|n| format!("line {n}\n")).collect();
        fs::write(root.join("core/src/serve.rs"), lines).unwrap();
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
    fn run(&self, args: &[&str]) -> String {
        stdout(cli(&self.root, args))
    }
    fn refused(&self, args: &[&str]) -> String {
        refusal(cli(&self.root, args))
    }
    fn board(&mut self, key: &str) -> CanvasBoard {
        let page = ok::<call::PlanRead>(
            &mut self.device,
            &ReadPlan {
                since_record: None,
                project_id: Some(self.id),
                since: None,
                cursor: None,
            },
        );
        page.canvases
            .into_iter()
            .flat_map(|c| c.boards)
            .find(|b| b.key == key)
            .unwrap_or_else(|| panic!("no board {key}"))
    }
}

const FLOW: &str = "How a part gets built";
const LANES: &str = "flow/build/how-a-part-gets-built";

/// The proposal's own lines for who does what.
fn who_does_what(b: &Bench) {
    for (step, by, says) in [
        ("States the aim", "You", "in the terminal"),
        ("Puts the plan", "Claude Code", "on the board"),
        ("Raises points", "Codex", "on the part"),
        ("Answers", "You", "in the terminal"),
        ("Builds it", "Codex", "a package"),
        ("Shows changes", "Tasktap", "on the part"),
    ] {
        b.run(&[
            "step", step, "--by", by, "--in", FLOW, "--at", "Build", "--says", says,
        ]);
    }
    assert_eq!(
        b.run(&[
            "join",
            "Raises points",
            "Answers",
            "--as",
            "leads-to",
            "--says",
            "4 points"
        ]),
        "flow/build/raises-points\n"
    );
}

#[test]
fn a_flow_whose_steps_name_who_takes_them_is_drawn_as_who_does_what() {
    let mut b = Bench::new("tt-lanes");
    who_does_what(&b);
    let board = b.board(LANES);
    assert_eq!(
        (board.kind, board.name.as_str(), board.group.as_str()),
        (CanvasKind::Lanes, FLOW, "Who does what")
    );
    assert_eq!(board.refused, None);
    let drawing = board.drawing.unwrap();
    let lanes: Vec<_> = drawing
        .lanes
        .iter()
        .map(|l| (l.name.as_str(), l.actor, l.agent.as_deref()))
        .collect();
    assert_eq!(
        lanes,
        [
            ("You", ActorKind::Person, None),
            ("Claude Code", ActorKind::Agent, Some("claude")),
            ("Codex", ActorKind::Agent, Some("codex")),
            ("Tasktap", ActorKind::App, None),
        ]
    );
    let placed: Vec<_> = drawing
        .nodes
        .iter()
        .map(|n| (n.name.as_str(), n.lane, n.column, n.says.as_str()))
        .collect();
    assert_eq!(
        placed,
        [
            ("States the aim", Some(0), Some(0), "in the terminal"),
            ("Puts the plan", Some(1), Some(1), "on the board"),
            ("Raises points", Some(2), Some(2), "on the part"),
            ("Answers", Some(0), Some(3), "in the terminal"),
            ("Builds it", Some(2), Some(4), "a package"),
            ("Shows changes", Some(3), Some(5), "on the part"),
        ]
    );
    // One line from each step to the step that follows, and the words of the one handover that has them.
    let edges: Vec<_> = drawing
        .edges
        .iter()
        .map(|e| {
            (
                e.from.trim_start_matches("flow/build/"),
                e.to.trim_start_matches("flow/build/"),
                e.kind,
                e.says.as_str(),
            )
        })
        .collect();
    assert_eq!(
        edges,
        [
            ("states-the-aim", "puts-the-plan", EdgeKind::Next, ""),
            ("puts-the-plan", "raises-points", EdgeKind::Next, ""),
            ("raises-points", "answers", EdgeKind::Next, ""),
            ("answers", "builds-it", EdgeKind::Next, ""),
            ("builds-it", "shows-changes", EdgeKind::Next, ""),
            ("raises-points", "answers", EdgeKind::LeadsTo, "4 points"),
        ]
    );
    // The words for an agent.
    let read = b.run(&["read", "--at", LANES]);
    assert!(read.contains(
        "Raises points (flow/build/raises-points): on the part [taken by Codex, position 3]"
    ));
    assert!(read.contains("\"Raises points\" leads to \"Answers\": 4 points"));
    assert!(
        b.run(&["read", "--at", "Builds it"])
            .contains("Taken by Codex")
    );
}

#[test]
fn steps_that_happen_together_share_a_column_and_what_cannot_be_drawn_is_refused() {
    let mut b = Bench::new("tt-lanes-no");
    who_does_what(&b);
    // A step beside the step before it, in another lane.
    assert_eq!(
        b.run(&[
            "step",
            "Watches",
            "--by",
            "Claude Code",
            "--with",
            "Shows changes",
            "--in",
            FLOW,
            "--at",
            "Build"
        ]),
        "Wrote Watches (flow/build/watches).\n"
    );
    let drawing = b.board(LANES).drawing.unwrap();
    let watches = drawing.nodes.iter().find(|n| n.name == "Watches").unwrap();
    assert_eq!((watches.lane, watches.column), (Some(1), Some(5)));
    assert!(
        drawing
            .edges
            .iter()
            .any(|e| e.from == "flow/build/builds-it" && e.to == "flow/build/watches")
    );
    for (args, why) in [
        (
            vec!["step", "Nobody", "--in", FLOW, "--at", "Build"],
            "This flow shows who does what: name who takes “Nobody” with --by.",
        ),
        (
            vec![
                "join",
                "States the aim",
                "Answers",
                "--as",
                "leads-to",
                "--says",
                "asks",
            ],
            "The words “asks” go from “States the aim” to “Answers”, which does not come next: words stand on a handover to a step of the next position.",
        ),
        (
            vec![
                "step",
                "Checks",
                "--by",
                "Codex",
                "--with",
                "Builds it",
                "--in",
                FLOW,
                "--at",
                "Build",
            ],
            "“Checks” happens together with “Builds it”, but other steps stand between them.",
        ),
        (
            vec![
                "step", "Also", "--by", "Tasktap", "--with", "Watches", "--in", FLOW, "--at",
                "Build",
            ],
            "“Shows changes” and “Also” are both taken by Tasktap at the same time: one lane holds one step at a time.",
        ),
        (
            vec!["step", "Beside", "--with", "Watches", "--at", "Build"],
            "A step happens together with another only in who does what: name who takes it with --by.",
        ),
    ] {
        assert_eq!(b.refused(&args), why, "{args:?}");
    }
    // A plain flow stays a flow; a lane is refused in it, and its steps keep their one line each.
    b.run(&["step", "Wind", "--at", "Build"]);
    b.run(&["step", "Ring", "--at", "Build"]);
    assert_eq!(
        b.refused(&["step", "Lane", "--by", "You", "--at", "Build"]),
        "This flow has steps that name no one who takes them (“Wind”, “Ring”): put who does what in a flow of its own with --in."
    );
    let plain = b.board("flow/build");
    assert_eq!(plain.kind, CanvasKind::Flow);
    let plain = plain.drawing.unwrap();
    assert!(plain.lanes.is_empty() && plain.nodes.iter().all(|n| n.lane.is_none()));
    assert_eq!(plain.edges.len(), 1);
    // What later changes make untrue is said in place of the drawing, and by the command.
    b.run(&["remove", "Shows changes"]);
    let board = b.board(LANES);
    assert_eq!(
        board.refused.as_deref(),
        Some("“Watches” happens together with a step that is not in this flow.")
    );
    assert!(b.run(&["read", "--at", LANES]).contains(
        "Not drawn yet: “Watches” happens together with a step that is not in this flow."
    ));
}

const Q: &str = "When does the Core exit?";
const CHOICE: &str = "choices/core/when-does-the-core-exit";

#[test]
fn a_choice_shows_its_options_and_the_one_taken_with_its_ground() {
    let mut b = Bench::new("tt-choice");
    assert_eq!(
        b.run(&["choice", Q, "--at", "Core"]),
        format!(
            "Wrote {Q} ({CHOICE}).\nNot drawn yet: “{Q}” weighs no option yet: a choice shows at least two options and the one taken.\n"
        )
    );
    assert_eq!(
        b.run(&[
            "option",
            "When the last window closes",
            "--of",
            Q,
            "--says",
            "An agent's terminal would end with its window."
        ]),
        format!(
            "Wrote {Q} ({CHOICE}).\nNot drawn yet: “{Q}” weighs one option: a choice shows at least two options and the one taken.\n"
        )
    );
    assert_eq!(
        b.run(&[
            "option",
            "At once, when nothing runs",
            "--of",
            Q,
            "--says",
            "A window opened a moment later starts it again."
        ]),
        format!(
            "Wrote {Q} ({CHOICE}).\nNot drawn yet: “{Q}” has taken none of its options yet: the option taken is written with --took.\n"
        )
    );
    assert_eq!(
        b.refused(&[
            "option",
            "Later",
            "--of",
            Q,
            "--because",
            "core/src/serve.rs:20"
        ]),
        "Only the option taken has a ground: add --took."
    );
    let rule = "decided/60-seconds-after-nothing-is-left-running";
    assert_eq!(
        b.run(&[
            "option",
            "60 seconds after nothing is left running",
            "--of",
            Q,
            "--took",
            "--because",
            "core/src/serve.rs:20"
        ]),
        format!(
            "Wrote 60 seconds after nothing is left running ({rule}).\nWrote {Q} ({CHOICE}).\n"
        )
    );
    b.run(&[
        "option",
        "Never, it starts at login",
        "--of",
        Q,
        "--says",
        "A service would run while nothing needs it.",
    ]);
    assert_eq!(
        b.refused(&["option", "Never, it starts at login", "--of", Q, "--took"]),
        format!(
            "“{Q}” took “60 seconds after nothing is left running”: a choice takes one option. Take back its rule or assumption first."
        )
    );
    let board = b.board(CHOICE);
    assert_eq!(
        (
            board.kind,
            board.name.as_str(),
            board.group.as_str(),
            board.refused.as_deref()
        ),
        (CanvasKind::Choice, Q, "Choices", None)
    );
    let drawing = board.drawing.unwrap();
    let nodes: Vec<_> = drawing
        .nodes
        .iter()
        .map(|n| (n.key.as_str(), n.name.as_str(), n.role, n.taken.clone()))
        .collect();
    assert_eq!(
        nodes,
        [
            (CHOICE, Q, NodeRole::Entry, None),
            (
                "choices/core/when-does-the-core-exit/when-the-last-window-closes",
                "When the last window closes",
                NodeRole::Option,
                None
            ),
            (
                "choices/core/when-does-the-core-exit/at-once-when-nothing-runs",
                "At once, when nothing runs",
                NodeRole::Option,
                None
            ),
            (
                rule,
                "60 seconds after nothing is left running",
                NodeRole::Option,
                Some(Taken {
                    kind: TakenKind::Rule,
                    ground: Some(RuleGround::Because {
                        evidence: "core/src/serve.rs:20".into()
                    }),
                    binds: true
                })
            ),
            (
                "choices/core/when-does-the-core-exit/never-it-starts-at-login",
                "Never, it starts at login",
                NodeRole::Option,
                None
            ),
        ]
    );
    assert_eq!(
        drawing.nodes[1].says,
        "An agent's terminal would end with its window."
    );
    assert!(
        drawing
            .edges
            .iter()
            .all(|e| e.from == CHOICE && e.kind == EdgeKind::Next && e.says.is_empty())
    );
    assert_eq!(drawing.edges.len(), 4);
    // The rule stands at its choice, so the rule hangs on the drawing and the drawing on the rule.
    let rules = fs::read_to_string(b.root.join(".tasktap/project/decided.md")).unwrap();
    assert!(
        rules.contains(&format!(
            "Key: {rule}\nBy: codex\nAt: {CHOICE}\nBecause: core/src/serve.rs:20\n"
        )),
        "{rules}"
    );
    assert!(
        b.run(&["read", "--at", CHOICE])
            .contains("[taken: it became this rule]")
    );
    // Taken back, the rule leaves the choice with none taken, and the board says so.
    b.run(&["remove", rule]);
    assert_eq!(
        b.board(CHOICE).refused.as_deref(),
        Some(
            format!(
                "“{Q}” has taken none of its options yet: the option taken is written with --took."
            )
            .as_str()
        )
    );
    // Without a ground the option taken is an assumption, which binds no one.
    assert_eq!(
        b.run(&["option", "Never, it starts at login", "--of", Q, "--took"]),
        format!(
            "Wrote Never, it starts at login (assumed/never-it-starts-at-login).\nWrote {Q} ({CHOICE}).\n"
        )
    );
    let drawing = b.board(CHOICE).drawing.unwrap();
    let taken = drawing.nodes.iter().find(|n| n.taken.is_some()).unwrap();
    assert_eq!(
        (taken.key.as_str(), taken.taken.clone()),
        (
            "assumed/never-it-starts-at-login",
            Some(Taken {
                kind: TakenKind::Assumption,
                ground: None,
                binds: false
            })
        )
    );
    let file = fs::read_to_string(b.root.join(".tasktap/project/choices/core.md")).unwrap();
    assert!(file.contains(
        "Option: Never, it starts at login\nSays: A service would run while nothing needs it.\nBecame: assumed/never-it-starts-at-login\n"
    ), "{file}");
}

#[test]
fn a_choice_drawn_after_the_fact_names_the_rule_the_plan_already_holds() {
    let mut b = Bench::new("tt-became");
    let rule = "decided/the-core-exits-60-seconds-after-nothing-is-left-running";
    b.run(&[
        "decide",
        "--at",
        "Core",
        "The Core exits 60 seconds after nothing is left running.",
        "--because",
        "core/src/serve.rs:20",
    ]);
    b.run(&["choice", Q, "--at", "Core"]);
    b.run(&["option", "At once, when nothing runs", "--of", Q]);
    assert_eq!(
        b.refused(&[
            "option",
            "60 seconds after nothing is left running",
            "--of",
            Q,
            "--took",
            "--became",
            rule
        ]),
        "Take an option now with --took and its ground, or name the rule or assumption it already became with --became, not both."
    );
    assert_eq!(
        b.refused(&["option", "Later", "--of", Q, "--became", "Core"]),
        "Core is neither a rule nor an assumption."
    );
    assert_eq!(
        b.run(&[
            "option",
            "60 seconds after nothing is left running",
            "--of",
            Q,
            "--became",
            rule
        ]),
        format!("Wrote {Q} ({CHOICE}).\n")
    );
    let drawing = b.board(CHOICE).drawing.unwrap();
    let taken = drawing.nodes.iter().find(|n| n.taken.is_some()).unwrap();
    assert_eq!(
        (taken.key.as_str(), taken.name.as_str(), taken.taken.clone()),
        (
            rule,
            "60 seconds after nothing is left running",
            Some(Taken {
                kind: TakenKind::Rule,
                ground: Some(RuleGround::Because {
                    evidence: "core/src/serve.rs:20".into()
                }),
                binds: true
            })
        )
    );
    // The rule keeps its place and its own ground; no second rule was written.
    let rules = fs::read_to_string(b.root.join(".tasktap/project/decided.md")).unwrap();
    assert_eq!(rules.matches("## ").count(), 1, "{rules}");
    assert!(
        rules.contains("At: part/core\nBecause: core/src/serve.rs:20\n"),
        "{rules}"
    );
}
