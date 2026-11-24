//! “The project's folder” and “Plan and page”. The disk snapshot is shared
//! by the command and service. Only the authenticated device handlers seal it.
mod agreement;
mod files;
mod service;
pub(crate) mod watch;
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
pub(crate) const NO_PROJECT: &str = "This command needs a project folder.";
pub(crate) const NO_ANSWER: &str = "The project question ended without an answer.";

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

pub(crate) struct Plan {
    root: PathBuf,
    docs: Vec<Doc>,
    pub proposals: Vec<PlanProposal>,
    seals: BTreeMap<String, String>,
    assets: BTreeMap<String, Option<String>>,
    hashes: BTreeMap<String, String>,
    pub rev: Rev,
}

impl Plan {
    pub fn load(root: &Path) -> Result<Self, Error> {
        if !root.is_dir() {
            return Err(files::read_err("project folder is missing"));
        }
        let mut names = vec!["purpose.md".into(), "parts.md".into()];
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
            let path = files::path(root, &format!("{DIR}/{file}"))?;
            let Some(raw) = files::optional(&path)? else {
                continue;
            };
            contents.push((file.clone(), agreement::digest(raw.as_bytes())));
            let doc = Doc::parse(file, &raw)?;
            for block in &doc.blocks {
                let e = &block.element;
                if !keys.insert(e.key.clone()) {
                    return Err(files::read_err(format!("duplicate key {}", e.key)));
                }
                for p in &e.pictures {
                    if !assets.contains_key(&p.file) {
                        assets.insert(p.file.clone(), agreement::asset(root, &p.file)?);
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
        for file in files::listed(root, "proposals", "json")? {
            let raw =
                fs::read(files::path(root, &format!("{DIR}/{file}"))?).map_err(files::read_err)?;
            let p: PlanProposal = serde_json::from_slice(&raw).map_err(files::read_err)?;
            if file != proposal_file(p.id) {
                return Err(files::read_err(format!("proposal ID differs in {file}")));
            }
            for picture in edit_pictures(&p.edit) {
                if !assets.contains_key(&picture.file) {
                    assets.insert(picture.file.clone(), agreement::asset(root, &picture.file)?);
                }
            }
            proposals.push(p);
        }
        let seals = files::optional(&files::path(root, &format!("{DIR}/agreements.json"))?)?
            .map(|s| serde_json::from_str(&s))
            .transpose()
            .map_err(files::read_err)?
            .unwrap_or_default();
        let bytes = serde_json::to_vec(&(&contents, &assets, &proposals, &seals))
            .map_err(files::read_err)?;
        let hash = agreement::digest(&bytes);
        // Thirteen hex digits fit every window's JSON integer. A content
        // revision survives a restart and changes on a branch checkout.
        let rev = Rev::new(u64::from_str_radix(&hash[..13], 16).unwrap()).unwrap();
        Ok(Self {
            root: root.into(),
            docs,
            proposals,
            seals,
            assets,
            hashes,
            rev,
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
    pub fn markdown(&self) -> String {
        let mut sections: Vec<_> = self
            .docs
            .iter()
            .map(|d| d.raw().trim_end_matches(['\r', '\n']).to_owned())
            .collect();
        for p in &self.proposals {
            sections.push(format!(
                "## Proposal {}\n\n{}",
                p.id.uuid(),
                serde_json::to_string_pretty(p).unwrap()
            ));
        }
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
    fn prepare(&self, edit: &PlanEdit) -> Result<(Doc, String), Error> {
        let (key, mut element, after) = match edit {
            PlanEdit::Write { element, after } => {
                (&element.key, Some(element.clone()), after.as_deref())
            }
            PlanEdit::Picture { at, picture } => {
                let mut e = self.element(at)?.clone();
                let slot = e.pictures.iter_mut().find(|p| same_picture(p, picture));
                if let Some(slot) = slot {
                    *slot = picture.clone();
                } else {
                    e.pictures.push(picture.clone());
                }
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
        let (file, title) = match old {
            Some(d) => (d.file.clone(), String::new()),
            None => files::location(element.as_ref().unwrap())?,
        };
        let mut doc = old
            .or_else(|| self.docs.iter().find(|d| d.file == file))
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
        if let Some(ref mut e) = element {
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
                let parent = self.element(owner)?;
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
                if agreement::asset(&self.root, &p.file)?.is_none() {
                    return Err(invalid(format!(
                        "Cannot read picture {}: file is missing",
                        p.file
                    )));
                }
            }
            let raw = files::render(e);
            let check = Doc::parse(file.clone(), &raw)?;
            if check.blocks.len() != 1 || check.blocks[0].element != *e {
                return Err(invalid(
                    "The element cannot be represented in its plan file.",
                ));
            }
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
        Ok((doc, key.clone()))
    }
    fn apply(&self, edit: &PlanEdit) -> Result<String, Error> {
        let (doc, key) = self.prepare(edit)?;
        let dest = self.document(&doc.file)?;
        if doc.blocks.is_empty() && doc.head.is_empty() {
            fs::remove_file(dest).map_err(files::write_err)?;
        } else {
            files::atomic(&dest, doc.raw().as_bytes())?;
        }
        Ok(key)
    }
    pub fn propose(&self, edit: PlanEdit, author: ProposalAuthor) -> Result<ProposalId, Error> {
        self.prepare(&edit)?;
        let id = ProposalId::mint();
        self.json(&proposal_file(id), &PlanProposal { id, edit, author })?;
        Ok(id)
    }
    fn json(&self, file: &str, value: &impl serde::Serialize) -> Result<(), Error> {
        let mut raw = serde_json::to_vec_pretty(value).map_err(files::write_err)?;
        raw.push(b'\n');
        files::atomic(&self.document(file)?, &raw)
    }
    fn seal(&mut self, key: &str) -> Result<(), Error> {
        let e = self.element(key)?;
        for p in &e.pictures {
            if self.assets.get(&p.file).is_none_or(Option::is_none) {
                return Err(invalid(format!(
                    "Cannot read picture {}: file is missing",
                    p.file
                )));
            }
        }
        self.seals.insert(key.into(), self.hashes[key].clone());
        self.json("agreements.json", &self.seals)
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
            lines.push(p.to_owned());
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
    invalid(format!("The plan has no element named {name}."))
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
    let root = fs::canonicalize(root).map_err(files::read_err)?;
    let name = agreement::digest(root.as_os_str().as_encoded_bytes());
    let lock = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .open(std::env::temp_dir().join(format!("tasktap-plan-{name}.lock")))
        .map_err(files::write_err)?;
    lock.lock().map_err(files::write_err)?;
    f(Plan::load(&root)?)
}

pub(crate) fn pin(
    plan: &Plan,
    at: String,
    prompt: String,
    answers: Vec<String>,
) -> Result<String, Error> {
    nonblank("question", &prompt)?;
    for answer in &answers {
        nonblank("answer", answer)?;
    }
    let key = format!("open/{}", ProposalId::mint().uuid());
    plan.apply(&PlanEdit::Write {
        element: PlanElement {
            key: key.clone(),
            name: prompt,
            text: String::new(),
            body: ElementBody::Question { at, answers },
            pictures: vec![],
        },
        after: None,
    })?;
    Ok(key)
}

pub(crate) fn place(
    plan: &Plan,
    source: &Path,
    args: &PlacePicture,
    author: Option<ProposalAuthor>,
) -> Result<PlacedPicture, Error> {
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
    let data = fs::read(source).map_err(failed)?;
    let hash = agreement::digest(&data);
    let file = format!("{DIR}/scratch/{hash}/{name}");
    let picture = PlanPicture {
        file,
        sentence: args.sentence.trim().into(),
    };
    let previous = plan
        .proposals
        .iter()
        .rev()
        .filter_map(|p| match &p.edit {
            PlanEdit::Picture { at, picture } if at == &args.at => Some(picture),
            _ => None,
        })
        .chain(&e.pictures)
        .find(|p| same_picture(p, &picture));
    if let Some(p) = previous
        && p.sentence.trim() == picture.sentence
        && plan.assets[&p.file].as_deref() != Some(hash.as_str())
    {
        return Err(invalid(
            "The picture changed. Change its sentence with --says <sentence>.",
        ));
    }
    let dest = files::path(&plan.root, &picture.file)?;
    if agreement::asset(&plan.root, &picture.file)?.as_deref() != Some(&hash) {
        files::atomic(&dest, &data)?;
    }
    let edit = PlanEdit::Picture {
        at: args.at.clone(),
        picture: picture.clone(),
    };
    let proposal = match author {
        Some(author) => match plan
            .proposals
            .iter()
            .find(|p| p.author == author && p.edit == edit)
        {
            Some(p) => Some(p.id),
            None => Some(plan.propose(edit, author)?),
        },
        None => {
            plan.apply(&edit)?;
            None
        }
    };
    Ok(PlacedPicture {
        at: args.at.clone(),
        picture,
        terminal: args.terminal,
        proposal,
    })
}

pub(crate) fn read_error(e: io::Error) -> Error {
    files::read_err(e)
}

// A question without a live session remains a portable pin. Its body takes
// the person's answer and removing the pin withdraws it.
pub(crate) fn wait_for_pin(root: &Path, key: &str) -> Result<String, Error> {
    use notify::Watcher;
    let (changed, events) = std::sync::mpsc::sync_channel(1);
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if !matches!(
            event,
            Ok(notify::Event {
                kind: notify::EventKind::Access(_),
                ..
            })
        ) {
            let _ = changed.try_send(());
        }
    })
    .map_err(files::read_err)?;
    watcher
        .watch(
            &files::path(root, ".tasktap")?,
            notify::RecursiveMode::Recursive,
        )
        .map_err(files::read_err)?;
    loop {
        let plan = Plan::load(root)?;
        let e = plan
            .element(key)
            .map_err(|_| Error::new(Code::Gone, NO_ANSWER))?;
        if !e.text.is_empty() {
            return Ok(e.text.clone());
        }
        events.recv().map_err(files::read_err)?;
    }
}
