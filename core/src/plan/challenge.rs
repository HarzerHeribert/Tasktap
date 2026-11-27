//! “Challenge and roles”. The project keeps the points and the exact reading
//! that finished. A machine keeps the running session and its disposable copy.
use super::*;
use crate::{calls, calls::Cx, effects, serve::Core, store};
use serde::{Deserialize, Serialize};

type Snapshot = BTreeMap<String, String>;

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
    pub(crate) trial: Option<ProposalId>,
}
const FILE: &str = "challenges.json";
impl History {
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
                    sentence: format!("{open} open challenges on {}.", part.element.name),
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
            .map_err(files::read_err)
    }
    pub(super) fn accept(&mut self, element: &PlanElement, author: &ProposalAuthor) {
        if element.body == ElementBody::Part
            && let ProposalAuthor::Agent { agent } = author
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
fn parent(body: &ElementBody) -> Option<&str> {
    match body {
        ElementBody::Step { part }
        | ElementBody::State { part }
        | ElementBody::Package { part, .. } => Some(part),
        ElementBody::Question { at, .. } => Some(at),
        ElementBody::Look { at, .. } | ElementBody::Decision { at } => at.as_deref(),
        _ => None,
    }
}
impl Plan {
    /// The part and entries attached to it, in the order they appear in the plan.
    pub(super) fn part_blocks<'a>(&'a self, part: &'a str) -> impl Iterator<Item = &'a Block> {
        let parents: BTreeMap<_, _> = self
            .blocks()
            .filter_map(|b| Some((b.element.key.as_str(), parent(&b.element.body)?)))
            .collect();
        self.blocks().filter(move |b| {
            let mut at = b.element.key.as_str();
            let mut seen = HashSet::new();
            while seen.insert(at) {
                if at == part {
                    return true;
                }
                let Some(next) = parents.get(at) else { break };
                at = next;
            }
            false
        })
    }
    // Include the diagram and links that explain a part. A layout-only move
    // changes no review material. A removed entry gets a line in the delta.
    fn material(&self, part: &str) -> Result<BTreeMap<String, (String, String)>, Error> {
        if self.element(part)?.body != ElementBody::Part {
            return Err(invalid("Choose a part to challenge."));
        }
        let mut rows = BTreeMap::new();
        for block in self.part_blocks(part) {
            let key = &block.element.key;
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
            rows.insert(key.clone(), (hash, block.raw.clone()));
        }
        for item in self.board.items.values() {
            if item.part.as_deref() == Some(part)
                && let Some(pin) = &item.pin
            {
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
                let reading = if matches!(&pin.body, PinBody::Drawing { .. }) {
                    Self::pin_text(item)?
                } else {
                    words
                };
                rows.insert(item.key.clone(), (hash, reading));
            }
        }
        let mut links = Vec::new();
        for item in self.board.items.values() {
            if let Some(pin) = &item.pin
                && let PinBody::Line { from, to, .. } = &pin.body
                && (rows.contains_key(from) || rows.contains_key(to))
            {
                let words = serde_json::to_string(pin).map_err(files::read_err)?;
                links.push((
                    item.key.clone(),
                    (agreement::digest(words.as_bytes()), words),
                ));
            }
        }
        rows.extend(links);
        Ok(rows)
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
        for (key, hash) in &job.snapshot {
            if previous.get(key) == Some(hash) {
                continue;
            }
            if let Ok(element) = self.element(key) {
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
        Ok(self
            .material(part)?
            .into_iter()
            .map(|(k, (hash, _))| (k, hash))
            .collect())
    }
    pub(crate) fn stage_facts(&self, runs: &[PackageRun]) -> StageFacts {
        let mut facts = stages::facts(&self.items(), runs);
        for (part, review) in &self.challenges.parts {
            if let Some(stage) = facts.parts.get_mut(part) {
                stage.open_challenges = review
                    .points
                    .iter()
                    .filter(|p| p.resolution == ChallengeState::Open)
                    .count();
                stage.tested = stage.agreed
                    && stage.open_challenges == 0
                    && review.reviewed.is_some()
                    && self
                        .challenges
                        .drawers
                        .get(part)
                        .zip(review.reviewer.as_ref())
                        .is_some_and(|(drawer, reader)| drawer != reader && drawer != "external")
                    && self.snapshot(part).is_ok_and(|s| s == review.snapshot);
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
                    lines.push(format!(
                        "{part} — {} raised {} at {}: {} — {outcome}",
                        point.agent,
                        match point.kind {
                            ChallengeKind::Gap => "gap",
                            ChallengeKind::Assumption => "assumption",
                            ChallengeKind::Contradiction => "contradiction",
                            ChallengeKind::Unclear => "unclear",
                        },
                        point.at,
                        point.words
                    ));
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
        let mut rows = Vec::new();
        for point in &reading.points {
            let old = before.and_then(|r| r.points.iter().find(|p| p.id == point.id));
            if old == Some(point) {
                continue;
            }
            let (action, detail) = match &point.resolution {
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
        changed: snapshot != reading.snapshot,
        reviewed: reading.reviewed,
        reviewer: reading.reviewer,
        running: job.as_ref().map(|j| j.id),
        trial: job.and_then(|j| j.trial),
    })
}

fn point_mut(reading: &mut Reading, id: ProposalId) -> Result<&mut ChallengePoint, Error> {
    reading
        .points
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or_else(|| invalid("The challenge point is missing."))
}
fn resolve_point(
    reading: &mut Reading,
    id: ProposalId,
    state: ChallengeState,
) -> Result<(), Error> {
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
fn words(field: &str, s: &str) -> Result<String, Error> {
    let s = nonblank(field, s)?;
    if s.len() > MAX_LINE {
        return Err(invalid(format!("The {field} is too long.")));
    }
    Ok(s.into())
}

pub(crate) fn act(cx: &mut Cx, args: ActOnChallenge) -> Option<Control> {
    let p = match project(cx, Some(args.project_id)) {
        Ok(p) => p,
        Err(e) => return Some(call::ChallengeAct::reply(cx.id, Err(e))),
    };
    let root = PathBuf::from(p.folder);
    let part = args.part;
    let trial = match args.action {
        ChallengeAction::Start => None,
        ChallengeAction::Try { point } => Some(point),
        action => {
            return calls::off_thread::<call::ChallengeAct, _>(
                cx,
                move || {
                    locked(&root, |plan| {
                        plan.element(&part)?;
                        plan.update_review(&part, "you", |reading| match action {
                            ChallengeAction::Answer {
                                point,
                                words: answer,
                            } => resolve_point(
                                reading,
                                point,
                                ChallengeState::Answered {
                                    words: words("answer", &answer)?,
                                },
                            ),
                            ChallengeAction::Aside { point, reason } => resolve_point(
                                reading,
                                point,
                                ChallengeState::Aside {
                                    reason: words("reason", &reason)?,
                                },
                            ),
                            _ => unreachable!(),
                        })
                    })
                },
                move |core, result| {
                    result?;
                    core.plans.signal(p.id);
                    Ok(Empty {})
                },
            );
        }
    };
    let roles = match effects::read(cx.core, roles) {
        Ok(r) => r,
        Err(e) => return Some(call::ChallengeAct::reply(cx.id, Err(e))),
    };
    let role = roles.challenge.clone();
    let data = cx.core.terminals.data().to_owned();
    calls::off_thread::<call::ChallengeAct, _>(
        cx,
        move || prepare(&root, &data, p.id, part, trial, &roles),
        move |core, result| {
            let Some((job, prompt)) = result? else {
                return Ok(Empty {});
            };
            let started = start(core, &job, prompt, &role);
            if started.is_err() {
                dispose(core.terminals.data(), &job);
            }
            started.map(|()| Empty {})
        },
    )
}
fn prepare(
    root: &Path,
    data: &Path,
    project: ProjectId,
    part: String,
    trial: Option<ProposalId>,
    roles: &AgentRoles,
) -> Result<Option<(Job, String)>, Error> {
    let plan = Plan::load(root)?;
    let material = plan.material(&part)?;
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
            .iter()
            .filter(|(key, (hash, _))| reading.snapshot.get(*key) != Some(hash))
            .map(|(key, (_, line))| format!("{key}\n{line}"))
            .collect();
        lines.extend(
            reading
                .snapshot
                .keys()
                .filter(|k| !material.contains_key(*k))
                .map(|k| format!("Removed: {k}")),
        );
        if lines.is_empty() {
            return Ok(None);
        }
        let delta = lines.join("\n\n");
        format!(
            "Challenge {name}\n\nRead only these changed entries of {part}. Mark each specific gap, contradiction, assumption or unclear point with tasktap project challenge <kind> --at <key> --says \"sentence\". Use the part key for a removed entry. Finish with tasktap project challenge finish, including when nothing is open. Leave the project code alone.\n\n{delta}"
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
        snapshot: material
            .into_iter()
            .map(|(k, (hash, _))| (k, hash))
            .collect(),
        trial,
    };
    let result = (|| {
        if trial.is_some() {
            copy_project(root, &cwd, data)?;
        }
        if trial.is_none() {
            plan.copy_reading_assets(&job, &reading.snapshot, &cwd)?;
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
    let local = model(core, role)?;
    let capture = Capture {
        id: job.id,
        text: prompt,
        agent: Some(job.agent.clone()),
        project_id: Some(job.project),
        source: Source::Generated,
        model: local.as_ref().map(|p| p.0.clone()),
        local_server: local.map(|p| p.1),
        board_context: None,
        strokes: vec![],
        mode: None,
        session_id: None,
        card_id: None,
        current: None,
        view: None,
        auto: false,
        weight: None,
        taken: None,
    };
    calls::capture_with(core, capture, None, Some(job))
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
    let id = session
        .thought_id
        .ok_or_else(|| invalid("Report from the challenge session."))?;
    let job = effects::read(cx.core, |tx| {
        if !still_running(tx, id)? {
            return Ok(None);
        }
        tx.challenge_job(id)
    })?
    .filter(|j| j.agent == session.agent && j.project == session.project_id)
    .ok_or_else(|| invalid("Start a challenge with the Challenge tool."))?;
    let p = project(cx, None)?;
    locked(Path::new(&p.folder), |plan| {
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
                    },
                    None,
                ) => {
                    let line = words("challenge", &line)?;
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
                            id: ProposalId::mint(),
                            run: id,
                            part: job.part.clone(),
                            at,
                            kind,
                            words: line,
                            agent: job.agent.clone(),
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
        })
    })?;
    cx.core.plans.signal(p.id);
    Ok(Empty {})
}
