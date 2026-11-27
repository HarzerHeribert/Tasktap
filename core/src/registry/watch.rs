//! “Changed outside Tasktap”: an open Project tab sleeps until a source or ownership file changes.
use super::*;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};

pub(super) struct Changes {
    watcher: RecommendedWatcher,
    paths: BTreeMap<PathBuf, Option<std::time::SystemTime>>,
    generation: u64,
    waiting: Vec<(Rc<crate::conn::Link>, CallId)>,
}

// A directory can acquire its first source while Registry is open. Find
// these directories off the core thread, pruning Git ignores at each depth.
pub(super) fn directories(root: &Path) -> Result<BTreeSet<PathBuf>, Error> {
    let mut found = BTreeSet::new();
    let mut layer = vec![root.to_path_buf()];
    while !layer.is_empty() {
        let mut next = BTreeSet::new();
        for parent in layer.drain(..) {
            for item in fs::read_dir(parent).map_err(failed)? {
                let item = item.map_err(failed)?;
                if item.file_type().map_err(failed)?.is_dir()
                    && let Some(rel) = relative(root, &item.path())
                    && !inventory::reserved(&rel)
                {
                    next.insert(rel);
                }
            }
        }
        let ignored = inventory::ignored_set(root, &next)?;
        for rel in next.difference(&ignored) {
            let dir = root.join(rel);
            found.insert(dir.clone());
            layer.push(dir);
        }
    }
    Ok(found)
}

impl Registry {
    // Watch the source directories and individually mapped files. An ignored build
    // directory can contain many more files than the project itself.
    pub(super) fn paths(
        &mut self,
        id: ProjectId,
        root: &Path,
        rows: &[RegistryEntry],
        directories: BTreeSet<PathBuf>,
    ) -> Result<(), Error> {
        let Some(w) = self.watches.get_mut(&id) else {
            return Ok(());
        };
        let mut wanted = BTreeSet::from([
            root.to_path_buf(),
            root.join(".tasktap/project"),
            root.join(FILE),
            root.join(".gitignore"),
        ]);
        for dir in directories {
            wanted.insert(dir.join(".gitignore"));
            wanted.insert(dir);
        }
        for row in rows {
            let path = root.join(path_of(&row.code));
            if row.ownership != CodeOwnership::NoPartYet {
                wanted.insert(path.clone());
            }
            for parent in path.ancestors().skip(1).take_while(|p| p.starts_with(root)) {
                if !wanted.insert(parent.to_owned()) {
                    break;
                }
                wanted.insert(parent.join(".gitignore"));
            }
        }
        w.paths.retain(|p, _| {
            if wanted.contains(p) {
                return true;
            }
            let _ = w.watcher.unwatch(p);
            false
        });
        let mut added = false;
        for path in wanted {
            if path != root
                && !relative(root, &path).is_some_and(|rel| plan::files::path(root, &rel).is_ok())
            {
                if w.paths.remove(&path).is_some() {
                    let _ = w.watcher.unwatch(&path);
                }
                continue;
            }
            let Ok(meta) = path.symlink_metadata() else {
                w.paths.remove(&path);
                continue;
            };
            if meta.is_symlink() {
                continue;
            }
            let birth = meta.created().ok();
            if w.paths.get(&path) == Some(&birth) {
                continue;
            }
            if w.paths.contains_key(&path) {
                let _ = w.watcher.unwatch(&path);
            }
            if let Err(e) = w.watcher.watch(&path, RecursiveMode::NonRecursive) {
                if !path.exists() {
                    continue;
                }
                return Err(failed(e));
            }
            w.paths.insert(path, birth);
            added = true;
        }
        if added {
            self.signal(id);
        }
        Ok(())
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
            let folder = root.clone();
            let mut watcher = RecommendedWatcher::new(
                move |e: notify::Result<notify::Event>| {
                    if e.is_ok_and(|e| {
                        !matches!(e.kind, notify::EventKind::Access(_))
                            && e.paths.iter().any(|path| {
                                relative(&folder, path).is_some_and(|p| {
                                    p.starts_with(".tasktap/project/")
                                        || p == ".tasktap/project"
                                        || p.ends_with(".gitignore")
                                        || p.ends_with(".git/index")
                                        || !inventory::reserved(&p)
                                })
                            })
                    }) {
                        let _ = tx.try_send(());
                    }
                },
                notify::Config::default().with_follow_symlinks(false),
            )
            .map_err(failed)?;
            watcher
                .watch(&root, RecursiveMode::NonRecursive)
                .map_err(failed)?;
            slot.insert(Changes {
                watcher,
                paths: BTreeMap::from([(
                    root.clone(),
                    fs::metadata(&root).ok().and_then(|m| m.created().ok()),
                )]),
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
        let root = std::env::temp_dir().join(format!("tasktap-watch-dirs-{}", std::process::id()));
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
