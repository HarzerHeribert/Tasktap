//! “Proofs”: a proof runs as its own process and its outcome is known. Only a press (`plan.prove` from a device) or an
//! agent's explicit `align52 project prove` runs one; the command comes from the proof's entry as it stands then; the
//! outcome is one line of the plan's record and the proof carries it in what `plan.read` returns.
mod common;
use align52_proto::*;
use common::{Core, EXE, Folder, Watch};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::{Duration, Instant},
};

/// An outside agent's command in the project's folder, as Codex runs it outside Align52.
fn outside(root: &Path, args: &[&str]) -> String {
    let out = Command::new(EXE)
        .arg("project")
        .env("CODEX_THREAD_ID", "fixture-drawer")
        .env_remove("CLAUDECODE")
        .env_remove("CURSOR_AGENT")
        .env_remove("GEMINI_CLI")
        .env_remove("OPENCODE")
        .env_remove("ALIGN52_SOCKET")
        .env_remove("ALIGN52_TOKEN")
        .args(args)
        .current_dir(root)
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).unwrap()
}

struct Bench {
    w: Watch,
    project: ProjectId,
    root: PathBuf,
    _core: Core,
    _data: Folder,
}

impl Bench {
    /// A project of one part, Clock, with the proofs `(name, command)` an outside agent wrote.
    fn new(prefix: &str, proofs: &[(&str, &str)]) -> Bench {
        let data = Folder::new(prefix);
        let root = data.0.join("app");
        fs::create_dir_all(root.join(".align52/project")).unwrap();
        fs::write(
            root.join(".align52/project/parts.md"),
            "# Parts\n\n## Clock\nKey: part/clock\n\nShows the hours.\n",
        )
        .unwrap();
        for (name, run) in proofs {
            outside(
                &root,
                &[
                    "proof",
                    name,
                    "--at",
                    "Clock",
                    "--run",
                    run,
                    "--says",
                    "It holds.",
                ],
            );
        }
        let core = Core::start(&data);
        let mut w = core.watch();
        let project = w.ok::<call::ProjectAdd>(&AddProject {
            id: ProjectId::mint(),
            folder: root.to_str().unwrap().into(),
            name: None,
            create: false,
        });
        Bench {
            w,
            project,
            root,
            _core: core,
            _data: data,
        }
    }

    fn read(&mut self) -> PlanPage {
        self.w.ok::<call::PlanRead>(&ReadPlan {
            since_record: None,
            project_id: Some(self.project),
            since: None,
            cursor: None,
        })
    }

    fn item(&mut self, key: &str) -> PlanItem {
        let page = self.read();
        page.items
            .into_iter()
            .find(|i| i.element.key == key)
            .unwrap()
    }

    fn prove(
        &mut self,
        key: &str,
        terminal: TerminalId,
        seen: Option<&str>,
    ) -> Result<TerminalId, Error> {
        self.w.call::<call::PlanProve>(&ProveProof {
            project_id: Some(self.project),
            proof: key.into(),
            terminal,
            seen: seen.map(Into::into),
        })
    }

    /// The proof's last run once it is no longer running.
    fn outcome(&mut self, key: &str) -> ProjectRecord {
        let deadline = Instant::now() + Duration::from_secs(30);
        loop {
            let last = self.item(key).last_run;
            if let Some(line) =
                last.filter(|l| l.proof.as_ref().unwrap().outcome != ProofOutcome::Running)
            {
                return line;
            }
            assert!(Instant::now() < deadline, "{key} never ended");
            std::thread::sleep(Duration::from_millis(50));
        }
    }

    /// The proof's run lines in the project's record, newest first.
    fn lines(&self, key: &str) -> Vec<ProjectRecord> {
        let folder = self.root.join(".align52/project/record");
        let mut lines: Vec<ProjectRecord> = fs::read_dir(folder)
            .map(|d| d.flatten().collect::<Vec<_>>())
            .unwrap_or_default()
            .into_iter()
            .map(|e| serde_json::from_str(&fs::read_to_string(e.path()).unwrap()).unwrap())
            .filter(|l: &ProjectRecord| l.tool == "Proof" && l.place == key && l.proof.is_some())
            .collect();
        lines.sort_by(|a, b| b.id.cmp(&a.id));
        lines
    }

    fn terminals(&self) -> usize {
        self.w.model.terminals.len()
    }
}

fn run_of(line: &ProjectRecord) -> &ProofRun {
    line.proof.as_ref().unwrap()
}

#[test]
fn a_pressed_proof_runs_in_its_own_terminal_and_its_outcome_is_recorded() {
    let mut b = Bench::new("tt-proof", &[("Ticks", "exit 0"), ("Breaks", "exit 3")]);
    // An agent wrote both proofs: nothing ran.
    b.w.sync();
    assert_eq!(b.terminals(), 0, "writing a proof started a terminal");
    assert!(b.lines("proofs/clock/ticks").is_empty());
    let item = b.item("proofs/clock/ticks");
    assert_eq!(item.last_run, None);
    let ElementBody::Proof { run, run_by, .. } = &item.element.body else {
        panic!("a proof")
    };
    assert_eq!(run, "exit 0");
    assert_eq!(
        run_by,
        &Some(PlanAuthor::Agent {
            agent: "codex".into()
        }),
        "the command names the agent that wrote it"
    );

    // The press runs the command its entry holds.
    let first = TerminalId::mint();
    assert_eq!(
        b.prove("proofs/clock/ticks", first, Some("exit 0")),
        Ok(first)
    );
    let passed = b.outcome("proofs/clock/ticks");
    let ran = run_of(&passed);
    assert_eq!(ran.outcome, ProofOutcome::Passed);
    assert_eq!(
        (ran.command.as_str(), ran.terminal, ran.exit),
        ("exit 0", first, None)
    );
    assert!(ran.started <= ran.ended.unwrap() && ran.ended == Some(passed.when));
    assert_eq!(
        (
            passed.who.as_str(),
            passed.tool.as_str(),
            passed.action.as_str(),
            passed.thing.as_str()
        ),
        ("you", "Proof", "ran", "Ticks")
    );
    assert_eq!((passed.session, passed.blocks.as_ref()), (None, None));
    // One line per run: the started line was replaced by its outcome.
    assert_eq!(b.lines("proofs/clock/ticks"), std::slice::from_ref(&passed));
    // The terminal named the proof, ran the command through the login shell in the project's folder, and goes on as
    // the person's shell.
    b.w.until("the pane goes on as a shell", |m| {
        m.terminals
            .get(&first)
            .is_some_and(|t| t.kind == TerminalKind::Shell)
    });
    let t = &b.w.model.terminals[&first];
    // The folder is compared as the system resolves it: Windows may name the same folder in its short or its long form.
    assert_eq!(
        (
            t.state,
            t.project_id,
            std::fs::canonicalize(&t.cwd).unwrap()
        ),
        (
            TerminalState::Running,
            Some(b.project),
            std::fs::canonicalize(&b.root).unwrap()
        )
    );
    // The same press again is the same run: nothing starts twice.
    assert_eq!(b.prove("proofs/clock/ticks", first, None), Ok(first));
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(b.lines("proofs/clock/ticks").len(), 1);

    // A failing proof fails with its status.
    let second = TerminalId::mint();
    assert_eq!(b.prove("proofs/clock/breaks", second, None), Ok(second));
    let failed = b.outcome("proofs/clock/breaks");
    assert_eq!(
        (run_of(&failed).outcome, run_of(&failed).exit),
        (ProofOutcome::Failed, Some(3))
    );
    // The command line tool reads the outcome and who wrote the command.
    let read = outside(&b.root, &["read", "--at", "Breaks"]);
    assert!(read.contains("Run: exit 3\nRun by: codex\n"), "{read}");
    assert!(
        read.contains("Last run: failed with exit status 3 at "),
        "{read}"
    );
    assert!(read.contains(", asked by the person."), "{read}");
    let whole = outside(&b.root, &["read"]);
    assert!(
        whole.contains("Ticks (proofs/clock/ticks): Last run: passed at "),
        "{whole}"
    );
    // Only a proof runs.
    let refused = b.prove("part/clock", TerminalId::mint(), None).unwrap_err();
    assert_eq!(refused.code, Code::Invalid);
}

#[test]
fn a_changed_command_says_so_and_no_write_runs_a_proof() {
    let mut b = Bench::new("tt-proof-change", &[("Ticks", "exit 0")]);
    let first = TerminalId::mint();
    b.prove("proofs/clock/ticks", first, None).unwrap();
    assert_eq!(
        run_of(&b.outcome("proofs/clock/ticks")).outcome,
        ProofOutcome::Passed
    );
    b.w.sync();
    let terminals = b.terminals();

    // The person changes the command: nothing runs, and the outcome belongs to the command that ran.
    let mut proof = b.item("proofs/clock/ticks").element;
    let ElementBody::Proof { run, .. } = &mut proof.body else {
        panic!("a proof")
    };
    *run = "exit 1".into();
    b.w.ok::<call::PlanWrite>(&EditPlan {
        project_id: Some(b.project),
        if_rev: None,
        edit: PlanEdit::Write {
            element: proof,
            after: None,
        },
    });
    // And an agent changes its sentence only, outside Align52: the command stays the person's.
    outside(
        &b.root,
        &["change", "Ticks", "--says", "It ticks once a second."],
    );
    std::thread::sleep(Duration::from_millis(500));
    b.w.sync();
    assert_eq!(b.terminals(), terminals, "a write started a terminal");
    assert_eq!(
        b.lines("proofs/clock/ticks").len(),
        1,
        "a write ran the proof"
    );
    let item = b.item("proofs/clock/ticks");
    let ElementBody::Proof { run, run_by, .. } = &item.element.body else {
        panic!("a proof")
    };
    assert_eq!(
        (run.as_str(), run_by),
        ("exit 1", &Some(PlanAuthor::Person))
    );
    assert_eq!(
        item.element.author,
        Some(PlanAuthor::Agent {
            agent: "codex".into()
        })
    );
    let last = item.last_run.unwrap();
    assert_eq!(run_of(&last).command, "exit 0");
    let read = outside(&b.root, &["read", "--at", "Ticks"]);
    assert!(
        read.contains("Run by: the person\nNot run since its command changed. Its last run, of exit 0: passed at "),
        "{read}"
    );

    // A press that saw the earlier command runs nothing.
    let stale = TerminalId::mint();
    let refused = b
        .prove("proofs/clock/ticks", stale, Some("exit 0"))
        .unwrap_err();
    assert_eq!(refused.code, Code::Conflict);
    b.w.sync();
    assert!(!b.w.model.terminals.contains_key(&stale));
    // The command that stands now runs.
    let now = TerminalId::mint();
    b.prove("proofs/clock/ticks", now, Some("exit 1")).unwrap();
    let failed = b.outcome("proofs/clock/ticks");
    assert_eq!(
        (run_of(&failed).command.as_str(), run_of(&failed).exit),
        ("exit 1", Some(1))
    );
}

/// A second press while a proof runs goes to its terminal; closing that terminal interrupts the run, which is not a
/// failure. Windows has `ping` where a Mac has `sleep`.
#[test]
fn one_run_at_a_time_and_closing_its_terminal_interrupts_it() {
    let wait = if cfg!(windows) {
        "ping -n 30 127.0.0.1 >NUL"
    } else {
        "sleep 30"
    };
    let mut b = Bench::new("tt-proof-stop", &[("Waits", wait)]);
    let first = TerminalId::mint();
    b.prove("proofs/clock/waits", first, None).unwrap();
    let deadline = Instant::now() + Duration::from_secs(10);
    while b.item("proofs/clock/waits").last_run.is_none() {
        assert!(Instant::now() < deadline, "the run never said it runs");
        std::thread::sleep(Duration::from_millis(50));
    }
    let running = b.item("proofs/clock/waits").last_run.unwrap();
    assert_eq!(
        (
            running.action.as_str(),
            run_of(&running).outcome,
            run_of(&running).ended
        ),
        ("started", ProofOutcome::Running, None)
    );
    let second = TerminalId::mint();
    assert_eq!(b.prove("proofs/clock/waits", second, None), Ok(first));
    b.w.sync();
    assert!(!b.w.model.terminals.contains_key(&second));
    b.w.ok::<call::TerminalStop>(&Ref { id: first });
    let ended = b.outcome("proofs/clock/waits");
    assert_eq!(
        (run_of(&ended).outcome, run_of(&ended).exit),
        (ProofOutcome::Interrupted, None)
    );
    assert_eq!(b.lines("proofs/clock/waits").len(), 1);
    // A stopped terminal ends; it does not go on as a shell.
    b.w.until("the terminal ends", |m| {
        m.terminals[&first].state == TerminalState::Exited
    });
}

/// A run the service ended with itself (here a service killed while the proof ran) reads as interrupted after the next
/// start, with the time that start found it.
#[test]
fn a_run_the_service_ended_with_itself_is_interrupted() {
    let wait = if cfg!(windows) {
        "ping -n 30 127.0.0.1 >NUL"
    } else {
        "sleep 30"
    };
    let mut b = Bench::new("tt-proof-crash", &[("Waits", wait)]);
    b.prove("proofs/clock/waits", TerminalId::mint(), None)
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(10);
    while b.lines("proofs/clock/waits").is_empty() {
        assert!(Instant::now() < deadline, "the run never said it runs");
        std::thread::sleep(Duration::from_millis(50));
    }
    let Bench {
        w,
        project,
        root,
        _core: core,
        _data: data,
    } = b;
    drop(w);
    common::watchdog::kill(core.pid());
    drop(core);
    let core = Core::start(&data);
    let mut b = Bench {
        w: core.watch(),
        project,
        root,
        _core: core,
        _data: data,
    };
    let ended = b.outcome("proofs/clock/waits");
    assert_eq!(
        (ended.action.as_str(), run_of(&ended).outcome),
        ("ran", ProofOutcome::Interrupted)
    );
    assert!(run_of(&ended).ended.is_some());
    assert_eq!(b.lines("proofs/clock/waits").len(), 1);
}

/// A signal ends a run without a status. Windows has no signals.
#[cfg(unix)]
#[test]
fn a_signal_ends_a_run_without_a_status() {
    let mut b = Bench::new("tt-proof-signal", &[("Dies", "kill -TERM $$")]);
    b.prove("proofs/clock/dies", TerminalId::mint(), None)
        .unwrap();
    let ended = b.outcome("proofs/clock/dies");
    assert_eq!(
        (run_of(&ended).outcome, run_of(&ended).exit),
        (ProofOutcome::Signalled, None)
    );
    let read = outside(&b.root, &["read", "--at", "Dies"]);
    assert!(read.contains("Last run: ended by a signal at "), "{read}");
}

/// An agent in a Align52 terminal runs a proof only by its explicit command, and its run names it; writing a proof
/// runs nothing; outside Align52 the command refuses.
#[test]
fn an_agent_runs_a_proof_only_by_its_explicit_command() {
    let mut s = common::Scene::new("tt-proof-agent");
    let root = s.data.0.join("app");
    fs::create_dir_all(root.join(".align52/project")).unwrap();
    fs::write(
        root.join(".align52/project/parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShow the hours.\n",
    )
    .unwrap();
    let (_, session, _agent) = s.launch("Prove the clock");
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let agent = |args: &[&str]| {
        Command::new(EXE)
            .env("ALIGN52_SOCKET", s.data.0.join("core.sock"))
            .env(
                "ALIGN52_TOKEN",
                serde_json::to_value(&token).unwrap().as_str().unwrap(),
            )
            .arg("project")
            .args(args)
            .current_dir(&root)
            .output()
            .unwrap()
    };
    let wrote = agent(&[
        "proof",
        "Ticks",
        "--at",
        "Clock",
        "--run",
        "exit 0",
        "--says",
        "It ticks.",
    ]);
    assert!(
        wrote.status.success(),
        "{}",
        String::from_utf8_lossy(&wrote.stderr)
    );
    s.w.sync();
    let before = s.w.model.terminals.len();
    std::thread::sleep(Duration::from_millis(300));
    s.w.sync();
    assert_eq!(s.w.model.terminals.len(), before, "writing a proof ran it");
    let proved = agent(&["prove", "Ticks"]);
    assert!(
        proved.status.success(),
        "{}",
        String::from_utf8_lossy(&proved.stderr)
    );
    let said = String::from_utf8(proved.stdout).unwrap();
    assert!(
        said.starts_with("Ticks runs in a terminal of its own beside the plan."),
        "{said}"
    );
    let deadline = Instant::now() + Duration::from_secs(30);
    let line = loop {
        let page = s.w.ok::<call::PlanRead>(&ReadPlan {
            since_record: None,
            project_id: Some(s.project),
            since: None,
            cursor: None,
        });
        let last = page
            .items
            .into_iter()
            .find(|i| i.element.key == "proofs/clock/ticks")
            .and_then(|i| i.last_run);
        if let Some(line) = last.filter(|l| run_of(l).outcome != ProofOutcome::Running) {
            break line;
        }
        assert!(Instant::now() < deadline, "the agent's run never ended");
        std::thread::sleep(Duration::from_millis(50));
    };
    let terminal = s.w.model.session(session).terminal_id;
    assert_eq!(run_of(&line).outcome, ProofOutcome::Passed);
    assert_eq!(
        (line.who.as_str(), line.session, line.terminal),
        ("claude", Some(session), terminal)
    );
    assert_ne!(
        Some(run_of(&line).terminal),
        terminal,
        "the proof ran in a terminal of its own"
    );
    // Outside Align52 the command refuses and nothing runs.
    let out = Command::new(EXE)
        .arg("project")
        .env("CODEX_THREAD_ID", "fixture-drawer")
        .env_remove("ALIGN52_SOCKET")
        .env_remove("ALIGN52_TOKEN")
        .args(["prove", "Ticks"])
        .current_dir(&root)
        .output()
        .unwrap();
    assert!(!out.status.success());
    assert!(
        String::from_utf8_lossy(&out.stderr).contains("A proof runs from an Align52 terminal"),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
}
