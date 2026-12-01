//! “Usage”: the tokens the agents on this machine recorded, and the limits
//! their providers last reported (`docs/build/usage-service.md`).
//!
//! Every document here reads with the fields it does not know ignored, and
//! a counter or a window an agent does not report is absent, never zero.

use crate::ids::{ProjectId, TerminalId, Time};
use serde::{Deserialize, Serialize};

/// How a figure is known.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Known {
    /// Read from what the agent itself recorded.
    Measured,
    /// The agent's own estimate, or a figure derived from others.
    Estimated,
    /// Not recorded anywhere the service reads.
    Unknown,
}

/// Token counters. A counter the agent does not record is absent.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Tokens {
    /// Input not read from a cache.
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub input: Option<u64>,
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub output: Option<u64>,
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub cache_read: Option<u64>,
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub cache_write: Option<u64>,
    /// The part of `output` the agent counts as reasoning.
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub reasoning: Option<u64>,
    /// Every token the agent counted: input, output and both caches, as
    /// the agent itself totals them where it does.
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number"))]
    pub total: u64,
}

impl Tokens {
    /// Adds `other` counter by counter; a counter known on either side is known.
    pub fn add(&mut self, other: &Tokens) {
        fn sum(a: &mut Option<u64>, b: Option<u64>) {
            *a = match (*a, b) {
                (Some(x), Some(y)) => Some(x.saturating_add(y)),
                (x, y) => x.or(y),
            };
        }
        sum(&mut self.input, other.input);
        sum(&mut self.output, other.output);
        sum(&mut self.cache_read, other.cache_read);
        sum(&mut self.cache_write, other.cache_write);
        sum(&mut self.reasoning, other.reasoning);
        self.total = self.total.saturating_add(other.total);
    }

    pub fn is_empty(&self) -> bool {
        self.total == 0
    }
}

/// One turn of a session, or one part of it on one model: for Copilot,
/// which records its counts only when a run of it ends, one run.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageTurn {
    /// When its first counted record was written.
    pub time: Time,
    /// When its last counted record was written.
    pub end: Time,
    pub model: Option<String>,
    /// A sub-agent's turn, counted in its parent session.
    #[serde(default)]
    pub sub_agent: bool,
    pub tokens: Tokens,
}

/// One session of an agent on this machine, with its sub-agents.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageSession {
    pub agent: String,
    /// The agent's own id of the session.
    pub session: String,
    /// The terminal of Tasktap's that ran it, when one did.
    #[serde(default)]
    pub terminal: Option<TerminalId>,
    /// The folder it worked in, when the agent records one.
    #[serde(default)]
    pub folder: Option<String>,
    /// The project of Tasktap's that holds `folder`.
    #[serde(default)]
    pub project: Option<ProjectId>,
    #[serde(default)]
    pub models: Vec<String>,
    pub first: Time,
    pub last: Time,
    pub tokens: Tokens,
    /// The part of `tokens` its sub-agents used.
    #[serde(default)]
    pub sub_agents: Tokens,
    /// What the agent itself estimated the session cost, in US dollars:
    /// its own estimate, never a bill. Absent where the agent records none.
    #[serde(default)]
    pub agent_cost_usd: Option<f64>,
    pub known: Known,
    /// Why its figures can be short.
    #[serde(default)]
    pub note: Option<String>,
    /// Its records that should have named their counts and did not; they
    /// are not in these figures.
    #[serde(default)]
    #[cfg_attr(test, ts(type = "number"))]
    pub unread: u64,
    /// When the service last read its files.
    pub read: Time,
    /// Its turns on the day asked for, newest last; empty in a stored row.
    #[serde(default)]
    pub turns: Vec<UsageTurn>,
    /// Turns on that day left out of `turns` to keep the answer small.
    #[serde(default)]
    pub more_turns: u32,
}

/// The tokens of one agent, model and project on one day.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageDay {
    /// `YYYY-MM-DD` in the zone asked for, by when each turn began.
    pub day: String,
    pub agent: String,
    pub model: Option<String>,
    pub project: Option<ProjectId>,
    pub tokens: Tokens,
    /// The part of `tokens` sub-agents used.
    pub sub_agents: Tokens,
    pub known: Known,
}

/// The window a limit counts over.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum LimitKind {
    FiveHour,
    Weekly,
    /// A window of one model or group of models.
    Model,
    /// Money the account may spend beyond its plan.
    Spend,
    /// Another window; its name says which.
    Other,
}

/// What the provider said of one window.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum LimitState {
    /// The share of the window used, 0 to 100, and when it starts again.
    Used { percent: f64, resets: Option<Time> },
    /// The provider reported that the account has no such window.
    Absent,
    /// The service could not read it.
    Unknown { why: String },
}

/// Where a limit was read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum LimitSource {
    /// Claude Code's `get_usage` control request.
    GetUsage,
    /// Claude Code's status line input.
    StatusLine,
    /// A Codex session file, as its server last told it.
    Rollout,
    /// Antigravity's status, as its title script is told it.
    StatusPayload,
}

/// One window of an agent's limits, as last read.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageLimit {
    pub kind: LimitKind,
    /// The provider's own name of the window: a limit id, a model, a bucket.
    pub name: String,
    pub state: LimitState,
    /// When the provider said it.
    pub read: Time,
    pub source: LimitSource,
}

/// An agent's limits.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct AgentLimits {
    pub agent: String,
    /// The plan of the account, as the agent names it.
    #[serde(default)]
    pub plan: Option<String>,
    /// Whether the account has a subscription's limits at all; absent
    /// while not known.
    #[serde(default)]
    pub limited: Option<bool>,
    #[serde(default)]
    pub windows: Vec<UsageLimit>,
    /// A reading is under way.
    #[serde(default)]
    pub reading: bool,
}

/// How the service knows one agent's figures.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageSource {
    pub agent: String,
    pub tokens: Known,
    /// Its figures come per turn.
    pub turns: bool,
    pub limits: Known,
    /// What a reader of its figures should know.
    pub note: Option<String>,
}

/// `usage.read`: everything a usage view draws.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReadUsage {
    /// The day whose sessions to give, `YYYY-MM-DD` in `zone`; today when absent.
    #[serde(default)]
    pub day: Option<String>,
    /// The caller's offset from UTC in minutes, east positive.
    #[serde(default)]
    pub zone: i32,
    /// Read the limits again now, where an agent allows it.
    #[serde(default)]
    pub refresh: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UsageView {
    /// When the service last finished reading the agents' folders.
    pub read: Option<Time>,
    /// A reading of the agents' folders is under way.
    pub reading: bool,
    pub sources: Vec<UsageSource>,
    pub limits: Vec<AgentLimits>,
    /// The last 30 days, oldest first.
    pub days: Vec<UsageDay>,
    /// The sessions with turns on the day asked for.
    pub sessions: Vec<UsageSession>,
}

/// `session.turn_usage`: a session's turn ended, or its agent reported
/// limits. The service reads the session's files from where it stopped.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TurnUsage {
    /// The file the agent keeps the session in, as its hook names it.
    #[serde(default)]
    pub transcript: Option<String>,
    /// The agent's own id of the session, where its file is found by it.
    #[serde(default)]
    pub session: Option<String>,
    /// Limits the hook's payload carried.
    #[serde(default)]
    pub limits: Vec<UsageLimit>,
}
