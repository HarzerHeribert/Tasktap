//! Agents a person started by hand in a Tasktap shell (design §4, §7), as the
//! core sees them; the shim itself is `roles::shim`.
//!
//! `session.adopt` makes such an agent a session of the shell's terminal. The
//! session belongs to the shim's connection: when that ends before the shim
//! reported the agent's exit, the session ends with it. A follow-up is typed
//! into that terminal only while the shim holds it (`shim.hold`): the shim has
//! confirmed its agent still runs in the foreground and keeps the terminal
//! until the text is written, so the text never reaches the shell beneath.

use std::rc::Rc;
use std::time::Duration;

use tasktap_proto::call::{self, Code, Error};
use tasktap_proto::{Adopt, Outcome, SessionId, ShimHold};

use crate::calls::{Caller, Cx};
use crate::conn::Link;
use crate::effects;
use crate::serve::Core;
use crate::state::{self, Deliver, Event};

/// Longest a shim may take to answer `shim.hold`.
const ANSWER: Duration = Duration::from_secs(5);

const UNHELD: &str = "the agent no longer runs in its shell, so the follow-up was not typed";

#[derive(Default)]
pub struct Shims {
    /// Each adopted session with the connection of the shim that adopted it.
    adopted: Vec<(SessionId, Rc<Link>)>,
    /// Set by `fixture.script`'s `pause`: follow-ups not typed yet, each
    /// with the shim that holds its terminal, if its session is adopted.
    #[cfg(feature = "fixtures")]
    paused: Option<Vec<(Deliver, Option<Rc<Link>>)>>,
}

/// `session.adopt`: a new session in the caller's shell, owned by this connection.
pub fn adopt(cx: &mut Cx, args: Adopt) -> Result<SessionId, Error> {
    let Caller::Session(terminal) = cx.who else {
        return Err(Error::new(Code::Denied, "only a shell's token adopts"));
    };
    let session = state::fresh(cx.core.seams.now()).map_err(effects::stored)?;
    let project = effects::read(cx.core, |tx| {
        let shell = tx.terminal(terminal)?;
        match shell.and_then(|t| t.project_id) {
            Some(id) => Ok(Some(id)),
            None => Ok(tx.scratch()?.map(|p| p.id)),
        }
    })?
    .ok_or_else(|| Error::new(Code::Gone, "The project has closed."))?;
    let brief = crate::plan_runs::brief(cx.core, project, "", false)?;
    let event = Event::Adopt {
        session,
        terminal,
        agent: args.agent,
        cwd: args.cwd,
    };
    if let Err(r) = effects::run(cx.core, event) {
        let why = effects::refusal("session.adopt", r);
        return Err(why.unwrap_or_else(|| Error::new(Code::Conflict, "session.adopt repeated")));
    }
    cx.core.plan_runs.adopt(session, brief);
    cx.core.shims.adopted.push((session, cx.link.clone()));
    Ok(session)
}

/// A connection ended: the sessions its shim adopted end with it. One whose
/// exit the shim reported has ended already, and this changes nothing.
pub fn left(core: &mut Core, link: &Rc<Link>) {
    let mut ended = Vec::new();
    core.shims.adopted.retain(|(session, l)| {
        let mine = Rc::ptr_eq(l, link);
        if mine {
            ended.push(*session);
        }
        !mine
    });
    for session in ended {
        let event = Event::Exited {
            session,
            code: None,
            silent: false,
        };
        let _ = effects::run(core, event);
    }
}

/// Takes a follow-up for an adopted session and types it once its shim holds
/// the terminal; reports a failure instead when it cannot hold it. Any other
/// follow-up is handed back for the launcher, unless paused.
pub fn deliver(core: &mut Core, d: Deliver) -> Option<Deliver> {
    let session = effects::read(core, |tx| tx.session(d.session));
    if !session.ok().flatten().is_some_and(|s| s.adopted) {
        #[cfg(feature = "fixtures")]
        if let Some(paused) = &mut core.shims.paused {
            paused.push((d, None));
            return None;
        }
        return Some(d);
    }
    let shim = core.shims.adopted.iter().find(|(session, link)| {
        *session == d.session && link.peer().is_some_and(|peer| peer.holds)
    });
    let Some(link) = shim.map(|(_, link)| link.clone()) else {
        effects::failed(core, d.attempt, UNHELD.into());
        return None;
    };
    let held = link.call::<call::ShimHold>(&ShimHold {
        hold: true,
        stop: false,
    });
    let me = core.me.clone();
    tokio::task::spawn_local(async move {
        let held = tokio::time::timeout(ANSWER, held).await;
        let Some(core) = me.upgrade() else { return };
        let mut core = core.borrow_mut();
        if !matches!(held, Ok(Ok(Outcome::Ok(_)))) {
            // A late yes must not keep the shim waiting for a release.
            link.call::<call::ShimHold>(&ShimHold {
                hold: false,
                stop: false,
            });
            effects::failed(&mut core, d.attempt, UNHELD.into());
            return;
        }
        #[cfg(feature = "fixtures")]
        if let Some(paused) = &mut core.shims.paused {
            paused.push((d, Some(link)));
            return;
        }
        type_held(&mut core, d, link);
    });
    None
}

/// Only a foreground agent receives plan text. The shell stays held until the write finishes.
pub fn plan_line(core: &mut Core, id: SessionId, prompt: bool) {
    let Some((_, link)) = core
        .shims
        .adopted
        .iter()
        .find(|(s, l)| *s == id && l.peer().is_some_and(|p| p.holds))
    else {
        return;
    };
    let link = link.clone();
    let hold = |hold| ShimHold { hold, stop: false };
    let answer = link.call::<call::ShimHold>(&hold(true));
    let me = core.me.clone();
    tokio::task::spawn_local(async move {
        let held = tokio::time::timeout(ANSWER, answer).await;
        if matches!(held, Ok(Ok(Outcome::Ok(_))))
            && let Some(core) = me.upgrade()
        {
            let typing = {
                let mut core = core.borrow_mut();
                let session = effects::read(&mut core, |tx| tx.session(id)).ok().flatten();
                session
                    .filter(|s| s.state == tasktap_proto::SessionState::Working)
                    .filter(|_| {
                        effects::read(&mut core, |tx| tx.open_asked(id))
                            .is_ok_and(|(mine, _)| mine == 0)
                    })
                    .and_then(|s| s.terminal_id)
                    .filter(|t| crate::terminal::foreground_is(&core, *t, link.pid.get()))
                    .and_then(|t| {
                        crate::plan_runs::line_for(&core, id, prompt).map(|line| (t, line))
                    })
                    .and_then(|(t, line)| crate::terminal::paste(&mut core, t, &line)?.ok())
                    .map(|typing| crate::plan_runs::track_line(&mut core, id, typing, prompt))
            };
            if let Some(typing) = typing {
                let _ = effects::written(typing, true).await;
            }
        }
        link.call::<call::ShimHold>(&hold(false));
    });
}

/// Has the shim of an adopted session end its agent, whose session the
/// state machine has ended (`thought.stop`). A shim that cannot be asked,
/// having offered no `shim.hold`, leaves its agent running unobserved.
pub fn stop(core: &mut Core, session: SessionId) {
    let shim = core
        .shims
        .adopted
        .iter()
        .find(|(s, link)| *s == session && link.peer().is_some_and(|peer| peer.holds));
    if let Some((_, link)) = shim {
        let stop = ShimHold {
            hold: false,
            stop: true,
        };
        link.call::<call::ShimHold>(&stop);
    }
}

/// Types a follow-up while its shim holds the terminal, and lets the shim
/// go once the text is written, or none of it is still to come.
fn type_held(core: &mut Core, d: Deliver, link: Rc<Link>) {
    let held = effects::Held {
        by: crate::launch::Holder(link.pid.get()),
        release: Box::new(move |_| {
            link.call::<call::ShimHold>(&ShimHold {
                hold: false,
                stop: false,
            });
        }),
    };
    effects::typed(core, d, Some(held));
}

/// `fixture.script`'s `pause`: follow-ups wait untyped until a script
/// without it, which has the launcher type each one, and one held by its
/// shim only while that shim is still connected. A shim that left gave up
/// the terminal, so its text is dropped.
#[cfg(feature = "fixtures")]
pub fn pause(core: &mut Core, pause: bool) {
    let waiting = core.shims.paused.take();
    if pause {
        core.shims.paused = Some(waiting.unwrap_or_default());
        return;
    }
    for (d, link) in waiting.unwrap_or_default() {
        match link {
            None => drop(effects::typed(core, d, None)),
            Some(link) if core.links.iter().any(|l| Rc::ptr_eq(l, &link)) => {
                type_held(core, d, link);
            }
            Some(_) => drop(effects::failed(core, d.attempt, UNHELD.into())),
        }
    }
}

/// The follow-ups waiting while paused.
#[cfg(feature = "fixtures")]
pub fn held(core: &Core) -> Vec<tasktap_proto::ThoughtId> {
    let paused = core.shims.paused.iter().flatten();
    paused.map(|(d, _)| d.thought).collect()
}

/// `serve --fixture-token`: the token of a shell terminal that has a record
/// and no process, so tests can adopt agents before the core runs shells.
#[cfg(feature = "fixtures")]
pub fn fixture_shell(
    store: &mut crate::store::Store,
    token: &tasktap_proto::Secret,
    now: tasktap_proto::Time,
) -> crate::store::Result<()> {
    use tasktap_proto::{Offset, Rev, Terminal, TerminalKind, TerminalState};
    let hash = crate::handshake::hash(token);
    let mut tx = store.begin()?;
    match tx.terminal_by_token(&hash)? {
        // Recovery marked it lost with the boot before.
        Some(mut shell) => {
            shell.state = TerminalState::Running;
            tx.update_terminal(&shell)?;
        }
        None => {
            let shell = Terminal {
                worker: None,
                agent: None,
                id: state::fresh(now)?,
                rev: Rev::ZERO,
                project_id: None,
                kind: TerminalKind::Shell,
                title: "shell".into(),
                cwd: String::new(),
                argv: Vec::new(),
                cols: 80,
                rows: 24,
                state: TerminalState::Running,
                exit: None,
                offset: Offset::ZERO,
            };
            tx.insert_terminal(&shell, Some(&hash))?;
        }
    }
    tx.commit().map(drop)
}
