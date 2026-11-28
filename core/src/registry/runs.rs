//! “A big sitting stays cheap”: observe only destinations the adapter reported.
//! The before image keeps a denied, failed or unchanged write out of attribution.
use super::*;
use crate::calls::Caller;

#[derive(Default)]
pub(super) struct Writes {
    source: PathBuf,
    before: BTreeMap<String, (CodePiece, String)>,
    changed: BTreeMap<String, (CodePiece, String)>,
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
        PlanHook::Wrote { cwd, writes, .. } => Some((cwd, writes)),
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
    let mut paths = BTreeSet::new();
    if let Some((cwd, writes)) = writes {
        let base =
            crate::plan_runs::resolved(&Path::new(&s.cwd).join(cwd.as_deref().unwrap_or("")));
        for dest in writes {
            let clean = crate::plan_runs::resolved(&base.join(dest));
            if let Some(path) = relative(&src, &clean)
                && !inventory::reserved(&path)
                && !clean.is_dir()
                && checked(&src, &file(&path)).is_ok()
            {
                paths.insert(path);
            }
        }
    }
    let completed = matches!(hook, PlanHook::Wrote { .. });
    let failed_write = matches!(hook, PlanHook::Wrote { failed: true, .. });
    let book = Book::load(root)?;
    for path in &paths {
        for piece in std::iter::once(file(path)).chain(book.symbols(path).cloned()) {
            if let Some(binding) = book.owner(&piece) {
                crate::live::code(core, s, &binding.at, path, completed);
            }
        }
    }
    let mut state = core.registry.runs.remove(&s.id).unwrap_or_default();
    state.source.clone_from(&src);
    let outcome = (|| {
        let mut changes = Vec::new();
        let mut finished = Vec::new();
        for (key, (code, before)) in &state.before {
            let named = paths.contains(path_of(code));
            if completed && !named {
                continue;
            }
            if completed && failed_write {
                finished.push(key.clone());
                continue;
            }
            let after = book.stamp(&src, code)?;
            if before != &after {
                changes.push((key.clone(), after, code.clone(), before.clone()));
                finished.push(key.clone());
            } else if completed || *hook == PlanHook::Stop {
                finished.push(key.clone());
            }
        }
        if !changes.is_empty() {
            effects::write(core, |tx| {
                for (key, hash, ..) in &changes {
                    tx.record_code(p.id, key, hash, &src.to_string_lossy(), s.id)
                        .map_err(effects::stored)?;
                }
                if let Some(id) = s.thought_id
                    && let Some(mut job) = tx.package_job(id).map_err(effects::stored)?
                {
                    let count = job.inherited.len();
                    for (_, _, code, before) in &changes {
                        if before == MISSING
                            && matches!(code, CodePiece::File { .. })
                            && book.owner(code).is_none()
                            && inventory::source_file(&src, path_of(code))
                        {
                            job.inherited.insert(path_of(code).to_owned());
                        }
                    }
                    if job.inherited.len() != count {
                        tx.update_package_job(id, &job).map_err(effects::stored)?;
                    }
                }
                Ok(())
            })?;
            for (key, after, code, before) in changes {
                // Another session may already be poised to edit the same file.
                // Its pending write now starts from the bytes this run produced.
                for other in core
                    .registry
                    .runs
                    .values_mut()
                    .filter(|run| run.source == src)
                {
                    if let Some((_, prior)) = other.before.get_mut(&key) {
                        prior.clone_from(&after);
                    }
                }
                state.changed.entry(key).or_insert((code, before));
            }
            core.registry.signal(p.id);
        }
        for key in finished {
            if let Some((piece, _)) = state.before.remove(&key)
                && let Some(terminal) = s.terminal_id
            {
                crate::live::code_finished(core, terminal, path_of(&piece));
            }
        }
        if writes.is_some() && !completed {
            let ignored = inventory::ignored_set(&src, &paths)?;
            for path in paths.difference(&ignored) {
                if !inventory::source_file(&src, path)
                    && book.owner(&file(path)).is_none()
                    && Path::new(path).extension().is_some()
                {
                    continue;
                }
                for piece in std::iter::once(file(path)).chain(book.symbols(path).cloned()) {
                    let hash = book.stamp(&src, &piece)?;
                    state
                        .before
                        .entry(piece_key(&piece))
                        .or_insert((piece, hash));
                }
            }
        }
        if *hook != PlanHook::Stop {
            return Ok(None);
        }
        let parts = plan::Plan::load(root)?.elements();
        let inherited = match s.thought_id {
            Some(id) => effects::read(core, |tx| tx.package_job(id))?
                .filter(|j| parts.iter().any(|e| e.key == j.part()))
                .map(|j| j.inherited)
                .unwrap_or_default(),
            None => Default::default(),
        };
        let candidates = state
            .changed
            .values()
            .filter(|(c, _)| {
                !book
                    .owner(c)
                    .is_some_and(|b| parts.iter().any(|e| e.key == b.at))
            })
            .map(|(c, _)| path_of(c).to_owned())
            .collect();
        let ignored = inventory::ignored_set(&src, &candidates)?;
        state.loose = state
            .changed
            .values()
            .filter(|(c, before)| {
                !book
                    .owner(c)
                    .is_some_and(|b| parts.iter().any(|e| e.key == b.at))
                    && !inherited.contains(path_of(c))
                    && !ignored.contains(path_of(c))
                    && inventory::source_file(&src, path_of(c))
                    && src.join(path_of(c)).is_file()
                    && book
                        .stamp(&src, c)
                        .is_ok_and(|after| after != *before && !book.fully_named(c, &after))
            })
            .map(|(c, _)| c.clone())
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
