//! “Same page”, rules with a ground. An agent's rule stands on the person's words or on a proof; without either it
//! is an assumption, which binds no one. The person's own rule needs no ground.
use super::said::{self, Typed};
use super::*;
use crate::calls::Cx;

/// The refusal of a quote the person never typed.
pub(crate) const NOT_SAID: &str = "These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume).";
/// The refusal of an agent's rule without a ground.
pub(crate) const NO_GROUND: &str = "A rule needs a ground: the person's words (--said) or a proof (--because). Without one, write an assumption (assume).";
/// Added to `NO_GROUND` when the rule's sentence holds a number.
pub(crate) const AIM: &str =
    "State what the project is after rather than a number, unless the number is a measured edge.";

fn no_ground(sentence: &str) -> Error {
    if sentence.chars().any(|c| c.is_ascii_digit()) {
        invalid(format!("{NO_GROUND} {AIM}"))
    } else {
        invalid(NO_GROUND)
    }
}

/// The refusal of a `--because` that names nothing in the project.
pub(crate) fn unresolved(evidence: &str) -> Error {
    invalid(format!(
        "The ground {evidence} does not resolve. Name a proof's key, a record id or a path:line of the project."
    ))
}

/// Whether an element is a rule that binds: the person's own, or one with a ground.
pub(crate) fn binds(e: &PlanElement) -> bool {
    matches!(&e.body, ElementBody::Decision { ground, .. }
        if ground.is_some() || e.author == Some(PlanAuthor::Person))
}

/// The ground of a rule in words, for the read and the start brief.
pub(crate) fn ground_words(e: &PlanElement) -> Option<String> {
    match &e.body {
        ElementBody::Decision {
            ground: Some(RuleGround::Said { words, .. }),
            ..
        } => Some(format!("the person said: \"{words}\"")),
        ElementBody::Decision {
            ground: Some(RuleGround::Because { evidence }),
            ..
        } => Some(format!("because of {evidence}")),
        ElementBody::Decision { .. } if e.author == Some(PlanAuthor::Person) => {
            Some("the person's own rule".into())
        }
        _ => None,
    }
}

/// What the person typed in the project, newest first.
pub(crate) fn typed(
    core: &mut crate::serve::Core,
    project: ProjectId,
) -> Result<Vec<Typed>, Error> {
    Ok(crate::effects::read(core, |tx| tx.persons_words(project))?
        .into_iter()
        .map(|t| Typed {
            thought: t.id,
            when: t.created,
            text: t.text,
        })
        .collect())
}

/// `plan.said`: the person's original words that a quote matches in what they typed in the project.
pub(crate) fn said_call(cx: &mut Cx, args: SaidQuote) -> Result<RuleGround, Error> {
    let project = crate::live::project(cx, args.folder.as_deref())?;
    let typed = typed(cx.core, project)?;
    let found = said::check(&args.quote, &typed).ok_or_else(|| invalid(NOT_SAID))?;
    Ok(RuleGround::Said {
        words: found.words,
        thought: Some(found.thought),
        when: Some(found.when),
    })
}

/// Whether an edit writes a rule on the person's words, which the service checks.
pub(crate) fn quotes(edit: &PlanEdit) -> bool {
    matches!(edit, PlanEdit::Write { element, .. } if matches!(
        element.body,
        ElementBody::Decision { ground: Some(RuleGround::Said { .. }), .. }
    ))
}

impl Plan {
    /// A rule on the person's words that is not the one stored is checked against what they typed: it keeps their
    /// original words and where they typed them, or it is refused.
    pub(crate) fn heard(&self, mut edit: PlanEdit, typed: &[Typed]) -> Result<PlanEdit, Error> {
        if let PlanEdit::Write { element, .. } = &mut edit
            && let ElementBody::Decision {
                ground: Some(ground),
                ..
            } = &mut element.body
            && let RuleGround::Said { words, .. } = &*ground
        {
            let stored = self.element(&element.key).ok().and_then(|o| match &o.body {
                ElementBody::Decision { ground, .. } => ground.clone(),
                _ => None,
            });
            if stored.as_ref() != Some(&*ground) {
                let found = said::check(words, typed).ok_or_else(|| invalid(NOT_SAID))?;
                *ground = RuleGround::Said {
                    words: found.words,
                    thought: Some(found.thought),
                    when: Some(found.when),
                };
            }
        }
        Ok(edit)
    }

    /// An agent's rule needs a ground: the person's words the service found, or evidence that resolves. A rule
    /// whose sentence and ground did not change passes as it stands.
    pub(crate) fn check_ground(&self, e: &PlanElement, author: &PlanAuthor) -> Result<(), Error> {
        let ElementBody::Decision { ground, .. } = &e.body else {
            return Ok(());
        };
        if !matches!(author, PlanAuthor::Agent { .. }) {
            return Ok(());
        }
        if self
            .element(&e.key)
            .is_ok_and(|o| o.text == e.text && o.body == e.body)
        {
            return Ok(());
        }
        match ground {
            None => Err(no_ground(&e.text)),
            Some(RuleGround::Said { thought: None, .. }) => Err(invalid(NOT_SAID)),
            Some(RuleGround::Said { .. }) => Ok(()),
            Some(RuleGround::Because { evidence }) if self.resolves(evidence) => Ok(()),
            Some(RuleGround::Because { evidence }) => Err(unresolved(evidence)),
        }
    }

    /// Whether evidence names a proof of the plan, a record line, or a line of a file in the project.
    fn resolves(&self, evidence: &str) -> bool {
        let evidence = evidence.trim();
        if self
            .element(evidence)
            .is_ok_and(|e| matches!(e.body, ElementBody::Proof { .. }))
        {
            return true;
        }
        let id = evidence.strip_prefix("record/").unwrap_or(evidence);
        if !id.is_empty()
            && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
            && files::document(&self.root, &format!("record/{id}.jsonl"))
                .ok()
                .flatten()
                .is_some()
        {
            return true;
        }
        if let Some((path, line)) = evidence.rsplit_once(':')
            && let Ok(n) = line.parse::<usize>()
            && n >= 1
            && let Ok(file) = files::path(&self.root, path)
            && let Ok(text) = fs::read_to_string(file)
        {
            return text.lines().count() >= n;
        }
        false
    }

    /// `tasktap project read`'s rules: the binding ones with their grounds, then those without a ground, which
    /// bind no one, then the assumptions.
    pub(crate) fn rules_markdown(&self) -> String {
        let mut binding = vec![];
        let mut loose = vec![];
        let mut assumed = vec![];
        for b in self.blocks() {
            let raw = b.raw.trim_end_matches(['\r', '\n']).to_owned();
            match &b.element.body {
                ElementBody::Decision { .. } if binds(&b.element) => binding.push(raw),
                ElementBody::Decision { .. } => loose.push(raw),
                ElementBody::Assumption { .. } => assumed.push(raw),
                _ => {}
            }
        }
        let mut sections = vec![];
        for (title, blocks) in [
            ("# Rules", binding),
            ("# Rules without a ground: they bind no one", loose),
            (
                "# Assumptions: an agent's own choices, binding no one",
                assumed,
            ),
        ] {
            if !blocks.is_empty() {
                sections.push(format!("{title}\n\n{}", blocks.join("\n\n")));
            }
        }
        sections.join("\n\n")
    }
}
