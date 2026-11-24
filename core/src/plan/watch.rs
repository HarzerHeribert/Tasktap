//! “Plan and page”: one native watcher per opened plan. Coalesce filesystem
//! events, read off the service thread, and wake a visible page once per revision.
use super::*;
use crate::{calls::Cx, conn::Link, serve::Core};
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use std::{collections::HashMap, rc::Rc, sync::Arc};
use tokio::sync::{Notify, broadcast};

pub(crate) struct Plans {
    entries: HashMap<ProjectId, Entry>,
    waits: Vec<Wait>,
    /// The wave-one seam for “How agents use the surface”. Package 3
    /// subscribes here for accepted element changes from either writer.
    pub accepted: broadcast::Sender<PlanChanges>,
}
impl Default for Plans {
    fn default() -> Self {
        Self {
            entries: HashMap::new(),
            waits: vec![],
            accepted: broadcast::channel(128).0,
        }
    }
}
struct Entry {
    watcher: RecommendedWatcher,
    paths: HashMap<PathBuf, RecursiveMode>,
    wake: Arc<Notify>,
    last: Option<(Rev, Vec<PlanItem>, BTreeMap<String, String>)>,
}
struct Wait {
    project: ProjectId,
    call: CallId,
    link: Rc<Link>,
    args: ReadPlan,
}

impl Plans {
    pub fn left(&mut self, link: &Rc<Link>) {
        self.waits.retain(|w| !Rc::ptr_eq(&w.link, link));
    }
    pub fn close(&mut self, id: ProjectId) {
        if let Some(entry) = self.entries.remove(&id) {
            entry.wake.notify_one();
        }
        self.waits.retain(|w| {
            if w.project == id {
                w.link.send(&call::PlanRead::reply(
                    w.call,
                    Err(Error::new(Code::Gone, NO_PROJECT)),
                ));
            }
            w.project != id
        });
    }
    pub fn signal(&self, id: ProjectId) {
        if let Some(e) = self.entries.get(&id) {
            e.wake.notify_one();
        }
    }
}

// Keep the root watch when git removes and recreates the whole plan. Watch
// external picture parents too so an editor's atomic rename is observed.
fn paths(entry: &mut Entry, root: &Path, plan: Option<&Plan>) -> Result<(), Error> {
    let mut wanted = HashMap::from([(root.to_owned(), RecursiveMode::NonRecursive)]);
    let dir = files::path(root, ".tasktap")?;
    if dir.is_dir() {
        wanted.insert(dir.clone(), RecursiveMode::Recursive);
    }
    if let Some(plan) = plan {
        for asset in plan.assets.keys() {
            let asset = files::path(root, asset)?;
            if !asset.starts_with(&dir)
                && let Some(parent) = asset.ancestors().skip(1).find(|p| p.is_dir())
            {
                wanted
                    .entry(parent.into())
                    .or_insert(RecursiveMode::NonRecursive);
            }
        }
    }
    for p in entry.paths.keys() {
        if !wanted.contains_key(p) {
            let _ = entry.watcher.unwatch(p);
        }
    }
    for (p, mode) in &wanted {
        if !entry.paths.contains_key(p) {
            entry.watcher.watch(p, *mode).map_err(files::read_err)?;
        }
    }
    entry.paths = wanted;
    Ok(())
}

pub(super) fn open(core: &mut Core, id: ProjectId, root: &Path) -> Result<(), Error> {
    if core.plans.entries.contains_key(&id) {
        return Ok(());
    }
    let wake = Arc::new(Notify::new());
    let signal = wake.clone();
    let watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if !matches!(
            event,
            Ok(notify::Event {
                kind: notify::EventKind::Access(_),
                ..
            })
        ) {
            signal.notify_one();
        }
    })
    .map_err(files::read_err)?;
    let mut entry = Entry {
        watcher,
        paths: HashMap::new(),
        wake: wake.clone(),
        last: None,
    };
    paths(&mut entry, root, None)?;
    core.plans.entries.insert(id, entry);
    let me = core.me.clone();
    let root = root.to_owned();
    let weak = Arc::downgrade(&wake);
    tokio::task::spawn_local(async move {
        loop {
            let Some(wake) = weak.upgrade() else { return };
            wake.notified().await;
            tokio::time::sleep(std::time::Duration::from_millis(16)).await;
            let Some(core) = me.upgrade() else { return };
            if !core
                .borrow()
                .plans
                .entries
                .get(&id)
                .is_some_and(|e| Arc::ptr_eq(&e.wake, &wake))
            {
                return;
            }
            let set = crate::effects::read(&mut core.borrow_mut(), |tx| tx.plan_settings(id));
            let root = root.clone();
            let result = tokio::task::spawn_blocking(move || {
                locked(&root, |p| {
                    p.sync_block(set?.agents_md)?;
                    Ok(p)
                })
            })
            .await;
            let mut core = core.borrow_mut();
            if !core
                .plans
                .entries
                .get(&id)
                .is_some_and(|e| Arc::ptr_eq(&e.wake, &wake))
            {
                return;
            }
            match result.map_err(files::read_err).and_then(|r| r) {
                Ok(plan) => publish(&mut core, id, &plan),
                Err(e) => answer(&mut core, id, Err(e)),
            }
        }
    });
    Ok(())
}
fn answer(core: &mut Core, id: ProjectId, plan: Result<&Plan, Error>) {
    core.plans.waits.retain(|w| {
        if w.project != id
            || plan
                .as_ref()
                .is_ok_and(|p| w.args.since == Some(p.rev) && w.args.cursor.is_none())
        {
            return true;
        }
        let reply = plan
            .clone()
            .and_then(|p| page(id, p, w.args.cursor.as_deref()));
        w.link.send(&call::PlanRead::reply(w.call, reply));
        false
    });
}
fn publish(core: &mut Core, id: ProjectId, plan: &Plan) {
    let Some(entry) = core.plans.entries.get_mut(&id) else {
        return;
    };
    if let Err(e) = paths(entry, &plan.root, Some(plan)) {
        answer(core, id, Err(e));
        return;
    }
    let current = plan.items();
    if let Some((rev, old, hashes)) = &entry.last
        && *rev != plan.rev
    {
        let mut changes = vec![];
        for item in &current {
            let e = &item.element;
            let before = old.iter().find(|i| i.element.key == e.key);
            if before != Some(item) || hashes.get(&e.key) != plan.hashes.get(&e.key) {
                let change = if before.is_none() {
                    "added"
                } else if before.is_some_and(|i| i.agreement != Agreement::Agreed)
                    && item.agreement == Agreement::Agreed
                {
                    "agreed"
                } else {
                    "changed"
                };
                changes.push(ChangedElement {
                    at: e.key.clone(),
                    name: e.name.clone(),
                    change: change.into(),
                    sentence: e.text.clone(),
                });
            }
        }
        for item in old {
            let e = &item.element;
            if !plan.hashes.contains_key(&e.key) {
                changes.push(ChangedElement {
                    at: e.key.clone(),
                    name: e.name.clone(),
                    change: "removed".into(),
                    sentence: String::new(),
                });
            }
        }
        if !changes.is_empty() {
            let _ = core.plans.accepted.send(PlanChanges {
                project_id: id,
                rev: plan.rev,
                changes,
            });
        }
    }
    entry.last = Some((plan.rev, current, plan.hashes.clone()));
    answer(core, id, Ok(plan));
}
pub(super) fn read(cx: &mut Cx, p: Project, args: ReadPlan) -> Result<(), Error> {
    let id = p.id;
    open(cx.core, id, Path::new(&p.folder))?;
    cx.core.plans.waits.retain(|w| {
        if Rc::ptr_eq(cx.link, &w.link) {
            w.link.send(&call::PlanRead::reply(
                w.call,
                Err(Error::new(Code::Gone, "A new plan read replaced this one.")),
            ));
            false
        } else {
            true
        }
    });
    cx.core.plans.waits.push(Wait {
        project: id,
        link: cx.link.clone(),
        call: cx.id,
        args,
    });
    cx.core.plans.signal(id);
    Ok(())
}
fn page(id: ProjectId, plan: &Plan, cursor: Option<&str>) -> Result<PlanPage, Error> {
    let mut index = 0;
    if let Some(cursor) = cursor {
        let (rev, pos) = cursor.split_once('/').ok_or_else(conflict)?;
        if rev != plan.rev.get().to_string() {
            return Err(conflict());
        }
        index = pos.parse().map_err(|_| conflict())?;
    }
    let items = plan.items();
    let total = items.len() + plan.proposals.len();
    if index > total {
        return Err(conflict());
    }
    let mut page = PlanPage {
        project_id: id,
        rev: plan.rev,
        items: vec![],
        proposals: vec![],
        next: None,
    };
    let mut bytes = 256;
    for i in index..total {
        let size = if i < items.len() {
            json_len(&items[i])
        } else {
            json_len(&plan.proposals[i - items.len()])
        };
        if bytes + size + 1 > MAX_FRAME {
            if i == index {
                return Err(invalid("A plan element is too large for a page."));
            }
            page.next = Some(format!("{}/{}", plan.rev.get(), i));
            break;
        }
        bytes += size + 1;
        if i < items.len() {
            page.items.push(items[i].clone());
        } else {
            page.proposals.push(plan.proposals[i - items.len()].clone());
        }
    }
    Ok(page)
}
