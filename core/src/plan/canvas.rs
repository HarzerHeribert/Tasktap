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

/// “Two drawings”: the lane of who takes a step: the person, an agent by its product name, the app, or an outside
/// service by the name the plan gives it.
pub(crate) fn lane_of(by: &str) -> DrawnLane {
    let by = by.trim();
    let low = by.to_lowercase();
    if matches!(low.as_str(), "you" | "the person" | "person") {
        return DrawnLane {
            name: "You".into(),
            actor: ActorKind::Person,
            agent: None,
        };
    }
    if low == "align52" {
        return DrawnLane {
            name: "Align52".into(),
            actor: ActorKind::App,
            agent: None,
        };
    }
    match crate::agents::all()
        .into_iter()
        .find(|a| a.name().eq_ignore_ascii_case(by) || a.id().eq_ignore_ascii_case(by))
    {
        Some(agent) => DrawnLane {
            name: agent.name().into(),
            actor: ActorKind::Agent,
            agent: Some(agent.id().into()),
        },
        None => DrawnLane {
            name: by.into(),
            actor: ActorKind::Service,
            agent: None,
        },
    }
}

/// “Two drawings”: who does what in a flow whose steps name who takes them: its lanes in the order each actor first
/// takes a step, and each step's lane and column; or the one sentence that says what keeps it from being drawn
/// truthfully. A step takes the column after the step before it, unless it happens together with a step of that
/// column (`--with`); one lane holds one step per column; a tie between two of its steps is the words of a handover
/// and goes to a step of the next column.
pub(crate) fn lanes_of(steps: &[&PlanElement]) -> Result<LanesOf, String> {
    let mut lanes: Vec<DrawnLane> = vec![];
    let mut at: Vec<(u32, u32)> = vec![];
    for (i, e) in steps.iter().enumerate() {
        let (by, with) = match &e.body {
            ElementBody::Step { by, with, .. } => (by.as_deref(), with.as_deref()),
            _ => (None, None),
        };
        let Some(by) = by else {
            return Err(format!(
                "“{}” names no one who takes it: every step of who does what names who takes it.",
                e.name
            ));
        };
        let lane = lane_of(by);
        let l = match lanes.iter().position(|x| x.name == lane.name) {
            Some(l) => l,
            None => {
                lanes.push(lane);
                lanes.len() - 1
            }
        } as u32;
        let column = match with {
            None if i == 0 => 0,
            None => at[i - 1].1 + 1,
            Some(with) => {
                let Some(j) = steps[..i].iter().position(|s| s.key == with) else {
                    return Err(match steps.iter().find(|s| s.key == with) {
                        Some(s) => format!(
                            "“{}” happens together with “{}”, which comes after it.",
                            e.name, s.name
                        ),
                        None => format!(
                            "“{}” happens together with a step that is not in this flow.",
                            e.name
                        ),
                    });
                };
                if at[j].1 != at[i - 1].1 {
                    return Err(format!(
                        "“{}” happens together with “{}”, but other steps stand between them.",
                        e.name, steps[j].name
                    ));
                }
                at[j].1
            }
        };
        if let Some(k) = at.iter().position(|&o| o == (l, column)) {
            return Err(format!(
                "“{}” and “{}” are both taken by {} at the same time: one lane holds one step at a time.",
                steps[k].name, e.name, lanes[l as usize].name
            ));
        }
        at.push((l, column));
    }
    for (i, e) in steps.iter().enumerate() {
        for tie in ties_of(&e.body) {
            let Some(j) = steps.iter().position(|s| s.key == tie.to) else {
                continue;
            };
            if at[j].1 != at[i].1 + 1 {
                return Err(format!(
                    "The words “{}” go from “{}” to “{}”, which does not come next: words stand on a handover to a step of the next position.",
                    tie.says, e.name, steps[j].name
                ));
            }
        }
    }
    Ok(LanesOf { lanes, at })
}

/// “Two drawings”: the lanes of who does what, and each step's lane and column in the steps' order.
pub(crate) struct LanesOf {
    pub lanes: Vec<DrawnLane>,
    pub at: Vec<(u32, u32)>,
}

/// “Two drawings”: why a choice cannot be drawn yet: fewer than two options weighed, or none taken.
fn choice_refusal(name: &str, weighed: usize, taken: bool) -> Option<String> {
    match (weighed, taken) {
        (0, _) => Some(format!(
            "“{name}” weighs no option yet: a choice shows at least two options and the one taken."
        )),
        (1, _) => Some(format!(
            "“{name}” weighs one option: a choice shows at least two options and the one taken."
        )),
        (_, false) => Some(format!(
            "“{name}” has taken none of its options yet: the option taken is written with --took."
        )),
        _ => None,
    }
}

impl Plan {
    /// “Two drawings”: the steps of one flow of a part in plan order.
    pub(crate) fn flow_steps<'a>(&'a self, part: &str, flow: Option<&str>) -> Vec<&'a PlanElement> {
        self.blocks()
            .map(|b| &b.element)
            .filter(|s| {
                matches!(&s.body, ElementBody::Step { part: p, flow: f, .. } if p == part && f.as_deref() == flow)
            })
            .collect()
    }

    /// “Two drawings”: a step that names who takes it stands in a flow whose every step does; one it happens together
    /// with is a step of the same flow taken by someone else.
    fn check_lane<'a>(
        &self,
        e: &PlanElement,
        part: &str,
        flow: Option<&str>,
        by: Option<&str>,
        with: Option<&str>,
        lookup: &impl Fn(&str) -> Option<&'a PlanElement>,
    ) -> Result<(), Error> {
        let old = lookup(&e.key).map(|o| &o.body);
        if old == Some(&e.body) {
            return Ok(());
        }
        if let Some(by) = by {
            one_line("name of who takes the step", by)?;
        }
        let others: Vec<&PlanElement> = self
            .flow_steps(part, flow)
            .into_iter()
            .filter(|s| s.key != e.key)
            .collect();
        let named = |s: &&PlanElement| matches!(&s.body, ElementBody::Step { by: Some(_), .. });
        match by {
            Some(_) => {
                let nobody: Vec<String> = others
                    .iter()
                    .filter(|s| !named(s))
                    .map(|s| format!("“{}”", s.name))
                    .collect();
                if !nobody.is_empty() {
                    return Err(invalid(format!(
                        "This flow has steps that name no one who takes them ({}): put who does what in a flow of its own with --in.",
                        nobody.join(", ")
                    )));
                }
            }
            None if others.iter().any(named) => {
                return Err(invalid(format!(
                    "This flow shows who does what: name who takes “{}” with --by.",
                    e.name
                )));
            }
            None => {}
        }
        let Some(with) = with else {
            return Ok(());
        };
        let Some(by) = by else {
            return Err(invalid(
                "A step happens together with another only in who does what: name who takes it with --by.",
            ));
        };
        let other = others
            .iter()
            .find(|s| s.key == with)
            .ok_or_else(|| invalid(format!("{with} is not a step of this flow.")))?;
        if let ElementBody::Step {
            by: Some(other_by), ..
        } = &other.body
            && lane_of(other_by).name == lane_of(by).name
        {
            return Err(invalid(format!(
                "“{}” and “{}” are both taken by {}: one lane holds one step at a time.",
                other.name,
                e.name,
                lane_of(by).name
            )));
        }
        Ok(())
    }

    /// “Two drawings”: a choice's options are one line each, named once, and the option taken became a rule or an
    /// assumption of the plan; a choice takes one option.
    fn check_choice<'a>(
        &self,
        e: &PlanElement,
        options: &[ChoiceOption],
        lookup: &impl Fn(&str) -> Option<&'a PlanElement>,
    ) -> Result<(), Error> {
        one_line("question", &e.name)?;
        let mut names = BTreeSet::new();
        for option in options {
            one_line("option", &option.name)?;
            if !option.says.is_empty() {
                one_line("words", &option.says)?;
            }
            if !names.insert(files::slug(&option.name)) {
                return Err(invalid(format!(
                    "“{}” weighs “{}” twice.",
                    e.name, option.name
                )));
            }
        }
        let taken: Vec<&str> = options.iter().filter_map(|o| o.became.as_deref()).collect();
        if taken.len() > 1 {
            return Err(invalid(format!("“{}” takes one option.", e.name)));
        }
        for key in taken {
            let entry = lookup(key).ok_or_else(|| missing(key))?;
            if !matches!(
                entry.body,
                ElementBody::Decision { .. } | ElementBody::Assumption { .. }
            ) {
                return Err(invalid(format!(
                    "The option taken became a rule or an assumption, and {key} is neither."
                )));
            }
        }
        Ok(())
    }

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
                part,
                flow,
                ties,
                by,
                with,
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
                self.check_lane(
                    e,
                    part,
                    flow.as_deref(),
                    by.as_deref(),
                    with.as_deref(),
                    lookup,
                )?;
                ties
            }
            ElementBody::Choice { options, .. } => return self.check_choice(e, options, lookup),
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
        // “Two drawings”: in who does what a tie is the words of a handover to a step of the next position.
        if let ElementBody::Step {
            part,
            flow,
            by: Some(_),
            ..
        } = &element.body
        {
            let mut steps = self.flow_steps(part, flow.as_deref());
            let before = lanes_of(&steps).is_ok();
            if let Some(at) = steps.iter().position(|s| s.key == element.key) {
                steps[at] = &element;
            }
            if let (true, Err(why)) = (before, lanes_of(&steps)) {
                return Err(invalid(why));
            }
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
            let mut board = |key: String,
                             kind: CanvasKind,
                             name: String,
                             drawing: Option<Drawing>,
                             refused: Option<String>| {
                let group = stored(&key).unwrap_or_else(|| {
                    match kind {
                        CanvasKind::Flow => "Flow",
                        CanvasKind::States => "States",
                        CanvasKind::Architecture => "Architecture",
                        CanvasKind::Proof => "Proofs",
                        CanvasKind::Mock => "Mocks",
                        CanvasKind::Text => "Texts",
                        CanvasKind::Lanes => "Who does what",
                        CanvasKind::Choice => "Choices",
                    }
                    .into()
                });
                boards.push(CanvasBoard {
                    key,
                    kind,
                    name,
                    group,
                    drawing,
                    refused,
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
                let (key, name) = match flow {
                    None => (drawn_key("flow", key), "Flow".to_owned()),
                    Some(name) => (flow_key(key, name), name.to_owned()),
                };
                // “Two drawings”: a flow whose steps name who takes them is who does what, in lanes.
                if nodes
                    .iter()
                    .any(|e| matches!(&e.body, ElementBody::Step { by: Some(_), .. }))
                {
                    let (drawing, refused) = lanes_drawing(&nodes);
                    board(key, CanvasKind::Lanes, name, Some(drawing), refused);
                    continue;
                }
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
                board(
                    key,
                    CanvasKind::Flow,
                    name,
                    Some(Drawing {
                        nodes: nodes.iter().map(|e| node(e, NodeRole::Entry)).collect(),
                        edges,
                        lanes: vec![],
                    }),
                    None,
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
                        lanes: vec![],
                    }),
                    None,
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
                    Some(Drawing {
                        nodes,
                        edges,
                        lanes: vec![],
                    }),
                    None,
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
                    None,
                );
            }
            // “Two drawings”: each choice of the part, in file order.
            for choice in elements
                .iter()
                .filter(|e| matches!(&e.body, ElementBody::Choice { part, .. } if part == key))
            {
                let (drawing, refused) = self.choice_drawing(choice);
                board(
                    choice.key.clone(),
                    CanvasKind::Choice,
                    choice.name.clone(),
                    Some(drawing),
                    refused,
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
                board(item.key.clone(), kind, says, None, None);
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
    /// terminal: `About "<name>" in <Part> (align52 project read --at "<key>").`, without ` in <Part>` for a part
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
                format!("About \"{name}\" in {part} (align52 project read --at \"{key}\").")
            }
            None => format!("About \"{name}\" (align52 project read --at \"{key}\")."),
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
            ElementBody::Choice { options, .. } => {
                for o in options {
                    let mut line = format!("Option: {}", o.name);
                    if !o.says.is_empty() {
                        line.push_str(&format!(": {}", o.says));
                    }
                    if let Some(became) = &o.became {
                        line.push_str(&format!(" (taken, it became {became})"));
                    }
                    lines.push(line);
                }
            }
            _ => {}
        }
        if let ElementBody::Step { by, with, .. } = &e.body {
            if let Some(by) = by {
                lines.push(format!("Taken by {}", lane_of(by).name));
            }
            if let Some(with) = with {
                let other = self
                    .element(with)
                    .map_or(with.as_str(), |o| o.name.as_str());
                lines.push(format!("Together with {other} ({with})"));
            }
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

    /// “Same page”: a board inside a part in words, for `align52 project read --at <board>`.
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
                let mut line = format!("{} ({})", n.name, n.key);
                if !n.says.is_empty() {
                    line.push_str(&format!(": {}", n.says));
                }
                if n.role == NodeRole::Subject {
                    line.push_str(" (the part)");
                }
                if let Some(group) = &n.group {
                    line.push_str(&format!(" [in {group}]"));
                }
                if let (Some(lane), Some(column)) = (n.lane, n.column) {
                    let by = drawing
                        .lanes
                        .get(lane as usize)
                        .map_or("", |l| l.name.as_str());
                    line.push_str(&format!(" [taken by {by}, position {}]", column + 1));
                }
                if n.role == NodeRole::Option {
                    line.push_str(match &n.taken {
                        Some(Taken {
                            kind: TakenKind::Rule,
                            ..
                        }) => " [taken: it became this rule]",
                        Some(Taken {
                            kind: TakenKind::Assumption,
                            ..
                        }) => " [taken: it became this assumption, which binds no one]",
                        None => " [weighed, not taken]",
                    });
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
        if let Some(why) = &board.refused {
            lines.push(format!("Not drawn yet: {why}"));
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
        lane: None,
        column: None,
        taken: None,
    }
}

/// “Two drawings”: who does what: its steps in their lanes and columns, a line from each step to each step of the next
/// column, and the words of each handover. Where it cannot be drawn truthfully, the sentence that says what is missing
/// comes with the steps as they stand.
fn lanes_drawing(steps: &[&PlanElement]) -> (Drawing, Option<String>) {
    let mut nodes: Vec<DrawnNode> = steps.iter().map(|e| node(e, NodeRole::Entry)).collect();
    match lanes_of(steps) {
        Ok(LanesOf { lanes, at }) => {
            for (n, (lane, column)) in nodes.iter_mut().zip(&at) {
                n.lane = Some(*lane);
                n.column = Some(*column);
            }
            let mut edges = vec![];
            for (i, a) in steps.iter().enumerate() {
                for (j, b) in steps.iter().enumerate() {
                    if at[j].1 == at[i].1 + 1 {
                        edges.push(DrawnEdge {
                            from: a.key.clone(),
                            to: b.key.clone(),
                            kind: EdgeKind::Next,
                            says: String::new(),
                        });
                    }
                }
            }
            edges.extend(drawn_ties(steps.iter().copied()));
            (
                Drawing {
                    nodes,
                    edges,
                    lanes,
                },
                None,
            )
        }
        Err(why) => (
            Drawing {
                nodes,
                edges: vec![],
                lanes: vec![],
            },
            Some(why),
        ),
    }
}

impl Plan {
    /// “Two drawings”: how a choice was made: its question, a line to each option weighed in the order written, the
    /// option taken carrying what it became and keyed as that entry. Fewer than two options or none taken is said in
    /// a sentence.
    fn choice_drawing(&self, choice: &PlanElement) -> (Drawing, Option<String>) {
        let options = match &choice.body {
            ElementBody::Choice { options, .. } => options.as_slice(),
            _ => &[],
        };
        let mut nodes = vec![node(choice, NodeRole::Entry)];
        let mut edges = vec![];
        let mut keys = BTreeSet::new();
        let mut taken = false;
        for option in options {
            let became = option
                .became
                .as_deref()
                .and_then(|k| self.element(k).ok())
                .and_then(|e| match &e.body {
                    ElementBody::Decision { ground, .. } => Some((
                        e,
                        Taken {
                            kind: TakenKind::Rule,
                            ground: ground.clone(),
                            binds: super::binds(e),
                        },
                    )),
                    ElementBody::Assumption { .. } => Some((
                        e,
                        Taken {
                            kind: TakenKind::Assumption,
                            ground: None,
                            binds: false,
                        },
                    )),
                    _ => None,
                });
            let key = match &became {
                Some((e, _)) => e.key.clone(),
                None => {
                    let base = format!("{}/{}", choice.key, files::slug(&option.name));
                    (1..)
                        .map(|n| {
                            if n == 1 {
                                base.clone()
                            } else {
                                format!("{base}-{n}")
                            }
                        })
                        .find(|k| !keys.contains(k))
                        .expect("an unused key")
                }
            };
            keys.insert(key.clone());
            taken |= became.is_some();
            edges.push(DrawnEdge {
                from: choice.key.clone(),
                to: key.clone(),
                kind: EdgeKind::Next,
                says: String::new(),
            });
            nodes.push(DrawnNode {
                key,
                name: option.name.clone(),
                says: option.says.clone(),
                role: NodeRole::Option,
                group: None,
                lane: None,
                column: None,
                taken: became.map(|(_, t)| t),
            });
        }
        (
            Drawing {
                nodes,
                edges,
                lanes: vec![],
            },
            choice_refusal(&choice.name, options.len(), taken),
        )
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
