//! “Plan and page” and “The code registry” need wakeups for a known set of
//! names. Registration is optional. A failed registration releases the whole
//! set so that reading or saving the project can use those handles instead.
use std::{
    collections::BTreeMap,
    io,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
};

pub(crate) struct Paths {
    native: Option<native::Watcher>,
    installed: BTreeMap<PathBuf, Identity>,
    failed: Arc<AtomicBool>,
    label: &'static str,
    wake: Arc<dyn Fn() + Send + Sync>,
    warned: bool,
    retry: Option<std::time::Instant>,
}

#[cfg(unix)]
type Identity = (u64, u64);
#[cfg(unix)]
fn identity(m: &std::fs::Metadata) -> Identity {
    use std::os::unix::fs::MetadataExt;
    (m.dev(), m.ino())
}
#[cfg(not(unix))]
type Identity = Option<std::time::SystemTime>;
#[cfg(not(unix))]
fn identity(m: &std::fs::Metadata) -> Identity {
    m.created().ok()
}

impl Paths {
    pub fn new(label: &'static str, wake: impl Fn() + Send + Sync + 'static) -> Self {
        Self {
            native: None,
            installed: Default::default(),
            failed: Default::default(),
            label,
            wake: Arc::new(wake),
            warned: false,
            retry: None,
        }
    }

    // A path may disappear between reading its metadata and registering it.
    // Its watched parent reports a later replacement. A fresh set always
    // wakes once, covering a change between the snapshot and registration.
    pub fn update(&mut self, wanted: &std::collections::BTreeSet<PathBuf>, limit: usize) {
        if self.retry.is_some_and(|t| std::time::Instant::now() < t) {
            return;
        }
        if let Err(error) = self.install(wanted, limit) {
            self.native = None;
            self.installed.clear();
            if !self.warned {
                eprintln!("{} changes will be read on demand: {error}", self.label);
                self.warned = true;
            }
            self.retry = Some(std::time::Instant::now() + std::time::Duration::from_secs(1));
        }
    }

    pub fn on_demand(&self) -> bool {
        self.native.is_none()
    }

    fn install(
        &mut self,
        wanted: &std::collections::BTreeSet<PathBuf>,
        limit: usize,
    ) -> io::Result<()> {
        if self.failed.swap(false, Ordering::AcqRel) {
            return Err(io::Error::other("the filesystem stopped sending changes"));
        }
        if wanted.len() > limit {
            return Err(io::Error::other("the live watch limit was reached"));
        }
        if self.native.is_none() {
            self.native = Some(native::Watcher::new(
                self.wake.clone(),
                self.failed.clone(),
            )?);
        }
        let native = self.native.as_mut().unwrap();
        self.installed.retain(|path, _| {
            if wanted.contains(path) {
                true
            } else {
                native.remove(path);
                false
            }
        });
        let mut added = false;
        for path in wanted {
            let metadata = match path.symlink_metadata() {
                Ok(m) if !m.is_symlink() => Some(identity(&m)),
                Ok(_) => None,
                Err(e) if e.kind() == io::ErrorKind::NotFound => None,
                Err(e) => return Err(e),
            };
            if self.installed.get(path) == metadata.as_ref() {
                continue;
            }
            if self.installed.remove(path).is_some() {
                native.remove(path);
            }
            if let Some(id) = metadata {
                match native.add(path) {
                    Ok(()) => {
                        self.installed.insert(path.clone(), id);
                        added = true;
                    }
                    Err(_) if !path.exists() => (),
                    Err(e) => return Err(e),
                }
            }
        }
        if added {
            (self.wake)();
        }
        self.retry = None;
        Ok(())
    }
}

// Directory notifications include immediate children's writes on Linux and
// Windows. macOS vnode notifications also need the file for an in-place save.
pub(crate) fn file(paths: &mut std::collections::BTreeSet<PathBuf>, path: &Path) {
    if let Some(parent) = path.parent() {
        paths.insert(parent.into());
    }
    #[cfg(target_os = "macos")]
    {
        paths.insert(path.into());
    }
}

#[cfg(not(target_os = "macos"))]
mod native {
    use super::*;
    use notify::{RecommendedWatcher, RecursiveMode, Watcher as _};

    pub struct Watcher(RecommendedWatcher);
    impl Watcher {
        pub fn new(wake: Arc<dyn Fn() + Send + Sync>, failed: Arc<AtomicBool>) -> io::Result<Self> {
            RecommendedWatcher::new(
                move |event: notify::Result<notify::Event>| {
                    match event {
                        Ok(e) if matches!(e.kind, notify::EventKind::Access(_)) => return,
                        Err(_) => failed.store(true, Ordering::Release),
                        _ => (),
                    }
                    wake();
                },
                notify::Config::default().with_follow_symlinks(false),
            )
            .map(Self)
            .map_err(io::Error::other)
        }
        pub fn add(&mut self, path: &Path) -> io::Result<()> {
            self.0
                .watch(path, RecursiveMode::NonRecursive)
                .map_err(io::Error::other)
        }
        pub fn remove(&mut self, path: &Path) {
            let _ = self.0.unwatch(path);
        }
    }
}

#[cfg(target_os = "macos")]
#[path = "sys/vnode.rs"]
mod native;
