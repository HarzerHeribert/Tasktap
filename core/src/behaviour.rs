//! The four choices in “Settings › Behaviour” belong to this Tasktap installation.
use std::{fs, io, path::Path};
use tasktap_proto::{
    BehaviourPatch, BehaviourSettings, BriefSentence, Code, Departure, Error, SendOff,
    SettingsValues, TaskLevel,
};

use crate::calls::Cx;

pub fn defaults() -> BehaviourSettings {
    let sentences = [
        "When you leave the plan, say so in your result, not in a comment or a new document.",
        "Apply each correction only to the subject the person named.",
        "Bring a screenshot or recording of what you built.",
        "Do not invent a rule or a fallback. Name missing information in your terminal.",
        "Write no comment that explains or justifies a change. The reason goes in your result.",
    ];
    BehaviourSettings {
        unclear: TaskLevel::DoItAndNoteIt,
        send_off: SendOff::AgentsDecide,
        departure: Departure::FinishAndSaySo,
        sentences: sentences
            .into_iter()
            .enumerate()
            .map(|(i, text)| BriefSentence {
                text: text.into(),
                enabled: i < 4,
            })
            .collect(),
    }
}

pub fn read(data: &Path) -> io::Result<BehaviourSettings> {
    match fs::read(data.join("behaviour.json")) {
        Ok(bytes) => {
            #[derive(serde::Deserialize)]
            struct Saved {
                sentences: Vec<BriefSentence>,
            }
            let mut settings = defaults();
            let replacement = settings.sentences[3].text.clone();
            settings.sentences = serde_json::from_slice::<Saved>(&bytes)?.sentences;
            for s in &mut settings.sentences {
                if s.text == "Do not invent a rule or a fallback. Ask." {
                    s.text.clone_from(&replacement);
                }
            }
            Ok(settings)
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(defaults()),
        Err(e) => Err(e),
    }
}

pub fn settings(
    cx: &mut Cx,
    values: SettingsValues<BehaviourPatch>,
) -> Result<BehaviourSettings, Error> {
    let data = cx.core.terminals.data();
    let failed = |e: io::Error| {
        Error::new(
            Code::Failed,
            format!("Cannot read or save Behaviour settings: {e}"),
        )
    };
    let mut settings = read(data).map_err(failed)?;
    let Some(patch) = values.set else {
        return Ok(settings);
    };
    if patch
        .expected_sentences
        .as_ref()
        .is_some_and(|expected| expected != &settings.sentences)
    {
        return Err(Error::new(
            Code::Conflict,
            "The start sentences changed in another window. Read them again before saving.",
        ));
    }
    if let Some(value) = patch.sentences {
        settings.sentences = value;
    }
    if settings
        .sentences
        .iter()
        .any(|s| s.text.trim().is_empty() || s.text.contains('\0'))
    {
        return Err(Error::new(Code::Invalid, "Each start sentence needs text."));
    }
    let bytes = serde_json::to_vec(&serde_json::json!({"sentences":settings.sentences}))
        .map_err(io::Error::from)
        .map_err(failed)?;
    crate::agents::checks::whole(&data.join("behaviour.json"), &bytes).map_err(failed)?;
    Ok(settings)
}

/// Put the controls into words the agent can act on. Disabled sentences cost no words.
pub fn instructions(settings: &BehaviourSettings) -> String {
    let mut text = String::from("Finish the task and name any departure in the result.");
    for sentence in settings.sentences.iter().filter(|s| s.enabled) {
        text.push('\n');
        text.push_str(sentence.text.trim());
    }
    text
}

/// “Settings › Behaviour”. Both generations of the window edit the same ordered list.
pub(crate) fn sentences(
    cx: &mut Cx,
    args: SettingsValues<tasktap_proto::SetSentences>,
) -> Result<Vec<BriefSentence>, Error> {
    let set = args.set.map(|s| BehaviourPatch {
        sentences: Some(s.sentences),
        expected_sentences: s.expected_sentences,
        ..BehaviourPatch::default()
    });
    Ok(settings(cx, SettingsValues { set })?.sentences)
}
