//! “Challenge and roles”. The project keeps the points and the exact reading
//! that finished. A machine keeps the running session and its disposable copy.
use super::*;
use crate::{calls, calls::Cx, effects, serve::Core, store};
use serde::{Deserialize, Serialize};

type Snapshot = BTreeMap<String, String>;
#[derive(Default)]
struct Material {
    snapshot: Snapshot,
    // “Challenge and roles”. The challenger reads the plan in its file order.
    lines: Vec<(String, String)>,
}

impl Material {
    fn add(&mut self, key: &str, hash: String, text: Option<String>) {
        if self.snapshot.insert(key.into(), hash).is_none()
            && let Some(text) = text
        {
            self.lines.push((key.into(), text));
        }
    }
}
#[cfg(test)]
std::thread_local! { static MATERIAL_PASSES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) }; }

#[derive(Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub(super) struct History {
    #[serde(default)]
    drawers: BTreeMap<String, String>,
    #[serde(default)]
    parts: BTreeMap<String, Reading>,
}
#[derive(Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
struct Reading {
    reviewer: Option<String>,
    reviewed: Option<ThoughtId>,
    snapshot: Snapshot,
    points: Vec<ChallengePoint>,
}
#[derive(Clone, Serialize, Deserialize)]
pub(crate) struct Job {
    pub id: ThoughtId,
    pub project: ProjectId,
    pub part: String,
    pub cwd: String,
    agent: String,
    snapshot: Snapshot,
    pub(crate) trial: Option<PointId>,
}
const FILE: &str = "challenges.json";
impl History {
    fn same_reader(&self, part: &str, reading: &Reading) -> bool {
        reading.reviewer.is_some() && reading.reviewer.as_ref() == self.drawers.get(part)
    }

    pub(super) fn changes(&self, previous: &Self, items: &[PlanItem]) -> Vec<ChangedElement> {
        self.parts
            .iter()
            .filter(|(key, r)| previous.parts.get(*key) != Some(*r))
            .filter_map(|(key, r)| {
                let part = items.iter().find(|i| i.element.key == *key)?;
                let open = r
                    .points
                    .iter()
                    .filter(|p| p.resolution == ChallengeState::Open)
                    .count();
                Some(ChangedElement {
                    at: key.clone(),
                    name: part.element.name.clone(),
                    change: "challenge changed".into(),
                    sentence: format!(
                        "{open} open challenge{} on {}.",
                        if open == 1 { "" } else { "s" },
                        part.element.name
                    ),
                })
            })
            .collect()
    }
    pub(super) fn points(&self) -> impl Iterator<Item = &ChallengePoint> {
        self.parts.values().flat_map(|r| &r.points)
    }
    pub(super) fn load(root: &Path) -> Result<Self, Error> {
        files::document(root, FILE)?
            .map(|raw| serde_json::from_str(&raw))
            .transpose()
            .map(Option::unwrap_or_default)
            .map_err(|e| files::damaged(FILE, e))
    }
    pub(super) fn accept(&mut self, element: &PlanElement, author: &PlanAuthor) {
        if element.body == ElementBody::Part
            && let PlanAuthor::Agent { agent } = author
        {
            self.drawers.insert(element.key.clone(), agent.clone());
        }
    }
    pub(super) fn forget(&mut self, key: &str) {
        self.drawers.remove(key);
        self.parts.remove(key);
    }
    pub(super) fn replacement(
        &self,
        plan: &Plan,
        next: &Self,
        writes: &mut Vec<files::Replacement>,
    ) -> Result<(), Error> {
        if self == next {
            return Ok(());
        }
        let path = plan.document(FILE)?;
        let before = files::optional(&path)?;
        if before
            .as_deref()
            .map(serde_json::from_str::<History>)
            .transpose()
            .map_err(files::read_err)?
            .unwrap_or_default()
            != *self
        {
            return Err(conflict());
        }
        writes.push(files::Replacement {
            path,
            before,
            after: Some(format!(
                "{}\n",
                serde_json::to_string_pretty(next).map_err(files::write_err)?
            )),
        });
        Ok(())
    }
}

pub(crate) fn validate_roles(roles: &AgentRoles) -> Result<(), String> {
    for value in [&roles.draw, &roles.challenge, &roles.build, &roles.check] {
        let agent = identity(value);
        if crate::agents::find(agent).is_none() {
            return Err(format!("Tasktap has no agent {agent}."));
        }
        if value.ends_with("/local") && !crate::local_model::AGENTS.contains(&agent) {
            return Err(format!("{agent} cannot run on the local server."));
        }
    }
    if !matches!(identity(&roles.check), "codex" | "claude") {
        return Err("Choose Claude Code or Codex for the result check.".into());
    }
    if identity(&roles.draw) == identity(&roles.challenge) {
        return Err("Choose a different agent to challenge the plan.".into());
    }
    Ok(())
}
pub(crate) fn roles(tx: &store::Tx) -> store::Result<AgentRoles> {
    Ok(match tx.pref(PrefKey::AgentRoles)?.map(|p| p.value) {
        Some(PrefValue::AgentRoles(roles)) => roles,
        _ => AgentRoles::default(),
    })
}
pub(crate) fn identity(role: &str) -> &str {
    role.strip_suffix("/local").unwrap_or(role)
}
pub(crate) fn model(core: &mut Core, role: &str) -> Result<Option<(String, String)>, Error> {
    if !role.ends_with("/local") {
        return Ok(None);
    }
    let (server, choices) = effects::read(core, |tx| {
        Ok((crate::own::connection(tx)?, crate::helper::choices(tx)?))
    })?;
    let server = server.ok_or_else(|| invalid("Set the local server in Settings under Models."))?;
    Ok(Some((
        choices.agents_model.unwrap_or(server.model),
        server.address,
    )))
}
pub(crate) fn parent(body: &ElementBody) -> Option<&str> {
    match body {
        ElementBody::Step { part, .. }
        | ElementBody::State { part, .. }
        | ElementBody::Component { part, .. }
        | ElementBody::Proof { part, .. }
        | ElementBody::Group { part }
        | ElementBody::Choice { part, .. }
        | ElementBody::Package { part, .. } => Some(part),
        ElementBody::Question { at, .. } | ElementBody::Assumption { at } => Some(at),
        ElementBody::Look { at, .. } | ElementBody::Decision { at, .. } => at.as_deref(),
        _ => None,
    }
}
impl Plan {
    // “The Project page” and “Challenge and roles” follow the same attachments.
    // Cache the end of each chain, including a cycle left by an outside edit.
    fn block_owners(&self, root: impl Fn(&PlanElement) -> bool) -> BTreeMap<&str, Option<&str>> {
        let mut owners = BTreeMap::new();
        let mut parents = BTreeMap::new();
        for block in self.blocks() {
            let element = &block.element;
            let key = element.key.as_str();
            if root(element) {
                owners.insert(key, Some(key));
            } else if let Some(at) = parent(&element.body) {
                parents.insert(key, at);
            }
        }
        for &key in parents.keys() {
            let mut chain = HashSet::new();
            let mut at = key;
            let owner = loop {
                if let Some(owner) = owners.get(at) {
                    break *owner;
                }
                let Some(&next) = parents.get(at) else {
                    break None;
                };
                if !chain.insert(at) {
                    break None;
                }
                at = next;
            };
            owners.extend(chain.into_iter().map(|key| (key, owner)));
        }
        owners
    }

    pub(super) fn part_blocks<'a>(&'a self, part: &'a str) -> impl Iterator<Item = &'a Block> {
        let owners = self.block_owners(|element| element.key == part);
        self.blocks()
            .filter(move |b| owners.get(b.element.key.as_str()) == Some(&Some(part)))
    }

    // Include the diagram and links that explain a part. A layout-only move
    // changes no review material. A removed entry gets a line in the delta.
    fn material(&self, part: &str, with_text: bool) -> Result<Material, Error> {
        if self.element(part)?.body != ElementBody::Part {
            return Err(invalid("Choose a part to challenge."));
        }
        Ok(self
            .materials(|p| p == part, with_text)?
            .remove(part)
            .unwrap_or_default())
    }

    fn materials(
        &self,
        include: impl Fn(&str) -> bool,
        with_text: bool,
    ) -> Result<BTreeMap<&str, Material>, Error> {
        #[cfg(test)]
        MATERIAL_PASSES.set(MATERIAL_PASSES.get() + 1);
        let mut owners = self.block_owners(|e| e.body == ElementBody::Part);
        let mut parts = BTreeMap::<&str, Material>::new();
        for block in self.blocks() {
            let key = block.element.key.as_str();
            let Some(part) = owners.get(key).copied().flatten().filter(|p| include(p)) else {
                continue;
            };
            let mut hash = self.hashes[key].clone();
            if let ElementBody::Look {
                tokens: Some(file), ..
            } = &block.element.body
            {
                hash.push_str(
                    self.assets
                        .get(file)
                        .and_then(Option::as_deref)
                        .unwrap_or("missing"),
                );
            }
            parts
                .entry(part)
                .or_default()
                .add(key, hash, with_text.then(|| block.raw.clone()));
        }
        for item in self.board.items.values() {
            let (Some(part), Some(pin)) = (board::owner(item), &item.pin) else {
                continue;
            };
            owners.insert(&item.key, Some(part));
            if include(part) {
                let words = serde_json::to_string(pin).map_err(files::read_err)?;
                let mut hash = agreement::digest(words.as_bytes());
                if let PinBody::Picture { file } = &pin.body {
                    hash.push_str(
                        self.assets
                            .get(file)
                            .and_then(Option::as_deref)
                            .unwrap_or("missing"),
                    );
                }
                let text = if !with_text {
                    None
                } else if matches!(pin.body, PinBody::Drawing { .. }) {
                    Some(self.pin_text(item)?)
                } else {
                    Some(words)
                };
                parts.entry(part).or_default().add(&item.key, hash, text);
            }
        }
        for item in self.board.items.values() {
            let Some(pin) = &item.pin else {
                continue;
            };
            let PinBody::Line { from, to, .. } = &pin.body else {
                continue;
            };
            let ends = [from, to].map(|k| {
                owners
                    .get(k.as_str())
                    .copied()
                    .flatten()
                    .filter(|p| include(p))
            });
            if ends == [None, None] {
                continue;
            }
            let words = serde_json::to_string(pin).map_err(files::read_err)?;
            let hash = agreement::digest(words.as_bytes());
            for part in ends.into_iter().flatten() {
                parts.entry(part).or_default().add(
                    &item.key,
                    hash.clone(),
                    with_text.then(|| words.clone()),
                );
            }
        }
        Ok(parts)
    }
    // “Challenge and roles”. A review folder carries the changed entries’
    // drawings beside the reading. The agent can inspect each named file.
    fn copy_reading_assets(
        &self,
        job: &Job,
        previous: &Snapshot,
        folder: &Path,
    ) -> Result<(), Error> {
        let mut names = HashSet::new();
        let elements: BTreeMap<_, _> = self
            .blocks()
            .map(|b| (b.element.key.as_str(), &b.element))
            .collect();
        for (key, hash) in &job.snapshot {
            if previous.get(key) == Some(hash) {
                continue;
            }
            if let Some(element) = elements.get(key.as_str()) {
                names.extend(element.pictures.iter().map(|p| &p.file));
                if let ElementBody::Look {
                    tokens: Some(file), ..
                } = &element.body
                {
                    names.insert(file);
                }
            }
            match self
                .board
                .items
                .get(key)
                .and_then(|i| i.pin.as_ref())
                .map(|p| &p.body)
            {
                Some(PinBody::Picture { file }) => {
                    names.insert(file);
                }
                Some(PinBody::Drawing { .. }) => {
                    let file = format!("{DIR}/{}", board::pin_file(key)?);
                    let raw = self.board.pins.get(key).ok_or_else(|| missing(key))?;
                    files::atomic(&files::path(folder, &file)?, raw.as_bytes())?;
                }
                _ => {}
            }
        }
        for name in names {
            let source = files::path(&self.root, name)?;
            if source.is_file() {
                let destination = files::path(folder, name)?;
                fs::create_dir_all(destination.parent().unwrap()).map_err(files::write_err)?;
                fs::copy(source, destination).map_err(files::write_err)?;
            }
        }
        Ok(())
    }
    fn snapshot(&self, part: &str) -> Result<Snapshot, Error> {
        Ok(self.material(part, false)?.snapshot)
    }
    pub(crate) fn point_resolution(&self, id: PointId) -> Result<ChallengeState, Error> {
        self.challenges
            .points()
            .find(|p| p.id == id)
            .map(|p| p.resolution.clone())
            .ok_or_else(|| invalid("The challenge point is missing."))
    }

    pub(crate) fn stage_facts(&self, runs: &[PackageRun]) -> StageFacts {
        let mut facts = stages::facts(&self.items(), runs);
        {
            let owners = self.block_owners(|e| e.body == ElementBody::Part);
            for e in self.blocks().map(|b| &b.element) {
                if (!e.pictures.is_empty()
                    || matches!(
                        e.body,
                        ElementBody::Step { .. }
                            | ElementBody::State { .. }
                            | ElementBody::Component { .. }
                    ))
                    && let Some(Some(part)) = owners.get(e.key.as_str())
                    && let Some(stage) = facts.parts.get_mut(*part)
                {
                    stage.drawn = Some(true);
                }
            }
            for pin in self.board.items.values() {
                if matches!(
                    pin.pin.as_ref().map(|p| &p.body),
                    Some(PinBody::Picture { .. } | PinBody::Drawing { .. })
                ) && let Some(stage) = board::owner(pin).and_then(|p| facts.parts.get_mut(p))
                {
                    stage.drawn = Some(true);
                }
            }
        }
        let all = std::cell::OnceCell::new();
        for (part, review) in &self.challenges.parts {
            if let Some(stage) = facts.parts.get_mut(part) {
                stage.open_challenges = review
                    .points
                    .iter()
                    .filter(|p| p.resolution == ChallengeState::Open)
                    .count();
                stage.tested = stage.open_challenges == 0
                    && review.reviewed.is_some()
                    && self
                        .challenges
                        .drawers
                        .get(part)
                        .map(String::as_str)
                        .or_else(|| match self.element(part).ok()?.author.as_ref()? {
                            PlanAuthor::Agent { agent } => Some(agent.as_str()),
                            _ => None,
                        })
                        .zip(review.reviewer.as_ref())
                        .is_some_and(|(drawer, reader)| drawer != reader && drawer != "external")
                    && all
                        .get_or_init(|| {
                            self.materials(|p| self.challenges.parts.contains_key(p), false)
                        })
                        .as_ref()
                        .ok()
                        .and_then(|parts| parts.get(part.as_str()))
                        .is_some_and(|m| m.snapshot == review.snapshot);
            }
        }
        facts.tested_parts = facts.parts.values().filter(|p| p.tested).count();
        facts
    }
    pub(crate) fn challenge_words(&self, at: Option<&str>) -> String {
        let mut lines = Vec::new();
        for (part, review) in &self.challenges.parts {
            for point in &review.points {
                if at.is_none_or(|k| k == part || k == point.at) {
                    let outcome = match &point.resolution {
                        ChallengeState::Open => "Open".into(),
                        ChallengeState::Answered { words } => format!("Answered — {words}"),
                        ChallengeState::Aside { reason } => format!("Set aside — {reason}"),
                        ChallengeState::Tried { holds, finding } => format!(
                            "{} — {finding}",
                            if *holds { "Holds" } else { "Does not hold" }
                        ),
                    };
                    let mut line = format!(
                        "{part} — {} raised {} at {}: {} — {outcome} ({})",
                        point.agent,
                        match point.kind {
                            ChallengeKind::Gap => "gap",
                            ChallengeKind::Assumption => "assumption",
                            ChallengeKind::Contradiction => "contradiction",
                            ChallengeKind::Unclear => "unclear",
                        },
                        point.at,
                        point.words,
                        point.id.uuid()
                    );
                    for detail in point.detail.iter().flat_map(|d| d.trim_end().lines()) {
                        line.push_str("\n  ");
                        line.push_str(detail);
                    }
                    lines.push(line);
                }
            }
        }
        lines.join("\n")
    }
    fn update_review(
        &self,
        part: &str,
        who: &str,
        change: impl FnOnce(&mut Reading) -> Result<(), Error>,
    ) -> Result<(), Error> {
        let mut next = self.challenges.clone();
        let reading = next.parts.entry(part.into()).or_default();
        change(reading)?;
        let before = self.challenges.parts.get(part);
        for point in &mut reading.points {
            let old = before.and_then(|r| r.points.iter().find(|p| p.id == point.id));
            if old.is_none_or(|p| p.resolution != point.resolution) {
                point.resolved_by = (point.resolution != ChallengeState::Open).then(|| match who {
                    "you" => PlanAuthor::Person,
                    agent => PlanAuthor::Agent {
                        agent: agent.into(),
                    },
                });
            }
        }
        let mut rows = Vec::new();
        for point in &reading.points {
            let old = before.and_then(|r| r.points.iter().find(|p| p.id == point.id));
            if old == Some(point) {
                continue;
            }
            let (action, detail) = match &point.resolution {
                _ if old.is_some_and(|o| o.resolution == point.resolution) => {
                    ("changed the detail of", None)
                }
                ChallengeState::Open if old.is_some() => ("reopened", None),
                ChallengeState::Open => ("raised", None),
                ChallengeState::Answered { words } => ("answered", Some(words)),
                ChallengeState::Aside { reason } => ("set aside", Some(reason)),
                ChallengeState::Tried { finding, .. } => ("tried", Some(finding)),
            };
            let thing =
                detail.map_or_else(|| point.words.clone(), |d| format!("{} — {d}", point.words));
            let mut row = record::line(
                who,
                "Challenge",
                action,
                &thing,
                &format!("challenge/{}", point.id.uuid()),
            );
            row.decision = matches!(
                point.resolution,
                ChallengeState::Answered { .. } | ChallengeState::Aside { .. }
            );
            rows.push(row);
        }
        if before.and_then(|r| r.reviewed) != reading.reviewed {
            rows.push(record::line(
                who,
                "Challenge",
                "finished reading",
                &self.element(part)?.name,
                part,
            ));
        }
        let mut writes = Vec::new();
        self.challenges.replacement(self, &next, &mut writes)?;
        self.record_changes(writes, rows)
    }
}
fn still_running(tx: &store::Tx, id: ThoughtId) -> store::Result<bool> {
    Ok(tx
        .thought(id)?
        .is_some_and(|t| !matches!(t.status, Status::Done | Status::Failed)))
}
pub(crate) fn read(cx: &mut Cx, args: ChallengePart) -> Result<ChallengeView, Error> {
    let project = project(cx, Some(args.project_id))?;
    let plan = Plan::load(Path::new(&project.folder))?;
    let snapshot = plan.snapshot(&args.part)?;
    let reading = plan
        .challenges
        .parts
        .get(&args.part)
        .cloned()
        .unwrap_or_default();
    let job = effects::read(cx.core, |tx| tx.last_challenge(project.id, &args.part))?;
    Ok(ChallengeView {
        changed: snapshot != reading.snapshot || plan.challenges.same_reader(&args.part, &reading),
        reviewed: reading.reviewed,
        reviewer: reading.reviewer,
        running: job.as_ref().map(|j| j.id),
        trial: job.and_then(|j| j.trial),
    })
}

fn point_mut(reading: &mut Reading, id: PointId) -> Result<&mut ChallengePoint, Error> {
    reading
        .points
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or_else(|| invalid("The challenge point is missing."))
}
fn resolve_point(reading: &mut Reading, id: PointId, state: ChallengeState) -> Result<(), Error> {
    let point = point_mut(reading, id)?;
    if point.resolution == state {
        return Ok(());
    }
    if point.resolution != ChallengeState::Open {
        return Err(invalid("The challenge point already has an answer."));
    }
    point.resolution = state;
    Ok(())
}
fn correct_point(
    reading: &mut Reading,
    point: PointId,
    previous: ChallengeState,
    resolution: ChallengeState,
) -> Result<(), Error> {
    let current = point_mut(reading, point)?;
    if current.resolution != previous {
        return Err(conflict());
    }
    current.resolution = match resolution {
        ChallengeState::Open => ChallengeState::Open,
        ChallengeState::Answered { words: text } => ChallengeState::Answered {
            words: words("answer", &text)?,
        },
        ChallengeState::Aside { reason } => ChallengeState::Aside {
            reason: words("reason", &reason)?,
        },
        ChallengeState::Tried { .. } => {
            return Err(invalid("Start a trial to record a finding."));
        }
    };
    Ok(())
}

/// The evidence of a point: any text up to a page, or nothing.
fn evidence(detail: Option<String>) -> Result<Option<String>, Error> {
    match detail {
        Some(text) if text.len() > MAX_TEXT => Err(invalid("The detail is too long.")),
        Some(text) if !text.trim().is_empty() => Ok(Some(text)),
        _ => Ok(None),
    }
}

fn words(field: &str, s: &str) -> Result<String, Error> {
    let s = nonblank(field, s)?;
    if s.len() > MAX_LINE {
        return Err(invalid(format!("The {field} is too long.")));
    }
    Ok(s.into())
}

impl Plan {
    fn action_part(&self, action: &PointAction, who: &PlanAuthor) -> Result<String, Error> {
        let point = match action {
            PointAction::Start { part } => {
                self.element(part)?;
                return Ok(part.clone());
            }
            PointAction::Raise { at, .. } => return self.raised_part(at),
            PointAction::Detail { point, .. } => {
                let found = self
                    .challenges
                    .points()
                    .find(|p| p.id == *point)
                    .ok_or_else(|| invalid("The challenge point is missing."))?;
                if let PlanAuthor::Agent { agent } = who
                    && found.agent != *agent
                    && self.challenges.drawers.get(&found.part) != Some(agent)
                {
                    return Err(Error::new(
                        Code::Denied,
                        "Only the agent that raised this point or drew its part can change its detail.",
                    ));
                }
                return Ok(found.part.clone());
            }
            PointAction::Answer { point, .. }
            | PointAction::Aside { point, .. }
            | PointAction::Try { point }
            | PointAction::Revise { point, .. } => point,
        };
        let part = &self
            .challenges
            .points()
            .find(|p| p.id == *point)
            .ok_or_else(|| invalid("The challenge point is missing."))?
            .part;
        if let PlanAuthor::Agent { agent } = who
            && self.challenges.drawers.get(part) != Some(agent)
        {
            return Err(Error::new(
                Code::Denied,
                "Only the agent that drew this part can change its point.",
            ));
        }
        Ok(part.clone())
    }
    /// The part a point at this element belongs to: the element itself when
    /// it is a part, otherwise the part it is attached to.
    fn raised_part(&self, at: &str) -> Result<String, Error> {
        let element = self.element(at)?;
        match (&element.body, parent(&element.body)) {
            (ElementBody::Part, _) => Ok(element.key.clone()),
            (_, Some(part)) => Ok(part.into()),
            _ => Err(invalid("Choose an element of a part.")),
        }
    }
    /// Raise a point outside a challenge run. Nothing here counts as a
    /// reading: only a finished independent reading makes a part Tested.
    pub(crate) fn change_point(
        &self,
        action: PointAction,
        who: &PlanAuthor,
    ) -> Result<Option<PointId>, Error> {
        let part = self.action_part(&action, who)?;
        let mut raised = None;
        self.update_review(&part, record::actor(who), |r| match action {
            PointAction::Raise {
                at,
                kind,
                words: line,
                detail,
            } => {
                let line = words("challenge", &line)?;
                let detail = evidence(detail)?;
                let id = match r.points.iter().find(|p| {
                    p.at == at
                        && p.kind == kind
                        && p.words == line
                        && p.resolution == ChallengeState::Open
                }) {
                    Some(same) => same.id,
                    None => {
                        let id = PointId::mint();
                        r.points.push(ChallengePoint {
                            resolved_by: None,
                            id,
                            run: ThoughtId::mint(),
                            part: part.clone(),
                            at,
                            kind,
                            words: line,
                            agent: record::actor(who).into(),
                            detail,
                            resolution: ChallengeState::Open,
                        });
                        id
                    }
                };
                raised = Some(id);
                Ok(())
            }
            PointAction::Detail { point, detail } => {
                point_mut(r, point)?.detail = evidence(detail)?;
                Ok(())
            }
            PointAction::Answer {
                point,
                words: answer,
            } => resolve_point(
                r,
                point,
                ChallengeState::Answered {
                    words: words("answer", &answer)?,
                },
            ),
            PointAction::Aside { point, reason } => resolve_point(
                r,
                point,
                ChallengeState::Aside {
                    reason: words("reason", &reason)?,
                },
            ),
            PointAction::Revise {
                point,
                expected,
                resolution,
            } => correct_point(r, point, expected, resolution),
            _ => Err(invalid("Start the worker in a Tasktap project terminal.")),
        })?;
        Ok(raised)
    }
}

pub(crate) fn change(cx: &mut Cx, args: ChangeChallenge) -> Option<Control> {
    let setup = (|| {
        Ok((
            project(cx, args.project_id)?,
            author(cx)?,
            effects::read(cx.core, roles)?,
        ))
    })();
    let (project, who, roles) = match setup {
        Ok(v) => v,
        Err(e) => return Some(call::ChallengeChange::reply(cx.id, Err(e))),
    };
    let root = PathBuf::from(project.folder);
    let data = cx.core.terminals.data().to_owned();
    let role = roles.challenge.clone();
    if let Err(e) = watch::open(cx.core, project.id, &root) {
        return Some(call::ChallengeChange::reply(cx.id, Err(e)));
    }
    let writes = cx.core.plans.writes(project.id);
    let writer = super::service::writer(cx);
    calls::off_thread::<call::ChallengeChange, _>(
        cx,
        move || {
            let part = locked_drafts(&root, Some(&data), |p| {
                let p = p.writing(writer);
                let part = p.action_part(&args.action, &who)?;
                let trial = match args.action {
                    PointAction::Start { .. } => None,
                    PointAction::Try { point } => Some(point),
                    action => {
                        p.change_point(action, &who)?;
                        let after = Plan::load_under_lock(&root, Some(&data))?;
                        writes.record(p, after, writer.map(|w| w.session));
                        return Ok(None);
                    }
                };
                Ok(Some((part, trial)))
            })?;
            match part {
                Some((part, trial)) => prepare(&root, &data, project.id, part, trial, &roles),
                None => Ok(None),
            }
        },
        move |core, result| {
            watch::written(core, project.id);
            if let Some((job, prompt)) = result?
                && let Err(e) = start(core, &job, prompt, &role)
            {
                dispose(core.terminals.data(), &job);
                return Err(e);
            }
            core.plans.signal(project.id);
            Ok(Empty {})
        },
    )
}
fn prepare(
    root: &Path,
    data: &Path,
    project: ProjectId,
    part: String,
    trial: Option<PointId>,
    roles: &AgentRoles,
) -> Result<Option<(Job, String)>, Error> {
    let plan = Plan::load(root)?;
    let material = plan.material(&part, trial.is_none())?;
    let agent = identity(&roles.challenge);
    if agent == identity(&roles.draw)
        || plan
            .challenges
            .drawers
            .get(&part)
            .is_some_and(|a| a == agent)
    {
        return Err(invalid(
            "The challenger drew this part. Choose a different challenger in Settings under Agents.",
        ));
    }
    let reading = plan
        .challenges
        .parts
        .get(&part)
        .cloned()
        .unwrap_or_default();
    // If the last reviewer has since drawn the part, that reading cannot
    // count towards Tested. Give the new challenger the full material.
    let empty = Snapshot::new();
    let previous = if plan.challenges.same_reader(&part, &reading) {
        &empty
    } else {
        &reading.snapshot
    };
    let name = &plan.element(&part)?.name;
    let id = ThoughtId::mint();
    let cwd = data.join("challenge-runs").join(id.uuid().to_string());
    let prompt = if let Some(id) = trial {
        let point = reading
            .points
            .iter()
            .find(|p| {
                p.id == id
                    && p.kind == ChallengeKind::Assumption
                    && p.resolution == ChallengeState::Open
            })
            .ok_or_else(|| invalid("Try an open assumption."))?;
        format!(
            "Try the assumption on {name}\n\n{}\nTest just this assumption in your current disposable copy. Report what you observed with tasktap project challenge finding holds --says \"observation\" or tasktap project challenge finding fails --says \"observation\". The copy is discarded.",
            point.words
        )
    } else {
        let mut lines: Vec<_> = material
            .lines
            .iter()
            .filter(|(key, _)| previous.get(key) != material.snapshot.get(key))
            .map(|(key, line)| format!("{key}\n{line}"))
            .collect();
        lines.extend(
            previous
                .keys()
                .filter(|k| !material.snapshot.contains_key(*k))
                .map(|k| format!("Removed: {k}")),
        );
        if lines.is_empty() {
            return Ok(None);
        }
        let delta = lines.join("\n\n");
        format!(
            "Challenge {name}\n\nRead only these changed entries of {part}. Mark each specific gap, contradiction, assumption or unclear point with tasktap project challenge <kind> --at <key> --says \"sentence\" and the evidence as --detail \"text\". Use the part key for a removed entry. Finish with tasktap project challenge finish, including when nothing is open. Leave the project code alone.\n\n{delta}"
        )
    };
    fs::create_dir_all(cwd.parent().unwrap()).map_err(files::write_err)?;
    fs::create_dir(&cwd).map_err(files::write_err)?;
    let job = Job {
        id,
        project,
        part,
        cwd: cwd.to_string_lossy().into_owned(),
        agent: agent.into(),
        snapshot: material.snapshot,
        trial,
    };
    let result = (|| {
        if trial.is_some() {
            copy_project(root, &cwd, data)?;
        }
        if trial.is_none() {
            plan.copy_reading_assets(&job, previous, &cwd)?;
            fs::write(cwd.join("reading.txt"), &prompt).map_err(files::write_err)?;
        }
        if prompt.len() > MAX_TEXT / 2 {
            Ok(format!(
                "Challenge {name}\nRead reading.txt in this folder for the changed entries and the reporting command."
            ))
        } else {
            Ok(prompt)
        }
    })();
    if result.is_err() {
        dispose(data, &job);
    }
    result.map(|prompt| Some((job, prompt)))
}
fn copy_project(source: &Path, dest: &Path, data: &Path) -> Result<(), Error> {
    // A trial includes the working files even in a folder without Git. Links
    // and Git metadata would give the copy a path back to the original.
    for entry in fs::read_dir(source).map_err(files::read_err)? {
        let entry = entry.map_err(files::read_err)?;
        let name = entry.file_name();
        if name == ".git" || entry.path() == data {
            continue;
        }
        let kind = entry.file_type().map_err(files::read_err)?;
        let path = dest.join(name);
        if kind.is_dir() {
            fs::create_dir(&path).map_err(files::write_err)?;
            copy_project(&entry.path(), &path, data)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), path).map_err(files::write_err)?;
        }
    }
    Ok(())
}
fn start(core: &mut Core, job: &Job, prompt: String, role: &str) -> Result<(), Error> {
    let busy = effects::read(core, |tx| {
        match tx.last_challenge(job.project, &job.part)? {
            Some(active) => still_running(tx, active.id),
            None => Ok(false),
        }
    })?;
    if busy {
        return Err(invalid("A challenge is already running on this part."));
    }
    let capture = worker_capture(core, job.project, job.id, &job.agent, role, prompt)?;
    calls::capture_with(core, capture, None, Some(job))
}

fn worker_capture(
    core: &mut Core,
    project: ProjectId,
    id: ThoughtId,
    agent: &str,
    role: &str,
    prompt: String,
) -> Result<Capture, Error> {
    let local = model(core, role)?;
    Ok(Capture {
        id,
        text: prompt,
        agent: Some(agent.into()),
        project_id: Some(project),
        source: Source::Generated,
        model: local.as_ref().map(|p| p.0.clone()),
        local_server: local.map(|p| p.1),
        work_at: None,
        board_context: None,
        about: vec![],
        strokes: vec![],
        mode: None,
        session_id: None,
        card_id: None,
        current: None,
        view: None,
        auto: false,
        weight: None,
        taken: None,
    })
}
// The core holds its data-folder lock before accepting connections. A copy
// from a previous core cannot have a session that can still report to it.
pub(crate) fn clean_previous(data: &Path) {
    let root = data.join("challenge-runs");
    if !root.symlink_metadata().is_ok_and(|m| m.is_dir()) {
        return;
    }
    if let Ok(entries) = fs::read_dir(root) {
        for entry in entries.flatten() {
            if entry
                .file_name()
                .to_str()
                .is_some_and(|s| Uuid::parse_str(s).is_ok_and(|u| u.get_version_num() == 7))
                && entry.file_type().is_ok_and(|t| t.is_dir())
            {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }
}
fn dispose(data: &Path, job: &Job) {
    let owned = data.join("challenge-runs").join(job.id.uuid().to_string());
    if owned == Path::new(&job.cwd) {
        let _ = fs::remove_dir_all(owned);
    }
}
pub(crate) fn finished(core: &mut Core, change: &Change) {
    for set in &change.sets {
        if let Set::Thoughts(rows) = set {
            for t in rows
                .put
                .iter()
                .filter(|t| matches!(t.status, Status::Done | Status::Failed))
            {
                if let Ok(Some(job)) = effects::read(core, |tx| tx.challenge_job(t.id)) {
                    let data = core.terminals.data().to_owned();
                    std::thread::spawn(move || dispose(&data, &job));
                }
            }
        }
    }
}

pub(crate) fn report(cx: &mut Cx, report: ChallengeReport) -> Result<Empty, Error> {
    let session = crate::plan_runs::session(cx)?;
    let job = match session.thought_id {
        Some(id) => effects::read(cx.core, |tx| {
            if !still_running(tx, id)? {
                return Ok(None);
            }
            tx.challenge_job(id)
        })?,
        None => None,
    }
    .filter(|j| j.agent == session.agent && j.project == session.project_id);
    let Some(job) = job else {
        // Any other session raises a point of its own. Finishing a reading
        // and recording a trial finding stay with the assigned run.
        let ChallengeReport::Raise {
            at,
            kind,
            words,
            detail,
        } = report
        else {
            return Err(invalid("Report from the assigned challenge terminal."));
        };
        let p = project(cx, None)?;
        let who = author(cx)?;
        locked(Path::new(&p.folder), |plan| {
            let at = resolve(&plan.elements(), &at)?.key.clone();
            plan.change_point(
                PointAction::Raise {
                    at,
                    kind,
                    words,
                    detail,
                },
                &who,
            )
        })?;
        cx.core.plans.signal(p.id);
        return Ok(Empty {});
    };
    let id = job.id;
    let p = project(cx, None)?;
    let finishing = matches!(report, ChallengeReport::Finish);
    let read_back = locked(Path::new(&p.folder), |plan| {
        plan.element(&job.part)?;
        if plan.challenges.drawers.get(&job.part) == Some(&job.agent) {
            return Err(invalid("The challenger drew this part."));
        }
        plan.update_review(&job.part, &job.agent, |reading| {
            if reading.reviewed.is_some_and(|id| id > job.id) && job.trial.is_none() {
                return Err(conflict());
            }
            match (report, job.trial) {
                (
                    ChallengeReport::Raise {
                        at,
                        kind,
                        words: line,
                        detail,
                    },
                    None,
                ) => {
                    let line = words("challenge", &line)?;
                    let detail = evidence(detail)?;
                    if reading.reviewed == Some(job.id) {
                        return Err(invalid("This reading has finished."));
                    }
                    if !job.snapshot.contains_key(&at)
                        || !plan.snapshot(&job.part)?.contains_key(&at)
                    {
                        return Err(invalid("Choose an element of the challenged part."));
                    }
                    if !reading.points.iter().any(|p| {
                        p.at == at
                            && p.kind == kind
                            && p.words == line
                            && p.resolution == ChallengeState::Open
                    }) {
                        reading.points.push(ChallengePoint {
                            resolved_by: None,
                            id: PointId::mint(),
                            run: id,
                            part: job.part.clone(),
                            at,
                            kind,
                            words: line,
                            agent: job.agent.clone(),
                            detail,
                            resolution: ChallengeState::Open,
                        });
                    }
                }
                (ChallengeReport::Finish, None) => {
                    reading.snapshot = job.snapshot.clone();
                    reading.reviewer = Some(job.agent.clone());
                    reading.reviewed = Some(job.id);
                }
                (ChallengeReport::Finding { holds, words: line }, Some(point)) => resolve_point(
                    reading,
                    point,
                    ChallengeState::Tried {
                        holds,
                        finding: words("trial finding", &line)?,
                    },
                )?,
                _ => return Err(invalid("Use the reporting command in this run’s brief.")),
            }
            Ok(())
        })?;
        if !finishing {
            return Ok(None);
        }
        let Some(drawer) = plan.challenges.drawers.get(&job.part) else {
            return Ok(None);
        };
        let Some(reading) = plan.challenges.parts.get(&job.part) else {
            return Ok(None);
        };
        let points = reading
            .points
            .iter()
            .filter(|p| p.resolution == ChallengeState::Open)
            .map(|p| format!("{} {}", p.id.uuid(), p.words))
            .collect::<Vec<_>>();
        if points.is_empty() {
            return Ok(None);
        }
        let prompt = format!(
            "Read back the challenge on {}. Read the part with tasktap project read --at {}. Answer each point with tasktap project challenge answer <point> --says <sentence>. Change the plan where the challenge found a gap.\n\n{}",
            job.part,
            job.part,
            points.join("\n")
        );
        Ok(Some((drawer.clone(), prompt)))
    })?;
    cx.core.plans.signal(p.id);
    // “Challenge and roles”. Repeated finish reports name the same read-back.
    // Outside tools without a launcher can read and answer through the command.
    if let Some((drawer, prompt)) = read_back
        && crate::agents::find(&drawer).is_some()
    {
        let mut bytes = *job.id.uuid().as_bytes();
        use sha2::{Digest, Sha256};
        let digest = Sha256::digest(format!("read-back/{}", job.id.uuid()));
        bytes[8..].copy_from_slice(&digest[..8]);
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        let id = ThoughtId::try_from(Uuid::from_bytes(bytes)).map_err(files::read_err)?;
        if effects::read(cx.core, |tx| tx.thought(id))?.is_none() {
            let roles = effects::read(cx.core, roles)?;
            let role = if identity(&roles.draw) == drawer {
                roles.draw.as_str()
            } else {
                &drawer
            };
            let mut capture = worker_capture(cx.core, job.project, id, &drawer, role, prompt)?;
            capture.work_at = Some(WorkAt {
                at: job.part.clone(),
                word: LiveWord::Reading,
            });
            calls::capture(cx.core, capture)?;
        }
    }
    Ok(Empty {})
}

#[cfg(test)]
mod tests {
    use super::super::review_tests::Folder;
    use super::*;

    #[test]
    fn a_new_challenger_can_read_unchanged_words_after_the_reviewer_draws_the_part() {
        let root = Folder::new();
        fs::write(
            root.0.join(DIR).join("parts.md"),
            "## Dial\nKey: part/dial\nBy: claude\n\nRead the hour.\n",
        )
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        let key = "part/dial";
        let mut history = History::default();
        history.drawers.insert(key.into(), "claude".into());
        history.parts.insert(
            key.into(),
            Reading {
                reviewer: Some("claude".into()),
                reviewed: Some(ThoughtId::mint()),
                snapshot: plan.snapshot(key).unwrap(),
                points: vec![],
            },
        );
        fs::write(
            root.0.join(DIR).join(FILE),
            serde_json::to_vec(&history).unwrap(),
        )
        .unwrap();
        let job = prepare(
            &root.0,
            &root.0.join("data"),
            ProjectId::mint(),
            key.into(),
            None,
            &AgentRoles::default(),
        )
        .unwrap()
        .unwrap();
        assert!(job.1.contains("Read the hour."));
        history.parts.get_mut(key).unwrap().reviewer = Some("codex".into());
        fs::write(
            root.0.join(DIR).join(FILE),
            serde_json::to_vec(&history).unwrap(),
        )
        .unwrap();
        assert!(
            prepare(
                &root.0,
                &root.0.join("data"),
                ProjectId::mint(),
                key.into(),
                None,
                &AgentRoles::default()
            )
            .unwrap()
            .is_none()
        );
        // “How far each part is”. A known outside drawer needs no agreement mark.
        history.drawers.clear();
        fs::write(
            root.0.join(DIR).join(FILE),
            serde_json::to_vec(&history).unwrap(),
        )
        .unwrap();
        let loaded = Plan::load(&root.0).unwrap();
        let facts = loaded.stage_facts(&[]);
        assert!(facts.parts[key].tested);
        assert!(!facts.parts[key].agreed);
        assert!(!facts.parts[key].agreed);
    }

    #[test]
    fn a_challenge_keeps_step_order_and_detects_a_redrawn_stroke_with_the_same_caption() {
        let root = Folder::new();
        let dir = root.0.join(DIR);
        for folder in ["flow", "board/pins"] {
            fs::create_dir_all(dir.join(folder)).unwrap();
        }
        let part = "part/clock";
        fs::write(
            dir.join("parts.md"),
            "## Clock\nKey: part/clock\n\nShow time.\n",
        )
        .unwrap();
        fs::write(dir.join("flow/clock.md"),
            "## Wind\nKey: flow/clock/wind\n\nWind the spring.\n\n## Check\nKey: flow/clock/check\n\nCheck the hands.\n").unwrap();
        fs::write(
            dir.join("decided.md"),
            "## Direction\nKey: decision/wind\nAt: flow/clock/wind\n\nWind clockwise.\n",
        )
        .unwrap();
        fs::write(
            dir.join("board/places.jsonl"),
            r#"{"key":"pin/dial","part":"part/clock","x":0,"y":0}"#,
        )
        .unwrap();
        let file = "board/pins/dial.json";
        let mut pin = serde_json::json!({"says":"Dial","body":{"kind":"drawing","width":100,"pad":{
            "drawing":BoardId::mint(),"part":part,"caption":"Clock hands","names":["Hour"],
            "colors":[],"strokes":[{"color":0,"points":[[12,34]]}],"version":1
        }}});
        fs::write(dir.join(file), pin.to_string()).unwrap();
        let project = ProjectId::mint();
        let challenge = || {
            prepare(
                &root.0,
                &root.0.join("data"),
                project,
                part.into(),
                None,
                &AgentRoles::default(),
            )
            .unwrap()
            .unwrap()
        };
        let (first, words) = challenge();
        assert!(words.find("Wind the spring.").unwrap() < words.find("Check the hands.").unwrap());
        assert_eq!(words.matches("Wind clockwise.").count(), 1);
        assert!(words.contains("Clock hands") && words.contains("Hour") && words.contains(file));
        assert!(!words.contains(r#""points""#));

        let mut history = History::default();
        history.parts.insert(
            part.into(),
            Reading {
                reviewer: Some(first.agent),
                reviewed: Some(first.id),
                snapshot: first.snapshot,
                points: vec![],
            },
        );
        fs::write(dir.join(FILE), serde_json::to_vec(&history).unwrap()).unwrap();
        pin["body"]["pad"]["strokes"][0]["points"][0][0] = 42.into();
        fs::write(dir.join(file), pin.to_string()).unwrap();
        let (second, delta) = challenge();
        assert!(delta.contains("Clock hands") && !delta.contains("Wind the spring."));
        let frozen = Path::new(&second.cwd).join(DIR).join(file);
        assert_eq!(fs::read_to_string(frozen).unwrap(), pin.to_string());
    }

    #[test]
    fn a_changed_connection_clears_only_its_two_tested_parts_on_a_large_board() {
        let root = Folder::new();
        let docs = (0..300)
            .map(|i| format!("## Dial {i}\nKey: part/dial-{i}\n\nRead the hour.\n"))
            .collect::<String>();
        fs::write(root.0.join(DIR).join("parts.md"), docs).unwrap();
        let mut plan = Plan::load(&root.0).unwrap();
        plan.seals.clone_from(&plan.hashes);
        for i in 1..300 {
            let key = format!("pin/edge-{i}");
            plan.board.items.insert(
                key.clone(),
                BoardItem {
                    key,
                    part: None,
                    x: 0,
                    y: 0,
                    by_person: None,
                    scope: None,
                    group: None,
                    title: None,
                    pin: Some(BoardPin {
                        author: None,
                        placed_by_person: None,
                        agent: None,
                        says: "reads".into(),
                        body: PinBody::Line {
                            from: format!("part/dial-{}", i - 1),
                            to: format!("part/dial-{i}"),
                            relation: Default::default(),
                        },
                        follows: None,
                    }),
                },
            );
        }
        let materials = plan.materials(|_| true, false).unwrap();
        let mut history = History::default();
        for (part, rows) in materials {
            history.drawers.insert(part.into(), "claude".into());
            history.parts.insert(
                part.into(),
                Reading {
                    reviewer: Some("codex".into()),
                    reviewed: Some(ThoughtId::mint()),
                    snapshot: rows.snapshot,
                    points: vec![],
                },
            );
        }
        plan.challenges = history;
        MATERIAL_PASSES.set(0);
        assert_eq!(plan.stage_facts(&[]).tested_parts, 300);
        assert_eq!(MATERIAL_PASSES.get(), 1);
        plan.board
            .items
            .get_mut("pin/edge-99")
            .unwrap()
            .pin
            .as_mut()
            .unwrap()
            .says = "stops".into();
        let facts = plan.stage_facts(&[]);
        assert_eq!(facts.tested_parts, 298);
        assert!(!facts.parts["part/dial-98"].tested && !facts.parts["part/dial-99"].tested);
    }
}

#[test]
fn a_challenge_change_counts_the_open_points_on_its_part() {
    let part = PlanItem {
        agreement: Agreement::Unagreed,
        last_run: None,
        element: PlanElement {
            author: None,
            key: "part/clock".into(),
            name: "Clock".into(),
            text: String::new(),
            pictures: vec![],
            body: ElementBody::Part,
        },
    };
    let mut history = History::default();
    for (n, expected) in [
        (0, "0 open challenges"),
        (1, "1 open challenge"),
        (2, "2 open challenges"),
    ] {
        let reading = history.parts.entry(part.element.key.clone()).or_default();
        if n > 0 {
            reading.points.push(ChallengePoint {
                resolved_by: None,
                id: PointId::mint(),
                run: ThoughtId::mint(),
                part: part.element.key.clone(),
                at: part.element.key.clone(),
                kind: ChallengeKind::Gap,
                words: "Which hour?".into(),
                agent: "fixture".into(),
                detail: None,
                resolution: ChallengeState::Open,
            });
        }
        let changes = history.changes(&History::default(), std::slice::from_ref(&part));
        assert_eq!(changes[0].sentence, format!("{expected} on Clock."));
    }
}

#[test]
fn a_corrected_challenge_refuses_the_stale_answer_and_can_reopen() {
    let id = PointId::mint();
    let old = ChallengeState::Answered {
        words: "Earlier".into(),
    };
    let mut reading = Reading {
        points: vec![ChallengePoint {
            resolved_by: None,
            id,
            run: ThoughtId::mint(),
            part: "part/a".into(),
            at: "part/a".into(),
            kind: ChallengeKind::Unclear,
            words: "How?".into(),
            agent: "codex".into(),
            detail: None,
            resolution: old.clone(),
        }],
        ..Default::default()
    };
    let changed = ChallengeState::Aside {
        reason: "Next release".into(),
    };
    correct_point(&mut reading, id, old.clone(), changed.clone()).unwrap();
    assert_eq!(
        correct_point(&mut reading, id, old, ChallengeState::Open)
            .unwrap_err()
            .code,
        Code::Conflict
    );
    assert_eq!(reading.points[0].resolution, changed);
    correct_point(&mut reading, id, changed, ChallengeState::Open).unwrap();
    assert_eq!(reading.points[0].resolution, ChallengeState::Open);
}
