//! “Proofs”: a proof runs as its own process and its outcome is known (`docs/build/many-views-proofs.md`).
//!
//! The person's press on a proof's board, or an agent's explicit `tasktap project prove`, asks the service to run it
//! (`plan.prove`). The service reads the command from the proof's entry as it stands at that moment, never from the
//! caller, and starts a terminal whose direct child runs it through the person's login shell in the project's folder.
//! Its exit is the run's outcome: passed on 0, failed with any other status, ended by a signal, or interrupted when
//! the terminal was stopped (its pane closed, its project closed, the service ending). The pane then goes on as the
//! person's shell, as an agent's does after its agent ends. Each run is one line of the plan's record, written the way
//! an agent's run is: a started line while it runs, replaced by the line of its outcome once it ends. Nothing else
//! starts a run: a write that adds or changes a proof never does.
use super::*;
use crate::calls::{Caller, Cx};
use crate::effects::{self, stored};
use crate::serve::Core;

/// A proof's run while its terminal runs it: what its end records.
pub(crate) struct Running {
    pub project: ProjectId,
    pub key: String,
    /// The run's key among the store's runs, which its outcome finishes.
    run: String,
    /// The run's started line, the one its outcome replaces.
    line: ProjectRecord,
}

/// How a proof's terminal ended its run.
pub(crate) enum Ended {
    /// The direct child exited with this status, none when a signal ended it.
    Exited(Option<u32>),
    /// The terminal was stopped while the child ran.
    Stopped,
    /// The child could not be started.
    NotStarted,
}

/// `plan.prove`: the terminal the proof runs in, started now unless the proof runs already (a second press goes to
/// the running terminal) or this terminal id was this press before.
pub(crate) fn prove(cx: &mut Cx, args: ProveProof) -> Result<TerminalId, Error> {
    let p = project(cx, args.project_id)?;
    let plan = Plan::load(Path::new(&p.folder))?;
    let e = plan.element(&args.proof)?;
    let ElementBody::Proof { run, .. } = &e.body else {
        return Err(invalid(format!("{} is not a proof.", e.name)));
    };
    if args.seen.as_ref().is_some_and(|seen| seen != run) {
        return Err(Error::new(
            Code::Conflict,
            "The proof's command changed since it was shown. Nothing ran.",
        ));
    }
    if let Some(running) = crate::terminal::proving(cx.core, p.id, &e.key) {
        return Ok(running);
    }
    if effects::read(cx.core, |tx| tx.terminal(args.terminal))?.is_some() {
        return Ok(args.terminal);
    }
    let argv = command(run)?;
    let (who, session, from) = match cx.who {
        Caller::Session(t) => {
            let s = effects::read(cx.core, |tx| tx.terminal_session(t))?;
            let who = s
                .as_ref()
                .map_or_else(|| "terminal".into(), |s| s.agent.clone());
            (who, s.map(|s| s.id), Some(t))
        }
        _ => ("you".to_owned(), None, None),
    };
    let id = args.terminal;
    let mut line = record::line(&who, "Proof", "started", &e.name, &e.key);
    (line.session, line.terminal) = (session, from.filter(|_| session.is_some()));
    line.proof = Some(ProofRun {
        outcome: ProofOutcome::Running,
        command: run.clone(),
        terminal: id,
        started: line.when,
        ended: None,
        exit: None,
    });
    let row = Terminal {
        worker: None,
        agent: None,
        id,
        rev: Rev::ZERO,
        project_id: Some(p.id),
        kind: TerminalKind::Task,
        title: e.name.clone(),
        argv,
        cwd: p.folder.clone(),
        cols: 96,
        rows: 30,
        state: TerminalState::Running,
        exit: None,
        offset: Offset::ZERO,
    };
    let running = Running {
        project: p.id,
        key: e.key.clone(),
        run: format!("proof/{}", id.uuid()),
        line,
    };
    let token = Secret::mint();
    effects::write(cx.core, |tx| {
        tx.insert_terminal(&row, Some(&crate::handshake::hash(&token)))
            .map_err(stored)?;
        tx.queue_run(p.id, &running.run, &running.line, false)
            .map_err(stored)
    })?;
    if let Err(why) = crate::terminal::start_proof(cx.core, &row, token, running) {
        effects::ended(cx.core, id, None, Some(Offset::ZERO));
        return Err(Error::new(
            Code::Failed,
            format!("cannot open a terminal: {why}"),
        ));
    }
    record::flush_runs(cx.core);
    Ok(id)
}

/// What the terminal's direct child runs: the command through the person's login shell. The command prompt on
/// Windows reads a quote by its own rules, which a command line written for a program cannot carry, so a command
/// with one is refused there before anything runs.
fn command(run: &str) -> Result<Vec<String>, Error> {
    let shell = crate::terminal::process::shell();
    if cfg!(windows) {
        if run.contains('"') {
            return Err(invalid(
                "On Windows a proof's command cannot hold a double quote: the command prompt reads it by its own rules.",
            ));
        }
        return Ok(vec![
            shell,
            "/d".into(),
            "/s".into(),
            "/c".into(),
            run.into(),
        ]);
    }
    Ok(vec![shell, "-l".into(), "-c".into(), run.into()])
}

/// The run has ended: its line of the record now says how, when, and with which status.
pub(crate) fn ended(core: &mut Core, running: Running, how: Ended) {
    let (outcome, exit) = match how {
        Ended::Stopped => (ProofOutcome::Interrupted, None),
        Ended::Exited(Some(0)) => (ProofOutcome::Passed, None),
        Ended::Exited(Some(status)) => (ProofOutcome::Failed, Some(status)),
        Ended::Exited(None) => (ProofOutcome::Signalled, None),
        Ended::NotStarted => (ProofOutcome::Failed, None),
    };
    let mut line = running.line;
    let now = effects::wall();
    (line.id, line.when) = (format!("{:016}-{}", now.get(), BoardId::mint().uuid()), now);
    line.action = "ran".into();
    if let Some(proof) = &mut line.proof {
        (proof.outcome, proof.ended, proof.exit) = (outcome, Some(now), exit);
    }
    let written = effects::write(core, |tx| {
        tx.queue_run(running.project, &running.run, &line, true)
            .map_err(stored)
    });
    match written {
        Ok(()) => record::flush_runs(core),
        Err(e) => crate::serve::say(format_args!(
            "Could not record how the proof {} ended: {}",
            running.key, e.message
        )),
    }
}

impl Plan {
    /// “Proofs”: a proof's newest run, from the record.
    pub(crate) fn last_run(&self, key: &str) -> Option<&ProjectRecord> {
        self.proof_runs.get(key)
    }

    /// What `read` says of a proof beyond its command: who wrote the command and how its last run went.
    pub(crate) fn proof_words(&self, e: &PlanElement) -> Vec<String> {
        let ElementBody::Proof { run, run_by, .. } = &e.body else {
            return Vec::new();
        };
        let mut lines = Vec::new();
        if let Some(by) = run_by.as_ref().or(e.author.as_ref()) {
            let by = match by {
                PlanAuthor::Person => "the person",
                by => record::actor(by),
            };
            lines.push(format!("Run by: {by}"));
        }
        let Some(last) = self.last_run(&e.key) else {
            return lines;
        };
        let Some(proof) = &last.proof else {
            return lines;
        };
        let who = if last.who == "you" {
            "the person"
        } else {
            &last.who
        };
        let at = |t: Time| utc(t);
        let how = match proof.outcome {
            ProofOutcome::Running => format!("running since {}", at(proof.started)),
            ProofOutcome::Passed => format!("passed at {}", at(last.when)),
            ProofOutcome::Failed => match proof.exit {
                Some(status) => format!("failed with exit status {status} at {}", at(last.when)),
                None => format!("failed to start at {}", at(last.when)),
            },
            ProofOutcome::Signalled => format!("ended by a signal at {}", at(last.when)),
            ProofOutcome::Interrupted => format!("interrupted at {}", at(last.when)),
        };
        if &proof.command == run {
            lines.push(format!("Last run: {how}, asked by {who}."));
        } else {
            lines.push(format!(
                "Not run since its command changed. Its last run, of {}: {how}, asked by {who}.",
                proof.command
            ));
        }
        lines
    }
}

/// A time as a reader in any zone can place it.
fn utc(t: Time) -> String {
    let at = ::time::OffsetDateTime::from_unix_timestamp_nanos(i128::from(t.get()) * 1_000_000)
        .unwrap_or(::time::OffsetDateTime::UNIX_EPOCH);
    format!(
        "{}-{:02}-{:02} {:02}:{:02} UTC",
        at.year(),
        u8::from(at.month()),
        at.day(),
        at.hour(),
        at.minute()
    )
}
