//! “Changed outside Align52”: an open Project tab sleeps until a source or ownership file changes.
use super::*;
use crate::watch::{self as watches, Paths};

const LIMIT: usize = 64;
const DEPTH: usize = 6;

pub(super) struct Changes {
    watcher: Paths,
    generation: u64,
    waiting: Vec<(Rc<crate::conn::Link>, CallId)>,
}

// A directory can acquire its first source while Registry is open. Find
// these directories off the core thread, pruning Git ignores at each depth.
pub(super) fn directories(root: &Path) -> Result<BTreeSet<PathBuf>, Error> {
    let mut found = BTreeSet::new();
    let mut layer = vec![root.to_owned()];
    let mut remaining = 512;
    for _ in 0..DEPTH {
        let mut next = BTreeSet::new();
        for parent in layer.drain(..) {
            for item in fs::read_dir(parent).map_err(failed)?.take(remaining) {
                remaining -= 1;
                let item = item.map_err(failed)?;
                if item.file_type().map_err(failed)?.is_dir()
                    && let Some(rel) = relative(root, &item.path())
                    && !inventory::excluded_dir(&rel)
                {
                    next.insert(rel);
                }
            }
            if remaining == 0 {
                break;
            }
        }
        let ignored = inventory::ignored_set(root, &next)?;
        for rel in next.difference(&ignored) {
            let dir = root.join(rel);
            if dir.join(".git").exists() {
                continue;
            }
            found.insert(dir.clone());
            layer.push(dir);
            if found.len() == 24 {
                break;
            }
        }
        if layer.is_empty() || remaining == 0 || found.len() == 24 {
            break;
        }
    }
    Ok(found)
}

// “The code registry”: mapped pieces have first claim on live updates.
// Then watch source folders and a few nearby folders for their first file.
// Reading Map code always compares the full inventory, including overflow.
pub(super) fn selected(root: &Path, rows: &[RegistryEntry]) -> Result<BTreeSet<PathBuf>, Error> {
    let directories = directories(root)?;
    let mut wanted = BTreeSet::from([root.to_owned()]);
    watches::file(&mut wanted, &root.join(FILE));
    watches::file(&mut wanted, &root.join(".gitignore"));
    for owned in [true, false] {
        for row in rows
            .iter()
            .filter(|r| (r.ownership != CodeOwnership::NoPartYet) == owned)
        {
            let rel = path_of(&row.code).trim_end_matches('/');
            let path = root.join(rel);
            if rel.split('/').count() > DEPTH + 1 || inventory::reserved(rel) {
                continue;
            }
            if wanted.len() + 2 > LIMIT {
                return Ok(wanted);
            }
            if matches!(row.code, CodePiece::Folder { .. }) {
                wanted.insert(path);
            } else if owned {
                watches::file(&mut wanted, &path);
            } else if let Some(parent) = path.parent() {
                wanted.insert(parent.into());
            }
        }
    }
    for dir in directories {
        if wanted.len() + 2 > LIMIT {
            break;
        }
        wanted.insert(dir.clone());
        if dir.join(".gitignore").is_file() {
            watches::file(&mut wanted, &dir.join(".gitignore"));
        }
    }
    Ok(wanted)
}

impl Registry {
    pub(super) fn paths(&mut self, id: ProjectId, dirs: Result<BTreeSet<PathBuf>, Error>) {
        if let Some(w) = self.watches.get_mut(&id) {
            match dirs {
                Ok(dirs) => w.watcher.update(&dirs, LIMIT),
                Err(e) => w
                    .watcher
                    .degrade(e.details.as_deref().unwrap_or(&e.message)),
            }
        }
    }
    pub(crate) fn signal(&mut self, id: ProjectId) {
        if let Some(w) = self.watches.get_mut(&id) {
            w.generation += 1;
            for (link, call) in w.waiting.drain(..) {
                link.send(&call::RegistryWatch::reply(
                    call,
                    Ok(w.generation.to_string()),
                ));
            }
        }
    }
    pub(crate) fn left(&mut self, link: &Rc<crate::conn::Link>) {
        for w in self.watches.values_mut() {
            w.waiting.retain(|(l, _)| !Rc::ptr_eq(l, link));
        }
    }
    pub(crate) fn close(&mut self, id: ProjectId) {
        if let Some(w) = self.watches.remove(&id) {
            for (link, call) in w.waiting {
                link.send(&call::RegistryWatch::reply(
                    call,
                    Err(Error::new(Code::Gone, "The project closed.")),
                ));
            }
        }
        self.pages.remove(&id);
        self.hints.remove(&id);
    }
}
pub(crate) fn watch(cx: &mut Cx, a: WatchCode) -> Option<Control> {
    let result = (|| {
        let p = plan::project(cx, Some(a.project_id))?;
        if let std::collections::hash_map::Entry::Vacant(slot) =
            cx.core.registry.watches.entry(p.id)
        {
            let (tx, mut rx) = tokio::sync::mpsc::channel::<()>(1);
            let root = PathBuf::from(&p.folder);
            let mut watcher = Paths::new("Map code", move || {
                let _ = tx.try_send(());
            });
            watcher.update(&BTreeSet::from([root]), LIMIT);
            slot.insert(Changes {
                watcher,
                generation: 1,
                waiting: Vec::new(),
            });
            let me = cx.core.me.clone();
            tokio::task::spawn_local(async move {
                while rx.recv().await.is_some() {
                    tokio::time::sleep(std::time::Duration::from_millis(150)).await;
                    while rx.try_recv().is_ok() {}
                    let Some(core) = me.upgrade() else { break };
                    core.borrow_mut().registry.signal(p.id);
                }
            });
        }
        let w = cx.core.registry.watches.get_mut(&p.id).unwrap();
        let version = w.generation.to_string();
        if a.since.as_ref() != Some(&version) {
            return Ok(Some(version));
        }
        w.waiting.retain(|(link, id)| {
            if !Rc::ptr_eq(link, cx.link) {
                return true;
            }
            link.send(&call::RegistryWatch::reply(
                *id,
                Err(Error::new(Code::Gone, "A newer registry watch is open.")),
            ));
            false
        });
        w.waiting.push((cx.link.clone(), cx.id));
        Ok(None)
    })();
    result
        .transpose()
        .map(|r| call::RegistryWatch::reply(cx.id, r))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn watchers_include_empty_source_folders_and_skip_ignored_folders() {
        let root =
            align52_test_folder::root().join(format!("align52-watch-dirs-{}", std::process::id()));
        fs::create_dir_all(root.join("src/empty")).unwrap();
        fs::create_dir_all(root.join("build/omitted")).unwrap();
        assert!(
            std::process::Command::new("git")
                .args(["init", "-q"])
                .current_dir(&root)
                .status()
                .unwrap()
                .success()
        );
        fs::write(root.join(".gitignore"), "build/\n").unwrap();
        let dirs = directories(&root).unwrap();
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(
            dirs,
            BTreeSet::from([root.join("src"), root.join("src/empty")])
        );
    }
}
