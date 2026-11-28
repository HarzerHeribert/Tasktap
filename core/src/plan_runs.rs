//! “How agents use the surface”. A live run belongs to its main project even when its
//! terminal works in a copy. Pending changes belong to the run, never to the plan files.
use std::collections::HashMap;
use std::io;
use std::path::{Component, Path, PathBuf};

use crate::calls::{Caller, Cx};
use crate::plan::{brief_elements, file_digest};
use crate::{behaviour, effects, questions, serve::Core};
use tasktap_proto::{
    Code, Departure, ElementBody, Empty, Error, FOLLOW_PLAN, PlanChanges, PlanHook, PlanHookAnswer,
    ProjectId, ProjectKind, Rev, Session, SessionId, SessionState,
};

pub const DIRECT_WRITE: &str =
    "Change the project plan through tasktap project. Run tasktap project --help for its commands.";
const LEVELS: &str = "Do the task for invisible changes. Do the task and leave a note for small turns (tasktap project note --at <element> <sentence>). Show the plan first for parts, interactions, visible changes, decisions, money, user data, secrets, public interfaces or invented rules.";
const COMMAND: &str = "Read the part with tasktap project read --at <part>, or read the whole plan with tasktap project read. Change the plan only through tasktap project. Use tasktap project propose with text. Propose a missing purpose or a part for code no existing part covers. For visible changes, show the appropriate picture with tasktap project show <file> --at <element> --says <sentence>, then tasktap project wait <placed-file> --at <element>. Keep the placed copy and build after Agreed. Put a note or file on the board with tasktap project pin <file-or-words> --at <place> --says <sentence>. Point to your result with tasktap project point <place> --says <sentence>, or point to pad when a sketch answers faster than words. Connect parts with tasktap project join <from> <to> --as <kind> --says <verb>. See tasktap project --help for keys and kinds. Send ready work to the worker set in Builds packages with tasktap package build <package-key>.";

#[derive(Default)]
pub struct Runs {
    pending: HashMap<SessionId, PlanChanges>,
    shown: HashMap<SessionId, Vec<Shown>>,
    adopted_briefs: HashMap<SessionId, String>,
}
struct Shown {
    source: PathBuf,
    fingerprint: String,
    reported: bool,
}

impl Runs {
    pub fn forget(&mut self, id: SessionId) {
        self.pending.remove(&id);
        self.shown.remove(&id);
        self.adopted_briefs.remove(&id);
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
    let mut decisions = Vec::new();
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
            ElementBody::Decision { .. } => decisions.push(description()),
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
    sections.extend(decisions);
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
            "Work only on the supplied part and return through tasktap project challenge.".into(),
        );
    } else {
        if project.kind != ProjectKind::Scratch {
            sections.push(project_text(Path::new(&project.folder), task)?);
        }
        sections.extend([LEVELS.into(), COMMAND.into()]);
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
pub fn publish(core: &mut Core, batch: PlanChanges) -> Result<(), Error> {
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
        core.plan_runs.enqueue(s.id, &batch);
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
        deliver_line(&mut core.borrow_mut(), id);
    });
}

pub(crate) fn deliver_line(core: &mut Core, id: SessionId) {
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
    let Some(line) = line_for(core, id) else {
        return;
    };
    if s.adopted {
        crate::shim::plan_line(core, id);
    } else if let Some(terminal) = s.terminal_id
        && let Some(Ok(typing)) = crate::terminal::paste(core, terminal, &line)
    {
        drop(track_line(core, id, typing));
    }
}

pub(crate) fn line_for(core: &Core, id: SessionId) -> Option<String> {
    let mut lines = Vec::new();
    if let Some(brief) = core.plan_runs.adopted_briefs.get(&id) {
        lines.push(brief.clone());
    }
    if let Some(batch) = core.plan_runs.pending.get(&id) {
        lines.push(message(batch));
    }
    (!lines.is_empty()).then(|| lines.join("\n\n"))
}
pub(crate) fn take_line(core: &mut Core, id: SessionId) -> Option<String> {
    core.plan_runs.pending.remove(&id).map(|b| message(&b))
}
pub(crate) fn track_line(
    core: &mut Core,
    id: SessionId,
    typing: crate::terminal::Typing,
) -> crate::terminal::Typing {
    let batch = core.plan_runs.pending.remove(&id);
    let brief = core.plan_runs.adopted_briefs.remove(&id);
    if batch.is_none() && brief.is_none() {
        return typing;
    }
    let cancel = typing.cancel.clone();
    let (sent, done) = tokio::sync::oneshot::channel();
    let me = core.me.clone();
    tokio::task::spawn_local(async move {
        let result = typing
            .done
            .await
            .unwrap_or_else(|_| Err("the terminal has ended".into()));
        if result.is_err()
            && let Some(core) = me.upgrade()
        {
            let mut core = core.borrow_mut();
            if effects::read(&mut core, |tx| tx.session(id))
                .ok()
                .flatten()
                .is_some_and(|s| s.state != SessionState::Ended)
            {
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
    let s = session(cx)?;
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
    if reply.refuse.is_none() {
        reply.refuse = crate::registry::observe(core, &s, &hook)?;
    }
    if reply.refuse.is_some() || matches!(hook, PlanHook::CheckWrite { .. }) {
        return Ok(reply);
    }
    if hook == PlanHook::Stop {
        reply.refuse = departure(core, s.id);
        return Ok(reply);
    }
    let mut context = Vec::new();
    if let Some(brief) = core.plan_runs.adopted_briefs.remove(&s.id) {
        context.push(brief);
    }
    if let Some(changes) = take_line(core, s.id) {
        context.push(changes);
    }
    if !context.is_empty() {
        reply.context = Some(context.join("\n\n"));
    }
    Ok(reply)
}

/// Remember the actual file the agent showed (a worker can show a file from its copy).
/// A different final file is demonstrable locally. Visual judgments belong to fresh eyes.
pub fn shown(core: &mut Core, id: SessionId, source: &Path, fingerprint: String) {
    let files = core.plan_runs.shown.entry(id).or_default();
    files.retain(|old| old.source != source);
    files.push(Shown {
        source: source.into(),
        fingerprint,
        reported: false,
    });
}

/// A requested correction holds the first stop. If the agent ends anyway, the result
/// still names the outstanding difference. Showing the file again replaces its baseline.
fn different(shown: &mut [Shown], hold: bool) -> Option<String> {
    let mut different = Vec::new();
    for artifact in shown {
        if (!hold || !artifact.reported)
            && file_digest(&artifact.source).ok().as_ref() != Some(&artifact.fingerprint)
        {
            artifact.reported |= hold;
            different.push(artifact.source.display().to_string());
        }
    }
    if different.is_empty() {
        return None;
    }
    Some(format!(
        "{} {}.",
        crate::packages::PICTURE_DIFFERENCE,
        different.join(", ")
    ))
}

fn departure(core: &mut Core, id: SessionId) -> Option<String> {
    let reason = different(core.plan_runs.shown.get_mut(&id)?, true)?;
    let settings = behaviour::read(core.terminals.data()).unwrap_or_else(|_| behaviour::defaults());
    let action = match settings.departure {
        Departure::FinishAndSaySo => {
            "Show the changed result or name the departure in your result."
        }
        Departure::StopAndWait => "Stop and ask the person about the departure.",
    };
    Some(format!("{reason} {action}"))
}

pub fn result_note(core: &mut Core, id: SessionId) -> Option<String> {
    let picture = core
        .plan_runs
        .shown
        .get_mut(&id)
        .and_then(|shown| different(shown, false));
    let code = effects::read(core, |tx| tx.session(id))
        .ok()
        .flatten()
        .and_then(|s| {
            crate::registry::observe(core, &s, &PlanHook::Stop)
                .ok()
                .flatten()
        });
    match (picture, code) {
        (Some(a), Some(b)) => Some(format!("{a}\n\n{b}")),
        (a, b) => a.or(b),
    }
}

pub fn finished(core: &mut Core, id: SessionId) {
    core.registry.end_turn(id);
    core.plan_runs.shown.remove(&id);
}
