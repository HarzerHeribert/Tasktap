//! “How agents use the surface”. A live run belongs to its main project even when its
//! terminal works in a copy. Pending changes belong to the run, never to the plan files.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::io;
use std::path::{Component, Path, PathBuf};

use crate::calls::{Caller, Cx};
use crate::plan::{brief_elements, file_digest};
use crate::{behaviour, effects, questions, serve::Core};
use tasktap_proto::{
    Code, ElementBody, Empty, Error, FOLLOW_PLAN, PlanChanges, PlanHook, PlanHookAnswer, ProjectId,
    ProjectKind, Rev, Session, SessionId, SessionState,
};

pub const DIRECT_WRITE: &str =
    "Change the project plan through tasktap project. Run tasktap project --help for its commands.";
/// “Same page”: how an agent talks with the person. The AGENTS.md block and every start brief say it.
pub(crate) const TALK_INSTRUCTION: &str = "Ask in your terminal, in plain words, and only what only the person can answer. Never name a thing by a code you invented. When you put something into the plan, say in one sentence where.";
/// What an agent shows, and how.
pub(crate) const PICTURE_INSTRUCTION: &str = "Show the plan where a picture says it faster. What the person will see gets a mockup: `tasktap project show <file> --at <element> --says <sentence>`. A backend gets states, components or a proof, not a rendered picture: `tasktap project state`, `component` or `proof … --at <part>`, tied with `tasktap project join`. A diagram holds at most about eight things. When more than one actor is involved and the order matters, draw who does what: `tasktap project step <name> --by <who takes it> --in <flow> --at <part>` for each step in order. When something was decided once for a reason, draw how the choice was made: `tasktap project choice <question> --at <part>`, then `tasktap project option <words> --of <question>` for each option weighed, and `--took` with its ground on the one taken. Keep every entry to one sentence. A finding that needs work is a point with its evidence: `tasktap project challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence> --detail <text>`. A point says what would go wrong if it were ignored. A pin is a picture, a mock, a recording, a file or a link the part needs: `tasktap project pin --file <path> --at <part> --says <sentence>`.";
/// Rules and assumptions.
pub(crate) const RULES_INSTRUCTION: &str = "A rule needs a ground: the person's words (`tasktap project decide --at <element> <sentence> --said \"<their words>\"`) or a proof (`--because <proof, record or path:line>`). A rule states what the project is after, not an arbitrary number. Your own choice is an assumption: `tasktap project assume --at <element> <sentence>`; it binds no one, and when the person's request replaces one, say so in one sentence. When the person asks for what contradicts a rule, name the rule and its ground in your terminal and ask which holds.";
const LEVELS: &str = "Do the task.";
const COMMAND: &str = "Read the plan with tasktap project read or one part with tasktap project read --at <part>. Use tasktap project where to read the person’s current stage, part and selected entries. Change the plan through tasktap project. Each write holds at once on the board with your name. The person may change or take it back. Use tasktap project take-back <record-id> to reverse a write. Write a missing purpose or part. Pin a note or file with tasktap project pin. Point to the result with tasktap project point <place> --says <sentence>. Connect parts with tasktap project join. Have another agent test your drawing with tasktap project challenge start --at <part>. Read and answer points on the part you drew with tasktap project challenge answer <point> --says <sentence>. Build a ready package with tasktap package build <package-key>. Run a proof with tasktap project prove <proof>: it runs in a terminal beside the plan and its outcome shows on its board. See tasktap project --help.";

#[derive(Default)]
pub struct Runs {
    pending: HashMap<SessionId, PlanChanges>,
    in_flight: HashMap<SessionId, BTreeMap<u64, PlanChanges>>,
    next_delivery: u64,
    pub(crate) prompted: HashSet<SessionId>,
    places: HashMap<SessionId, HashSet<String>>,
    summaries: HashMap<SessionId, BTreeSet<String>>,
    agents: HashMap<SessionId, String>,
    stop_notes: HashMap<SessionId, String>,
    last_stop: HashMap<SessionId, [Option<String>; 2]>,
    shown: HashMap<SessionId, Vec<Shown>>,
    adopted_briefs: HashMap<SessionId, String>,
    latest: HashMap<SessionId, String>,
}
#[derive(Clone, serde::Serialize, serde::Deserialize)]
pub(crate) struct Shown {
    project: ProjectId,
    at: String,
    pub file: String,
    pub source: PathBuf,
    fingerprint: String,
}

/// Source comparisons survive terminal and core restarts. Delivery belongs to the live run.
pub(crate) fn restore_sources(core: &mut Core) -> Result<(), Error> {
    let (pictures, loose) = effects::read(core, |tx| {
        Ok((tx.plan_sources("picture")?, tx.plan_sources("unplaced")?))
    })?;
    core.plan_runs.shown.extend(pictures);
    core.registry.loose.extend(loose);
    Ok(())
}

impl Runs {
    pub fn forget(&mut self, id: SessionId) {
        self.in_flight.remove(&id);
        self.prompted.remove(&id);
        self.places.remove(&id);
        self.summaries.remove(&id);
        self.agents.remove(&id);
        self.pending.remove(&id);
        self.stop_notes.remove(&id);
        self.last_stop.remove(&id);
        self.adopted_briefs.remove(&id);
        self.latest.remove(&id);
    }

    pub fn work_at(&mut self, id: SessionId, at: String) {
        self.places.entry(id).or_default().insert(at);
    }

    /// “Same page”: the session's latest plan or code write was at this key.
    pub fn wrote(&mut self, id: SessionId, at: String) {
        self.latest.insert(id, at);
    }
    /// Where the session's latest plan or code write was.
    pub fn wrote_at(&self, id: SessionId) -> Option<&String> {
        self.latest.get(&id)
    }

    pub(crate) fn pictures(&self, project: ProjectId) -> Vec<Shown> {
        self.shown
            .values()
            .flatten()
            .filter(|p| p.project == project)
            .cloned()
            .collect()
    }

    pub fn unread(
        &self,
        project: ProjectId,
    ) -> BTreeMap<String, Vec<tasktap_proto::DeliveryAgent>> {
        let mut result = BTreeMap::<_, Vec<_>>::new();
        for (id, batch) in self.pending.iter().chain(
            self.in_flight
                .iter()
                .flat_map(|(id, batches)| batches.values().map(move |batch| (id, batch))),
        ) {
            if batch.project_id != project {
                continue;
            }
            if let Some(agent) = self.agents.get(id) {
                for c in &batch.changes {
                    result
                        .entry(c.at.clone())
                        .or_default()
                        .push(tasktap_proto::DeliveryAgent {
                            session: *id,
                            agent: agent.clone(),
                        });
                }
            }
        }
        for agents in result.values_mut() {
            agents.sort_by_key(|a| a.session);
            agents.dedup_by_key(|a| a.session);
        }
        result
    }

    pub fn adopt(&mut self, id: SessionId, brief: String) {
        self.adopted_briefs.insert(id, brief);
    }

    fn enqueue(&mut self, id: SessionId, batch: &PlanChanges) {
        let pending = self.pending.entry(id).or_insert_with(|| PlanChanges {
            project_id: batch.project_id,
            rev: batch.rev,
            changes: vec![],
        });
        pending.rev = batch.rev;
        let mut places: HashMap<_, _> = pending
            .changes
            .iter()
            .enumerate()
            .map(|(i, change)| (change.at.clone(), i))
            .collect();
        for change in &batch.changes {
            if let Some(&i) = places.get(&change.at) {
                pending.changes[i].clone_from(change);
            } else {
                places.insert(change.at.clone(), pending.changes.len());
                pending.changes.push(change.clone());
            }
        }
    }
}

/// Parts mentioned in the task carry their descriptions. Other tasks get the index.
fn project_text(root: &Path, task: &str) -> Result<String, Error> {
    let task = format!(" {} ", words(task));
    let mut purpose = String::new();
    let mut vision = Vec::new();
    let mut parts = Vec::new();
    let mut scoped = Vec::new();
    let mut rules = Vec::new();
    let mut loose = Vec::new();
    let mut assumed = Vec::new();
    for e in brief_elements(root)? {
        let description = || {
            if e.name == e.text {
                e.text.clone()
            } else {
                format!("{}: {}", e.name, e.text)
            }
        };
        match e.body {
            ElementBody::Purpose => purpose = e.text,
            ElementBody::Vision => vision.push(description()),
            ElementBody::Part => {
                if task.contains(&format!(" {} ", words(&e.name))) {
                    scoped.push(description());
                }
                parts.push(e.name);
            }
            // “Same page”: a rule with its ground; one without binds no one; an assumption is an assumption.
            ElementBody::Decision { .. } => match crate::plan::ground_words(&e) {
                Some(ground) if crate::plan::binds(&e) => {
                    rules.push(format!("- {} ({ground})", description()))
                }
                _ => loose.push(format!("- {}", description())),
            },
            ElementBody::Assumption { .. } => assumed.push(format!("- {}", description())),
            _ => (),
        }
    }
    let mut sections = Vec::new();
    if !purpose.is_empty() {
        sections.push(purpose);
    }
    sections.extend(vision);
    if !parts.is_empty() {
        sections.push(format!(
            "Parts: {}",
            if scoped.is_empty() {
                parts.join(", ")
            } else {
                scoped.join("\n")
            }
        ));
    }
    for (title, lines) in [
        ("Rules, each with its ground:", rules),
        ("Rules without a ground, which bind no one:", loose),
        (
            "Assumptions, agents' own choices, which bind no one:",
            assumed,
        ),
    ] {
        if !lines.is_empty() {
            sections.push(format!("{title}\n{}", lines.join("\n")));
        }
    }
    Ok(sections.join("\n\n"))
}

fn words(s: &str) -> String {
    s.split(|c: char| !c.is_alphanumeric())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

pub fn brief(
    core: &mut Core,
    project: ProjectId,
    task: &str,
    challenge: bool,
) -> Result<String, Error> {
    let project = effects::read(core, |tx| tx.project(project))?
        .ok_or_else(|| Error::new(Code::Gone, "The project has closed."))?;
    let failed = |e: io::Error| {
        Error::diagnostic(
            "Tasktap could not read the start brief. Start the session again.",
            e,
        )
    };
    let settings = behaviour::read(core.terminals.data()).map_err(failed)?;
    let mut sections = Vec::new();
    if challenge {
        sections.push(
            "Work only on the supplied part and return through tasktap project challenge. Use tasktap project where to read the person’s selection.".into(),
        );
    } else {
        if project.kind != ProjectKind::Scratch {
            sections.push(project_text(Path::new(&project.folder), task)?);
        }
        sections.extend([
            LEVELS.into(),
            TALK_INSTRUCTION.into(),
            PICTURE_INSTRUCTION.into(),
            RULES_INSTRUCTION.into(),
            COMMAND.into(),
        ]);
    }
    if let Ok(exe) = std::env::current_exe() {
        sections.push(format!("If tasktap is missing from your shell path, use this executable for the same commands: {}", crate::agents::quoted(&exe)));
    }
    sections.push(behaviour::instructions(&settings));
    Ok(sections
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n"))
}

pub(crate) fn session(cx: &mut Cx) -> Result<Session, Error> {
    let Caller::Session(terminal) = cx.who else {
        return Err(Error::new(Code::Denied, "The hook needs a session token."));
    };
    questions::session(cx.core, terminal)
}

/// The plan writer and watcher put accepted edits in each inbox
/// immediately so even a tool call inside the terminal batching window sees the new plan.
pub fn publish(
    core: &mut Core,
    batch: PlanChanges,
    writer: Option<SessionId>,
    owners: &HashMap<String, String>,
    names: &HashMap<String, String>,
) -> Result<(), Error> {
    if batch.changes.is_empty() {
        return Ok(());
    }
    let sessions = effects::read(core, |tx| tx.project_runs(batch.project_id))?;
    for s in sessions {
        // “Challenge and roles”. This reader reviews a snapshot. Later edits
        // go into the next reading, including edits made while this one runs.
        if let Some(id) = s.thought_id
            && effects::read(core, |tx| tx.challenge_job(id))?.is_some()
        {
            continue;
        }

        let waiting = core.plan_runs.pending.contains_key(&s.id);
        let mut direct = PlanChanges {
            project_id: batch.project_id,
            rev: batch.rev,
            changes: vec![],
        };
        for c in &batch.changes {
            let part = owners.get(&c.at);
            if writer == Some(s.id) {
                if let Some(queue) = core.plan_runs.pending.get_mut(&s.id) {
                    queue.changes.retain(|old| old.at != c.at);
                    if queue.changes.is_empty() {
                        core.plan_runs.pending.remove(&s.id);
                    }
                }
                core.plan_runs.work_at(s.id, c.at.clone());
                if let Some(part) = part {
                    core.plan_runs.work_at(s.id, part.clone());
                }
                continue;
            }
            let concerned = core.plan_runs.places.get(&s.id).is_some_and(|places| {
                places.contains(&c.at)
                    || part.is_some_and(|part| {
                        places.contains(part)
                            || places.iter().any(|key| owners.get(key) == Some(part))
                    })
            });
            if concerned {
                direct.changes.push(c.clone());
            } else {
                let name = part
                    .and_then(|key| names.get(key))
                    .map(String::as_str)
                    .unwrap_or("Project");
                core.plan_runs
                    .summaries
                    .entry(s.id)
                    .or_default()
                    .insert(name.to_owned());
            }
        }
        if direct.changes.is_empty() {
            continue;
        }
        core.plan_runs.agents.insert(s.id, s.agent.clone());
        core.plan_runs.enqueue(s.id, &direct);
        if !waiting && terminal_line(&s.agent) {
            schedule_line(core, s.id);
        }
    }
    Ok(())
}

fn terminal_line(agent: &str) -> bool {
    agent == "agy"
}

fn schedule_line(core: &Core, id: SessionId) {
    let me = core.me.clone();
    tokio::task::spawn_local(async move {
        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        let Some(core) = me.upgrade() else { return };
        deliver_line(&mut core.borrow_mut(), id, false);
    });
}

pub(crate) fn deliver_line(core: &mut Core, id: SessionId, prompt: bool) {
    let Ok(Some(s)) = effects::read(core, |tx| tx.session(id)) else {
        return;
    };
    if s.state != SessionState::Working
        || effects::read(core, |tx| tx.open_asked(id)).map_or(true, |(mine, _)| mine > 0)
    {
        return;
    }
    if !terminal_line(&s.agent) {
        return;
    }
    let Some(line) = line_for(core, id, prompt) else {
        return;
    };
    if s.adopted {
        crate::shim::plan_line(core, id, prompt);
    } else if let Some(terminal) = s.terminal_id
        && let Some(Ok(typing)) = crate::terminal::paste(core, terminal, &line)
    {
        drop(track_line(core, id, typing, prompt));
    }
}

pub(crate) fn line_for(core: &Core, id: SessionId, prompt: bool) -> Option<String> {
    let mut lines = Vec::new();
    if let Some(brief) = core.plan_runs.adopted_briefs.get(&id) {
        lines.push(brief.clone());
    }
    if let Some(batch) = core.plan_runs.pending.get(&id) {
        lines.push(message(batch));
    }
    if prompt {
        if let Some(parts) = core.plan_runs.summaries.get(&id) {
            lines.push(summary(parts));
        }
        lines.extend(core.plan_runs.stop_notes.get(&id).cloned());
    }
    (!lines.is_empty()).then(|| lines.join("\n\n"))
}
pub(crate) fn take_line(core: &mut Core, id: SessionId) -> Option<String> {
    core.plan_runs.pending.remove(&id).map(|b| {
        core.plans.signal(b.project_id);
        message(&b)
    })
}
pub(crate) fn track_line(
    core: &mut Core,
    id: SessionId,
    typing: crate::terminal::Typing,
    prompt: bool,
) -> crate::terminal::Typing {
    let batch = core.plan_runs.pending.remove(&id);
    let brief = core.plan_runs.adopted_briefs.remove(&id);
    let parts = prompt
        .then(|| core.plan_runs.summaries.remove(&id))
        .flatten();
    let note = prompt
        .then(|| core.plan_runs.stop_notes.remove(&id))
        .flatten();
    if batch.is_none() && brief.is_none() && parts.is_none() && note.is_none() {
        return typing;
    }
    core.plan_runs.next_delivery += 1;
    let delivery = core.plan_runs.next_delivery;
    if let Some(batch) = &batch {
        core.plan_runs
            .in_flight
            .entry(id)
            .or_default()
            .insert(delivery, batch.clone());
    }
    let cancel = typing.cancel.clone();
    let (sent, done) = tokio::sync::oneshot::channel();
    let me = core.me.clone();
    tokio::task::spawn_local(async move {
        let result = typing
            .done
            .await
            .unwrap_or_else(|_| Err("the terminal has ended".into()));
        if let Some(core) = me.upgrade() {
            let mut core = core.borrow_mut();
            if let Some(flights) = core.plan_runs.in_flight.get_mut(&id)
                && let Some(b) = flights.remove(&delivery)
            {
                core.plans.signal(b.project_id);
            }
            if result.is_err()
                && effects::read(&mut core, |tx| tx.session(id))
                    .ok()
                    .flatten()
                    .is_some_and(|s| s.state != SessionState::Ended)
            {
                if let Some(parts) = parts {
                    core.plan_runs
                        .summaries
                        .entry(id)
                        .or_default()
                        .extend(parts);
                }
                if let Some(note) = note {
                    core.plan_runs.stop_notes.entry(id).or_insert(note);
                }
                let newer = core.plan_runs.pending.remove(&id);
                if let Some(brief) = brief {
                    core.plan_runs.adopt(id, brief);
                }
                if let Some(batch) = batch {
                    core.plan_runs.enqueue(id, &batch);
                }
                if let Some(newer) = newer {
                    core.plan_runs.enqueue(id, &newer)
                }
            }
        }
        let _ = sent.send(result);
    });
    crate::terminal::Typing { done, cancel }
}

fn summary(parts: &BTreeSet<String>) -> String {
    format!(
        "Changed: {}. `tasktap project read` shows the plan.",
        parts
            .iter()
            .map(|s| s.split_whitespace().collect::<Vec<_>>().join(" "))
            .collect::<Vec<_>>()
            .join(", ")
    )
}

pub fn message(batch: &PlanChanges) -> String {
    if batch.changes.is_empty() {
        return String::new();
    }
    let line = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut lines = batch
        .changes
        .iter()
        .map(|c| {
            format!(
                "{}: {} {}",
                line(&c.name),
                line(&c.change),
                line(&c.sentence)
            )
            .trim_end()
            .to_string()
        })
        .collect::<Vec<_>>();
    lines.push(FOLLOW_PLAN.into());
    lines.join("\n")
}

pub fn changes(cx: &mut Cx, _: Empty) -> Result<PlanChanges, Error> {
    // An ordinary project terminal can read the plan without an agent inbox.
    let Caller::Session(terminal) = cx.who else {
        return Err(Error::new(
            Code::Denied,
            "Reading an inbox needs a session token.",
        ));
    };
    let session = effects::read(cx.core, |tx| tx.terminal_session(terminal))?;
    let Some(s) = session else {
        return Ok(PlanChanges {
            project_id: crate::plan::project(cx, None)?.id,
            rev: Rev::ZERO,
            changes: vec![],
        });
    };
    cx.core.plan_runs.summaries.remove(&s.id);
    cx.core.plans.signal(s.project_id);
    Ok(cx
        .core
        .plan_runs
        .pending
        .remove(&s.id)
        .unwrap_or(PlanChanges {
            project_id: s.project_id,
            rev: Rev::ZERO,
            changes: vec![],
        }))
}

/// Follow links in existing directories while retaining missing children of a new file.
pub(crate) fn resolved(path: &Path) -> PathBuf {
    let mut result = PathBuf::new();
    for part in path.components() {
        match part {
            Component::ParentDir => {
                result.pop();
            }
            Component::CurDir => {}
            other => {
                result.push(other.as_os_str());
                if let Ok(real) = result.canonicalize() {
                    result = real;
                }
            }
        }
    }
    result
}

fn in_plan(path: &Path, root: &Path) -> bool {
    let plan = root.join(".tasktap/project");
    let plan = resolved(&plan);
    // Editing through a link into the plan changes the target. Renaming a link
    // inside the plan changes its directory entry even if its target is elsewhere.
    resolved(path).starts_with(&plan)
        || path.file_name().is_some()
            && path
                .parent()
                .is_some_and(|dir| resolved(dir).starts_with(&plan))
}

pub fn answer(cx: &mut Cx, hook: PlanHook) -> Result<PlanHookAnswer, Error> {
    let s = session(cx)?;
    let core = &mut *cx.core;
    let mut reply = PlanHookAnswer::default();
    if let PlanHook::Tool { cwd, writes } | PlanHook::CheckWrite { cwd, writes } = &hook
        && !writes.is_empty()
    {
        let project = effects::read(core, |tx| tx.project(s.project_id))?;
        if let Some(p) = project.filter(|p| p.kind != ProjectKind::Scratch) {
            let run = Path::new(&s.cwd);
            let cwd = cwd
                .as_deref()
                .map_or_else(|| run.to_owned(), |cwd| run.join(cwd));
            if writes
                .iter()
                .map(|file| cwd.join(file))
                .any(|file| in_plan(&file, run) || in_plan(&file, Path::new(&p.folder)))
            {
                reply.refuse = Some(DIRECT_WRITE.into());
            }
        }
    }
    if hook == PlanHook::Stop {
        remember_stop(core, &s)?;
        return Ok(reply);
    }
    if reply.refuse.is_none() {
        crate::registry::observe(core, &s, &hook)?;
    }
    if s.agent == "goose" || reply.refuse.is_some() || matches!(hook, PlanHook::CheckWrite { .. }) {
        return Ok(reply);
    }
    let mut context = Vec::new();
    if let Some(brief) = core.plan_runs.adopted_briefs.remove(&s.id) {
        context.push(brief);
    }
    let prompt = hook == PlanHook::Prompt
        || (hook == PlanHook::Context && core.plan_runs.prompted.remove(&s.id));
    if prompt && let Some(note) = core.plan_runs.stop_notes.remove(&s.id) {
        context.push(note);
    }
    if prompt && let Some(parts) = core.plan_runs.summaries.remove(&s.id) {
        context.push(summary(&parts));
    }
    if (prompt || s.state != SessionState::Idle)
        && let Some(changes) = take_line(core, s.id)
    {
        context.push(changes);
    }
    if !context.is_empty() {
        reply.context = Some(context.join("\n\n"));
    }
    Ok(reply)
}

/// Remember the actual file the agent showed (a worker can show a file from its copy).
/// A different final file is demonstrable locally. Visual judgments belong to fresh eyes.
pub fn shown(
    core: &mut Core,
    project: ProjectId,
    id: SessionId,
    placed: Option<&tasktap_proto::PlacedPicture>,
    source: &Path,
    fingerprint: String,
) -> Result<(), Error> {
    let file = placed.map_or_else(
        || source.to_string_lossy().into_owned(),
        |p| p.picture.file.clone(),
    );
    let at = placed.map_or_else(|| file.clone(), |p| p.at.clone());
    let mut changed = vec![id];
    for (who, files) in &mut core.plan_runs.shown {
        let count = files.len();
        files.retain(|p| p.project != project || p.file != file);
        if *who != id && files.len() != count {
            changed.push(*who);
        }
    }
    let files = core.plan_runs.shown.entry(id).or_default();
    files.retain(|p| p.at != at);
    files.push(Shown {
        project,
        at,
        file,
        source: source.into(),
        fingerprint,
    });
    let tx = core.store.begin().map_err(effects::stored)?;
    for session in changed {
        // A terminal preview has no place on the board after the session closes.
        let pictures: Vec<_> = core.plan_runs.shown[&session]
            .iter()
            .filter(|p| p.file != p.at)
            .collect();
        tx.save_plan_sources(project, session, "picture", &pictures)
            .map_err(effects::stored)?;
    }
    tx.commit().map_err(effects::stored)?;
    core.plans.signal(project);
    Ok(())
}

impl Shown {
    pub fn differs(&self) -> bool {
        file_digest(&self.source).ok().as_ref() != Some(&self.fingerprint)
    }
}

fn remember_stop(core: &mut Core, s: &Session) -> Result<Option<String>, Error> {
    let code = crate::registry::observe(core, s, &PlanHook::Stop)?;
    let files = core
        .plan_runs
        .shown
        .get(&s.id)
        .into_iter()
        .flatten()
        .filter(|p| p.differs())
        .map(|p| p.source.display().to_string())
        .collect::<Vec<_>>();
    let picture = (!files.is_empty()).then(|| {
        format!(
            "{} {}.",
            crate::packages::PICTURE_DIFFERENCE,
            files.join(", ")
        )
    });
    let result = picture.clone();
    let facts = [code, picture];
    let previous = core.plan_runs.last_stop.remove(&s.id).unwrap_or_default();
    let waiting = core.plan_runs.stop_notes.remove(&s.id).unwrap_or_default();
    let mut pending = Vec::new();
    for (fact, old) in facts.iter().zip(&previous) {
        if let Some(text) = fact
            && (fact != old || waiting.split("\n\n").any(|line| line == text))
        {
            pending.push(text.as_str());
        }
    }
    if !pending.is_empty() {
        core.plan_runs.stop_notes.insert(s.id, pending.join("\n\n"));
    }
    if facts.iter().any(Option::is_some) {
        core.plan_runs.last_stop.insert(s.id, facts);
    }
    Ok(result)
}

pub fn result_note(core: &mut Core, id: SessionId) -> Option<String> {
    let session = effects::read(core, |tx| tx.session(id)).ok().flatten()?;
    let note = remember_stop(core, &session).ok().flatten()?;
    // Package comparison consumes the difference from the saved result.
    // Ordinary terminal results keep the agent's own last words.
    let job = session.thought_id?;
    effects::read(core, |tx| tx.package_job(job))
        .ok()
        .flatten()?;
    Some(note)
}
