//! “The project's folder” and “Plan and page”. The disk snapshot is shared
//! by the command and service. Only the authenticated device handlers seal it.
mod agreement;
mod assets;
mod board;
pub(crate) mod challenge;
pub(crate) mod files;
mod history;
pub(crate) mod record;
mod service;
pub(crate) mod stages;
mod transaction;
mod transfer;
mod vision;
pub(crate) mod watch;
mod writes;
pub(crate) use agreement::file_digest;
use files::{Block, DIR, Doc};
pub(crate) use service::*;
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::{fs, io};
use tasktap_proto::*;

fn invalid(s: impl Into<String>) -> Error {
    Error::new(Code::Invalid, s)
}
fn conflict() -> Error {
    Error::new(
        Code::Conflict,
        "The plan changed. Read the plan and try again.",
    )
}
pub(crate) const NO_PROJECT: &str = "This command needs a project folder. Run it from a folder with a Tasktap plan or from its Tasktap terminal.";

pub(crate) fn nonblank<'a>(field: &str, s: &'a str) -> Result<&'a str, Error> {
    let s = s.trim();
    if s.is_empty() {
        Err(invalid(format!("The {field} is empty.")))
    } else {
        Ok(s)
    }
}
pub(crate) fn picture_fields(at: &str, says: &str) -> Result<(), Error> {
    let why = match (at.trim().is_empty(), says.trim().is_empty()) {
        (true, true) => {
            "The picture needs a place and a sentence. Use --at <element> and --says <sentence>."
        }
        (true, false) => "The picture needs a place. Use --at <element>.",
        (false, true) => "The picture needs a sentence. Use --says <sentence>.",
        _ => return Ok(()),
    };
    Err(invalid(why))
}

#[derive(Clone)]
pub(crate) struct Plan {
    root: PathBuf,
    draft_root: Option<PathBuf>,
    staged: HashSet<ProposalId>,
    docs: Vec<Doc>,
    pub proposals: Vec<PlanProposal>,
    seals: BTreeMap<String, String>,
    assets: BTreeMap<String, Option<String>>,
    hashes: BTreeMap<String, String>,
    board: board::Board,
    challenges: challenge::History,
    pub rev: Rev,
    record_version: Option<String>,
    latest: BTreeMap<String, Option<String>>,
    observed: std::time::Instant,
}

/// Start briefs need only accepted text. Leave pictures, proposals and their
/// fingerprints to the full plan snapshot.
pub(crate) fn brief_elements(root: &Path) -> Result<Vec<PlanElement>, Error> {
    with_lock(root, |root| {
        let mut elements = Vec::new();
        for file in ["purpose.md", "vision.md", "parts.md", "decided.md"] {
            if let Some(raw) = files::document(root, file)? {
                let doc = Doc::parse(file.into(), &raw)?;
                elements.extend(doc.blocks.into_iter().map(|b| b.element));
            }
        }
        Ok(elements)
    })
}

fn git_directory(root: &Path) -> Result<PathBuf, Error> {
    Ok(crate::isolate::checked_record(root)
        .map_err(files::read_err)?
        .unwrap_or_else(|| root.join(".git")))
}

// Missing metadata is normal outside Git. A descriptor failure must not
// select a different branch's private drafts or Record baseline.
fn optional_git<T>(result: io::Result<T>) -> Result<Option<T>, Error> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(e)
            if matches!(
                e.kind(),
                io::ErrorKind::NotFound | io::ErrorKind::NotADirectory
            ) =>
        {
            Ok(None)
        }
        Err(e) => Err(files::read_err(e)),
    }
}

fn first_drafts(root: &Path, data: &Path) -> Result<PathBuf, Error> {
    let base = data
        .join("first-drafts")
        .join(agreement::digest(root.as_os_str().as_encoded_bytes()));
    let git = git_directory(root)?;
    let Some(head) = optional_git(fs::read(git.join("HEAD")))? else {
        return Ok(base);
    };
    // “The project's folder”: a private draft belongs to the branch (or detached commit)
    // where it was written. A pull on that branch may introduce the first public plan.
    Ok(base.join("branches").join(agreement::digest(&head)))
}

// Older versions stored drafts by folder alone. Adopt the unassigned entries on
// the first branch opened with them, under the same project lock as a writer.
fn adopt_drafts(draft: &Path) -> Result<(), Error> {
    let Some(branches) = draft.parent().filter(|p| p.ends_with("branches")) else {
        return Ok(());
    };
    let old = branches.parent().ok_or_else(conflict)?.join(DIR);
    if old.try_exists().map_err(files::read_err)? {
        files::directories(draft.join(DIR).parent().ok_or_else(conflict)?)?;
        fs::rename(&old, draft.join(DIR)).map_err(files::write_err)?;
        files::sync_parent(&old)?;
        files::sync_parent(&draft.join(DIR))?;
    }
    Ok(())
}

use assets::{load_asset, pending_asset};

impl Plan {
    // The caller already holds the project write lock.
    pub(crate) fn snapshot_revision(root: &Path) -> Result<Rev, Error> {
        Ok(Self::load_under_lock(root, None)?.rev)
    }
    pub fn load(root: &Path) -> Result<Self, Error> {
        Self::load_drafts(root, None)
    }

    pub(crate) fn load_drafts(root: &Path, data: Option<&Path>) -> Result<Self, Error> {
        with_lock(root, |root| Self::load_under_lock(root, data))
    }

    fn load_under_lock(root: &Path, data: Option<&Path>) -> Result<Self, Error> {
        loop {
            let plan = Self::snapshot_under_lock(root, data)?;
            let Some(proposal) = plan.proposals.iter().min_by_key(|p| p.id) else {
                return Ok(plan);
            };
            // “The project's folder”. Removing the legacy entry shares the
            // receipt with the write. Reopening resumes at the first remaining ID.
            plan.apply_write(&proposal.edit, &proposal.author, Some(proposal), None)?;
            let dir = plan
                .proposal_path(proposal.id)?
                .parent()
                .unwrap()
                .to_owned();
            let _ = fs::remove_dir(dir);
        }
    }

    fn snapshot_under_lock(root: &Path, data: Option<&Path>) -> Result<Self, Error> {
        let observed = std::time::Instant::now();
        let draft_root = data.map(|data| first_drafts(root, data)).transpose()?;
        if let Some(dir) = &draft_root {
            adopt_drafts(dir)?;
            transaction::recover(root, dir)?;
        }
        let mut staged = HashSet::new();
        if !root.is_dir() {
            return Err(files::read_err("project folder is missing"));
        }
        let mut names = vec!["purpose.md".into(), "vision.md".into(), "parts.md".into()];
        for dir in ["flow", "states", "look"] {
            names.extend(files::listed(root, dir, "md")?);
        }
        names.extend(["open.md".into(), "decided.md".into()]);
        names.extend(files::listed(root, "packages", "md")?);
        let mut docs = vec![];
        let mut keys = HashSet::new();
        let mut assets = BTreeMap::new();
        let mut hashes = BTreeMap::new();
        let mut contents = vec![];
        for file in names {
            let Some(raw) = files::document(root, &file)? else {
                continue;
            };
            contents.push((file.clone(), agreement::digest(raw.as_bytes())));
            let doc = Doc::parse(file.clone(), &raw)
                .map_err(|e| files::damaged(&file, e.details.as_deref().unwrap_or(&e.message)))?;
            for block in &doc.blocks {
                let e = &block.element;
                if !keys.insert(e.key.clone()) {
                    return Err(files::read_err(format!("duplicate key {}", e.key)));
                }
                if let ElementBody::Look {
                    tokens: Some(file), ..
                } = &e.body
                    && !assets.contains_key(file)
                {
                    assets.insert(file.clone(), load_asset(root, draft_root.as_deref(), file)?);
                }
                for p in &e.pictures {
                    if !assets.contains_key(&p.file) {
                        assets.insert(
                            p.file.clone(),
                            load_asset(root, draft_root.as_deref(), &p.file)?,
                        );
                    }
                }
                hashes.insert(
                    e.key.clone(),
                    agreement::fingerprint(&block.raw, &e.pictures, &assets),
                );
            }
            docs.push(doc);
        }
        let mut proposals = vec![];
        let mut sources = vec![(root, false)];
        if let Some(dir) = draft_root.as_deref() {
            sources.push((dir, true));
        }
        for (source, pending) in sources {
            for file in files::listed(source, "proposals", "json")? {
                let raw = fs::read(files::path(source, &format!("{DIR}/{file}"))?)
                    .map_err(files::read_err)?;
                let p: PlanProposal =
                    serde_json::from_slice(&raw).map_err(|e| files::damaged(&file, e))?;
                if file != proposal_file(p.id) {
                    return Err(files::read_err(format!("proposal ID differs in {file}")));
                }
                for picture in edit_pictures(&p.edit) {
                    if !assets.contains_key(&picture.file) {
                        assets.insert(picture.file.clone(), agreement::asset(root, &picture.file)?);
                    }
                }
                if pending {
                    staged.insert(p.id);
                }
                proposals.push(p);
            }
        }
        let seals = files::optional(&files::path(root, &format!("{DIR}/agreements.json"))?)?
            .map(|s| serde_json::from_str(&s))
            .transpose()
            .map_err(|e| files::damaged("agreements.json", e))?
            .unwrap_or_default();
        let board = board::Board::load(root, &docs)?;
        // A changed picture pinned to a part invalidates its completed reading
        // even when its name and caption are unchanged (“Challenge and roles”).
        for item in board.items.values() {
            if let Some(PinBody::Picture { file }) = item.pin.as_ref().map(|pin| &pin.body) {
                assets.insert(file.clone(), load_asset(root, draft_root.as_deref(), file)?);
            }
        }
        let challenges = challenge::History::load(root)?;
        let bytes = serde_json::to_vec(&(
            &contents,
            &assets,
            &proposals,
            &seals,
            &board.items,
            &challenges,
        ))
        .map_err(files::read_err)?;
        let hash = agreement::digest(&bytes);
        // Thirteen hex digits fit every window's JSON integer. A content
        // revision survives a restart and changes on a branch checkout.
        let rev = Rev::new(u64::from_str_radix(&hash[..13], 16).unwrap()).unwrap();
        let record_version = record::version(root, draft_root.as_deref())?;
        Ok(Self {
            latest: record::latest(root)?,
            record_version,
            root: root.into(),
            draft_root,
            staged,
            docs,
            proposals,
            seals,
            assets,
            hashes,
            rev,
            observed,
            challenges,
            board,
        })
    }
    fn blocks(&self) -> impl Iterator<Item = &Block> {
        self.docs.iter().flat_map(|d| &d.blocks)
    }
    pub fn elements(&self) -> Vec<PlanElement> {
        self.blocks().map(|b| b.element.clone()).collect()
    }
    pub fn items(&self) -> Vec<PlanItem> {
        self.blocks()
            .map(|b| {
                let key = &b.element.key;
                let agreement = match self.seals.get(key) {
                    None => Agreement::Unagreed,
                    Some(hash) if self.hashes.get(key) == Some(hash) => Agreement::Agreed,
                    _ => Agreement::Changed,
                };
                PlanItem {
                    element: b.element.clone(),
                    agreement,
                }
            })
            .collect()
    }
    pub(crate) fn snapshot_picture(
        &self,
        pic: &PlanPicture,
        folder: &Path,
    ) -> Result<String, Error> {
        fs::create_dir_all(folder).map_err(files::write_err)?;
        let source = files::path(&self.root, &pic.file)?;
        let staged = files::Staged::copy(&source, folder).map_err(files::read_err)?;
        if self.assets.get(&pic.file).and_then(Option::as_ref) != Some(&staged.digest) {
            return Err(conflict());
        }
        let path = folder
            .join(&staged.digest)
            .join(source.file_name().ok_or_else(conflict)?);
        if !path.is_file() {
            staged.keep(&path)?
        }
        Ok(path.to_string_lossy().into_owned())
    }
    pub fn markdown(&self) -> String {
        let sections: Vec<_> = self
            .docs
            .iter()
            .map(|d| d.raw().trim_end_matches(['\r', '\n']).to_owned())
            .collect();
        format!("{}\n", sections.join("\n\n"))
    }
    pub(crate) fn check(&self, expected: Option<Rev>) -> Result<(), Error> {
        if expected.is_some_and(|r| r != self.rev) {
            Err(conflict())
        } else {
            Ok(())
        }
    }
    fn element(&self, key: &str) -> Result<&PlanElement, Error> {
        self.blocks()
            .map(|b| &b.element)
            .find(|e| e.key == key)
            .ok_or_else(|| missing(key))
    }
    fn document(&self, file: &str) -> Result<PathBuf, Error> {
        files::path(&self.root, &format!("{DIR}/{file}"))
    }
    fn proposal_path(&self, id: ProposalId) -> Result<PathBuf, Error> {
        let file = proposal_file(id);
        let project_file = self.document(&file)?;
        if let Some(root) = &self.draft_root
            && (self.staged.contains(&id) || self.docs.is_empty() && !project_file.exists())
        {
            return files::path(root, &format!("{DIR}/{file}"));
        }
        Ok(project_file)
    }

    fn promote_drafts(
        &self,
        writes: &mut Vec<files::Replacement>,
        taken: &[ProposalId],
        replace_first_draft: bool,
    ) -> Result<(), Error> {
        self.promote_record(writes)?;
        let taken: HashSet<_> = taken.iter().copied().collect();
        for proposal in self
            .proposals
            .iter()
            .filter(|p| self.staged.contains(&p.id))
        {
            if taken.contains(&proposal.id) {
                continue;
            }
            let (path, raw) = self.current_proposal(proposal)?;
            if !replace_first_draft {
                writes.push(files::Replacement {
                    path: self.document(&proposal_file(proposal.id))?,
                    before: None,
                    after: Some(raw.clone()),
                });
            }
            writes.push(files::Replacement {
                path,
                before: Some(raw),
                after: None,
            });
        }
        Ok(())
    }
    fn check_caption(
        &self,
        previous: &PlanPicture,
        next: &PlanPicture,
        digest: &str,
    ) -> Result<(), Error> {
        if !same_picture(previous, next) || previous.sentence.trim() != next.sentence.trim() {
            return Ok(());
        }
        let stored = previous
            .file
            .strip_prefix(".tasktap/project/scratch/")
            .and_then(|s| s.split_once('/'))
            .map(|(dir, _)| dir.split('-').next().unwrap_or(dir))
            .filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()));
        let was = stored.or_else(|| self.assets.get(&previous.file).and_then(Option::as_deref));
        if was.is_some_and(|old| old != digest) {
            return Err(invalid(
                "The picture changed. Change its sentence with --says <sentence>.",
            ));
        }
        Ok(())
    }
    fn prepare(&self, edit: &PlanEdit) -> Result<(Vec<Doc>, String), Error> {
        let (key, element, after) = match edit {
            PlanEdit::Write { element, after } => {
                (&element.key, Some(element.clone()), after.as_deref())
            }
            PlanEdit::Picture { at, picture } => {
                let mut e = self.element(at)?.clone();
                // “The picture panel”: the last placement is the one just reviewed.
                // Keep the earlier scratch for comparison when its draw-back is taken.
                e.pictures.retain(|p| {
                    !same_picture(p, picture)
                        || (p.file != picture.file
                            && p.view.is_some()
                            && picture.view.is_some()
                            && p.view != picture.view)
                });
                e.pictures.push(picture.clone());
                (at, Some(e), None)
            }
            PlanEdit::Remove { at } => {
                self.element(at)?;
                (at, None, None)
            }
        };
        let old = self
            .docs
            .iter()
            .find(|d| d.blocks.iter().any(|b| b.element.key == *key));
        let (file, title) = match (&element, old) {
            (Some(e), Some(d))
                if files::location(e)?.0 == files::location(self.element(key)?)?.0 =>
            {
                (d.file.clone(), String::new())
            }
            (Some(e), _) => files::location(e)?,
            (None, Some(d)) => (d.file.clone(), String::new()),
            (None, None) => return Err(missing(key)),
        };
        let mut docs = Vec::new();
        if let Some(old) = old.filter(|d| d.file != file) {
            let mut previous = old.clone();
            previous.blocks.retain(|b| b.element.key != *key);
            docs.push(previous);
        }
        let mut doc = self
            .docs
            .iter()
            .find(|d| d.file == file)
            .cloned()
            .unwrap_or_else(|| Doc {
                head: if file == "purpose.md" || file.starts_with("packages/") {
                    String::new()
                } else {
                    format!("# {title}\n\n")
                },
                file: file.clone(),
                blocks: vec![],
            });
        let index = doc.blocks.iter().position(|b| b.element.key == *key);
        if let Some(i) = index {
            doc.blocks.remove(i);
        }
        if let Some(ref e) = element {
            let raw = self.validated_raw(&file, e, edit, |key| self.element(key).ok())?;
            let i = match after {
                Some(a) => doc
                    .blocks
                    .iter()
                    .position(|b| b.element.key == a)
                    .map(|i| i + 1)
                    .ok_or_else(|| invalid(format!("{a} is not a preceding element in {file}.")))?,
                None => index.unwrap_or(doc.blocks.len()),
            };
            if i > 0 && !doc.blocks[i - 1].raw.ends_with("\n\n") {
                doc.blocks[i - 1].raw.push('\n');
            }
            let raw = if i < doc.blocks.len() {
                format!("{raw}\n")
            } else {
                raw
            };
            doc.blocks.insert(
                i,
                Block {
                    element: e.clone(),
                    raw,
                },
            );
        }
        docs.push(doc);
        Ok((docs, key.clone()))
    }
    fn validated_raw<'a>(
        &self,
        file: &str,
        e: &PlanElement,
        edit: &PlanEdit,
        lookup: impl Fn(&str) -> Option<&'a PlanElement>,
    ) -> Result<String, Error> {
        nonblank("name", &e.name)?;
        if e.key.is_empty()
            || e.key
                .split('/')
                .any(|p| p.is_empty() || files::slug(p) != p)
        {
            return Err(invalid("Invalid element key."));
        }
        let owner = match &e.body {
            ElementBody::Step { part }
            | ElementBody::State { part }
            | ElementBody::Package { part, .. } => Some((part, true)),
            ElementBody::Decision { at: Some(at) }
            | ElementBody::Look { at: Some(at), .. }
            | ElementBody::Question { at, .. } => Some((at, false)),
            _ => None,
        };
        if let Some((owner, part)) = owner {
            let parent = lookup(owner).ok_or_else(|| missing(owner))?;
            if part && parent.body != ElementBody::Part {
                return Err(invalid(format!("{owner} is not a part.")));
            }
        }
        if let ElementBody::Look {
            tokens: Some(t), ..
        } = &e.body
        {
            files::path(&self.root, t)?;
        }
        for p in &e.pictures {
            picture_fields(&e.key, &p.sentence)?;
            let digest = if let Some(staged) =
                pending_asset(&self.root, self.draft_root.as_deref(), &p.file)?
            {
                Some(file_digest(&staged).map_err(files::read_err)?)
            } else {
                agreement::asset(&self.root, &p.file)?
            }
            .ok_or_else(|| invalid(format!("Cannot read picture {}: file is missing", p.file)))?;
            if let Some(old) = lookup(&e.key) {
                for previous in &old.pictures {
                    // “The picture panel”: the person can re-agree an in-place
                    // edit. Keeping that same entry while posting another
                    // picture must not demand a new caption for the old one.
                    if previous == p
                        && !matches!(edit, PlanEdit::Picture { picture, .. } if picture == p)
                    {
                        continue;
                    }
                    self.check_caption(previous, p, &digest)?;
                }
            }
        }
        let raw = files::render(e);
        let check = Doc::parse(file.to_owned(), &raw)?;
        if check.blocks.len() != 1 || check.blocks[0].element != *e {
            return Err(invalid(
                "The element cannot be represented in its plan file.",
            ));
        }
        Ok(raw)
    }

    fn replacements(&self, docs: &[Doc]) -> Result<Vec<files::Replacement>, Error> {
        let mut writes = Vec::new();
        let mut board = self.board.clone();
        board.sync_cards(
            self.docs
                .iter()
                .filter(|old| !docs.iter().any(|d| d.file == old.file))
                .chain(docs),
        )?;
        self.board.replacements(&self.root, &board, &mut writes)?;
        let documents: Result<Vec<_>, Error> = docs
            .iter()
            .map(|doc| {
                Ok(files::Replacement {
                    path: self.document(&doc.file)?,
                    before: self.docs.iter().find(|d| d.file == doc.file).map(Doc::raw),
                    after: (!doc.blocks.is_empty() || !doc.head.is_empty()).then(|| doc.raw()),
                })
            })
            .collect();
        writes.extend(documents?);
        Ok(writes)
    }
    #[cfg(test)]
    pub(crate) fn apply(&self, edit: &PlanEdit) -> Result<String, Error> {
        self.apply_by(edit, "you", false)
    }

    #[cfg(test)]
    fn apply_by(&self, edit: &PlanEdit, who: &str, person: bool) -> Result<String, Error> {
        let (docs, key) = self.prepare(edit)?;
        let mut writes = self.replacements(&docs)?;
        if matches!(edit, PlanEdit::Remove { .. }) {
            let mut history = self.challenges.clone();
            history.forget(&key);
            self.challenges.replacement(self, &history, &mut writes)?;
            let mut seals = self.seals.clone();
            if seals.remove(&key).is_some() {
                writes.push(self.seal_file(&seals)?);
            }
            writes.extend(crate::registry::seal(&self.root, &key, true)?);
        }
        // “Three stages”. Saving a vision line is the person's agreement to those words.
        if person
            && let PlanEdit::Write { element, .. } = edit
            && matches!(element.body, ElementBody::Purpose | ElementBody::Vision)
        {
            nonblank("vision line", &element.text)?;
            let block = docs
                .iter()
                .flat_map(|doc| &doc.blocks)
                .find(|b| b.element.key == key)
                .ok_or_else(conflict)?;
            let mut seals = self.seals.clone();
            // A saved vision can name a picture which was absent from the previous plan.
            let mut assets = self.assets.clone();
            for picture in &element.pictures {
                if !assets.contains_key(&picture.file) {
                    let hash = agreement::asset(&self.root, &picture.file)?.ok_or_else(conflict)?;
                    assets.insert(picture.file.clone(), Some(hash));
                }
            }
            seals.insert(
                key.clone(),
                agreement::fingerprint(&block.raw, &element.pictures, &assets),
            );
            writes.push(self.seal_file(&seals)?);
        }
        // A purpose written over the first draft asks for fresh parts.
        let replaces_draft = key == "purpose" && self.proposals.iter().any(|p| self.staged.contains(&p.id)
            && matches!(&p.edit, PlanEdit::Write { element, .. } if element.body == ElementBody::Purpose));
        self.promote_drafts(&mut writes, &[], replaces_draft)?;
        if person
            && let PlanEdit::Write { element, .. } = edit
            && matches!(element.body, ElementBody::Vision | ElementBody::Purpose)
            && let Some(entry) = self.remember_vision(&key, &docs, &writes)?
        {
            writes.push(entry);
        }
        self.record_changes(writes, vec![self.edit_line(who, edit, None)?])?;
        Ok(key)
    }

    #[cfg(test)]
    fn initial_draft(&self) -> Vec<&PlanProposal> {
        if self.blocks().any(|b| b.element.body == ElementBody::Part) {
            return vec![];
        }
        self.proposals
            .iter()
            .filter(|p| {
                p.author != ProposalAuthor::Person
                    && matches!(&p.edit, PlanEdit::Write {element, ..} if
                matches!(element.body, ElementBody::Purpose | ElementBody::Vision | ElementBody::Part)
                && self.element(&element.key).is_err())
            })
            .collect()
    }

    fn seal_file(&self, seals: &BTreeMap<String, String>) -> Result<files::Replacement, Error> {
        let path = self.document("agreements.json")?;
        let before = files::optional(&path)?;
        if before
            .as_deref()
            .map(serde_json::from_str::<BTreeMap<String, String>>)
            .transpose()
            .map_err(files::read_err)?
            .unwrap_or_default()
            != self.seals
        {
            return Err(conflict());
        }
        Ok(files::Replacement {
            path,
            before,
            after: Some(format!(
                "{}\n",
                serde_json::to_string_pretty(seals).unwrap()
            )),
        })
    }

    #[cfg(test)]
    fn accept_draft(&self, vision_only: bool) -> Result<(), Error> {
        let draft = if vision_only {
            self.proposals
                .iter()
                .filter(|p| {
                    matches!(&p.edit, PlanEdit::Write {element, ..}
                if matches!(element.body, ElementBody::Vision | ElementBody::Purpose))
                })
                .collect()
        } else {
            self.initial_draft()
        };
        if draft.is_empty() {
            return Err(conflict());
        }
        let mut transfer = transfer::Transfer::new(self.docs.clone(), &[]);
        let mut seals = self.seals.clone();
        let mut writes = Vec::new();
        let mut taken = Vec::new();
        let mut history = self.challenges.clone();
        let mut keys = HashSet::new();
        let mut rows = Vec::new();
        for proposal in draft {
            rows.push(self.proposal_line(proposal, "you", "took")?);
            let PlanEdit::Write { element, after } = &proposal.edit else {
                return Err(conflict());
            };
            if !keys.insert(&element.key) {
                return Err(invalid(
                    "Two draft entries have the same key. Leave one before taking the draft.",
                ));
            }
            let block = transfer.write(self, &proposal.edit, element, after.as_deref())?;
            let hash = agreement::fingerprint(&block.raw, &element.pictures, &self.assets);
            history.accept(element, &proposal.author);
            seals.insert(element.key.clone(), hash);
            let (path, raw) = self.current_proposal(proposal)?;
            writes.push(files::Replacement {
                path,
                before: Some(raw),
                after: None,
            });
            taken.push(proposal.id);
        }
        let (docs, changed) = transfer.finish();
        let docs: Vec<_> = docs
            .into_iter()
            .filter(|d| changed.contains(&d.file))
            .collect();
        writes.extend(self.replacements(&docs)?);
        writes.push(self.seal_file(&seals)?);
        self.challenges.replacement(self, &history, &mut writes)?;
        self.promote_drafts(&mut writes, &taken, false)?;
        self.record_changes(writes, rows)
    }

    #[cfg(test)]
    fn take(
        &self,
        proposal: &PlanProposal,
        view: Option<DrawingView>,
        board_pin: Option<&str>,
    ) -> Result<(), Error> {
        let mut edit = proposal.edit.clone();
        if let Some(view) = view {
            match &mut edit {
                PlanEdit::Picture { at, picture }
                    if self.element(at)?.body == ElementBody::Part =>
                {
                    picture.view = Some(view)
                }
                _ => return Err(invalid("A drawing view belongs to a picture on a part.")),
            }
        }
        let (docs, key) = self.prepare(&edit)?;
        let mut writes = self.replacements(&docs)?;
        if let Some(pin) = board_pin {
            let PlanEdit::Picture { at, picture } = &edit else {
                return Err(invalid("A board drawing needs a picture."));
            };
            let mut board = self.board.clone();
            let item = board.items.get_mut(pin).ok_or_else(|| missing(pin))?;
            if !matches!(
                item.pin.as_ref().map(|p| &p.body),
                Some(PinBody::Drawing { .. })
            ) {
                return Err(invalid("The board sketch has changed."));
            }
            item.pin = Some(BoardPin {
                author: None,
                placed_by_person: None,
                body: PinBody::Picture {
                    file: picture.file.clone(),
                },
                says: picture.sentence.clone(),
                agent: match &proposal.author {
                    ProposalAuthor::Agent { agent } => Some(agent.clone()),
                    _ => None,
                },
            });
            item.part = Some(at.clone());
            self.board.replacements(&self.root, &board, &mut writes)?;
        }
        let mut seals = self.seals.clone();
        let block = docs
            .iter()
            .flat_map(|d| &d.blocks)
            .find(|b| b.element.key == key);
        if let Some(code) = crate::registry::seal(&self.root, &key, block.is_none())? {
            writes.push(code);
        }
        if let Some(block) = block {
            // Fingerprint the revision the person saw, even if an external
            // editor saves a picture between the revision check and rename.
            let hash = agreement::fingerprint(&block.raw, &block.element.pictures, &self.assets);
            let mut history = self.challenges.clone();
            history.accept(&block.element, &proposal.author);
            self.challenges.replacement(self, &history, &mut writes)?;
            seals.insert(key, hash);
        } else {
            let mut history = self.challenges.clone();
            history.forget(&key);
            self.challenges.replacement(self, &history, &mut writes)?;
            seals.remove(&key);
        }
        writes.push(self.seal_file(&seals)?);
        self.promote_drafts(&mut writes, &[proposal.id], false)?;
        let (path, raw) = self.current_proposal(proposal)?;
        writes.push(files::Replacement {
            path,
            before: Some(raw),
            after: None,
        });
        self.record_changes(writes, vec![self.proposal_line(proposal, "you", "took")?])
    }
    #[cfg(test)]
    pub fn propose(&self, edit: PlanEdit, author: ProposalAuthor) -> Result<ProposalId, Error> {
        let id = ProposalId::mint();
        let proposal = PlanProposal { id, edit, author };
        let write = self.proposal_write(&proposal, None)?;
        self.record_changes(
            vec![write],
            vec![self.proposal_line(&proposal, record::actor(&proposal.author), "proposed")?],
        )?;
        Ok(id)
    }
    #[cfg(test)]
    fn proposal(&self, id: ProposalId) -> Result<&PlanProposal, Error> {
        self.proposals
            .iter()
            .find(|p| p.id == id)
            .ok_or_else(|| Error::new(Code::Gone, "The proposal is gone."))
    }

    fn current_proposal(&self, seen: &PlanProposal) -> Result<(PathBuf, String), Error> {
        let path = self.proposal_path(seen.id)?;
        let raw = files::optional(&path)?.ok_or_else(conflict)?;
        if serde_json::from_str::<PlanProposal>(&raw)
            .map_err(|e| files::damaged(&proposal_file(seen.id), e))?
            != *seen
        {
            return Err(conflict());
        }
        Ok((path, raw))
    }

    #[cfg(test)]
    fn amend_proposal(&self, id: ProposalId, name: String, text: String) -> Result<(), Error> {
        let mut proposal = self.proposal(id)?.clone();
        let (_, raw) = self.current_proposal(&proposal)?;
        let PlanEdit::Write { element, .. } = &mut proposal.edit else {
            return Err(invalid("Only a proposed element can be reworded."));
        };
        element.name = name;
        element.text = text;
        let edit = self.proposal_write(&proposal, Some(raw))?;
        self.record_changes(
            vec![edit],
            vec![self.proposal_line(&proposal, "you", "reworded")?],
        )
    }
    #[cfg(test)]
    fn leave_proposal(&self, id: ProposalId) -> Result<(), Error> {
        let proposal = self.proposal(id)?;
        let (path, raw) = self.current_proposal(proposal)?;
        let row = self.proposal_line(proposal, "you", "left")?;
        self.record_changes(
            vec![files::Replacement {
                path,
                before: Some(raw),
                after: None,
            }],
            vec![row],
        )
    }
    #[cfg(test)]
    fn proposal_write(
        &self,
        proposal: &PlanProposal,
        before: Option<String>,
    ) -> Result<files::Replacement, Error> {
        self.prepare(&proposal.edit)?;
        Ok(files::Replacement {
            path: self.proposal_path(proposal.id)?,
            before,
            after: Some(format!(
                "{}\n",
                serde_json::to_string_pretty(proposal).map_err(files::write_err)?
            )),
        })
    }
    fn seal(&self, key: &str) -> Result<(), Error> {
        let e = self.element(key)?;
        for p in &e.pictures {
            if self.assets.get(&p.file).is_none_or(Option::is_none) {
                return Err(invalid(format!(
                    "Cannot read picture {}: file is missing",
                    p.file
                )));
            }
        }
        let mut seals = self.seals.clone();
        seals.insert(key.into(), self.hashes[key].clone());
        let mut writes: Vec<_> = crate::registry::seal(&self.root, key, false)?
            .into_iter()
            .collect();
        writes.push(self.seal_file(&seals)?);
        let mut row = record::line("you", "Agreement", "agreed to", &e.name, key);
        row.decision = matches!(e.body, ElementBody::Decision { .. });
        self.record_changes(writes, vec![row])
    }
    fn sync_settings(&self, set: &ProjectSettings) -> Result<(), Error> {
        if self.docs.is_empty() {
            return self.sync_block(false);
        }
        self.sync_block(set.agents_md)?;
        files::managed(
            &self.root,
            ".tasktap/.gitignore",
            "# tasktap:project",
            "# /tasktap:project",
            (!set.plan_in_git).then(|| "/project/\n/.gitignore".into()),
        )
    }
    fn sync_block(&self, on: bool) -> Result<(), Error> {
        let purpose = self
            .blocks()
            .find(|b| b.element.body == ElementBody::Purpose)
            .map(|b| b.element.text.as_str());
        let parts: Vec<_> = self
            .blocks()
            .filter(|b| b.element.body == ElementBody::Part)
            .map(|b| b.element.name.as_str())
            .collect();
        let mut lines = vec![];
        if let Some(p) = purpose {
            lines.push(format!(
                "Purpose: {}",
                p.split_whitespace().collect::<Vec<_>>().join(" ")
            ));
        }
        if !parts.is_empty() {
            lines.push(format!("Parts: {}.", parts.join(", ")));
        }
        lines.push("The project plan is in `.tasktap/project/`. Change the plan through the `tasktap project` command.".into());
        files::managed(
            &self.root,
            "AGENTS.md",
            "<!-- tasktap:project -->",
            "<!-- /tasktap:project -->",
            on.then(|| lines.join("\n\n")),
        )
    }
}
fn proposal_file(id: ProposalId) -> String {
    format!("proposals/{}.json", id.uuid())
}
fn edit_pictures(edit: &PlanEdit) -> &[PlanPicture] {
    match edit {
        PlanEdit::Write { element, .. } => &element.pictures,
        PlanEdit::Picture { picture, .. } => std::slice::from_ref(picture),
        _ => &[],
    }
}
fn same_picture(a: &PlanPicture, b: &PlanPicture) -> bool {
    Path::new(&a.file).file_name() == Path::new(&b.file).file_name()
}
fn missing(name: &str) -> Error {
    invalid(format!(
        "The plan has no element named {name}. Run tasktap project read to find its key."
    ))
}
pub(crate) fn resolve<'a>(
    elements: &'a [PlanElement],
    name: &str,
) -> Result<&'a PlanElement, Error> {
    if let Some(e) = elements.iter().find(|e| e.key == name) {
        return Ok(e);
    }
    let found: Vec<_> = elements
        .iter()
        .filter(|e| e.name.trim() == name.trim())
        .collect();
    match found.as_slice() {
        [e] => Ok(e),
        [] => Err(missing(name)),
        _ => Err(invalid(format!(
            "Several elements are named {name}. Use one of these keys: {}.",
            found
                .iter()
                .map(|e| e.key.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ))),
    }
}
pub(crate) fn new_key(
    prefix: &str,
    name: &str,
    elements: &[PlanElement],
    proposals: &[PlanProposal],
) -> String {
    let base = format!("{prefix}/{}", files::slug(name));
    for n in 1.. {
        let key = if n == 1 {
            base.clone()
        } else {
            format!("{base}-{n}")
        };
        if !elements.iter().any(|e| e.key == key)
            && !proposals
                .iter()
                .any(|p| matches!(&p.edit,PlanEdit::Write{element,..} if element.key==key))
        {
            return key;
        }
    }
    unreachable!()
}

// All Tasktap writers, including a command outside the app, take the same
// short OS lock. It releases even if a process dies and never enters git.
pub(crate) fn locked<T>(root: &Path, f: impl FnOnce(Plan) -> Result<T, Error>) -> Result<T, Error> {
    locked_drafts(root, None, f)
}

pub(crate) fn locked_drafts<T>(
    root: &Path,
    data: Option<&Path>,
    f: impl FnOnce(Plan) -> Result<T, Error>,
) -> Result<T, Error> {
    with_lock(root, |root| f(Plan::load_under_lock(root, data)?))
}

// A window and Record both observe a checkout off the service thread. Git
// replaces tracked files before it publishes the index and HEAD. Keep an
// intermediate reading out of the person's board and its portable history.
fn checkout_read<T>(
    root: &Path,
    data: &Path,
    read: impl Fn(Plan, Result<(), Error>) -> Result<T, Error>,
) -> Result<T, Error> {
    use std::time::{Duration, Instant};
    let git = git_directory(root)?;
    let lock = git.join("index.lock");
    let checkpoint = || -> Result<_, Error> {
        Ok((
            optional_git(fs::read(git.join("HEAD")))?,
            optional_git(fs::metadata(git.join("index")).and_then(|m| m.modified()))?,
        ))
    };
    let mut candidate: Option<(Option<Rev>, Instant)> = None;
    let mut outside = None;
    loop {
        let value = with_lock(root, |root| {
            let before = checkpoint()?;
            let updating = lock.exists();
            let plan = Plan::load_under_lock(root, Some(data));
            if updating || lock.exists() || before != checkpoint()? {
                // An abandoned index lock must still allow a stable plan to open.
                let rev = plan.as_ref().ok().map(|plan| plan.rev);
                if candidate.is_none_or(|(old, _)| old != rev) {
                    candidate = Some((rev, Instant::now()));
                }
                if candidate.is_some_and(|(_, since)| since.elapsed() < Duration::from_secs(1)) {
                    return Ok(None);
                }
            }
            let mut plan = plan?;
            let observed = plan.observe_record(data, &mut outside);
            if matches!(observed, Ok(false)) {
                return Ok(None);
            }
            read(plan, observed.map(drop)).map(Some)
        })?;
        if let Some(value) = value {
            return Ok(value);
        }
        // Wait outside the project lock so another Tasktap writer can finish.
        std::thread::sleep(Duration::from_millis(16));
        while lock.exists()
            && candidate.is_some_and(|(_, since)| since.elapsed() < Duration::from_secs(1))
        {
            std::thread::sleep(Duration::from_millis(16));
        }
    }
}

fn with_lock<T>(root: &Path, f: impl FnOnce(&Path) -> Result<T, Error>) -> Result<T, Error> {
    let root = crate::terminal::folder(fs::canonicalize(root).map_err(files::read_err)?);
    // A directory has the same identity in shells with different temporary folders.
    #[cfg(unix)]
    let lock = fs::File::open(&root).map_err(files::read_err)?;
    #[cfg(not(unix))]
    let lock = {
        let name = agreement::digest(root.as_os_str().as_encoded_bytes());
        let directory = crate::move_gate::lock_path()
            .map_err(files::write_err)?
            .with_file_name(".tasktap-plan-locks");
        fs::create_dir_all(&directory).map_err(files::write_err)?;
        fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .open(directory.join(format!("{name}.lock")))
            .map_err(files::write_err)?
    };
    lock.lock().map_err(files::write_err)?;
    transaction::recover(&root, &root)?;
    f(&root)
}

pub(crate) fn write_picture(
    plan: &Plan,
    source: &Path,
    args: &PlacePicture,
    author: &PlanAuthor,
) -> Result<WrittenPicture, Error> {
    picture_fields(&args.at, &args.sentence)?;
    let e = plan.element(&args.at)?;
    let failed = |e: io::Error| {
        Error::new(
            Code::Failed,
            format!("Cannot read picture {}: {e}", args.file),
        )
    };
    if !fs::metadata(source).map_err(failed)?.is_file() {
        return Err(failed(io::Error::other("not a regular file")));
    }
    let name = source
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| invalid("The picture needs a filename."))?;
    let scratch = files::path(&plan.root, &format!("{DIR}/scratch"))?;
    fs::create_dir_all(&scratch).map_err(files::write_err)?;
    let staged = files::Staged::copy(source, &scratch).map_err(failed)?;
    let hash = &staged.digest;
    let file = format!("{DIR}/scratch/{hash}/{name}");
    let mut picture = PlanPicture {
        view: None,
        file,
        sentence: args.sentence.trim().into(),
    };
    for previous in plan
        .proposals
        .iter()
        .filter_map(|p| match &p.edit {
            PlanEdit::Picture { at, picture } if at == &args.at => Some(picture),
            _ => None,
        })
        .chain(&e.pictures)
    {
        plan.check_caption(previous, &picture, hash)?;
    }
    // Someone may have edited the agreed copy in place. Leave those exact
    // bytes available to the person, even when the source has reverted.
    if let Some(existing) = agreement::asset(&plan.root, &picture.file)?
        && existing != *hash
    {
        picture.file = format!("{DIR}/scratch/{hash}-{}/{name}", ProposalId::mint().uuid());
    }
    let dest = files::path(&plan.root, &picture.file)?;
    if !dest.exists() {
        staged.keep(&dest)?;
    }
    if name.to_ascii_lowercase().ends_with(".svg") {
        use std::io::Read;
        let mut header = Vec::new();
        fs::File::open(&dest)
            .map_err(failed)?
            .take(16384)
            .read_to_end(&mut header)
            .map_err(failed)?;
        let header = String::from_utf8_lossy(&header).to_ascii_lowercase();
        if let Some(tag) = header
            .split_once("<svg")
            .and_then(|(_, rest)| rest.split_once('>'))
            .map(|(tag, _)| tag)
            && let Some(value) = tag
                .split_once("data-view")
                .and_then(|(_, r)| r.trim_start().strip_prefix('='))
                .map(str::trim_start)
            && let Some(q) = value.chars().next().filter(|c| matches!(c, '\'' | '"'))
        {
            picture.view = match value[1..].split(q).next() {
                Some("flow") => Some(DrawingView::Flow),
                Some("looks") => Some(DrawingView::Looks),
                Some("states") => Some(DrawingView::States),
                _ => None,
            };
        }
    }
    let edit = PlanEdit::Picture {
        at: args.at.clone(),
        picture: picture.clone(),
    };
    let write = plan.authored(&edit, author)?;
    Ok(WrittenPicture {
        write,
        picture,
        terminal: args.terminal,
    })
}

pub(crate) fn read_error(e: io::Error) -> Error {
    files::read_err(e)
}

// A question without a live session remains a portable pin. Its body takes
// the person's answer and removing the pin withdraws it.
#[derive(serde::Serialize, serde::Deserialize)]
struct PendingKeep {
    destination: String,
    target: String,
    writes: Vec<files::Replacement>,
}

pub(crate) fn recover_package(
    root: &Path,
    journal: &Path,
    advanced: impl FnOnce(&str, &str) -> Result<bool, String>,
) -> Result<(), String> {
    if !journal.try_exists().map_err(|e| e.to_string())? {
        return Ok(());
    }
    with_lock(root, |root| {
        let saved = fs::read(journal).map_err(files::read_err)?;
        let pending: PendingKeep = serde_json::from_slice(&saved).map_err(files::read_err)?;
        if advanced(&pending.destination, &pending.target).map_err(files::read_err)? {
            let mut remaining = Vec::new();
            for mut edit in pending.writes {
                let rel = edit
                    .path
                    .to_str()
                    .ok_or_else(|| invalid("Invalid pending plan path."))?;
                edit.path = files::path(
                    root,
                    &format!("{DIR}/{}", rel.replace(std::path::MAIN_SEPARATOR, "/")),
                )?;
                if files::optional(&edit.path)? != edit.after {
                    remaining.push(edit);
                }
            }
            files::commit(&remaining)?;
        }
        fs::remove_file(journal).map_err(files::write_err)
    })
    .map_err(|e| e.message)
}

pub(crate) fn keep_package(
    root: &Path,
    worker: &Path,
    changes: &crate::packages::PlanChangeset,
    journal: &Path,
    destination: &str,
    target: &str,
    advance: impl FnOnce(Option<&str>) -> Result<(), Error>,
) -> Result<(), Error> {
    locked(root, |mut plan| {
        let original = plan.docs.clone();
        let author = PlanAuthor::Agent {
            agent: changes.agent.clone(),
        };
        let current = plan.elements();
        let mut history = plan.challenges.clone();
        let mut touched = HashSet::new();
        for edit in &changes.edits {
            let key = match edit {
                PlanEdit::Write { element, .. } => &element.key,
                PlanEdit::Remove { at } | PlanEdit::Picture { at, .. } => at,
            };
            let existing = current.iter().find(|e| e.key == *key);
            let was = changes.baseline.iter().find(|e| e.key == *key);
            if touched.insert(key) && existing != was {
                let applied = match edit {
                    PlanEdit::Write { element, .. } => {
                        let mut written = element.clone();
                        written.author = Some(author.clone());
                        existing == Some(&written)
                    }
                    PlanEdit::Remove { .. } => existing.is_none(),
                    PlanEdit::Picture { picture, .. } => {
                        existing.is_some_and(|e| e.pictures.contains(picture))
                    }
                };
                if applied {
                    continue;
                }
                let mut err = Error::new(
                    Code::Conflict,
                    format!("{key} changed after the build started."),
                );
                if let Some(element) = existing.or(was) {
                    let (file, _) = files::location(element)?;
                    err.details = Some(
                        serde_json::to_string(&[format!("{DIR}/{file}")])
                            .map_err(files::write_err)?,
                    );
                }
                return Err(err);
            }
            let (mut docs, _) = plan.prepare(edit)?;
            for doc in &mut docs {
                if let Some(block) = doc.blocks.iter_mut().find(|b| b.element.key == *key) {
                    block.element.author = Some(author.clone());
                    history.accept(&block.element, &author);
                    block.raw = plan
                        .validated_raw(&doc.file, &block.element, edit, |k| plan.element(k).ok())?;
                }
            }
            if matches!(edit, PlanEdit::Remove { .. }) {
                history.forget(key);
            }
            for doc in docs {
                if let Some(previous) = plan.docs.iter_mut().find(|d| d.file == doc.file) {
                    *previous = doc;
                } else {
                    plan.docs.push(doc);
                }
            }
        }
        let part_exists = plan.blocks().any(|b| b.element.key == changes.part);
        let final_docs = std::mem::replace(&mut plan.docs, original);
        let mut writes = plan.replacements(&final_docs)?;
        plan.challenges.replacement(&plan, &history, &mut writes)?;
        // Keeping the result changes the package's state, even when its agreed
        // brief and picture are identical. Carry that agreement over the state change.
        let mut seals = plan.seals.clone();
        for block in final_docs.iter().flat_map(|doc| &doc.blocks) {
            let key = &block.element.key;
            let ElementBody::Package { package, .. } = &block.element.body else {
                continue;
            };
            if package.state != PackageState::Kept
                || !seals.contains_key(key)
                || seals.get(key) != plan.hashes.get(key)
            {
                continue;
            }
            let Some(previous) = current.iter().find(|e| &e.key == key) else {
                continue;
            };
            let mut expected = previous.clone();
            if let ElementBody::Package { package: old, .. } = &mut expected.body {
                old.state = package.state;
                old.kept_with_picture = package.kept_with_picture;
            }
            expected.author.clone_from(&block.element.author);
            if expected == block.element {
                seals.insert(
                    key.clone(),
                    agreement::fingerprint(&block.raw, &block.element.pictures, &plan.assets),
                );
            }
        }
        if seals != plan.seals {
            writes.push(plan.seal_file(&seals)?);
        }
        let inherit = part_exists.then_some((changes.part.as_str(), &changes.inherited));
        writes.extend(crate::registry::written_entries(
            root,
            worker,
            &changes.edits,
            inherit,
        )?);
        writes.retain(|w| w.before != w.after);
        let mut row = record::line(
            &changes.agent,
            "Package",
            "kept",
            &changes.package,
            &changes.package,
        );
        row.blocks = Some(writes::blocks(&plan, &writes)?);
        let record = row
            .blocks
            .as_ref()
            .filter(|b| !b.is_empty())
            .map(|_| row.id.clone());
        plan.append_receipt(&mut writes, row)?;
        joint_commit(&plan, writes, journal, destination, target, || {
            advance(record.as_deref())
        })
    })
}

/// “Packages and workers”. Verify the exact entry from the keep before applying
/// the worker's stored inverse. The receipt and retry marker commit together.
pub(crate) fn undo_kept_turn(
    root: &Path,
    kept: &str,
    index: u32,
    inverse: &PlanEdit,
    who: &PlanAuthor,
) -> Result<(), Error> {
    locked(root, |plan| {
        let marker = plan.document(&format!("package-turns/{kept}-{index}.json"))?;
        if files::optional(&marker)?.is_some() {
            return Ok(());
        }
        let key = match inverse {
            PlanEdit::Remove { at } | PlanEdit::Picture { at, .. } => at,
            PlanEdit::Write { element, .. } => &element.key,
        };
        plan.inverse(kept, who, Some(key), &Default::default())?;
        plan.apply_write(inverse, who, None, Some(&marker))?;
        Ok(())
    })
}

pub(crate) fn discard_package(
    root: &Path,
    record: &str,
    journal: &Path,
    destination: &str,
    target: &str,
    advance: impl FnOnce() -> Result<(), Error>,
) -> Result<(), Error> {
    locked(root, |plan| {
        // A turn already taken back has its own receipt. Discard leaves that
        // entry alone while restoring the rest of the package and its code.
        let mut undone = std::collections::BTreeSet::new();
        let prefix = format!("package-turns/{record}-");
        for file in files::listed(root, "package-turns", "json")?
            .iter()
            .filter(|f| f.starts_with(&prefix))
        {
            let id = files::document(root, file)?.ok_or_else(conflict)?;
            let raw = files::document(root, &format!("record/{id}.jsonl"))?.ok_or_else(conflict)?;
            let turn: ProjectRecord = serde_json::from_str(&raw).map_err(files::read_err)?;
            undone.extend(turn.blocks.into_iter().flatten().map(|b| b.at));
        }
        let (mut writes, mut row) = plan.inverse(record, &PlanAuthor::Person, None, &undone)?;
        row.blocks = Some(writes::blocks(&plan, &writes)?);
        plan.append_receipt(&mut writes, row)?;
        joint_commit(&plan, writes, journal, destination, target, advance)
    })
}

// The destination commit is the recovery witness for both keeping and discarding.
fn joint_commit(
    plan: &Plan,
    mut writes: Vec<files::Replacement>,
    journal: &Path,
    destination: &str,
    target: &str,
    advance: impl FnOnce() -> Result<(), Error>,
) -> Result<(), Error> {
    let dir = plan.root.join(files::DIR);
    for w in &mut writes {
        if files::optional(&w.path)? != w.before {
            return Err(conflict());
        }
        w.path = w
            .path
            .strip_prefix(&dir)
            .map_err(files::write_err)?
            .to_owned();
    }
    let pending = PendingKeep {
        destination: destination.into(),
        target: target.into(),
        writes,
    };
    files::atomic(
        journal,
        &serde_json::to_vec(&pending).map_err(files::write_err)?,
    )?;
    advance()?;
    let mut writes = pending.writes;
    for w in &mut writes {
        w.path = dir.join(&w.path);
    }
    files::commit(&writes)?;
    fs::remove_file(journal).map_err(files::write_err)
}

#[cfg(test)]
mod review_tests {
    use super::*;

    pub(super) struct Folder(pub(super) PathBuf);

    impl Folder {
        pub(super) fn new() -> Self {
            let dir = tasktap_test_folder::root().join(ProposalId::mint().uuid().to_string());
            fs::create_dir_all(dir.join(DIR)).unwrap();
            fs::write(
                dir.join(DIR).join("purpose.md"),
                "# Purpose\n\nKeep time.\n",
            )
            .unwrap();
            Self(dir)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }

    #[test]
    fn separate_temp_folders_do_not_admit_two_project_writers() {
        use std::process::Command;
        use std::time::{Duration, Instant};
        let var = "TASKTAP_TEST_LOCKED_PROJECT";
        if let Some(root) = std::env::var_os(var) {
            let root = PathBuf::from(root);
            fs::write(root.join("child-ready"), []).unwrap();
            with_lock(&root, |_| {
                fs::write(root.join("child-entered"), []).unwrap();
                Ok(())
            })
            .unwrap();
            return;
        }
        let root = Folder::new();
        let private_temp = Folder::new();
        let mut child = with_lock(&root.0, |_| {
            let child = Command::new(std::env::current_exe().unwrap())
                .args([
                    "--exact",
                    "plan::review_tests::separate_temp_folders_do_not_admit_two_project_writers",
                ])
                .env(var, &root.0)
                .env("TMPDIR", &private_temp.0)
                .env("TEMP", &private_temp.0)
                .env("TMP", &private_temp.0)
                .spawn()
                .unwrap();
            let deadline = Instant::now() + Duration::from_secs(10);
            while !root.0.join("child-ready").exists() {
                assert!(Instant::now() < deadline);
                std::thread::sleep(Duration::from_millis(10));
            }
            std::thread::sleep(Duration::from_millis(150));
            assert!(!root.0.join("child-entered").exists());
            Ok(child)
        })
        .unwrap();
        assert!(child.wait().unwrap().success());
        assert!(root.0.join("child-entered").is_file());
    }

    // The migration tests can also inspect the older layout before the first open.
    fn legacy(root: &Path, data: Option<&Path>) -> Result<Plan, Error> {
        with_lock(root, |root| Plan::snapshot_under_lock(root, data))
    }

    #[test]
    fn private_drafts_and_completed_records_follow_the_originating_branch() {
        let root = Folder::new();
        let data = Folder::new();
        fs::remove_dir_all(root.0.join(DIR)).unwrap();
        let load = || legacy(&root.0, Some(&data.0)).unwrap();
        let id = load()
            .propose(
                PlanEdit::Write {
                    element: PlanElement {
                        author: None,
                        key: "purpose".into(),
                        name: "Purpose".into(),
                        text: "Private draft".into(),
                        body: ElementBody::Purpose,
                        pictures: vec![],
                    },
                    after: None,
                },
                ProposalAuthor::Helper,
            )
            .unwrap();
        let receipt = record::line("worker", "Package", "completed", "A build", "part/a");
        let unassigned = first_drafts(
            &crate::terminal::folder(fs::canonicalize(&root.0).unwrap()),
            &data.0,
        )
        .unwrap();
        files::commit(&[record::replacement(&unassigned, &receipt).unwrap()]).unwrap();
        fs::create_dir(root.0.join(".git")).unwrap();
        let head = root.0.join(".git/HEAD");
        fs::write(&head, "ref: refs/heads/main").unwrap();
        fs::create_dir_all(root.0.join(DIR)).unwrap();
        fs::write(
            root.0.join(DIR).join("purpose.md"),
            "# Purpose\n\nFrom Git.\n",
        )
        .unwrap();
        let records = |p: &Plan| {
            p.record_page(&ReadRecord {
                project_id: None,
                before: None,
                decisions: false,
            })
            .unwrap()
            .lines
        };
        assert!(load().staged.contains(&id));
        assert!(records(&load()).contains(&receipt));
        fs::write(&head, "ref: refs/heads/topic").unwrap();
        assert!(load().staged.is_empty());
        assert!(!records(&load()).contains(&receipt));
        fs::write(&head, "ref: refs/heads/main").unwrap();
        assert!(load().staged.contains(&id));
        assert!(records(&load()).contains(&receipt));
    }

    #[test]
    fn interrupted_vision_recovers_before_a_read_and_preserves_a_later_save() {
        for outside in [false, true] {
            let root = Folder::new();
            let before = Plan::load(&root.0).unwrap();
            let path = root.0.join(DIR).join("purpose.md");
            let original = fs::read_to_string(&path).unwrap();
            let mut element = before.element("purpose").unwrap().clone();
            element.text = "Read the tide.".into();
            let edit = PlanEdit::Write {
                element,
                after: None,
            };
            // The board and Markdown have been published, the agreement and record have not.
            files::STOP_AFTER.set(Some(2));
            assert!(std::panic::catch_unwind(|| before.apply_by(&edit, "you", true)).is_err());
            assert!(
                fs::read_to_string(&path)
                    .unwrap()
                    .contains("Read the tide.")
            );
            let expected = if outside {
                "# Purpose\n\nAn editor's later save.\n"
            } else {
                &original
            };
            if outside {
                fs::write(&path, expected).unwrap();
            }
            let reopened = Plan::load(&root.0).unwrap();
            assert_eq!(fs::read_to_string(&path).unwrap(), expected);
            assert_eq!(reopened.items()[0].agreement, Agreement::Unagreed);
            assert!(!root.0.join(DIR).join("board/places.jsonl").exists());
            assert!(
                files::listed(&root.0, "record", "jsonl")
                    .unwrap()
                    .is_empty()
            );
        }
    }

    #[test]
    fn an_interrupted_first_take_restores_the_private_draft_and_its_record() {
        let root = Folder::new();
        fs::remove_dir_all(root.0.join(DIR)).unwrap();
        let data = Folder::new();
        let plan = legacy(&root.0, Some(&data.0)).unwrap();
        let id = plan
            .propose(
                PlanEdit::Write {
                    element: PlanElement {
                        author: None,
                        key: "purpose".into(),
                        name: "Purpose".into(),
                        text: "Read the tide.".into(),
                        body: ElementBody::Purpose,
                        pictures: vec![],
                    },
                    after: None,
                },
                ProposalAuthor::Helper,
            )
            .unwrap();
        assert!(!root.0.join(DIR).exists());
        let plan = legacy(&root.0, Some(&data.0)).unwrap();
        files::STOP_AFTER.set(Some(3));
        assert!(
            std::panic::catch_unwind(|| plan.take(plan.proposal(id).unwrap(), None, None)).is_err()
        );
        let recovered = legacy(&root.0, Some(&data.0)).unwrap();
        assert_eq!(recovered.rev, plan.rev);
        assert_eq!(recovered.staged, HashSet::from([id]));
        let args = ReadRecord {
            project_id: None,
            before: None,
            decisions: false,
        };
        assert_eq!(recovered.record_page(&args).unwrap().lines.len(), 1);
        recovered
            .take(recovered.proposal(id).unwrap(), None, None)
            .unwrap();
        let taken = legacy(&root.0, None).unwrap();
        assert_eq!(taken.items()[0].agreement, Agreement::Agreed);
        assert_eq!(taken.record_page(&args).unwrap().lines.len(), 2);
        assert!(
            files::listed(&first_drafts(&root.0, &data.0).unwrap(), "record", "jsonl")
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn a_published_receipt_keeps_the_whole_edit_on_reopen() {
        let root = Folder::new();
        let before = Plan::load(&root.0).unwrap();
        let mut element = before.element("purpose").unwrap().clone();
        element.text = "Read the tide.".into();
        files::STOP_AFTER.set(Some(4));
        let edit = PlanEdit::Write {
            element,
            after: None,
        };
        assert!(std::panic::catch_unwind(|| before.apply_by(&edit, "you", true)).is_err());
        let reopened = Plan::load(&root.0).unwrap();
        assert_eq!(reopened.element("purpose").unwrap().text, "Read the tide.");
        assert_eq!(reopened.items()[0].agreement, Agreement::Agreed);
        assert_eq!(files::listed(&root.0, "record", "jsonl").unwrap().len(), 1);
        assert!(!root.0.join(DIR).join(".pending-edit.json").exists());
    }

    #[test]
    fn an_unwritable_last_file_leaves_the_first_file_in_place() {
        let root = Folder::new();
        let first = root.0.join(DIR).join("purpose.md");
        let original = fs::read_to_string(&first).unwrap();
        #[cfg(unix)]
        let inode = std::os::unix::fs::MetadataExt::ino(&fs::metadata(&first).unwrap());
        // Its parent is a regular file. The second replacement cannot be staged.
        let bad = root.0.join(DIR).join("purpose.md/receipt");
        let result = files::commit(&[
            files::Replacement {
                path: first.clone(),
                before: Some(original.clone()),
                after: Some("Changed".into()),
            },
            files::Replacement {
                path: bad,
                before: None,
                after: Some("record".into()),
            },
        ]);
        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&first).unwrap(), original);
        #[cfg(unix)]
        assert_eq!(
            std::os::unix::fs::MetadataExt::ino(&fs::metadata(first).unwrap()),
            inode
        );
    }

    #[test]
    fn removing_an_element_does_not_give_its_old_agreement_to_a_new_one() {
        let root = Folder::new();
        let before = Plan::load(&root.0).unwrap();
        let element = before.element("purpose").unwrap().clone();
        before.seal("purpose").unwrap();
        Plan::load(&root.0)
            .unwrap()
            .apply(&PlanEdit::Remove {
                at: "purpose".into(),
            })
            .unwrap();
        Plan::load(&root.0)
            .unwrap()
            .apply(&PlanEdit::Write {
                element,
                after: None,
            })
            .unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().items()[0].agreement,
            Agreement::Unagreed
        );
    }

    #[test]
    fn a_damaged_board_identifies_the_file_and_the_line_and_can_be_read_after_repair() {
        let root = Folder::new();
        let folder = root.0.join(DIR).join("board");
        fs::create_dir(&folder).unwrap();
        let file = folder.join("places.jsonl");
        let good = r#"{"key":"purpose","x":10,"y":20}"#;
        fs::write(&file, format!("{good}\n{{")).unwrap();
        let err = Plan::load(&root.0).err().unwrap();
        assert!(err.message.contains("board/places.jsonl line 2"), "{err}");
        assert_eq!(fs::read_to_string(&file).unwrap(), format!("{good}\n{{"));
        fs::write(file, good).unwrap();
        assert_eq!(Plan::load(&root.0).unwrap().board.items["purpose"].x, 10);
    }

    #[test]
    fn exiting_between_files_recovers_the_board_and_removes_its_staging_files() {
        const ROOT: &str = "TASKTAP_TEST_EXIT_IN_PLAN_EDIT";
        if let Some(root) = std::env::var_os(ROOT) {
            let plan = Plan::load(Path::new(&root)).unwrap();
            files::STOP_AFTER.set(Some(2));
            let edit = PlanEdit::Write {
                element: PlanElement {
                    text: "Read the tide.".into(),
                    ..plan.element("purpose").unwrap().clone()
                },
                after: None,
            };
            plan.apply_by(&edit, "you", true).unwrap();
            panic!("the child completed the edit");
        }
        let root = Folder::new();
        let test = "plan::review_tests::exiting_between_files_recovers_the_board_and_removes_its_staging_files";
        let status = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", test])
            .env(ROOT, &root.0)
            .status()
            .unwrap();
        assert_eq!(status.code(), Some(57));
        let plan = Plan::load(&root.0).unwrap();
        assert_eq!(plan.element("purpose").unwrap().text, "Keep time.");
        for dir in ["", "board", "record"] {
            for entry in fs::read_dir(root.0.join(DIR).join(dir)).unwrap() {
                assert!(
                    !entry
                        .unwrap()
                        .file_name()
                        .to_string_lossy()
                        .ends_with(".tmp")
                );
            }
        }
    }

    #[test]
    fn a_refused_standalone_pin_keeps_its_image_out_of_the_project_until_retry() {
        let root = Folder::new();
        fs::write(
            root.0.join(DIR).join("parts.md"),
            "# Parts\n\n## Clock\nKey: part/clock\n\nRead the hours.\n",
        )
        .unwrap();
        let picture = root.0.join("dial.svg");
        fs::write(&picture, "<svg/>").unwrap();
        let pin = || {
            locked(&root.0, |plan| {
                plan.pin_at(
                    PinAt {
                        at: "part/clock".into(),
                        says: "The dial.".into(),
                        file: Some(picture.to_string_lossy().into_owned()),
                        words: String::new(),
                        if_rev: plan.rev,
                    },
                    ProposalAuthor::Agent {
                        agent: "external".into(),
                    },
                )
            })
        };
        files::FULL_RECORD.set(true);
        let first = pin();
        files::FULL_RECORD.set(false);
        assert!(first.is_err());
        let public = root.0.join(DIR).join("board/files");
        assert!(!public.exists() || fs::read_dir(&public).unwrap().next().is_none());
        pin().unwrap();
        let file = fs::read_dir(public)
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        assert_eq!(fs::read(file).unwrap(), b"<svg/>");
    }

    #[test]
    fn a_full_disk_on_the_receipt_keeps_the_old_revision_and_can_be_retried() {
        let root = Folder::new();
        let plan = Plan::load(&root.0).unwrap();
        let edit = PlanEdit::Write {
            element: PlanElement {
                text: "Read the tide.".into(),
                ..plan.element("purpose").unwrap().clone()
            },
            after: None,
        };
        files::FULL_RECORD.set(true);
        let refused = plan.apply_by(&edit, "you", true);
        files::FULL_RECORD.set(false);
        assert!(refused.is_err());
        assert_eq!(Plan::load(&root.0).unwrap().rev, plan.rev);
        assert!(
            files::listed(&root.0, "record", "jsonl")
                .unwrap()
                .is_empty()
        );
        plan.apply_by(&edit, "you", true).unwrap();
        assert_eq!(files::listed(&root.0, "record", "jsonl").unwrap().len(), 1);
    }

    #[test]
    fn a_person_and_two_agents_share_one_revision_and_each_credited_edit_survives() {
        let root = Folder::new();
        let initial = Plan::load(&root.0).unwrap();
        let barrier = std::sync::Barrier::new(3);
        std::thread::scope(|scope| {
            let mut writers = Vec::new();
            for who in ["you", "claude", "codex"] {
                let barrier = &barrier;
                let root = &root.0;
                let rev = initial.rev;
                writers.push(scope.spawn(move || {
                    let edit = PlanEdit::Write {
                        element: PlanElement {
                            author: None,
                            key: format!("part/{who}"),
                            name: who.into(),
                            text: "Read the hour.".into(),
                            body: ElementBody::Part,
                            pictures: vec![],
                        },
                        after: None,
                    };
                    barrier.wait();
                    let first = locked(root, |plan| {
                        plan.check(Some(rev))?;
                        plan.apply_by(&edit, who, false)
                    });
                    if let Err(e) = &first {
                        assert_eq!(e.code, Code::Conflict);
                        locked(root, |plan| plan.apply_by(&edit, who, false)).unwrap();
                    }
                    first.is_ok()
                }));
            }
            assert_eq!(
                writers
                    .into_iter()
                    .map(|w| w.join().unwrap())
                    .filter(|ok| *ok)
                    .count(),
                1
            );
        });
        let plan = Plan::load(&root.0).unwrap();
        let rows = plan
            .record_page(&ReadRecord {
                project_id: None,
                before: None,
                decisions: false,
            })
            .unwrap()
            .lines;
        assert_eq!(rows.len(), 3);
        for who in ["you", "claude", "codex"] {
            let key = format!("part/{who}");
            assert!(plan.element(&key).is_ok());
            assert!(rows.iter().any(|r| r.who == who && r.place == key));
        }
    }

    #[test]
    fn a_two_pin_paste_and_cut_each_restore_as_one_board_action() {
        let root = Folder::new();
        let pins: Vec<_> = ["one", "two"]
            .into_iter()
            .map(|s| BoardItem {
                key: format!("pin/{s}"),
                part: None,
                x: 0,
                y: 0,
                pin: Some(BoardPin {
                    author: Some(PlanAuthor::Person),
                    placed_by_person: Some(true),
                    says: s.into(),
                    agent: Some("claude".into()),
                    body: PinBody::Note { words: s.into() },
                }),
            })
            .collect();
        let keys: Vec<_> = pins.iter().map(|i| i.key.clone()).collect();
        for (step, (action, adding)) in [
            (BoardAction::Paste, true),
            (BoardAction::Drop, false),
            (BoardAction::Paste, true),
            (BoardAction::Cut, false),
            (BoardAction::Drop, true),
            (BoardAction::Cut, false),
        ]
        .into_iter()
        .enumerate()
        {
            let plan = Plan::load(&root.0).unwrap();
            let put = if adding { pins.clone() } else { vec![] };
            let remove = if adding { vec![] } else { keys.clone() };
            if step == 3 {
                files::STOP_AFTER.set(Some(2));
                assert!(
                    std::panic::catch_unwind(|| plan.edit_board_plan(
                        Some(action),
                        put.clone(),
                        remove.clone(),
                        vec![],
                        &[]
                    ))
                    .is_err()
                );
                let recovered = Plan::load(&root.0).unwrap();
                assert_eq!(recovered.board.items, plan.board.items);
            }
            plan.edit_board_plan(Some(action), put, remove, vec![], &[])
                .unwrap();
            let reopened = Plan::load(&root.0).unwrap();
            assert!(
                pins.iter()
                    .all(|p| reopened.board.items.get(&p.key) == adding.then_some(p))
            );
            let rows = reopened
                .record_page(&ReadRecord {
                    project_id: None,
                    before: None,
                    decisions: false,
                })
                .unwrap()
                .lines;
            assert_eq!(rows.len(), step + 1);
            assert!(rows.iter().all(|r| r.who == "you"
                && r.thing.contains("from claude")
                && r.thing.contains("and 1 more")));
        }
    }

    #[test]
    fn a_reworded_proposal_survives_a_stale_amend_or_leave() {
        for leave in [false, true] {
            let root = Folder::new();
            let plan = legacy(&root.0, None).unwrap();
            let edit = PlanEdit::Write {
                element: plan.element("purpose").unwrap().clone(),
                after: None,
            };
            let id = plan.propose(edit, ProposalAuthor::Helper).unwrap();
            let seen = legacy(&root.0, None).unwrap();
            let path = seen.proposal_path(id).unwrap();
            let other = fs::read_to_string(&path)
                .unwrap()
                .replace("Keep time.", "Outside change.");
            fs::write(&path, &other).unwrap();
            let result = if leave {
                seen.leave_proposal(id)
            } else {
                seen.amend_proposal(id, "Purpose".into(), "My revision.".into())
            };
            assert_eq!(result.unwrap_err().code, Code::Conflict);
            assert_eq!(fs::read_to_string(path).unwrap(), other);
        }
    }

    #[test]
    fn a_board_position_that_overflows_layout_reports_the_file() {
        let root = Folder::new();
        let board = root.0.join(DIR).join("board");
        fs::create_dir(&board).unwrap();
        fs::write(
            board.join("places.jsonl"),
            r#"{"key":"purpose","x":0,"y":2147483647}"#,
        )
        .unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().board.items["purpose"].y,
            i32::MAX
        );
        fs::write(
            root.0.join(DIR).join("parts.md"),
            "## Dial\nKey: part/dial\n\nThe dial.\n",
        )
        .unwrap();
        let err = Plan::load(&root.0).err().unwrap();
        assert!(
            err.message.contains("board/places.jsonl") && err.message.contains("purpose"),
            "{err}"
        );
    }

    #[test]
    fn agreeing_preserves_another_editors_seal() {
        let root = Folder::new();
        let before = Plan::load(&root.0).unwrap();
        let path = root.0.join(DIR).join("agreements.json");
        let saved = r#"{"part/dial":"another seal"}"#;
        fs::write(&path, saved).unwrap();
        assert_eq!(before.seal("purpose").unwrap_err().code, Code::Conflict);
        assert_eq!(fs::read_to_string(path).unwrap(), saved);
    }

    #[test]
    fn saving_vision_with_a_new_picture_seals_the_picture_seen() {
        let root = Folder::new();
        fs::write(root.0.join("dial.svg"), "<svg/>").unwrap();
        let before = Plan::load(&root.0).unwrap();
        let mut element = before.element("purpose").unwrap().clone();
        element.pictures.push(PlanPicture {
            file: "dial.svg".into(),
            sentence: "A dial.".into(),
            view: None,
        });
        before
            .apply_by(
                &PlanEdit::Write {
                    element,
                    after: None,
                },
                "you",
                true,
            )
            .unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().items()[0].agreement,
            Agreement::Agreed
        );
        fs::write(root.0.join("dial.svg"), "<svg>later</svg>").unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().items()[0].agreement,
            Agreement::Changed
        );
    }
    #[test]
    fn taking_a_large_first_draft_copies_each_accepted_block_a_bounded_number_of_times() {
        let root = Folder::new();
        let dir = root.0.join(DIR).join("proposals");
        fs::create_dir_all(&dir).unwrap();
        for n in 0..60 {
            let key = format!("part/dial-{n}");
            let proposal = PlanProposal {
                id: ProposalId::mint(),
                author: ProposalAuthor::Agent {
                    agent: "codex".into(),
                },
                edit: PlanEdit::Write {
                    element: PlanElement {
                        author: None,
                        key: key.clone(),
                        name: key,
                        text: "A dial.".into(),
                        body: ElementBody::Part,
                        pictures: vec![],
                    },
                    after: None,
                },
            };
            fs::write(
                root.0.join(DIR).join(proposal_file(proposal.id)),
                serde_json::to_vec(&proposal).unwrap(),
            )
            .unwrap();
        }
        let plan = legacy(&root.0, None).unwrap();
        files::BLOCK_COPIES.set(0);
        plan.accept_draft(false).unwrap();
        assert!(
            files::BLOCK_COPIES.get() < 4 * 61,
            "{} block copies",
            files::BLOCK_COPIES.get()
        );
        let plan = legacy(&root.0, None).unwrap();
        assert!(plan.proposals.is_empty());
        assert_eq!(
            plan.items()
                .iter()
                .filter(|i| i.element.body == ElementBody::Part && i.agreement == Agreement::Agreed)
                .count(),
            60
        );
    }
}
