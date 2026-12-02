//! “Runs that know the plan” exercises the device and session boundaries on a temporary core.
mod common;
use common::{Core, Folder};
use tasktap_proto::{BriefSentence, SetSentences, SettingsValues, call};

#[test]
fn behaviour_round_trips_and_survives_restarting_the_core() {
    let folder = Folder::new("tt-behaviour");
    let core = Core::start(&folder);
    let mut device = core.device();
    let original = device
        .call::<call::SettingsSentences>(&SettingsValues { set: None })
        .unwrap()
        .unwrap();
    assert!(original.iter().any(|s| s.text.contains("in your terminal")));
    let mut settings = original;
    settings[0].enabled = false;
    settings.push(BriefSentence {
        enabled: true,
        text: "Record the frame time.".into(),
    });
    assert_eq!(
        device
            .call::<call::SettingsSentences>(&SettingsValues {
                set: Some(SetSentences {
                    sentences: settings.clone(),
                    expected_sentences: None
                })
            })
            .unwrap()
            .unwrap(),
        settings
    );
    drop(device);
    core.stop();
    let core = Core::start(&folder);
    assert_eq!(
        core.device()
            .call::<call::SettingsSentences>(&SettingsValues { set: None })
            .unwrap()
            .unwrap(),
        settings
    );
}

use common::returns::{hook, queued_return};
use common::{EXE, HOLD_MS, Scene};
use serde_json::{Value, json};
#[cfg(unix)]
use std::process::Stdio;
use std::{fs, path::Path, process::Command};
use tasktap_proto::{
    EditPlan, ElementBody, FOLLOW_PLAN, PlanEdit, PlanElement, RuleGround, SessionState,
};

fn edit(project: tasktap_proto::ProjectId, sentence: &str) -> EditPlan {
    EditPlan {
        project_id: Some(project),
        if_rev: None,
        edit: PlanEdit::Write {
            element: PlanElement {
                author: None,
                key: "part/workspace".into(),
                name: "Workspace".into(),
                text: sentence.into(),
                body: ElementBody::Part,
                pictures: vec![],
            },
            after: None,
        },
    }
}

#[test]
fn three_sessions_receive_only_their_part_and_never_their_own_change() {
    let mut s = Scene::new("tt-p3-hooks");
    let plan = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&plan).unwrap();
    fs::write(plan.join("purpose.md"), "# Purpose\n\nAn agreed purpose.\n").unwrap();
    let (_, first, mut a) = s.launch("Change the window");
    let (_, second, mut b) = s.launch("Change its keys");
    let log = s.log();
    let token = |id| &log.launched.iter().find(|l| l.session == id).unwrap().token;
    let root = s.data.0.join("app");
    let outside = s.project("elsewhere");
    s.w.ok::<call::PlanWrite>(&edit(outside, "Other project."));
    for (id, agent) in [(first, "claude"), (second, "codex")] {
        let input = if agent == "claude" {
            json!({"file_path":".tasktap/project/purpose.md"})
        } else {
            json!({"command":"*** Begin Patch\n*** Update File: src.txt\n*** Move to: .tasktap/project/purpose.md\n*** End Patch"})
        };
        let pre = json!({"cwd":root,"hook_event_name":"PreToolUse","tool_name":if agent=="claude"{"Edit"}else{"apply_patch"},"tool_input":input});
        let denied = hook(&s.data.0, token(id), agent, pre);
        assert_eq!(denied["hookSpecificOutput"]["permissionDecision"], "deny");
        assert_eq!(
            denied["hookSpecificOutput"]["permissionDecisionReason"],
            tasktap_core::plan_runs::DIRECT_WRITE
        );
        let command = "apply_patch <<'PATCH'\n*** Begin Patch\n*** Add File: .tasktap/project/new.md\n+Text\n*** End Patch\nPATCH";
        let bash = json!({"cwd":root,"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":command}});
        assert_eq!(
            hook(&s.data.0, token(id), agent, bash)["hookSpecificOutput"]["permissionDecisionReason"],
            tasktap_core::plan_runs::DIRECT_WRITE
        );
        for (command, denied) in [
            ("printf words >> '.tasktap/project/parts.md'", true),
            ("cd .tasktap/project && tee purpose.md < /dev/null", true),
            ("cp fresh.md .tasktap/project/purpose.md", true),
            ("cat < .tasktap/project/purpose.md", false),
            ("echo 'example > .tasktap/project/purpose.md'", false),
            (
                "cat <<'EXAMPLE'\napply_patch <<'PATCH'\n*** Add File: .tasktap/project/x\nEXAMPLE",
                false,
            ),
        ] {
            let bash = json!({"cwd":root,"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":command}});
            let answer = hook(&s.data.0, token(id), agent, bash);
            assert_eq!(
                answer["hookSpecificOutput"]["permissionDecision"] == "deny",
                denied,
                "{command}: {answer}"
            );
        }
        for path in [
            "src/new.rs",
            ".tasktap/project-old/ok.md",
            ".tasktap/project/../../ok.md",
        ] {
            let pre = json!({"cwd":root,"hook_event_name":"PreToolUse","tool_name":"Write","tool_input":{"file_path":path}});
            assert_eq!(
                hook(&s.data.0, token(id), agent, pre),
                Value::Null,
                "{path}"
            );
        }
        let read = json!({"cwd":root,"hook_event_name":"PreToolUse","tool_name":"Read","tool_input":{"file_path":".tasktap/project/purpose.md"}});
        assert_eq!(hook(&s.data.0, token(id), agent, read), Value::Null);
    }
    a.c.call::<call::PlanWrite>(&edit(s.project, "Original workspace."))
        .unwrap()
        .unwrap();
    assert!(
        a.c.call::<call::SessionPlanHook>(&tasktap_proto::PlanHook::Prompt)
            .unwrap()
            .unwrap()
            .context
            .is_none()
    );
    fs::write(root.join("keys.rs"), "fn keys() {}").unwrap();
    b.c.call::<call::RegistryMap>(&tasktap_proto::MapCode {
        project_id: None,
        at: "Workspace".into(),
        code: tasktap_proto::CodePiece::File {
            path: "keys.rs".into(),
        },
    })
    .unwrap()
    .unwrap();
    b.c.call::<call::SessionPlanChanges>(&tasktap_proto::Empty {})
        .unwrap()
        .unwrap();
    let (_, _, mut other) = s.launch("Handle audio");
    s.w.ok::<call::PlanWrite>(&edit(s.project, "The key switches tabs."));
    s.w.ok::<call::PlanWrite>(&edit(s.project, "The key opens the picture."));
    let read = tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    };
    let received = s.w.ok::<call::PlanRead>(&read);
    let ids: std::collections::BTreeSet<_> = received.activity.unwrap().unread["part/workspace"]
        .iter()
        .map(|a| a.session)
        .collect();
    assert_eq!(ids, [first, second].into_iter().collect());
    let context = |a: &mut common::Agent, hook| {
        a.c.call::<call::SessionPlanHook>(&hook)
            .unwrap()
            .unwrap()
            .context
    };
    assert_eq!(
        context(
            &mut other,
            tasktap_proto::PlanHook::Tool {
                cwd: None,
                writes: vec![]
            }
        ),
        None
    );
    assert_eq!(
        context(&mut other, tasktap_proto::PlanHook::Prompt).as_deref(),
        Some("Changed: Workspace. `tasktap project read` shows the plan.")
    );
    assert_eq!(context(&mut other, tasktap_proto::PlanHook::Prompt), None);
    for (id, agent) in [(first, "claude"), (second, "codex")] {
        let event = json!({"hook_event_name":"PreToolUse","tool_name":"Read","tool_input":{"file_path":"readme"}});
        let told = hook(&s.data.0, token(id), agent, event.clone());
        assert_eq!(
            told["hookSpecificOutput"]["additionalContext"],
            format!("Workspace: changed The key opens the picture.\n{FOLLOW_PLAN}")
        );
        assert_eq!(hook(&s.data.0, token(id), agent, event), Value::Null);
    }
    assert!(
        s.w.ok::<call::PlanRead>(&read)
            .activity
            .is_none_or(|a| a.unread.is_empty())
    );
    a.finish("Done");
    b.finish("Done");
    s.w.sync();
    let before = s.w.model.session(second).turn;
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Open the key list."));
    assert_eq!(s.w.model.session(second).state, SessionState::Idle);
    assert_eq!(s.w.model.session(second).turn, before);
    let event = json!({"hook_event_name":"UserPromptSubmit","prompt":"Continue","turn_id":"new","prompt_id":"new"});
    let told = hook(&s.data.0, token(second), "codex", event);
    assert_eq!(
        told["hookSpecificOutput"]["additionalContext"],
        format!("Workspace: changed Open the key list.\n{FOLLOW_PLAN}")
    );
    assert_eq!(
        fs::read_to_string(plan.join("purpose.md")).unwrap(),
        "# Purpose\n\nAn agreed purpose.\n"
    );
}

#[test]
fn a_changed_picture_is_reported_without_blocking_the_result() {
    let mut s = Scene::new("tt-show");
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Draw the workspace."));
    let (thought, session, mut agent) = s.launch("Draw the workspace");
    let token = s.log().launched[0].token.clone();
    let cwd = s.data.0.join("app");
    let file = cwd.join("example.svg");
    fs::write(&file, "<svg/>").unwrap();
    let outcome = agent.raw("preview.open", json!({"target":"example.svg","cwd":cwd}));
    assert!(
        matches!(outcome, tasktap_proto::Outcome::Ok(_)),
        "{outcome:?}"
    );
    let placed = cwd.join("placed.svg");
    fs::write(&placed, "<svg/>").unwrap();
    let outcome = agent.raw("picture.write", json!({"at":"part/workspace","file":"placed.svg","cwd":cwd,"sentence":"Show the workspace."}));
    assert!(
        matches!(outcome, tasktap_proto::Outcome::Ok(_)),
        "{outcome:?}"
    );
    fs::write(&placed, "<svg><rect/></svg>").unwrap();
    fs::write(&file, "<svg><circle/></svg>").unwrap();
    let stop = json!({"hook_event_name":"Stop","last_assistant_message":"Done","turn_id":"draw"});
    let _ = hook(&s.data.0, &token, "codex", stop);
    s.w.sync();
    assert_eq!(s.w.model.session(session).state, SessionState::Idle);
    let plan = tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    };
    let different = s.w.ok::<call::PlanRead>(&plan).activity.unwrap().different;
    assert_eq!(different.len(), 1);
    assert!(different[0].ends_with("/placed.svg"));
    let prompt = tasktap_proto::PlanHook::Prompt;
    let note = agent
        .c
        .call::<call::SessionPlanHook>(&prompt)
        .unwrap()
        .unwrap();
    assert!(note.refuse.is_none());
    assert!(
        note.context
            .unwrap()
            .contains("The result differs from what you showed:")
    );
    assert!(
        agent
            .c
            .call::<call::SessionPlanHook>(&prompt)
            .unwrap()
            .unwrap()
            .context
            .is_none()
    );
    fs::write(&placed, "<svg/>").unwrap();
    assert!(
        s.w.ok::<call::PlanRead>(&plan)
            .activity
            .is_none_or(|a| a.different.is_empty())
    );
    assert!(!s.w.model.results_of(thought).is_empty());
    drop(agent);
    drop(s.w);
    s.core.stop();
    let restarted = Core::start(&s.data.0);
    fs::write(&placed, "<svg><circle/></svg>").unwrap();
    let difference = restarted
        .watch()
        .ok::<call::PlanRead>(&plan)
        .activity
        .unwrap()
        .different;
    assert_eq!(difference, different);
}

#[test]
fn the_launched_terminal_gets_its_project_and_only_the_enabled_rules() {
    let mut s = Scene::real("tt-brief", "fixture");
    let plan = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&plan).unwrap();
    for (file, body) in [
        (
            "purpose.md",
            include_str!("fixtures/project-plan/purpose.md"),
        ),
        ("parts.md", include_str!("fixtures/project-plan/parts.md")),
        (
            "decided.md",
            include_str!("fixtures/project-plan/decided.md"),
        ),
    ] {
        fs::write(plan.join(file), body).unwrap();
    }
    let mut settings =
        s.w.ok::<call::SettingsSentences>(&SettingsValues { set: None });
    let off = settings[2].text.clone();
    settings[2].enabled = false;
    settings.push(BriefSentence {
        enabled: true,
        text: "Record frame time.".into(),
    });
    s.w.ok::<call::SettingsSentences>(&SettingsValues {
        set: Some(SetSentences {
            sentences: settings,
            expected_sentences: None,
        }),
    });
    let decisions = plan.join("decided.md");
    let notes = fs::read_to_string(&decisions).unwrap();
    fs::write(
        decisions,
        format!("{notes}\n## Keep the tide.\nKey: decided/tide\n\nKeep the tide.\n"),
    )
    .unwrap();
    let t = s.capture("Change the Notch");
    s.tick(HOLD_MS);
    s.w.until("the terminal gets the brief", |m| {
        m.thought(t)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    let terminal =
        s.w.model
            .session(s.w.model.thought(t).session_id.unwrap())
            .terminal_id
            .unwrap();
    let argv = &s.w.model.terminals[&terminal].argv;
    let prompt = &argv[argv.iter().position(|arg| arg == "--instructions").unwrap() + 1];
    for expected in [
        "shared picture",
        "The project lasts",
        "The notch brings questions",
        "Do the task.",
        "tasktap project read",
        "tasktap project pin",
        "tasktap project join",
        "tasktap project point",
        "tasktap project show",
        "Record frame time.",
        // “Same page”: how an agent talks with the person, what it shows, and rules on a ground.
        "Ask in your terminal, in plain words, and only what only the person can answer.",
        "Never name a thing by a code you invented.",
        "When you put something into the plan, say in one sentence where.",
        "A backend gets states, components or a proof, not a rendered picture",
        "A diagram holds at most about eight things.",
        // “Two drawings”: when to choose who does what and how a choice was made.
        "When more than one actor is involved and the order matters, draw who does what",
        "When something was decided once for a reason, draw how the choice was made",
        "tasktap project option <words> --of <question>",
        "A point says what would go wrong if it were ignored.",
        "A rule needs a ground",
        "A rule states what the project is after, not an arbitrary number.",
        "Your own choice is an assumption",
        "name the rule and its ground in your terminal and ask which holds",
        // The fixture's decisions have no ground: they bind no one.
        "Rules without a ground, which bind no one:\n- The project lasts:",
    ] {
        assert!(
            prompt.contains(expected),
            "{expected} missing from {prompt}"
        );
    }
    assert_eq!(
        prompt
            .matches("Show the plan where a picture says it faster")
            .count(),
        1
    );
    assert!(!prompt.contains("then mark agreement"));
    assert_eq!(prompt.matches("Keep the tide.").count(), 1);
    assert!(!prompt.contains(&off));
    assert!(!prompt.contains("Speech turns the words"));
}

#[test]
fn a_challenger_gets_its_rules_and_a_readable_snapshot_of_the_drawing() {
    use tasktap_proto::{
        AgentRoles, BoardId, ChallengePart, ChangeChallenge, PointAction, PrefPatch, Put, PutTarget,
    };
    let mut s = Scene::real("tt-challenge-brief", "fixture");
    let plan = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(plan.join("board/pins")).unwrap();
    fs::write(
        plan.join("purpose.md"),
        "# Purpose\n\nOther project context.\n",
    )
    .unwrap();
    fs::write(
        plan.join("parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShows time.\n",
    )
    .unwrap();
    fs::write(
        plan.join("board/places.jsonl"),
        r#"{"key":"pin/dial","x":0,"y":0,"part":"part/clock"}"#,
    )
    .unwrap();
    let pin = json!({"says":"The hands","body":{"kind":"drawing","width":100,"pad":{
        "drawing":BoardId::mint(),"part":"part/clock","caption":"Les aiguilles","names":["Hour"],
        "colors":[],"strokes":[{"color":0,"points":vec![[12,34]; 150]}],"version":1
    }}});
    fs::write(plan.join("board/pins/dial.json"), pin.to_string()).unwrap();
    s.w.ok::<call::Put>(&Put {
        target: PutTarget::Prefs(PrefPatch::AgentRoles(AgentRoles {
            challenge: "fixture".into(),
            ..Default::default()
        })),
        if_rev: None,
    });
    let mut settings =
        s.w.ok::<call::SettingsSentences>(&SettingsValues { set: None });
    settings.push(BriefSentence {
        enabled: true,
        text: "Write findings in French.".into(),
    });
    s.w.ok::<call::SettingsSentences>(&SettingsValues {
        set: Some(SetSentences {
            sentences: settings,
            expected_sentences: None,
        }),
    });
    let part = "part/clock";
    s.w.ok::<call::ChallengeChange>(&ChangeChallenge {
        project_id: Some(s.project),
        action: PointAction::Start { part: part.into() },
    });
    let thought =
        s.w.ok::<call::ChallengeRead>(&ChallengePart {
            project_id: s.project,
            part: part.into(),
        })
        .running
        .unwrap();
    s.tick(HOLD_MS);
    s.w.until("the challenger receives the reading", |m| {
        m.thought(thought)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    let session =
        s.w.model
            .session(s.w.model.thought(thought).session_id.unwrap());
    let args = &s.w.model.terminals[&session.terminal_id.unwrap()].argv;
    assert_eq!(
        args.iter()
            .map(|arg| arg.matches("Shows time.").count())
            .sum::<usize>(),
        1
    );
    let brief = &args[args.iter().position(|w| w == "--instructions").unwrap() + 1];
    assert!(
        brief.contains("Write findings in French.") && brief.contains(EXE),
        "{brief}"
    );
    assert!(!brief.contains("Other project context."));
    let cwd = Path::new(&session.cwd);
    let reading = fs::read_to_string(cwd.join("reading.txt")).unwrap();
    let file = ".tasktap/project/board/pins/dial.json";
    for words in [
        part,
        "Les aiguilles",
        "The hands",
        "Hour",
        file,
        "tasktap project challenge finish",
    ] {
        assert!(reading.contains(words), "{words} absent from reading");
    }
    assert!(
        !reading.contains("\"points\":"),
        "drawing coordinates in the prompt"
    );
    let copy: Value = serde_json::from_slice(&fs::read(cwd.join(file)).unwrap()).unwrap();
    assert_eq!(copy, pin);
}

#[test]
fn a_sandboxed_challenger_returns_its_point_to_the_assigned_reading() {
    use tasktap_proto::{
        AgentRoles, ChallengePart, ChangeChallenge, PointAction, PrefPatch, Put, PutTarget,
    };
    let mut s = Scene::new("challenge-return");
    let part = "part/clock";
    let folder = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&folder).unwrap();
    fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShow the hours.\n",
    )
    .unwrap();
    s.w.ok::<call::Put>(&Put {
        target: PutTarget::Prefs(PrefPatch::AgentRoles(AgentRoles {
            challenge: "fixture".into(),
            ..Default::default()
        })),
        if_rev: None,
    });
    s.w.ok::<call::ChallengeChange>(&ChangeChallenge {
        project_id: Some(s.project),
        action: PointAction::Start { part: part.into() },
    });
    let thought =
        s.w.ok::<call::ChallengeRead>(&ChallengePart {
            project_id: s.project,
            part: part.into(),
        })
        .running
        .unwrap();
    s.tick(HOLD_MS);
    s.w.until("the challenger starts", |m| {
        m.thought(thought).session_id.is_some()
    });
    let sid = s.w.model.thought(thought).session_id.unwrap();
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == sid)
        .unwrap()
        .token;
    queued_return(
        &s.data.0,
        &token,
        &[
            "project",
            "challenge",
            "gap",
            "--at",
            part,
            "--says",
            "Which hour is noon?",
        ],
        &[],
    );
    let page = s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    assert!(
        page.challenges
            .iter()
            .any(|p| p.words == "Which hour is noon?" && p.run == thought)
    );
}

#[test]
fn an_ordinary_session_raises_a_point_with_its_evidence_and_no_reading_finishes() {
    let mut s = Scene::new("tt-session-point");
    let folder = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&folder).unwrap();
    fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShow the hours.\n",
    )
    .unwrap();
    let (_, session, _agent) = s.launch("Look at the clock");
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let run = |args: &[&str]| {
        Command::new(EXE)
            .env("TASKTAP_SOCKET", s.data.0.join("core.sock"))
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(&token).unwrap().as_str().unwrap(),
            )
            .args(args)
            .output()
            .unwrap()
    };
    let raised = run(&[
        "project",
        "challenge",
        "gap",
        "--at",
        "part/clock",
        "--says",
        "The clock has no hour for noon.",
        "--detail",
        "Seen in clock.rs:12.",
    ]);
    assert!(
        raised.status.success(),
        "{}",
        String::from_utf8_lossy(&raised.stderr)
    );
    let finish = run(&["project", "challenge", "finish"]);
    assert!(!finish.status.success());
    let page = s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    let [point] = page.challenges.as_slice() else {
        panic!("one point expected")
    };
    assert_eq!(point.detail.as_deref(), Some("Seen in clock.rs:12."));
    assert_eq!(point.at, "part/clock");
}

/// “Same page”: a write from a terminal names its session and terminal on its record line, and the page counts
/// what the session put in each part for the strip, and says where the session works now.
#[test]
fn a_terminal_write_names_its_session_and_the_page_says_what_it_put_where() {
    let mut s = Scene::new("tt-puts");
    let folder = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&folder).unwrap();
    fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShow the hours.\n",
    )
    .unwrap();
    let (_, session, _agent) = s.launch("Draw the clock");
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let run = |args: &[&str]| {
        let out = Command::new(EXE)
            .env("TASKTAP_SOCKET", s.data.0.join("core.sock"))
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(&token).unwrap().as_str().unwrap(),
            )
            .arg("project")
            .args(args)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap()
    };
    run(&["step", "Wind", "--at", "Clock", "--says", "Wind it."]);
    run(&["state", "Ticking", "--at", "Clock", "--says", "It ticks."]);
    let terminal = s.w.model.session(session).terminal_id;
    let lines: Vec<tasktap_proto::ProjectRecord> = run(&["record"])
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect();
    let newest = &lines[0];
    assert_eq!(newest.thing, "Ticking");
    assert_eq!((newest.session, newest.terminal), (Some(session), terminal));
    let page = s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    assert!(page.next.is_none());
    let mark = page
        .unseen
        .as_ref()
        .unwrap()
        .iter()
        .find(|w| w.at == "states/clock/ticking")
        .unwrap();
    assert_eq!(mark.session, Some(session));
    let [puts] = page.puts.as_slice() else {
        panic!("one live session put entries: {:?}", page.puts)
    };
    assert_eq!((puts.session, puts.terminal), (session, terminal));
    assert_eq!(
        puts.parts,
        [tasktap_proto::PartPuts {
            part: Some("part/clock".into()),
            things: 2,
            rules: 0,
            assumptions: 0,
            keys: vec!["states/clock/ticking".into(), "flow/clock/wind".into()],
        }]
    );
    let working = &page.working["part/clock"];
    assert_eq!(
        working.iter().map(|a| a.session).collect::<Vec<_>>(),
        [session]
    );
}

/// “Same page”: a picture an agent shows on a part in a group is one thing in the strip, though the write also lists
/// the picture on the part; a picture shown without a group is that one thing too, and a step beside them another.
#[test]
fn a_picture_shown_on_a_part_counts_once_in_the_strip() {
    let mut s = Scene::new("tt-shown");
    let app = s.data.0.join("app");
    let folder = app.join(".tasktap/project");
    fs::create_dir_all(&folder).unwrap();
    fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Clock\nKey: part/clock\n\nShow the hours.\n",
    )
    .unwrap();
    let svg =
        |w: u32| format!("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{w}\" height=\"40\"/>");
    fs::write(app.join("face.svg"), svg(40)).unwrap();
    fs::write(app.join("hands.svg"), svg(60)).unwrap();
    let (_, session, _agent) = s.launch("Draw the clock");
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let socket = s.data.0.join("core.sock");
    let run = |args: &[&str]| {
        let out = Command::new(EXE)
            .current_dir(&app)
            .env("TASKTAP_SOCKET", &socket)
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(&token).unwrap().as_str().unwrap(),
            )
            .arg("project")
            .args(args)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
    };
    let read = |s: &mut Scene| {
        s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
            project_id: Some(s.project),
            since: None,
            since_record: None,
            cursor: None,
        })
    };
    run(&[
        "show", "face.svg", "--at", "Clock", "--in", "Faces", "--says", "The face",
    ]);
    let page = read(&mut s);
    let [puts] = page.puts.as_slice() else {
        panic!("one live session put entries: {:?}", page.puts)
    };
    let [part] = puts.parts.as_slice() else {
        panic!("one part: {:?}", puts.parts)
    };
    assert_eq!(part.part.as_deref(), Some("part/clock"));
    assert_eq!(
        (part.things, part.keys.len()),
        (1, 1),
        "the picture in its group is one thing: {part:?}"
    );
    assert!(part.keys[0].starts_with("picture/"), "{part:?}");
    // A second picture in a group and a step: three things in all, the part itself never one of them.
    run(&[
        "show",
        "hands.svg",
        "--at",
        "Clock",
        "--in",
        "Faces",
        "--says",
        "The hands",
    ]);
    run(&["step", "Wind", "--at", "Clock", "--says", "Wind it."]);
    let page = read(&mut s);
    let part = &page.puts[0].parts[0];
    assert_eq!(part.things, 3, "{part:?}");
    assert!(!part.keys.iter().any(|k| k == "part/clock"), "{part:?}");
}

/// “Same page”: an agent's rule stands on the person's typed words or on evidence; without either it is refused
/// with the sentence that says how to go on, and the read prints rules with their grounds, rules without one and
/// assumptions apart.
#[test]
fn an_agents_rule_needs_the_persons_words_or_a_proof_and_the_read_says_which() {
    let mut s = Scene::new("tt-rules");
    let folder = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&folder).unwrap();
    fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Alarm\nKey: part/alarm\n\nRings in the morning.\n",
    )
    .unwrap();
    fs::write(
        folder.join("decided.md"),
        "# Decided\n\n## Ring twice\nKey: decided/ring-twice\nBy: codex\nAt: part/alarm\n\nRing twice.\n",
    )
    .unwrap();
    fs::write(folder.join("notes.txt"), "one\ntwo\nthree\n").unwrap();
    let (_, session, _agent) =
        s.launch("pls keep the alarm as quiet as it can be at nigth. it wakes the whole house");
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let run = |args: &[&str]| {
        Command::new(EXE)
            .env("TASKTAP_SOCKET", s.data.0.join("core.sock"))
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(&token).unwrap().as_str().unwrap(),
            )
            .arg("project")
            .args(args)
            .output()
            .unwrap()
    };
    let ok = |args: &[&str]| {
        let out = run(args);
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap()
    };
    let refused = |args: &[&str]| {
        let out = run(args);
        assert!(
            !out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stdout)
        );
        String::from_utf8(out.stderr)
            .unwrap()
            .trim_end()
            .trim_start_matches("tasktap: ")
            .to_owned()
    };
    let quiet = ok(&[
        "decide",
        "--at",
        "Alarm",
        "The alarm stays quiet at night.",
        "--said",
        "keep the alarm as quiet as it can be at night",
    ]);
    assert_eq!(
        quiet,
        "Wrote The alarm stays quiet at night. (decided/the-alarm-stays-quiet-at-night).\n"
    );
    let decided = fs::read_to_string(folder.join("decided.md")).unwrap();
    assert!(
        decided.contains("Said: pls keep the alarm as quiet as it can be at nigth.\nSaid in: "),
        "{decided}"
    );
    assert_eq!(
        refused(&[
            "decide",
            "--at",
            "Alarm",
            "The alarm is loud.",
            "--said",
            "the alarm must always be loud at night"
        ]),
        "These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume)."
    );
    assert_eq!(
        refused(&["decide", "--at", "Alarm", "Wake the house slowly."]),
        "A rule needs a ground: the person's words (--said) or a proof (--because). Without one, write an assumption (assume)."
    );
    assert_eq!(
        refused(&["decide", "The app stays under 8 MB."]),
        "A rule needs a ground: the person's words (--said) or a proof (--because). Without one, write an assumption (assume). State what the project is after rather than a number, unless the number is a measured edge."
    );
    assert_eq!(
        refused(&[
            "decide",
            "--at",
            "Alarm",
            "Snooze is five minutes.",
            "--because",
            "nowhere.rs:4"
        ]),
        "The ground nowhere.rs:4 does not resolve. Name a proof's key, a record id or a path:line of the project."
    );
    ok(&[
        "proof",
        "Volume",
        "--at",
        "Alarm",
        "--run",
        "cargo test volume",
        "--says",
        "The night volume stays low.",
    ]);
    ok(&[
        "decide",
        "--at",
        "Alarm",
        "Night volume is the lowest step.",
        "--because",
        "proofs/alarm/volume",
    ]);
    // A decision without --at binds the whole project, on a file's line as its ground.
    ok(&[
        "decide",
        "The notes stay in the project.",
        "--because",
        ".tasktap/project/notes.txt:3",
    ]);
    let record = ok(&["record"]);
    let newest: tasktap_proto::ProjectRecord =
        serde_json::from_str(record.lines().next().unwrap()).unwrap();
    ok(&[
        "decide",
        "--at",
        "Alarm",
        "The alarm keeps its record.",
        "--because",
        &newest.id,
    ]);
    ok(&["assume", "--at", "Alarm", "The house sleeps from ten."]);
    let read = ok(&["read"]);
    let rules = read.find("# Rules\n").expect("the rules");
    let loose = read
        .find("# Rules without a ground: they bind no one")
        .expect("the rules without a ground");
    let assumed = read
        .find("# Assumptions: an agent's own choices, binding no one")
        .expect("the assumptions");
    assert!(rules < loose && loose < assumed, "{read}");
    assert!(read[rules..loose].contains("Said: pls keep the alarm"));
    assert!(read[rules..loose].contains("Because: proofs/alarm/volume"));
    assert!(read[rules..loose].contains(
        "## The notes stay in the project.\nKey: decided/the-notes-stay-in-the-project\n"
    ));
    assert!(read[loose..assumed].contains("## Ring twice"));
    assert!(read[assumed..].contains("The house sleeps from ten."));
    let page = s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
        project_id: Some(s.project),
        since: None,
        since_record: None,
        cursor: None,
    });
    let whole = page
        .items
        .iter()
        .find(|i| i.element.key == "decided/the-notes-stay-in-the-project")
        .unwrap();
    assert!(matches!(
        &whole.element.body,
        ElementBody::Decision {
            at: None,
            ground: Some(RuleGround::Because { .. })
        }
    ));
    let quiet = page
        .items
        .iter()
        .find(|i| i.element.key == "decided/the-alarm-stays-quiet-at-night")
        .unwrap();
    let ElementBody::Decision {
        ground:
            Some(RuleGround::Said {
                words,
                thought,
                when,
            }),
        ..
    } = &quiet.element.body
    else {
        panic!("a rule on the person's words")
    };
    assert_eq!(words, "pls keep the alarm as quiet as it can be at nigth.");
    assert!(thought.is_some() && when.is_some());
}

#[cfg(unix)]
fn adapter_start_prompt(agent: &str) -> String {
    use std::os::unix::fs::PermissionsExt;
    let data = Folder::new("p3cli");
    let bin = data.0.join("home/.local/bin");
    fs::create_dir_all(&bin).unwrap();
    let program = bin.join(agent);
    // Replay the app-server trust probe. All regular invocations just wait for stdin.
    let hooks = include_str!("fixtures/agents/codex/hooks-list.json").replace("/tmp/tasktap", EXE);
    fs::write(bin.join("hooks.json"), hooks).unwrap();
    let script = format!(
        r#"#!/bin/sh
bin=$(dirname "$0")
case " $* " in
    *' app-server '*) cat "$bin/hooks.json" ;;
    *)
        if [ '{agent}' = codex ]; then
            echo '{{"hook_event_name":"SessionStart","session_id":"test"}}' | '{EXE}' hook codex > "$bin/context.json"
        fi
        read -r line ;;
esac
"#
    );
    fs::write(&program, script).unwrap();
    fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
    let home = data.0.join("home");
    let own = home.join(match agent {
        "claude" => ".claude/settings.json",
        "agy" => ".gemini/settings.json",
        _ => ".codex/config.toml",
    });
    fs::create_dir_all(own.parent().unwrap()).unwrap();
    fs::write(&own, "Existing settings").unwrap();
    let core = Core::start_env(&data.0, &[], &[("PATH", &common::path_with(&bin))]);
    let mut s = Scene::on(core, data).running(agent);
    let plan = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(&plan).unwrap();
    fs::write(
        plan.join("purpose.md"),
        "# Purpose\n\nMake the work visible.\n",
    )
    .unwrap();
    fs::write(plan.join("decided.md"),"## One terminal per worker\nKey: decision/terminal\n\nKeep each worker in its own terminal.").unwrap();
    let t = s.capture("Review the work");
    s.tick(HOLD_MS);
    s.w.until("the native adapter starts its command", |m| {
        m.thought(t)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    let terminal =
        s.w.model
            .session(s.w.model.thought(t).session_id.unwrap())
            .terminal_id
            .unwrap();
    let args = &s.w.model.terminals[&terminal].argv;
    assert_eq!(Path::new(&args[0]), program);
    let last = args.last().unwrap();
    if agent == "agy" {
        assert!(last.starts_with("Review the work\n\nTasktap instructions\n"));
    } else {
        assert_eq!(last, "Review the work");
    }
    let instructions = if agent == "claude" {
        args[args
            .iter()
            .position(|a| a == "--append-system-prompt")
            .unwrap()
            + 1]
        .clone()
    } else if agent == "agy" {
        assert!(args.contains(&"--prompt-interactive".to_owned()));
        last.clone()
    } else {
        let file = bin.join("context.json");
        let end = std::time::Instant::now() + std::time::Duration::from_secs(5);
        loop {
            if let Ok(bytes) = fs::read(&file)
                && let Ok(reply) = serde_json::from_slice::<Value>(&bytes)
            {
                break reply["hookSpecificOutput"]["additionalContext"]
                    .as_str()
                    .unwrap()
                    .to_owned();
            }
            assert!(
                std::time::Instant::now() < end,
                "start hook returned no context"
            );
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
    };
    assert!(instructions.contains("Make the work visible."));
    assert!(instructions.contains("Keep each worker in its own terminal."));
    for command in ["read", "pin", "join", "point", "show"] {
        assert!(instructions.contains(&format!("tasktap project {command}")));
    }
    assert!(
        instructions.contains("Build a ready package with tasktap package build <package-key>")
    );
    assert!(
        args.iter()
            .any(|arg| arg.contains(&format!("hook {agent}")))
    );
    assert_eq!(fs::read_to_string(&own).unwrap(), "Existing settings");
    instructions
}

#[cfg(unix)]
#[test]
fn all_three_agent_commands_receive_the_plan_only_inside_tasktap() {
    for agent in ["claude", "codex", "agy"] {
        adapter_start_prompt(agent);
    }
}

#[test]
fn the_other_answering_hooks_refuse_in_their_native_format() {
    let mut s = Scene::new("tt-plugins");
    let (_, _, _agent) = s.launch("Read the plan");
    let token = s.log().launched[0].token.clone();
    let expected = tasktap_core::plan_runs::DIRECT_WRITE;
    let file = ".tasktap/project/parts.md";
    for (agent, input) in [
        ("opencode", json!({"type":"plan.write","paths":[file]})),
        (
            "pi",
            json!({"event":"tool_call","tool":"write","input":{"path":file}}),
        ),
        (
            "cursor-agent",
            json!({"hook_event_name":"preToolUse","tool_name":"Write","tool_input":{"file_path":file}}),
        ),
        (
            "goose",
            json!({"event":"PreToolUse","tool_name":"write","tool_input":{"path":file}}),
        ),
        (
            "crush",
            json!({"event":"PreToolUse","tool_name":"edit","tool_input":{"file_path":file}}),
        ),
    ] {
        let denied = hook(&s.data.0, &token, agent, input);
        match agent {
            "cursor-agent" => {
                assert_eq!(denied["permission"], "deny");
                assert_eq!(denied["agent_message"], expected);
            }
            "crush" | "goose" => assert_eq!(denied["reason"], expected),
            _ => assert_eq!(denied["refuse"], expected),
        }
    }
}

#[cfg(unix)]
#[test]
fn the_reporting_only_agent_receives_one_terminal_paste_while_working() {
    use std::os::unix::fs::{PermissionsExt, symlink};
    let data = Folder::new("p3line");
    let bin = data.0.join("home/.local/bin");
    fs::create_dir_all(&bin).unwrap();
    symlink(EXE, bin.join("tasktap")).unwrap();
    let program = bin.join("agy");
    // Replay Antigravity's status command, then show what crosses the real terminal.
    fs::write(
        &program,
        r#"#!/bin/sh
stty -echo
echo '{"agent_state":"idle"}' | tasktap hook agy
echo '{"agent_state":"working","conversation_id":"temporary"}' | tasktap hook agy
echo status-reported
while IFS= read -r line; do
    printf 'received:%s\n' "$line"
    printf '%s\n' "$line" >>received.log
    case "$line" in
        *'Follow the plan as changed.'*)
            echo '{"agent_state":"idle","conversation_id":"temporary","context_window":{"total_output_tokens":1}}' | tasktap hook agy ;;
        'Carry on')
            echo '{"agent_state":"working","conversation_id":"temporary","context_window":{"total_output_tokens":2}}' | tasktap hook agy ;;
    esac
done
"#,
    )
    .unwrap();
    fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
    let core = Core::start_env(&data.0, &[], &[("PATH", &common::path_with(&bin))]);
    let mut s = Scene::on(core, data).running("agy");
    let thought = tasktap_proto::ThoughtId::mint();
    let mut capture = common::typed(thought, "Build the workspace");
    capture.project_id = Some(s.project);
    capture.work_at = Some(tasktap_proto::WorkAt {
        at: "part/workspace".into(),
        word: tasktap_proto::LiveWord::Building,
    });
    s.w.ok::<call::ThoughtCapture>(&capture);
    s.tick(HOLD_MS);
    s.w.until("the reporting agent starts", |m| {
        m.thought(thought)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    let id = s.w.model.thought(thought).session_id.unwrap();
    let terminal = s.w.model.session(id).terminal_id.unwrap();
    let mut screen = common::Screen::start(&s.core, terminal, None);
    screen.until("status-reported");
    s.w.sync();
    assert_eq!(
        s.w.model.session(id).state,
        SessionState::Working,
        "{}",
        screen.text()
    );
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Earlier sentence."));
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Use the updated key."));
    screen.until("received:Follow the plan as changed.");
    let received = screen.text();
    assert!(
        received.contains("Workspace: changed Use the updated key."),
        "{received}"
    );
    assert!(!received.contains("Earlier sentence."), "{received}");
    s.w.until("the agent waits", |m| {
        m.session(id).state == SessionState::Idle
    });
    let turn = s.w.model.session(id).turn;
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Use the spare key."));
    std::thread::sleep(std::time::Duration::from_millis(2250));
    s.w.sync();
    assert_eq!(s.w.model.session(id).turn, turn);
    assert!(
        !fs::read_to_string(s.data.0.join("app/received.log"))
            .unwrap()
            .contains("spare key")
    );
    screen.line("Carry on");
    screen.until("Workspace: changed Use the spare key.");
}

/// Absolute paths select the installed CLIs. All of their files, environment, hooks and
/// model traffic belong to the test. No agent subscription is used.
#[cfg(unix)]
#[test]
#[ignore = "needs Claude Code, Codex, Python and a loopback socket"]
fn native_clients_enforce_the_project_hook_and_an_outside_session_has_none() {
    let mut s = Scene::new("p3native");
    let root = s.data.0.canonicalize().unwrap();
    let project = root.join("app");
    for (agent, key) in [
        ("claude", "TASKTAP_TEST_CLAUDE"),
        ("codex", "TASKTAP_TEST_CODEX"),
    ] {
        let binary =
            std::env::var_os(key).expect("set absolute paths to the two agent executables");
        s.w.ok::<call::Put>(&tasktap_proto::Put {
            target: tasktap_proto::PutTarget::Prefs(tasktap_proto::PrefPatch::Agent(Some(
                agent.into(),
            ))),
            if_rev: None,
        });
        s.w.ok::<call::PlanWrite>(&edit(s.project, "Use the original key."));
        let (_, session, mut agent_session) = s.launch("Change the plan");
        agent_session
            .c
            .call::<call::PlanWrite>(&edit(s.project, "My workspace."))
            .unwrap()
            .unwrap();
        let token = s
            .log()
            .launched
            .into_iter()
            .find(|l| l.session == session)
            .unwrap()
            .token;
        let home = root.join(agent);
        fs::create_dir_all(&home).unwrap();
        let settings = root.join(format!("{agent}.json"));
        let prompt = home.join("prompt.txt");
        fs::write(&prompt, adapter_start_prompt(agent)).unwrap();
        // This fixture creates a session without running the launcher. Give its
        // real Codex hook a pending plan edit before the first model request.
        if agent == "codex" {
            s.w.ok::<call::PlanWrite>(&edit(s.project, "Use the starting key."));
        }
        let flags = tasktap_core::agents::find(agent)
            .unwrap()
            .attach(Path::new(EXE), &home);
        let flags: Vec<_> = flags
            .into_iter()
            .map(|s| s.into_string().unwrap())
            .collect();
        fs::write(&settings, serde_json::to_vec(&flags).unwrap()).unwrap();
        fs::remove_file(project.join(".tasktap/project/probe.md")).ok();
        let mut child = Command::new("python3")
            .arg(
                Path::new(env!("CARGO_MANIFEST_DIR"))
                    .join("tests/fixtures/agents/plan-provider.py"),
            )
            .arg(agent)
            .arg(binary)
            .arg(&project)
            .arg(settings)
            .arg(prompt)
            .env_clear()
            .env("PATH", "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin")
            .env("HOME", &home)
            .env("TMPDIR", &root)
            .env("XDG_CONFIG_HOME", home.join("config"))
            .env("XDG_DATA_HOME", home.join("data"))
            .env("XDG_CACHE_HOME", home.join("cache"))
            .env("TASKTAP_SOCKET", root.join("core.sock"))
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(token).unwrap().as_str().unwrap(),
            )
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(15);
        while !home.join("started").exists() && child.try_wait().unwrap().is_none() {
            if std::time::Instant::now() >= deadline {
                child.kill().unwrap();
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        s.w.ok::<call::PlanWrite>(&edit(s.project, "Use the updated key."));
        fs::write(home.join("published"), "").unwrap();
        let result = child.wait_with_output().unwrap();
        assert!(
            result.status.success(),
            "{agent}: {}",
            String::from_utf8_lossy(&result.stderr)
        );
        // “Home”: the real clients received counted model responses and wrote
        // their own transcripts under the temporary home.
        let figures = s.w.ok::<call::AgentsUsage>(&tasktap_proto::Empty {});
        assert!(
            figures
                .iter()
                .any(|r| r.agent == agent && r.unit == "tokens" && r.used >= 20.),
            "{agent}: {:?}",
            figures
        );
        if agent == "codex" {
            assert!(
                figures.iter().any(|r| r.agent == agent
                    && r.unit == "percent"
                    && r.used == 12.5
                    && r.limit == Some(100.)),
                "{:?}",
                figures
            );
        }
    }
}

#[test]
fn task_points_to_project_places_without_adding_a_need() {
    use tasktap_proto::{FollowPointer, ProjectPointer};
    let mut s = Scene::new("tt-point");
    let root = s.data.0.join("app/.tasktap/project");
    fs::create_dir_all(root.join("packages")).unwrap();
    fs::write(root.join("purpose.md"), "# Purpose\n\nRead the tide.\n").unwrap();
    s.w.ok::<call::PlanWrite>(&edit(s.project, "Read from the harbour."));
    let sample: Value =
        serde_json::from_str(include_str!("../proto/samples/reply-plan.read.json")).unwrap();
    let mut package: PlanElement = serde_json::from_value(
        sample["ok"]["items"]
            .as_array()
            .unwrap()
            .iter()
            .map(|r| &r["element"])
            .find(|e| e["body"]["kind"] == "package")
            .unwrap()
            .clone(),
    )
    .unwrap();
    if let ElementBody::Package { part, .. } = &mut package.body {
        *part = "part/workspace".into();
    }
    let package_key = package.key.clone();
    s.w.ok::<call::PlanWrite>(&EditPlan {
        project_id: Some(s.project),
        if_rev: None,
        edit: PlanEdit::Write {
            element: package,
            after: None,
        },
    });
    fs::write(root.join("dial.svg"), "<svg/>").unwrap();
    let picture = ".tasktap/project/dial.svg";
    s.w.ok::<call::PlanWrite>(&EditPlan {
        project_id: Some(s.project),
        if_rev: None,
        edit: PlanEdit::Picture {
            at: "part/workspace".into(),
            picture: tasktap_proto::PlanPicture {
                view: None,
                file: picture.into(),
                sentence: "A tide dial.".into(),
            },
        },
    });
    let (_, session, mut agent) = s.launch("Show the tide");
    let page = s.w.ok::<call::PlanRead>(&tasktap_proto::ReadPlan {
        since_record: None,
        project_id: Some(s.project),
        cursor: None,
        since: None,
    });
    let pin = agent
        .c
        .call::<call::BoardPinAt>(&tasktap_proto::PinAt {
            at: "part/workspace".into(),
            if_rev: page.rev,
            words: "Keep the harbour visible".into(),
            file: None,
            says: "Harbour view".into(),
            group: None,
        })
        .unwrap()
        .unwrap();
    let token = s
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap()
        .token;
    let output = Command::new(EXE)
        .env("TASKTAP_SOCKET", s.data.0.join("core.sock"))
        .env(
            "TASKTAP_TOKEN",
            serde_json::to_value(&token).unwrap().as_str().unwrap(),
        )
        .args([
            "fixture-agent",
            "--hook",
            EXE,
            &format!("join:Workspace:{pin}:refers-to:reads"),
            "read:Workspace",
        ])
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(
        String::from_utf8_lossy(&output.stdout).contains("Workspace refers to Harbour view: reads")
    );
    let p = |place: &str| ProjectPointer {
        place: place.into(),
        says: "Look here.".into(),
    };
    for target in [
        "purpose",
        "Purpose",
        "Workspace",
        "part/workspace",
        &pin,
        &package_key,
        picture,
        "pad",
        "registry",
        "look",
        "settings/tasks",
        "settings/agents",
        "settings/models",
        "settings/behaviour",
        "settings/projects",
        "settings/voice",
        "settings/appearance",
        "settings/terminal",
        "settings/about",
        "result",
    ] {
        agent
            .c
            .call::<call::ProjectPoint>(&p(target))
            .unwrap()
            .unwrap();
    }
    assert!(
        agent
            .c
            .call::<call::ProjectPoint>(&p("settings/unknown"))
            .unwrap()
            .is_err()
    );
    agent
        .c
        .call::<call::ProjectPoint>(&p("pad"))
        .unwrap()
        .unwrap();
    s.w.ok::<call::ProjectFollow>(&FollowPointer {
        session,
        pointer: p("look"),
    });
    s.w.sync();
    assert_eq!(s.w.model.session(session).pointer, Some(p("pad")));
    assert!(s.w.model.questions.is_empty());
    s.w.ok::<call::ProjectFollow>(&FollowPointer {
        session,
        pointer: p("pad"),
    });
    s.w.sync();
    assert!(s.w.model.session(session).pointer.is_none());
    agent
        .c
        .call::<call::ProjectPoint>(&p("look"))
        .unwrap()
        .unwrap();
    let point = |route: Option<&Path>| {
        let mut cmd = Command::new(EXE);
        cmd.env_clear().env("CODEX_THREAD_ID", "test-session");
        if let Some(route) = route {
            cmd.env("TASKTAP_RETURN_ROUTE", route);
        }
        cmd.args([
            "project",
            "point",
            "registry",
            "--says",
            "Read the registry.",
        ])
        .output()
        .unwrap()
    };
    assert!(!point(None).status.success());
    let token = s.log().launched[0].token.clone();
    hook(
        &s.data.0,
        &token,
        "codex",
        json!({"hook_event_name":"SessionStart","session_id":"test-session"}),
    );
    let receipt = point(Some(&s.data.0.join("return-route")));
    assert!(receipt.status.success());
    assert!(
        String::from_utf8(receipt.stdout)
            .unwrap()
            .contains("queued")
    );
    let event = json!({"hook_event_name":"PostToolUse","tool_name":"Bash"});
    hook(&s.data.0, &token, "codex", event);
    s.w.sync();
    assert_eq!(
        s.w.model.session(session).pointer.as_ref().unwrap().place,
        "registry"
    );
    agent.finish("Done");
    s.w.sync();
    assert!(s.w.model.session(session).pointer.is_none());
}

#[test]
fn an_agent_can_propose_a_decision_and_read_its_projects_record() {
    use tasktap_proto::ProjectRecord;
    let mut scene = Scene::new("record-cli");
    scene
        .w
        .ok::<call::PlanWrite>(&edit(scene.project, "Show the tide."));
    let (_, session, _agent) = scene.launch("Decide how to show the tide");
    let launched = scene
        .log()
        .launched
        .into_iter()
        .find(|l| l.session == session)
        .unwrap();
    let command = |words: &[&str]| {
        let output = Command::new(EXE)
            .current_dir(&scene.data.0)
            .env("HOME", scene.data.0.join("home"))
            .env("TASKTAP_SOCKET", scene.data.0.join("core.sock"))
            .env(
                "TASKTAP_TOKEN",
                serde_json::to_value(&launched.token)
                    .unwrap()
                    .as_str()
                    .unwrap(),
            )
            .arg("project")
            .args(words)
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        String::from_utf8(output.stdout).unwrap()
    };
    let records = |words: &[&str]| -> Vec<ProjectRecord> {
        command(words)
            .lines()
            .map(|raw| serde_json::from_str(raw).unwrap())
            .collect()
    };
    command(&[
        "note",
        "--at",
        "Workspace",
        "Keep the last tide.",
        "--said",
        "decide how to show the tide",
    ]);
    let all = records(&["record"]);
    let proposal = all
        .iter()
        .find(|r| r.action == "wrote" && r.thing == "Keep the last tide.")
        .unwrap();
    assert_eq!(proposal.who, scene.w.model.session(session).agent);
    let taken = records(&["record", "decisions"]);
    assert_eq!(taken.len(), 1);
    assert_eq!(taken[0].action, "wrote");
    assert_eq!(taken[0].thing, "Keep the last tide.");
    assert!(taken[0].decision);
}

#[test]
fn an_ordinary_run_in_an_empty_folder_waits_for_the_first_plan_entry() {
    let mut scene = Scene::new("first-run");
    let plan = scene.data.0.join("app/.tasktap/project");
    let (_, _, mut agent) = scene.launch("Check the clock");
    let args = tasktap_proto::ReadRecord {
        project_id: Some(scene.project),
        before: None,
        decisions: false,
    };
    let started = scene.w.ok::<call::PlanRecord>(&args);
    assert_eq!(started.lines.len(), 1);
    assert_eq!(started.lines[0].action, "started");
    assert!(!plan.exists());
    agent.finish("Clock checked.");
    scene.w.sync();
    let returned = scene.w.ok::<call::PlanRecord>(&args);
    assert_eq!(returned.lines.len(), 1);
    assert!(!plan.exists());
    scene
        .w
        .ok::<call::PlanWrite>(&edit(scene.project, "Show the tide."));
    let saved = scene.w.ok::<call::PlanRecord>(&args);
    assert_eq!(
        saved
            .lines
            .iter()
            .filter(|r| r.id == returned.lines[0].id)
            .count(),
        1
    );
    assert_eq!(fs::read_dir(plan.join("record")).unwrap().count(), 2);
    let instructions = fs::read_to_string(scene.data.0.join("app/AGENTS.md")).unwrap();
    assert_eq!(
        instructions
            .matches("Show the plan where a picture says it faster")
            .count(),
        1
    );
}

#[test]
fn a_plan_created_outside_during_a_run_replaces_its_private_started_line() {
    let mut scene = Scene::new("first-run-outside");
    let plan = scene.data.0.join("app/.tasktap/project");
    let (_, _, mut agent) = scene.launch("Check the clock");
    let args = tasktap_proto::ReadRecord {
        project_id: Some(scene.project),
        before: None,
        decisions: false,
    };
    let started = scene.w.ok::<call::PlanRecord>(&args).lines[0].id.clone();
    fs::create_dir_all(&plan).unwrap();
    fs::write(plan.join("purpose.md"), "# Purpose\n\nRead the tide.\n").unwrap();
    agent.finish("Clock checked.");
    scene.w.sync();
    let rows = scene.w.ok::<call::PlanRecord>(&args).lines;
    assert!(
        rows.iter()
            .any(|row| row.tool == "Run" && row.id != started)
    );
    let drafts = fs::read_dir(scene.data.0.join("first-drafts"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    assert!(
        !drafts
            .join(".tasktap/project/record")
            .join(format!("{started}.jsonl"))
            .exists()
    );
}

#[test]
fn settings_windows_merge_independent_behaviour_edits() {
    let folder = Folder::new("tt-sentences-windows");
    let core = Core::start(&folder);
    let (mut left, mut right) = (core.device(), core.device());
    let both = left
        .call::<call::SettingsSentences>(&SettingsValues { set: None })
        .unwrap()
        .unwrap();
    let stale = right
        .call::<call::SettingsSentences>(&SettingsValues {
            set: Some(SetSentences {
                sentences: vec![],
                expected_sentences: Some(vec![]),
            }),
        })
        .unwrap()
        .unwrap_err();
    assert_eq!(stale.code, tasktap_proto::Code::Conflict);
    assert_eq!(
        left.call::<call::SettingsSentences>(&SettingsValues { set: None })
            .unwrap()
            .unwrap(),
        both
    );
}
