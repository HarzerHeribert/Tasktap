//! “The code registry”. The project carries one owner and a portable comparison
//! point for each piece. Only the machine keeps the session that produced bytes.
mod inventory;
mod runs;
mod symbol;
mod watch;
use crate::{
    calls::{self, Cx},
    effects, plan,
    serve::Core,
};
pub(crate) use runs::{Loose, observe, resolved_files, suggest, unplaced};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    fs,
    path::{Path, PathBuf},
    rc::Rc,
};
use tasktap_proto::*;
pub(crate) use watch::watch;

pub(crate) fn folder_start(root: &Path) -> Result<(FolderStart, Vec<String>), Error> {
    let files = inventory::files(root)?;
    let readme = files
        .iter()
        .find(|f| {
            matches!(
                f.to_ascii_lowercase().as_str(),
                "readme.md" | "readme" | "readme.rst" | "readme.txt"
            )
        })
        .cloned();
    let sources = files
        .iter()
        .filter(|f| inventory::source_file(root, f))
        .count() as u32;
    let folders = files
        .iter()
        .filter_map(|f| f.split_once('/').map(|(d, _)| d.to_owned()))
        .collect::<BTreeSet<_>>()
        .into_iter()
        .take(150)
        .collect();
    let layout = files
        .iter()
        .filter_map(|p| p.split('/').next())
        .filter(|p| !p.starts_with('.'))
        .collect::<BTreeSet<_>>()
        .into_iter()
        .take(150)
        .map(str::to_owned)
        .collect();
    Ok((
        FolderStart {
            readme,
            sources,
            folders,
        },
        layout,
    ))
}

#[cfg(test)]
#[test]
fn starting_a_project_counts_extensionless_scripts() {
    let root =
        tasktap_test_folder::root().join(format!("tasktap-script-{}", ProjectId::mint().uuid()));
    fs::create_dir(&root).unwrap();
    fs::write(root.join("build"), "#!/bin/sh\necho ready").unwrap();
    fs::write(root.join("notes"), "plain text").unwrap();
    let (start, _) = folder_start(&root).unwrap();
    fs::remove_dir_all(root).unwrap();
    assert_eq!(start.sources, 1);
}

const FILE: &str = ".tasktap/project/code.json";
const MISSING: &str = "missing";
const PAGE: usize = 96;

fn failed(e: impl std::fmt::Display) -> Error {
    Error::diagnostic(
        "Tasktap could not read the code registry. Open Map code again.",
        e,
    )
}
fn invalid(message: impl Into<String>) -> Error {
    Error::new(Code::Invalid, message)
}
fn digest(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn relative(root: &Path, path: &Path) -> Option<String> {
    path.strip_prefix(root)
        .ok()?
        .components()
        .map(|c| c.as_os_str().to_str())
        .collect::<Option<Vec<_>>>()
        .map(|p| p.join("/"))
}
fn safe_file(root: &Path, path: &str) -> bool {
    plan::files::path(root, path).is_ok_and(|p| p.is_file())
}
pub(crate) fn path_of(code: &CodePiece) -> &str {
    match code {
        CodePiece::Folder { path } | CodePiece::File { path } | CodePiece::Symbol { path, .. } => {
            path
        }
    }
}
fn piece_key(code: &CodePiece) -> String {
    serde_json::to_string(code).expect("code names are strings")
}
fn file(path: &str) -> CodePiece {
    CodePiece::File { path: path.into() }
}
fn valid_code(code: &CodePiece) -> Result<(), Error> {
    let path = path_of(code).trim_end_matches('/');
    if path.split('/').any(|p| matches!(p, ".tasktap" | ".git")) {
        return Err(invalid(
            "Choose code outside Tasktap and Git's project data.",
        ));
    }
    match code {
        CodePiece::Folder { path: dir } if dir != &format!("{path}/") => {
            return Err(invalid("A folder name ends in one slash."));
        }
        CodePiece::File { path: file } | CodePiece::Symbol { path: file, .. } if file != path => {
            return Err(invalid("A file name cannot end in a slash."));
        }
        CodePiece::Symbol { name, .. } if name.trim().is_empty() => {
            return Err(invalid("The declaration needs a name."));
        }
        _ => (),
    }
    plan::files::valid_relative(path)
}
fn checked(root: &Path, code: &CodePiece) -> Result<PathBuf, Error> {
    valid_code(code)?;
    plan::files::path(root, path_of(code).trim_end_matches('/'))
}

// A folder contributes a baseline per file. An exact file rule can override the
// nearest folder. A named declaration owns its bytes and the file owns the rest.
#[derive(Clone, Default, Serialize, Deserialize)]
struct Stamp {
    mapped: String,
    agreed: Option<String>,
}
#[derive(Clone, Serialize, Deserialize)]
struct Binding {
    code: CodePiece,
    at: String,
    samples: BTreeMap<String, Stamp>,
}
#[derive(Default, Serialize, Deserialize)]
struct Book {
    bindings: Vec<Binding>,
}

#[cfg(test)]
thread_local! { static AFTER_PARSE: std::cell::Cell<Option<PathBuf>> = const { std::cell::Cell::new(None) }; }

impl Book {
    fn load(root: &Path) -> Result<Self, Error> {
        let path = plan::files::path(root, FILE)?;
        Self::parse(plan::files::optional(&path)?.as_deref())
    }

    // “The code registry”: a writer's precondition is the document it parsed.
    fn parse(raw: Option<&str>) -> Result<Self, Error> {
        let Some(raw) = raw else {
            return Ok(Self::default());
        };
        let book: Self = serde_json::from_str(raw).map_err(failed)?;
        #[cfg(test)]
        if let Some(path) = AFTER_PARSE.take() {
            fs::write(path, r#"{"bindings":[]}"#).unwrap();
        }
        let mut unique = BTreeSet::new();
        for b in &book.bindings {
            valid_code(&b.code)?;
            for sample in b.samples.keys() {
                let within = match &b.code {
                    CodePiece::Folder { path } => sample.starts_with(path),
                    CodePiece::File { path } | CodePiece::Symbol { path, .. } => sample == path,
                };
                if !within {
                    return Err(invalid(
                        "A code fingerprint names a file outside its mapping.",
                    ));
                }
                valid_code(&file(sample))?;
            }
            if !unique.insert(piece_key(&b.code)) {
                return Err(invalid("A code piece has two owners."));
            }
        }
        Ok(book)
    }
    fn owner(&self, code: &CodePiece) -> Option<&Binding> {
        if let Some(b) = self.bindings.iter().find(|b| b.code == *code) {
            return Some(b);
        }
        let CodePiece::File { path } = code else {
            return None;
        };
        self.bindings
            .iter()
            .filter(|b| matches!(&b.code,CodePiece::Folder{path:dir} if path.starts_with(dir)))
            .max_by_key(|b| path_of(&b.code).len())
    }
    fn symbols(&self, path: &str) -> impl Iterator<Item = &CodePiece> {
        self.bindings.iter().filter_map(move |b| match &b.code {
            CodePiece::Symbol { path: p, .. } if p == path => Some(&b.code),
            _ => None,
        })
    }
    // Once named declarations account for the whole file, no file remainder needs a part.
    fn fully_named(&self, code: &CodePiece, hash: &str) -> bool {
        matches!(code, CodePiece::File { path } if self.symbols(path).next().is_some())
            && hash == digest(b"")
    }
    fn write(
        &self,
        before: Option<String>,
        root: &Path,
        p: &plan::Plan,
        row: ProjectRecord,
    ) -> Result<(), Error> {
        let mut bytes = serde_json::to_vec_pretty(self).map_err(failed)?;
        bytes.push(b'\n');
        let path = plan::files::path(root, FILE)?;
        p.record_changes(
            vec![plan::files::Replacement {
                before,
                path,
                after: Some(String::from_utf8(bytes).map_err(failed)?),
            }],
            vec![row],
        )
    }
    fn pieces(&self, root: &Path) -> Result<Vec<CodePiece>, Error> {
        let mut names = inventory::files(root)?;
        names.retain(|p| {
            inventory::source_file(root, p) || self.bindings.iter().any(|b| path_of(&b.code) == p)
        });
        // Remember deletions, but stop displaying an untracked file once the project ignores it.
        for b in &self.bindings {
            for p in b.samples.keys() {
                if !names.contains(p) && !inventory::ignored(root, p) {
                    names.insert(p.clone());
                }
            }
        }
        let mut pieces = self
            .bindings
            .iter()
            .filter(|b| match &b.code {
                CodePiece::Folder { path } => !inventory::ignored(root, path),
                CodePiece::Symbol { path, .. } => names.contains(path),
                _ => false,
            })
            .map(|b| b.code.clone())
            .collect::<Vec<_>>();
        pieces.extend(names.into_iter().map(|path| CodePiece::File { path }));
        pieces.sort_by_cached_key(|c| (path_of(c).to_owned(), piece_key(c)));
        Ok(pieces)
    }
    fn stamp(&self, root: &Path, code: &CodePiece) -> Result<String, Error> {
        let path = checked(root, code)?;
        if !path.exists() {
            return Ok(MISSING.into());
        }
        if matches!(code, CodePiece::File { .. }) && self.symbols(path_of(code)).next().is_none() {
            return plan::file_digest(&path).map_err(failed);
        }
        let text = fs::read_to_string(&path).map_err(failed)?;
        if let CodePiece::Symbol { path, name } = code {
            return Ok(symbol::locate(&text, path, name)?
                .map_or_else(|| MISSING.into(), |r| digest(text[r].as_bytes())));
        }
        let mut residual = String::new();
        let mut spans = Vec::new();
        for s in self.symbols(path_of(code)) {
            if let CodePiece::Symbol { path, name } = s
                && let Some(span) = symbol::locate(&text, path, name)?
            {
                spans.push(span)
            }
        }
        spans.sort_by_key(|r| r.start);
        let mut end = 0;
        for span in spans {
            if span.start >= end {
                residual.push_str(&text[end..span.start]);
            }
            end = end.max(span.end);
        }
        residual.push_str(&text[end..]);
        Ok(digest(residual.trim().as_bytes()))
    }
    fn capture(&mut self, root: &Path, key: &str, agree: bool) -> Result<(), Error> {
        let pieces = self.pieces(root)?;
        for code in pieces {
            if matches!(code, CodePiece::Folder { .. }) {
                continue;
            }
            let Some(owner) = self.owner(&code) else {
                continue;
            };
            if owner.at != key {
                continue;
            }
            let owner = owner.code.clone();
            let hash = self.stamp(root, &code)?;
            let b = self.bindings.iter_mut().find(|b| b.code == owner).unwrap();
            let s = b
                .samples
                .entry(path_of(&code).into())
                .or_insert_with(|| Stamp {
                    mapped: hash.clone(),
                    agreed: None,
                });
            if agree {
                s.agreed = Some(hash);
            }
        }
        Ok(())
    }
    fn assign(
        &mut self,
        root: &Path,
        source: &Path,
        code: CodePiece,
        at: String,
    ) -> Result<(), Error> {
        // Validate the declaration in the worker's copy, but compare the main
        // folder with its own bytes until Keep brings the worker's code home.
        let p = checked(source, &code)?;
        if inventory::ignored(source, path_of(&code)) {
            return Err(invalid("Git ignores this code."));
        }
        match &code {
            CodePiece::Folder { .. } if !p.is_dir() => {
                return Err(invalid("The code folder is missing."));
            }
            CodePiece::File { .. } if !p.is_file() => {
                return Err(invalid("The code file is missing."));
            }
            CodePiece::Symbol { path, name } => {
                let text = fs::read_to_string(p).map_err(failed)?;
                let span = symbol::locate(&text, path, name)?
                    .ok_or_else(|| invalid(format!("No declaration named {name} in {path}.")))?;
                for other in self.symbols(path) {
                    if other != &code
                        && let CodePiece::Symbol { name, .. } = other
                        && let Some(other) = symbol::locate(&text, path, name)?
                        && span.start < other.end
                        && other.start < span.end
                    {
                        return Err(invalid(
                            "This declaration overlaps another mapped declaration.",
                        ));
                    }
                }
            }
            _ => (),
        }
        if self.bindings.iter().any(|b| b.code == code && b.at == at) {
            return Ok(());
        }
        self.bindings.retain(|b| b.code != code);
        self.bindings.push(Binding {
            code: code.clone(),
            at: at.clone(),
            samples: BTreeMap::new(),
        });
        // Splitting out a symbol changes the meaning of the file's fingerprint.
        if let CodePiece::Symbol { path, .. } = &code {
            let rem = file(path);
            let hash = self.stamp(root, &rem)?;
            if let Some(owner) = self.owner(&rem).map(|b| b.code.clone()) {
                self.bindings
                    .iter_mut()
                    .find(|b| b.code == owner)
                    .unwrap()
                    .samples
                    .insert(
                        path.clone(),
                        Stamp {
                            mapped: hash,
                            agreed: None,
                        },
                    );
            }
        }
        if matches!(code, CodePiece::Folder { .. }) {
            self.capture(root, &at, false)?
        } else {
            let mapped = self.stamp(root, &code)?;
            self.bindings.last_mut().unwrap().samples.insert(
                path_of(&code).into(),
                Stamp {
                    mapped,
                    agreed: None,
                },
            );
        }
        Ok(())
    }
}

/// “Agreement and stages”. Grouped writes update the same code fingerprints
/// as a single sentence, once per owner, inside the edit's transaction.
/// “Statistics”: the project's code registry, asked which element holds a
/// file: its own mapping, the deepest mapped folder around it, or the one
/// element all its mapped declarations share.
pub(crate) struct Owners(Book);
impl Owners {
    pub(crate) fn load(root: &Path) -> Result<Self, Error> {
        Book::load(root).map(Self)
    }
    /// The registry maps at least one file, folder or symbol to an element.
    pub(crate) fn maps_any(&self) -> bool {
        !self.0.bindings.is_empty()
    }
    pub(crate) fn of(&self, path: &str) -> Option<&str> {
        if let Some(b) = self.0.owner(&file(path)) {
            return Some(&b.at);
        }
        let mut ats = (self.0.bindings.iter())
            .filter(|b| matches!(&b.code, CodePiece::Symbol { path: p, .. } if p == path))
            .map(|b| b.at.as_str());
        let first = ats.next()?;
        ats.all(|at| at == first).then_some(first)
    }
}

pub(crate) fn written_entries(
    root: &Path,
    source: &Path,
    edits: &[PlanEdit],
    inherited: Option<(&str, &BTreeSet<String>)>,
) -> Result<Option<plan::files::Replacement>, Error> {
    let path = plan::files::path(root, FILE)?;
    let before = plan::files::optional(&path)?;
    let mut book = Book::parse(before.as_deref())?;
    let mut owners = BTreeMap::new();
    for edit in edits {
        let (key, remove) = match edit {
            PlanEdit::Write { element, .. } => (&element.key, false),
            PlanEdit::Picture { at, .. } => (at, false),
            PlanEdit::Remove { at } => (at, true),
        };
        owners.insert(key, remove);
    }
    let mapped = book.bindings.iter().any(|b| owners.contains_key(&b.at));
    let original = serde_json::to_vec(&book).map_err(failed)?;
    if mapped {
        book.bindings.retain(|b| owners.get(&b.at) != Some(&true));
        for (key, _) in owners.iter().filter(|(_, remove)| !**remove) {
            if book.bindings.iter().any(|b| &b.at == *key) {
                book.capture(source, key, true)?;
            }
        }
    }
    if let Some((part, paths)) = inherited {
        for name in paths {
            let code = file(name);
            if book.owner(&code).is_none()
                && source.join(name).is_file()
                && !inventory::ignored(source, name)
            {
                book.assign(source, source, code, part.to_owned())?;
            }
        }
    }
    if serde_json::to_vec(&book).map_err(failed)? == original {
        return Ok(None);
    }
    Ok(Some(plan::files::Replacement {
        path,
        before,
        after: Some(format!(
            "{}\n",
            serde_json::to_string_pretty(&book).map_err(failed)?
        )),
    }))
}

pub(crate) fn forget(
    root: &Path,
    keys: &BTreeSet<String>,
) -> Result<Option<plan::files::Replacement>, Error> {
    let path = plan::files::path(root, FILE)?;
    let before = plan::files::optional(&path)?;
    let mut book = Book::parse(before.as_deref())?;
    let count = book.bindings.len();
    book.bindings.retain(|b| !keys.contains(&b.at));
    if count == book.bindings.len() {
        return Ok(None);
    }
    Ok(Some(plan::files::Replacement {
        path,
        before,
        after: Some(format!(
            "{}\n",
            serde_json::to_string_pretty(&book).map_err(failed)?
        )),
    }))
}

// A written entry or an explicit agreement mark snapshots its mapped code in the same edit.
pub(crate) fn seal(
    root: &Path,
    at: &str,
    remove: bool,
) -> Result<Option<plan::files::Replacement>, Error> {
    let path = plan::files::path(root, FILE)?;
    let before = plan::files::optional(&path)?;
    let mut book = Book::parse(before.as_deref())?;
    if !book.bindings.iter().any(|b| b.at == at) {
        return Ok(None);
    }
    if remove {
        book.bindings.retain(|b| b.at != at)
    } else {
        book.capture(root, at, true)?;
    }
    Ok(Some(plan::files::Replacement {
        path,
        before,
        after: Some(format!(
            "{}\n",
            serde_json::to_string_pretty(&book).map_err(failed)?
        )),
    }))
}

type Credits = BTreeMap<(String, String), SessionId>;
fn credits(core: &mut Core, id: ProjectId) -> Result<Credits, Error> {
    Ok(effects::read(core, |tx| tx.code_changes(id))?
        .into_iter()
        .map(|(p, h, s)| ((p, h), s))
        .collect())
}

fn snapshot(root: &Path, credits: &Credits) -> Result<Vec<RegistryEntry>, Error> {
    let plan = plan::Plan::load(root)?;
    let elements: BTreeSet<_> = plan.elements().into_iter().map(|e| e.key).collect();
    let mut book = Book::load(root)?;
    book.bindings.retain(|b| elements.contains(&b.at));
    let mut entries = Vec::new();
    for code in book.pieces(root)? {
        let ownership = if let Some(owner) = book.owner(&code) {
            let at = owner.at.clone();
            if matches!(code, CodePiece::Folder { .. }) {
                let agreed_hash = (!owner.samples.is_empty()
                    && owner.samples.values().all(|s| s.agreed.is_some()))
                .then(|| {
                    digest(
                        &serde_json::to_vec(
                            &owner
                                .samples
                                .iter()
                                .map(|(p, s)| (p, &s.agreed))
                                .collect::<Vec<_>>(),
                        )
                        .unwrap(),
                    )
                });
                CodeOwnership::WithPart {
                    at,
                    agreed_hash,
                    last_session: None,
                }
            } else {
                let known = owner.samples.get(path_of(&code));
                // A renamed, ambiguous or unreadable declaration affects its own row.
                // Leave the rest of the project available to map and inspect.
                let hash = match book.stamp(root, &code) {
                    Ok(hash) => hash,
                    Err(_) => {
                        entries.push(RegistryEntry {
                            code,
                            ownership: CodeOwnership::ChangedOutside {
                                at,
                                agreed_hash: known.and_then(|s| s.agreed.clone()),
                            },
                        });
                        continue;
                    }
                };
                if hash == MISSING
                    && known.is_some_and(|s| s.mapped == MISSING && s.agreed.is_none())
                {
                    continue;
                }
                let agreed_hash = known.and_then(|s| s.agreed.clone());
                let last_session = credits.get(&(piece_key(&code), hash.clone())).copied();
                if last_session.is_some()
                    || known.is_some_and(|s| s.agreed.as_ref().unwrap_or(&s.mapped) == &hash)
                {
                    CodeOwnership::WithPart {
                        at,
                        agreed_hash,
                        last_session,
                    }
                } else {
                    CodeOwnership::ChangedOutside { at, agreed_hash }
                }
            }
        } else {
            if book.symbols(path_of(&code)).next().is_some()
                && book
                    .stamp(root, &code)
                    .is_ok_and(|hash| book.fully_named(&code, &hash))
            {
                continue;
            }
            CodeOwnership::NoPartYet
        };
        entries.push(RegistryEntry { code, ownership });
    }
    let changed_folders: BTreeSet<_> = entries
        .iter()
        .filter(|r| matches!(r.ownership, CodeOwnership::ChangedOutside { .. }))
        .filter_map(|r| {
            let binding = book.owner(&r.code)?;
            if let CodePiece::Folder { path } = &binding.code {
                Some(path.clone())
            } else {
                None
            }
        })
        .collect();
    for row in &mut entries {
        if let CodePiece::Folder { path } = &row.code
            && changed_folders.contains(path)
            && let CodeOwnership::WithPart {
                at, agreed_hash, ..
            } = &row.ownership
        {
            row.ownership = CodeOwnership::ChangedOutside {
                at: at.clone(),
                agreed_hash: agreed_hash.clone(),
            };
        }
    }
    Ok(entries)
}

// The same open project can be visible in several windows. Share the model's
// answer to identical loose-code input until the project closes.
pub(crate) type HintCache = std::sync::Arc<std::sync::Mutex<HashMap<String, String>>>;
#[derive(Default)]
pub(crate) struct Registry {
    pub(crate) hints: HashMap<ProjectId, HintCache>,
    pages: HashMap<ProjectId, (String, Vec<RegistryEntry>)>,
    runs: HashMap<SessionId, runs::Writes>,
    pub(crate) loose: HashMap<SessionId, Vec<Loose>>,
    watches: HashMap<ProjectId, watch::Changes>,
}

impl Registry {
    pub(crate) fn end_turn(&mut self, id: SessionId) {
        self.runs.remove(&id);
    }
    fn page(&self, id: ProjectId, version: &str, start: usize) -> Result<RegistryPage, Error> {
        let (_, all) = self
            .pages
            .get(&id)
            .filter(|(v, _)| v == version)
            .ok_or_else(|| {
                Error::new(Code::Conflict, "The code changed. Read the registry again.")
            })?;
        if start > all.len() {
            return Err(invalid("Invalid registry cursor."));
        }
        let end = (start + PAGE).min(all.len());
        Ok(RegistryPage {
            entries: all[start..end].to_vec(),
            no_part_yet: all
                .iter()
                .filter(|e| e.ownership == CodeOwnership::NoPartYet)
                .count() as u32,
            next: (end < all.len()).then(|| format!("{version}/{end}")),
        })
    }
}
pub(crate) fn read(cx: &mut Cx, a: ReadRegistry) -> Option<Control> {
    let p = match plan::project(cx, Some(a.project_id)) {
        Ok(p) => p,
        Err(e) => return Some(call::RegistryRead::reply(cx.id, Err(e))),
    };
    if let Some(cursor) = a.cursor {
        let result = cursor
            .split_once('/')
            .and_then(|(v, n)| n.parse().ok().map(|n| (v, n)))
            .ok_or_else(|| invalid("Invalid registry cursor."))
            .and_then(|(v, n)| cx.core.registry.page(p.id, v, n));
        return Some(call::RegistryRead::reply(cx.id, result));
    }
    let credits = match credits(cx.core, p.id) {
        Ok(c) => c,
        Err(e) => return Some(call::RegistryRead::reply(cx.id, Err(e))),
    };
    let watching = cx.core.registry.watches.contains_key(&p.id);
    calls::off_thread::<call::RegistryRead, _>(
        cx,
        move || {
            let root = Path::new(&p.folder);
            let rows = snapshot(root, &credits)?;
            let dirs = watching.then(|| watch::selected(root, &rows));
            Ok((rows, dirs))
        },
        move |core, result: Result<_, Error>| {
            let (rows, dirs) = result?;
            if let Some(dirs) = dirs {
                core.registry.paths(p.id, dirs);
            }
            let version = digest(&serde_json::to_vec(&rows).map_err(failed)?);
            core.registry.pages.insert(p.id, (version.clone(), rows));
            core.registry.page(p.id, &version, 0)
        },
    )
}
pub(crate) fn assign(
    root: &Path,
    source: &Path,
    mut code: CodePiece,
    at: &str,
    who: &str,
    writer: Option<plan::Writer>,
) -> Result<String, Error> {
    if let CodePiece::Folder { path } = &mut code {
        *path = format!("{}/", path.trim_end_matches('/'));
    }
    plan::locked(root, |p| {
        let p = p.writing(writer);
        let elements = p.elements();
        let e = plan::resolve(&elements, at)?;
        let before = plan::files::optional(&plan::files::path(root, FILE)?)?;
        let mut book = Book::parse(before.as_deref())?;
        let row = plan::record::line(who, "Registry", "mapped", path_of(&code), &e.key);
        book.assign(root, source, code, e.key.clone())?;
        book.write(before, root, &p, row)?;
        Ok(e.key.clone())
    })
}
pub(crate) fn map(cx: &mut Cx, a: MapCode) -> Option<Control> {
    let p = match plan::project(cx, a.project_id) {
        Ok(p) => p,
        Err(e) => return Some(call::RegistryMap::reply(cx.id, Err(e))),
    };
    let source = runs::source_for(cx, &p);
    let who = plan::author(cx);
    let writer = plan::writer(cx);
    let session = writer.map(|w| w.session);
    calls::off_thread::<call::RegistryMap, _>(
        cx,
        move || {
            let root = Path::new(&p.folder);
            let source = source?;
            // An isolated mapping agent may be placing a file that exists only
            // in the main checkout. A worker's own new source lives in its copy.
            let path = checked(&source, &a.code)?;
            let source = if path.exists() {
                source.as_path()
            } else {
                root
            };
            assign(
                root,
                source,
                a.code,
                &a.at,
                plan::record::actor(&who?),
                writer,
            )
        },
        move |core, r| {
            let at = r?;
            if let Some(id) = session {
                core.plan_runs.work_at(id, at);
            }
            core.plans.signal(p.id);
            core.registry.signal(p.id);
            Ok(())
        },
    )
}
fn excerpt(root: &Path, code: &CodePiece, limit: usize) -> Result<CodeExcerpt, Error> {
    let path = checked(root, code)?;
    if inventory::ignored(root, path_of(code)) {
        return Err(invalid("Git ignores this code."));
    }
    if matches!(code, CodePiece::Folder { .. }) {
        let files = inventory::files(root)?
            .into_iter()
            .filter(|p| p.starts_with(path_of(code)) && inventory::source_file(root, p))
            .take(200)
            .collect::<Vec<_>>();
        return Ok(CodeExcerpt {
            first_line: 1,
            text: files.join("\n"),
        });
    }
    if !path.exists() {
        return Ok(CodeExcerpt {
            first_line: 1,
            text: "The file was removed.".into(),
        });
    }
    let text = fs::read_to_string(&path).map_err(failed)?;
    let span = if let CodePiece::Symbol { path, name } = code {
        let Some(span) = symbol::locate(&text, path, name)? else {
            return Ok(CodeExcerpt {
                first_line: 1,
                text: "The declaration was removed.".into(),
            });
        };
        span
    } else {
        0..text.len()
    };
    Ok(CodeExcerpt {
        first_line: 1 + text[..span.start].bytes().filter(|b| *b == b'\n').count() as u32,
        text: text[span].chars().take(limit).collect(),
    })
}
pub(crate) fn show(cx: &mut Cx, a: ShowCode) -> Option<Control> {
    let root = plan::project(cx, Some(a.project_id)).map(|p| PathBuf::from(p.folder));
    calls::off_thread::<call::RegistryShow, _>(cx, move || excerpt(&root?, &a.code, 8000), |_, r| r)
}

// Re-read the reviewed source and revision before publishing the helper's proposal.
pub(crate) fn reconcile(cx: &mut Cx, a: ReconcileCode) -> Option<Control> {
    let setup = plan::project(cx, Some(a.project_id))
        .and_then(|p| Ok((PathBuf::from(p.folder), credits(cx.core, p.id)?)));
    let (root, changes) = match setup {
        Ok(v) => v,
        Err(e) => return Some(call::RegistryWrite::reply(cx.id, Err(e))),
    };
    let read_root = root.clone();
    let at = a.at.clone();
    let reviewed = std::sync::Arc::new(std::sync::OnceLock::new());
    let tracked = reviewed.clone();
    crate::helper::reconcile(
        cx,
        move || {
            let data = (|| {
                let p = plan::Plan::load(&read_root)?;
                p.check(Some(a.if_rev))?;
                let element = plan::resolve(&p.elements(), &at)?.clone();
                let book = Book::load(&read_root)?;
                let mut files = Vec::new();
                let mut hashes = Vec::new();
                for row in snapshot(&read_root, &changes)? {
                    if matches!(row.code, CodePiece::Folder { .. }) {
                        continue;
                    }
                    if matches!(&row.ownership,CodeOwnership::ChangedOutside{at:owner,..} if owner==&at)
                    {
                        hashes.push((row.code.clone(), book.stamp(&read_root, &row.code)?));
                        let source = excerpt(&read_root, &row.code, 64001)?;
                        let mut evidence =
                            serde_json::json!({"code":row.code,"current":source.text});
                        if let Some(diff) = inventory::worktree_diff(&read_root, path_of(&row.code))
                        {
                            evidence["changes_since_HEAD"] = diff.into();
                        }
                        files.push(evidence);
                    }
                }
                if files.is_empty() {
                    return Err(invalid("This element has no code changed outside Tasktap."));
                }
                if serde_json::to_vec(&files).map_err(failed)?.len() > 64000 {
                    return Err(invalid(format!(
                        "The change to {} is too large for the helper. Review with agent.",
                        element.name
                    )));
                }
                let _ = tracked.set(hashes);
                Ok(serde_json::json!({"element":element,"changed":files}))
            })();
            data.map_err(|e: Error| e.message)
        },
        move |sentence| {
            plan::locked(&root, |p| {
                p.check(Some(a.if_rev))?;
                let book = Book::load(&root)?;
                for (code, hash) in reviewed
                    .get()
                    .ok_or_else(|| invalid("Missing reviewed code."))?
                {
                    if &book.stamp(&root, code)? != hash {
                        return Err(Error::new(
                            Code::Conflict,
                            format!(
                                "The code changed while the helper reviewed {}. Review again.",
                                plan::resolve(&p.elements(), &a.at)?.name
                            ),
                        ));
                    }
                }
                let mut element = plan::resolve(&p.elements(), &a.at)?.clone();
                let revised = plan::nonblank("sentence", &sentence)?;
                if revised == element.text.trim() {
                    return Ok(None);
                }
                element.text = revised.into();
                p.authored(
                    &PlanEdit::Write {
                        element,
                        after: None,
                    },
                    &PlanAuthor::Helper,
                )?;
                Ok(Some(Revision {
                    rev: plan::Plan::snapshot_revision(&root)?,
                }))
            })
            .map_err(|e| e.message)
        },
    )
}

pub(crate) fn unmapped(root: &Path) -> Result<Vec<String>, Error> {
    Ok(snapshot(root, &Credits::new())?
        .into_iter()
        .filter(|e| e.ownership == CodeOwnership::NoPartYet)
        .map(|e| path_of(&e.code).to_string())
        .collect())
}

#[test]
fn agree_cannot_overwrite_a_mapping_saved_after_the_parse() {
    let root = tasktap_test_folder::root().join(ProjectId::mint().uuid().to_string());
    let path = root.join(FILE);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    let mut original = Book::default();
    original.bindings.push(Binding {
        at: "part/a".into(),
        code: file("a.rs"),
        samples: BTreeMap::new(),
    });
    fs::write(&path, serde_json::to_vec(&original).unwrap()).unwrap();
    fs::write(root.join("a.rs"), "fn main(){}").unwrap();
    AFTER_PARSE.set(Some(path.clone()));
    let edit = seal(&root, "part/a", false).unwrap().unwrap();
    assert_eq!(
        plan::files::commit(&[edit]).unwrap_err().code,
        Code::Conflict
    );
    assert!(Book::load(&root).unwrap().bindings.is_empty());
    fs::remove_dir_all(root).unwrap();
}
