//! “Terminals first”. Settings stores the editable sentences added to a run's brief.
use crate::calls::Cx;
use align52_proto::{BriefSentence, Code, Error, SetSentences, SettingsValues};
use std::{fs, io, path::Path};
pub fn defaults() -> Vec<BriefSentence> {
    let sentences = [
        "When you leave the plan, say so in your result, not in a comment or a new document.",
        "Apply each correction only to the subject the person named.",
        "Bring a screenshot or recording of what you built.",
        "Do not invent a rule or a fallback. Say in your terminal what is missing, and carry on with what is clear.",
        "Write no comment that explains or justifies a change. The reason goes in your result.",
    ];
    sentences
        .into_iter()
        .enumerate()
        .map(|(i, text)| BriefSentence {
            text: text.into(),
            enabled: i < 4,
        })
        .collect()
}

pub fn read(data: &Path) -> io::Result<Vec<BriefSentence>> {
    match fs::read(data.join("behaviour.json")) {
        Ok(bytes) => {
            #[derive(serde::Deserialize)]
            struct Saved {
                sentences: Vec<BriefSentence>,
            }
            let replacement = defaults()[3].text.clone();
            let mut settings = serde_json::from_slice::<Saved>(&bytes)?.sentences;
            for s in &mut settings {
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

pub(crate) fn sentences(
    cx: &mut Cx,
    values: SettingsValues<SetSentences>,
) -> Result<Vec<BriefSentence>, Error> {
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
        .is_some_and(|expected| expected != &settings)
    {
        return Err(Error::new(
            Code::Conflict,
            "The start sentences changed in another window. Read them again before saving.",
        ));
    }
    settings = patch.sentences;
    if settings
        .iter()
        .any(|s| s.text.trim().is_empty() || s.text.contains('\0'))
    {
        return Err(Error::new(Code::Invalid, "Each start sentence needs text."));
    }
    let bytes = serde_json::to_vec(&serde_json::json!({"sentences":settings}))
        .map_err(io::Error::from)
        .map_err(failed)?;
    crate::agents::checks::whole(&data.join("behaviour.json"), &bytes).map_err(failed)?;
    Ok(settings)
}

/// Put the controls into words the agent can act on. Disabled sentences cost no words.
pub fn instructions(settings: &[BriefSentence]) -> String {
    let mut text = String::from("Finish the task and name any departure in the result.");
    for sentence in settings.iter().filter(|s| s.enabled) {
        text.push('\n');
        text.push_str(sentence.text.trim());
    }
    text
}
