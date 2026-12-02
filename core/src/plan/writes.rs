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

pub(super) fn document_kind(file: &str) -> bool {
    matches!(
        file,
        "purpose.md" | "vision.md" | "parts.md" | "open.md" | "decided.md" | "assumed.md"
    ) || file.split_once('/').is_some_and(|(dir, leaf)| {
        matches!(
            dir,
            "flow"
                | "states"
                | "look"
                | "packages"
                | "components"
                | "proofs"
                | "groups"
                | "choices"
        ) && leaf.ends_with(".md")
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
        } else if matches!(file, "agreements.json" | "challenges.json" | "code.json") {
            if let Some(raw) = raw {
                let json: serde_json::Value = serde_json::from_str(raw).map_err(files::read_err)?;
                match file {
                    "code.json" => {
                        for binding in json["bindings"].as_array().ok_or_else(changed)? {
                            let code: CodePiece = serde_json::from_value(binding["code"].clone())
                                .map_err(files::read_err)?;
                            let key = agreement::digest(
                                &serde_json::to_vec(&code).map_err(files::read_err)?,
                            );
                            entries.push((format!("code/{key}"), binding.to_string()));
                        }
                    }
                    "challenges.json" => {
                        for group in ["drawers", "parts"] {
                            if let Some(object) = json[group].as_object() {
                                for (key, value) in object {
                                    let mut value = value.clone();
                                    if group == "parts"
                                        && let Some(points) = value.get_mut("points")
                                    {
                                        for point in points.as_array().ok_or_else(changed)? {
                                            let id = point["id"].as_str().ok_or_else(changed)?;
                                            entries.push((
                                                format!("challenge/{id}"),
                                                point.to_string(),
                                            ));
                                        }
                                        *points = serde_json::json!([]);
                                    }
                                    entries.push((format!("{group}/{key}"), value.to_string()));
                                }
                            }
                        }
                    }
                    _ => {
                        for (key, value) in json.as_object().ok_or_else(changed)? {
                            entries.push((key.clone(), value.to_string()));
                        }
                    }
                }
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
    fn render(self, file: &str) -> Result<Option<String>, Error> {
        if matches!(file, "agreements.json" | "challenges.json" | "code.json") {
            use serde_json::{Value, json};
            if self.entries.is_empty() {
                return Ok(None);
            }
            let mut out = json!({});
            let mut bindings = vec![];
            let mut points = vec![];
            for (key, raw) in self.entries {
                let value: Value = serde_json::from_str(&raw).map_err(files::read_err)?;
                match file {
                    "code.json" => bindings.push(value),
                    "challenges.json" => {
                        let (group, key) = key.split_once('/').ok_or_else(changed)?;
                        if group == "challenge" {
                            points.push(value);
                            continue;
                        }
                        if !matches!(group, "drawers" | "parts") {
                            return Err(changed());
                        }
                        out[group][key] = value;
                    }
                    _ => {
                        out[key] = value;
                    }
                }
            }
            for point in points {
                let part = point["part"].as_str().ok_or_else(changed)?.to_owned();
                let list = out["parts"][part]["points"]
                    .as_array_mut()
                    .ok_or_else(changed)?;
                list.push(point);
            }
            if file == "code.json" {
                out["bindings"] = Value::Array(bindings);
            }
            return Ok(Some(format!(
                "{}\n",
                serde_json::to_string_pretty(&out).map_err(files::write_err)?
            )));
        }
        let mut raw = self.head;
        for (_, entry) in self.entries {
            if !raw.is_empty() && !raw.ends_with('\n') {
                raw.push('\n');
            }
            raw.push_str(&entry);
        }
        Ok((!raw.is_empty()).then_some(raw))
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
        if let PlanEdit::Remove { at } = edit
            && self.board.items.get(at).is_some_and(|i| i.pin.is_some())
        {
            return self.remove_pin(at, author);
        }
        if let PlanEdit::Write { element, .. } = edit {
            self.check_ground(element, author)?;
        }
        self.apply_write(edit, author, None, None, &[])
    }

    /// “Same page”: the write of an entry and the canvas items it stands as, in one record line.
    pub(crate) fn authored_on_canvas(
        &self,
        edit: &PlanEdit,
        author: &PlanAuthor,
        put: &[BoardItem],
    ) -> Result<WriteReceipt, Error> {
        if let PlanEdit::Write { element, .. } = edit {
            self.check_ground(element, author)?;
        }
        self.apply_write(edit, author, None, None, put)
    }

    pub(super) fn apply_write(
        &self,
        edit: &PlanEdit,
        author: &PlanAuthor,
        legacy: Option<&LegacyProposal>,
        turn_marker: Option<&Path>,
        put: &[BoardItem],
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
            // “Proofs”: a proof's command names who wrote it: this writer when the command changed, else the earlier one.
            if let ElementBody::Proof { run, run_by, .. } = &mut block.element.body {
                let before = self.element(&key).ok().and_then(|old| match &old.body {
                    ElementBody::Proof {
                        run: was,
                        run_by: by,
                        ..
                    } if was == run => Some(by.clone().or_else(|| old.author.clone())),
                    _ => None,
                });
                *run_by = before.unwrap_or_else(|| Some(author.clone()));
            }
            // A block followed by another keeps the blank line between them.
            let separated = block.raw.ends_with("\n\n");
            block.raw = self.validated_raw(file, &block.element, edit, |k| self.element(k).ok())?;
            if separated && !block.raw.ends_with("\n\n") {
                block.raw.push('\n');
            }
            history.accept(&block.element, author);
        } else {
            history.forget(&key);
        }
        let mut writes = self.replacements_with(&docs, put)?;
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
        }
        if seals != self.seals {
            writes.push(self.seal_file(&seals)?);
        }
        if vision && let Some(saved) = self.remember_vision(&key, &docs, &writes)? {
            writes.push(saved);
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
        if let Some(path) = turn_marker {
            writes.push(files::Replacement {
                path: path.to_owned(),
                before: None,
                after: Some(row.id.clone()),
            });
        }
        self.commit_written(writes, row)
    }

    pub(super) fn commit_written(
        &self,
        mut writes: Vec<files::Replacement>,
        mut row: ProjectRecord,
    ) -> Result<WriteReceipt, Error> {
        row.blocks = Some(blocks(self, &writes)?);
        let receipt = WriteReceipt {
            action_id: None,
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
        let mut writes = vec![self.seal_file(&seals)?];
        if agreed {
            writes.extend(crate::registry::seal(&self.root, key, false)?);
        }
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

    pub(crate) fn record_places(&self, id: &str) -> Result<Vec<String>, Error> {
        if !id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-') {
            return Err(invalid("Invalid record."));
        }
        let text = files::document(&self.root, &format!("record/{id}.jsonl"))?
            .ok_or_else(|| invalid("The record is missing."))?;
        let row: ProjectRecord = serde_json::from_str(&text).map_err(files::read_err)?;
        Ok(row
            .blocks
            .unwrap_or_default()
            .into_iter()
            .map(|b| b.at)
            .collect())
    }
    pub(crate) fn take_back(&self, id: &str, who: &PlanAuthor) -> Result<WriteReceipt, Error> {
        let (writes, row) = self.inverse(id, who, None, &BTreeSet::new())?;
        self.commit_written(writes, row)
    }
    pub(super) fn inverse(
        &self,
        id: &str,
        who: &PlanAuthor,
        only: Option<&str>,
        exclude: &BTreeSet<String>,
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
        let mut blocks = row
            .blocks
            .filter(|b| !b.is_empty())
            .ok_or_else(|| invalid("This record has no write to take back."))?;
        blocks.retain(|b| only.is_none_or(|k| b.at == k) && !exclude.contains(&b.at));
        if only.is_some() && blocks.is_empty() {
            return Err(changed());
        }
        // “Powers over the plan”. Taking back a newly added part or pin cannot
        // orphan a later step, attached note, dependency or connection.
        let touched: BTreeSet<_> = blocks.iter().map(|b| b.at.as_str()).collect();
        let structural =
            |b: &&RecordedBlock| document_kind(&b.file) || b.file.starts_with("board/pins/");
        let restored: BTreeSet<_> = blocks
            .iter()
            .filter(structural)
            .filter(|b| b.previous.is_some())
            .map(|b| b.at.as_str())
            .collect();
        let removed: BTreeSet<_> = blocks
            .iter()
            .filter(structural)
            .map(|b| b.at.as_str())
            .filter(|at| !restored.contains(at))
            .collect();
        if !removed.is_empty() {
            for element in self
                .blocks()
                .map(|b| &b.element)
                .filter(|e| !touched.contains(e.key.as_str()))
            {
                if challenge::parent(&element.body).is_some_and(|at| removed.contains(at)) {
                    return Err(changed());
                }
                if let ElementBody::Package { package, .. } = &element.body
                    && package
                        .depends_on
                        .iter()
                        .any(|k| removed.contains(k.as_str()))
                {
                    return Err(changed());
                }
            }
            for item in self
                .board
                .items
                .values()
                .filter(|i| !touched.contains(i.key.as_str()))
            {
                if item.part.as_deref().is_some_and(|at| removed.contains(at)) {
                    return Err(changed());
                }
                if let Some(PinBody::Line { from, to, .. }) = item.pin.as_ref().map(|p| &p.body)
                    && (removed.contains(from.as_str()) || removed.contains(to.as_str()))
                {
                    return Err(changed());
                }
            }
        }
        // A later change to an entry is no obstacle once each later change has
        // itself been taken back, in reverse order, and the entry holds what
        // this write left. Each file this write touched is compared by digest
        // below; a file of the entry that this write did not touch must not
        // hold the entry at all.
        let covered: BTreeSet<_> = blocks
            .iter()
            .map(|b| (b.at.as_str(), b.file.as_str()))
            .collect();
        let mut open = BTreeMap::<(String, String), Vec<RecordedBlock>>::new();
        for name in names.iter().filter(|n| *n > &target) {
            let later = read(name)?;
            let took_back = later.action == "took back";
            for b in later
                .blocks
                .into_iter()
                .flatten()
                .filter(|b| touched.contains(b.at.as_str()))
            {
                let pending = open.entry((b.at.clone(), b.file.clone())).or_default();
                if !took_back {
                    pending.push(b);
                    continue;
                }
                let change = pending.pop().ok_or_else(changed)?;
                let restored = change.previous.as_deref().map(|raw| digest(&b.file, raw));
                if b.written_digest != restored {
                    return Err(changed());
                }
            }
        }
        for ((at, file), pending) in &open {
            if !pending.is_empty() {
                return Err(changed());
            }
            if !covered.contains(&(at.as_str(), file.as_str())) {
                let path = self.document(file)?;
                let raw = files::optional(&path)?;
                let now = Entries::parse(file, raw.as_deref())?.ok_or_else(changed)?;
                if now.entries.iter().any(|(key, _)| key == at) {
                    return Err(changed());
                }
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
                    if document_kind(file) || file.starts_with("board/") {
                        let restored = Entries::parse(file, Some(previous))?.ok_or_else(changed)?;
                        if restored.entries.len() != 1 || restored.entries[0].0 != b.at {
                            return Err(changed());
                        }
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
                after: current.render(file)?,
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
