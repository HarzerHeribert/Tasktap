//! “How agents use the surface”. A live run belongs to its main project even when its
//! terminal works in a copy. Pending changes belong to the run, never to the plan files.
use std::collections::HashMap;
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};

use crate::calls::{Caller, Cx};
use crate::{behaviour, effects, questions, serve::Core};
use sha2::{Digest, Sha256};
use tasktap_proto::{
    Code, Departure, Empty, Error, FOLLOW_PLAN, PlanChanges, PlanHook, PlanHookAnswer, ProjectId,
    ProjectKind, Rev, Session, SessionId, SessionState,
};

pub const DIRECT_WRITE: &str =
    "Change the project plan through tasktap project. Run tasktap project --help for its commands.";
const LEVELS: &str = "Just do it when the task changes nothing a person would want to see first.\nDo it and note it when you take a small turn. Propose the note on the plan so the person can undo it.\nShow first when you add or remove a part, change how parts work together or what the person sees, touch a decision, money, user data, secrets or a public interface, or would have to invent a rule or fallback.";
const COMMAND: &str = "Read the plan with tasktap project read. Use tasktap project propose part, propose step, ask --at or show <file> --at <element> --says <sentence>. Run tasktap project --help for the arguments.\nChange the plan only through tasktap project, which refuses a change without its text.";

#[derive(Default)]
pub struct Runs {
    pending: HashMap<SessionId, PlanChanges>,
    shown: HashMap<SessionId, Vec<Shown>>,
    adopted_briefs: HashMap<SessionId, String>,
}
struct Shown {
    source: PathBuf,
    fingerprint: [u8; 32],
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
        for change in &batch.changes {
            if let Some(old) = pending.changes.iter_mut().find(|old| old.at == change.at) {
                old.clone_from(change);
            } else {
                pending.changes.push(change.clone());
            }
        }
    }
}

/// Small read-only stand-in for package 1. Only the three accepted brief files are read.
/// Parts explicitly named by the task carry their descriptions. An unscoped task gets the index.
fn project_text(root: &Path, task: &str) -> io::Result<String> {
    fn optional(path: PathBuf) -> io::Result<String> {
        match std::fs::read_to_string(path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(String::new()),
            other => other,
        }
    }
    let plan = root.join(".tasktap/project");
    let purpose = optional(plan.join("purpose.md"))?;
    let parts = optional(plan.join("parts.md"))?;
    let decisions = optional(plan.join("decided.md"))?;
    let task = format!(" {} ", words(task));
    let mut names = Vec::new();
    let mut scoped = Vec::new();
    for item in parts.split("\n## ").skip(1) {
        let (name, rest) = item.split_once('\n').unwrap_or((item, ""));
        let name = name.trim();
        names.push(name);
        if task.contains(&format!(" {} ", words(name))) {
            let description = rest.split_once("\n\n").map_or("", |(_, body)| body.trim());
            scoped.push(format!("{name}: {description}"));
        }
    }
    let parts = if scoped.is_empty() {
        names.join(", ")
    } else {
        scoped.join("\n")
    };
    let decided = decisions
        .lines()
        .filter(|l| !l.starts_with("Key:"))
        .collect::<Vec<_>>()
        .join("\n");
    Ok([purpose.trim(), &format!("Parts: {parts}"), decided.trim()]
        .into_iter()
        .filter(|s| !s.is_empty() && *s != "Parts: ")
        .collect::<Vec<_>>()
        .join("\n\n"))
}

fn words(s: &str) -> String {
    s.split(|c: char| !c.is_alphanumeric())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

pub fn brief(core: &mut Core, project: ProjectId, task: &str) -> Result<String, Error> {
    let project = effects::read(core, |tx| tx.project(project))?
        .ok_or_else(|| Error::new(Code::Gone, "The project has closed."))?;
    let failed =
        |e: io::Error| Error::new(Code::Failed, format!("Cannot read the start brief: {e}"));
    let settings = behaviour::read(core.terminals.data()).map_err(failed)?;
    let mut sections = Vec::new();
    if project.kind != ProjectKind::Scratch {
        sections.push(project_text(Path::new(&project.folder), task).map_err(failed)?);
    }
    sections.extend([
        LEVELS.into(),
        COMMAND.into(),
        behaviour::instructions(&settings),
    ]);
    Ok(sections
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n"))
}

fn session(cx: &mut Cx) -> Result<Session, Error> {
    let Caller::Session(terminal) = cx.who else {
        return Err(Error::new(Code::Denied, "The hook needs a session token."));
    };
    questions::session(cx.core, terminal)
}

/// Called by the accepted plan writer and watcher at the wave join. Put edits in each inbox
/// immediately so even a tool call inside the terminal batching window sees the new plan.
pub fn publish(core: &mut Core, batch: PlanChanges) -> Result<(), Error> {
    if batch.changes.is_empty() {
        return Ok(());
    }
    let sessions = effects::read(core, |tx| tx.project_runs(batch.project_id))?;
    for s in sessions {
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
fn resolved(path: &Path) -> PathBuf {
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

pub(crate) fn fingerprint(path: &Path) -> io::Result<[u8; 32]> {
    if !std::fs::metadata(path)?.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "The preview needs a regular file.",
        ));
    }
    let mut file = std::fs::File::open(path)?;
    let mut hash = Sha256::new();
    let mut buf = [0; 16384];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n]);
    }
    Ok(hash.finalize().into())
}

/// Remember the actual file the agent showed (a worker can show a file from its copy).
/// A different final file is demonstrable locally. Visual judgments belong to fresh eyes.
pub fn shown(core: &mut Core, id: SessionId, source: &Path, fingerprint: [u8; 32]) {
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
            && fingerprint(&artifact.source).ok() != Some(artifact.fingerprint)
        {
            artifact.reported |= hold;
            different.push(artifact.source.display().to_string());
        }
    }
    if different.is_empty() {
        return None;
    }
    Some(format!(
        "The result differs from what you showed: {}.",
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
    different(core.plan_runs.shown.get_mut(&id)?, false)
}

pub fn finished(core: &mut Core, id: SessionId) {
    core.plan_runs.shown.remove(&id);
}
