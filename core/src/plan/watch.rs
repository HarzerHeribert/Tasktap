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
    writes: Writes,
    watcher: Paths,
    pins: BTreeMap<String, BoardItem>,
    files: PlanActivity,
    source_paths: BTreeSet<PathBuf>,
    settings: tokio::sync::watch::Sender<ProjectSettings>,
    wake: Arc<Notify>,
    observed: Option<std::time::Instant>,
    last: Option<(Rev, Vec<PlanItem>, BTreeMap<String, String>)>,
    challenges: Option<challenge::History>,
}
// A watcher may finish reading a commit before the writer's reply runs.
// Keep the author and both versions together under the same project lock.
struct Written {
    before: Plan,
    after: Plan,
    writer: Option<SessionId>,
}
#[derive(Clone, Default)]
pub(super) struct Writes(Arc<std::sync::Mutex<Vec<Written>>>);
impl Writes {
    pub(super) fn record(&self, before: Plan, after: Plan, writer: Option<SessionId>) {
        self.0.lock().unwrap().push(Written {
            before,
            after,
            writer,
        });
    }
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
    pub(super) fn writes(&self, id: ProjectId) -> Writes {
        self.entries[&id].writes.clone()
    }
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
        writes: Writes::default(),
        watcher,
        pins: BTreeMap::new(),
        files: PlanActivity::default(),
        source_paths: BTreeSet::new(),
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
            let pictures = core.borrow().plan_runs.pictures(id);
            let loose: Vec<_> = core
                .borrow()
                .registry
                .loose
                .values()
                .flatten()
                .filter(|f| f.project == id)
                .cloned()
                .collect();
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
                    let mut files = PlanActivity::default();
                    let mut paths = BTreeSet::new();
                    for pic in pictures
                        .iter()
                        .filter(|pic| p.assets.contains_key(&pic.file))
                    {
                        watches::file(&mut paths, &pic.source);
                        if pic.differs() {
                            files.different.push(pic.file.clone());
                        }
                    }
                    files.different.sort();
                    let (unplaced, resolved) = if loose.is_empty() {
                        (Vec::new(), Vec::new())
                    } else {
                        crate::registry::unplaced(&root, &loose, &p.elements())?
                    };
                    for f in unplaced {
                        let path = crate::registry::path_of(&f.code);
                        watches::file(&mut paths, &f.source.join(path));
                        let agents = files.unplaced.entry(path.into()).or_default();
                        if !agents.contains(&f.author) {
                            agents.push(f.author);
                        }
                    }
                    for agents in files.unplaced.values_mut() {
                        agents.sort_by_key(|a| a.session);
                    }
                    Ok((p, sync, files, paths, resolved))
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
                Ok((plan, sync, files, paths, resolved)) => {
                    if let Err(e) = crate::registry::resolved_files(&mut core, resolved) {
                        answer(&mut core, id, Err(e));
                        continue;
                    }
                    let entry = core.plans.entries.get_mut(&id).unwrap();
                    entry.files = files;
                    entry.source_paths = paths;
                    pending_settings = sync.is_err();
                    if let Err(e) = sync {
                        eprintln!("Project settings need attention: {}", e.message);
                    }
                    previous = Some(plan.rev);
                    written(&mut core, id);
                    publish(&mut core, id, &plan, None);
                }
                Err(e) => answer(&mut core, id, Err(e)),
            }
        }
    });
    Ok(())
}
fn answer(core: &mut Core, id: ProjectId, plan: Result<&Plan, Error>) {
    if !core.plans.waits.iter().any(|w| w.project == id) {
        return;
    }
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
    let mut activity = core
        .plans
        .entries
        .get(&id)
        .map(|e| e.files.clone())
        .unwrap_or_default();
    activity.unread = core.plan_runs.unread(id);
    let stamp = if activity == PlanActivity::default() {
        String::new()
    } else {
        format!(
            "/{}",
            agreement::digest(&serde_json::to_vec(&activity).unwrap())
        )
    };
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
        let version = version + &stamp;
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
            let mut page = page(id, p, w.args.cursor.as_deref(), acknowledged, &activity)?;
            page.record_version = Some(version);
            Ok(page)
        });
        w.link.send(&call::PlanRead::reply(w.call, reply));
        false
    });
}
/// Publish writes in checkout order even when their callbacks finish out of order.
pub(super) fn written(core: &mut Core, id: ProjectId) {
    let Some(entry) = core.plans.entries.get(&id) else {
        return;
    };
    let writes = std::mem::take(&mut *entry.writes.0.lock().unwrap());
    if !writes.is_empty() {
        core.registry.signal(id);
        core.plans.signal(id);
    }
    for Written {
        before,
        after,
        writer,
    } in writes
    {
        // A text editor can also have written since the last observed snapshot.
        publish(core, id, &before, None);
        publish(core, id, &after, writer);
    }
}
fn publish(core: &mut Core, id: ProjectId, plan: &Plan, writer: Option<SessionId>) {
    let Some(entry) = core.plans.entries.get_mut(&id) else {
        return;
    };
    if entry.observed.is_some_and(|at| at > plan.observed) {
        core.plans.signal(id);
        return;
    }
    entry.observed = Some(plan.observed);
    let mut watched = paths(&plan.root, Some(plan));
    watched.extend(entry.source_paths.iter().cloned());
    entry.watcher.update(&watched, 96);
    let current = plan.items();
    let mut changes = vec![];
    let mut ready = Vec::new();
    let pins: BTreeMap<_, _> = plan
        .board
        .items
        .iter()
        .filter(|(_, item)| item.pin.is_some())
        .map(|(key, item)| (key.clone(), item.clone()))
        .collect();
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
        for key in entry
            .pins
            .keys()
            .chain(pins.keys())
            .collect::<BTreeSet<_>>()
        {
            let before = entry.pins.get(key);
            let after = pins.get(key);
            if before == after {
                continue;
            }
            let Some(pin) = after.or(before).and_then(|i| i.pin.as_ref()) else {
                continue;
            };
            let sentence = match &pin.body {
                PinBody::Note { words, .. } => words,
                _ => &pin.says,
            };
            let change = if after.is_none() {
                "removed"
            } else if before.is_none() {
                "added"
            } else {
                "changed"
            };
            changes.push(ChangedElement {
                at: key.clone(),
                name: key.clone(),
                change: change.into(),
                sentence: sentence.clone(),
            });
        }
        for item in old {
            let e = &item.element;
            if !plan.hashes.contains_key(&e.key) {
                changes.push(ChangedElement {
                    at: e.key.clone(),
                    name: e.name.clone(),
                    change: "removed".into(),
                    sentence: e.text.clone(),
                });
            }
        }
    }
    if let Some(previous) = &entry.challenges {
        changes.extend(plan.challenges.changes(previous, &current));
    }
    entry.challenges = Some(plan.challenges.clone());
    if !changes.is_empty() {
        let old = entry
            .last
            .as_ref()
            .map_or(&[][..], |(_, items, _)| items.as_slice());
        let mut owners = stages::part_keys(old);
        owners.extend(
            entry
                .pins
                .iter()
                .filter_map(|(k, i)| Some((k.clone(), i.part.clone()?))),
        );
        let previous = owners.clone();
        owners.extend(stages::part_keys(&current));
        owners.extend(
            pins.iter()
                .filter_map(|(k, i)| Some((k.clone(), i.part.clone()?))),
        );
        let touched: HashSet<_> = changes
            .iter()
            .flat_map(|c| {
                [previous.get(&c.at), owners.get(&c.at)]
                    .into_iter()
                    .flatten()
                    .cloned()
            })
            .collect();
        let names: HashMap<_, _> = old
            .iter()
            .chain(&current)
            .map(|i| (i.element.key.clone(), i.element.name.clone()))
            .collect();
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
        if let Err(error) = crate::plan_runs::publish(core, batch, writer, &owners, &names) {
            core.plans.signal(id);
            answer(core, id, Err(error));
            return;
        }
    }
    core.plans.entries.get_mut(&id).unwrap().pins = pins;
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
    activity: &PlanActivity,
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
    let end_items = items.len();
    let board: Vec<_> = plan.board.items.values().collect();
    let end_board = end_items + board.len();
    let challenges: Vec<_> = plan.challenges.points().collect();
    let end_points = end_board + challenges.len();
    let mut statuses = Vec::new();
    for (key, agents) in &activity.unread {
        for agent in agents {
            statuses.push((key, Some(agent), false));
        }
    }
    for (key, agents) in &activity.unplaced {
        for agent in agents {
            statuses.push((key, Some(agent), true));
        }
    }
    for key in &activity.different {
        statuses.push((key, None, false));
    }
    let total = end_points + statuses.len();
    if index > total {
        return Err(conflict());
    }
    let mut page = PlanPage {
        activity: None,
        unseen: Some(Vec::new()),
        record_version: plan.record_version.clone(),
        project_id: id,
        rev: plan.rev,
        items: vec![],
        board: vec![],
        challenges: vec![],
        next: None,
    };
    let mut bytes = 256;
    for i in index..total {
        if i >= end_points {
            let (key, agent, loose) = statuses[i - end_points];
            let size = json_len(key) + json_len(&agent) + 32;
            if bytes + size > MAX_FRAME {
                if i == index {
                    return Err(invalid("A delivery entry is too large for a page."));
                }
                page.next = Some(format!("{}/{}", plan.rev.get(), i));
                break;
            }
            bytes += size;
            let status = page.activity.get_or_insert_with(PlanActivity::default);
            if let Some(agent) = agent {
                let rows = if loose {
                    &mut status.unplaced
                } else {
                    &mut status.unread
                };
                rows.entry(key.clone()).or_default().push(agent.clone());
            } else {
                status.different.push(key.clone());
            }
            continue;
        }
        // “Hands on the board”. Credit the writer of a legacy pin on the page.
        // The stored board and the inverse of a paste retain the original JSON.
        let board_item = (end_items..end_board).contains(&i).then(|| {
            let mut item = board[i - end_items].clone();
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
        let point_key = i
            .checked_sub(end_board)
            .map(|index| format!("challenge/{}", challenges[index].id.uuid()));
        let key = items
            .get(i)
            .map(|i| i.element.key.as_str())
            .or_else(|| board_item.as_ref().map(|item| item.key.as_str()))
            .or(point_key.as_deref());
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
            } else {
                json_len(&board_item)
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
