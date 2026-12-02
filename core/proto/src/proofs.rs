//! “Proofs”: a proof runs as its own process and its outcome is known. The service starts it on the person's press or
//! an agent's explicit command (`plan.prove`), runs the command the proof's entry holds at that moment, and keeps each
//! run as a line of the plan's record. Writing or changing a proof never runs it.
use crate::{ProjectId, TerminalId, Time};
use serde::{Deserialize, Serialize};

/// `plan.prove`: runs a proof's command, as its entry holds it now, in a terminal of its own. The command is read
/// from the entry, never from the caller.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
#[serde(deny_unknown_fields)]
pub struct ProveProof {
    /// A session may omit its own project. A device names the open project.
    pub project_id: Option<ProjectId>,
    /// The proof's key.
    pub proof: String,
    /// The terminal the run gets, minted by the caller: the same id again is the same press.
    pub terminal: TerminalId,
    /// The command the caller showed the person before the press. When the entry holds another one now, nothing
    /// runs and the call is `conflict`.
    #[serde(default)]
    pub seen: Option<String>,
}

words! {
    /// How a proof's run stands: it runs; it ended with exit status 0, with another status (or could not start), by
    /// a signal; or it was interrupted, because its terminal was closed or the service ended while it ran.
    pub enum ProofOutcome { Running, Passed, Failed, Signalled, Interrupted }
}

/// One run of a proof, on the record line it writes: tool `Proof`, place the proof's key, action `started` while it
/// runs and `ran` once it ended.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProofRun {
    pub outcome: ProofOutcome,
    /// The command that ran: the proof's `Run:` as its entry held it at the press. A proof whose command differs
    /// now has not run since its command changed.
    pub command: String,
    /// The terminal it ran in.
    pub terminal: TerminalId,
    pub started: Time,
    /// Absent while it runs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub ended: Option<Time>,
    /// A failed run's exit status; absent when the command could not start.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub exit: Option<u32>,
}
