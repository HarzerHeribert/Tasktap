//! Device and session entry points for “The plan stays true”. A session's
//! token chooses the main project even when its process has changed directory.
use super::*;
use crate::{
    calls::{self, Caller, Cx},
    effects,
};

pub(crate) fn project(cx: &mut Cx, named: Option<ProjectId>) -> Result<Project, Error> {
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
pub(crate) fn author(cx: &mut Cx) -> Result<ProposalAuthor, Error> {
    match cx.who {
        Caller::Session(t) => Ok(ProposalAuthor::Agent {
            agent: effects::read(cx.core, |tx| tx.terminal_session(t))?
                .map(|s| s.agent)
                .unwrap_or_else(|| "terminal".into()),
        }),
        _ => Ok(ProposalAuthor::Person),
    }
}
fn pointer_place(plan: &Plan, place: &str) -> Result<String, Error> {
    let place = place.trim();
    if place.starts_with("pin/") || place.starts_with("board/") {
        return Ok(plan
            .board_place(place.strip_prefix("board/").unwrap_or(place))?
            .key
            .clone());
    }
    if matches!(
        place,
        "pad"
            | "look"
            | "registry"
            | "settings/tasks"
            | "settings/agents"
            | "settings/behaviour"
            | "settings/models"
            | "settings/projects"
            | "settings/voice"
            | "settings/appearance"
            | "settings/terminal"
            | "settings/about"
    ) {
        return Ok(place.into());
    }
    if let Some(p) = plan
        .proposals
        .iter()
        .find(|p| p.id.uuid().to_string() == place)
    {
        return Ok(p.id.uuid().to_string());
    }
    for p in &plan.proposals {
        if let PlanEdit::Picture { picture, .. } = &p.edit
            && picture.file == place
        {
            return Ok(p.id.uuid().to_string());
        }
    }
    for b in plan.blocks() {
        if b.element.pictures.iter().any(|p| p.file == place) {
            return Ok(format!("picture/{place}"));
        }
    }
    let elements = plan.elements();
    match resolve(&elements, place) {
        Ok(element) => Ok(element.key.clone()),
        Err(error) => {
            let mut pending = plan.proposals.iter().filter(|p| {
                matches!(&p.edit, PlanEdit::Write {element,..}
                if element.key == place || element.name.eq_ignore_ascii_case(place))
            });
            match (pending.next(), pending.next()) {
                (Some(p), None) => Ok(p.id.uuid().to_string()),
                _ => Err(error),
            }
        }
    }
}

pub(crate) fn point(cx: &mut Cx, mut pointer: ProjectPointer) -> Result<Empty, Error> {
    let mut session = crate::plan_runs::session(cx)?;
    if session.state != SessionState::Working || session.thought_id.is_none() {
        return Err(invalid("Point from a working task."));
    }
    pointer.says = nonblank("sentence", &pointer.says)?
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let p = project(cx, None)?;
    let plan = Plan::load_drafts(Path::new(&p.folder), Some(cx.core.terminals.data()))?;
    pointer.place = if pointer.place == "result" {
        format!(
            "result:{}",
            session
                .thought_id
                .ok_or_else(|| invalid("This session has no task result."))?
                .uuid()
        )
    } else {
        pointer_place(&plan, &pointer.place)?
    };
    session.pointer = Some(pointer);
    effects::write(cx.core, |tx| {
        tx.update_session(&session).map_err(effects::stored)
    })?;
    Ok(Empty {})
}

pub(crate) fn follow(cx: &mut Cx, args: FollowPointer) -> Result<Empty, Error> {
    effects::write(cx.core, |tx| {
        if let Some(mut s) = tx.session(args.session).map_err(effects::stored)?
            && s.pointer.as_ref() == Some(&args.pointer)
        {
            s.pointer = None;
            tx.update_session(&s).map_err(effects::stored)?;
        }
        Ok(())
    })?;
    Ok(Empty {})
}

pub(crate) fn folder(cx: &mut Cx, _: Empty) -> Result<String, Error> {
    Ok(project(cx, None)?.folder)
}
pub(crate) fn read(cx: &mut Cx, args: ReadPlan) -> Option<Control> {
    let result = project(cx, args.project_id).and_then(|p| watch::read(cx, p, args));
    result.err().map(|e| call::PlanRead::reply(cx.id, Err(e)))
}

fn write<C: Call, T: Send + 'static>(
    cx: &mut Cx,
    id: Option<ProjectId>,
    expected: Option<Rev>,
    op: impl FnOnce(&Plan) -> Result<T, Error> + Send + 'static,
    reply: fn(T, Rev) -> C::Result,
) -> Option<Control>
where
    C::Result: 'static,
{
    let p = match project(cx, id) {
        Ok(p) => p,
        Err(e) => return Some(C::reply(cx.id, Err(e))),
    };
    let root = PathBuf::from(p.folder);
    if let Err(e) = watch::open(cx.core, p.id, &root) {
        return Some(C::reply(cx.id, Err(e)));
    }
    let options = cx.core.plans.options(p.id);
    let data = cx.core.terminals.data().to_owned();
    calls::off_thread::<C, _>(
        cx,
        move || {
            locked_drafts(&root, Some(&data), |before| {
                before.check(expected)?;
                let result = op(&before)?;
                let after = Plan::load_under_lock(&before.root, Some(&data))?;
                let settings = after.sync_settings(&options.borrow());
                Ok((result, before, after, settings))
            })
        },
        move |core, result| {
            let (value, before, after, settings) = result?;
            watch::written(core, p.id, &before, &after);
            settings.map_err(|mut e| {
                e.message = format!("The plan was saved. {} Reapply Project settings after correcting the project file.", e.message);
                e
            })?;
            Ok(reply(value, after.rev))
        },
    )
}
fn revision(_: (), rev: Rev) -> Revision {
    Revision { rev }
}
pub(crate) fn revise(cx: &mut Cx, args: ReviseChallenge) -> Option<Control> {
    write::<call::ChallengeRevise, _>(
        cx,
        Some(args.project_id),
        None,
        move |p| challenge::revise_point(p, args),
        revision,
    )
}

pub(crate) fn restore(cx: &mut Cx, args: RestoreLine) -> Option<Control> {
    write::<call::PlanRestore, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.restore_vision(&args),
        revision,
    )
}

fn receipt(mut value: WriteReceipt, rev: Rev) -> WriteReceipt {
    value.rev = rev;
    value
}
pub(crate) fn write_element(cx: &mut Cx, args: EditPlan) -> Option<Control> {
    let who = author(cx);
    let data = cx.core.terminals.data().to_owned();
    write::<call::PlanWrite, _>(
        cx,
        args.project_id,
        args.if_rev,
        move |p| {
            let who = who?;
            let value = p.authored(&args.edit, &who)?;
            if who == PlanAuthor::Person
                && matches!(&args.edit,PlanEdit::Write {element,..} if matches!(element.body,ElementBody::Vision|ElementBody::Purpose))
            {
                Plan::load_under_lock(&p.root, Some(&data))?.bind_vision_revision(&value.at)?;
            }
            Ok(value)
        },
        receipt,
    )
}
pub(crate) fn write_board(cx: &mut Cx, args: EditBoard) -> Option<Control> {
    let who = author(cx);
    write::<call::BoardWrite, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.write_board(args, &who?),
        receipt,
    )
}
pub(crate) fn take_back(cx: &mut Cx, args: TakeBackWrite) -> Option<Control> {
    let who = author(cx);
    write::<call::PlanTakeBack, _>(
        cx,
        args.project_id,
        None,
        move |p| p.take_back(&args.record, &who?),
        receipt,
    )
}
pub(crate) fn mark(cx: &mut Cx, args: MarkAgreement) -> Option<Control> {
    let who = author(cx);
    write::<call::PlanMarkAgreement, _>(
        cx,
        args.project_id,
        Some(args.if_rev),
        move |p| p.mark(&args.at, args.agreed, &who?),
        revision,
    )
}

pub(crate) fn change(cx: &mut Cx, args: EditPlan) -> Option<Control> {
    let data = cx.core.terminals.data().to_owned();
    write::<call::PlanChange, _>(
        cx,
        args.project_id,
        args.if_rev,
        move |p| {
            let key = p.apply_by(&args.edit, "you", true)?;
            if matches!(&args.edit, PlanEdit::Write {element,..} if matches!(element.body, ElementBody::Vision | ElementBody::Purpose))
            {
                // Bind the receipt to the revision about to be returned while the same
                // write lock is held. A crash here cannot return an unbound revision.
                let after = Plan::load_under_lock(&p.root, Some(&data))?;
                after.bind_vision_revision(&key)?;
            }
            Ok(())
        },
        revision,
    )
}
pub(crate) fn propose(cx: &mut Cx, args: EditPlan) -> Option<Control> {
    let who = author(cx);
    write::<call::PlanPropose, _>(
        cx,
        args.project_id,
        args.if_rev,
        move |p| p.propose(args.edit, who?),
        |id, _| id,
    )
}
pub(crate) fn amend(cx: &mut Cx, args: AmendProposal) -> Option<Control> {
    write::<call::PlanAmend, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.amend_proposal(args.proposal, args.name, args.text),
        revision,
    )
}

pub(crate) fn write_draft(cx: &mut Cx, args: WriteDraft) -> Option<Control> {
    write::<call::PlanWriteDraft, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| {
            if p.blocks().next().is_some() || !p.proposals.is_empty() {
                return Err(conflict());
            }
            let mut elements = vec![PlanElement {
                author: Some(PlanAuthor::Helper),
                key: "purpose".into(),
                name: "Purpose".into(),
                text: nonblank("purpose", &args.draft.purpose)?.into(),
                body: ElementBody::Purpose,
                pictures: vec![],
            }];
            if let Some(vision) = args.draft.vision {
                for (slug, name, text) in [
                    ("for-whom", "For whom", vision.for_whom),
                    ("done-when", "Done when", vision.done_when),
                    ("left-out", "Left out", vision.left_out),
                ] {
                    elements.push(PlanElement {
                        author: Some(PlanAuthor::Helper),
                        key: format!("vision/{slug}"),
                        name: name.into(),
                        text: nonblank(name, &text)?.into(),
                        body: ElementBody::Vision,
                        pictures: vec![],
                    });
                }
            }
            for part in args.draft.parts {
                let key = new_key("part", &part.name, &elements, &[]);
                elements.push(PlanElement {
                    author: Some(PlanAuthor::Helper),
                    key,
                    name: part.name,
                    text: part.text,
                    body: ElementBody::Part,
                    pictures: vec![],
                });
            }
            let mut transfer = transfer::Transfer::new(p.docs.clone(), &[]);
            for element in elements {
                let edit = PlanEdit::Write {
                    element: element.clone(),
                    after: None,
                };
                transfer.write(p, &edit, &element, None)?;
            }
            let (docs, _) = transfer.finish();
            let mut writes = p.replacements(&docs)?;
            p.promote_record(&mut writes)?;
            p.commit_written(
                writes,
                record::line("helper", "Vision", "wrote", "Project draft", "purpose"),
            )?;
            Ok(())
        },
        revision,
    )
}

pub(crate) fn draft(cx: &mut Cx, args: ProposeDraft) -> Option<Control> {
    write::<call::PlanDraft, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| {
            if p.blocks().next().is_some() || !p.proposals.is_empty() {
                return Err(conflict());
            }
            let mut elements = vec![PlanElement {
                author: None,
                key: "purpose".into(),
                name: "Purpose".into(),
                text: nonblank("purpose", &args.draft.purpose)?.into(),
                body: ElementBody::Purpose,
                pictures: vec![],
            }];
            if let Some(vision) = args.draft.vision {
                for (slug, name, text) in [
                    ("for-whom", "For whom", vision.for_whom),
                    ("done-when", "Done when", vision.done_when),
                    ("left-out", "Left out", vision.left_out),
                ] {
                    elements.push(PlanElement {
                        author: None,
                        key: format!("vision/{slug}"),
                        name: name.into(),
                        text: nonblank(name, &text)?.into(),
                        body: ElementBody::Vision,
                        pictures: vec![],
                    });
                }
            }
            for part in args.draft.parts {
                let key = new_key("part", &part.name, &elements, &[]);
                elements.push(PlanElement {
                    author: None,
                    key,
                    name: part.name,
                    text: part.text,
                    body: ElementBody::Part,
                    pictures: vec![],
                });
            }
            let mut rows = Vec::new();
            let writes = elements
                .into_iter()
                .map(|element| {
                    let proposal = PlanProposal {
                        id: ProposalId::mint(),
                        author: ProposalAuthor::Helper,
                        edit: PlanEdit::Write {
                            element,
                            after: None,
                        },
                    };
                    rows.push(p.proposal_line(&proposal, "helper", "proposed")?);
                    p.proposal_write(&proposal, None)
                })
                .collect::<Result<Vec<_>, _>>()?;
            p.record_changes(writes, rows)
        },
        revision,
    )
}

pub(crate) fn agree(cx: &mut Cx, args: AgreeElement) -> Option<Control> {
    write::<call::PlanAgree, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.seal(&args.at),
        revision,
    )
}
pub(crate) fn take_draft(cx: &mut Cx, args: TakeDraft) -> Option<Control> {
    write::<call::PlanTakeDraft, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.accept_draft(args.vision_only == Some(true)),
        revision,
    )
}
pub(crate) fn take(cx: &mut Cx, args: ReviewProposal) -> Option<Control> {
    write::<call::PlanTake, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| {
            let proposal = p.proposal(args.proposal)?;
            p.take(proposal, args.view, args.board_pin.as_deref())
        },
        revision,
    )
}
pub(crate) fn leave(cx: &mut Cx, args: ReviewProposal) -> Option<Control> {
    write::<call::PlanLeave, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| p.leave_proposal(args.proposal),
        revision,
    )
}
pub(crate) fn settings(cx: &mut Cx, args: ProjectOptions) -> Result<ProjectSettings, Error> {
    let p = project(cx, Some(args.project_id))?;
    let old = effects::read(cx.core, |tx| tx.plan_settings(p.id))?;
    let Some(set) = args.set else { return Ok(old) };
    let root = Path::new(&p.folder);
    watch::open(cx.core, p.id, root)?;
    locked(root, |plan| {
        let apply = |set: &ProjectSettings| plan.sync_settings(set);
        let result = apply(&set).and_then(|()| {
            effects::write(cx.core, |tx| {
                tx.put_plan_settings(p.id, &set).map_err(effects::stored)
            })
        });
        if result.is_err() {
            apply(&old)?;
        } else {
            cx.core.plans.set_options(p.id, set.clone());
        }
        result
    })?;
    cx.core.plans.signal(p.id);
    Ok(set)
}
/// “The picture panel”: the editable pad lives with the project. Compare its own version
/// so a late write from a closing window cannot replace ink drawn in the new window.
pub(crate) fn pad(cx: &mut Cx, args: EditPad) -> Result<Option<ScratchPad>, Error> {
    let project = project(cx, Some(args.project_id))?;
    let root = Path::new(&project.folder);
    let path = files::path(root, &format!("{DIR}/scratch/pad.json"))?;
    let read = || -> Result<Option<ScratchPad>, Error> {
        files::optional(&path)?
            .map(|s| serde_json::from_str(&s).map_err(files::read_err))
            .transpose()
    };
    let Some(mut next) = args.set else {
        return read();
    };
    locked(root, |p| {
        if next.version != read()?.map_or(0, |pad| pad.version) {
            return Err(conflict());
        }
        next.version = next.version.checked_add(1).ok_or_else(conflict)?;
        let row = record::line(
            "you",
            "Pen",
            "edited",
            if next.caption.is_empty() {
                "the drawing"
            } else {
                &next.caption
            },
            "pad",
        );
        p.record_changes(
            vec![files::Replacement {
                before: files::optional(&path)?,
                path: path.clone(),
                after: Some(serde_json::to_string(&next).map_err(files::write_err)?),
            }],
            vec![row],
        )?;
        Ok(Some(next))
    })
}

/// “The picture panel”: a person's strokes and their sentence become one
/// plan edit. The window can name an element, never an output directory.
pub(crate) fn draw(cx: &mut Cx, args: DrawPicture) -> Option<Control> {
    write::<call::PictureDraw, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| {
            picture_fields(&args.at, &args.sentence)?;
            p.element(&args.at)?;
            if !args.svg.starts_with("<svg ") || !args.svg.trim_end().ends_with("</svg>") {
                return Err(invalid("The scratch needs an SVG drawing."));
            }
            let hash = agreement::digest(args.svg.as_bytes());
            let name = format!("scratch-{}.svg", args.drawing.uuid());
            let file = format!("{DIR}/scratch/{hash}/{name}");
            let picture = PlanPicture {
                view: None,
                file,
                sentence: args.sentence.trim().into(),
            };
            let path = files::path(&p.root, &picture.file)?;
            let new = !path.exists();
            if new {
                files::atomic(&path, args.svg.as_bytes())?;
            }
            let edit = PlanEdit::Picture {
                at: args.at,
                picture: picture.clone(),
            };
            if let Err(e) = p.apply(&edit) {
                if new {
                    let _ = fs::remove_file(&path);
                }
                return Err(e);
            }
            Ok(picture)
        },
        |picture, _| picture,
    )
}

pub(crate) fn picture(cx: &mut Cx, args: PlacePicture) -> Option<Control> {
    picture_call::<call::PicturePlace>(cx, args, |written| PlacedPicture {
        at: written.write.at,
        terminal: written.terminal,
        picture: written.picture,
        proposal: None,
    })
}
pub(crate) fn write_picture_call(cx: &mut Cx, args: PlacePicture) -> Option<Control> {
    picture_call::<call::PictureWrite>(cx, args, |w| w)
}
fn picture_call<C: Call>(
    cx: &mut Cx,
    mut args: PlacePicture,
    reply: fn(WrittenPicture) -> C::Result,
) -> Option<Control>
where
    C::Result: 'static,
{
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
        let session = if let (PreviewBy::Agent, Some(t)) = (by, args.terminal) {
            effects::read(cx.core, |tx| tx.terminal_session(t))?.map(|s| (s.id, s.turn))
        } else {
            None
        };
        Ok((p.id, root, roots, who, by, session))
    })();
    let (id, root, roots, who, by, session) = match prepared {
        Ok(p) => p,
        Err(e) => return Some(C::reply(cx.id, Err(e))),
    };
    let dest = root.clone();
    calls::off_thread::<C, _>(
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
                let written =
                    write_picture(&p, &source, &args, &who.unwrap_or(PlanAuthor::Person))?;
                let after = Plan::load_under_lock(&root, None)?;
                Ok((written, p, after, source))
            })
        },
        move |core, result| {
            let (mut written, before, after, source) = result?;
            written.write.rev = after.rev;
            let placed = PlacedPicture {
                at: written.write.at.clone(),
                picture: written.picture.clone(),
                terminal: written.terminal,
                proposal: None,
            };
            watch::written(core, id, &before, &after);
            if let Some(t) = placed.terminal {
                if let Some((id, turn)) = session
                    && effects::read(core, |tx| tx.terminal_session(t))?
                        .is_some_and(|s| s.id == id && s.turn == turn)
                    && let Some(Some(hash)) = after.assets.get(&placed.picture.file)
                {
                    crate::plan_runs::shown(core, id, &source, hash.clone());
                }
                show_panel(core, &dest, t, by, &placed)?;
            }
            Ok(reply(written))
        },
    )
}

/// “The picture panel”: a completed tool may have posted from a shell without
/// Tasktap's session environment. The hook carries only the public proposal ID.
/// Look up the picture inside this terminal's project, even if tool output was forged.
pub(crate) fn posted(cx: &mut Cx, args: Ref<ProposalId>) -> Option<Control> {
    let Caller::Session(terminal) = cx.who else {
        return Some(call::PicturePosted::reply(cx.id, Err(invalid(NO_PROJECT))));
    };
    let project = match project(cx, None) {
        Ok(project) => project,
        Err(e) => return Some(call::PicturePosted::reply(cx.id, Err(e))),
    };
    let root = PathBuf::from(project.folder);
    let dest = root.clone();
    calls::off_thread::<call::PicturePosted, _>(
        cx,
        move || {
            let plan = Plan::load(&root)?;
            let proposal = plan
                .proposals
                .iter()
                .find(|p| p.id == args.id)
                .ok_or_else(|| invalid("The picture proposal is no longer here."))?;
            let PlanEdit::Picture { at, picture } = &proposal.edit else {
                return Err(invalid("The proposal has no picture."));
            };
            if !matches!(&proposal.author, ProposalAuthor::Agent {agent} if agent == "external")
                || !Path::new(&picture.file).starts_with(Path::new(DIR).join("scratch"))
                || !files::path(&root, &picture.file)?.is_file()
            {
                return Err(invalid("The proposed picture is unavailable."));
            }
            Ok(PlacedPicture {
                at: at.clone(),
                picture: picture.clone(),
                terminal: Some(terminal),
                proposal: Some(args.id),
            })
        },
        move |core, placed| show_panel(core, &dest, terminal, PreviewBy::Agent, &placed?),
    )
}

pub(crate) fn present(cx: &mut Cx, args: PictureReference) -> Result<(), Error> {
    let Caller::Session(t) = cx.who else {
        return Err(invalid(NO_PROJECT));
    };
    let p = project(cx, None)?;
    let root = Path::new(&p.folder);
    let plan = Plan::load(root)?;
    let picture = plan
        .element(&args.at)?
        .pictures
        .iter()
        .find(|pic| pic.file == args.file)
        .ok_or_else(|| Error::new(Code::Gone, "The picture is no longer at this place."))?;
    if !files::path(root, &args.file)?.is_file() {
        return Err(missing(&args.file));
    }
    show_panel(
        cx.core,
        root,
        t,
        PreviewBy::Agent,
        &PlacedPicture {
            at: args.at,
            picture: picture.clone(),
            terminal: Some(t),
            proposal: None,
        },
    )
}
fn show_panel(
    core: &mut crate::serve::Core,
    root: &Path,
    t: TerminalId,
    by: PreviewBy,
    placed: &PlacedPicture,
) -> Result<(), Error> {
    let path = root.join(&placed.picture.file);
    let title = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    // “The picture panel” shows one placement per terminal. Reuse
    // its tab so a long review never runs out of ordinary previews.
    let scratch = root.join(DIR).join("scratch");
    let now = core.seams.now();
    effects::write(core, |tx| {
        let panel = tx
            .previews_of(t)
            .map_err(effects::stored)?
            .into_iter()
            .find(|p| Path::new(&p.target).starts_with(&scratch));
        let id = match panel {
            Some(p) => p.id,
            None => crate::state::fresh(now).map_err(effects::stored)?,
        };
        tx.put_picture_panel(
            &Preview {
                id,
                rev: Rev::ZERO,
                terminal_id: t,
                kind: PreviewKind::File,
                target: path.to_string_lossy().into_owned(),
                title,
                by,
            },
            placed,
        )
        .map_err(effects::stored)
    })
}

pub(crate) fn ask(cx: &mut Cx, _: AskAt) -> Option<Control> {
    Some(call::PlanAsk::reply(
        cx.id,
        Err(invalid("Write a question with tasktap project question.")),
    ))
}

pub(crate) fn board_history(cx: &mut Cx, args: BoardHistory) -> Option<Control> {
    write::<call::BoardHistory, _>(
        cx,
        Some(args.project_id),
        None,
        move |p| p.reverse_board(args),
        |action_id, rev| BoardRevision { rev, action_id },
    )
}
pub(crate) fn edit_board(cx: &mut Cx, args: EditBoard) -> Option<Control> {
    write::<call::BoardEdit, _>(
        cx,
        Some(args.project_id),
        Some(args.if_rev),
        move |p| {
            p.edit_board_plan(
                args.action,
                args.put,
                args.remove,
                args.plan.unwrap_or_default(),
                args.restore_order.as_deref().unwrap_or_default(),
            )
        },
        |action_id, rev| BoardRevision { rev, action_id },
    )
}
pub(crate) fn join(cx: &mut Cx, args: JoinBoard) -> Option<Control> {
    let who = author(cx);
    write::<call::BoardJoin, _>(
        cx,
        None,
        Some(args.if_rev),
        move |p| p.join(args, who?),
        |key, _| key,
    )
}
pub(crate) fn pin_at(cx: &mut Cx, args: PinAt) -> Option<Control> {
    let who = author(cx);
    write::<call::BoardPinAt, _>(
        cx,
        None,
        Some(args.if_rev),
        move |p| p.pin_at(args, who?),
        |key, _| key,
    )
}
// “Hands on the board”. Copy the original bytes of a project asset, even when
// the preview reads only its opening lines or cannot display its file type.
pub(crate) fn read_board_file(cx: &mut Cx, args: ReadBoardFile) -> Result<BoardFileBytes, Error> {
    use std::io::{Read, Seek, SeekFrom};
    let project = project(cx, Some(args.project_id))?;
    let path = files::path(Path::new(&project.folder), &args.file)?;
    if !fs::metadata(&path).map_err(files::read_err)?.is_file() {
        return Err(invalid("The board can only copy files."));
    }
    let mut file = fs::File::open(path).map_err(files::read_err)?;
    let meta = file.metadata().map_err(files::read_err)?;
    let stamp = crate::files::stamp(&meta);
    if !meta.is_file() || args.offset > meta.len() || args.stamp.is_some_and(|s| s != stamp) {
        return Err(conflict());
    }
    file.seek(SeekFrom::Start(args.offset))
        .map_err(files::read_err)?;
    let mut bytes = vec![0; (meta.len() - args.offset).min(96 * 1024) as usize];
    file.read_exact(&mut bytes).map_err(files::read_err)?;
    if crate::files::stamp(&file.metadata().map_err(files::read_err)?) != stamp {
        return Err(conflict());
    }
    Ok(BoardFileBytes {
        bytes,
        size: meta.len(),
        stamp,
    })
}

// Images travel in bounded frames. Only the completed image enters the project.
pub(crate) fn upload_board_file(cx: &mut Cx, args: BoardUpload) -> Result<String, Error> {
    use std::io::Write;
    let project = project(cx, Some(args.project_id))?;
    let directory = cx.core.terminals.data().join("board-uploads");
    fs::create_dir_all(&directory).map_err(files::write_err)?;
    let path = directory.join(format!("{}-{}", project.id.uuid(), args.id.uuid()));
    // An empty final chunk cancels an interrupted transfer in the device cache.
    if args.last && args.bytes.is_empty() && args.asset_name.is_none() {
        return match fs::remove_file(path) {
            Ok(()) => Ok(String::new()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
            Err(e) => Err(files::write_err(e)),
        };
    }
    let mut options = fs::OpenOptions::new();
    options.append(true).create_new(args.offset == 0);
    let mut file = options.open(&path).map_err(files::write_err)?;
    if file.metadata().map_err(files::read_err)?.len() != u64::from(args.offset) {
        return Err(conflict());
    }
    file.write_all(&args.bytes).map_err(files::write_err)?;
    if !args.last {
        return Ok(String::new());
    }
    drop(file);
    let project_root = fs::canonicalize(&project.folder).map_err(files::read_err)?;
    let private = first_drafts(
        &crate::terminal::folder(project_root),
        cx.core.terminals.data(),
    )?
    .join("uploads");
    let root = private.as_path();
    let result = match args.asset_name {
        Some(name) => board::keep_plan_asset(root, &path, &name),
        None => board::keep_image(root, &path, &args.extension),
    };
    let _ = fs::remove_file(path);
    result
}
