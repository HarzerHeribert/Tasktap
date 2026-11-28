//! One request and successful reply per contract call. Keep the exact frames
//! usable by another package as a stand-in (“Working in parallel”).

use super::{answer, id, rev, round_trip, time};
use std::fmt::Debug;
use std::path::Path;
use tasktap_proto::*;

fn example<C: Call>(args: C::Args, result: C::Result, seen: &mut Vec<Name>)
where
    C::Args: PartialEq + Debug,
    C::Result: PartialEq + Debug + Clone,
{
    let name = C::NAME.as_str();
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("samples");
    for (side, frame) in [
        ("call", C::request(CallId(1), &args)),
        ("reply", C::reply(CallId(1), Ok(result.clone()))),
    ] {
        let path = dir.join(format!("{side}-{name}.json"));
        let bytes = super::encoded(&Frame::Control(frame));
        let sample = [&bytes[HEADER..], b"\n"].concat();
        if std::env::var_os("BLESS").is_some() && !path.exists() {
            std::fs::write(&path, &sample).unwrap();
        }
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            String::from_utf8(sample).unwrap(),
            "{}",
            path.display()
        );
    }
    round_trip::<C>(args, result, seen);
}

pub fn calls(seen: &mut Vec<Name>) {
    example::<call::PlanStart>(
        Ref { id: id(1) },
        FolderStart {
            readme: Some("README.md".into()),
            sources: 2,
            folders: vec!["core".into()],
        },
        seen,
    );
    example::<call::PlanFolder>(Empty {}, "/project".into(), seen);
    let project = id(2);
    example::<call::SessionPlanHook>(
        PlanHook::Tool {
            cwd: None,
            writes: vec!["src/main.rs".into()],
        },
        PlanHookAnswer::default(),
        seen,
    );
    let part = "part/project-surface";
    let picture = PlanPicture {
        view: None,
        file: ".tasktap/project/scratch/agreement.svg".into(),
        sentence: "The agent draws, the person points and both work from the agreed picture."
            .into(),
    };
    let step = PlanElement {
        author: None,
        key: "flow/project-surface/agree".into(),
        name: "Agree".into(),
        text: "The person takes the picture that each agent will build to.".into(),
        body: ElementBody::Step { part: part.into() },
        pictures: vec![picture.clone()],
    };
    let edit = PlanEdit::Write {
        element: step.clone(),
        after: Some("flow/project-surface/point".into()),
    };
    let proposal = PlanProposal {
        id: id(15),
        author: ProposalAuthor::Agent {
            agent: "codex".into(),
        },
        edit: edit.clone(),
    };
    let package = PlanElement {
        author: None,
        key: "package/the-contract".into(),
        name: "The contract".into(),
        text: "Four workers can start the first wave.".into(),
        pictures: vec![],
        body: ElementBody::Package {
            part: "part/core".into(),
            package: PackageFields {
                kept_with_picture: None,
                not_handling: vec!["Running the project command".into()],
                cleared_first: vec!["The two waves".into()],
                pieces_to_reuse: vec!["The core call table".into()],
                depends_on: vec![],
                state: PackageState::Draft,
            },
        },
    };
    // Give the Project tab a useful first page while package 1 builds the reader.
    let item = |key: &str, name: &str, text: &str, body| PlanItem {
        element: PlanElement {
            author: None,
            key: key.into(),
            name: name.into(),
            text: text.into(),
            body,
            pictures: vec![],
        },
        agreement: Agreement::Unagreed,
    };
    let mut items = vec![item(
        "purpose",
        "Purpose",
        "Tasktap gives a person and their coding agents a shared picture of what to build.",
        ElementBody::Purpose,
    )];
    for (key, name, text) in [
        (
            "core",
            "Core",
            "The service keeps the plan and runs agents.",
        ),
        (
            "home",
            "Home",
            "Home shows what needs the person across projects.",
        ),
        ("notch", "Notch", "The notch shows questions and results."),
        (
            "project-surface",
            "Project surface",
            "The person and their agents agree on the plan.",
        ),
        ("site", "Site", "The public site carries the guide."),
        (
            "speech",
            "Speech",
            "Speech turns a task or reply into text.",
        ),
        (
            "workspace-window",
            "Workspace window",
            "The window holds terminals and Project tabs.",
        ),
    ] {
        items.push(item(&format!("part/{key}"), name, text, ElementBody::Part));
    }
    items.extend([
        item(
            "flow/project-surface/point",
            "Point",
            "The person points out what the agent missed.",
            ElementBody::Step { part: part.into() },
        ),
        PlanItem {
            element: step.clone(),
            agreement: Agreement::Changed,
        },
        item(
            "look/theme",
            "Instrument",
            "Tasktap uses a dark surface.",
            ElementBody::Look {
                at: None,
                tokens: Some("ui/src/tokens.css".into()),
            },
        ),
        item(
            "open/usage",
            "Which agents report usage and plan limits?",
            "Package 8 checks the reported figures.",
            ElementBody::Question {
                at: "part/home".into(),
                answers: vec![],
            },
        ),
        item(
            "decided/project",
            "The project lasts",
            "The plan is readable after every session ends.",
            ElementBody::Decision { at: None },
        ),
        PlanItem {
            element: package,
            agreement: Agreement::Unagreed,
        },
    ]);
    let board = items
        .iter()
        .filter(|i| matches!(i.element.body, ElementBody::Purpose | ElementBody::Part))
        .enumerate()
        .map(|(n, i)| {
            let index = n as i32 - 1;
            let (x, y) = if index < 0 {
                (0, -225)
            } else {
                ((index % 3) * 290, (index / 3) * 265)
            };
            BoardItem {
                key: i.element.key.clone(),
                x,
                y,
                part: None,
                pin: None,
            }
        })
        .collect();
    let page = PlanPage {
        unseen: None,
        record_version: None,
        project_id: project,
        rev: rev(9),
        next: None,
        items,
        board,
        challenges: vec![],
        proposals: vec![proposal],
    };
    example::<call::ChallengeRead>(
        ChallengePart {
            project_id: project,
            part: part.into(),
        },
        ChallengeView {
            reviewed: None,
            reviewer: None,
            changed: true,
            running: None,
            trial: None,
        },
        seen,
    );
    example::<call::ChallengeAct>(
        ActOnChallenge {
            project_id: project,
            part: part.into(),
            action: ChallengeAction::Start,
        },
        Empty {},
        seen,
    );
    example::<call::ChallengeReport>(ChallengeReport::Finish, Empty {}, seen);
    example::<call::PlanRecord>(
        ReadRecord {
            project_id: Some(project),
            before: None,
            decisions: false,
        },
        RecordPage {
            lines: vec![ProjectRecord {
                blocks: None,
                id: "example".into(),
                when: time(10),
                who: "you".into(),
                tool: "Decision".into(),
                action: "decided".into(),
                thing: "Keep the timer running".into(),
                place: "decided/timer".into(),
                decision: true,
                replaces: Some("Pause the timer".into()),
                proposal: None,
            }],
            next: None,
        },
        seen,
    );
    example::<call::PlanStages>(
        ReadStages {
            project_id: Some(project),
            after: None,
        },
        StageFacts {
            vision_lines_written: None,
            current: ProjectStage::Plan,
            vision_lines_taken: 0,
            total_parts: 1,
            tested_parts: 0,
            built_parts: 0,
            building_packages: 0,
            returned_packages: 0,
            next: None,
            parts: [(
                part.into(),
                PartStage {
                    sketched: true,
                    ..Default::default()
                },
            )]
            .into(),
        },
        seen,
    );
    example::<call::PlanRead>(
        ReadPlan {
            since_record: None,
            project_id: Some(project),
            since: None,
            cursor: None,
        },
        page,
        seen,
    );
    example::<call::BoardEdit>(
        EditBoard {
            action: None,
            restore_order: None,
            plan: None,
            project_id: project,
            if_rev: rev(9),
            put: vec![],
            remove: vec![],
        },
        BoardRevision {
            rev: rev(9),
            action_id: Some(id(18)),
        },
        seen,
    );
    example::<call::BoardHistory>(
        BoardHistory {
            project_id: project,
            action_id: id(18),
            direction: BoardDirection::Undo,
        },
        BoardRevision {
            rev: rev(10),
            action_id: Some(id(19)),
        },
        seen,
    );
    example::<call::BoardJoin>(
        JoinBoard {
            from: part.into(),
            to: "pin/steep".into(),
            relation: ConnectionKind::RefersTo,
            says: "reads".into(),
            if_rev: rev(9),
        },
        "pin/reads".into(),
        seen,
    );
    example::<call::BoardPinAt>(
        PinAt {
            at: part.into(),
            says: "Steep time".into(),
            words: "Three minutes".into(),
            file: None,
            if_rev: rev(9),
        },
        "pin/steep".into(),
        seen,
    );
    example::<call::BoardReadFile>(
        ReadBoardFile {
            project_id: project,
            file: "tin.gif".into(),
            offset: 0,
            stamp: None,
        },
        BoardFileBytes {
            bytes: vec![1],
            size: 1,
            stamp: "1-1".into(),
        },
        seen,
    );
    example::<call::BoardUploadFile>(
        BoardUpload {
            asset_name: None,
            project_id: project,
            id: id(15),
            extension: "png".into(),
            bytes: vec![1],
            offset: 0,
            last: false,
        },
        String::new(),
        seen,
    );
    let change = EditPlan {
        project_id: Some(project),
        edit: edit.clone(),
        if_rev: Some(rev(9)),
    };
    example::<call::PlanRestore>(
        RestoreLine {
            project_id: project,
            at: "purpose".into(),
            change_rev: rev(2),
            if_rev: rev(3),
        },
        Revision { rev: rev(4) },
        seen,
    );
    example::<call::ChallengeRevise>(
        ReviseChallenge {
            project_id: project,
            part: part.into(),
            point: id(15),
            expected: ChallengeState::Answered {
                words: "Earlier".into(),
            },
            resolution: ChallengeState::Open,
        },
        Revision { rev: rev(3) },
        seen,
    );
    example::<call::PlanChange>(change.clone(), Revision { rev: rev(10) }, seen);
    example::<call::PlanPropose>(change, id(15), seen);
    example::<call::PlanDraft>(
        ProposeDraft {
            project_id: project,
            if_rev: rev(9),
            draft: DraftProject {
                purpose: "Agree on what to build.".into(),
                vision: None,
                parts: vec![],
            },
        },
        Revision { rev: rev(10) },
        seen,
    );
    example::<call::PlanAmend>(
        AmendProposal {
            project_id: project,
            proposal: id(15),
            if_rev: rev(9),
            name: "Agree".into(),
            text: "Keep the agreed picture.".into(),
        },
        Revision { rev: rev(10) },
        seen,
    );
    let review = ReviewProposal {
        board_pin: None,
        view: None,
        project_id: project,
        proposal: id(15),
        if_rev: rev(9),
    };
    example::<call::PlanTakeDraft>(
        TakeDraft {
            vision_only: None,
            project_id: project,
            if_rev: rev(9),
        },
        Revision { rev: rev(10) },
        seen,
    );
    let pointer = ProjectPointer {
        place: "pad".into(),
        says: "Sketch the turn.".into(),
    };
    example::<call::ProjectPoint>(pointer.clone(), Empty {}, seen);
    example::<call::ProjectFollow>(
        FollowPointer {
            session: id(4),
            pointer,
        },
        Empty {},
        seen,
    );
    example::<call::PlanTake>(review.clone(), Revision { rev: rev(10) }, seen);
    example::<call::PlanLeave>(review, Revision { rev: rev(10) }, seen);
    example::<call::PlanAgree>(
        AgreeElement {
            project_id: project,
            at: step.key.clone(),
            if_rev: rev(9),
        },
        Revision { rev: rev(10) },
        seen,
    );
    example::<call::PlanAsk>(
        AskAt {
            project_id: None,
            at: part.into(),
            prompt: "Which picture should the worker build to?".into(),
            answers: vec!["The sketch".into(), "The draw-back".into()],
        },
        answer(),
        seen,
    );
    example::<call::PictureReview>(
        Ref { id: id(22) },
        Some(PicturePanel {
            shown: PlacedPicture {
                at: part.into(),
                picture: picture.clone(),
                terminal: Some(id(4)),
                proposal: Some(id(15)),
            },
            waiting: vec![id(15)],
        }),
        seen,
    );
    example::<call::PicturePad>(
        EditPad {
            project_id: project,
            set: None,
        },
        None,
        seen,
    );
    example::<call::PictureDraw>(
        DrawPicture {
            project_id: project,
            if_rev: rev(9),
            drawing: id(15),
            at: part.into(),
            sentence: picture.sentence.clone(),
            svg: "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>".into(),
        },
        picture.clone(),
        seen,
    );
    example::<call::PicturePlace>(
        PlacePicture {
            project_id: None,
            terminal: None,
            at: step.key.clone(),
            file: "agreement.svg".into(),
            cwd: Some("/work/worker".into()),
            sentence: picture.sentence.clone(),
        },
        PlacedPicture {
            at: step.key.clone(),
            picture: picture.clone(),
            terminal: Some(id(4)),
            proposal: Some(id(15)),
        },
        seen,
    );
    example::<call::PicturePosted>(Ref { id: id(15) }, (), seen);
    example::<call::SessionPlanChanges>(
        Empty {},
        PlanChanges {
            project_id: project,
            rev: rev(10),
            changes: vec![ChangedElement {
                at: step.key.clone(),
                name: step.name.clone(),
                change: "Changed the agreement step".into(),
                sentence: step.text.clone(),
            }],
        },
        seen,
    );
    example::<call::PackageBuild>(
        BuildPackage {
            project_id: project,
            package: "package/the-contract".into(),
            attempt: id(7),
        },
        id(1),
        seen,
    );
    example::<call::PackageActivity>(
        Some(project),
        PackageActivity {
            choose_reviewer: true,
            runs: vec![],
            checks: vec![],
            messages: vec![],
        },
        seen,
    );
    example::<call::PackageSummary>(
        ReadPackageSummary {
            project_id: project,
            cursor: None,
        },
        PackageSummaryPage {
            choose_reviewer: true,
            checks: vec![],
            runs: vec![],
            message_counts: Default::default(),
            next: None,
        },
        seen,
    );
    example::<call::PackageMessages>(
        ReadPackageMessages {
            project_id: Some(project),
            package: "package/the-contract".into(),
            after: None,
        },
        PackageMessagePage {
            messages: vec![],
            next: None,
        },
        seen,
    );
    example::<call::PackageReport>(
        BuildReport {
            built: vec!["The command is ready.".into()],
            ..Default::default()
        },
        (),
        seen,
    );
    example::<call::PackagePost>(
        PostMessage {
            package: "package/the-contract".into(),
            kind: MessageKind::Handoff,
            text: "The command is ready.".into(),
        },
        (),
        seen,
    );
    example::<call::PackageDispatch>(
        DispatchPackage {
            package: "package/the-contract".into(),
            attempt: id(7),
        },
        id(1),
        seen,
    );
    example::<call::PackageUndo>(
        UndoPackageTurn {
            result: id(6),
            turn: ResultTurn {
                index: None,
                text: "Use hours.".into(),
                undo: None,
            },
        },
        (),
        seen,
    );
    example::<call::PackageReview>(
        ReviewPackage {
            check: FreshEyes {
                project_id: project,
                at: "package/the-contract".into(),
                result: None,
            },
            worker: "codex".into(),
            reviewer: "claude".into(),
        },
        PackageCheck {
            at: "package/the-contract".into(),
            result: None,
            readers: 2,
            marks: vec![],
            line: None,
            error: None,
        },
        seen,
    );
    example::<call::PackageResult>(
        Ref { id: id(6) },
        PackageResult {
            open: None,
            picture: None,
            id: id(6),
            thought_id: id(1),
            project_id: project,
            package: "package/the-contract".into(),
            built: vec!["The command lists its arguments.".into()],
            learned: vec!["The window reads types generated from Rust.".into()],
            turned: vec![ResultTurn {
                index: None,
                text: "Each element has a stable key.".into(),
                undo: None,
            }],
            waits: vec![],
            agreed: Some(picture.clone()),
            matches_picture: Some(true),
            plan_changes: vec![edit],
        },
        seen,
    );
    let code = CodePiece::File {
        path: "ui/src/workspace/sidebar.tsx".into(),
    };
    let registry = RegistryPage {
        entries: vec![
            RegistryEntry {
                code: code.clone(),
                ownership: CodeOwnership::WithPart {
                    at: "part/workspace-window".into(),
                    agreed_hash: None,
                    last_session: Some(id(3)),
                },
            },
            RegistryEntry {
                code: CodePiece::Symbol {
                    path: "core/src/isolate.rs".into(),
                    name: "Git::fill".into(),
                },
                ownership: CodeOwnership::ChangedOutside {
                    at: "part/core".into(),
                    agreed_hash: Some("ab".repeat(32)),
                },
            },
            RegistryEntry {
                code: CodePiece::Folder {
                    path: "trials/".into(),
                },
                ownership: CodeOwnership::NoPartYet,
            },
        ],
        no_part_yet: 1,
        next: None,
    };
    example::<call::RegistryRead>(
        ReadRegistry {
            project_id: project,
            cursor: None,
        },
        registry,
        seen,
    );
    example::<call::RegistryMap>(
        MapCode {
            project_id: Some(project),
            code: code.clone(),
            at: part.into(),
        },
        (),
        seen,
    );
    example::<call::RegistryShow>(
        ShowCode {
            project_id: project,
            code: code.clone(),
        },
        CodeExcerpt {
            first_line: 1,
            text: "export function Sidebar() {}".into(),
        },
        seen,
    );
    example::<call::RegistryWatch>(
        WatchCode {
            project_id: project,
            since: None,
        },
        "1".into(),
        seen,
    );
    example::<call::RegistrySuggest>(Empty {}, None, seen);
    example::<call::RegistryReconcile>(
        ReconcileCode {
            project_id: project,
            at: part.into(),
            if_rev: rev(1),
        },
        Some(id(6)),
        seen,
    );
    example::<call::HelperDraft>(
        Ref { id: project },
        Some(DraftProject {
            purpose: "Agree on what to build.".into(),
            vision: None,
            parts: vec![DraftPart {
                name: "Core".into(),
                text: "The service starts agents.".into(),
            }],
        }),
        seen,
    );
    example::<call::HelperPart>(
        LooseCode {
            project_id: project,
            pieces: vec![code.clone()],
        },
        Some(vec![LikelyPart {
            code,
            part: "part/workspace-window".into(),
        }]),
        seen,
    );
    let mark = PlanMark {
        at: step.key.clone(),
        text: "The sentence leaves out who agrees.".into(),
    };
    example::<call::HelperPicture>(
        CheckPicture {
            project_id: project,
            at: step.key,
            picture,
        },
        Some(mark.clone()),
        seen,
    );
    example::<call::HelperReview>(
        FreshEyes {
            project_id: project,
            at: part.into(),
            result: None,
        },
        Some(vec![mark]),
        seen,
    );
    example::<call::HelperResult>(
        Ref { id: id(6) },
        Some("The command lists its arguments.".into()),
        seen,
    );
    example::<call::HomeNeeds>(
        ReadHomeNeeds {
            project_id: project,
            cursor: None,
        },
        HomeNeedsPage {
            needs: vec![HomePlanNeed {
                key: "open/colour".into(),
                title: "Which colour?".into(),
                kind: HomeNeedKind::Question,
                agent: None,
                question: None,
            }],
            next: None,
        },
        seen,
    );
    example::<call::SessionUsage>(
        PlanUsage {
            run: None,
            agent: "agy".into(),
            plan: "gemini-5h".into(),
            unit: "percent".into(),
            used: 25.,
            limit: Some(100.),
            resets: None,
        },
        (),
        seen,
    );
    example::<call::HomeNumbers>(
        Empty {},
        HomeNumbers {
            usage: vec![PlanUsage {
                run: None,
                agent: "codex".into(),
                plan: "Weekly".into(),
                unit: "percent".into(),
                used: 12.5,
                limit: Some(100.0),
                resets: Some(time(0)),
            }],
            waiting_agents: 2,
            matched_results: 3,
            kept_results: 4,
            discarded_results: 1,
        },
        seen,
    );
    let behaviour = BehaviourSettings { unclear: TaskLevel::DoItAndNoteIt, send_off: SendOff::AgentsAskYou, departure: Departure::FinishAndSaySo, sentences: [
        ("When you leave the plan, say so in your result, not in a comment or a new document.", true),
        ("Apply each correction only to the subject the person named.", true),
        ("Bring a screenshot or recording of what you built.", true),
        ("Do not invent a rule or a fallback. Ask.", true),
        ("Write no comment that explains or justifies a change. The reason goes in your result.", false),
    ].into_iter().map(|(text, enabled)| BriefSentence {text: text.into(), enabled}).collect() };
    example::<call::SettingsBehaviour>(
        SettingsValues {
            set: Some(BehaviourPatch {
                unclear: Some(TaskLevel::DoItAndNoteIt),
                ..Default::default()
            }),
        },
        behaviour,
        seen,
    );
    let models = ModelChoices {
        helper: Some(HelperModel::Local {
            model: "qwen3-coder".into(),
        }),
        jobs: HelperJobs {
            first_draft: true,
            loose_code: true,
            sentence_picture: true,
            fresh_eyes: true,
            result_line: true,
        },
        agents_model: Some("qwen3-coder".into()),
        disabled_agents: vec![],
    };
    example::<call::SettingsModels>(
        SettingsValues {
            set: Some(models.clone()),
        },
        ModelSettings {
            chatgpt: None,
            local: Some(OwnModel {
                address: "http://127.0.0.1:11434/v1".into(),
                model: "qwen3-coder".into(),
            }),
            choices: models,
        },
        seen,
    );
    example::<call::LocalAgents>(Empty {}, vec!["codex".into()], seen);
    example::<call::SettingsProject>(
        ProjectOptions {
            project_id: project,
            set: None,
        },
        ProjectSettings {
            plan_in_git: true,
            agents_md: true,
        },
        seen,
    );
    let key = "part/timer";
    let write = WriteReceipt {
        rev: rev(10),
        at: key.into(),
        record: "0000000000000010-timer".into(),
    };
    let element = PlanElement {
        author: None,
        key: key.into(),
        name: "Timer".into(),
        text: "The timer rings once.".into(),
        pictures: vec![],
        body: ElementBody::Part,
    };
    example::<call::PlanWrite>(
        EditPlan {
            project_id: None,
            if_rev: Some(rev(9)),
            edit: PlanEdit::Write {
                element,
                after: None,
            },
        },
        write.clone(),
        seen,
    );
    example::<call::PlanSeen>(
        SeeWrites {
            project_id: project,
            writes: vec![SeenWrite {
                at: key.into(),
                record: write.record.clone(),
            }],
        },
        Empty {},
        seen,
    );
    example::<call::PlanTakeBack>(
        TakeBackWrite {
            project_id: Some(project),
            record: write.record.clone(),
        },
        WriteReceipt {
            rev: rev(11),
            record: "0000000000000011-undo".into(),
            ..write.clone()
        },
        seen,
    );
    example::<call::PlanMarkAgreement>(
        MarkAgreement {
            project_id: None,
            at: key.into(),
            agreed: false,
            if_rev: rev(10),
        },
        Revision { rev: rev(11) },
        seen,
    );
    example::<call::PlanWriteDraft>(
        WriteDraft {
            project_id: project,
            if_rev: rev(0),
            draft: DraftProject {
                purpose: "Time the tea.".into(),
                vision: None,
                parts: vec![DraftPart {
                    name: "Timer".into(),
                    text: "Ring after steeping.".into(),
                }],
            },
        },
        Revision { rev: rev(1) },
        seen,
    );
    example::<call::PlanFacts>(
        ReadStages {
            project_id: None,
            after: None,
        },
        StageFacts {
            current: ProjectStage::Plan,
            vision_lines_written: Some(1),
            vision_lines_taken: 0,
            total_parts: 1,
            tested_parts: 1,
            built_parts: 0,
            building_packages: 0,
            returned_packages: 0,
            next: None,
            parts: [(
                key.into(),
                PartStage {
                    sketched: true,
                    drawn: Some(true),
                    tested: true,
                    ..Default::default()
                },
            )]
            .into(),
        },
        seen,
    );
    let shown = PlanPicture {
        view: Some(DrawingView::Flow),
        file: ".tasktap/project/scratch/timer.svg".into(),
        sentence: "The timer rings once.".into(),
    };
    example::<call::PictureWrite>(
        PlacePicture {
            project_id: None,
            terminal: None,
            at: key.into(),
            file: "timer.svg".into(),
            cwd: Some("/tea".into()),
            sentence: shown.sentence.clone(),
        },
        WrittenPicture {
            write: write.clone(),
            picture: shown.clone(),
            terminal: Some(id(7)),
        },
        seen,
    );
    example::<call::PicturePresent>(
        PictureReference {
            at: key.into(),
            file: shown.file.clone(),
        },
        (),
        seen,
    );
    example::<call::RegistryWrite>(
        ReconcileCode {
            project_id: project,
            at: key.into(),
            if_rev: rev(9),
        },
        Some(Revision { rev: rev(10) }),
        seen,
    );
    example::<call::ChallengeChange>(
        ChangeChallenge {
            project_id: None,
            action: PointAction::Answer {
                point: id(8),
                words: "The paused timer keeps its remaining time.".into(),
            },
        },
        Empty {},
        seen,
    );
    example::<call::PackageLaunch>(
        LaunchPackage {
            project_id: None,
            package: "package/alarm".into(),
            attempt: id(3),
        },
        id(4),
        seen,
    );
    example::<call::PackageRevertTurn>(
        RevertTurn {
            result: id(5),
            index: 0,
        },
        (),
        seen,
    );
    example::<call::AgentsUsage>(
        Empty {},
        vec![PlanUsage {
            run: None,
            agent: "codex".into(),
            plan: "Weekly".into(),
            unit: "percent".into(),
            used: 12.0,
            limit: Some(100.0),
            resets: Some(time(200)),
        }],
        seen,
    );
    example::<call::BoardWrite>(
        EditBoard {
            project_id: project,
            if_rev: rev(9),
            put: vec![BoardItem {
                key: "pin/clock".into(),
                x: 12,
                y: 16,
                part: Some(key.into()),
                pin: Some(BoardPin {
                    author: Some(PlanAuthor::Agent {
                        agent: "codex".into(),
                    }),
                    agent: Some("codex".into()),
                    placed_by_person: None,
                    says: "The dial.".into(),
                    body: PinBody::Note {
                        words: "The dial.".into(),
                    },
                }),
            }],
            remove: vec![],
            plan: None,
            action: None,
            restore_order: None,
        },
        WriteReceipt {
            at: "pin/clock".into(),
            ..write
        },
        seen,
    );
    example::<call::PackageReadResult>(
        Ref { id: id(5) },
        PackageResult {
            id: id(5),
            thought_id: id(4),
            project_id: project,
            package: "package/alarm".into(),
            built: vec!["The timer rings once.".into()],
            learned: vec![],
            turned: vec![],
            open: Some(vec![]),
            waits: vec![],
            picture: Some(shown),
            agreed: None,
            matches_picture: Some(true),
            plan_changes: vec![],
        },
        seen,
    );
    example::<call::ProjectStartup>(
        StartupProject {
            last: Some(project),
        },
        Some(project),
        seen,
    );
    example::<call::SettingsSentences>(
        SettingsValues {
            set: Some(SetSentences {
                sentences: vec![],
                expected_sentences: Some(vec![]),
            }),
        },
        vec![],
        seen,
    );
}

#[test]
fn a_picture_needs_its_place_and_sentence_and_a_seal_names_the_seen_revision() {
    use serde_json::json;
    for args in [
        json!({"at":"part/core","file":"diagram.svg"}),
        json!({"file":"diagram.svg","sentence":"The service starts agents."}),
    ] {
        assert_eq!(
            call::PicturePlace::args(args).unwrap_err().code,
            Code::Invalid
        );
    }
    assert_eq!(
        call::PlanAgree::args(json!({"at":"part/core","project_id":id::<ProjectId>(2)}))
            .unwrap_err()
            .code,
        Code::Invalid
    );
    assert!(call::SettingsModels::args(json!({})).unwrap().set.is_none());
    assert!(
        call::HelperPart::result(Outcome::Ok(json!(null)))
            .unwrap()
            .is_none()
    );
}
