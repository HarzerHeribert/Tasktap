//! The file-backed Project page and the calls around it (rebuild plan 2,
//! "The project's folder"). Element keys are stable within one project.
//! A reader can change a heading without breaking the links to that element.

use crate::{BoardId, ChatGpt, OwnModel, ProjectId, ResultId, Rev, SessionId, TerminalId, Time};
use crate::{PointId, RecordedBlock, SeenWrite, ThoughtId};
use serde::{Deserialize, Serialize};

/// “Three stages”: facts describe the plan at read time and never gate an action.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PartStage {
    /// “Three stages”. A flow, state or picture exists in plan.facts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub drawn: Option<bool>,
    pub sketched: bool,
    pub agreed: bool,
    pub tested: bool,
    #[serde(default)]
    pub open_challenges: usize,
    pub building: bool,
    pub built: bool,
    /// Last local observation of a change to this part or its plan entries.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub changed: Option<Time>,
}
words! { pub enum ProjectStage { Vision, Plan, Build } }

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct StageFacts {
    /// “Three stages”. Counts nonempty vision sentences in plan.facts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub vision_lines_written: Option<u8>,
    pub current: ProjectStage,
    pub total_parts: usize,
    pub tested_parts: usize,
    pub built_parts: usize,
    pub building_packages: usize,
    pub returned_packages: usize,
    pub parts: std::collections::BTreeMap<String, PartStage>,
    pub next: Option<String>,
}

/// An absent cursor starts at the first part in key order.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ReadStages {
    pub project_id: Option<ProjectId>,
    pub after: Option<String>,
}

/// “Package 28. Record”. A stable place and its name at the time of the action.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectRecord {
    /// “Record”. Inverse data for an atomic write, absent on legacy or informational rows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub blocks: Option<Vec<RecordedBlock>>,
    pub id: String,
    pub when: Time,
    pub who: String,
    pub tool: String,
    pub action: String,
    pub thing: String,
    pub place: String,
    pub decision: bool,
    pub replaces: Option<String>,
    /// “Same page”: the session that wrote from a Tasktap terminal, and that terminal. Absent for the person,
    /// the helper, an outside agent and lines written before this field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub session: Option<SessionId>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub terminal: Option<TerminalId>,
    /// “Proofs”: on a proof's run line, the run.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub proof: Option<crate::ProofRun>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ReadRecord {
    pub project_id: Option<ProjectId>,
    pub before: Option<String>,
    #[serde(default)]
    pub decisions: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RecordPage {
    pub lines: Vec<ProjectRecord>,
    pub next: Option<String>,
}

/// Read the first page immediately. With `since`, wait for a different plan
/// revision. Pass `next` back as `cursor` for the rest of the same revision.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ReadPlan {
    /// Wake this reader for record changes without invalidating an editor's revision.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub since_record: Option<String>,
    /// A session may omit its own project. A device names the open project.
    pub project_id: Option<ProjectId>,
    pub since: Option<Rev>,
    pub cursor: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DeliveryAgent {
    pub session: SessionId,
    pub agent: String,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanActivity {
    pub unread: std::collections::BTreeMap<String, Vec<DeliveryAgent>>,
    pub unplaced: std::collections::BTreeMap<String, Vec<DeliveryAgent>>,
    pub different: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanPage {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub activity: Option<PlanActivity>,
    /// Device-local marks for items on this page. Selecting a card acknowledges its displayed writes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub unseen: Option<Vec<SeenWrite>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub record_version: Option<String>,
    pub project_id: ProjectId,
    pub rev: Rev,
    pub items: Vec<PlanItem>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<BoardItem>>", optional))]
    pub board: Vec<BoardItem>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<ChallengePoint>>", optional))]
    pub challenges: Vec<ChallengePoint>,
    /// “Same page”: per live session of the project, the entries it wrote that this device has not seen, by
    /// part. Only the page that ends a read (`next` null) carries it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<SessionPuts>>", optional))]
    pub puts: Vec<SessionPuts>,
    /// “Same page”: per part's key, the sessions working there now: working, and their latest plan or code
    /// write belongs to that part. Only the page that ends a read carries it.
    #[serde(default, skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    #[cfg_attr(
        test,
        ts(
            as = "Option<std::collections::BTreeMap<String, Vec<LiveAgent>>>",
            optional
        )
    )]
    pub working: std::collections::BTreeMap<String, Vec<LiveAgent>>,
    /// “Same page”: per part that has any, what stands on its canvas, ready to lay out. Only the page that
    /// ends a read carries it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<PartCanvas>>", optional))]
    pub canvases: Vec<PartCanvas>,
    /// “Document”: the plan in one reading order, from what belongs to the whole project to the last part. Only
    /// the page that ends a read carries it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<DocumentPart>>", optional))]
    pub document: Vec<DocumentPart>,
    pub next: Option<String>,
}

/// “Document”: the whole project, then each part in the order the plan lists them, with its entries in reading
/// order.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DocumentPart {
    /// The part's key. Absent for what belongs to the whole project, which comes first.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub part: Option<String>,
    pub entries: Vec<DocumentEntry>,
}

/// “Document”: one paragraph of the document: an existing entry by its key, and where it stands.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DocumentEntry {
    /// An element's key, a pin's key, `picture/<file>` for a picture shown on a part's canvas, or
    /// `challenge/<point>` for an open point.
    pub key: String,
    pub section: DocumentSection,
    /// What it looks like: the group the entry stands in on its part's canvas.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub group: Option<String>,
    /// What it looks like: the canvas board the entry is drawn on (`PartCanvas.boards`); a proof, a picture and a
    /// pin standing as a board are their own board.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub board: Option<String>,
}

words! {
    /// “Document”: the sections of a part, in reading order. `about`: the part's own sentence, or the purpose and
    /// the vision lines; `built`: its packages; `looks`: its canvas and screen drawings; `pinned`: its pins;
    /// `rules`: its decisions; `assumed`: its assumptions; `open`: its open points, then its questions;
    /// `other`: blocks of a newer plan format.
    pub enum DocumentSection { About, Built, Looks, Pinned, Rules, Assumed, Open, Other }
}

/// “Same page”: a part's canvas: its groups and the boards standing in them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PartCanvas {
    pub part: String,
    /// The groups in order: those made with `tasktap project group` in file order, then the names the boards
    /// stand in, in the order of the boards.
    pub groups: Vec<String>,
    /// Every board of the part: flows, states, architecture, proofs, mocks and texts, in that order.
    pub boards: Vec<CanvasBoard>,
}

words! {
    /// “Same page”: what a board on a part's canvas holds. “Two drawings”: `lanes`, a flow whose steps name who takes
    /// them, drawn as who does what in order; `choice`, how a choice was made.
    pub enum CanvasKind { Flow, States, Architecture, Proof, Mock, Text, Lanes, Choice }
}

/// “Same page”: one board on a part's canvas.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct CanvasBoard {
    /// `flow/<part>`, `flow/<part>/<flow>`, `states/<part>`, `architecture/<part>`, a proof's key,
    /// `picture/<file>`, a pin's key, or a choice's key.
    pub key: String,
    pub kind: CanvasKind,
    /// "Flow", a named flow's name, "States", "Architecture", a proof's name, a picture's or a pin's sentence, a
    /// choice's question.
    pub name: String,
    /// The group it stands in: the one its board item names, else its kind's: "Flow", "States",
    /// "Architecture", "Proofs", "Mocks", "Texts", "Who does what" or "Choices".
    pub group: String,
    /// What the app draws on a flow, states, architecture, lanes or choice board.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub drawing: Option<Drawing>,
    /// “Two drawings”: why the drawing cannot be drawn truthfully yet, in one sentence that says what is missing. The
    /// board shows this sentence in place of its drawing.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub refused: Option<String>,
}

/// “Same page”: the nodes and the labelled, directed edges of a board the app draws, in the plan's order.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Drawing {
    pub nodes: Vec<DrawnNode>,
    pub edges: Vec<DrawnEdge>,
    /// “Two drawings”: the lanes of who does what, one per actor, in the order each first takes a step.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(test, ts(as = "Option<Vec<DrawnLane>>", optional))]
    pub lanes: Vec<DrawnLane>,
}

words! {
    /// “Two drawings”: who takes a step: the person, an agent by its product, the app itself, or an outside service.
    pub enum ActorKind { Person, Agent, App, Service }
}

/// “Two drawings”: one lane of who does what: its name as the plan says it (“You” for the person, an agent's product
/// name, “Tasktap”, a service's own name) and, for an agent, the agent whose mark it carries.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DrawnLane {
    pub name: String,
    pub actor: ActorKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub agent: Option<String>,
}

words! {
    /// “Two drawings”: what the option taken in a choice became.
    pub enum TakenKind { Rule, Assumption }
}

/// “Two drawings”: the rule or assumption an option taken became, and what it stands on: a rule's ground, and whether
/// it binds (a ground, or the person wrote it); an assumption binds no one.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Taken {
    pub kind: TakenKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub ground: Option<RuleGround>,
    pub binds: bool,
}

words! {
    /// “Same page”: a node of a drawing: an entry of the part, the part itself as the subject of its
    /// architecture, or another part it is joined to on the project board. “Two drawings”: an option a choice weighed.
    pub enum NodeRole { Entry, Subject, Neighbour, Option }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DrawnNode {
    pub key: String,
    pub name: String,
    pub says: String,
    pub role: NodeRole,
    /// The box the node stands in (`--in` on a state or a component).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub group: Option<String>,
    /// “Two drawings”: on a lanes board, the index of the lane in `Drawing.lanes` the step stands in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub lane: Option<u32>,
    /// “Two drawings”: on a lanes board, the step's position from the left; steps that happen together share one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub column: Option<u32>,
    /// “Two drawings”: on a choice board, what the option taken became. Its node's key is that entry's key.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub taken: Option<Taken>,
}

/// “Same page”: an edge of a drawing: the step that follows in a flow's order, or a tie of its kind, written as a
/// tie's kind is (`leads-to`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum EdgeKind {
    Next,
    LeadsTo,
    Joins,
    RefersTo,
    KindOf,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DrawnEdge {
    pub from: String,
    pub to: String,
    pub kind: EdgeKind,
    /// The tie's words; empty on a `next` edge.
    pub says: String,
}

/// “Same page”: a live session of the project, the agent it runs and its terminal.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LiveAgent {
    pub session: SessionId,
    pub terminal: Option<TerminalId>,
    pub agent: String,
}

/// “Same page”: what one live session put into the plan that this device has not seen yet.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SessionPuts {
    pub session: SessionId,
    pub terminal: Option<TerminalId>,
    pub agent: String,
    /// The parts it wrote in, the part of its newest unseen entry first.
    pub parts: Vec<PartPuts>,
}

/// “Same page”: one session's unseen entries in one part, counted by what they are.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PartPuts {
    /// The part's key. Absent for entries of the whole project: the purpose, a vision line, a rule without
    /// `At`, a pin of no part.
    pub part: Option<String>,
    /// Entries that are neither rules nor assumptions: steps, states, components, proofs, pictures, pins,
    /// points, questions, packages and groups.
    pub things: u32,
    /// Decisions.
    pub rules: u32,
    /// Assumptions.
    pub assumptions: u32,
    /// Up to three of the entries' keys, newest first, for thumbnails.
    pub keys: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardItem {
    pub key: String,
    pub x: i32,
    pub y: i32,
    pub part: Option<String>,
    /// “Board order”, D2: the person dragged this entry to its place. A pin or note
    /// with a part and without this mark is drawn docked under its part's card; only
    /// a place the person made is drawn free. Writes by agents and helpers clear it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub by_person: Option<bool>,
    /// “Same page”: the key of the part whose canvas holds this item. Absent on the project board. A scoped
    /// item keeps no place the service gives it: the window lays the part's canvas out, and only a place the
    /// person made (`by_person`) is stored. `part` of a scoped item names the board it docks under.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub scope: Option<String>,
    /// “Same page”: the free name of the group the item stands in on its part's canvas.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub group: Option<String>,
    /// “Same page”: a decision, an assumption, a point or a note that stands freely as a large sentence.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub title: Option<bool>,
    pub pin: Option<BoardPin>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardPin {
    /// The last writer. A quoted agent remains the speaker in agent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub author: Option<PlanAuthor>,
    /// “Hands on the board”. The credited agent supplied the content and the
    /// person placed this copy. Only fresh agent actions light the tool tray.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub placed_by_person: Option<bool>,
    pub says: String,
    pub agent: Option<String>,
    pub body: PinBody,
    /// “Document”: the entry this pin reads after among its part's pins: another pin of the part, or the part
    /// itself for the top. Kept where the person put a note in the part view; without it the pin reads where its
    /// first write puts it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub follows: Option<String>,
}

words! {
    /// The kinds of shape the drawing bar draws. A free line stays a stroke of a drawing.
    pub enum ShapeKind { Line, Arrow, Box, Ellipse, Diamond, Text }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum PinBody {
    Note {
        words: String,
        /// The name of the text file the words were pinned from, as `tasktap project pin --file notes.md` gave it.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        file: Option<String>,
    },
    Picture {
        file: String,
    },
    Drawing {
        pad: ScratchPad,
        width: u32,
    },
    Line {
        from: String,
        to: String,
        #[serde(default)]
        relation: ConnectionKind,
    },
    /// For box, ellipse, diamond and text the pin's x,y is the top-left corner and
    /// w,h (both at least 1) the size. For line and arrow x,y is the start and
    /// (x+w, y+h) the end, so w and h may be negative but not both zero. `color`
    /// is one of the sketch colour names "violet", "green", "pink", "blue" or a
    /// lowercase "#rrggbb". `weight` is 1, 2 or 3 (thin, medium, bold). The words
    /// inside the shape, or the text of a text shape, are the pin's `says`.
    Shape {
        shape: ShapeKind,
        w: i32,
        h: i32,
        color: String,
        weight: u8,
    },
    /// Keep the original JSON in the plan and expose its caption on the board.
    #[serde(other)]
    Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum BoardAction {
    Paste,
    Drop,
    Cut,
    Duplicate,
}
words! { pub enum BoardDirection { Undo, Redo } }

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardHistory {
    pub project_id: ProjectId,
    pub action_id: BoardId,
    pub direction: BoardDirection,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardRevision {
    pub rev: Rev,
    pub action_id: Option<BoardId>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct EditBoard {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub action: Option<BoardAction>,
    /// “Hands on the board”: apply the part's plan and its board places together.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub plan: Option<Vec<PlanEdit>>,
    /// Original order of the plan entries when undo restores a cut.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub restore_order: Option<Vec<String>>,
    /// A session may omit its own project, as `tasktap project` does. A device names the open project.
    pub project_id: Option<ProjectId>,
    pub if_rev: Rev,
    pub put: Vec<BoardItem>,
    pub remove: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct JoinBoard {
    pub from: String,
    pub to: String,
    pub relation: ConnectionKind,
    pub says: String,
    pub if_rev: Rev,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ConnectionKind {
    #[default]
    Joins,
    LeadsTo,
    RefersTo,
    KindOf,
}

impl ConnectionKind {
    pub fn words(self) -> &'static str {
        match self {
            Self::Joins => "joins",
            Self::LeadsTo => "leads to",
            Self::RefersTo => "refers to",
            Self::KindOf => "is a kind of",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PinAt {
    pub at: String,
    pub says: String,
    pub words: String,
    pub file: Option<String>,
    pub if_rev: Rev,
    /// “Same page”: with `at` a part, the pin stands on that part's canvas in this group.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub group: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReadBoardFile {
    pub project_id: ProjectId,
    pub file: String,
    #[cfg_attr(test, ts(type = "number"))]
    pub offset: u64,
    pub stamp: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardFileBytes {
    pub bytes: Vec<u8>,
    #[cfg_attr(test, ts(type = "number"))]
    pub size: u64,
    pub stamp: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BoardUpload {
    /// Preserve the filename of an asset copied with a plan element.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub asset_name: Option<String>,
    pub project_id: ProjectId,
    pub id: BoardId,
    pub extension: String,
    pub offset: u32,
    pub bytes: Vec<u8>,
    pub last: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanItem {
    pub element: PlanElement,
    pub agreement: Agreement,
    /// “Proofs”: a proof's newest run, as its record line holds it: who asked, when, and the run's facts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub last_run: Option<ProjectRecord>,
}

words! {
    /// “Plan and page”: changed means an earlier seal no longer matches.
    pub enum Agreement { Unagreed, Agreed, Changed }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanElement {
    /// “The project’s folder”. The By line credits the last writer. Older blocks have no mark.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub author: Option<PlanAuthor>,
    /// The Key line in the file, or `purpose` for the purpose sentence.
    pub key: String,
    pub name: String,
    /// For a package this is its outcome. A question's heading is its prompt.
    pub text: String,
    pub body: ElementBody,
    pub pictures: Vec<PlanPicture>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ElementBody {
    /// A newer plan document is readable without knowing its editing rules.
    Other,
    Purpose,
    Vision,
    Part,
    Step {
        part: String,
        /// “Same page”: the named flow the step belongs to (`step --in <flow>`). Without one the step is in
        /// its part's one unnamed flow.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        flow: Option<String>,
        /// “Same page”: branches from this step to other steps of its part.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        #[cfg_attr(test, ts(as = "Option<Vec<ElementTie>>", optional))]
        ties: Vec<ElementTie>,
        /// “Two drawings”: who takes the step (`step --by`): “You” for the person, an agent's product name, “Tasktap”
        /// or an outside service. A flow whose steps name who takes them is drawn as who does what, in lanes.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        by: Option<String>,
        /// “Two drawings”: the key of the step this one happens together with (`step --with`): both share a column.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        with: Option<String>,
    },
    State {
        part: String,
        /// “Same page”: the group the state is boxed in on its part's states board (`state --in <group>`).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        group: Option<String>,
        /// “Same page”: transitions from this state to other states of its part.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        #[cfg_attr(test, ts(as = "Option<Vec<ElementTie>>", optional))]
        ties: Vec<ElementTie>,
    },
    /// “Same page”: a component of a part's architecture, in `components/<part>.md`.
    Component {
        part: String,
        /// The group the component is boxed in on its part's architecture board (`component --in <group>`).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        group: Option<String>,
        /// What this component talks to: other components of its part.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        #[cfg_attr(test, ts(as = "Option<Vec<ElementTie>>", optional))]
        ties: Vec<ElementTie>,
    },
    /// “Same page”: a proof of a part, in `proofs/<part>.md`: its sentence and the command that runs it.
    Proof {
        part: String,
        run: String,
        /// “Proofs”: who wrote the command (`Run by:` in its file). The service sets it on every write: the writer
        /// when the command changed, the earlier one when it did not.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        run_by: Option<PlanAuthor>,
    },
    /// “Same page”: an agent's own choice to keep going, in `assumed.md`. It binds no one.
    Assumption {
        at: String,
    },
    /// “Same page”: a named group of boards on a part's canvas, in `groups/<part>.md`, made before anything
    /// stands in it.
    Group {
        part: String,
    },
    /// “Two drawings”: a choice of a part, in `choices/<part>.md`: its question (the entry's name) and the options
    /// weighed, in the order they were written. The option taken became a rule or an assumption.
    Choice {
        part: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        #[cfg_attr(test, ts(as = "Option<Vec<ChoiceOption>>", optional))]
        options: Vec<ChoiceOption>,
    },
    Look {
        at: Option<String>,
        tokens: Option<String>,
    },
    /// A rule. Without `at` it binds the whole project.
    Decision {
        at: Option<String>,
        /// “Same page”: what the rule stands on. An agent's rule needs one; the person's own needs none. A rule
        /// an agent wrote without one binds no one until someone grounds it or takes it back.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        ground: Option<RuleGround>,
    },
    Question {
        at: String,
    },
    Package {
        part: String,
        /// Boxed: a package's fields are the largest body, and every edit carries one element.
        package: Box<PackageFields>,
        /// “Document”: the entry this package reads after among its part's packages: another package of the part,
        /// or the part itself for the top (`Follows:` in its file). Kept where the person put it in the part view;
        /// without it the package reads where its first write puts it.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        follows: Option<String>,
    },
}

/// “Two drawings”: one option a choice weighed: its words, what it would mean (`option --says`), and for the option
/// taken the key of the rule or assumption it became.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ChoiceOption {
    pub name: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[cfg_attr(test, ts(as = "Option<String>", optional))]
    pub says: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub became: Option<String>,
}

/// “Same page”: what a rule stands on.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum RuleGround {
    /// The person's original words, as whole sentences, and the task they typed them in. An agent sends its
    /// quote as `words` without `thought`; the service checks it and keeps what the person typed.
    Said {
        words: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        thought: Option<ThoughtId>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        when: Option<Time>,
    },
    /// A proof's key, a record line's id or a `path:line` of the project that shows the rule holds.
    Because { evidence: String },
}

/// `plan.said`: an outside command asks the running Tasktap whether the person typed these words in the
/// project of this folder.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SaidQuote {
    pub folder: Option<String>,
    pub quote: String,
}

/// “Same page”: a tie from one entry of a part to another, kept with the entry it starts at: a transition
/// between states (`leads-to`), a branch between steps (`leads-to`), or what a component talks to.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ElementTie {
    pub to: String,
    pub relation: ConnectionKind,
    pub says: String,
}

words! { pub enum DrawingView { Flow, States, Looks } }

/// A file path relative to the project root and the sentence in the plan.
/// A live local preview uses a file containing its local address.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanPicture {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub view: Option<DrawingView>,
    pub file: String,
    pub sentence: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum PlanEdit {
    /// Insert or replace by key. With an anchor, place after that sibling.
    Write {
        element: PlanElement,
        after: Option<String>,
    },
    Remove {
        at: String,
    },
    Picture {
        at: String,
        picture: PlanPicture,
    },
}

/// “What an agent writes holds at once”. Agents and the person use the same revision-checked edit.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct EditPlan {
    pub project_id: Option<ProjectId>,
    pub edit: PlanEdit,
    /// A stale revision is a conflict. The caller can read the changed plan.
    pub if_rev: Option<Rev>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum PlanAuthor {
    Person,
    Agent { agent: String },
    Helper,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct PlacePicture {
    pub project_id: Option<ProjectId>,
    /// A device may name a terminal. A session always shows beside its own.
    pub terminal: Option<TerminalId>,
    pub at: String,
    pub file: String,
    /// The CLI's working folder, for a relative source in a worker's copy.
    pub cwd: Option<String>,
    pub sentence: String,
    /// “Same page”: the picture stands on its part's canvas in this group.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub group: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ScratchStroke {
    pub color: u16,
    /// 1 to 3 (thin, medium, bold); missing means the medium weight.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub weight: Option<u8>,
    pub points: Vec<(u16, u16)>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ScratchLabel {
    pub color: u16,
    pub x: u16,
    pub y: u16,
    pub text: String,
}

/// A shape on the pad, in the pad's 640 x 400 space. The w and h rule is the pin's.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ScratchShape {
    pub kind: ShapeKind,
    pub color: u16,
    pub weight: u8,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    #[serde(default)]
    pub text: String,
}

/// “The picture panel”: unfinished ink can be saved before it has a caption or a part.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ScratchPad {
    pub drawing: BoardId,
    pub part: String,
    pub caption: String,
    pub names: Vec<String>,
    pub colors: Vec<String>,
    pub strokes: Vec<ScratchStroke>,
    #[serde(default)]
    pub labels: Vec<ScratchLabel>,
    #[serde(default)]
    pub shapes: Vec<ScratchShape>,
    pub version: u32,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct EditPad {
    pub project_id: ProjectId,
    pub set: Option<ScratchPad>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DrawPicture {
    pub project_id: ProjectId,
    pub if_rev: Rev,
    pub drawing: BoardId,
    pub at: String,
    pub sentence: String,
    /// The scratch pad exports one standalone SVG. It is always displayed as an image.
    pub svg: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlacedPicture {
    pub at: String,
    pub picture: PlanPicture,
    pub terminal: Option<TerminalId>,
}

/// “The picture panel”. Show the latest picture placed by the session.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PicturePanel {
    pub shown: PlacedPicture,
}

/// “Packages, send-off and results”: the outcome is the element's text.
/// Dependencies are package keys in this project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageFields {
    /// The comparison the person kept, carried with the package to another machine.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub kept_with_picture: Option<bool>,
    pub not_handling: Vec<String>,
    pub cleared_first: Vec<String>,
    pub pieces_to_reuse: Vec<String>,
    pub depends_on: Vec<String>,
    pub state: PackageState,
}

words! { pub enum PackageState { Draft, Ready, Changed, Building, Returned, Kept, Discarded } }

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageResult {
    /// The newest picture supplied at dispatch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub picture: Option<PlanPicture>,
    /// Unresolved observations supplied by the worker.
    #[serde(default)]
    pub open: Vec<String>,
    pub id: ResultId,
    pub thought_id: crate::ThoughtId,
    pub project_id: ProjectId,
    pub package: String,
    pub built: Vec<String>,
    pub learned: Vec<String>,
    pub turned: Vec<ResultTurn>,
    pub matches_picture: Option<bool>,
    pub plan_changes: Vec<PlanEdit>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ResultTurn {
    /// Original zero-based report position. A reversal never renumbers remaining turns.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub index: Option<u32>,
    pub text: String,
    pub undo: Option<PlanEdit>,
}

/// “How agents use the surface”: each hook receives the changes for its
/// authenticated terminal. The core also uses this batch for terminal input
/// and the person's next message. An empty batch has no instruction.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanChanges {
    pub project_id: ProjectId,
    pub rev: Rev,
    pub changes: Vec<ChangedElement>,
}

/// What an answering hook observed. The caller's token identifies the run and project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum PlanHook {
    Start,
    Prompt,
    /// OpenCode builds model context several times within a single person's prompt.
    Context,
    CheckWrite {
        cwd: Option<String>,
        writes: Vec<String>,
    },
    Tool {
        cwd: Option<String>,
        writes: Vec<String>,
    },
    /// A completed tool has a definite outcome even when several tools ran in parallel.
    Wrote {
        cwd: Option<String>,
        writes: Vec<String>,
        failed: bool,
    },
    Stop,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanHookAnswer {
    pub context: Option<String>,
    pub refuse: Option<String>,
}

pub const FOLLOW_PLAN: &str = "Follow the plan as changed. Give an opinion only when asked.";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ChangedElement {
    pub at: String,
    pub name: String,
    pub change: String,
    /// The last visible sentence when the element was removed.
    pub sentence: String,
}

/// “The code registry”: paths start at the project root. A symbol uses
/// the name the language gives it, including its enclosing name if needed.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum CodePiece {
    Folder { path: String },
    File { path: String },
    Symbol { path: String, name: String },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RegistryEntry {
    pub code: CodePiece,
    pub ownership: CodeOwnership,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum CodeOwnership {
    WithPart {
        at: String,
        agreed_hash: Option<String>,
        last_session: Option<SessionId>,
    },
    ChangedOutside {
        at: String,
        agreed_hash: Option<String>,
    },
    NoPartYet,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ReadRegistry {
    pub project_id: ProjectId,
    pub cursor: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RegistryPage {
    pub entries: Vec<RegistryEntry>,
    pub no_part_yet: u32,
    pub next: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct MapCode {
    pub project_id: Option<ProjectId>,
    pub code: CodePiece,
    pub at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ShowCode {
    pub project_id: ProjectId,
    pub code: CodePiece,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct CodeExcerpt {
    pub first_line: u32,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WatchCode {
    pub project_id: ProjectId,
    pub since: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReconcileCode {
    pub project_id: ProjectId,
    pub at: String,
    pub if_rev: Rev,
}

/// “The helper”: five separate calls keep each job's input and answer small.
/// A null answer means the helper or job is off. A mark points into the plan.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanMark {
    pub at: String,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FolderStart {
    pub readme: Option<String>,
    pub sources: u32,
    pub folders: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DraftVision {
    pub for_whom: String,
    pub done_when: String,
    pub left_out: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DraftProject {
    pub purpose: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub vision: Option<DraftVision>,
    pub parts: Vec<DraftPart>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DraftPart {
    pub name: String,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LooseCode {
    pub project_id: ProjectId,
    pub pieces: Vec<CodePiece>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LikelyPart {
    pub code: CodePiece,
    pub part: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct CheckPicture {
    pub project_id: ProjectId,
    pub at: String,
    pub picture: PlanPicture,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct FreshEyes {
    pub project_id: ProjectId,
    pub at: String,
    /// Present for the check after a build.
    pub result: Option<ResultId>,
}

/// “Settings › Agents”. A run can report its own usage figures.
/// “Vision and Build”. An identified token reading from a single worker session.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RunUsage {
    pub reading: String,
    #[cfg_attr(test, ts(type = "number"))]
    pub tokens: u64,
}

/// “Home”: a missing agent reports no usage. A missing limit is unknown.
/// The unit and the reporting period belong to the agent's own plan.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PlanUsage {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub run: Option<RunUsage>,
    pub agent: String,
    pub plan: String,
    pub unit: String,
    pub used: f64,
    pub limit: Option<f64>,
    pub resets: Option<Time>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BriefSentence {
    pub text: String,
    pub enabled: bool,
}

/// “Settings › Models”: the existing sign-in and local-server calls own
/// their connection details. Only the person's choices below are writable.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ModelSettings {
    pub chatgpt: Option<ChatGpt>,
    pub local: Option<OwnModel>,
    pub choices: ModelChoices,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ModelChoices {
    /// Absent until chosen. Resolve to signed-in ChatGPT, then local, then off.
    pub helper: Option<HelperModel>,
    pub jobs: HelperJobs,
    pub agents_model: Option<String>,
    /// Eligible agents are enabled initially. These ids were switched off.
    pub disabled_agents: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum HelperModel {
    Off,
    Chatgpt,
    Local { model: String },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct HelperJobs {
    pub first_draft: bool,
    pub loose_code: bool,
    pub sentence_picture: bool,
    pub fresh_eyes: bool,
    pub result_line: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectSettings {
    pub plan_in_git: bool,
    pub agents_md: bool,
}

/// No `set` reads the values. A write returns the values the core kept.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct SettingsValues<T> {
    pub set: Option<T>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct ProjectOptions {
    pub project_id: ProjectId,
    pub set: Option<ProjectSettings>,
}

/// Machine-local work on the package. The portable package stays in the plan.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageActivity {
    pub choose_reviewer: bool,
    pub runs: Vec<PackageRun>,
    pub checks: Vec<PackageCheck>,
    pub messages: Vec<PackageMessage>,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageRun {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional, type = "number"))]
    pub used: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub agent: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub followed_picture: Option<bool>,
    pub picture_path: Option<String>,
    pub package: String,
    pub thought: crate::ThoughtId,
    pub result: Option<ResultId>,
    pub state: PackageState,
}
words! { pub enum MessageKind { Handoff, HeadsUp, Claim } }
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PostMessage {
    pub package: String,
    pub kind: MessageKind,
    pub text: String,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageMessage {
    pub session: SessionId,
    pub agent: String,
    pub message: PostMessage,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReadPackageSummary {
    pub project_id: ProjectId,
    pub cursor: Option<String>,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageSummaryPage {
    pub choose_reviewer: bool,
    pub runs: Vec<PackageRun>,
    pub checks: Vec<PackageCheck>,
    #[cfg_attr(test, ts(type = "Record<string, number>"))]
    pub message_counts: std::collections::BTreeMap<String, u32>,
    pub next: Option<String>,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RestoreLine {
    pub project_id: ProjectId,
    pub at: String,
    pub change_rev: Rev,
    pub if_rev: Rev,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReadPackageMessages {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub project_id: Option<ProjectId>,
    pub package: String,
    #[cfg_attr(test, ts(type = "number | null"))]
    pub after: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageMessagePage {
    pub messages: Vec<PackageMessage>,
    #[cfg_attr(test, ts(type = "number | null"))]
    pub next: Option<i64>,
}

/// A worker supplies its findings. The authenticated session supplies their identity.
#[derive(Clone, Default, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct BuildReport {
    /// “Packages, send-off and results”. Unresolved observations in the report.
    #[serde(default)]
    pub open: Vec<String>,
    pub built: Vec<String>,
    pub learned: Vec<String>,
    pub turned: Vec<ResultTurn>,
    pub plan_changes: Vec<PlanEdit>,
    pub matches_picture: Option<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct PackageCheck {
    pub at: String,
    pub result: Option<ResultId>,
    pub readers: u32,
    pub marks: Vec<PlanMark>,
    pub line: Option<String>,
    pub error: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ReviewPackage {
    pub check: FreshEyes,
    pub worker: String,
    pub reviewer: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectPointer {
    pub place: String,
    pub says: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FollowPointer {
    pub session: SessionId,
    pub pointer: ProjectPointer,
}

// “Challenge and roles”. A local role uses the same agent adapter on the
// local server selected in Models. Agent identity is independent of server.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct AgentRoles {
    pub draw: String,
    pub challenge: String,
    pub build: String,
    pub check: String,
}
impl Default for AgentRoles {
    fn default() -> Self {
        Self {
            draw: "claude".into(),
            challenge: "codex".into(),
            build: "codex".into(),
            check: "claude".into(),
        }
    }
}

words! { pub enum ChallengeKind { Gap, Contradiction, Assumption, Unclear } }
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ChallengeState {
    Open,
    Answered { words: String },
    Aside { reason: String },
    Tried { holds: bool, finding: String },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ChallengePoint {
    /// “Challenge and roles”. Who supplied the current resolution.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub resolved_by: Option<PlanAuthor>,
    pub id: PointId,
    pub run: crate::ThoughtId,
    pub part: String,
    pub at: String,
    pub kind: ChallengeKind,
    pub words: String,
    pub agent: String,
    /// The evidence of the point. The sentence says it, the detail proves it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub detail: Option<String>,
    pub resolution: ChallengeState,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ChallengePart {
    pub project_id: ProjectId,
    pub part: String,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ChallengeView {
    pub reviewer: Option<String>,
    pub reviewed: Option<crate::ThoughtId>,
    pub changed: bool,
    pub running: Option<crate::ThoughtId>,
    pub trial: Option<PointId>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ChallengeReport {
    Raise {
        at: String,
        kind: ChallengeKind,
        words: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        detail: Option<String>,
    },
    Finish,
    Finding {
        holds: bool,
        words: String,
    },
}

/// “Terminals first”. These messages belong to an open window or command.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum LiveWord {
    Reading,
    Writing,
    Building,
    Testing,
    Drawing,
}

/// What a scoped worker was sent to do at this place.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct WorkAt {
    pub at: String,
    pub word: LiveWord,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LiveMark {
    pub agent: String,
    pub terminal: Option<TerminalId>,
    pub at: String,
    pub word: LiveWord,
    pub since: Time,
    pub refusal: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LivePage {
    pub version: String,
    pub marks: Vec<LiveMark>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LiveFolder {
    /// Outside commands name the open checkout. A terminal uses its token.
    pub folder: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SignalWork {
    pub folder: Option<String>,
    pub agent: Option<String>,
    pub places: Vec<String>,
    pub word: LiveWord,
    pub refusal: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectView {
    pub stage: String,
    pub part: Option<String>,
    pub entries: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ShowProjectView {
    pub project_id: ProjectId,
    pub window: String,
    pub view: Option<ProjectView>,
}
