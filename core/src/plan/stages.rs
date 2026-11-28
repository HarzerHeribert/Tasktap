//! “Three stages”. The plan owns agreement and kept comparisons. The newest
//! job for a package supplies the work still happening on this machine.
use super::*;
use crate::{calls::Cx, effects, packages};
use std::collections::HashMap;
use std::fmt::Write;

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum StageReading {
    Legacy,
    Written,
}

pub(super) fn facts(items: &[PlanItem], runs: &[PackageRun], reading: StageReading) -> StageFacts {
    let written = reading == StageReading::Written;
    let mut lines_written = 0;
    let mut parts = BTreeMap::new();
    let mut changed = HashSet::new();
    let mut vision_lines_taken = 0;
    for item in items {
        if !item.element.text.trim().is_empty()
            && matches!(
                item.element.key.as_str(),
                "purpose" | "vision/for-whom" | "vision/done-when" | "vision/left-out"
            )
        {
            lines_written += 1;
            vision_lines_taken += u8::from(item.agreement == Agreement::Agreed);
        }
        if item.element.body == ElementBody::Part {
            if !written && item.agreement == Agreement::Changed {
                changed.insert(&item.element.key);
            }
            parts.insert(
                item.element.key.clone(),
                PartStage {
                    sketched: !written || !item.element.text.trim().is_empty(),
                    drawn: written.then_some(false),
                    agreed: item.agreement == Agreement::Agreed,
                    ..Default::default()
                },
            );
        }
    }
    let mut latest = HashMap::new();
    for run in runs {
        latest.entry(&run.package).or_insert(run);
    }
    let mut building_packages = 0;
    let mut returned_packages = 0;
    let mut unfinished = HashSet::new();
    let mut in_build = HashSet::new();
    let mut departed = HashSet::new();
    for item in items {
        let ElementBody::Package { part, package } = &item.element.body else {
            continue;
        };
        let Some(fact) = parts.get_mut(part) else {
            continue;
        };
        let run = latest.get(&item.element.key);
        // A branch can bring its own kept result. Only unsettled local work
        // overrides the portable state. A discarded attempt supplies no facts.
        let state = run
            .filter(|r| matches!(r.state, PackageState::Building | PackageState::Returned))
            .map_or(package.state, |r| r.state);
        let comparison = if state == PackageState::Kept {
            package.kept_with_picture.or_else(|| {
                run.filter(|r| r.state == PackageState::Kept)
                    .and_then(|r| r.followed_picture)
            })
        } else {
            run.and_then(|r| r.followed_picture)
        };
        building_packages += usize::from(state == PackageState::Building);
        returned_packages += usize::from(state == PackageState::Returned);
        fact.building |= matches!(
            state,
            PackageState::Building | PackageState::Returned | PackageState::Kept
        );
        if matches!(state, PackageState::Returned | PackageState::Kept) && comparison == Some(false)
        {
            departed.insert(part);
        } else if fact.building {
            in_build.insert(part);
        }
        if state != PackageState::Kept
            || comparison != Some(true)
            || (!written && item.agreement == Agreement::Changed)
        {
            unfinished.insert(part);
        } else {
            fact.built = true;
        }
    }
    for (key, fact) in &mut parts {
        let changed = changed.contains(key);
        fact.built &= !unfinished.contains(key) && !changed;
        if changed || departed.contains(key) {
            fact.building = false;
            in_build.remove(key);
        }
    }
    StageFacts {
        vision_lines_written: written.then_some(lines_written),
        current: if !in_build.is_empty() {
            ProjectStage::Build
        } else if parts.is_empty()
            && (if written {
                lines_written
            } else {
                vision_lines_taken
            }) < 4
        {
            ProjectStage::Vision
        } else {
            ProjectStage::Plan
        },
        vision_lines_taken,
        total_parts: parts.len(),
        tested_parts: parts.values().filter(|p| p.tested).count(),
        built_parts: parts.values().filter(|p| p.built).count(),
        building_packages,
        returned_packages,
        parts,
        next: None,
    }
}

pub(crate) fn read(cx: &mut Cx, args: ReadStages) -> Result<StageFacts, Error> {
    read_with(cx, args, StageReading::Legacy)
}

pub(crate) fn written(cx: &mut Cx, args: ReadStages) -> Result<StageFacts, Error> {
    read_with(cx, args, StageReading::Written)
}

fn read_with(cx: &mut Cx, args: ReadStages, reading: StageReading) -> Result<StageFacts, Error> {
    let p = project(cx, args.project_id)?;
    let plan = Plan::load(Path::new(&p.folder))?;
    let runs = effects::read(cx.core, |tx| packages::runs(tx, p.id))?;
    let mut facts = plan.read_stage_facts(&runs, reading);
    let changes = effects::read(cx.core, |tx| tx.part_changes(p.id))?;
    for (part, stage) in &mut facts.parts {
        stage.changed = changes.get(part).copied();
    }
    facts
        .parts
        .retain(|k, _| args.after.as_ref().is_none_or(|after| k > after));
    // Bound by bytes, since a part key is supplied by the project.
    let mut bytes = 512;
    let mut last = None;
    for (key, stage) in &facts.parts {
        bytes += json_len(&(key, stage)) + key.len() + 2;
        if bytes > MAX_FRAME {
            facts.next =
                Some(last.ok_or_else(|| invalid("A part key is too large for the stage facts."))?);
            break;
        }
        last = Some(key.clone());
    }
    if let Some(next) = &facts.next {
        facts.parts.retain(|k, _| k <= next);
    }
    Ok(facts)
}

pub(crate) fn words(facts: &StageFacts, at: Option<&str>) -> String {
    let mut words = String::new();
    if at.is_none() {
        writeln!(words, "## Stages\n\nVision — {} of 4 lines written\nPlan — {} of {} parts tested\nBuild — {} of {} parts built, {} building, {} returned",
            facts.vision_lines_written.unwrap_or_default(), facts.tested_parts, facts.total_parts, facts.built_parts, facts.total_parts,
            facts.building_packages, facts.returned_packages).unwrap();
    }
    for (key, f) in &facts.parts {
        if at.is_some_and(|at| at != key) {
            continue;
        }
        writeln!(
            words,
            "{key} — Sketched {}, Drawn {}, Tested {}, Building {}, Built {}, Agreed {}",
            f.sketched,
            f.drawn.unwrap_or(false),
            f.tested,
            f.building,
            f.built,
            f.agreed
        )
        .unwrap();
    }
    words
}

/// "Package 24. Rows". Moving an entry dates both its old and new part.
pub(super) fn touched_parts(
    old: &[PlanItem],
    current: &[PlanItem],
    changes: &[ChangedElement],
) -> HashSet<String> {
    let mut touched = HashSet::new();
    for items in [old, current] {
        let parents: HashMap<_, _> = items
            .iter()
            .map(|i| {
                let e = &i.element;
                let parent = match &e.body {
                    ElementBody::Part => Some(e.key.as_str()),
                    ElementBody::Step { part }
                    | ElementBody::State { part }
                    | ElementBody::Package { part, .. } => Some(part.as_str()),
                    ElementBody::Question { at, .. } => Some(at.as_str()),
                    ElementBody::Look { at, .. } | ElementBody::Decision { at } => at.as_deref(),
                    _ => None,
                };
                (
                    e.key.as_str(),
                    (matches!(e.body, ElementBody::Part), parent),
                )
            })
            .collect();
        for change in changes {
            let mut at = change.at.as_str();
            let mut seen = HashSet::new();
            while seen.insert(at) {
                match parents.get(at) {
                    Some((true, _)) => {
                        touched.insert(at.to_owned());
                        break;
                    }
                    Some((false, Some(parent))) => at = parent,
                    _ => break,
                }
            }
        }
    }
    touched
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moving_or_removing_a_nested_entry_dates_its_parts() {
        let item = |key: &str, body| PlanItem {
            agreement: Agreement::Agreed,
            element: PlanElement {
                author: None,
                key: key.into(),
                name: key.into(),
                text: String::new(),
                pictures: Vec::new(),
                body,
            },
        };
        let original = vec![
            item("part/one", ElementBody::Part),
            item("part/two", ElementBody::Part),
            item("part/three", ElementBody::Part),
            item(
                "flow/cue",
                ElementBody::Step {
                    part: "part/one".into(),
                },
            ),
            item(
                "open/stop",
                ElementBody::Question {
                    at: "flow/cue".into(),
                    answers: Vec::new(),
                },
            ),
        ];
        let mut moved = original.clone();
        moved[4].element.body = ElementBody::Question {
            at: "part/two".into(),
            answers: Vec::new(),
        };
        let change = [ChangedElement {
            at: "open/stop".into(),
            name: "Stop".into(),
            change: "changed".into(),
            sentence: String::new(),
        }];
        assert_eq!(
            touched_parts(&original, &moved, &change),
            HashSet::from(["part/one".into(), "part/two".into()])
        );
        assert_eq!(
            touched_parts(&moved, &original[..4], &change),
            HashSet::from(["part/two".into()])
        );
    }
}
