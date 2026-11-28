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
    pins: HashMap<QuestionId, (ProjectId, PathBuf, String)>,
}
struct Entry {
    home: Vec<HomePlanNeed>,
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
}

impl Plans {
    pub(super) fn bind(&mut self, q: QuestionId, p: ProjectId, root: &Path, key: &str) {
        self.pins.insert(q, (p, root.into(), key.into()));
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
        home: vec![],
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
    core.plans.waits.retain(|w| {
        // “Plan and page”: a read requested after an editor save must not be
        // answered by a snapshot which was already in progress at the time.
        if w.project != id
            || plan.as_ref().is_ok_and(|p| p.observed < w.requested)
            || plan.as_ref().is_ok_and(|p| {
                w.args.since == Some(p.rev)
                    && w.args.cursor.is_none()
                    && w.args
                        .since_record
                        .as_deref()
                        .is_none_or(|v| v == p.record_version.as_deref().unwrap_or(""))
            })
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
    pins(core, id, plan);
    publish_needs(core, id, plan);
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
    let end_proposals = items.len() + plan.proposals.len();
    let board: Vec<_> = plan.board.items.values().collect();
    let end_board = end_proposals + board.len();
    let challenges: Vec<_> = plan.challenges.points().collect();
    let total = end_board + challenges.len();
    if index > total {
        return Err(conflict());
    }
    let mut page = PlanPage {
        unseen: None,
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
        let size = if i < items.len() {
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

// The window answers opens from the local questions collection. An outside
// asker has no session or socket: its UUID pin joins the same collection as
// soon as the project is open. The answer travels back in that pin's text.
fn pins(core: &mut Core, id: ProjectId, plan: &Plan) {
    use crate::{effects, state::Event};
    let previous: Vec<_> = core
        .plans
        .pins
        .iter()
        .filter(|(_, (project, _, _))| *project == id)
        .map(|(q, (_, _, key))| (*q, key.clone()))
        .collect();
    for (q, key) in previous {
        let event = match plan.element(&key) {
            Ok(e) if e.text.is_empty() => continue,
            Ok(e) => Event::Answer {
                question: q,
                response: Response::Text {
                    text: e.text.clone(),
                },
                by: None,
            },
            Err(_) => Event::Withdraw { question: q },
        };
        core.plans.pins.remove(&q);
        let _ = effects::run(core, event);
    }
    for e in plan.blocks().map(|b| &b.element) {
        let ElementBody::Question { at, answers } = &e.body else {
            continue;
        };
        if !e.text.is_empty() {
            continue;
        }
        let Ok(mut q) = question_row(&e.key, &e.name, at, answers, None) else {
            continue;
        };
        if core
            .plans
            .pins
            .values()
            .any(|(p, _, key)| *p == id && *key == e.key)
        {
            continue;
        }
        let request = format!("plan {} {}", id.uuid(), e.key);
        match effects::read(core, |tx| tx.question_by_request(&request)) {
            Ok(Some(existing)) => q = existing,
            Ok(None) => {
                if effects::read(core, |tx| tx.question(q.id))
                    .ok()
                    .flatten()
                    .is_some()
                {
                    q.id = QuestionId::mint();
                }
                if effects::write(core, |tx| {
                    tx.insert_question(&q, &request).map_err(effects::stored)
                })
                .is_err()
                {
                    continue;
                }
            }
            Err(_) => continue,
        }
        core.plans.bind(q.id, id, &plan.root, &e.key);
        if q.state != QuestionState::Open {
            settled(core, &q);
        }
    }
}

pub(crate) fn settled(core: &mut Core, q: &Question) {
    let Some((id, root, key)) = core.plans.pins.remove(&q.id) else {
        return;
    };
    let choices = match &q.kind {
        QuestionKind::Choice { choices } => choices.as_slice(),
        _ => &[],
    };
    let answer = q.answer.as_ref().map(|a| crate::roles::said(a, choices));
    // A branch switch or a person's later edit wins. Updating the one pin
    // cannot restore an older copy of a neighbouring question.
    crate::calls::aside(
        core,
        move || {
            locked(&root, |plan| {
                let Ok(e) = plan.element(&key) else {
                    return Ok(());
                };
                if !e.text.is_empty() {
                    return Ok(());
                }
                let edit = if let Some(text) = answer {
                    let mut element = e.clone();
                    element.text = text;
                    PlanEdit::Write {
                        element,
                        after: None,
                    }
                } else {
                    PlanEdit::Remove { at: key }
                };
                plan.apply(&edit).map(drop)
            })
        },
        move |core, _| core.plans.signal(id),
    );
}

/// “Home” shares the Project page's watcher. Only changes to the review list
/// wake the project row, so neither Home nor the notch polls the filesystem.
fn publish_needs(core: &mut Core, id: ProjectId, plan: &Plan) {
    let pins: HashMap<_, _> = core
        .plans
        .pins
        .iter()
        .filter(|(_, (project, _, _))| *project == id)
        .map(|(q, (_, _, key))| (key.as_str(), *q))
        .collect();
    let mut needs = vec![];
    for e in plan.blocks().map(|b| &b.element) {
        if !matches!(e.body, ElementBody::Question { .. }) {
            continue;
        }
        let question = pins.get(e.key.as_str()).copied();
        // A CLI pin keeps the person's answer in its text. Other open questions
        // use their text for the description until Decide moves them to Decided.
        if question.is_none()
            && !e.text.is_empty()
            && e.key
                .strip_prefix("open/")
                .is_some_and(|key| serde_json::from_value::<QuestionId>(key.into()).is_ok())
        {
            continue;
        }
        needs.push(HomePlanNeed {
            key: e.key.clone(),
            title: e.name.clone(),
            kind: HomeNeedKind::Question,
            agent: None,
            question,
        });
    }
    let draft = plan.initial_draft();
    if let Some(first) = draft.first() {
        needs.push(HomePlanNeed {
            key: "draft".into(),
            title: "Project draft".into(),
            kind: HomeNeedKind::Proposal,
            agent: match &first.author {
                ProposalAuthor::Agent { agent } => Some(agent.clone()),
                _ => Some("Helper".into()),
            },
            question: None,
        });
    }
    for p in &plan.proposals {
        if draft.iter().any(|entry| entry.id == p.id) {
            continue;
        }
        let agent = match &p.author {
            ProposalAuthor::Agent { agent } => Some(agent.clone()),
            ProposalAuthor::Helper => Some("Helper".into()),
            ProposalAuthor::Person => continue,
        };
        let (kind, title) = match &p.edit {
            PlanEdit::Picture { picture, .. } => (HomeNeedKind::Picture, picture.sentence.clone()),
            PlanEdit::Write { element, .. } => (HomeNeedKind::Proposal, element.name.clone()),
            PlanEdit::Remove { at } => (
                HomeNeedKind::Proposal,
                format!("Remove {}", plan.element(at).map_or(at, |e| &e.name)),
            ),
        };
        needs.push(HomePlanNeed {
            key: p.id.uuid().to_string(),
            title,
            kind,
            agent,
            question: None,
        });
    }
    if core.plans.entries[&id].home != needs {
        let updated = crate::effects::write(core, |tx| {
            if let Some(p) = tx.project(id).map_err(crate::effects::stored)? {
                tx.update_project(&p).map_err(crate::effects::stored)?;
            }
            Ok(())
        });
        if updated.is_ok() {
            core.plans.entries.get_mut(&id).unwrap().home = needs;
        } else {
            core.plans.signal(id);
        }
    }
}

pub(crate) fn needs(cx: &mut Cx, args: ReadHomeNeeds) -> Result<HomeNeedsPage, Error> {
    let Some(entry) = cx.core.plans.entries.get(&args.project_id) else {
        return Ok(HomeNeedsPage {
            needs: vec![],
            next: None,
        });
    };
    let Some((rev, _, _)) = &entry.last else {
        return Ok(HomeNeedsPage {
            needs: vec![],
            next: None,
        });
    };
    let start = match args.cursor {
        None => 0,
        Some(cursor) => {
            let (r, i) = cursor.split_once('/').ok_or_else(conflict)?;
            if r != rev.get().to_string() {
                return Err(conflict());
            }
            i.parse::<usize>().map_err(|_| conflict())?
        }
    };
    let mut needs = vec![];
    let mut bytes = 256;
    for row in entry.home.get(start..).ok_or_else(conflict)? {
        bytes += json_len(row) + 1;
        if bytes > MAX_FRAME {
            if needs.is_empty() {
                return Err(invalid("The plan entry is too large for Home."));
            }
            break;
        }
        needs.push(row.clone());
    }
    let end = start + needs.len();
    Ok(HomeNeedsPage {
        needs,
        next: (end < entry.home.len()).then(|| format!("{}/{end}", rev.get())),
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
