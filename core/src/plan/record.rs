//! “Package 28. Record”. Each action owns one immutable JSON line. Independent
//! branches can keep both histories when they merge. The edit and its receipt
//! use the same checked replacements, including during package Keep recovery.
mod observe;
use super::*;
use crate::calls::{self, Cx};

pub(crate) fn actor(who: &PlanAuthor) -> &str {
    match who {
        PlanAuthor::Person => "you",
        PlanAuthor::Helper => "helper",
        PlanAuthor::Agent { agent } => agent,
    }
}

pub(crate) fn line(who: &str, tool: &str, action: &str, thing: &str, place: &str) -> ProjectRecord {
    let when = crate::effects::wall();
    ProjectRecord {
        blocks: None,
        id: format!("{:016}-{}", when.get(), BoardId::mint().uuid()),
        when,
        who: who.into(),
        tool: tool.into(),
        action: action.into(),
        thing: thing.into(),
        place: place.into(),
        decision: false,
        replaces: None,
        session: None,
        terminal: None,
        proof: None,
    }
}

// “An unknown kind still shows”. A newer record may use its own payload. Read
// the common identity, words and credit without publishing a replacement line.
fn read_line(name: &str, raw: &str) -> Result<ProjectRecord, Error> {
    match serde_json::from_str(raw) {
        Ok(row) => Ok(row),
        Err(e) => {
            let value: serde_json::Value =
                serde_json::from_str(raw).map_err(|_| files::damaged(name, &e))?;
            let kind = value["kind"]
                .as_str()
                .ok_or_else(|| files::damaged(name, &e))?;
            let id = name
                .trim_start_matches("record/")
                .trim_end_matches(".jsonl");
            let author = value["author"]
                .as_str()
                .or_else(|| value["author"]["agent"].as_str())
                .or_else(|| value["who"].as_str())
                .unwrap_or("outside");
            let when = value["when"]
                .as_u64()
                .or_else(|| id.split('-').next()?.parse().ok())
                .and_then(Time::new)
                .unwrap_or(Time::ZERO);
            Ok(ProjectRecord {
                id: value["id"].as_str().unwrap_or(id).into(),
                when,
                who: author.into(),
                tool: kind.into(),
                action: value["action"].as_str().unwrap_or("").into(),
                thing: value["words"]
                    .as_str()
                    .or_else(|| value["thing"].as_str())
                    .or_else(|| value["text"].as_str())
                    .unwrap_or(kind)
                    .into(),
                place: value["place"].as_str().unwrap_or("").into(),
                blocks: None,
                decision: false,
                replaces: None,
                session: None,
                terminal: None,
                proof: None,
            })
        }
    }
}

fn tool(body: &ElementBody) -> &'static str {
    match body {
        ElementBody::Purpose | ElementBody::Vision => "Vision",
        ElementBody::Other => "Document",
        ElementBody::Part => "Part",
        ElementBody::Step { .. } => "Flow",
        ElementBody::State { .. } => "States",
        ElementBody::Component { .. } => "Architecture",
        ElementBody::Proof { .. } => "Proof",
        ElementBody::Assumption { .. } => "Assumption",
        ElementBody::Group { .. } => "Group",
        ElementBody::Choice { .. } => "Choice",
        ElementBody::Look { .. } => "Look",
        ElementBody::Decision { .. } => "Decision",
        ElementBody::Question { .. } => "Question",
        ElementBody::Package { .. } => "Package",
    }
}

impl Plan {
    pub(super) fn edit_line(
        &self,
        who: &str,
        edit: &PlanEdit,
        verb: Option<&str>,
    ) -> Result<ProjectRecord, Error> {
        let old = match edit {
            PlanEdit::Write { element, .. } => self.element(&element.key).ok(),
            PlanEdit::Remove { at } => Some(self.element(at)?),
            PlanEdit::Picture { .. } => None,
        };
        Self::edit_line_with_previous(who, edit, verb, old)
    }

    pub(super) fn edit_line_with_previous(
        who: &str,
        edit: &PlanEdit,
        verb: Option<&str>,
        old: Option<&PlanElement>,
    ) -> Result<ProjectRecord, Error> {
        let (e, default) = match edit {
            PlanEdit::Write { element, .. } => {
                let exists = old.is_some();
                (
                    element,
                    match &element.body {
                        ElementBody::Decision { .. } => "decided",
                        ElementBody::Question { .. } if !exists => "asked",
                        _ if exists => "changed",
                        _ => "added",
                    },
                )
            }
            PlanEdit::Remove { at } => (old.ok_or_else(|| missing(at))?, "removed"),
            PlanEdit::Picture { picture, .. } => {
                return Ok(line(
                    who,
                    "Picture",
                    verb.unwrap_or("placed"),
                    &picture.sentence,
                    &format!("picture/{}", picture.file),
                ));
            }
        };
        let is_decision = matches!(e.body, ElementBody::Decision { .. });
        let thing = if is_decision && !e.text.is_empty() {
            &e.text
        } else {
            &e.name
        };
        let action =
            if is_decision && matches!(edit, PlanEdit::Write { .. }) && verb == Some("took") {
                "decided"
            } else {
                verb.unwrap_or(default)
            };
        let mut row = line(who, tool(&e.body), action, thing, &e.key);
        row.decision = is_decision
            && !matches!(edit, PlanEdit::Remove { .. })
            && verb.is_none_or(|v| v == "wrote" || v == "took" || v == "kept" || v == "agreed to");
        if row.decision {
            row.replaces = old
                .filter(|old| old.text != e.text)
                .map(|old| old.text.clone());
        }
        Ok(row)
    }

    pub(crate) fn record_changes(
        &self,
        mut writes: Vec<files::Replacement>,
        mut rows: Vec<ProjectRecord>,
    ) -> Result<(), Error> {
        if rows.is_empty() || writes.iter().all(|w| w.before == w.after) {
            return Ok(());
        }
        rows[0].blocks = Some(writes::blocks(self, &writes)?);
        self.add_record(&mut writes, rows)?;
        transaction::commit(self, &writes)
    }

    pub(super) fn append_receipt(
        &self,
        writes: &mut Vec<files::Replacement>,
        row: ProjectRecord,
    ) -> Result<(), Error> {
        let row = self.stamped(row);
        writes.push(observe::receipt(self, writes, row, &self.root)?);
        Ok(())
    }
    /// “Same page”: a line written for a Tasktap session names the session and its terminal.
    fn stamped(&self, mut row: ProjectRecord) -> ProjectRecord {
        if let Some(w) = self.writer
            && row.session.is_none()
        {
            (row.session, row.terminal) = (Some(w.session), Some(w.terminal));
        }
        row
    }

    pub(super) fn add_record(
        &self,
        writes: &mut Vec<files::Replacement>,
        rows: Vec<ProjectRecord>,
    ) -> Result<(), Error> {
        if writes.iter().any(|w| w.before != w.after) {
            // “The project’s folder”. Keep a device-local action’s history next to its data.
            // A change to the portable plan carries its history into the project.
            let root = self
                .draft_root
                .as_deref()
                .filter(|_| {
                    writes
                        .iter()
                        .all(|w| !w.path.starts_with(self.root.join(DIR)))
                })
                .unwrap_or(&self.root);
            let mut rows = rows.into_iter().map(|row| self.stamped(row));
            if let Some(row) = rows.next() {
                writes.push(observe::receipt(self, writes, row, root)?);
            }
            for row in rows {
                writes.push(replacement(root, &row)?);
            }
        }
        Ok(())
    }

    pub(super) fn promote_record(&self, writes: &mut Vec<files::Replacement>) -> Result<(), Error> {
        if let Some(root) = self.draft_root.as_deref() {
            for name in files::listed(root, "record", "jsonl")? {
                let path = files::path(root, &format!("{DIR}/{name}"))?;
                let content = files::optional(&path)?.ok_or_else(conflict)?;
                writes.push(files::Replacement {
                    path: self.document(&name)?,
                    before: None,
                    after: Some(content.clone()),
                });
                writes.push(files::Replacement {
                    path,
                    before: Some(content),
                    after: None,
                });
            }
        }
        Ok(())
    }

    pub(crate) fn record_page(&self, args: &ReadRecord) -> Result<RecordPage, Error> {
        let mut names = BTreeMap::new();
        for root in std::iter::once(self.root.as_path()).chain(self.draft_root.as_deref()) {
            for name in files::listed(root, "record", "jsonl")? {
                names.insert(name, root);
            }
        }
        let mut lines = Vec::new();
        let mut size = 256;
        for (name, root) in names.iter().rev() {
            let id = name
                .trim_start_matches("record/")
                .trim_end_matches(".jsonl");
            if args.before.as_deref().is_some_and(|cursor| id >= cursor) {
                continue;
            }
            let raw = files::document(root, name)?.ok_or_else(conflict)?;
            let row = read_line(name, &raw)?;
            if row.id != id {
                return Err(files::read_err("Record ID differs from its file."));
            }
            if args.decisions && !row.decision {
                continue;
            }
            size += json_len(&row) + 1;
            if lines.len() == 100 || size > MAX_FRAME {
                let next = lines
                    .last()
                    .map(|r: &ProjectRecord| r.id.clone())
                    .ok_or_else(|| invalid("The record line is too large."))?;
                return Ok(RecordPage {
                    lines,
                    next: Some(next),
                });
            }
            lines.push(row);
        }
        Ok(RecordPage { lines, next: None })
    }
}

pub(crate) fn replacement(root: &Path, row: &ProjectRecord) -> Result<files::Replacement, Error> {
    let path = files::path(root, &format!("{DIR}/record/{}.jsonl", row.id))?;
    let raw = format!(
        "{}\n",
        serde_json::to_string(row).map_err(files::write_err)?
    );
    Ok(files::Replacement {
        path,
        before: None,
        after: Some(raw),
    })
}

// “The project's folder”: Record can describe a run or an outside deletion
// before the next plan entry. Its receipt alone must never create the plan.
fn receipt_root<'a>(project: &'a Path, draft: &'a Path) -> Result<&'a Path, Error> {
    if project.join(DIR).try_exists().map_err(files::read_err)? {
        Ok(project)
    } else {
        Ok(draft)
    }
}

fn save_receipts(project: &Path, writes: &[files::Replacement]) -> Result<(), Error> {
    files::commit_for(
        writes,
        files::Publication::Receipts {
            project_record: &project.join(DIR).join("record"),
        },
    )
}

pub(crate) fn read(cx: &mut Cx, args: ReadRecord) -> Option<Control> {
    let project = match project(cx, args.project_id) {
        Ok(p) => p,
        Err(e) => return Some(call::PlanRecord::reply(cx.id, Err(e))),
    };
    let data = cx.core.terminals.data().to_owned();
    calls::off_thread::<call::PlanRecord, _>(
        cx,
        move || {
            checkout_read(Path::new(&project.folder), &data, |p, observed| {
                observed?;
                p.record_page(&args)
            })
        },
        |_, r| r,
    )
}

/// The database owns the run, the folder owns its one portable line. Replaying
/// an unacknowledged write after a crash leaves the same bytes at the same ID.
pub(crate) fn flush_runs(core: &mut crate::serve::Core) {
    let result = crate::effects::read(core, |tx| tx.pending_runs());
    let pending = match result {
        Ok(rows) => rows,
        Err(e) => {
            crate::serve::say(format_args!("{}", e.message));
            return;
        }
    };
    let data = core.terminals.data().to_owned();
    for pending in pending {
        let root = Path::new(&pending.folder);
        let row = &pending.line;
        let first = &pending.first;
        if !root.is_dir() {
            continue;
        }
        let result = super::with_lock(root, |root| {
            // A terminal can run before anyone writes or takes the first entry.
            // Its receipt waits beside the first drafts until a plan exists.
            let draft = first_drafts(root, &data)?;
            adopt_drafts(&draft)?;
            transaction::recover(root, &draft)?;
            let destination = receipt_root(root, &draft)?;
            let mut new = replacement(destination, row)?;
            new.before = files::optional(&new.path)?;
            let mut writes = vec![new];
            if first != &row.id {
                // An editor may have created the plan since this run started.
                for source in [root, &draft] {
                    let path = files::path(source, &format!("{DIR}/record/{first}.jsonl"))?;
                    if let Some(raw) = files::optional(&path)? {
                        writes.push(files::Replacement {
                            before: Some(raw),
                            path,
                            after: None,
                        });
                    }
                }
            }
            save_receipts(root, &writes)
        })
        .and_then(|()| {
            crate::effects::write(core, |tx| {
                tx.wrote_run(first).map_err(crate::effects::stored)
            })
        });
        if let Err(e) = result {
            crate::serve::say(format_args!(
                "Could not save the project run: {}",
                e.message
            ));
        } else {
            core.plans.signal(pending.project);
        }
    }
}

// Only the folder timestamp is needed by an open board. Reading history
// itself is reserved for a person or an agent that actually opens Record.
pub(super) fn version(root: &Path, draft: Option<&Path>) -> Result<Option<String>, Error> {
    let mut parts = Vec::new();
    for root in std::iter::once(root).chain(draft) {
        let path = files::path(root, &format!("{DIR}/record"))?;
        match fs::metadata(path) {
            Ok(meta) => parts.push(
                meta.modified()
                    .map_err(files::read_err)?
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_nanos()
                    .to_string(),
            ),
            Err(e) if e.kind() == io::ErrorKind::NotFound => (),
            Err(e) => return Err(files::read_err(e)),
        }
    }
    Ok((!parts.is_empty()).then(|| parts.join("/")))
}

/// The portable receipts include outside writers whose process never used this
/// device's socket. The device remembers acknowledgements separately. Beside the newest writes, each entry's
/// record line of the write that last added it (“Document”: packages and pins read in the order they were added).
/// “Proofs”: and per proof, its newest run's line.
pub(super) type Written = (
    BTreeMap<String, Option<Latest>>,
    BTreeMap<String, String>,
    BTreeMap<String, ProjectRecord>,
);
pub(super) fn latest(root: &Path) -> Result<Written, Error> {
    let mut latest = BTreeMap::new();
    let mut born = BTreeMap::new();
    let mut runs = BTreeMap::<String, ProjectRecord>::new();
    for name in files::listed(root, "record", "jsonl")? {
        let row = read_line(&name, &files::document(root, &name)?.ok_or_else(conflict)?)?;
        if row.tool == "Proof"
            && row.proof.is_some()
            && runs.get(&row.place).is_none_or(|newest| newest.id < row.id)
        {
            runs.insert(row.place.clone(), row.clone());
        }
        // The service places a new part's or the purpose's card beside a write: that place alone is no entry the
        // writer put there. Any other place, a title or a board moved inside a part, is.
        let card =
            |key: &str| key == "purpose" || key.starts_with("part/") || key.starts_with("other/");
        // A picture shown in a group writes the entry it is shown on (its list of pictures) and places the picture's
        // own board: the picture is the one thing that write put there, and the entry under it is not a second one.
        let pictured = row.tool == "Picture"
            && row
                .blocks
                .iter()
                .flatten()
                .any(|b| b.at.starts_with("picture/"));
        let mut content = std::collections::BTreeSet::new();
        // An entry this write added: its block in a plan file or a pin file had nothing before it.
        let mut added = std::collections::BTreeSet::new();
        for b in row.blocks.iter().flatten() {
            if (b.file != "board/places.jsonl" || !card(&b.at)) && !(pictured && b.at == row.place)
            {
                content.insert(b.at.as_str());
            }
            if b.file != "board/places.jsonl" && b.previous.is_none() {
                added.insert(b.at.as_str());
            }
        }
        for at in &added {
            born.insert((*at).to_owned(), row.id.clone());
        }
        for b in row.blocks.iter().flatten() {
            latest.insert(
                b.at.clone(),
                (row.who != "you").then(|| Latest {
                    record: row.id.clone(),
                    session: row.session,
                    content: content.contains(b.at.as_str()),
                    added: added.contains(b.at.as_str()),
                }),
            );
        }
    }
    Ok((latest, born, runs))
}
