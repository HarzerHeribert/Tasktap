//! The one table of calls (design §1, §2), client abilities and test fixtures.
//!
//! Each call is a type here, named for the call (`thought.capture` is
//! `call::ThoughtCapture`), that ties its name to its
//! argument type, its result type and who may make it, so code that makes or
//! answers a call never writes the name as text.

use crate::args::{
    AddProject, Adopt, Agents, AnswerQuestion, Ask, AskKey, Assign, Capture, CloseProject,
    DetectAgents, Diff, Empty, FixtureLog, Hint, HistoryPage, OpenTerminal, ReadChanges, Ref,
    ResizeTerminal, Revision, Route, Settle, Start, Subscribe,
};
use crate::bootstrap::{Identity, Retire};
use crate::frame::{Control, Outcome, Reply, Request};
use crate::ids::{CallId, DeviceId, ProjectId, QuestionId, SessionId, TerminalId, ThoughtId};
use crate::project::*;
use crate::records::Answer;
use crate::writes::*;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fmt;

macro_rules! table {
    ($($(#[doc = $doc:literal])* $marker:ident $name:literal $access:ident ($args:ty) -> $result:ty;)*) => {
        /// A call name this crate knows.
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
        pub enum Name { $($marker),* }

        impl Name {
            pub const ALL: &'static [Name] = &[$(Name::$marker),*];

            pub fn as_str(self) -> &'static str {
                match self { $(Name::$marker => $name),* }
            }

            /// `None` for a name this crate does not know; the core answers it with `unknown`.
            pub fn parse(name: &str) -> Option<Name> {
                match name { $($name => Some(Name::$marker),)* _ => None }
            }

            pub fn access(self) -> Access {
                match self { $(Name::$marker => Access::$access),* }
            }
        }

        $(
            $(#[doc = $doc])*
            #[doc = concat!("`", $name, "`")]
            pub enum $marker {}

            impl Call for $marker {
                const NAME: Name = Name::$marker;
                const DOC: &'static str = concat!($($doc),*);
                type Args = $args;
                type Result = $result;
            }
        )*

        #[cfg(test)]
        pub(crate) fn each(v: &mut impl Visit) {
            $(v.call::<$marker>();)*
        }
    };
}

table! {
    // Records
    Sub "sub" Device (Subscribe) -> Revision;
    Put "put" Device (crate::args::Put) -> Revision;
    Delete "delete" Device (crate::args::Delete) -> Revision;
    History "history" Device (crate::args::History) -> HistoryPage;
    // Thoughts
    ThoughtCapture "thought.capture" Device (Capture) -> ();
    ThoughtUpdate "thought.update" Device (Assign) -> ();
    ThoughtStart "thought.start" Device (Start) -> ();
    ThoughtStop "thought.stop" Device (Ref<ThoughtId>) -> ();
    ThoughtRetry "thought.retry" Device (Ref<ThoughtId>) -> ();
    ThoughtSettle "thought.settle" Device (Settle) -> ();
    ThoughtRead "thought.read" Device (Ref<ThoughtId>) -> ();
    ThoughtChanges "thought.changes" Device (ReadChanges) -> Diff;
    // Questions
    QuestionAsk "question.ask" Session (Ask) -> Answer;
    QuestionAnswer "question.answer" Device (AnswerQuestion) -> ();
    QuestionWithdraw "question.withdraw" Session (AskKey) -> ();
    QuestionReceived "question.received" Session (AskKey) -> ();
    QuestionFocus "question.focus" Device (Ref<QuestionId>) -> ();
    // Sessions
    SessionEvent "session.event" Session (crate::args::SessionEvent) -> ();
    SessionAdopt "session.adopt" Session (Adopt) -> SessionId;
    // Routing and agents
    RouteHint "route.hint" Device (Hint) -> Route;
    RouteGuess "route.guess" Device (Hint) -> crate::args::Guess;
    RoutePreview "route.preview" Device (crate::args::PreviewWords) -> crate::args::Previewed;
    RouteTerms "route.terms" Device (Empty) -> crate::args::RouteTerms;
    PlacingsCount "placings.count" Device (Empty) -> u32;
    PlacingsClear "placings.clear" Device (Empty) -> ();
    AgentsDetect "agents.detect" Device (DetectAgents) -> Agents;
    ChatgptSignIn "chatgpt.sign_in" Device (Empty) -> String;
    ChatgptSignOut "chatgpt.sign_out" Device (Empty) -> ();
    OwnModelSet "own_model.set" Device (crate::args::SetOwnModel) -> ();
    OwnModelRemove "own_model.remove" Device (Empty) -> ();
    OwnModelList "own_model.list" Device (crate::args::ListModels) -> crate::args::Models;
    // Terminals
    TerminalOpen "terminal.open" Device (OpenTerminal) -> crate::frame::Opened;
    TerminalResize "terminal.resize" Device (ResizeTerminal) -> ();
    TerminalStop "terminal.stop" Device (Ref<TerminalId>) -> ();
    TerminalRuns "terminal.runs" Device (Ref<TerminalId>) -> crate::args::Runs;
    // Projects
    ProjectAdd "project.add" Device (AddProject) -> ProjectId;
    ProjectScan "project.scan" Device (Empty) -> ();
    ProjectClose "project.close" Device (CloseProject) -> ();
    // Rebuild plan 2, “The contract”. The device alone takes a proposal or seals an element.
    PlanStart "plan.start" Device (Ref<ProjectId>) -> FolderStart;
    PlanFolder "plan.folder" Session (Empty) -> String;
    SessionPlanHook "session.plan_hook" Session (PlanHook) -> PlanHookAnswer;
    ChallengeRead "challenge.read" Device (ChallengePart) -> ChallengeView;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    ChallengeAct "challenge.act" Device (ActOnChallenge) -> Empty;
    ChallengeReport "challenge.report" Session (crate::ChallengeReport) -> Empty;
    PlanRecord "plan.record" Either (ReadRecord) -> RecordPage;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanStages "plan.stages" Either (ReadStages) -> StageFacts;
    PlanRead "plan.read" Either (ReadPlan) -> PlanPage;
    BoardEdit "plan.board_edit" Device (EditBoard) -> BoardRevision;
    BoardHistory "plan.board_history" Device (crate::BoardHistory) -> BoardRevision;
    BoardJoin "plan.join" Session (JoinBoard) -> String;
    BoardPinAt "plan.pin" Session (PinAt) -> String;
    BoardReadFile "plan.board_file" Device (ReadBoardFile) -> BoardFileBytes;
    BoardUploadFile "plan.board_upload" Device (BoardUpload) -> String;
    PlanRestore "plan.restore" Device (RestoreLine) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    ChallengeRevise "challenge.revise" Device (ReviseChallenge) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanChange "plan.change" Device (EditPlan) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanPropose "plan.propose" Either (EditPlan) -> crate::ProposalId;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanDraft "plan.draft" Device (ProposeDraft) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanAmend "plan.amend" Device (AmendProposal) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanTakeDraft "plan.take_draft" Device (TakeDraft) -> Revision;
    ProjectPoint "project.point" Session (ProjectPointer) -> Empty;
    ProjectFollow "project.follow" Device (FollowPointer) -> Empty;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanTake "plan.take" Device (ReviewProposal) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanLeave "plan.leave" Device (ReviewProposal) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanAgree "plan.agree" Device (AgreeElement) -> Revision;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PlanAsk "plan.ask" Either (AskAt) -> Answer;
    PictureReview "picture.review" Device (Ref<crate::PreviewId>) -> Option<PicturePanel>;
    PicturePad "picture.pad" Device (EditPad) -> Option<ScratchPad>;
    PictureDraw "picture.draw" Device (DrawPicture) -> PlanPicture;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PicturePlace "picture.place" Either (PlacePicture) -> PlacedPicture;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PicturePosted "picture.posted" Session (Ref<crate::ProposalId>) -> ();
    SessionPlanChanges "session.plan_changes" Session (Empty) -> PlanChanges;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PackageBuild "package.build" Device (BuildPackage) -> ThoughtId;
    PackageActivity "package.activity" Either (Option<ProjectId>) -> crate::PackageActivity;
    PackageSummary "package.summary" Device (ReadPackageSummary) -> PackageSummaryPage;
    PackageMessages "package.messages" Either (ReadPackageMessages) -> PackageMessagePage;
    PackageReport "package.report" Session (BuildReport) -> ();
    PackagePost "package.post" Session (PostMessage) -> ();
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PackageDispatch "package.dispatch" Session (DispatchPackage) -> ThoughtId;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    PackageUndo "package.undo" Device (UndoPackageTurn) -> ();
    PackageReview "package.review" Device (ReviewPackage) -> PackageCheck;
    PackageResult "package.result" Device (Ref<crate::ResultId>) -> crate::PackageResult;
    RegistryRead "registry.read" Device (ReadRegistry) -> RegistryPage;
    RegistryMap "registry.map" Either (MapCode) -> ();
    RegistryShow "registry.show" Device (ShowCode) -> CodeExcerpt;
    RegistryWatch "registry.watch" Device (WatchCode) -> String;
    RegistrySuggest "registry.suggest" Session (Empty) -> Option<Vec<LikelyPart>>;
    /// Deprecated. Package A retires this path after B and the command migrate to the written plan.
    RegistryReconcile "registry.reconcile" Device (ReconcileCode) -> Option<crate::ProposalId>;
    HelperDraft "helper.draft" Device (Ref<ProjectId>) -> Option<DraftProject>;
    HelperPart "helper.part" Device (LooseCode) -> Option<Vec<LikelyPart>>;
    HelperPicture "helper.picture" Device (CheckPicture) -> Option<PlanMark>;
    HelperReview "helper.review" Device (FreshEyes) -> Option<Vec<PlanMark>>;
    HelperResult "helper.result" Device (Ref<crate::ResultId>) -> Option<String>;
    /// Deprecated. Package A retires this path after C migrates its shell readers.
    HomeNeeds "home.needs" Device (crate::ReadHomeNeeds) -> crate::HomeNeedsPage;
    SessionUsage "session.usage" Session (crate::PlanUsage) -> ();
    /// Deprecated. Package A retires this path after C migrates its shell readers.
    HomeNumbers "home.numbers" Device (Empty) -> crate::HomeNumbers;
    /// Deprecated. Packages A and C move the sentence editor to settings.sentences.
    SettingsBehaviour "settings.behaviour" Device (SettingsValues<BehaviourPatch>) -> BehaviourSettings;
    SettingsModels "settings.models" Device (SettingsValues<ModelChoices>) -> ModelSettings;
    LocalAgents "models.agents" Device (Empty) -> Vec<String>;
    SettingsProject "settings.project" Device (ProjectOptions) -> ProjectSettings;
    PlanWrite "plan.write" Either (EditPlan) -> WriteReceipt;
    PlanSeen "plan.seen" Device (SeeWrites) -> Empty;
    PlanTakeBack "plan.take_back" Either (TakeBackWrite) -> WriteReceipt;
    PlanMarkAgreement "plan.mark" Either (MarkAgreement) -> Revision;
    PlanWriteDraft "plan.write_draft" Device (WriteDraft) -> Revision;
    PlanFacts "plan.facts" Either (ReadStages) -> StageFacts;
    PictureWrite "picture.write" Either (PlacePicture) -> WrittenPicture;
    PicturePresent "picture.present" Session (PictureReference) -> ();
    RegistryWrite "registry.write_review" Device (ReconcileCode) -> Option<Revision>;
    ChallengeChange "challenge.change" Either (ChangeChallenge) -> Empty;
    PackageLaunch "package.launch" Either (LaunchPackage) -> ThoughtId;
    PackageRevertTurn "package.revert_turn" Either (RevertTurn) -> ();
    AgentsUsage "agents.usage" Device (Empty) -> Vec<crate::PlanUsage>;
    BoardWrite "plan.board_write" Either (EditBoard) -> WriteReceipt;
    PackageReadResult "package.read_result" Either (Ref<crate::ResultId>) -> crate::PackageResult;
    ProjectStartup "project.startup" Device (StartupProject) -> Option<ProjectId>;
    SettingsSentences "settings.sentences" Device (SettingsValues<SetSentences>) -> Vec<BriefSentence>;
    // What Tasktap knows of the person's projects (docs/projects-design.md)
    LookAdd "look.add" Device (crate::args::AddLook) -> crate::ids::LookId;
    ProjectsOffer "projects.offer" Device (Empty) -> crate::args::Offer;
    ProjectsLook "projects.look" Device (Empty) -> crate::args::Looked;
    ProjectsFind "projects.find" Device (crate::args::Find) -> crate::args::Finds;
    // Files and previews (design §9)
    FileRead "file.read" Device (crate::args::ReadFile) -> crate::args::FileRead;
    PreviewOpen "preview.open" Either (crate::args::OpenPreview) -> crate::ids::PreviewId;
    // Input
    Input "input" Device (crate::args::Input) -> ();
    // Speech (design §8)
    DictationStart "dictation.start" Device (crate::args::StartDictation) -> crate::args::Listening;
    DictationReport "dictation.report" Device (crate::args::ReportDictation) -> ();
    DictationFinish "dictation.finish" Device (crate::args::FinishDictation) -> ();
    DictationCancel "dictation.cancel" Device (Ref<crate::ids::DictationId>) -> ();
    SpeechTerms "speech.terms" Device (Empty) -> crate::args::SpeechTerms;
    KeySet "key.set" Device (crate::args::SetKey) -> ();
    KeyRemove "key.remove" Device (crate::args::Server) -> ();
    // Devices and service; the last two are the frozen bootstrap calls, which
    // with no shared version anyone the user check admits may make (bootstrap.rs).
    DeviceRevoke "device.revoke" Device (Ref<DeviceId>) -> ();
    CoreStatus "core.status" Anyone (Empty) -> crate::bootstrap::CoreStatus;
    CoreRetire "core.retire" Device (Retire) -> ();
    // The shim's ability (design §7): the core calls it on a shim.
    ShimHold "shim.hold" Ability (crate::args::ShimHold) -> ();
    // The host's ability (design §12): the core tells it a question opened.
    HostNotify "host.notify" Ability (crate::args::HostNotify) -> ();
    // Fixtures (design §13): only a core built with its test fixtures answers these.
    FixtureStream "fixture.stream" Device (crate::args::FixtureStream) -> crate::frame::Opened;
    FixtureScript "fixture.script" Device (crate::args::FixtureScript) -> FixtureLog;
    FixtureClock "fixture.clock" Device (crate::args::FixtureClock) -> ();
    FixtureRecords "fixture.records" Device (crate::args::FixtureRecords) -> Revision;
}

/// Who may make a call (design §2): authorization is per call.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Access {
    /// Any local peer that passed the user check: the bootstrap calls.
    Anyone,
    Device,
    /// A session token, acting only for its own session.
    Session,
    /// A device, or a session token acting only for its own terminal and project.
    Either,
    /// A call the core makes on a client that offered it in `hello`; no
    /// client may make it.
    Ability,
}

impl Access {
    pub fn permits(self, who: Identity) -> bool {
        match self {
            Access::Anyone => true,
            Access::Device => who == Identity::Device,
            Access::Session => who == Identity::Session,
            Access::Either => who != Identity::Anonymous,
            Access::Ability => false,
        }
    }
}

/// Every protocol type: JSON both ways, and TypeScript when generating it.
#[cfg(not(test))]
pub trait Wire: Serialize + DeserializeOwned {}
#[cfg(not(test))]
impl<T: Serialize + DeserializeOwned> Wire for T {}
#[cfg(test)]
pub trait Wire: Serialize + DeserializeOwned + ts_rs::TS + 'static {}
#[cfg(test)]
impl<T: Serialize + DeserializeOwned + ts_rs::TS + 'static> Wire for T {}

pub trait Call {
    const NAME: Name;
    const DOC: &'static str;
    type Args: Wire;
    type Result: Wire;

    fn request(id: CallId, args: &Self::Args) -> Control {
        let name = Self::NAME.as_str().to_owned();
        Control::Call(Request {
            id,
            name,
            args: to_value(args),
        })
    }

    /// Decodes a call's arguments; the wrong shape is `invalid`.
    fn args(args: Value) -> Result<Self::Args, Error> {
        serde_json::from_value(args).map_err(|e| Error::new(Code::Invalid, e.to_string()))
    }

    fn reply(id: CallId, result: Result<Self::Result, Error>) -> Control {
        let outcome = match result {
            Ok(value) => Outcome::Ok(to_value(&value)),
            Err(e) => Outcome::Err(e.for_action(Self::NAME)),
        };
        Control::Reply(Reply { id, outcome })
    }

    /// Decodes a reply; a result of the wrong shape is `invalid`.
    fn result(outcome: Outcome) -> Result<Self::Result, Error> {
        match outcome {
            Outcome::Ok(value) => {
                serde_json::from_value(value).map_err(|e| Error::new(Code::Invalid, e.to_string()))
            }
            Outcome::Err(e) => Err(e),
        }
    }
}

fn to_value(value: &impl Serialize) -> Value {
    // Every protocol type has string keys and checked integers, so this cannot fail.
    serde_json::to_value(value).expect("protocol types serialize to JSON")
}

#[cfg(test)]
pub(crate) trait Visit {
    fn call<C: Call>(&mut self);
}

/// The one error shape of every failed call.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Error {
    pub code: Code,
    pub message: String,
    /// Operating-system diagnostics for Details when the action has a shorter message.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub details: Option<String>,
}

impl Error {
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details: None,
        }
    }
    pub fn diagnostic(message: impl Into<String>, cause: impl fmt::Display) -> Self {
        Self {
            code: Code::Failed,
            message: message.into(),
            details: Some(cause.to_string()),
        }
    }

    // Older adapters pass io::Error through strings (including paths and OS
    // numbers). Keep their diagnostic available to Details at the wire seam.
    fn for_action(mut self, name: Name) -> Self {
        let legacy = self.message.contains("(os error ");
        let detail = self.details.as_deref().unwrap_or(&self.message);
        if detail.contains("(os error ")
            && (legacy || matches!(name, Name::BoardEdit | Name::BoardHistory | Name::PlanRead))
        {
            let action = match name {
                Name::BoardEdit | Name::BoardHistory => "save the board change".into(),
                Name::PlanRead => "read the project plan".into(),
                Name::RegistryRead => "read Map code".into(),
                Name::TerminalOpen => "open the terminal".into(),
                Name::ProjectAdd => "open the project folder".into(),
                other => {
                    let (thing, verb) = other
                        .as_str()
                        .split_once('.')
                        .unwrap_or(("record", other.as_str()));
                    format!(
                        "complete the {} {}",
                        thing.replace('_', " "),
                        verb.replace('_', " ")
                    )
                }
            };
            // ERROR_TOO_MANY_OPEN_FILES is 4 on Windows. Unix uses EMFILE
            // (24) and ENFILE (23). The same numbers have other meanings across OSes.
            let exhausted = if cfg!(windows) {
                detail.contains("(os error 4)")
            } else {
                detail.contains("(os error 24)") || detail.contains("(os error 23)")
            };
            let retry = if exhausted {
                "Close an unused terminal and try again."
            } else {
                "Try again."
            };
            let previous = std::mem::replace(
                &mut self.message,
                format!("Tasktap could not {action}. {retry}"),
            );
            self.details.get_or_insert(previous);
        }
        self
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:?}: {}", self.code, self.message)
    }
}

impl std::error::Error for Error {}

impl From<String> for Error {
    fn from(message: String) -> Self {
        Self::new(Code::Failed, message)
    }
}

words! {
    pub enum Code {
        /// No call by that name.
        Unknown,
        /// Arguments of the wrong shape, or a value the call refuses.
        Invalid,
        /// The caller may not make this call.
        Denied,
        /// The state changed under the caller, or an id was reused with other arguments.
        Conflict,
        /// The thing named no longer exists or is settled.
        Gone,
        /// Git has kept the code and plan, and the copy still needs removal.
        KeptCopyRemains,
        /// A registered rebuild contract whose handler is still due in package A.
        NotBuilt,
        /// The destination advanced while a checkout kept its old files.
        KeptCheckoutChanged,
        /// Git merged on a different branch after the checkout switched.
        KeptOtherBranch,
        /// A process still has the working copy open.
        CopyInUse,
        Failed,
    }
}

#[cfg(test)]
mod failure_tests {
    use super::*;

    #[test]
    fn a_board_refusal_names_the_action_and_keeps_the_platform_cause() {
        let number = if cfg!(windows) { 4 } else { 24 };
        let cause = std::io::Error::from_raw_os_error(number).to_string();
        let error =
            Error::diagnostic("Could not open the plan.", &cause).for_action(Name::BoardEdit);
        assert_eq!(
            error.message,
            "Tasktap could not save the board change. Close an unused terminal and try again."
        );
        assert_eq!(error.details.as_deref(), Some(cause.as_str()));
        let unrelated = if cfg!(windows) { 24 } else { 4 };
        let error = Error::new(
            Code::Failed,
            std::io::Error::from_raw_os_error(unrelated).to_string(),
        )
        .for_action(Name::BoardEdit);
        assert_eq!(
            error.message,
            "Tasktap could not save the board change. Try again."
        );
    }
}
