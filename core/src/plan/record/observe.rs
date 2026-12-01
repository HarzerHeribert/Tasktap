//! “Plan and page” also allows an editor or a checkout to change the files.
//! Remember the last state on this device. A tool receipt carries fingerprints
//! for exactly the fields it wrote, so a neighbouring editor save in the same
//! Markdown file survives a coalesced filesystem notification.
use super::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Serialize, Deserialize, PartialEq, Eq)]
struct Item {
    hash: String,
    tool: String,
    name: String,
    place: String,
}
type Items = BTreeMap<String, Item>;
type Marks = BTreeMap<String, Option<String>>;

#[derive(Serialize, Deserialize)]
struct Receipt {
    #[serde(flatten)]
    row: ProjectRecord,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    changes: Marks,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    previous: Marks,
}

fn collect(file: &str, raw: &str) -> Result<Items, Error> {
    let mut items = Items::new();
    let mut add = |id: &str, tool: &str, name: &str, place: &str, content: &str| {
        items.insert(
            format!("{file}#{id}"),
            Item {
                hash: agreement::digest(content.as_bytes()),
                tool: tool.into(),
                name: name.into(),
                place: place.into(),
            },
        );
    };
    if file.ends_with(".md") {
        for block in Doc::parse(file.into(), raw)?.blocks {
            let e = block.element;
            let name = if matches!(e.body, ElementBody::Decision { .. }) {
                &e.text
            } else {
                &e.name
            };
            add(&e.key, tool(&e.body), name, &e.key, block.raw.trim_end());
        }
    } else if file.starts_with("proposals/") {
        let p: LegacyProposal = serde_json::from_str(raw).map_err(files::read_err)?;
        let (tool, name) = match &p.edit {
            PlanEdit::Write { element, .. } => (tool(&element.body), element.name.as_str()),
            PlanEdit::Picture { picture, .. } => ("Picture", picture.sentence.as_str()),
            PlanEdit::Remove { at } => ("Proposal", at.as_str()),
        };
        add(
            "",
            tool,
            name,
            &p.id.uuid().to_string(),
            &serde_json::to_string(&p).unwrap(),
        );
    } else if file == "board/places.jsonl" {
        for row in raw.lines() {
            let place: serde_json::Value = serde_json::from_str(row).map_err(files::read_err)?;
            if let Some(key) = place["key"].as_str() {
                add(key, "Select", key, key, &place.to_string());
            }
        }
    } else if let Some(leaf) = file
        .strip_prefix("board/pins/")
        .and_then(|s| s.strip_suffix(".json"))
    {
        let p: BoardPin = serde_json::from_str(raw).map_err(files::read_err)?;
        let shape_thing = match &p.body {
            PinBody::Shape { shape, .. } if p.says.is_empty() => {
                let word = serde_json::to_value(shape)
                    .ok()
                    .and_then(|v| v.as_str().map(str::to_owned))
                    .unwrap_or_default();
                word[..1].to_uppercase() + &word[1..]
            }
            _ => p.says.clone(),
        };
        let tool = match p.body {
            PinBody::Other => "Pin",
            PinBody::Note { .. } => "Note",
            PinBody::Picture { .. } => "Picture",
            PinBody::Drawing { .. } | PinBody::Shape { .. } => "Pen",
            PinBody::Line { .. } => "Connection",
        };
        add(
            "",
            tool,
            &shape_thing,
            &format!("pin/{leaf}"),
            &serde_json::to_string(&p).unwrap(),
        );
    } else if file == "challenges.json" {
        let history: challenge::History =
            serde_json::from_str(raw).map_err(|e| files::damaged(file, e))?;
        for point in history.points() {
            let place = format!("challenge/{}", point.id.uuid());
            let detail = match &point.resolution {
                ChallengeState::Open => point.words.clone(),
                ChallengeState::Answered { words } => format!("{} — {words}", point.words),
                ChallengeState::Aside { reason } => format!("{} — {reason}", point.words),
                ChallengeState::Tried { finding, .. } => format!("{} — {finding}", point.words),
            };
            add(
                &place,
                "Challenge",
                &detail,
                &place,
                &serde_json::to_string(point).unwrap(),
            );
        }
    } else if file == "agreements.json" {
        let seals: BTreeMap<String, String> = serde_json::from_str(raw).map_err(files::read_err)?;
        for (key, hash) in seals {
            add(&key, "Agreement", &key, &key, &hash);
        }
    } else if file == "code.json" {
        let value: serde_json::Value = serde_json::from_str(raw).map_err(files::read_err)?;
        for b in value["bindings"].as_array().into_iter().flatten() {
            let code = &b["code"];
            add(
                &code.to_string(),
                "Registry",
                code["path"].as_str().unwrap_or("code"),
                b["at"].as_str().unwrap_or("registry"),
                &b.to_string(),
            );
        }
    } else if file == "scratch/pad.json" {
        let pad: ScratchPad = serde_json::from_str(raw).map_err(files::read_err)?;
        add(
            "",
            "Pen",
            if pad.caption.is_empty() {
                "the drawing"
            } else {
                &pad.caption
            },
            "pad",
            &serde_json::to_string(&pad).unwrap(),
        );
    }
    Ok(items)
}

pub(super) fn receipt(
    plan: &Plan,
    writes: &[files::Replacement],
    row: ProjectRecord,
    root: &Path,
) -> Result<files::Replacement, Error> {
    let mut changes = Marks::new();
    let mut previous = Marks::new();
    // Fold the staged removals before the project writes. A promoted proposal
    // has the same semantic key in both locations.
    let changed = || writes.iter().filter(|w| w.before != w.after);
    for w in changed()
        .filter(|w| !w.path.starts_with(&plan.root))
        .chain(changed().filter(|w| w.path.starts_with(&plan.root)))
    {
        let file = [Some(plan.root.as_path()), plan.draft_root.as_deref()]
            .into_iter()
            .flatten()
            .find_map(|base| w.path.strip_prefix(base.join(DIR)).ok());
        let Some(file) = file.and_then(Path::to_str) else {
            continue;
        };
        let file = file.replace(std::path::MAIN_SEPARATOR, "/");
        let parse = |s: &Option<String>| {
            s.as_deref()
                .map(|v| collect(&file, v))
                .transpose()
                .map(Option::unwrap_or_default)
        };
        let before = parse(&w.before)?;
        let after = parse(&w.after)?;
        for key in before.keys().chain(after.keys()) {
            if before.get(key) != after.get(key) {
                previous
                    .entry(key.clone())
                    .or_insert_with(|| before.get(key).map(|i| i.hash.clone()));
                changes.insert(key.clone(), after.get(key).map(|i| i.hash.clone()));
            }
        }
    }
    marked(root, row, changes, previous)
}

fn marked(
    root: &Path,
    row: ProjectRecord,
    changes: Marks,
    previous: Marks,
) -> Result<files::Replacement, Error> {
    let mut write = replacement(root, &row)?;
    write.after = Some(format!(
        "{}\n",
        serde_json::to_string(&Receipt {
            row,
            changes,
            previous
        })
        .map_err(files::write_err)?
    ));
    Ok(write)
}

#[derive(Serialize, Deserialize, PartialEq, Eq)]
struct Observed {
    #[serde(default)]
    includes_challenges: bool,
    items: Items,
    records: BTreeSet<String>,
}
impl Plan {
    fn observed_files(&self) -> Result<Items, Error> {
        let mut items = Items::new();
        for doc in &self.docs {
            items.extend(collect(&doc.file, &doc.raw())?);
        }
        for p in &self.proposals {
            items.extend(collect(
                &proposal_file(p.id),
                &serde_json::to_string(p).unwrap(),
            )?);
        }
        items.extend(collect(
            "agreements.json",
            &serde_json::to_string(&self.seals).unwrap(),
        )?);
        if let Some(raw) = &self.board.places {
            items.extend(collect("board/places.jsonl", raw)?);
        }
        for (key, raw) in &self.board.pins {
            items.extend(collect(&board::pin_file(key)?, raw)?);
        }
        items.extend(collect(
            "challenges.json",
            &serde_json::to_string(&self.challenges).map_err(files::read_err)?,
        )?);
        for file in ["scratch/pad.json", "code.json"] {
            if let Some(raw) = files::document(&self.root, file)? {
                items.extend(collect(file, &raw).map_err(|e| {
                    files::damaged(file, e.details.as_deref().unwrap_or(&e.message))
                })?);
            }
        }
        let mut asset = |key: &str, file: &str, tool: &str, name: &str, place: String| {
            items.insert(
                format!("asset#{key}#{file}"),
                Item {
                    hash: self
                        .assets
                        .get(file)
                        .and_then(Clone::clone)
                        .unwrap_or_default(),
                    tool: tool.into(),
                    name: name.into(),
                    place,
                },
            );
        };
        for item in self.board.items.values() {
            if let Some(BoardPin {
                body: PinBody::Picture { file },
                says,
                ..
            }) = &item.pin
            {
                asset(&item.key, file, "Picture", says, item.key.clone());
            }
        }
        for block in self.blocks() {
            let element = &block.element;
            for picture in &element.pictures {
                asset(
                    &element.key,
                    &picture.file,
                    "Picture",
                    &picture.sentence,
                    format!("picture/{}", picture.file),
                );
            }
            if let ElementBody::Look {
                tokens: Some(file), ..
            } = &element.body
            {
                asset(
                    &element.key,
                    file,
                    "Look",
                    &element.name,
                    element.key.clone(),
                );
            }
        }
        Ok(items)
    }

    pub(in crate::plan) fn observe_record(
        &mut self,
        data: &Path,
        candidate: &mut Option<String>,
    ) -> Result<bool, Error> {
        let draft_root = first_drafts(&self.root, data)?;
        let draft = Some(draft_root.as_path());
        let mut names = BTreeMap::new();
        for root in std::iter::once(self.root.as_path()).chain(draft) {
            for name in files::listed(root, "record", "jsonl")? {
                names.insert(name, root);
            }
        }
        let mut next = Observed {
            includes_challenges: true,
            items: self.observed_files()?,
            records: names.keys().cloned().collect(),
        };
        // An existing plan is the baseline on first opening each branch.
        let mut identity = self.root.as_os_str().as_encoded_bytes().to_vec();
        let git = git_directory(&self.root)?;
        if let Some(head) = optional_git(fs::read(git.join("HEAD")))? {
            identity.extend(head);
        }
        let cache = data
            .join("record-observations")
            .join(agreement::digest(&identity));
        // The cache can be rebuilt from the plan. Without a readable baseline
        // we cannot credit any differences to an outside editor.
        let before = files::optional(&cache)?;
        let last: Option<Observed> = before.as_deref().and_then(|s| serde_json::from_str(s).ok());
        if last.as_ref() == Some(&next) {
            return Ok(true);
        }
        let mut writes = vec![];
        if let Some(last) = &last {
            let destination = receipt_root(&self.root, &draft_root)?;
            let mut known = Marks::new();
            let mut older_format = BTreeSet::new();
            let mut arrivals = BTreeMap::<String, i64>::new();
            for name in next.records.difference(&last.records) {
                let raw = files::document(names[name], name)?.ok_or_else(conflict)?;
                let r: Receipt = match serde_json::from_str(&raw) {
                    Ok(r) => r,
                    Err(_) => {
                        read_line(name, &raw)?;
                        continue;
                    }
                };
                // A clock change or a shared millisecond can sort receipts in
                // reverse. Count transitions into and out of the observed value.
                for (key, after) in &r.changes {
                    if let Some(before) = r.previous.get(key) {
                        let current = next.items.get(key).map(|i| &i.hash);
                        *arrivals.entry(key.clone()).or_default() +=
                            i64::from(after.as_ref() == current)
                                - i64::from(before.as_ref() == current);
                    } else {
                        older_format.insert(key.clone());
                    }
                }
                known.extend(r.changes);
            }
            let keys: BTreeSet<_> = next.items.keys().chain(last.items.keys()).collect();
            let decisions: BTreeSet<_> = self
                .challenges
                .points()
                .filter(|p| {
                    matches!(
                        p.resolution,
                        ChallengeState::Answered { .. } | ChallengeState::Aside { .. }
                    )
                })
                .map(|p| format!("challenge/{}", p.id.uuid()))
                .collect();
            for key in keys {
                let old = last.items.get(key);
                let new = next.items.get(key);
                if (!last.includes_challenges && key.starts_with("challenges.json#"))
                    || old == new
                    || if older_format.contains(key) {
                        known
                            .get(key)
                            .is_some_and(|hash| hash.as_ref() == new.map(|i| &i.hash))
                    } else {
                        arrivals.get(key).is_some_and(|n| *n > 0)
                    }
                {
                    continue;
                }
                // Adding or removing a picture reference is already part of
                // its element's edit. Only a change to the bytes is separate.
                if key.starts_with("asset#") && (old.is_none() || new.is_none()) {
                    continue;
                }
                let item = new.or(old).unwrap();
                let verb = match (old, new) {
                    (None, _) => "added",
                    (_, None) => "removed",
                    _ => "changed",
                };
                let mut row = line("outside", &item.tool, verb, &item.name, &item.place);
                row.decision = new.is_some()
                    && (item.tool == "Decision" && !key.starts_with("proposals/")
                        || item.tool == "Challenge" && decisions.contains(&item.place));
                if row.decision {
                    row.replaces = old.filter(|i| i.name != item.name).map(|i| i.name.clone());
                }
                next.records.insert(format!("record/{}.jsonl", row.id));
                // Another core watching this checkout can recognize this save too.
                let mark = Marks::from([(key.clone(), new.map(|item| item.hash.clone()))]);
                let previous = Marks::from([(key.clone(), old.map(|i| i.hash.clone()))]);
                writes.push(marked(destination, row, mark, previous)?);
            }
            // “The project's folder”: a recursive deletion can remove a picture
            // before its Markdown. Confirm the outside edit on the next reading
            // before writing receipts into the tree the editor is changing.
            if !writes.is_empty() {
                let bytes = serde_json::to_vec(&(&identity, destination == self.root, &next.items))
                    .map_err(files::read_err)?;
                let fingerprint = agreement::digest(&bytes);
                if candidate.as_ref() != Some(&fingerprint) {
                    *candidate = Some(fingerprint);
                    return Ok(false);
                }
            }
        }
        // Keep the cache in the same rollback group as newly observed edits.
        writes.push(files::Replacement {
            before,
            path: cache,
            after: Some(serde_json::to_string(&next).map_err(files::write_err)?),
        });
        save_receipts(&self.root, &writes)?;
        self.record_version = version(&self.root, draft)?;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plan::review_tests::Folder;

    fn observed(root: &Path, data: &Path) -> Plan {
        checkout_read(root, data, |plan, result| result.map(|()| plan)).unwrap()
    }

    #[test]
    fn removing_a_plan_tree_keeps_only_the_settled_removals_on_the_device() {
        let root = Folder::new();
        let data = root.0.join("device");
        let folder = root.0.join(DIR);
        fs::write(
            folder.join("parts.md"),
            "# Parts\n\n## Clock\nKey: part/clock\n\nShow time.\n",
        )
        .unwrap();
        observed(&root.0, &data);

        fs::remove_file(folder.join("parts.md")).unwrap();
        let mut partial = Plan::load_drafts(&root.0, Some(&data)).unwrap();
        assert!(!partial.observe_record(&data, &mut None).unwrap());
        assert!(!folder.join("record").exists());
        // A run can have chosen the project while the folder still existed.
        let started = replacement(
            &root.0,
            &line("fixture", "Run", "started", "Read the clock", "purpose"),
        )
        .unwrap();
        fs::remove_dir_all(&folder).unwrap();
        assert!(save_receipts(&root.0, &[started]).is_err());
        assert!(!folder.exists());
        let plan = observed(&root.0, &data);
        let page = plan
            .record_page(&ReadRecord {
                project_id: None,
                before: None,
                decisions: false,
            })
            .unwrap();
        let mut removed: Vec<_> = page
            .lines
            .iter()
            .map(|r| {
                assert_eq!((r.who.as_str(), r.action.as_str()), ("outside", "removed"));
                r.place.as_str()
            })
            .collect();
        removed.sort();
        assert_eq!(removed, ["part/clock", "purpose"]);
        assert!(!folder.exists());
    }

    #[test]
    fn coalesced_edits_keep_their_credit_when_the_clock_steps_back() {
        for outside in [false, true] {
            let root = Folder::new();
            let data = root.0.join("device");
            let mut plan = observed(&root.0, &data);
            let mut first = None;
            for (index, words) in ["Second reading.", "Third reading."].iter().enumerate() {
                let element = PlanElement {
                    text: words.to_string(),
                    ..plan.element("purpose").unwrap().clone()
                };
                let edit = PlanEdit::Write {
                    element,
                    after: None,
                };
                plan.apply_by(&edit, "codex", false).unwrap();
                plan = Plan::load(&root.0).unwrap();
                let file = files::listed(&root.0, "record", "jsonl")
                    .unwrap()
                    .into_iter()
                    .find(|name| Some(name) != first.as_ref())
                    .unwrap();
                let path = plan.document(&file).unwrap();
                let mut rec: serde_json::Value =
                    serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
                let id = if index == 0 {
                    "0000000000000002-a"
                } else {
                    "0000000000000001-b"
                };
                rec["id"] = id.into();
                rec["when"] = (2 - index).into();
                let renamed = format!("record/{id}.jsonl");
                fs::write(plan.document(&renamed).unwrap(), rec.to_string()).unwrap();
                fs::remove_file(path).unwrap();
                first = Some(renamed);
            }
            if outside {
                fs::write(
                    plan.document("purpose.md").unwrap(),
                    "# Purpose\n\nSecond reading.\n",
                )
                .unwrap();
            }
            let plan = observed(&root.0, &data);
            let page = plan
                .record_page(&ReadRecord {
                    project_id: None,
                    before: None,
                    decisions: false,
                })
                .unwrap();
            assert_eq!(
                page.lines
                    .iter()
                    .filter(|r| r.who == "outside" && r.place == "purpose")
                    .count(),
                usize::from(outside)
            );
        }
    }

    #[test]
    fn a_damaged_device_cache_restarts_with_the_current_files_as_its_baseline() {
        let root = Folder::new();
        let data = root.0.join("device");
        observed(&root.0, &data);
        let cache = fs::read_dir(data.join("record-observations"))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        fs::write(&cache, "{").unwrap();
        observed(&root.0, &data);
        assert!(serde_json::from_slice::<Observed>(&fs::read(&cache).unwrap()).is_ok());
        assert!(!root.0.join(DIR).join("record").exists());
    }

    #[test]
    fn outside_challenge_answers_and_replaced_board_pictures_have_their_own_credit() {
        let root = Folder::new();
        let data = root.0.join("device");
        let dir = root.0.join(DIR);
        fs::create_dir_all(dir.join("board/pins")).unwrap();
        fs::write(
            dir.join("board/places.jsonl"),
            r#"{"key":"pin/dial","x":0,"y":0}"#,
        )
        .unwrap();
        fs::write(
            dir.join("board/pins/dial.json"),
            r#"{"says":"The dial.","agent":"codex","body":{"kind":"picture","file":"dial.svg"}}"#,
        )
        .unwrap();
        fs::write(root.0.join("dial.svg"), "<svg/>").unwrap();
        let id = PointId::mint();
        let mut point = ChallengePoint {
            resolved_by: None,
            id,
            run: ThoughtId::mint(),
            part: "part/dial".into(),
            at: "part/dial".into(),
            kind: ChallengeKind::Gap,
            words: "Which hour?".into(),
            agent: "claude".into(),
            detail: None,
            resolution: ChallengeState::Open,
        };
        let history = |point: &ChallengePoint| {
            serde_json::json!({"parts":{"part/dial":{"snapshot":{}, "points":[point]}}}).to_string()
        };
        fs::write(dir.join("challenges.json"), history(&point)).unwrap();
        observed(&root.0, &data);
        point.resolution = ChallengeState::Answered {
            words: "Local time.".into(),
        };
        fs::write(dir.join("challenges.json"), history(&point)).unwrap();
        fs::write(root.0.join("dial.svg"), "<svg>12</svg>").unwrap();
        observed(&root.0, &data);
        let plan = observed(&root.0, &data);
        let rows = plan
            .record_page(&ReadRecord {
                project_id: None,
                before: None,
                decisions: false,
            })
            .unwrap()
            .lines;
        assert_eq!(rows.len(), 2);
        let decisions = plan
            .record_page(&ReadRecord {
                project_id: None,
                before: None,
                decisions: true,
            })
            .unwrap();
        assert_eq!(decisions.lines.len(), 1);
        assert_eq!(decisions.lines[0].place, format!("challenge/{}", id.uuid()));
        assert!(rows.iter().all(|r| r.who == "outside"));
        assert!(rows.iter().any(|r| r.tool == "Challenge"
            && r.thing.contains("Local time.")
            && r.place == format!("challenge/{}", id.uuid())));
        assert!(
            rows.iter()
                .any(|r| r.tool == "Picture" && r.place == "pin/dial")
        );
    }
}
