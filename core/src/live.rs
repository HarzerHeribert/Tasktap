//! “Terminals first”. A command connection, a mapped edit or a worker owns a
//! passing signal. Closing a window releases its selection. Neither goes to disk.
use crate::{
    calls::{Caller, Cx},
    conn::Link,
    effects, plan,
    serve::Core,
};
use std::{
    collections::HashMap,
    rc::Rc,
    time::{Duration, Instant},
};
use tasktap_proto::*;

const LINGER: Duration = Duration::from_secs(3);

#[derive(PartialEq)]
enum Source {
    Command(usize),
    Worker(TerminalId),
    Code(TerminalId, String),
    Finished,
}

struct Standing {
    source: Source,
    mark: LiveMark,
    expires: Option<Instant>,
}
#[derive(Default)]
struct Board {
    sequence: u64,
    marks: Vec<Standing>,
    windows: Vec<(usize, String, ProjectView)>,
    readers: Vec<(Rc<Link>, CallId)>,
}
impl Board {
    fn page(&self) -> LivePage {
        LivePage {
            version: self.sequence.to_string(),
            marks: self.marks.iter().map(|s| s.mark.clone()).collect(),
        }
    }
    fn changed(&mut self) {
        self.sequence += 1;
        if self.readers.is_empty() {
            return;
        }
        let page = self.page();
        for (link, id) in self.readers.drain(..) {
            link.send(&call::ProjectLive::reply(id, Ok(page.clone())));
        }
    }
    fn put(&mut self, source: Source, mark: LiveMark) {
        if let Some(old) = self.marks.iter_mut().find(|s| {
            (s.source == source || s.source == Source::Finished)
                && s.mark.at == mark.at
                && s.mark.agent == mark.agent
                && s.mark.terminal == mark.terminal
                && s.mark.word == mark.word
        }) {
            old.source = source;
            old.expires = None;
            old.mark.refusal = mark.refusal;
        } else {
            self.marks.push(Standing {
                source,
                mark,
                expires: None,
            });
        }
        self.changed();
    }
}
#[derive(Default)]
pub(crate) struct Activity {
    boards: HashMap<ProjectId, Board>,
    workers: HashMap<ThoughtId, TerminalId>,
    timer: Option<tokio::task::AbortHandle>,
    /// A scoped draft or read-back may be announced before its terminal exists.
    pub(crate) assignments: HashMap<ThoughtId, WorkAt>,
}
impl Activity {
    pub(crate) fn close(&mut self, id: ProjectId) {
        if let Some(mut board) = self.boards.remove(&id) {
            for (link, call) in board.readers.drain(..) {
                link.send(&call::ProjectLive::reply(
                    call,
                    Err(Error::new(Code::Gone, "The project closed.")),
                ));
            }
        }
    }
}
fn invalid(words: &str) -> Error {
    Error::new(Code::Invalid, words)
}
pub(crate) fn project(cx: &mut Cx, folder: Option<&str>) -> Result<ProjectId, Error> {
    if let Caller::Session(_) = cx.who {
        return Ok(plan::project(cx, None)?.id);
    }
    // Outside commands send a canonical path. Compare it in the form project.add stores,
    // including drive and UNC paths on Windows.
    let folder = crate::terminal::folder(folder.ok_or_else(|| invalid(plan::NO_PROJECT))?.into());
    effects::read(cx.core, |tx| tx.projects())?
        .into_iter()
        .find(|p| {
            p.open && p.kind == ProjectKind::Folder && std::path::Path::new(&p.folder) == folder
        })
        .map(|p| p.id)
        .ok_or_else(|| invalid(plan::NO_PROJECT))
}
pub(crate) fn signal(cx: &mut Cx, args: SignalWork) -> Result<(), Error> {
    let id = project(cx, args.folder.as_deref())?;
    let (terminal, agent) = match cx.who {
        Caller::Session(t) => (Some(t), crate::questions::session(cx.core, t)?.agent),
        _ => (
            None,
            args.agent
                .ok_or_else(|| invalid("Name the outside agent."))?,
        ),
    };
    if args.places.len() > 256
        || agent.len() > MAX_LINE
        || args.places.iter().any(|p| p.len() > MAX_LINE)
        || args.refusal.as_ref().is_some_and(|v| v.len() > MAX_TEXT)
    {
        return Err(invalid("The activity description is too long."));
    }
    let mut places = args.places;
    for place in &mut places {
        if let Ok(result) =
            serde_json::from_value::<ResultId>(serde_json::Value::String(place.clone()))
            && let Ok(Some(r)) = effects::read(cx.core, |tx| crate::packages::returned(tx, result))
            && r.project_id == id
        {
            *place = r.package;
        }
    }
    let board = cx.core.live.boards.entry(id).or_default();
    let source = Rc::as_ptr(cx.link) as usize;
    // A later, resolved destination replaces the command's initial heading.
    board
        .marks
        .retain(|s| s.source != Source::Command(source) || places.contains(&s.mark.at));
    let places = places
        .into_iter()
        .filter_map(|at| {
            if at == "@worker" {
                board
                    .marks
                    .iter()
                    .find(|s| matches!(s.source, Source::Worker(_)) && s.mark.terminal == terminal)
                    .map(|s| s.mark.at.clone())
            } else {
                Some(at)
            }
        })
        .collect::<Vec<_>>();
    for at in places {
        board.put(
            Source::Command(source),
            LiveMark {
                at,
                agent: agent.clone(),
                terminal,
                word: args.word,
                since: effects::wall(),
                refusal: args.refusal.clone(),
            },
        );
    }
    crate::usage::touched(cx.core);
    Ok(())
}
pub(crate) fn watch(cx: &mut Cx, args: WatchCode) -> Option<Control> {
    if let Err(e) = plan::project(cx, Some(args.project_id)) {
        return Some(call::ProjectLive::reply(cx.id, Err(e)));
    }
    let board = cx.core.live.boards.entry(args.project_id).or_default();
    // A tab that was hidden can mount again before its previous read has woken.
    board.readers.retain(|(link, id)| {
        if Rc::ptr_eq(link, cx.link) {
            link.send(&call::ProjectLive::reply(
                *id,
                Err(Error::new(Code::Gone, "A newer activity read is open.")),
            ));
            false
        } else {
            true
        }
    });
    if args.since.as_deref() != Some(&board.sequence.to_string()) {
        return Some(call::ProjectLive::reply(cx.id, Ok(board.page())));
    }
    board.readers.push((cx.link.clone(), cx.id));
    None
}
pub(crate) fn view(cx: &mut Cx, args: ShowProjectView) -> Result<(), Error> {
    plan::project(cx, Some(args.project_id))?;
    let board = cx.core.live.boards.entry(args.project_id).or_default();
    let owner = Rc::as_ptr(cx.link) as usize;
    board
        .windows
        .retain(|(link, win, _)| *link != owner || *win != args.window);
    if let Some(view) = args.view {
        board.windows.push((owner, args.window, view));
    }
    Ok(())
}
pub(crate) fn location(cx: &mut Cx, args: LiveFolder) -> Result<Option<ProjectView>, Error> {
    let id = project(cx, args.folder.as_deref())?;
    Ok(cx
        .core
        .live
        .boards
        .get(&id)
        .and_then(|b| b.windows.last())
        .map(|(_, _, v)| v.clone()))
}
fn finish(core: &mut Core, matches: impl Fn(&Source) -> bool) {
    let end = Instant::now() + LINGER;
    let mut changed = false;
    for b in core.live.boards.values_mut() {
        for s in &mut b.marks {
            if matches(&s.source) {
                s.source = Source::Finished;
                s.expires = Some(end);
                changed = true;
            }
        }
    }
    if changed {
        crate::usage::touched(core);
        if core.live.timer.is_none() {
            schedule(core);
        }
    }
}
fn schedule(core: &mut Core) {
    let next = core
        .live
        .boards
        .values()
        .flat_map(|b| b.marks.iter().filter_map(|s| s.expires))
        .min();
    let Some(next) = next else { return };
    let weak = core.me.clone();
    core.live.timer = Some(
        tokio::task::spawn_local(async move {
            tokio::time::sleep_until(next.into()).await;
            if let Some(core) = weak.upgrade() {
                let mut core = core.borrow_mut();
                core.live.timer = None;
                let mut gone = false;
                for board in core.live.boards.values_mut() {
                    let n = board.marks.len();
                    board
                        .marks
                        .retain(|s| s.expires.is_none_or(|end| end > Instant::now()));
                    if n != board.marks.len() {
                        board.changed();
                        gone = true;
                    }
                }
                if gone {
                    crate::usage::touched(&mut core);
                }
                schedule(&mut core);
            }
        })
        .abort_handle(),
    );
}
/// “Statistics”: every standing mark, with its project.
pub(crate) fn marks(core: &Core) -> Vec<(ProjectId, LiveMark)> {
    (core.live.boards.iter())
        .flat_map(|(p, b)| b.marks.iter().map(move |s| (*p, s.mark.clone())))
        .collect()
}
pub(crate) fn disconnected(core: &mut Core, link: &Rc<Link>) {
    let owner = Rc::as_ptr(link) as usize;
    for b in core.live.boards.values_mut() {
        b.readers.retain(|(r, _)| !Rc::ptr_eq(r, link));
        b.windows.retain(|(r, _, _)| *r != owner);
    }
    finish(core, |s| *s == Source::Command(owner));
}
pub(crate) fn worker(
    core: &mut Core,
    project: ProjectId,
    terminal: TerminalId,
    agent: String,
    at: String,
    word: LiveWord,
) {
    core.live.boards.entry(project).or_default().put(
        Source::Worker(terminal),
        LiveMark {
            agent,
            at,
            terminal: Some(terminal),
            word,
            since: effects::wall(),
            refusal: None,
        },
    );
    crate::usage::touched(core);
}
pub(crate) fn ended(core: &mut Core, t: TerminalId) {
    finish(
        core,
        |s| matches!(s,Source::Worker(id)|Source::Code(id,_) if *id==t),
    );
}
pub(crate) fn code(core: &mut Core, s: &Session, at: &str, path: &str, done: bool) {
    // “Same page”: a code write places its session at the code's element.
    if core
        .plan_runs
        .wrote_at(s.id)
        .is_none_or(|before| before != at)
    {
        core.plan_runs.wrote(s.id, at.into());
        core.plans.signal(s.project_id);
    }
    let Some(t) = s.terminal_id else { return };
    core.live.boards.entry(s.project_id).or_default().put(
        Source::Code(t, path.into()),
        LiveMark {
            agent: s.agent.clone(),
            at: at.into(),
            terminal: Some(t),
            word: LiveWord::Building,
            since: effects::wall(),
            refusal: None,
        },
    );
    crate::usage::touched(core);
    if done {
        code_finished(core, t, path);
    }
}

pub(crate) fn code_finished(core: &mut Core, terminal: TerminalId, path: &str) {
    finish(
        core,
        |source| matches!(source, Source::Code(id, p) if *id == terminal && p == path),
    );
}

// The session gains its terminal in the launch transaction. A thought can have
// been published earlier, before a mark could lead to its pane.
fn start_assigned(core: &mut Core, session: &Session, task: ThoughtId, terminal: TerminalId) {
    let place = effects::read(core, |tx| {
        if let Some(job) = tx.package_job(task)? {
            return Ok(Some((job.build.package, LiveWord::Building)));
        }
        Ok(tx.challenge_job(task)?.map(|job| {
            (
                job.trial.map_or(job.part, |point| point.uuid().to_string()),
                LiveWord::Testing,
            )
        }))
    })
    .ok()
    .flatten();
    let place = place.or_else(|| {
        let place = core.live.assignments.get(&task)?;
        Some((place.at.clone(), place.word))
    });
    if let Some((at, word)) = place {
        core.plan_runs.work_at(session.id, at.clone());
        worker(
            core,
            session.project_id,
            terminal,
            session.agent.clone(),
            at,
            word,
        );
        core.live.workers.insert(task, terminal);
    }
}

/// Use the same committed turn and terminal as the pane, including follow-up draws
/// in an existing terminal. The result can outlive its terminal's last turn.
pub(crate) fn workers(core: &mut Core, change: &Change) {
    for set in &change.sets {
        match set {
            Set::Thoughts(rows) => {
                for t in &rows.put {
                    if matches!(t.phase, Phase::Done | Phase::Failed) {
                        core.live.assignments.remove(&t.id);
                        if let Some(id) = core.live.workers.remove(&t.id) {
                            ended(core, id);
                        }
                    }
                }
            }
            Set::Terminals(rows) => {
                for id in rows
                    .put
                    .iter()
                    .filter(|t| t.state != TerminalState::Running)
                    .map(|t| t.id)
                    .chain(rows.del.iter().copied())
                {
                    ended(core, id);
                }
            }
            Set::Sessions(rows) => {
                for s in &rows.put {
                    if !matches!(s.state, SessionState::Ended)
                        && let (Some(task), Some(terminal)) = (s.thought_id, s.terminal_id)
                        && !core.live.workers.contains_key(&task)
                    {
                        start_assigned(core, s, task, terminal);
                    }
                    if matches!(s.state, SessionState::Ended | SessionState::Idle)
                        && let Some(t) = s.terminal_id
                    {
                        finish(core, |src| matches!(src,Source::Code(id,_) if *id==t));
                    }
                }
            }
            _ => {}
        }
    }
}
