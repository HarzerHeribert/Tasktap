//! “A big sitting stays cheap”: observe only destinations the adapter reported.
//! The before image keeps a denied, failed or unchanged write out of attribution.
use super::*;
use crate::calls::Caller;

#[derive(Default)]
pub(super) struct Writes {
    before: BTreeMap<String, (String, String)>,
    changed: BTreeMap<String, CodePiece>,
    loose: Vec<CodePiece>,
}
fn source(core: &mut Core, s: &Session, p: &Project) -> Result<PathBuf, Error> {
    if let Some(id) = s.thought_id
        && let Some(w) = effects::read(core, |tx| tx.thought(id))?.and_then(|t| t.workdir)
    {
        return Ok(w.path.into());
    }
    Ok(PathBuf::from(&p.folder))
}
pub(super) fn source_for(cx: &mut Cx, p: &Project) -> Result<PathBuf, Error> {
    if matches!(cx.who, Caller::Session(_)) {
        let s = crate::plan_runs::session(cx)?;
        return source(cx.core, &s, p);
    }
    Ok(PathBuf::from(&p.folder))
}

pub(crate) fn observe(
    core: &mut Core,
    s: &Session,
    hook: &PlanHook,
) -> Result<Option<String>, Error> {
    let writes = match hook {
        PlanHook::Tool { cwd, writes } | PlanHook::CheckWrite { cwd, writes } => {
            Some((cwd, writes))
        }
        _ => None,
    };
    if writes.is_none_or(|(_, w)| w.is_empty()) && !core.registry.runs.contains_key(&s.id) {
        return Ok(None);
    }
    let Some(p) = effects::read(core, |tx| tx.project(s.project_id))?
        .filter(|p| p.kind == ProjectKind::Folder)
    else {
        return Ok(None);
    };
    let root = Path::new(&p.folder);
    let src = source(core, s, &p)?.canonicalize().map_err(failed)?;
    let mut book = Book::load(root)?;
    let mut state = core.registry.runs.remove(&s.id).unwrap_or_default();
    let outcome = (|| {
        let mut changes = Vec::new();
        for (key, (path, before)) in &state.before {
            let code: CodePiece = serde_json::from_str(key).map_err(failed)?;
            let after = book.stamp(&src, &code)?;
            if before != &after {
                changes.push((key.clone(), after, code, path.clone(), before == MISSING));
            }
        }
        if !changes.is_empty() {
            effects::write(core, |tx| {
                for (key, hash, ..) in &changes {
                    tx.record_code(p.id, key, hash, &src.to_string_lossy(), s.id)
                        .map_err(effects::stored)?;
                }
                Ok(())
            })?;
            let package = core.registry.packages.get(&s.id).cloned();
            for (key, _, code, _, new) in changes {
                if new
                    && book.owner(&code).is_none()
                    && let Some(package) = &package
                {
                    let plan = plan::Plan::load(root)?;
                    if let Some(ElementBody::Package { part, .. }) = plan
                        .elements()
                        .iter()
                        .find(|e| &e.key == package)
                        .map(|e| &e.body)
                    {
                        assign(root, &src, code.clone(), part)?;
                        book = Book::load(root)?;
                    }
                }
                state.changed.insert(key, code);
            }
            core.registry.signal(p.id);
        }
        state.before.clear();
        if let Some((cwd, writes)) = writes {
            let base = Path::new(&s.cwd).join(cwd.as_deref().unwrap_or(""));
            for dest in writes {
                let absolute = base.join(dest);
                // Resolve a new filename through its nearest existing parent. Skip links.
                let absolute = absolute.components().collect::<PathBuf>();
                let clean = if absolute.starts_with(&src) {
                    absolute
                } else if let Ok(tail) = absolute.strip_prefix(source(core, s, &p)?) {
                    src.join(tail)
                } else {
                    continue;
                };
                let Some(path) = relative(&src, &clean) else {
                    continue;
                };
                if inventory::reserved(&path)
                    || checked(&src, &file(&path)).is_err()
                    || clean.is_dir()
                    || inventory::ignored(&src, &path)
                {
                    continue;
                }
                if !inventory::source_file(&src, &path)
                    && book.owner(&file(&path)).is_none()
                    && Path::new(&path).extension().is_some()
                {
                    continue;
                }
                for piece in std::iter::once(file(&path)).chain(book.symbols(&path).cloned()) {
                    let hash = book.stamp(&src, &piece)?;
                    state.before.insert(piece_key(&piece), (path.clone(), hash));
                }
            }
        }
        if *hook != PlanHook::Stop {
            return Ok(None);
        }
        let parts = plan::Plan::load(root)?.elements();
        state.loose = state
            .changed
            .values()
            .filter(|c| {
                !book
                    .owner(c)
                    .is_some_and(|b| parts.iter().any(|e| e.key == b.at))
                    && !inventory::ignored(&src, path_of(c))
                    && inventory::source_file(&src, path_of(c))
                    && src.join(path_of(c)).is_file()
            })
            .cloned()
            .collect();
        if state.loose.is_empty() {
            state.changed.clear();
            return Ok(None);
        }
        let names = state
            .loose
            .iter()
            .map(path_of)
            .collect::<Vec<_>>()
            .join("\n");
        Ok(Some(format!(
            "Changed code has no part yet:\n{names}\nPlace each file with tasktap project map <path> --at <element>."
        )))
    })();
    if !state.before.is_empty() || !state.changed.is_empty() {
        core.registry.runs.insert(s.id, state);
    }
    outcome
}

pub(crate) fn suggest(cx: &mut Cx, _: Empty) -> Option<Control> {
    let s = match crate::plan_runs::session(cx) {
        Ok(s) => s,
        Err(e) => return Some(call::RegistrySuggest::reply(cx.id, Err(e))),
    };
    let pieces = cx
        .core
        .registry
        .runs
        .get(&s.id)
        .map(|r| r.loose.clone())
        .unwrap_or_default();
    if pieces.is_empty() {
        return Some(call::RegistrySuggest::reply(cx.id, Ok(None)));
    }
    crate::helper::parts_for::<call::RegistrySuggest>(
        cx,
        LooseCode {
            project_id: s.project_id,
            pieces,
        },
    )
}
