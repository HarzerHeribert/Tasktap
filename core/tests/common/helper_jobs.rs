//! Inputs shared by the two provider tests for “The helper”. The result is a real
//! completed Tasktap turn. Each model answer comes back through the public call.
use super::*;
use serde_json::{Value, json};
use std::path::Path;
use tasktap_proto::*;

pub fn exercise(
    core: &Core,
    w: &mut Watch,
    project: ProjectId,
    folder: &Path,
    mut respond: impl FnMut(&Value),
    exact: bool,
) {
    let plan = folder.join(".tasktap/project");
    std::fs::create_dir_all(plan.join("flow")).unwrap();
    std::fs::write(
        plan.join("flow/marée.md"),
        "# Flow\n\n## Read tide\nKey: flow/marée/lire\n\nRead the harbour scale.\n",
    )
    .unwrap();
    std::fs::write(
        folder.join("README.md"),
        "A tide clock shows the next tide at the harbour.",
    )
    .unwrap();
    std::fs::write(
        plan.join("parts.md"),
        "# Parts

## Tide clock
Key: part/marée

Draw the next tide in `clock.rs` and `ghp_examplefixturebasename.rs`.",
    )
    .unwrap();
    std::fs::write(
        folder.join("clock.svg"),
        r#"<svg xmlns="http://www.w3.org/2000/svg"><text>LOW TIDE</text></svg>"#,
    )
    .unwrap();
    std::fs::write(folder.join("clock.rs"), "fn tide_marker() {}").unwrap();
    std::fs::write(
        folder.join("ghp_examplefixturebasename.rs"),
        "fn second_clock() {}",
    )
    .unwrap();
    std::fs::write(folder.join("unrelated.rs"), "fn unrelated_marker() {}").unwrap();
    let id = ThoughtId::mint();
    let script = FixtureScript {
        route: Route::Unknown,
        refuse: None,
        unrecordable: false,
        pause: false,
        agent: None,
    };
    w.ok::<call::FixtureScript>(&script);
    let mut capture = typed(id, "Build the clock");
    capture.project_id = Some(project);
    capture.agent = Some("fixture".into());
    w.ok::<call::ThoughtCapture>(&capture);
    let log = w.ok::<call::FixtureScript>(&script);
    let mut agent = core.agent(&log.launched.last().unwrap().token);
    agent.ready();
    agent.begin();
    agent.finish("Built the tide clock. The harbour selector still waits.");
    w.until("the clock result", |m| !m.results_of(id).is_empty());
    let result = w.model.results_of(id)[0].id;
    let piece = json!({"kind":"file","path":"clock.rs"});
    let samples = [
        (
            "helper.draft",
            json!({"id":project}),
            json!({"purpose":"Show the next tide.","vision":{"for_whom":"Harbour crews.","done_when":"The clock shows the next tide.","left_out":"Weather forecasts."},"parts":[{"name":"Clock","text":"Display the time."}]}),
        ),
        (
            "helper.part",
            json!({"project_id":project,"pieces":[piece]}),
            json!([{"code":piece,"part":"part/marée"}]),
        ),
        (
            "helper.picture",
            json!({"project_id":project,"at":"part/marée","picture":{"file":"clock.svg","sentence":"The picture says HIGH TIDE."}}),
            json!({"at":"part/marée","text":"The picture says LOW TIDE."}),
        ),
        (
            "helper.review",
            json!({"project_id":project,"at":"part/marée","result":result}),
            json!([{"at":"part/marée","text":"Which harbour sets the clock?"}]),
        ),
        (
            "helper.result",
            json!({"id":result}),
            json!("The tide clock is built. The harbour selector waits."),
        ),
    ];
    for (name, args, expected) in &samples {
        let mut proposed = expected.clone();
        if *name == "helper.draft" {
            proposed["parts"][0]["folders"] = json!(["."]);
        }
        respond(&json!({"answer":proposed}));
        let outcome = w.raw(name, args.clone());
        let Outcome::Ok(answer) = outcome else {
            panic!("{name}: {outcome:?}")
        };
        assert!(!answer.is_null(), "{name}");
        if exact {
            let mut expected = expected.clone();
            if *name == "helper.draft" {
                expected["parts"][0]["text"] = json!("Display the time.\nRead from project root");
            }
            assert_eq!(answer, expected, "{name}");
        } else {
            eprintln!("{name} {answer}");
            if *name == "helper.part" {
                assert_eq!(answer[0]["part"], "part/marée");
            }
            if *name == "helper.picture" {
                assert!(
                    answer["text"]
                        .as_str()
                        .unwrap()
                        .to_lowercase()
                        .contains("tide")
                );
            }
        }
    }
    let mut choices = w
        .ok::<call::SettingsModels>(&SettingsValues { set: None })
        .choices;
    choices.helper = Some(HelperModel::Off);
    w.ok::<call::SettingsModels>(&SettingsValues { set: Some(choices) });
    for (name, args, _) in samples {
        assert!(
            matches!(w.raw(name,args),Outcome::Ok(v) if v.is_null()),
            "{name} when off"
        );
    }
}
