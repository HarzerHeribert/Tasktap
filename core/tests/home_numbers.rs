//! “Home”: the normal hooks and device calls, on a real socket in a temporary home.
mod common;

use common::{EXE, Scene, clear, typed};
use serde_json::{Value, json};
use std::{
    fs,
    io::Write,
    process::{Command, Stdio},
};
use tasktap_proto::{
    Assign, Capture, Empty, HomeNeedKind, HomeNumbers, Mode, ReadHomeNeeds, Secret, Status,
    ThoughtId, call,
};

fn numbers(scene: &mut Scene) -> HomeNumbers {
    scene.w.ok::<call::HomeNumbers>(&Empty {})
}

fn hook(scene: &Scene, agent: &str, token: &Secret, payload: &Value) {
    let mut child = Command::new(EXE)
        .args(["hook", agent])
        .env_clear()
        .env("HOME", &scene.data.0)
        .env("USERPROFILE", &scene.data.0)
        .env("TASKTAP_SOCKET", scene.data.0.join("core.sock"))
        .env(
            "TASKTAP_TOKEN",
            serde_json::to_value(token).unwrap().as_str().unwrap(),
        )
        .stdin(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    serde_json::to_writer(child.stdin.as_mut().unwrap(), payload).unwrap();
    child.stdin.take();
    let output = child.wait_with_output().unwrap();
    assert!(
        output.status.success(),
        "{agent}: {}",
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn waiting_counts_sessions_across_projects_and_a_saved_thought_starts_once() {
    let mut s = Scene::new("p8waiting");
    assert!(numbers(&mut s).usage.is_empty());
    let (_, _, mut a) = s.launch("First project");
    a.ask("first", "Which colour?");
    a.ask("second", "Which size?");
    a.sync();
    assert_eq!(numbers(&mut s).waiting_agents, 1);
    let project = s.project("second");
    s.script(clear(project), None);
    let (_, _, mut b) = s.launch("Other project");
    b.ask("other", "May I build?");
    b.sync();
    assert_eq!(numbers(&mut s).waiting_agents, 2);

    let id = ThoughtId::mint();
    let note = Capture {
        mode: Some(Mode::Note),
        ..typed(id, "Keep the full thought\nincluding its second line")
    };
    s.w.ok::<call::ThoughtCapture>(&note);
    let before = s.log().launched.len();
    let send = Assign {
        id,
        project_id: Some(project),
        session_id: None,
        card_id: None,
    };
    s.w.ok::<call::ThoughtUpdate>(&send);
    let t = s.w.model.thought(id);
    assert_eq!(t.text, note.text);
    assert_eq!(t.status, Status::Working);
    assert_eq!(t.project_id, Some(project));
    s.w.refused::<call::ThoughtUpdate>(&send);
    assert_eq!(s.log().launched.len(), before + 1);
}

#[test]
fn reports_survive_retries_and_restart_and_expire_at_the_supplied_reset() {
    let mut s = Scene::new("p8usage");
    for (agent, event) in [
        ("claude", include_str!("fixtures/agents/claude/stop.json")),
        ("codex", include_str!("fixtures/agents/codex/stop.json")),
        (
            "agy",
            include_str!("fixtures/agents/agy/state-working.json"),
        ),
        ("qwen", include_str!("fixtures/agents/qwen/Stop.json")),
        ("pi", include_str!("fixtures/agents/pi/agent-settled.json")),
        (
            "opencode",
            r#"{"type":"session.step.ended","id":"step","data":{"tokens":{"input":12,"output":2,"reasoning":3,"cache":{"read":4,"write":5}}}}"#,
        ),
    ] {
        s.w.ok::<call::Put>(&tasktap_proto::Put {
            target: tasktap_proto::PutTarget::Prefs(tasktap_proto::PrefPatch::Agent(Some(
                agent.into(),
            ))),
            if_rev: None,
        });
        let (_, sid, _) = s.launch("Read usage");
        assert_eq!(s.w.model.session(sid).agent, agent);
        let token = s
            .log()
            .launched
            .into_iter()
            .find(|r| r.session == sid)
            .unwrap()
            .token;
        let mut event: Value = serde_json::from_str(event).unwrap();
        let transcript = s.data.0.join(format!("{agent}.jsonl"));
        event["transcript_path"] = json!(transcript);
        match agent {
            "claude" => fs::write(&transcript, json!({"type":"assistant","message":{"role":"assistant","usage":{"input_tokens":10,"output_tokens":4,"cache_read_input_tokens":6}}}).to_string()).unwrap(),
            "codex" => {
                let mut file = fs::File::create(&transcript).unwrap();
                for used in [5.,12.5] {
                    writeln!(file,"{}", json!({"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"total_tokens":37}},"rate_limits":{"primary":{"window_minutes":300,"used_percent":used,"resets_at":s.now/1000+60},"secondary":{"window_minutes":10080,"used_percent":0.,"resets_at":s.now/1000+3600}}}})).unwrap();
                }
            }
            "agy" => {
                event["quota"]["gemini-5h"]["remaining_fraction"] = json!(0.75);
                event["quota"]["gemini-5h"]["reset_time"] = json!("2099-01-01T00:00:00Z");
            }
            "pi" => event["totalTokens"] = 123.into(),
            _ => {}
        }
        hook(&s, agent, &token, &event);
        hook(&s, agent, &token, &event);
    }
    let got = numbers(&mut s).usage;
    for (agent, plan, value, limit) in [
        ("agy", "gemini-5h", 25., Some(100.)),
        ("agy", "Last session", 0., None),
        ("codex", "5 hours", 12.5, Some(100.)),
        ("codex", "Weekly", 0., Some(100.)),
        ("codex", "Last session", 37., None),
        ("claude", "Last request", 20., None),
        ("opencode", "Last step", 26., None),
        ("pi", "Last request", 123., None),
        ("qwen", "Last input", 15740., None),
    ] {
        let row = got
            .iter()
            .find(|r| r.agent == agent && r.plan == plan)
            .unwrap_or_else(|| panic!("missing {agent}/{plan} in {got:?}"));
        assert_eq!((row.used, row.limit), (value, limit));
    }
    assert_eq!(got.len(), 9);
    s.tick(61_000);
    assert!(!numbers(&mut s).usage.iter().any(|r| r.plan == "5 hours"));
    let dir = s.data;
    drop(s.w);
    s.core.stop();
    let restarted = common::Core::start(&dir);
    assert!(
        restarted
            .device()
            .call::<call::HomeNumbers>(&Empty {})
            .unwrap()
            .unwrap()
            .usage
            .iter()
            .any(|r| r.agent == "agy" && r.used == 25.)
    );
}

#[test]
fn only_its_own_session_can_report_an_allowance_and_an_older_window_cannot_replace_it() {
    let mut s = Scene::new("p8scope");
    let (_, id, mut agent) = s.launch("Which allowance?");
    let mut row = tasktap_proto::PlanUsage {
        run: None,
        agent: s.w.model.session(id).agent.clone(),
        plan: "Weekly".into(),
        unit: "percent".into(),
        used: 12.5,
        limit: Some(100.),
        resets: tasktap_proto::Time::new(s.now + 200_000),
    };
    agent.c.call::<call::SessionUsage>(&row).unwrap().unwrap();
    row.resets = tasktap_proto::Time::new(s.now + 100_000);
    row.used = 99.;
    agent.c.call::<call::SessionUsage>(&row).unwrap().unwrap();
    row.agent = "another-agent".into();
    assert!(agent.c.call::<call::SessionUsage>(&row).unwrap().is_err());
    assert!(s.w.call::<call::SessionUsage>(&row).is_err());
    let usage = numbers(&mut s).usage;
    assert_eq!(usage.len(), 1);
    assert_eq!(usage[0].used, 12.5);
}

#[test]
fn edits_to_another_projects_open_questions_reach_home_and_leave_when_decided() {
    let mut s = Scene::new("p8plans");
    // Open a folder that already contains a plan, and stay on Home. The device
    // never opens a Project tab or makes a plan.read call in this test.
    let dir = s.data.0.join("second/.tasktap/project");
    fs::create_dir_all(dir.join("proposals")).unwrap();
    let picture = "01930000-0000-7000-8000-00000000000f";
    fs::write(dir.join("proposals").join(format!("{picture}.json")), json!({
        "id": picture, "author": {"kind":"agent","agent":"codex"},
        "edit":{"kind":"picture","at":"purpose","picture":{"file":"timer.svg","sentence":"The timer drawn back."}}
    }).to_string()).unwrap();
    let second = s.project("second");
    let args = ReadHomeNeeds {
        project_id: second,
        cursor: None,
    };
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    loop {
        let rows = s.w.ok::<call::HomeNeeds>(&args).needs;
        if !rows.is_empty() {
            assert_eq!(rows.len(), 1);
            assert_eq!(rows[0].kind, HomeNeedKind::Picture);
            assert_eq!(rows[0].title, "The timer drawn back.");
            assert_eq!(rows[0].key, picture);
            break;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "Home did not receive the existing picture proposal"
        );
        std::thread::sleep(std::time::Duration::from_millis(15));
    }
    let before = s.w.model.projects[&second].rev;
    let open = dir.join("open.md");
    fs::write(&open, "# Open questions\n\n## Which label?\nKey: open/label\nAt: purpose\n\nThe label needs a decision.\n").unwrap();
    s.w.until("the added question wakes Home", |m| {
        m.projects[&second].rev > before
    });
    let rows = s.w.ok::<call::HomeNeeds>(&args).needs;
    assert_eq!(rows.len(), 2);
    assert!(
        rows.iter()
            .any(|r| r.title == "Which label?" && r.kind == HomeNeedKind::Question)
    );
    assert!(
        s.w.ok::<call::HomeNeeds>(&ReadHomeNeeds {
            project_id: s.project,
            cursor: None
        })
        .needs
        .is_empty()
    );
    let before = s.w.model.projects[&second].rev;
    fs::write(open, "# Open questions\n").unwrap();
    s.w.until("the removed question wakes Home", |m| {
        m.projects[&second].rev > before
    });
    assert_eq!(s.w.ok::<call::HomeNeeds>(&args).needs.len(), 1);
}
