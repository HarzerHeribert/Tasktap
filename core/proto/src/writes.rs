//! Rebuild plan 2, “The contract”. A write receipt names the Record line both
//! sides use to acknowledge or undo exactly what was displayed.
use crate::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WriteReceipt {
    /// “Hands on the board”. A grouped person edit can be undone or redone
    /// from its board history as well as taken back from its Record line.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub action_id: Option<BoardId>,
    pub rev: Rev,
    pub at: String,
    pub record: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SeenWrite {
    pub at: String,
    pub record: String,
    /// “Same page”: the session whose write this is, when it wrote from a Tasktap terminal. The window sends
    /// back what it was given; the service compares only `at` and `record`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub session: Option<SessionId>,
    /// “Keys that say their outcome”: the write added the entry, so taking it back removes the entry; otherwise
    /// taking it back restores what the entry held before. The service ignores it on the way back.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(test, ts(as = "Option<bool>", optional))]
    pub added: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SeeWrites {
    pub project_id: ProjectId,
    pub writes: Vec<SeenWrite>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct TakeBackWrite {
    pub project_id: Option<ProjectId>,
    pub record: String,
}

/// The previous Markdown block or pin JSON and its sibling position. A null
/// previous block means insertion. A null digest means the write removed it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RecordedBlock {
    pub at: String,
    pub file: String,
    pub previous: Option<String>,
    pub previous_after: Option<String>,
    pub written_digest: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct MarkAgreement {
    pub project_id: Option<ProjectId>,
    pub at: String,
    pub agreed: bool,
    pub if_rev: Rev,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WriteDraft {
    pub project_id: ProjectId,
    pub if_rev: Rev,
    pub draft: DraftProject,
}

/// The hook presents only a picture already written at this project key.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PictureReference {
    pub at: String,
    pub file: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WrittenPicture {
    pub write: WriteReceipt,
    pub picture: PlanPicture,
    pub terminal: Option<TerminalId>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ChangeChallenge {
    pub project_id: Option<ProjectId>,
    pub action: PointAction,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum PointAction {
    Start {
        part: String,
    },
    /// Raise a point outside a challenge run, from a terminal or with `--as`.
    Raise {
        at: String,
        kind: ChallengeKind,
        words: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        detail: Option<String>,
    },
    /// Replace the evidence of a point. An empty detail takes it away.
    Detail {
        point: PointId,
        detail: Option<String>,
    },
    Answer {
        point: PointId,
        words: String,
    },
    Aside {
        point: PointId,
        reason: String,
    },
    Try {
        point: PointId,
    },
    Revise {
        point: PointId,
        expected: ChallengeState,
        resolution: ChallengeState,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
#[serde(deny_unknown_fields)]
pub struct LaunchPackage {
    pub project_id: Option<ProjectId>,
    pub package: String,
    pub attempt: AttemptId,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RevertTurn {
    pub result: ResultId,
    /// Zero-based index in the stored result. The core supplies the inverse.
    pub index: u32,
}

words! {
    /// “The workspace”. Publish the terminal before the worker starts its first turn.
    pub enum WorkerKind { Package, Challenge, Trial, Draft, ReadBack, Reviewer }
}

/// The window remembers its last selection on this device. The core checks
/// that the folder is still open before the shell restores it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct StartupProject {
    pub last: Option<ProjectId>,
}

/// “Settings › Behaviour”. The window replaces the ordered start sentences.
/// The optional expected list protects an edit made in another window.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct SetSentences {
    pub sentences: Vec<BriefSentence>,
    pub expected_sentences: Option<Vec<BriefSentence>>,
}
