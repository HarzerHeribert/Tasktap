//! Device and session entry points for “The plan stays true”. A session's
//! token chooses the main project even when its process has changed directory.
use super::*;
use crate::{
    calls::{self, Caller, Cx},
    effects, questions,
};

fn project(cx: &mut Cx, named: Option<ProjectId>) -> Result<Project, Error> {
    let id = match cx.who {
        Caller::Session(t) => {
            let id = effects::read(cx.core, |tx| tx.terminal(t))?.and_then(|t| t.project_id);
            if named.is_some() && id != named {
                return Err(Error::new(
                    Code::Denied,
                    "A session can use only its own project.",
                ));
            }
            id
        }
        _ => named,
    }
    .ok_or_else(|| invalid(NO_PROJECT))?;
    effects::read(cx.core, |tx| tx.project(id))?
        .filter(|p| p.open && p.kind == ProjectKind::Folder)
        .ok_or_else(|| invalid(NO_PROJECT))
}
fn author(cx: &mut Cx) -> Result<ProposalAuthor, Error> {
    match cx.who {
        Caller::Session(t) => Ok(ProposalAuthor::Agent {
            agent: effects::read(cx.core, |tx| tx.terminal_session(t))?
                .map(|s| s.agent)
                .unwrap_or_else(|| "terminal".into()),
        }),
        _ => Ok(ProposalAuthor::Person),
    }
}
pub(crate) fn folder(cx: &mut Cx, _: Empty) -> Result<String, Error> {
    Ok(project(cx, None)?.folder)
}
pub(crate) fn read(cx: &mut Cx, args: ReadPlan) -> Option<Control> {
    let result = project(cx, args.project_id).and_then(|p| watch::read(cx, p, args));
    result.err().map(|e| call::PlanRead::reply(cx.id, Err(e)))
}

fn write<C: Call>(
    cx: &mut Cx,
    id: Option<ProjectId>,
    expected: Option<Rev>,
    op: impl FnOnce(Plan) -> Result<C::Result, Error> + Send + 'static,
) -> Option<Control>
where
    C::Result: Send + 'static,
{
    let p = match project(cx, id) {
        Ok(p) => p,
        Err(e) => return Some(C::reply(cx.id, Err(e))),
    };
    let root = PathBuf::from(p.folder);
    if let Err(e) = watch::open(cx.core, p.id, &root) {
        return Some(C::reply(cx.id, Err(e)));
    }
    calls::off_thread::<C, _>(
        cx,
        move || {
            locked(&root, |p| {
                p.check(expected)?;
                op(p)
            })
        },
        move |core, result| {
            core.plans.signal(p.id);
            result
        },
    )
}
fn revision(root: &Path) -> Result<Revision, Error> {
    Ok(Revision {
        rev: Plan::load(root)?.rev,
    })
}
pub(crate) fn change(cx: &mut Cx, args: EditPlan) -> Option<Control> {
    write::<call::PlanChange>(cx, args.project_id, args.if_rev, move |p| {
        p.apply(&args.edit)?;
        revision(&p.root)
    })
}
pub(crate) fn propose(cx: &mut Cx, args: EditPlan) -> Option<Control> {
    let who = author(cx);
    write::<call::PlanPropose>(cx, args.project_id, args.if_rev, move |p| {
        p.propose(args.edit, who?)
    })
}
pub(crate) fn agree(cx: &mut Cx, args: AgreeElement) -> Option<Control> {
    write::<call::PlanAgree>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |mut p| {
            p.seal(&args.at)?;
            revision(&p.root)
        },
    )
}
pub(crate) fn take(cx: &mut Cx, args: ReviewProposal) -> Option<Control> {
    write::<call::PlanTake>(cx, Some(args.project_id), Some(args.if_rev), move |p| {
        let proposal = p
            .proposals
            .iter()
            .find(|x| x.id == args.proposal)
            .ok_or_else(|| Error::new(Code::Gone, "The proposal is gone."))?;
        let (doc, key) = p.prepare(&proposal.edit)?;
        let file = p.document(&doc.file)?;
        let seals = p.document("agreements.json")?;
        let snapshots = [
            (&file, files::optional(&file)?),
            (&seals, files::optional(&seals)?),
        ];
        let path = p.document(&proposal_file(proposal.id))?;
        p.apply(&proposal.edit)?;
        let result = (|| {
            let mut after = Plan::load(&p.root)?;
            if !matches!(proposal.edit, PlanEdit::Remove { .. }) {
                after.seal(&key)?;
            }
            fs::remove_file(&path).map_err(files::write_err)
        })();
        if let Err(e) = result {
            for (path, old) in snapshots {
                match old {
                    Some(raw) => files::atomic(path, raw.as_bytes())?,
                    None if path.exists() => fs::remove_file(path).map_err(files::write_err)?,
                    None => (),
                }
            }
            return Err(e);
        }
        revision(&p.root)
    })
}
pub(crate) fn leave(cx: &mut Cx, args: ReviewProposal) -> Option<Control> {
    write::<call::PlanLeave>(cx, Some(args.project_id), Some(args.if_rev), move |p| {
        fs::remove_file(p.document(&proposal_file(args.proposal))?).map_err(files::write_err)?;
        revision(&p.root)
    })
}
pub(crate) fn settings(cx: &mut Cx, args: ProjectOptions) -> Result<ProjectSettings, Error> {
    let p = project(cx, Some(args.project_id))?;
    let old = effects::read(cx.core, |tx| tx.plan_settings(p.id))?;
    let Some(set) = args.set else { return Ok(old) };
    let root = Path::new(&p.folder);
    locked(root, |plan| {
        let apply = |set: &ProjectSettings| {
            plan.sync_block(set.agents_md)?;
            files::managed(
                root,
                ".tasktap/.gitignore",
                "# tasktap:project",
                "# /tasktap:project",
                (!set.plan_in_git).then(|| "/project/\n/.gitignore".into()),
            )
        };
        let result = apply(&set).and_then(|()| {
            effects::write(cx.core, |tx| {
                tx.put_plan_settings(p.id, &set).map_err(effects::stored)
            })
        });
        if result.is_err() {
            apply(&old)?;
        }
        result
    })?;
    watch::open(cx.core, p.id, root)?;
    cx.core.plans.signal(p.id);
    Ok(set)
}
pub(crate) fn picture(cx: &mut Cx, mut args: PlacePicture) -> Option<Control> {
    let prepared = (|| {
        picture_fields(&args.at, &args.sentence)?;
        let p = project(cx, args.project_id)?;
        let (who, by) = match cx.who {
            Caller::Session(t) => {
                if args.terminal.is_some_and(|named| named != t) {
                    return Err(Error::new(
                        Code::Denied,
                        "A session shows a picture beside its own terminal.",
                    ));
                }
                args.terminal = Some(t);
                (Some(author(cx)?), PreviewBy::Agent)
            }
            _ => (None, PreviewBy::Person),
        };
        let mut roots = vec![PathBuf::from(&p.folder)];
        if let Some(t) = args.terminal {
            let t = effects::read(cx.core, |tx| tx.terminal(t))?
                .filter(|t| t.project_id == Some(p.id))
                .ok_or_else(|| invalid("The terminal belongs to another project."))?;
            let copy = PathBuf::from(&t.cwd);
            if copy.starts_with(cx.core.terminals.data().join(crate::isolate::FOLDER)) {
                roots.push(copy);
            }
            args.cwd.get_or_insert(t.cwd);
        }
        let root = PathBuf::from(p.folder);
        watch::open(cx.core, p.id, &root)?;
        Ok((p.id, root, roots, who, by))
    })();
    let (id, root, roots, who, by) = match prepared {
        Ok(p) => p,
        Err(e) => return Some(call::PicturePlace::reply(cx.id, Err(e))),
    };
    let dest = root.clone();
    calls::off_thread::<call::PicturePlace, _>(
        cx,
        move || {
            locked(&root, |p| {
                let file = Path::new(args.cwd.as_deref().unwrap_or(&root.to_string_lossy()))
                    .join(&args.file);
                let source = file.canonicalize().map_err(|e| {
                    Error::new(
                        Code::Failed,
                        format!("Cannot read picture {}: {e}", args.file),
                    )
                })?;
                if !roots
                    .iter()
                    .filter_map(|p| p.canonicalize().ok())
                    .any(|r| source.starts_with(r))
                {
                    return Err(Error::new(
                        Code::Denied,
                        "The picture is outside this project and its worker's copy.",
                    ));
                }
                place(&p, &source, &args, who)
            })
        },
        move |core, result| {
            let placed = result?;
            core.plans.signal(id);
            if let Some(t) = placed.terminal {
                let path = dest.join(&placed.picture.file);
                let title = path
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned();
                calls::opened(
                    core,
                    t,
                    (
                        PreviewKind::File,
                        path.to_string_lossy().into_owned(),
                        title,
                    ),
                    by,
                )?;
            }
            Ok(placed)
        },
    )
}

pub(crate) fn ask(cx: &mut Cx, args: AskAt) -> Option<Control> {
    let result = (|| {
        let p = project(cx, args.project_id)?;
        let root = Path::new(&p.folder);
        watch::open(cx.core, p.id, root)?;
        let key = locked(root, |plan| {
            pin(
                &plan,
                args.at.clone(),
                args.prompt.clone(),
                args.answers.clone(),
            )
        })?;
        let kind = if args.answers.is_empty() {
            QuestionKind::Text
        } else {
            QuestionKind::Choice {
                choices: args.answers,
            }
        };
        let id: QuestionId = serde_json::from_value(key.trim_start_matches("open/").into())
            .map_err(files::read_err)?;
        let session = match cx.who {
            Caller::Session(t) => effects::read(cx.core, |tx| tx.terminal_session(t))?,
            _ => None,
        };
        let q = Question {
            id,
            rev: Rev::ZERO,
            thought_id: session.as_ref().and_then(|s| s.thought_id),
            session_id: session.as_ref().map(|s| s.id),
            turn: session.map(|s| s.turn),
            source: QuestionSource::Agent,
            kind,
            places: None,
            notes: None,
            prompt: args.prompt,
            detail: Some(args.at),
            reply_via: ReplyVia::Core,
            state: QuestionState::Open,
            answer: None,
            create: None,
            answers: None,
        };
        let opened = questions::plan_wait(cx, q);
        if let Err(e) = opened {
            locked(root, |p| p.apply(&PlanEdit::Remove { at: key }))?;
            return Err(e);
        }
        cx.core.plans.signal(p.id);
        Ok(())
    })();
    result.err().map(|e| call::PlanAsk::reply(cx.id, Err(e)))
}
