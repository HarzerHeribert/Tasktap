//! “Same page”: a part's inside as a canvas of boards. The service knows every board it draws by key, keeps the
//! place the person gave one, ties entries of a part to each other, and gives the window each canvas ready to lay
//! out, so that the window derives nothing.
use super::board::{Canvases, drawn_key, flow_key};
use super::*;
use std::collections::BTreeSet;

/// A key's prefix for the entries of one part: `<kind>/<part's slug>`.
pub(crate) fn scoped_prefix(kind: &str, part: &str) -> String {
    drawn_key(kind, part)
}

/// A board item that stands on a part's canvas in a group, with no place of its own.
pub(crate) fn canvas_item(key: &str, part: &str, group: Option<String>) -> BoardItem {
    BoardItem {
        key: key.into(),
        x: 0,
        y: 0,
        part: None,
        by_person: None,
        scope: Some(part.into()),
        group,
        title: None,
        pin: None,
    }
}

fn one_line<'a>(field: &str, s: &'a str) -> Result<&'a str, Error> {
    let s = nonblank(field, s)?;
    if s.contains(['\n', '\r']) || s.trim() != s {
        return Err(invalid(format!("The {field} is one line.")));
    }
    Ok(s)
}

fn ties_of(body: &ElementBody) -> &[ElementTie] {
    match body {
        ElementBody::Step { ties, .. }
        | ElementBody::State { ties, .. }
        | ElementBody::Component { ties, .. } => ties,
        _ => &[],
    }
}

/// The noun of an entry that can be tied, and its part.
fn tied(body: &ElementBody) -> Option<(&'static str, &str)> {
    match body {
        ElementBody::Step { part, .. } => Some(("step", part)),
        ElementBody::State { part, .. } => Some(("state", part)),
        ElementBody::Component { part, .. } => Some(("component", part)),
        _ => None,
    }
}

pub(super) const KINDS: &str =
    "A tie between entries joins two states, two steps or two components of one part.";
pub(super) const LEADS: &str =
    "A transition between states and a branch between steps lead to: use --as leads-to.";

impl Plan {
    /// A key for a new entry that names no entry and no board yet.
    pub(crate) fn fresh_key(&self, prefix: &str, name: &str) -> String {
        let canvases = Canvases::of(&self.docs);
        let base = format!("{prefix}/{}", files::slug(name));
        let taken = |key: &str| self.element(key).is_ok() || canvases.boards.contains_key(key);
        (1..)
            .map(|n| {
                if n == 1 {
                    base.clone()
                } else {
                    format!("{base}-{n}")
                }
            })
            .find(|key| !taken(key))
            .expect("an unused key")
    }

    /// “Same page”: a step's flow, a state's or component's group and a proof's command are one line each; a named
    /// flow's board is named by no step; a tie written anew leads to an entry of the same kind in the same part.
    pub(super) fn check_canvas_entry<'a>(
        &self,
        e: &PlanElement,
        lookup: &impl Fn(&str) -> Option<&'a PlanElement>,
    ) -> Result<(), Error> {
        let ties = match &e.body {
            ElementBody::Step {
                part, flow, ties, ..
            } => {
                if let Some(flow) = flow {
                    one_line("flow", flow)?;
                    if let Some(step) = lookup(&flow_key(part, flow)) {
                        return Err(invalid(format!(
                            "The flow name {flow} is taken by the step {}. Choose another flow name.",
                            step.name
                        )));
                    }
                }
                ties
            }
            ElementBody::State { group, ties, .. } | ElementBody::Component { group, ties, .. } => {
                if let Some(group) = group {
                    one_line("group", group)?;
                }
                ties
            }
            ElementBody::Proof { run, .. } => {
                one_line("command", run)?;
                return Ok(());
            }
            ElementBody::Group { .. } => {
                one_line("name", &e.name)?;
                return Ok(());
            }
            _ => return Ok(()),
        };
        let old = lookup(&e.key);
        if old.is_none() && Canvases::of(&self.docs).boards.contains_key(&e.key) {
            return Err(invalid(format!(
                "The key {} names a board. Choose another name.",
                e.key
            )));
        }
        let before = old.map_or(&[][..], |o| ties_of(&o.body));
        let (noun, part) = tied(&e.body).expect("a tied kind");
        let mut targets = BTreeSet::new();
        for tie in ties {
            if !targets.insert(tie.to.as_str()) {
                return Err(invalid(format!("{} has two ties to {}.", e.key, tie.to)));
            }
            if before.contains(tie) {
                continue;
            }
            one_line("words", &tie.says)?;
            let target = lookup(&tie.to).ok_or_else(|| missing(&tie.to))?;
            let Some((kind, other)) = tied(&target.body) else {
                return Err(invalid(KINDS));
            };
            if other != part {
                return Err(invalid(format!(
                    "{} and {} belong to different parts: a tie stays inside one part.",
                    e.key, tie.to
                )));
            }
            if kind != noun || tie.to == e.key {
                return Err(invalid(KINDS));
            }
            if noun != "component" && tie.relation != ConnectionKind::LeadsTo {
                return Err(invalid(LEADS));
            }
        }
        Ok(())
    }

    /// “Same page”: `join` between two states, steps or components of one part: the tie is kept with the entry
    /// it starts at, replacing an earlier tie between the same two. The entry's key is returned.
    pub(super) fn tie_entries(
        &self,
        from: &PlanElement,
        to: &PlanElement,
        args: &JoinBoard,
        who: &PlanAuthor,
    ) -> Result<String, Error> {
        let mut element = from.clone();
        let tie = ElementTie {
            to: to.key.clone(),
            relation: args.relation,
            says: args.says.trim().to_owned(),
        };
        match &mut element.body {
            ElementBody::Step { ties, .. }
            | ElementBody::State { ties, .. }
            | ElementBody::Component { ties, .. } => match ties.iter_mut().find(|t| t.to == tie.to)
            {
                Some(old) => *old = tie,
                None => ties.push(tie),
            },
            _ => return Err(invalid(KINDS)),
        }
        self.authored(
            &PlanEdit::Write {
                element,
                after: None,
            },
            who,
        )?;
        Ok(from.key.clone())
    }

    /// “Same page”: the board write that places an entry as a title, or takes it back to its badge. A pin keeps
    /// its own item; a decision, an assumption or a point stands on its part's canvas, or on the project board
    /// beside its thing when it belongs to no part.
    pub(crate) fn title_edit(&self, at: &str, title: bool) -> Result<EditBoard, Error> {
        let canvases = Canvases::of(&self.docs);
        let key = if self.board.items.get(at).is_some_and(|i| i.pin.is_some())
            || at.starts_with("challenge/")
        {
            at.to_owned()
        } else if let Ok(id) = at.parse::<Uuid>() {
            format!("challenge/{id}")
        } else {
            let elements = self.elements();
            resolve(&elements, at)?.key.clone()
        };
        let mut edit = EditBoard {
            action: None,
            plan: None,
            restore_order: None,
            project_id: None,
            if_rev: self.rev,
            put: vec![],
            remove: vec![],
        };
        if let Some(pin) = self.board.items.get(&key).filter(|i| i.pin.is_some()) {
            let mut item = pin.clone();
            item.title = title.then_some(true);
            edit.put.push(item);
            return Ok(edit);
        }
        let part = self.part_of(&key, &canvases);
        let point = self
            .challenges
            .points()
            .any(|p| format!("challenge/{}", p.id.uuid()) == key);
        if !point && !self.element(&key).is_ok_and(|e| board::title_kind(&e.body)) {
            return Err(invalid(
                "Only a decision, an assumption, a point or a note stands as a title.",
            ));
        }
        if !title {
            if self.board.items.contains_key(&key) {
                edit.remove.push(key);
            }
            return Ok(edit);
        }
        let mut item = match &part {
            Some(part) => canvas_item(&key, part, None),
            None => {
                let thing = self
                    .element(&key)
                    .ok()
                    .and_then(|e| challenge::parent(&e.body))
                    .and_then(|at| self.board.items.get(at))
                    .or_else(|| self.board.items.get("purpose"));
                let (x, y) = match thing {
                    Some(thing) => self.board.beside(thing)?,
                    None => (0, 0),
                };
                BoardItem {
                    x,
                    y,
                    scope: None,
                    ..canvas_item(&key, "", None)
                }
            }
        };
        if let Some(old) = self.board.items.get(&key) {
            (item.x, item.y, item.by_person, item.group) =
                (old.x, old.y, old.by_person, old.group.clone());
        }
        item.title = Some(true);
        edit.put.push(item);
        Ok(edit)
    }

    /// “Same page”: every part's canvas that holds anything, ready to lay out.
    pub(crate) fn canvases(&self) -> Vec<PartCanvas> {
        let canvases = Canvases::of(&self.docs);
        let elements: Vec<&PlanElement> = self.blocks().map(|b| &b.element).collect();
        let mut out = vec![];
        for part in elements.iter().filter(|e| e.body == ElementBody::Part) {
            let key = part.key.as_str();
            let of = |body: &ElementBody| tied(body).is_some_and(|(_, p)| p == key);
            let mut boards = vec![];
            let stored = |board: &str| {
                self.board
                    .items
                    .get(board)
                    .filter(|i| i.scope.as_deref() == Some(key))
                    .and_then(|i| i.group.clone())
            };
            let mut board =
                |key: String, kind: CanvasKind, name: String, drawing: Option<Drawing>| {
                    let group = stored(&key).unwrap_or_else(|| {
                        match kind {
                            CanvasKind::Flow => "Flow",
                            CanvasKind::States => "States",
                            CanvasKind::Architecture => "Architecture",
                            CanvasKind::Proof => "Proofs",
                            CanvasKind::Mock => "Mocks",
                            CanvasKind::Text => "Texts",
                        }
                        .into()
                    });
                    boards.push(CanvasBoard {
                        key,
                        kind,
                        name,
                        group,
                        drawing,
                    });
                };
            // Each flow: the unnamed one first, then the named ones in the order of their first step.
            let steps: Vec<&PlanElement> = elements
                .iter()
                .copied()
                .filter(|e| matches!(e.body, ElementBody::Step { .. }) && of(&e.body))
                .collect();
            let mut flows: Vec<Option<&str>> = vec![];
            for e in &steps {
                if let ElementBody::Step { flow, .. } = &e.body
                    && !flows.contains(&flow.as_deref())
                {
                    flows.push(flow.as_deref());
                }
            }
            flows.sort_by_key(|f| f.is_some());
            for flow in flows {
                let nodes: Vec<&PlanElement> = steps
                    .iter()
                    .copied()
                    .filter(|e| matches!(&e.body, ElementBody::Step { flow: f, .. } if f.as_deref() == flow))
                    .collect();
                let mut edges: Vec<DrawnEdge> = nodes
                    .windows(2)
                    .map(|w| DrawnEdge {
                        from: w[0].key.clone(),
                        to: w[1].key.clone(),
                        kind: EdgeKind::Next,
                        says: String::new(),
                    })
                    .collect();
                edges.extend(drawn_ties(nodes.iter().copied()));
                let (key, name) = match flow {
                    None => (drawn_key("flow", key), "Flow".to_owned()),
                    Some(name) => (flow_key(key, name), name.to_owned()),
                };
                board(
                    key,
                    CanvasKind::Flow,
                    name,
                    Some(Drawing {
                        nodes: nodes.iter().map(|e| node(e, NodeRole::Entry)).collect(),
                        edges,
                    }),
                );
            }
            let states: Vec<&PlanElement> = elements
                .iter()
                .copied()
                .filter(|e| matches!(e.body, ElementBody::State { .. }) && of(&e.body))
                .collect();
            if !states.is_empty() {
                board(
                    drawn_key("states", key),
                    CanvasKind::States,
                    "States".into(),
                    Some(Drawing {
                        nodes: states.iter().map(|e| node(e, NodeRole::Entry)).collect(),
                        edges: drawn_ties(states.iter().copied()),
                    }),
                );
            }
            let components: Vec<&PlanElement> = elements
                .iter()
                .copied()
                .filter(|e| matches!(e.body, ElementBody::Component { .. }) && of(&e.body))
                .collect();
            if !components.is_empty() {
                let mut nodes = vec![node(part, NodeRole::Subject)];
                nodes.extend(components.iter().map(|e| node(e, NodeRole::Entry)));
                let mut edges = drawn_ties(components.iter().copied());
                // What the part talks to on the project board stands beside it.
                for pin in self.board.items.values().filter(|i| i.scope.is_none()) {
                    let Some(PinBody::Line { from, to, relation }) =
                        pin.pin.as_ref().map(|p| &p.body)
                    else {
                        continue;
                    };
                    let other = if from == key {
                        to
                    } else if to == key {
                        from
                    } else {
                        continue;
                    };
                    let Some(neighbour) = elements
                        .iter()
                        .find(|e| e.key == *other && e.body == ElementBody::Part)
                    else {
                        continue;
                    };
                    if !nodes.iter().any(|n| n.key == neighbour.key) {
                        nodes.push(node(neighbour, NodeRole::Neighbour));
                    }
                    edges.push(DrawnEdge {
                        from: from.clone(),
                        to: to.clone(),
                        kind: edge_kind(*relation),
                        says: pin.pin.as_ref().map(|p| p.says.clone()).unwrap_or_default(),
                    });
                }
                board(
                    drawn_key("architecture", key),
                    CanvasKind::Architecture,
                    "Architecture".into(),
                    Some(Drawing { nodes, edges }),
                );
            }
            for proof in elements
                .iter()
                .filter(|e| matches!(&e.body, ElementBody::Proof { part, .. } if part == key))
            {
                board(
                    proof.key.clone(),
                    CanvasKind::Proof,
                    proof.name.clone(),
                    None,
                );
            }
            let mut pictures = BTreeSet::new();
            for e in elements.iter().filter(|e| {
                canvases.part_of(&e.key).map(String::as_str) == Some(key) || e.key == key
            }) {
                for pic in &e.pictures {
                    if pictures.insert(pic.file.clone()) {
                        board(
                            format!("picture/{}", pic.file),
                            CanvasKind::Mock,
                            pic.sentence.clone(),
                            None,
                        );
                    }
                }
            }
            // A pin of the part's canvas is a board of its own unless it docks under one.
            for item in self.board.items.values().filter(|i| {
                i.scope.as_deref() == Some(key) && i.part.is_none() && i.title != Some(true)
            }) {
                let kind = match item.pin.as_ref().map(|p| &p.body) {
                    Some(PinBody::Picture { .. }) => CanvasKind::Mock,
                    Some(PinBody::Note { .. }) => CanvasKind::Text,
                    _ => continue,
                };
                let says = item
                    .pin
                    .as_ref()
                    .map(|p| p.says.clone())
                    .unwrap_or_default();
                board(item.key.clone(), kind, says, None);
            }
            let mut groups: Vec<String> = elements
                .iter()
                .filter(|e| matches!(&e.body, ElementBody::Group { part } if part == key))
                .map(|e| e.name.clone())
                .collect();
            for b in &boards {
                if !groups.contains(&b.group) {
                    groups.push(b.group.clone());
                }
            }
            if !boards.is_empty() || !groups.is_empty() {
                out.push(PartCanvas {
                    part: key.to_owned(),
                    groups,
                    boards,
                });
            }
        }
        out
    }

    /// “Same page”: the line a follow-up to a session carries for an entry, a board or a part selected beside its
    /// terminal: `About "<name>" in <Part> (tasktap project read --at "<key>").`, without ` in <Part>` for a part
    /// itself and for what belongs to the whole project.
    pub(crate) fn reference(&self, key: &str) -> String {
        let canvases = Canvases::of(&self.docs);
        let name = self
            .element(key)
            .map(|e| e.name.clone())
            .ok()
            .or_else(|| {
                self.canvases()
                    .into_iter()
                    .flat_map(|c| c.boards)
                    .find(|b| b.key == key)
                    .map(|b| b.name)
            })
            .or_else(|| {
                self.board
                    .items
                    .get(key)
                    .and_then(|i| i.pin.as_ref())
                    .map(|p| p.says.clone())
            })
            .or_else(|| {
                self.challenges
                    .points()
                    .find(|p| format!("challenge/{}", p.id.uuid()) == key)
                    .map(|p| p.words.clone())
            })
            .unwrap_or_else(|| key.to_owned());
        let part = self
            .part_of(key, &canvases)
            .filter(|p| p != key)
            .and_then(|p| self.element(&p).ok().map(|e| e.name.clone()));
        match part {
            Some(part) => {
                format!("About \"{name}\" in {part} (tasktap project read --at \"{key}\").")
            }
            None => format!("About \"{name}\" (tasktap project read --at \"{key}\")."),
        }
    }

    /// “Same page”: what `read --at <entry>` says of an entry beyond its name and sentence: a proof's command,
    /// the flow or group it stands in, and its ties.
    pub(crate) fn entry_details(&self, e: &PlanElement) -> Vec<String> {
        let mut lines = vec![];
        match &e.body {
            ElementBody::Proof { run, .. } => lines.push(format!("Run: {run}")),
            ElementBody::Step {
                flow: Some(flow), ..
            } => lines.push(format!("In the flow {flow}")),
            ElementBody::State {
                group: Some(group), ..
            }
            | ElementBody::Component {
                group: Some(group), ..
            } => lines.push(format!("In {group}")),
            ElementBody::Assumption { at } => {
                lines.push(format!("An assumption at {at}: it binds no one."))
            }
            _ => {}
        }
        for tie in ties_of(&e.body) {
            let to = self
                .element(&tie.to)
                .map_or(tie.to.as_str(), |t| t.name.as_str());
            lines.push(format!(
                "{} {to} ({}): {}",
                tie.relation.words(),
                tie.to,
                tie.says
            ));
        }
        lines
    }

    /// “Same page”: a board inside a part in words, for `tasktap project read --at <board>`.
    pub(crate) fn canvas_text(&self, key: &str) -> Option<String> {
        let canvas = self
            .canvases()
            .into_iter()
            .find(|c| c.boards.iter().any(|b| b.key == key))?;
        let board = canvas.boards.iter().find(|b| b.key == key)?;
        let part = self
            .element(&canvas.part)
            .map_or(canvas.part.as_str(), |e| e.name.as_str());
        let mut lines = vec![format!(
            "{} ({key}) in {part}, group {}",
            board.name, board.group
        )];
        if let Some(drawing) = &board.drawing {
            let name = |key: &str| {
                drawing
                    .nodes
                    .iter()
                    .find(|n| n.key == key)
                    .map_or(key.to_owned(), |n| format!("\"{}\"", n.name))
            };
            for n in &drawing.nodes {
                let mut line = format!("{} ({}): {}", n.name, n.key, n.says);
                if n.role == NodeRole::Subject {
                    line.push_str(" (the part)");
                }
                if let Some(group) = &n.group {
                    line.push_str(&format!(" [in {group}]"));
                }
                lines.push(line);
            }
            for e in &drawing.edges {
                let verb = match e.kind {
                    EdgeKind::Next => "is followed by",
                    EdgeKind::LeadsTo => "leads to",
                    EdgeKind::Joins => "joins",
                    EdgeKind::RefersTo => "refers to",
                    EdgeKind::KindOf => "is a kind of",
                };
                let mut line = format!("{} {verb} {}", name(&e.from), name(&e.to));
                if !e.says.is_empty() {
                    line.push_str(&format!(": {}", e.says));
                }
                lines.push(line);
            }
        }
        for item in self
            .board
            .items
            .values()
            .filter(|i| i.part.as_deref() == Some(key))
        {
            if let Ok(text) = self.pin_text(item) {
                lines.push(text);
            }
        }
        Some(lines.join("\n"))
    }
}

fn node(e: &PlanElement, role: NodeRole) -> DrawnNode {
    DrawnNode {
        key: e.key.clone(),
        name: e.name.clone(),
        says: e.text.clone(),
        role,
        group: match &e.body {
            ElementBody::State { group, .. } | ElementBody::Component { group, .. } => {
                group.clone()
            }
            _ => None,
        },
    }
}

fn edge_kind(relation: ConnectionKind) -> EdgeKind {
    match relation {
        ConnectionKind::LeadsTo => EdgeKind::LeadsTo,
        ConnectionKind::Joins => EdgeKind::Joins,
        ConnectionKind::RefersTo => EdgeKind::RefersTo,
        ConnectionKind::KindOf => EdgeKind::KindOf,
    }
}

/// The ties between the given entries; a tie to an entry the board does not hold is left out.
fn drawn_ties<'a>(entries: impl Iterator<Item = &'a PlanElement> + Clone) -> Vec<DrawnEdge> {
    let keys: BTreeSet<&str> = entries.clone().map(|e| e.key.as_str()).collect();
    entries
        .flat_map(|e| {
            ties_of(&e.body)
                .iter()
                .filter(|t| keys.contains(t.to.as_str()))
                .map(|t| DrawnEdge {
                    from: e.key.clone(),
                    to: t.to.clone(),
                    kind: edge_kind(t.relation),
                    says: t.says.clone(),
                })
        })
        .collect()
}
