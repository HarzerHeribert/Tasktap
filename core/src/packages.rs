//! “Packages, send-off and results”. The plan names the work. The local store
//! remembers which thought built it, the agreement it saw and its returned edits.
use crate::{
    calls::{self, Caller, Cx},
    effects,
    plan::{self, Plan},
    questions,
    serve::Core,
    store::{self, Tx},
};
use serde::{Deserialize, Serialize};
use std::path::Path;
use tasktap_proto::*;

#[derive(Clone, Serialize, Deserialize)]
pub(crate) struct Job {
    pub build: BuildPackage,
    pub element: PlanElement,
    baseline: Vec<PlanElement>,
    agreed: Option<PlanPicture>,
    snapshot: Option<String>,
    report: Option<BuildReport>,
    #[serde(default)]
    undone: Vec<ResultTurn>,
    #[serde(default, skip_serializing_if = "std::collections::BTreeSet::is_empty")]
    pub inherited: std::collections::BTreeSet<String>,
}
impl Job {
    pub(crate) fn part(&self) -> &str {
        match &self.element.body {
            ElementBody::Package { part, .. } => part,
            _ => unreachable!("a build is launched from a package"),
        }
    }
}

fn invalid(text: impl Into<String>) -> Error {
    Error::new(Code::Invalid, text)
}
fn conflict(text: impl Into<String>) -> Error {
    Error::new(Code::Conflict, text)
}
fn session(cx: &mut Cx) -> Result<Session, Error> {
    let Caller::Session(id) = cx.who else {
        return Err(Error::new(
            Code::Denied,
            "This command needs an agent session.",
        ));
    };
    questions::session(cx.core, id)
}

pub(crate) fn runs(tx: &Tx, project: ProjectId) -> store::Result<Vec<PackageRun>> {
    let mut runs = Vec::new();
    for id in tx.package_jobs(project)? {
        let (Some(job), Some(t)) = (tx.package_job(id)?, tx.thought(id)?) else {
            continue;
        };
        let state = match t.workdir.as_ref().map(|w| w.changes) {
            Some(Changes::Kept) => PackageState::Kept,
            Some(Changes::Discarded) => PackageState::Discarded,
            _ if t.phase == Phase::Failed && t.workdir.is_none() => PackageState::Discarded,
            _ if matches!(t.phase, Phase::Done | Phase::Failed) => PackageState::Returned,
            _ => PackageState::Building,
        };
        let result = tx.package_result_id(id)?;
        let followed_picture = if matches!(state, PackageState::Returned | PackageState::Kept)
            && job.agreed.is_some()
        {
            result
                .map(|id| returned(tx, id))
                .transpose()?
                .flatten()
                .map(|r| r.matches_picture != Some(false) && r.turned.is_empty())
        } else {
            None
        };
        runs.push(PackageRun {
            agent: Some(job.build.agent),
            used: tx.package_tokens(id)?,
            followed_picture,
            package: job.build.package,
            thought: id,
            picture_path: job.snapshot,
            result,
            state,
        });
    }
    Ok(runs)
}

pub(crate) fn activity(cx: &mut Cx, project: Option<ProjectId>) -> Result<PackageActivity, Error> {
    let project = plan::project(cx, project)?.id;
    effects::read(cx.core, |tx| {
        Ok(PackageActivity {
            choose_reviewer: crate::helper::choose_reviewer(tx)?,
            runs: runs(tx, project)?,
            checks: tx.package_checks(project)?,
            messages: tx.package_messages(project)?,
        })
    })
}

pub(crate) fn messages(
    cx: &mut Cx,
    request: ReadPackageMessages,
) -> Result<PackageMessagePage, Error> {
    let project = plan::project(cx, None)?;
    let page = effects::read(cx.core, |tx| tx.package_message_page(project.id, &request))?;
    if request.after.is_none()
        && page.messages.is_empty()
        && !Plan::load(Path::new(&project.folder))?
            .elements()
            .iter()
            .any(|e| e.key == request.package && matches!(e.body, ElementBody::Package { .. }))
    {
        return Err(invalid(
            "The message needs a package in this project. Run tasktap project read to find its key.",
        ));
    }
    Ok(page)
}

pub(crate) fn build(cx: &mut Cx, a: BuildPackage) -> Result<ThoughtId, Error> {
    launch(cx.core, a, Source::Typed, None)
}

fn launch(
    core: &mut Core,
    mut a: BuildPackage,
    source: Source,
    words: Option<&str>,
) -> Result<ThoughtId, Error> {
    let id = ThoughtId::try_from(a.attempt.uuid()).expect("attempts are v7");
    if let Some(job) = effects::read(core, |tx| tx.package_job(id))? {
        return if job.build.project_id == a.project_id && job.build.package == a.package {
            Ok(id)
        } else {
            Err(conflict("This build attempt belongs to another request."))
        };
    }
    let role = effects::read(core, crate::plan::challenge::roles)?.build;
    a.agent = crate::plan::challenge::identity(&role).into();
    a.local_model = crate::plan::challenge::model(core, &role)?.map(|(model, _)| model);
    let p = effects::read(core, |tx| tx.project(a.project_id))?
        .filter(|p| p.open && p.kind == ProjectKind::Folder)
        .ok_or_else(|| invalid(plan::NO_PROJECT))?;
    if !p.git {
        return Err(invalid(
            "Build needs a Git repository with a commit for the worker’s copy.",
        ));
    }
    let plan = Plan::load(Path::new(&p.folder))?;
    let items = plan.items();
    let item = items
        .iter()
        .find(|i| i.element.key == a.package)
        .ok_or_else(|| invalid("The package is missing from the plan."))?;
    let element = &item.element;
    let ElementBody::Package { part, package } = &element.body else {
        return Err(invalid("Build needs a package."));
    };
    if package.state != PackageState::Ready || item.agreement == Agreement::Changed {
        return Err(conflict(format!(
            "Mark {} ready before building.",
            element.name
        )));
    }
    let previous = effects::read(core, |tx| runs(tx, p.id))?;
    if previous
        .iter()
        .find(|r| r.package == a.package)
        .is_some_and(|r| matches!(r.state, PackageState::Building | PackageState::Returned))
    {
        return Err(conflict(format!(
            "{} already has a worker or a result to settle.",
            element.name
        )));
    }
    for key in &package.depends_on {
        let dependency = items.iter().find(|i| i.element.key == *key);
        let kept = dependency.is_some_and(|i| matches!(
            &i.element.body, ElementBody::Package { package, .. } if package.state == PackageState::Kept
        ));
        if !kept {
            return Err(conflict(format!(
                "{} waits for {}.",
                element.name,
                dependency.map_or(key, |i| &i.element.name)
            )));
        }
    }
    let parent = items.iter().find(|i| i.element.key == *part);
    let related = items.iter().filter(|i| {
        matches!(
            &i.element.body, ElementBody::Step { part: p } | ElementBody::State { part: p }
            | ElementBody::Look { at: Some(p), .. } if p == part
        )
    });
    let scope = std::iter::once(item).chain(parent).chain(related);
    if let Some(changed) = scope.clone().find(|i| i.agreement == Agreement::Changed) {
        return Err(conflict(format!(
            "Agree to {} again before building.",
            changed.element.name
        )));
    }
    let agreed = scope
        .filter(|i| i.agreement == Agreement::Agreed)
        .find_map(|i| i.element.pictures.last())
        .cloned();
    let task = words.map_or_else(|| format!("Build {}", element.name), str::to_owned);
    let mut brief = format!(
        "{task}\n\nPart: {}\nOutcome: {}",
        parent.map_or(part, |i| &i.element.name),
        element.text
    );
    for (field, lines) in [
        ("Left out", &package.not_handling),
        ("Already settled", &package.cleared_first),
        ("Reuse", &package.pieces_to_reuse),
    ] {
        if !lines.is_empty() {
            brief.push_str(&format!("\n{field}: {}", lines.join("\n")));
        }
    }
    let snapshot = agreed
        .as_ref()
        .map(|pic| plan.snapshot_picture(pic, &core.terminals.data().join("package-pictures")))
        .transpose()?;
    if let Some((pic, path)) = agreed.as_ref().zip(snapshot.as_ref()) {
        brief.push_str(&format!(
            "\nAgreed picture: {} — {}\nSaved copy: {path}",
            pic.file, pic.sentence
        ));
    }
    brief.push_str("\nBuild in this copy. Return Built, Learned, Changed from the plan and Waits. Submit plan edits and any undo with tasktap package report (JSON on stdin; see tasktap package --help). Keep applies the edits with the code. Report a disagreement under Waits. Use tasktap message --help for package messages.");
    let local_server = if a.local_model.is_some() {
        Some(
            effects::read(core, crate::own::connection)?
                .ok_or_else(|| invalid("The local model needs a server."))?
                .address,
        )
    } else {
        None
    };
    let capture = Capture {
        board_context: None,
        id,
        text: brief,
        agent: Some(a.agent.clone()),
        model: a.local_model.clone(),
        local_server,
        project_id: Some(p.id),
        source,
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
    let job = Job {
        element: element.clone(),
        baseline: plan.elements(),
        snapshot,
        agreed,
        report: None,
        undone: vec![],
        inherited: Default::default(),
        build: a,
    };
    calls::capture_job(core, capture, Some(&job))?;
    Ok(id)
}

/// The recorder and the Composer meet at capture. Only a whole, unique
/// package name can turn a person's words into the Build action.
pub(crate) fn spoken(core: &mut Core, c: &Capture) -> Option<Result<(), Error>> {
    let project = c.project_id.or(c.view)?;
    if c.session_id.is_some() || c.mode == Some(Mode::Note) {
        return None;
    }
    let words = c.text.trim().trim_end_matches(['.', '!']).to_lowercase();
    let name = words.strip_prefix("build ")?;
    let p = effects::read(core, |tx| tx.project(project)).ok()??;
    let plan = Plan::load(Path::new(&p.folder)).ok()?;
    let normalize = |s: &str| s.trim().strip_prefix("the ").unwrap_or(s.trim()).to_owned();
    let matches: Vec<_> = plan
        .elements()
        .into_iter()
        .filter(|e| {
            matches!(e.body, ElementBody::Package { .. })
                && normalize(&e.name.to_lowercase()) == normalize(name)
        })
        .collect();
    let e = match matches.as_slice() {
        [] => return None,
        [e] => e,
        _ => {
            return Some(Err(invalid(
                "Several packages have this name. Choose the package on its part.",
            )));
        }
    };
    let agent = c
        .agent
        .clone()
        .or_else(|| {
            effects::read(core, |tx| tx.pref(PrefKey::Agent))
                .ok()
                .flatten()
                .and_then(|p| match p.value {
                    PrefValue::Agent(a) => a,
                    _ => None,
                })
        })
        .or_else(|| core.seams.agent())
        .unwrap_or_else(|| crate::agents::all()[0].id().into());
    Some(
        launch(
            core,
            BuildPackage {
                project_id: project,
                package: e.key.clone(),
                agent,
                local_model: c.local_server.as_ref().and(c.model.clone()),
                attempt: AttemptId::try_from(c.id.uuid()).unwrap(),
            },
            c.source,
            Some(&c.text),
        )
        .map(drop),
    )
}

pub(crate) fn dispatch(cx: &mut Cx, a: DispatchPackage) -> Result<ThoughtId, Error> {
    let session = session(cx)?;
    let policy = crate::behaviour::read(cx.core.terminals.data())
        .map_err(|e| invalid(e.to_string()))?
        .send_off;
    match policy {
        SendOff::AgentsNever => {
            return Err(Error::new(
                Code::Denied,
                "Agents never send off work in Behaviour.",
            ));
        }
        SendOff::AgentsAskYou => {
            let request = send_request(&a);
            let q = effects::read(cx.core, |tx| {
                tx.question_by_request(&crate::state::ask_key(session.id, &request))
            })?;
            // A question asked by an older CLI named an agent. Honour it only
            // when it names the builder that will actually run.
            let role = effects::read(cx.core, crate::plan::challenge::roles)?.build;
            let legacy_prompt = (a.agent == crate::plan::challenge::identity(&role))
                .then(|| format!("Build {} with {}?", a.package, a.agent));
            if !q.is_some_and(|q| {
                (q.prompt == send_prompt(&a) || legacy_prompt.as_ref() == Some(&q.prompt))
                    && q.kind == QuestionKind::Confirm
                    && q.answer
                        .is_some_and(|a| a.device_id.is_some() && a.response == Response::Affirm)
            }) {
                return Err(Error::new(
                    Code::Denied,
                    "Ask the person before sending off this package.",
                ));
            }
        }
        SendOff::AgentsDecide => (),
    }
    launch(
        cx.core,
        BuildPackage {
            project_id: session.project_id,
            package: a.package,
            agent: a.agent,
            attempt: a.attempt,
            local_model: None,
        },
        Source::Typed,
        None,
    )
}
pub(crate) fn send_request(a: &DispatchPackage) -> String {
    format!("package-build-{}", a.attempt.uuid())
}
pub(crate) fn send_prompt(a: &DispatchPackage) -> String {
    format!("Build {} with the builder chosen in Settings?", a.package)
}

pub(crate) fn post(cx: &mut Cx, m: PostMessage) -> Result<(), Error> {
    let s = session(cx)?;
    plan::nonblank("message", &m.text)?;
    if json_len(&m.text) > MAX_TEXT {
        return Err(invalid("The package message is too long."));
    }
    let p = plan::project(cx, None)?;
    if !Plan::load(Path::new(&p.folder))?
        .elements()
        .iter()
        .any(|e| e.key == m.package && matches!(e.body, ElementBody::Package { .. }))
    {
        return Err(invalid("The message needs a package in this project."));
    }
    effects::write(cx.core, |tx| {
        tx.post_package_message(
            p.id,
            &PackageMessage {
                session: s.id,
                agent: s.agent.clone(),
                message: m,
            },
        )
        .map_err(effects::stored)?;
        tx.update_session(&s).map_err(effects::stored)
    })
}
pub(crate) fn report(cx: &mut Cx, report: BuildReport) -> Result<(), Error> {
    let s = session(cx)?;
    let id = s
        .thought_id
        .ok_or_else(|| invalid("This session has no package."))?;
    effects::write(cx.core, |tx| {
        let mut job = tx
            .package_job(id)
            .map_err(effects::stored)?
            .ok_or_else(|| invalid("This session has no package."))?;
        if !tx
            .thought(id)
            .map_err(effects::stored)?
            .is_some_and(|t| t.phase == Phase::Working && t.session_id == Some(s.id))
        {
            return Err(conflict("The build has already returned."));
        }
        if !report
            .built
            .iter()
            .chain(&report.waits)
            .any(|line| !line.trim().is_empty())
        {
            return Err(invalid(
                "Write at least one sentence under Built or Waits. See tasktap package report --help.",
            ));
        }
        job.report = Some(report);
        tx.update_package_job(id, &job).map_err(effects::stored)
    })
}

/// A final message also works for agents without a structured report.
fn sections(text: &str) -> BuildReport {
    let mut report = BuildReport::default();
    let mut section = "built";
    for line in text.lines().map(str::trim).filter(|s| !s.is_empty()) {
        let line = line.trim_start_matches('#').trim().trim_matches('*');
        let (heading, rest) = line.split_once(':').unwrap_or((line, ""));
        match heading.trim_matches('*').to_ascii_lowercase().as_str() {
            "built" => section = "built",
            "learned" => section = "learned",
            "changed from the plan" | "turned" => section = "turned",
            "waits" => section = "waits",
            _ => {
                push(&mut report, section, line);
                continue;
            }
        }
        if !rest.trim().is_empty() {
            push(&mut report, section, rest)
        }
    }
    report
}
fn push(r: &mut BuildReport, section: &str, line: &str) {
    let text = line.trim().trim_start_matches("- ").trim().to_owned();
    match section {
        "built" => r.built.push(text),
        "learned" => r.learned.push(text),
        "turned" => r.turned.push(ResultTurn { text, undo: None }),
        _ => r.waits.push(text),
    }
}

pub(crate) const PICTURE_DIFFERENCE: &str = "The result differs from what you showed:";

pub(crate) fn returned(tx: &Tx, id: ResultId) -> store::Result<Option<PackageResult>> {
    let Some(turn) = tx.turn_result(id)? else {
        return Ok(None);
    };
    let Some(job) = tx.package_job(turn.thought_id)? else {
        return Ok(None);
    };
    let body = tx.result_body(id)?.unwrap_or_default();
    let mut r = job.report.clone().unwrap_or_else(|| {
        if turn.kind == ResultKind::Failure {
            BuildReport {
                waits: vec![body.clone()],
                ..BuildReport::default()
            }
        } else {
            sections(&body)
        }
    });
    if let Some(line) = body.lines().find(|l| l.starts_with(PICTURE_DIFFERENCE)) {
        r.matches_picture = Some(false);
        if !r.waits.iter().any(|s| s == line) {
            r.waits.push(line.to_owned())
        }
    }
    let mut changes = r.plan_changes;
    let at = job.part().to_owned();
    for (i, turn) in r
        .turned
        .iter_mut()
        .enumerate()
        .filter(|(_, t)| t.undo.is_none())
    {
        let key = format!("decided/turn-{}-{i}", id.uuid());
        changes.push(PlanEdit::Write {
            after: None,
            element: PlanElement {
                key: key.clone(),
                name: job.element.name.clone(),
                text: turn.text.clone(),
                pictures: vec![],
                body: ElementBody::Decision {
                    at: Some(at.clone()),
                },
            },
        });
        turn.undo = Some(PlanEdit::Remove { at: key });
    }
    // Apply the person's reversals in the same transaction as the worker's edits.
    for turn in &job.undone {
        if let Some(edit) = &turn.undo {
            changes.push(edit.clone());
        }
    }
    r.turned.retain(|t| !job.undone.contains(t));
    let mut package = changes
        .iter()
        .rev()
        .find_map(|edit| match edit {
            PlanEdit::Write { element, .. } if element.key == job.element.key => {
                Some(element.clone())
            }
            _ => None,
        })
        .unwrap_or(job.element);
    if let ElementBody::Package { package, .. } = &mut package.body {
        package.kept_with_picture = job
            .agreed
            .as_ref()
            .map(|_| r.matches_picture != Some(false) && r.turned.is_empty());
        package.state = PackageState::Kept
    }
    changes.push(PlanEdit::Write {
        element: package,
        after: None,
    });
    Ok(Some(PackageResult {
        id,
        thought_id: turn.thought_id,
        project_id: job.build.project_id,
        package: job.build.package,
        built: r.built,
        learned: r.learned,
        turned: r.turned,
        waits: r.waits,
        matches_picture: job.agreed.as_ref().and(r.matches_picture),
        agreed: job.agreed,
        plan_changes: changes,
    }))
}
pub(crate) fn result(cx: &mut Cx, a: Ref<ResultId>) -> Result<PackageResult, Error> {
    effects::read(cx.core, |tx| returned(tx, a.id))?
        .ok_or_else(|| Error::new(Code::Gone, "This result has no package."))
}
pub(crate) fn undo(cx: &mut Cx, a: UndoPackageTurn) -> Result<(), Error> {
    effects::write(cx.core, |tx| {
        let r = returned(tx, a.result)
            .map_err(effects::stored)?
            .ok_or_else(|| invalid("The package result is missing."))?;
        let t = tx
            .thought(r.thought_id)
            .map_err(effects::stored)?
            .ok_or_else(|| invalid("The worker is missing."))?;
        if !matches!(t.phase, Phase::Done | Phase::Failed)
            || !t
                .workdir
                .as_ref()
                .is_some_and(|w| matches!(w.changes, Changes::Clean | Changes::Pending))
            || tx
                .settles(t.id)
                .map_err(effects::stored)?
                .iter()
                .any(|a| a.outcome.is_none())
        {
            return Err(conflict("The result is already settling or settled."));
        }
        let mut job = tx
            .package_job(t.id)
            .map_err(effects::stored)?
            .ok_or_else(|| invalid("The package is missing."))?;
        if job.undone.contains(&a.turn) {
            return Ok(());
        }
        if a.turn.undo.is_none() || !r.turned.contains(&a.turn) {
            return Err(invalid("Choose a turn in this result."));
        }
        job.undone.push(a.turn);
        tx.update_package_job(t.id, &job).map_err(effects::stored)?;
        tx.update_thought(&t).map_err(effects::stored)
    })
}
pub(crate) struct PlanChangeset {
    pub baseline: Vec<PlanElement>,
    pub edits: Vec<PlanEdit>,
    pub part: String,
    pub inherited: std::collections::BTreeSet<String>,
}
pub(crate) fn settlement(tx: &Tx, id: ThoughtId) -> store::Result<Option<PlanChangeset>> {
    let Some(job) = tx.package_job(id)? else {
        return Ok(None);
    };
    let result = tx
        .package_result_id(id)?
        .and_then(|r| returned(tx, r).transpose())
        .transpose()?;
    Ok(Some(PlanChangeset {
        part: job.part().to_owned(),
        inherited: job.inherited,
        baseline: job.baseline,
        edits: result.ok_or(store::Error::NotFound)?.plan_changes,
    }))
}

/// A store change can re-publish an old result when its thought changes.
/// Claim its review once so reopening the project never spends another call.
pub(crate) fn review_return(core: &mut Core, change: &Change) {
    for set in &change.sets {
        if let Set::Results(rows) = set {
            for r in rows.put.iter().filter(|r| r.rev == change.rev) {
                if let Ok(Some(job)) = effects::read(core, |tx| tx.package_job(r.thought_id)) {
                    let event = r.id.uuid().to_string();
                    crate::helper::check_package(
                        core,
                        FreshEyes {
                            project_id: job.build.project_id,
                            at: job.build.package,
                            result: Some(r.id),
                        },
                        event,
                    );
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_return_under_either_departure_heading_stays_undoable() {
        for heading in ["Changed from the plan", "Turned"] {
            let r = sections(&format!(
                "## Built\nA clock.\n## {heading}\n- A different dial.\n## Waits\nA colour."
            ));
            assert_eq!(r.built, ["A clock."]);
            assert_eq!(r.turned[0].text, "A different dial.");
            assert_eq!(r.waits, ["A colour."]);
        }
    }
}
