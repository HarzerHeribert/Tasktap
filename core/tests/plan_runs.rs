//! “Runs that know the plan” exercises the device and session boundaries on a temporary core.
mod common;
use common::{Core, Folder};
use tasktap_proto::{BehaviourSettings, BriefSentence, SettingsValues, call};

#[test]
fn behaviour_round_trips_and_survives_restarting_the_core() {
    let folder = Folder::new("tt-behaviour");
    let core = Core::start(&folder);
    let mut device = core.device();
    let original = device
        .call::<call::SettingsBehaviour>(&SettingsValues { set: None })
        .unwrap()
        .unwrap();
    let sample: serde_json::Value = serde_json::from_str(include_str!(
        "../proto/samples/reply-settings.behaviour.json"
    ))
    .unwrap();
    assert_eq!(serde_json::to_value(&original).unwrap(), sample["ok"]);
    let mut settings = BehaviourSettings { ..original };
    settings.sentences[0].enabled = false;
    settings.sentences.push(BriefSentence {
        enabled: true,
        text: "Record the frame time.".into(),
    });
    assert_eq!(
        device
            .call::<call::SettingsBehaviour>(&SettingsValues {
                set: Some(settings.clone())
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
            .call::<call::SettingsBehaviour>(&SettingsValues { set: None })
            .unwrap()
            .unwrap(),
        settings
    );
}
