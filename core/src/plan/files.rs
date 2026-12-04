//! The Markdown in “The project's folder”. Keep the original blocks so a
//! change to one element leaves its neighbours, including their whitespace, alone.

use super::*;
use std::fmt::Write as _;
use std::io::{self, Write};

pub(super) const DIR: &str = ".align52/project";

pub(super) fn read_err(e: impl std::fmt::Display) -> Error {
    Error::diagnostic(
        "Align52 could not read the project plan. Read the plan again.",
        e,
    )
}
pub(super) fn damaged(file: &str, e: impl std::fmt::Display) -> Error {
    Error::diagnostic(format!("Correct {file} and read the plan again."), e)
}
pub(super) fn write_err(e: impl std::fmt::Display) -> Error {
    Error::diagnostic(
        "Align52 could not save the project plan. Check the project folder and try again.",
        e,
    )
}

pub(crate) fn valid_relative(rel: &str) -> Result<(), Error> {
    if rel.is_empty()
        || rel.contains(['\\', '\0'])
        || rel
            .split('/')
            .any(|p| p.is_empty() || p == "." || p == ".." || p.contains(':'))
    {
        return Err(invalid(format!("Invalid project path {rel}.")));
    }
    Ok(())
}

// A plan file can name a project file. No file it names can take an operation
// through a link outside the project (including a link in a parent directory).
pub(crate) fn path(root: &Path, rel: &str) -> Result<PathBuf, Error> {
    valid_relative(rel)?;
    let mut path = root.to_path_buf();
    for part in rel.split('/') {
        path.push(part);
        match path.symlink_metadata() {
            Ok(m) if m.is_symlink() => {
                return Err(invalid(format!("{rel} goes through a symbolic link.")));
            }
            Ok(_) => (),
            Err(e) if e.kind() == io::ErrorKind::NotFound => break,
            Err(e) => return Err(read_err(e)),
        }
    }
    Ok(root.join(rel))
}

pub(super) fn document(root: &Path, file: &str) -> Result<Option<String>, Error> {
    optional(&path(root, &format!("{DIR}/{file}"))?)
}

pub(crate) fn optional(path: &Path) -> Result<Option<String>, Error> {
    match fs::metadata(path) {
        Ok(m) if !m.is_file() => Err(read_err(format!("{} is not a file", path.display()))),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(read_err(e)),
        _ => fs::read_to_string(path)
            .map(Some)
            .map_err(|e| read_err(format!("{}: {e}", path.display()))),
    }
}

// Prepare every new file before publishing the first one. A full disk while
// writing the last pin or receipt then leaves all the old files in place.
struct Prepared(PathBuf, std::cell::Cell<bool>);

#[derive(Clone, Copy)]
pub(super) enum Publication<'a> {
    Files,
    PlanEdit(&'a str),
    Receipts { project_record: &'a Path },
}

impl Prepared {
    fn new(path: &Path, bytes: &[u8], publication: Publication) -> Result<Self, Error> {
        let parent = path.parent().ok_or_else(|| write_err("missing folder"))?;
        if matches!(publication, Publication::Receipts { project_record } if parent == project_record)
        {
            // “The project's folder”: the portable Record can create its own
            // directory only while its plan still exists, even during a deletion.
            if let Err(e) = fs::create_dir(parent)
                && e.kind() != io::ErrorKind::AlreadyExists
            {
                return Err(write_err(e));
            }
            sync_parent(parent)?;
        } else {
            directories(parent)?;
        }
        let tmp = match publication {
            Publication::PlanEdit(receipt) => staged_name(path, receipt),
            _ => parent.join(format!(".align52-{}.tmp", BoardId::mint().uuid())),
        };
        let mut file = fs::File::create_new(&tmp).map_err(write_err)?;
        let prepared = Self(tmp, std::cell::Cell::new(true));
        #[cfg(test)]
        if FULL_RECORD.get() && parent.ends_with("record") {
            return Err(write_err(io::Error::from(io::ErrorKind::StorageFull)));
        }
        file.write_all(bytes).map_err(write_err)?;
        if let Ok(meta) = fs::metadata(path) {
            file.set_permissions(meta.permissions())
                .map_err(write_err)?;
        }
        file.sync_all().map_err(write_err)?;
        Ok(prepared)
    }

    fn publish(&self, path: &Path) -> Result<(), Error> {
        fs::rename(&self.0, path).map_err(write_err)?;
        sync_parent(path)
    }
}

// Sync the directory entry as well as the file it names. Windows does not
// expose a flushable directory handle through std.
pub(super) fn sync_parent(path: &Path) -> Result<(), Error> {
    #[cfg(unix)]
    fs::File::open(
        path.parent()
            .ok_or_else(|| write_err("missing parent directory"))?,
    )
    .and_then(|dir| dir.sync_all())
    .map_err(write_err)?;
    #[cfg(not(unix))]
    let _ = path;
    Ok(())
}

pub(super) fn remove_synced(path: &Path) -> Result<(), Error> {
    fs::remove_file(path).map_err(write_err)?;
    sync_parent(path)
}

// Publish a new name only if it is still absent. An editor creating the file
// during preparation wins even when it ignores Align52's project lock.
pub(super) fn directories(path: &Path) -> Result<(), Error> {
    if path.is_dir() {
        return Ok(());
    }
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        directories(parent)?;
    }
    match fs::create_dir(path) {
        Ok(()) => sync_parent(path),
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists && path.is_dir() => Ok(()),
        Err(e) => Err(write_err(e)),
    }
}

fn link_new(from: &Path, to: &Path) -> Result<(), Error> {
    fs::hard_link(from, to).map_err(|e| {
        if e.kind() == io::ErrorKind::AlreadyExists {
            conflict()
        } else {
            write_err(e)
        }
    })?;
    sync_parent(to)
}

#[cfg(any(target_os = "macos", target_os = "linux"))]
fn exchanged(saved: &Path, path: &Path) -> Result<bool, Error> {
    match crate::sys::exchange(saved, path) {
        Ok(()) => Ok(true),
        Err(e)
            if e.kind() == io::ErrorKind::Unsupported
                || e.raw_os_error().is_some_and(|c| {
                    c == libc::ENOSYS || c == libc::EINVAL || c == libc::EOPNOTSUPP
                }) =>
        {
            Ok(false)
        }
        Err(e) => Err(write_err(e)),
    }
}

pub(super) fn restore_displaced(saved: &Path, edit: &Replacement) -> Result<(), Error> {
    if !saved.exists() {
        return Ok(());
    }
    let recovery = edit
        .path
        .with_file_name(format!(".align52-recovered-{}", BoardId::mint().uuid()));
    // Keep a second outside save too, should an editor replace the name again
    // while its first save is being restored.
    fs::hard_link(saved, &recovery).map_err(write_err)?;
    sync_parent(&recovery)?;
    if !edit.path.exists() {
        link_new(saved, &edit.path)?;
    } else if optional(&edit.path).ok().flatten() == edit.after {
        #[cfg(any(target_os = "macos", target_os = "linux"))]
        {
            if !exchanged(saved, &edit.path)? {
                return Err(Error::new(
                    Code::Failed,
                    format!("Recover the outside edit from {}.", recovery.display()),
                ));
            }
            if fs::read(saved).ok().as_deref() != edit.after.as_deref().map(str::as_bytes) {
                fs::rename(saved, recovery.with_extension("later")).map_err(write_err)?;
            }
        }
        #[cfg(not(any(target_os = "macos", target_os = "linux")))]
        {
            return Err(Error::new(
                Code::Failed,
                format!(
                    "The file changed again. Recover the outside edit from {}.",
                    recovery.display()
                ),
            ));
        }
    } else {
        return Err(Error::new(
            Code::Failed,
            format!(
                "The file changed again. Recover the outside edit from {}.",
                recovery.display()
            ),
        ));
    }
    remove_synced(&recovery)
}

fn publish_checked(
    edit: &Replacement,
    staged: Option<&Prepared>,
    publication: Publication,
) -> Result<(), Error> {
    if edit.before.is_none() {
        return link_new(&staged.ok_or_else(conflict)?.0, &edit.path);
    }
    #[cfg(any(target_os = "macos", target_os = "linux"))]
    if let Some(file) = staged
        && exchanged(&file.0, &edit.path)?
    {
        // The staged name now holds the actual displaced inode. Retain it on
        // an I/O error until journal recovery can identify its contents.
        file.1.set(false);
        if fs::read(&file.0).map_err(read_err)?.as_slice()
            != edit.before.as_deref().unwrap().as_bytes()
        {
            restore_displaced(&file.0, edit)?;
            file.1.set(true);
            return Err(conflict());
        }
        sync_parent(&edit.path)?;
        file.1.set(true);
        return Ok(());
    }
    // Removing a file (and replacing one without exchange support) first
    // captures the actual name. No unchecked unlink can erase an editor's save.
    let saved = match publication {
        Publication::PlanEdit(id) => staged_name(&edit.path, id).with_extension("previous"),
        _ => edit
            .path
            .with_file_name(format!(".align52-{}.previous", BoardId::mint().uuid())),
    };
    fs::rename(&edit.path, &saved).map_err(write_err)?;
    if fs::read(&saved).map_err(read_err)?.as_slice() != edit.before.as_deref().unwrap().as_bytes()
    {
        restore_displaced(&saved, edit)?;
        remove_synced(&saved)?;
        return Err(conflict());
    }
    if let Some(file) = staged
        && let Err(e) = link_new(&file.0, &edit.path)
    {
        restore_displaced(&saved, edit)?;
        remove_synced(&saved)?;
        return Err(e);
    }
    remove_synced(&saved)
}

impl Drop for Prepared {
    fn drop(&mut self) {
        if self.1.get() {
            let _ = fs::remove_file(&self.0);
        }
    }
}

pub(crate) fn atomic(path: &Path, bytes: &[u8]) -> Result<(), Error> {
    Prepared::new(path, bytes, Publication::Files)?.publish(path)
}

/// A Take can touch a Markdown file, a seal and a proposal. On a failed
/// write, restore the files already changed, provided the editor has not
/// changed them again in the meantime.
#[derive(serde::Serialize, serde::Deserialize)]
pub(crate) struct Replacement {
    pub path: PathBuf,
    pub before: Option<String>,
    pub after: Option<String>,
}
#[cfg(test)]
std::thread_local! {
    pub(super) static STOP_AFTER: std::cell::Cell<Option<usize>> = const { std::cell::Cell::new(None) };
    pub(super) static FULL_RECORD: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

// A journal identifies only the staging files belonging to that action.
pub(super) fn staged_name(path: &Path, receipt: &str) -> PathBuf {
    let name = path.file_name().unwrap().as_encoded_bytes();
    let id = agreement::digest(receipt.as_bytes());
    path.with_file_name(format!(".align52-{id}-{}.tmp", agreement::digest(name)))
}

pub(crate) fn commit(edits: &[Replacement]) -> Result<(), Error> {
    commit_for(edits, Publication::Files)
}

pub(super) fn commit_for(edits: &[Replacement], publication: Publication) -> Result<(), Error> {
    let mut prepared = Vec::new();
    for edit in edits {
        if optional(&edit.path)? != edit.before {
            return Err(conflict());
        }
        if edit.before != edit.after {
            let file = edit
                .after
                .as_ref()
                .map(|s| Prepared::new(&edit.path, s.as_bytes(), publication))
                .transpose()?;
            prepared.push((edit, file));
        }
    }
    for (i, (edit, file)) in prepared.iter().enumerate() {
        let result = (|| {
            if optional(&edit.path)? != edit.before {
                return Err(conflict());
            }
            publish_checked(edit, file.as_ref(), publication)
        })();
        #[cfg(test)]
        if result.is_ok() && STOP_AFTER.get() == Some(i + 1) {
            STOP_AFTER.set(None);
            if std::env::var_os("ALIGN52_TEST_EXIT_IN_PLAN_EDIT").is_some() {
                std::process::exit(57);
            }
            panic!("stop after publishing a file");
        }
        if let Err(error) = result {
            for (prev, _) in prepared[..i].iter().rev() {
                if optional(&prev.path)? == prev.after {
                    let undo = Replacement {
                        path: prev.path.clone(),
                        before: prev.after.clone(),
                        after: prev.before.clone(),
                    };
                    let file = undo
                        .after
                        .as_ref()
                        .map(|s| Prepared::new(&undo.path, s.as_bytes(), Publication::Files))
                        .transpose()?;
                    publish_checked(&undo, file.as_ref(), Publication::Files)?;
                }
            }
            return Err(error);
        }
    }
    Ok(())
}
/// A video can be larger than memory. Hash exactly the bytes staged, then
/// publish by rename only after its caption has passed “Plan and page”.
pub(super) struct Staged {
    path: PathBuf,
    pub digest: String,
}
impl Staged {
    pub fn copy(source: &Path, dir: &Path) -> io::Result<Self> {
        use sha2::{Digest, Sha256};
        use std::io::Read;
        let mut source = fs::File::open(source)?;
        let path = dir.join(format!(".align52-{}.tmp", BoardId::mint().uuid()));
        let mut file = fs::File::create_new(&path)?;
        let mut staged = Self {
            path,
            digest: String::new(),
        };
        let mut hash = Sha256::new();
        let mut buf = [0u8; 65536];
        loop {
            let n = source.read(&mut buf)?;
            if n == 0 {
                break;
            }
            file.write_all(&buf[..n])?;
            hash.update(&buf[..n]);
        }
        file.sync_all()?;
        staged.digest = agreement::hex(&hash.finalize());
        Ok(staged)
    }
    pub fn keep(&self, to: &Path) -> Result<(), Error> {
        directories(to.parent().expect("picture has a parent"))?;
        match link_new(&self.path, to) {
            Err(e)
                if e.code == Code::Conflict
                    && agreement::file_digest(to).ok().as_ref() == Some(&self.digest) =>
            {
                Ok(())
            }
            other => other,
        }
    }
}
impl Drop for Staged {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

// “An unknown kind still shows”. Future document families have the same home as
// flow and states. Assets, receipts and private bookkeeping are never plan cards.
pub(super) fn other_documents(root: &Path) -> Result<Vec<String>, Error> {
    let base = path(root, DIR)?;
    let reserved = [
        "flow",
        "states",
        "components",
        "proofs",
        "groups",
        "choices",
        "look",
        "packages",
        "scratch",
        "board",
        "record",
        "proposals",
        "history",
        "transactions",
        "media",
        "vision",
    ];
    let mut names = Vec::new();
    let mut folders = vec![base.clone()];
    while let Some(folder) = folders.pop() {
        let entries = match fs::read_dir(&folder) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => continue,
            Err(e) => return Err(read_err(e)),
        };
        for entry in entries {
            let entry = entry.map_err(read_err)?;
            let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
                continue;
            };
            if name.starts_with('.') || (folder == base && reserved.contains(&name.as_str())) {
                continue;
            }
            let kind = entry.file_type().map_err(read_err)?;
            let path = entry.path();
            if kind.is_dir() {
                folders.push(path);
            } else if kind.is_file()
                && name.ends_with(".md")
                && !(folder == base
                    && matches!(
                        name.as_str(),
                        "purpose.md"
                            | "vision.md"
                            | "parts.md"
                            | "open.md"
                            | "decided.md"
                            | "assumed.md"
                    ))
            {
                names.push(
                    path.strip_prefix(&base)
                        .expect("beneath the plan folder")
                        .components()
                        .map(|c| c.as_os_str().to_string_lossy())
                        .collect::<Vec<_>>()
                        .join("/"),
                );
            }
        }
    }
    names.sort();
    Ok(names)
}

pub(super) fn listed(root: &Path, dir: &str, ext: &str) -> Result<Vec<String>, Error> {
    let folder = path(root, &format!("{DIR}/{dir}"))?;
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(read_err(e)),
    };
    let mut paths = vec![];
    for entry in entries {
        let entry = entry.map_err(read_err)?;
        if entry.path().extension().and_then(|v| v.to_str()) == Some(ext) {
            let name = entry
                .file_name()
                .into_string()
                .map_err(|_| read_err("non-text filename"))?;
            // macOS puts AppleDouble metadata beside a copied document on some volumes.
            if !name.starts_with("._") {
                paths.push(format!("{dir}/{name}"));
            }
        }
    }
    paths.sort();
    Ok(paths)
}

#[cfg(test)]
std::thread_local! { pub(super) static BLOCK_COPIES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) }; }
#[cfg_attr(not(test), derive(Clone))]
pub(super) struct Block {
    pub element: PlanElement,
    pub raw: String,
}
#[cfg(test)]
impl Clone for Block {
    fn clone(&self) -> Self {
        BLOCK_COPIES.set(BLOCK_COPIES.get() + 1);
        Self {
            element: self.element.clone(),
            raw: self.raw.clone(),
        }
    }
}

#[derive(Clone)]
pub(super) struct Doc {
    pub file: String,
    pub head: String,
    pub blocks: Vec<Block>,
}
impl Doc {
    pub fn raw(&self) -> String {
        let mut out = self.head.clone();
        for block in &self.blocks {
            out.push_str(&block.raw);
        }
        out
    }
    pub fn parse(file: String, raw: &str) -> Result<Self, Error> {
        let mut doc = Doc {
            file,
            head: String::new(),
            blocks: vec![],
        };
        if !writes::document_kind(&doc.file) {
            let sections: Vec<_> = raw.match_indices("\n## ").map(|(i, _)| i + 1).collect();
            let mut start = if raw.starts_with("## ") || sections.is_empty() {
                0
            } else {
                sections[0]
            };
            doc.head = raw[..start].into();
            for end in sections.into_iter().chain(std::iter::once(raw.len())) {
                if end <= start {
                    continue;
                }
                let block = &raw[start..end];
                let mut lines = block.lines();
                let first = lines.next().unwrap_or("").trim_start_matches('#').trim();
                let mut key = None;
                let mut author = None;
                let mut words = Vec::new();
                let mut metadata = true;
                for line in lines {
                    if metadata && line.is_empty() {
                        metadata = false;
                        continue;
                    }
                    if metadata && let Some(value) = line.strip_prefix("Key: ") {
                        key = Some(value.to_owned());
                    } else if metadata && let Some(value) = line.strip_prefix("By: ") {
                        author = Some(parse_author(value));
                    } else {
                        words.push(line);
                    }
                }
                let key = key.unwrap_or_else(|| format!("other/{}/{}", doc.file, doc.blocks.len()));
                let name = if first.is_empty() { &doc.file } else { first };
                doc.blocks.push(Block {
                    element: PlanElement {
                        key,
                        name: name.into(),
                        text: words.join("\n").trim().into(),
                        author,
                        pictures: vec![],
                        body: ElementBody::Other,
                    },
                    raw: block.into(),
                });
                start = end;
            }
        } else if doc.file == "purpose.md" || doc.file.starts_with("packages/") {
            let element = parse_block(&doc.file, raw)?;
            doc.blocks.push(Block {
                element,
                raw: raw.into(),
            });
        } else {
            let mut sections: Vec<String> = vec![];
            for line in raw.split_inclusive('\n') {
                if line.starts_with("## ") {
                    sections.push(String::new());
                }
                match sections.last_mut() {
                    Some(section) => section.push_str(line),
                    None => doc.head.push_str(line),
                }
            }
            for raw in sections {
                let element = parse_block(&doc.file, &raw)?;
                doc.blocks.push(Block { element, raw });
            }
        }
        Ok(doc)
    }
}

/// A writer as a plan file names it (`By:`, `Run by:`).
fn author_word(author: &PlanAuthor) -> &str {
    match author {
        PlanAuthor::Person => "person",
        PlanAuthor::Helper => "helper",
        PlanAuthor::Agent { agent } => agent,
    }
}

fn parse_author(name: &str) -> PlanAuthor {
    match name {
        "person" => PlanAuthor::Person,
        "helper" => PlanAuthor::Helper,
        _ => PlanAuthor::Agent { agent: name.into() },
    }
}

fn parse_block(file: &str, raw: &str) -> Result<PlanElement, Error> {
    let normalized = raw.replace("\r\n", "\n");
    let (header, text) = normalized
        .trim_end()
        .split_once("\n\n")
        .unwrap_or((normalized.trim_end(), ""));
    let mut lines = header.lines();
    let name = lines
        .next()
        .and_then(|l| l.strip_prefix("## ").or_else(|| l.strip_prefix("# ")))
        .ok_or_else(|| read_err(format!("missing heading in {file}")))?;
    let meta: Vec<_> = lines.filter_map(|l| l.split_once(": ")).collect();
    let field = |name| {
        meta.iter()
            .find(|(k, _)| *k == name)
            .map(|(_, v)| v.to_string())
    };
    let many = |name| {
        meta.iter()
            .filter(|(k, _)| *k == name)
            .map(|(_, v)| v.to_string())
            .collect::<Vec<_>>()
    };
    let key = if file == "purpose.md" {
        "purpose".into()
    } else {
        field("Key").ok_or_else(|| read_err(format!("missing Key for {name}")))?
    };
    let mut pictures = vec![];
    for (key, entry) in &meta {
        let view = match *key {
            "Picture" => None,
            "Flow picture" => Some(DrawingView::Flow),
            "States picture" => Some(DrawingView::States),
            "Looks picture" => Some(DrawingView::Looks),
            _ => continue,
        };
        let (file, sentence) = entry
            .split_once(" | ")
            .ok_or_else(|| read_err("a picture needs a file and a sentence"))?;
        picture_fields(file, sentence)?;
        pictures.push(PlanPicture {
            view,
            file: file.into(),
            sentence: sentence.into(),
        });
    }
    let mut text = text.trim().to_owned();
    let at = field("At");
    let scoped = || {
        format!(
            "part/{}",
            file.split_once('/').unwrap().1.trim_end_matches(".md")
        )
    };
    let body = match file {
        "purpose.md" => ElementBody::Purpose,
        "vision.md" => ElementBody::Vision,
        "parts.md" => ElementBody::Part,
        "open.md" => {
            if text.is_empty() {
                text = name.to_owned();
            }
            ElementBody::Question {
                at: at.unwrap_or_else(|| "purpose".into()),
            }
        }
        "decided.md" => ElementBody::Decision {
            at,
            ground: match (field("Said"), field("Because")) {
                (Some(words), None) => Some(RuleGround::Said {
                    words,
                    thought: field("Said in")
                        .map(|s| serde_json::from_value(s.into()))
                        .transpose()
                        .map_err(read_err)?,
                    when: field("Said on")
                        .map(|s| s.parse::<u64>().ok().and_then(Time::new))
                        .map(|t| t.ok_or_else(|| read_err("Said on is a time in milliseconds")))
                        .transpose()?,
                }),
                (None, Some(evidence)) => Some(RuleGround::Because { evidence }),
                (None, None) => None,
                (Some(_), Some(_)) => {
                    return Err(read_err(format!("the rule {name} has two grounds")));
                }
            },
        },
        "assumed.md" => ElementBody::Assumption {
            at: at.ok_or_else(|| read_err(format!("the assumption {name} needs At")))?,
        },
        _ if file.starts_with("flow/") => ElementBody::Step {
            part: scoped(),
            flow: field("In"),
            ties: ties(&meta)?,
            by: field("Who"),
            with: field("With"),
        },
        _ if file.starts_with("states/") => ElementBody::State {
            part: scoped(),
            group: field("In"),
            ties: ties(&meta)?,
        },
        _ if file.starts_with("components/") => ElementBody::Component {
            part: scoped(),
            group: field("In"),
            ties: ties(&meta)?,
        },
        _ if file.starts_with("proofs/") => ElementBody::Proof {
            part: scoped(),
            run: field("Run").ok_or_else(|| read_err(format!("the proof {name} needs Run")))?,
            run_by: field("Run by").as_deref().map(parse_author),
        },
        _ if file.starts_with("groups/") => ElementBody::Group { part: scoped() },
        _ if file.starts_with("choices/") => ElementBody::Choice {
            part: scoped(),
            options: options(&meta)?,
        },
        _ if file.starts_with("look/") => ElementBody::Look {
            at,
            tokens: field("Tokens"),
        },
        _ => {
            let mut sections = BTreeMap::<&str, String>::new();
            let mut title = "";
            for line in text.lines() {
                if let Some(s) = line.strip_prefix("## ") {
                    title = s;
                } else {
                    writeln!(sections.entry(title).or_default(), "{line}").unwrap();
                }
            }
            let items = |name| {
                sections
                    .get(name)
                    .into_iter()
                    .flat_map(|s| s.trim().split("\n\n"))
                    .filter(|s| !s.is_empty())
                    .map(str::to_owned)
                    .collect()
            };
            let package = PackageFields {
                kept_with_picture: field("Kept with picture")
                    .map(|s| s.parse())
                    .transpose()
                    .map_err(read_err)?,
                not_handling: items("Left out"),
                cleared_first: items("Already settled"),
                pieces_to_reuse: items("Reuse"),
                depends_on: many("Depends"),
                state: serde_json::from_value(
                    field("State").unwrap_or_else(|| "draft".into()).into(),
                )
                .map_err(read_err)?,
            };
            let outcome = sections
                .get("Outcome")
                .ok_or_else(|| read_err("a package needs an Outcome"))?
                .trim()
                .to_owned();
            text = outcome;
            ElementBody::Package {
                part: at.ok_or_else(|| read_err("a package needs a part"))?,
                package: Box::new(package),
                follows: field("Follows"),
            }
        }
    };
    Ok(PlanElement {
        author: field("By").as_deref().map(parse_author),
        key,
        name: name.into(),
        text,
        body,
        pictures,
    })
}

/// “Same page”: the words of each kind of tie on an entry's metadata line, `<Words>: <key> | <says>`.
pub(super) const TIES: [(&str, ConnectionKind); 4] = [
    ("Leads to", ConnectionKind::LeadsTo),
    ("Joins", ConnectionKind::Joins),
    ("Refers to", ConnectionKind::RefersTo),
    ("Kind of", ConnectionKind::KindOf),
];

fn ties(meta: &[(&str, &str)]) -> Result<Vec<ElementTie>, Error> {
    let mut out = vec![];
    for (key, value) in meta {
        let Some((_, relation)) = TIES.iter().find(|(words, _)| words == key) else {
            continue;
        };
        let (to, says) = value
            .split_once(" | ")
            .ok_or_else(|| read_err("a tie needs an entry and its words"))?;
        out.push(ElementTie {
            to: to.into(),
            relation: *relation,
            says: says.into(),
        });
    }
    Ok(out)
}

/// “Two drawings”: a choice's options in the order written: `Option: <words>`, then its `Says: <what it would mean>`
/// and, for the option taken, `Became: <key of the rule or assumption>`.
fn options(meta: &[(&str, &str)]) -> Result<Vec<ChoiceOption>, Error> {
    let mut out: Vec<ChoiceOption> = vec![];
    for (key, value) in meta {
        match *key {
            "Option" => out.push(ChoiceOption {
                name: (*value).into(),
                says: String::new(),
                became: None,
            }),
            "Says" | "Became" => {
                let option = out
                    .last_mut()
                    .ok_or_else(|| read_err(format!("{key} stands after an Option")))?;
                if *key == "Says" {
                    option.says = (*value).into();
                } else {
                    option.became = Some((*value).into());
                }
            }
            _ => {}
        }
    }
    Ok(out)
}

pub(super) fn slug(name: &str) -> String {
    let words: String = name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect();
    let slug = words
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    if slug.is_empty() {
        "element".into()
    } else {
        slug
    }
}
fn leaf(key: &str) -> Result<&str, Error> {
    let leaf = key.rsplit('/').next().unwrap_or("");
    if leaf.is_empty() || slug(leaf) != leaf {
        return Err(invalid(format!("Invalid element key {key}.")));
    }
    Ok(leaf)
}
pub(super) fn location(e: &PlanElement) -> Result<(String, String), Error> {
    use ElementBody::*;
    let (file, title) = match &e.body {
        Other => return Err(invalid("This document uses a newer plan format.")),
        Purpose => ("purpose.md".into(), "Purpose"),
        Vision
            if matches!(
                e.key.as_str(),
                "vision/for-whom" | "vision/done-when" | "vision/left-out"
            ) =>
        {
            ("vision.md".into(), "Vision")
        }
        Vision => {
            return Err(invalid(
                "A vision line needs for-whom, done-when or left-out.",
            ));
        }
        Part => ("parts.md".into(), "Parts"),
        Decision { .. } => ("decided.md".into(), "Decided"),
        Assumption { .. } => ("assumed.md".into(), "Assumed"),
        Question { .. } => ("open.md".into(), "Open"),
        Step { part, .. } => (format!("flow/{}.md", leaf(part)?), "Flow"),
        State { part, .. } => (format!("states/{}.md", leaf(part)?), "States"),
        Component { part, .. } => (format!("components/{}.md", leaf(part)?), "Components"),
        Proof { part, .. } => (format!("proofs/{}.md", leaf(part)?), "Proofs"),
        Group { part } => (format!("groups/{}.md", leaf(part)?), "Groups"),
        Choice { part, .. } => (format!("choices/{}.md", leaf(part)?), "Choices"),
        Look { at, .. } => (
            format!(
                "look/{}.md",
                match at {
                    Some(at) => leaf(at)?,
                    None => "theme",
                }
            ),
            "Look",
        ),
        Package { .. } => (format!("packages/{}.md", leaf(&e.key)?), "Packages"),
    };
    Ok((file, title.into()))
}
pub(super) fn render(e: &PlanElement) -> String {
    use ElementBody::*;
    let whole = matches!(e.body, Purpose | Package { .. });
    let mut out = format!("{} {}\n", if whole { "#" } else { "##" }, e.name);
    if !matches!(e.body, Purpose) {
        writeln!(out, "Key: {}", e.key).unwrap();
    }
    let mut meta = |k: &str, v: &str| writeln!(out, "{k}: {v}").unwrap();
    if let Some(author) = &e.author {
        meta("By", author_word(author));
    }
    match &e.body {
        Look { at, tokens } => {
            if let Some(at) = at {
                meta("At", at);
            }
            if let Some(t) = tokens {
                meta("Tokens", t);
            }
        }
        Decision { at, ground } => {
            if let Some(at) = at {
                meta("At", at);
            }
            match ground {
                Some(RuleGround::Said {
                    words,
                    thought,
                    when,
                }) => {
                    meta("Said", words);
                    if let Some(thought) = thought {
                        meta("Said in", &thought.uuid().to_string());
                    }
                    if let Some(when) = when {
                        meta("Said on", &when.get().to_string());
                    }
                }
                Some(RuleGround::Because { evidence }) => meta("Because", evidence),
                None => {}
            }
        }
        Question { at } | Assumption { at } => meta("At", at),
        Step {
            flow: group,
            ties,
            by,
            with,
            ..
        } => {
            if let Some(group) = group {
                meta("In", group);
            }
            if let Some(by) = by {
                meta("Who", by);
            }
            if let Some(with) = with {
                meta("With", with);
            }
            for tie in ties {
                let words = TIES
                    .iter()
                    .find(|(_, r)| *r == tie.relation)
                    .map_or("Joins", |(w, _)| *w);
                meta(words, &format!("{} | {}", tie.to, tie.says));
            }
        }
        Choice { options, .. } => {
            for option in options {
                meta("Option", &option.name);
                if !option.says.is_empty() {
                    meta("Says", &option.says);
                }
                if let Some(became) = &option.became {
                    meta("Became", became);
                }
            }
        }
        State { group, ties, .. } | Component { group, ties, .. } => {
            if let Some(group) = group {
                meta("In", group);
            }
            for tie in ties {
                let words = TIES
                    .iter()
                    .find(|(_, r)| *r == tie.relation)
                    .map_or("Joins", |(w, _)| *w);
                meta(words, &format!("{} | {}", tie.to, tie.says));
            }
        }
        Proof { run, run_by, .. } => {
            meta("Run", run);
            if let Some(by) = run_by {
                meta("Run by", author_word(by));
            }
        }
        Package {
            part,
            package,
            follows,
        } => {
            meta("At", part);
            if let Some(follows) = follows {
                meta("Follows", follows);
            }
            meta(
                "State",
                serde_json::to_value(package.state)
                    .unwrap()
                    .as_str()
                    .unwrap(),
            );
            if let Some(kept) = package.kept_with_picture {
                meta("Kept with picture", if kept { "true" } else { "false" });
            }
            for d in &package.depends_on {
                meta("Depends", d);
            }
        }
        _ => {}
    }
    for p in &e.pictures {
        let field = match p.view {
            Some(DrawingView::Flow) => "Flow picture",
            Some(DrawingView::States) => "States picture",
            Some(DrawingView::Looks) => "Looks picture",
            None => "Picture",
        };
        meta(field, &format!("{} | {}", p.file, p.sentence));
    }
    if let Package { package, .. } = &e.body {
        writeln!(out, "\n## Outcome\n\n{}", e.text).unwrap();
        for (name, items) in [
            ("Left out", &package.not_handling),
            ("Already settled", &package.cleared_first),
            ("Reuse", &package.pieces_to_reuse),
        ] {
            writeln!(out, "\n## {name}\n\n{}", items.join("\n\n")).unwrap();
        }
    } else {
        writeln!(out, "\n{}", e.text).unwrap();
    }
    out
}

pub(super) fn managed(
    root: &Path,
    file: &str,
    start: &str,
    end: &str,
    content: Option<String>,
) -> Result<(), Error> {
    let dest = path(root, file)?;
    let before = optional(&dest)?;
    let original = before.as_deref().unwrap_or_default();
    let nl = if original.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let mut pos = 0;
    let mut begin = None;
    let mut finish = None;
    for line in original.split_inclusive('\n') {
        let mark = line.trim_end_matches(['\n', '\r']);
        if mark == start && begin.replace(pos).is_some()
            || mark == end && finish.replace(pos + line.len()).is_some()
        {
            return Err(invalid(format!(
                "Remove duplicate Align52 markers in {file}."
            )));
        }
        pos += line.len();
    }
    let block = content
        .map(|s| format!("{start}\n{s}\n{end}\n").replace('\n', nl))
        .unwrap_or_default();
    let mut out = original.to_owned();
    match (begin, finish) {
        (Some(a), Some(b)) if b > a => out.replace_range(a..b, &block),
        (None, None) if !block.is_empty() => {
            if !out.is_empty() && !out.ends_with('\n') {
                out.insert_str(0, &block);
            } else {
                out.push_str(&block);
            }
        }
        (None, None) => (),
        _ => return Err(invalid(format!("Complete the Align52 block in {file}."))),
    }
    if out != original {
        // “AGENTS.md”: an editor can save after we read the owner's lines.
        // Use the same old-value check as a plan edit before replacing them.
        commit(&[Replacement {
            path: dest,
            before,
            after: (!out.is_empty()).then_some(out),
        }])?;
    }
    Ok(())
}

#[cfg(test)]
mod publication_tests {
    use super::*;

    #[test]
    fn an_editor_saving_after_the_final_comparison_keeps_its_bytes() {
        let dir = super::super::review_tests::Folder::new();
        let path = dir.0.join("race.md");
        for (before, after) in [
            (None, Some("new")),
            (Some("old"), Some("new")),
            (Some("old"), None),
        ] {
            let edit = Replacement {
                path: path.clone(),
                before: before.map(str::to_owned),
                after: after.map(str::to_owned),
            };
            let staged = after
                .map(|text| Prepared::new(&path, text.as_bytes(), Publication::Files).unwrap());
            fs::write(&path, b"outside").unwrap();
            assert!(publish_checked(&edit, staged.as_ref(), Publication::Files).is_err());
            assert_eq!(fs::read(&path).unwrap(), b"outside");
        }
    }
}
