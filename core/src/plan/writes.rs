//! “Powers over the plan”. A receipt owns individual entries, so taking back
//! one sentence leaves later work elsewhere in the same document alone.
use super::*;
use std::collections::{BTreeSet, HashMap};

fn changed() -> Error {
    Error::new(
        Code::Conflict,
        "The entry changed after this write. Read its record.",
    )
}

fn document_kind(file: &str) -> bool {
    matches!(
        file,
        "purpose.md" | "vision.md" | "parts.md" | "open.md" | "decided.md"
    ) || file.split_once('/').is_some_and(|(dir, leaf)| {
        matches!(dir, "flow" | "states" | "look" | "packages")
            && leaf.ends_with(".md")
            && !leaf.contains('/')
    })
}

struct Entries {
    head: String,
    entries: Vec<(String, String)>,
}

impl Entries {
    fn parse(file: &str, raw: Option<&str>) -> Result<Option<Self>, Error> {
        let mut entries = Vec::new();
        let mut head = String::new();
        if document_kind(file) {
            if let Some(raw) = raw {
                let doc = Doc::parse(file.into(), raw)?;
                head = doc.head;
                entries = doc
                    .blocks
                    .into_iter()
                    .map(|b| (b.element.key, b.raw))
                    .collect();
            }
        } else if file == "board/places.jsonl" {
            for line in raw.unwrap_or_default().split_inclusive('\n') {
                let value: serde_json::Value =
                    serde_json::from_str(line).map_err(files::read_err)?;
                let key = value["key"].as_str().ok_or_else(changed)?;
                entries.push((key.into(), line.into()));
            }
        } else if let Some(leaf) = file
            .strip_prefix("board/pins/")
            .and_then(|s| s.strip_suffix(".json"))
        {
            let key = format!("pin/{leaf}");
            if board::pin_file(&key)? != file {
                return Err(changed());
            }
            if let Some(raw) = raw {
                let _: BoardPin = serde_json::from_str(raw).map_err(files::read_err)?;
                entries.push((key, raw.into()));
            }
        } else {
            return Ok(None);
        }
        Ok(Some(Self { head, entries }))
    }
    fn render(self) -> Option<String> {
        let mut raw = self.head;
        for (_, entry) in self.entries {
            if !raw.is_empty() && !raw.ends_with('\n') {
                raw.push('\n');
            }
            raw.push_str(&entry);
        }
        (!raw.is_empty()).then_some(raw)
    }
}

fn digest(file: &str, raw: &str) -> String {
    // Blank lines separate Markdown siblings. Appending a sibling can extend
    // that separator without changing the bytes of the entry itself.
    agreement::digest(
        if document_kind(file) {
            raw.trim_end_matches(['\r', '\n'])
        } else {
            raw
        }
        .as_bytes(),
    )
}

pub(super) fn blocks(
    plan: &Plan,
    writes: &[files::Replacement],
) -> Result<Vec<RecordedBlock>, Error> {
    let mut out = vec![];
    for w in writes.iter().filter(|w| w.before != w.after) {
        let Ok(path) = w.path.strip_prefix(plan.root.join(DIR)) else {
            continue;
        };
        let file = path
            .to_string_lossy()
            .replace(std::path::MAIN_SEPARATOR, "/");
        let Some(old) = Entries::parse(&file, w.before.as_deref())? else {
            continue;
        };
        let new = Entries::parse(&file, w.after.as_deref())?.ok_or_else(changed)?;
        let next: HashMap<_, _> = new.entries.iter().map(|(k, v)| (k, v)).collect();
        let before: BTreeSet<_> = old.entries.iter().map(|(k, _)| k).collect();
        for (i, (key, raw)) in old.entries.iter().enumerate() {
            let after = next.get(key).map(|s| digest(&file, s));
            if after.as_deref() == Some(&digest(&file, raw)) {
                continue;
            }
            out.push(RecordedBlock {
                at: key.clone(),
                file: file.clone(),
                previous: Some(raw.clone()),
                previous_after: i.checked_sub(1).map(|i| old.entries[i].0.clone()),
                written_digest: after,
            });
        }
        for (key, raw) in &new.entries {
            if !before.contains(key) {
                out.push(RecordedBlock {
                    at: key.clone(),
                    file: file.clone(),
                    previous: None,
                    previous_after: None,
                    written_digest: Some(digest(&file, raw)),
                });
            }
        }
    }
    Ok(out)
}

impl Plan {
    pub(crate) fn authored(
        &self,
        edit: &PlanEdit,
        author: &PlanAuthor,
    ) -> Result<WriteReceipt, Error> {
        self.apply_write(edit, author, None)
    }

    pub(super) fn apply_write(
        &self,
        edit: &PlanEdit,
        author: &PlanAuthor,
        legacy: Option<&PlanProposal>,
    ) -> Result<WriteReceipt, Error> {
        let (mut docs, key) = self.prepare(edit)?;
        let mut history = self.challenges.clone();
        if let Some((file, block)) = docs.iter_mut().find_map(|d| {
            d.blocks
                .iter_mut()
                .find(|b| b.element.key == key)
                .map(|b| (&d.file, b))
        }) {
            block.element.author = Some(author.clone());
            block.raw = self.validated_raw(file, &block.element, edit, |k| self.element(k).ok())?;
            history.accept(&block.element, author);
        } else {
            history.forget(&key);
        }
        let mut writes = self.replacements(&docs)?;
        self.challenges.replacement(self, &history, &mut writes)?;
        let removed = matches!(edit, PlanEdit::Remove { .. });
        writes.extend(crate::registry::seal(&self.root, &key, removed)?);
        let mut seals = self.seals.clone();
        if removed {
            seals.remove(&key);
        }
        let vision = matches!(edit, PlanEdit::Write {element,..} if matches!(element.body,ElementBody::Purpose|ElementBody::Vision))
            && author == &PlanAuthor::Person;
        if vision {
            let block = docs
                .iter()
                .flat_map(|d| &d.blocks)
                .find(|b| b.element.key == key)
                .ok_or_else(changed)?;
            nonblank("vision line", &block.element.text)?;
            let mut assets = self.assets.clone();
            for pic in &block.element.pictures {
                assets.insert(pic.file.clone(), agreement::asset(&self.root, &pic.file)?);
            }
            seals.insert(
                key.clone(),
                agreement::fingerprint(&block.raw, &block.element.pictures, &assets),
            );
            if let Some(saved) = self.remember_vision(&key, &docs, &writes)? {
                writes.push(saved);
            }
        }
        if seals != self.seals {
            writes.push(self.seal_file(&seals)?);
        }
        self.promote_record(&mut writes)?;
        if let Some(p) = legacy {
            let (path, before) = self.current_proposal(p)?;
            writes.push(files::Replacement {
                path,
                before: Some(before),
                after: None,
            });
        }
        let mut row = self.edit_line(
            record::actor(author),
            edit,
            Some(if removed { "removed" } else { "wrote" }),
        )?;
        row.place.clone_from(&key);
        self.commit_written(writes, row)
    }

    pub(super) fn commit_written(
        &self,
        mut writes: Vec<files::Replacement>,
        mut row: ProjectRecord,
    ) -> Result<WriteReceipt, Error> {
        row.blocks = Some(blocks(self, &writes)?);
        let receipt = WriteReceipt {
            rev: self.rev,
            at: row.place.clone(),
            record: row.id.clone(),
        };
        self.append_receipt(&mut writes, row)?;
        transaction::commit(self, &writes)?;
        Ok(receipt)
    }

    pub(crate) fn mark(&self, key: &str, agreed: bool, who: &PlanAuthor) -> Result<(), Error> {
        let e = self.element(key)?;
        let mut seals = self.seals.clone();
        if agreed {
            for pic in &e.pictures {
                if self
                    .assets
                    .get(&pic.file)
                    .and_then(Option::as_ref)
                    .is_none()
                {
                    return Err(missing(&pic.file));
                }
            }
            seals.insert(key.into(), self.hashes[key].clone());
        } else {
            seals.remove(key);
        }
        let writes = vec![self.seal_file(&seals)?];
        self.record_changes(
            writes,
            vec![record::line(
                record::actor(who),
                "Agreement",
                if agreed {
                    "marked agreed"
                } else {
                    "cleared agreement"
                },
                &e.name,
                key,
            )],
        )
    }

    pub(crate) fn take_back(&self, id: &str, who: &PlanAuthor) -> Result<WriteReceipt, Error> {
        let (writes, row) = self.inverse(id, who)?;
        self.commit_written(writes, row)
    }
    pub(super) fn inverse(
        &self,
        id: &str,
        who: &PlanAuthor,
    ) -> Result<(Vec<files::Replacement>, ProjectRecord), Error> {
        let gone = || Error::new(Code::Gone, "The record is missing.");
        let names = files::listed(&self.root, "record", "jsonl")?;
        let target = format!("record/{id}.jsonl");
        if !names.contains(&target) {
            return Err(gone());
        }
        let read = |name: &str| -> Result<ProjectRecord, Error> {
            serde_json::from_str(&files::document(&self.root, name)?.ok_or_else(gone)?)
                .map_err(files::read_err)
        };
        let row = read(&target)?;
        let blocks = row
            .blocks
            .filter(|b| !b.is_empty())
            .ok_or_else(|| invalid("This record has no write to take back."))?;
        let touched: BTreeSet<_> = blocks.iter().map(|b| &b.at).collect();
        for name in names.iter().filter(|n| *n > &target) {
            let later = read(name)?;
            if later
                .blocks
                .iter()
                .flatten()
                .any(|b| touched.contains(&b.at))
            {
                return Err(changed());
            }
        }
        let mut files = BTreeMap::<&str, Vec<&RecordedBlock>>::new();
        for block in &blocks {
            files.entry(&block.file).or_default().push(block);
        }
        let mut writes = vec![];
        for (file, entries) in files {
            let path = self.document(file)?;
            let before = files::optional(&path)?;
            let mut current = Entries::parse(file, before.as_deref())?.ok_or_else(changed)?;
            for b in entries {
                let index = current.entries.iter().position(|(key, _)| key == &b.at);
                if index.map(|i| digest(file, &current.entries[i].1)) != b.written_digest {
                    return Err(changed());
                }
                if let Some(i) = index {
                    current.entries.remove(i);
                }
                if let Some(previous) = &b.previous {
                    let restored = Entries::parse(file, Some(previous))?.ok_or_else(changed)?;
                    if restored.entries.len() != 1 || restored.entries[0].0 != b.at {
                        return Err(changed());
                    }
                    let index = b
                        .previous_after
                        .as_ref()
                        .and_then(|k| current.entries.iter().position(|(key, _)| key == k))
                        .map_or(0, |i| i + 1);
                    current
                        .entries
                        .insert(index, (b.at.clone(), previous.clone()));
                }
            }
            writes.push(files::Replacement {
                path,
                before,
                after: current.render(),
            });
        }
        Ok((
            writes,
            record::line(
                record::actor(who),
                &row.tool,
                "took back",
                &row.thing,
                &row.place,
            ),
        ))
    }
}
