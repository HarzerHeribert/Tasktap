//! “Plan and page”: one native watcher per opened plan. Coalesce filesystem
//! events, read off the service thread, and wake a visible page once per revision.
use super::*;
use crate::watch::{self as watches, Paths};
use crate::{calls::Cx, conn::Link, serve::Core};
use std::collections::BTreeSet;
use std::{collections::HashMap, rc::Rc, sync::Arc};
use tokio::sync::Notify;

#[derive(Default)]
pub(crate) struct Plans {
    entries: HashMap<ProjectId, Entry>,
    waits: Vec<Wait>,
}
struct Entry {
    watcher: Paths,
    settings: tokio::sync::watch::Sender<ProjectSettings>,
    wake: Arc<Notify>,
    observed: Option<std::time::Instant>,
    last: Option<(Rev, Vec<PlanItem>, BTreeMap<String, String>)>,
    challenges: Option<challenge::History>,
}
struct Wait {
    requested: std::time::Instant,
    project: ProjectId,
    call: CallId,
    link: Rc<Link>,
    args: ReadPlan,
    device: Option<DeviceId>,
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
    pub(super) fn options(&self, id: ProjectId) -> tokio::sync::watch::Receiver<ProjectSettings> {
        self.entries[&id].settings.subscribe()
    }
    pub(super) fn set_options(&self, id: ProjectId, options: ProjectSettings) {
        self.entries[&id].settings.send_replace(options);
    }
    pub fn signal(&self, id: ProjectId) {
        if let Some(e) = self.entries.get(&id) {
            e.wake.notify_one();
        }
    }
}

// “The project's folder”: the reader knows every plan document and asset.
// Watch those names and the directories where a first entry can appear.
// Record receipts are immutable. One directory reports all their arrivals.
fn paths(root: &Path, plan: Option<&Plan>) -> BTreeSet<PathBuf> {
    let mut wanted = BTreeSet::new();
    let Ok(dir) = files::path(root, DIR) else {
        return BTreeSet::from([root.into()]);
    };
    // Keep the nearest existing parent when a checkout removes the plan.
    if let Some(parent) = dir
        .ancestors()
        .take_while(|p| p.starts_with(root))
        .find(|p| p.is_dir())
    {
        wanted.insert(parent.into());
    }
    let git = crate::isolate::record(root).unwrap_or_else(|| root.join(".git"));
    if git.is_dir() {
        watches::file(&mut wanted, &git.join("HEAD"));
    }
    for sub in [
        "flow",
        "states",
        "look",
        "packages",
        "proposals",
        "board",
        "board/pins",
        "record",
    ] {
        if let Ok(path) = files::path(root, &format!("{DIR}/{sub}"))
            && path.is_dir()
        {
            wanted.insert(path);
        }
    }
    if let Some(plan) = plan {
        for file in [
            "agreements.json",
            "challenges.json",
            "board/places.jsonl",
            "code.json",
        ] {
            watches::file(&mut wanted, &dir.join(file));
        }
        for doc in &plan.docs {
            watches::file(&mut wanted, &dir.join(&doc.file));
        }
        for p in &plan.proposals {
            if !plan.staged.contains(&p.id) {
                watches::file(&mut wanted, &dir.join(proposal_file(p.id)));
            }
        }
        for key in plan.board.pins.keys() {
            if let Ok(file) = board::pin_file(key) {
                watches::file(&mut wanted, &dir.join(file));
            }
        }
        for asset in plan.assets.keys() {
            if let Ok(path) = files::path(root, asset) {
                watches::file(&mut wanted, &path);
                if let Some(existing) = path
                    .ancestors()
                    .skip(1)
                    .take_while(|p| p.starts_with(root))
                    .find(|p| p.is_dir())
                {
                    wanted.insert(existing.into());
                }
            }
        }
    }
    wanted
}

// Opening an existing plan also keeps its block current when the person's
// terminal is the only visible tab. Its first read opens an empty project.
pub(crate) fn existing(core: &mut Core, p: &Project) {
    let root = Path::new(&p.folder);
    if p.open
        && p.kind == ProjectKind::Folder
        && root.join(DIR).is_dir()
        && open(core, p.id, root).is_ok()
    {
        core.plans.signal(p.id);
    }
}
pub(crate) fn start(core: &mut Core) {
    if let Ok(projects) = crate::effects::read(core, |tx| tx.projects()) {
        for p in projects {
            existing(core, &p);
        }
    }
}

pub(super) fn open(core: &mut Core, id: ProjectId, root: &Path) -> Result<(), Error> {
    if core.plans.entries.contains_key(&id) {
        return Ok(());
    }
    let data = core.terminals.data().to_owned();
    let wake = Arc::new(Notify::new());
    let signal = wake.clone();
    let watcher = Paths::new("Plan", move || signal.notify_one());
    let (settings, options) =
        tokio::sync::watch::channel(crate::effects::read(core, |tx| tx.plan_settings(id))?);
    let mut entry = Entry {
        settings,
        watcher,
        wake: wake.clone(),
        last: None,
        challenges: None,
        observed: None,
    };
    entry.watcher.update(&paths(root, None), 96);
    core.plans.entries.insert(id, entry);
    let me = core.me.clone();
    let root = root.to_owned();
    let weak = Arc::downgrade(&wake);
    tokio::task::spawn_local(async move {
        let mut previous = None;
        let mut pending_settings = false;
        loop {
            let Some(wake) = weak.upgrade() else { return };
            let waiting = me.upgrade().is_some_and(|core| {
                let core = core.borrow();
                core.plans
                    .entries
                    .get(&id)
                    .is_some_and(|e| e.watcher.on_demand())
                    && core.plans.waits.iter().any(|w| w.project == id)
            });
            if waiting {
                let _ =
                    tokio::time::timeout(std::time::Duration::from_secs(2), wake.notified()).await;
            } else {
                wake.notified().await;
            }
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
            let options = options.clone();
            let root = root.clone();
            let data = data.clone();
            let result = tokio::task::spawn_blocking(move || {
                checkout_read(&root, &data, |p, observed| {
                    if let Err(e) = observed {
                        eprintln!("Could not observe the project record: {}", e.message);
                    }
                    let sync = if pending_settings || previous.is_some_and(|rev| rev != p.rev) {
                        p.sync_settings(&options.borrow())
                    } else {
                        Ok(())
                    };
                    Ok((p, sync))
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
                Ok((plan, sync)) => {
                    pending_settings = sync.is_err();
                    if let Err(e) = sync {
                        eprintln!("Project settings need attention: {}", e.message);
                    }
                    previous = Some(plan.rev);
                    publish(&mut core, id, &plan);
                }
                Err(e) => answer(&mut core, id, Err(e)),
            }
        }
    });
    Ok(())
}
fn answer(core: &mut Core, id: ProjectId, plan: Result<&Plan, Error>) {
    let devices: BTreeSet<_> = core
        .plans
        .waits
        .iter()
        .filter(|w| w.project == id)
        .filter_map(|w| w.device)
        .collect();
    let mut seen = BTreeMap::new();
    for d in devices {
        seen.insert(d, crate::effects::read(core, |tx| tx.seen_writes(d, id)));
    }
    core.plans.waits.retain(|w| {
        let seen = w.device.and_then(|d| seen.get(&d));
        let acknowledged = seen.and_then(|r| r.as_ref().ok());
        let version = plan
            .as_ref()
            .ok()
            .and_then(|p| p.record_version.clone())
            .unwrap_or_default();
        let version = match acknowledged {
            Some(map) if !map.is_empty() => format!(
                "{version}/{}",
                agreement::digest(&serde_json::to_vec(map).unwrap())
            ),
            _ => version,
        };
        // “Plan and page”: a read requested after an editor save must not be
        // answered by a snapshot which was already in progress at the time.
        if w.project != id
            || plan.as_ref().is_ok_and(|p| p.observed < w.requested)
            || plan.as_ref().is_ok_and(|p| {
                w.args.since == Some(p.rev)
                    && w.args.cursor.is_none()
                    && w.args.since_record.as_deref().is_none_or(|v| v == version)
            })
        {
            return true;
        }
        let reply = plan.clone().and_then(|p| {
            if let Some(Err(e)) = seen {
                return Err(e.clone());
            }
            let mut page = page(id, p, w.args.cursor.as_deref(), acknowledged)?;
            page.record_version = Some(version);
            Ok(page)
        });
        w.link.send(&call::PlanRead::reply(w.call, reply));
        false
    });
}
/// Both the writer and the watcher publish here. Seed a project's first
/// comparison with what the writer actually replaced, including a change
/// made before any window has requested the project's first page.
pub(super) fn written(core: &mut Core, id: ProjectId, before: &Plan, after: &Plan) {
    if let Some(entry) = core.plans.entries.get_mut(&id)
        && entry.last.is_none()
    {
        entry.last = Some((before.rev, before.items(), before.hashes.clone()));
    }
    core.registry.signal(id);
    publish(core, id, after);
    core.plans.signal(id);
}
fn publish(core: &mut Core, id: ProjectId, plan: &Plan) {
    let Some(entry) = core.plans.entries.get_mut(&id) else {
        return;
    };
    if entry.observed.is_some_and(|at| at > plan.observed) {
        core.plans.signal(id);
        return;
    }
    entry.observed = Some(plan.observed);
    entry.watcher.update(&paths(&plan.root, Some(plan)), 96);
    let current = plan.items();
    let mut changes = vec![];
    let mut ready = Vec::new();
    if let Some((rev, old, hashes)) = &entry.last
        && *rev != plan.rev
    {
        let prior: HashMap<_, _> = old.iter().map(|i| (i.element.key.as_str(), i)).collect();
        for item in &current {
            let e = &item.element;
            let before = prior.get(e.key.as_str()).copied();
            let ready_package = |e: &PlanElement| matches!(&e.body, ElementBody::Package { package, .. } if package.state == PackageState::Ready);
            if ready_package(e)
                && item.agreement != Agreement::Changed
                && !before
                    .is_some_and(|i| ready_package(&i.element) && i.agreement != Agreement::Changed)
            {
                ready.push(e.key.clone());
            }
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
    }
    if let Some(previous) = &entry.challenges {
        changes.extend(plan.challenges.changes(previous, &current));
    }
    entry.challenges = Some(plan.challenges.clone());
    let touched = if changes.is_empty() {
        HashSet::new()
    } else {
        let old = entry
            .last
            .as_ref()
            .map_or(&[][..], |(_, items, _)| items.as_slice());
        stages::touched_parts(old, &current, &changes)
    };
    if entry
        .last
        .as_ref()
        .is_none_or(|(rev, _, _)| *rev != plan.rev)
    {
        let pending = plan.proposals.iter().map(|proposal| proposal.id).collect();
        if let Err(error) = crate::effects::write(core, |tx| {
            tx.settle_picture_marks(id, &pending)
                .map_err(crate::effects::stored)
        }) {
            answer(core, id, Err(error));
            return;
        }
    }
    if !changes.is_empty() {
        let now = core.seams.now();
        if let Err(error) = crate::effects::write(core, |tx| {
            for part in &touched {
                tx.mark_part_changed(id, part, now)
                    .map_err(crate::effects::stored)?;
            }
            // Home reads the current stage again when a folder revision changes.
            if let Some(project) = tx.project(id).map_err(crate::effects::stored)? {
                tx.update_project(&project)
                    .map_err(crate::effects::stored)?;
            }
            Ok(())
        }) {
            core.plans.signal(id);
            answer(core, id, Err(error));
            return;
        }
        let batch = PlanChanges {
            project_id: id,
            rev: plan.rev,
            changes,
        };
        if let Err(error) = crate::plan_runs::publish(core, batch) {
            core.plans.signal(id);
            answer(core, id, Err(error));
            return;
        }
    }
    core.plans.entries.get_mut(&id).unwrap().last = Some((plan.rev, current, plan.hashes.clone()));
    for at in ready {
        crate::helper::check_package(
            core,
            FreshEyes {
                project_id: id,
                at: at.clone(),
                result: None,
            },
            format!("ready-{at}"),
        );
    }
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
        requested: std::time::Instant::now(),
        project: id,
        link: cx.link.clone(),
        call: cx.id,
        args,
        device: match cx.who {
            crate::calls::Caller::Device(d) => Some(d),
            _ => None,
        },
    });
    cx.core.plans.signal(id);
    Ok(())
}
fn page(
    id: ProjectId,
    plan: &Plan,
    cursor: Option<&str>,
    seen: Option<&BTreeMap<String, String>>,
) -> Result<PlanPage, Error> {
    let mut index = 0;
    if let Some(cursor) = cursor {
        let (rev, pos) = cursor.split_once('/').ok_or_else(conflict)?;
        if rev != plan.rev.get().to_string() {
            return Err(conflict());
        }
        index = pos.parse().map_err(|_| conflict())?;
    }
    let items = plan.items();
    let end_proposals = items.len() + plan.proposals.len();
    let board: Vec<_> = plan.board.items.values().collect();
    let end_board = end_proposals + board.len();
    let challenges: Vec<_> = plan.challenges.points().collect();
    let total = end_board + challenges.len();
    if index > total {
        return Err(conflict());
    }
    let mut page = PlanPage {
        unseen: Some(Vec::new()),
        record_version: plan.record_version.clone(),
        project_id: id,
        rev: plan.rev,
        items: vec![],
        proposals: vec![],
        board: vec![],
        challenges: vec![],
        next: None,
    };
    let mut bytes = 256;
    for i in index..total {
        // “Hands on the board”. Credit the writer of a legacy pin on the page.
        // The stored board and the inverse of a paste retain the original JSON.
        let board_item = (end_proposals..end_board).contains(&i).then(|| {
            let mut item = board[i - end_proposals].clone();
            if let Some(pin) = &mut item.pin
                && pin.author.is_none()
            {
                pin.author = if pin.placed_by_person == Some(true) {
                    Some(PlanAuthor::Person)
                } else {
                    pin.agent.clone().map(|agent| PlanAuthor::Agent { agent })
                };
            }
            item
        });
        let key = items
            .get(i)
            .map(|i| i.element.key.as_str())
            .or_else(|| board_item.as_ref().map(|item| item.key.as_str()));
        let mark = key.and_then(|at| {
            let record = plan.latest.get(at)?.as_ref()?;
            (seen?.get(at) != Some(record)).then(|| SeenWrite {
                at: at.into(),
                record: record.clone(),
            })
        });
        let size = mark.as_ref().map_or(0, |m| json_len(m) + 1)
            + if i < items.len() {
                json_len(&items[i])
            } else if i >= end_board {
                json_len(challenges[i - end_board])
            } else if let Some(item) = &board_item {
                json_len(item)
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
        if let Some(mark) = mark
            && !page.unseen.as_ref().unwrap().contains(&mark)
        {
            page.unseen.as_mut().unwrap().push(mark);
        }
        if i < items.len() {
            page.items.push(items[i].clone());
        } else if i >= end_board {
            page.challenges.push(challenges[i - end_board].clone());
        } else if let Some(item) = board_item {
            page.board.push(item);
        } else {
            page.proposals.push(plan.proposals[i - items.len()].clone());
        }
    }
    Ok(page)
}

pub(crate) fn seen(cx: &mut Cx, args: SeeWrites) -> Result<Empty, Error> {
    let p = project(cx, Some(args.project_id))?;
    let crate::calls::Caller::Device(device) = cx.who else {
        return Err(invalid("A device marks the plan seen."));
    };
    let plan = Plan::load(Path::new(&p.folder))?;
    let writes: Vec<_> = args
        .writes
        .into_iter()
        .filter(|w| plan.latest.get(&w.at).and_then(Option::as_ref) == Some(&w.record))
        .collect();
    crate::effects::write(cx.core, |tx| {
        tx.see_writes(device, p.id, &writes)
            .map_err(crate::effects::stored)
    })?;
    cx.core.plans.signal(p.id);
    Ok(Empty {})
}

pub(crate) fn needs(_: &mut Cx, _: ReadHomeNeeds) -> Result<HomeNeedsPage, Error> {
    Ok(HomeNeedsPage {
        needs: vec![],
        next: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_linked_checkout_watches_its_own_head_directory() {
        let root = crate::plan::review_tests::Folder::new();
        let git = root.0.join("worktree-metadata");
        fs::create_dir(&git).unwrap();
        fs::write(root.0.join(".git"), "gitdir: worktree-metadata\n").unwrap();
        assert!(paths(&root.0, None).contains(&fs::canonicalize(git).unwrap()));
    }
}
