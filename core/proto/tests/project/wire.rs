//! One request and successful reply per contract call. Keep the exact frames
//! usable by another package as a stand-in (“Working in parallel”).

use super::{id, rev, round_trip, time};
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
    let place = ProjectView {
        stage: "plan".into(),
        part: Some("part/core".into()),
        entries: vec![],
    };
    example::<call::ProjectLive>(
        WatchCode {
            project_id: id(2),
            since: None,
        },
        LivePage {
            version: "1".into(),
            marks: vec![],
        },
        seen,
    );
    example::<call::ProjectSignal>(
        SignalWork {
            folder: None,
            agent: None,
            places: vec!["part/core".into()],
            word: LiveWord::Reading,
            refusal: None,
        },
        (),
        seen,
    );
    example::<call::ProjectViewSet>(
        ShowProjectView {
            project_id: id(2),
            window: "workspace".into(),
            view: Some(place.clone()),
        },
        (),
        seen,
    );
    example::<call::ProjectWhere>(LiveFolder::default(), Some(place), seen);
    example::<call::PlanSaid>(
        SaidQuote {
            folder: Some("/tea".into()),
            quote: "keep the timer as lean as possible".into(),
        },
        RuleGround::Said {
            words: "pls keep the timer as lean as possible.".into(),
            thought: Some(id(5)),
            when: Some(time(10)),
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
        body: ElementBody::Step {
            part: part.into(),
            flow: None,
            ties: vec![],
            by: None,
            with: None,
        },
        pictures: vec![picture.clone()],
    };
    let edit = PlanEdit::Write {
        element: step.clone(),
        after: Some("flow/project-surface/point".into()),
    };
    let package = PlanElement {
        author: None,
        key: "package/the-contract".into(),
        name: "The contract".into(),
        text: "Four workers can start the first wave.".into(),
        pictures: vec![],
        body: ElementBody::Package {
            part: "part/core".into(),
            package: Box::new(PackageFields {
                kept_with_picture: None,
                not_handling: vec!["Running the project command".into()],
                cleared_first: vec!["The two waves".into()],
                pieces_to_reuse: vec!["The core call table".into()],
                depends_on: vec![],
                state: PackageState::Draft,
            }),
            follows: None,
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
        last_run: None,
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
            ElementBody::Step {
                part: part.into(),
                flow: None,
                ties: vec![],
                by: None,
                with: None,
            },
        ),
        PlanItem {
            element: step.clone(),
            agreement: Agreement::Changed,
            last_run: None,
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
            },
        ),
        item(
            "decided/project",
            "The project lasts",
            "The plan is readable after every session ends.",
            ElementBody::Decision {
                at: None,
                ground: None,
            },
        ),
        PlanItem {
            element: package,
            agreement: Agreement::Unagreed,
            last_run: None,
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
                by_person: None,
                scope: None,
                group: None,
                title: None,
                pin: None,
            }
        })
        .collect();
    let page = PlanPage {
        activity: None,
        unseen: None,
        record_version: None,
        project_id: project,
        rev: rev(9),
        next: None,
        items,
        board,
        challenges: vec![],
        puts: vec![],
        working: Default::default(),
        canvases: vec![],
        document: vec![],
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
                session: None,
                terminal: None,
                proof: None,
            }],
            next: None,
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
            group: None,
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
    example::<call::PictureReview>(
        Ref { id: id(22) },
        Some(PicturePanel {
            shown: PlacedPicture {
                at: part.into(),
                picture: picture.clone(),
                terminal: Some(id(4)),
            },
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
            picture: picture.clone(),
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
    example::<call::SessionTurnUsage>(
        TurnUsage {
            transcript: Some("/Users/a/.claude/projects/-w-p/0c9e.jsonl".into()),
            session: None,
            limits: vec![UsageLimit {
                kind: LimitKind::FiveHour,
                name: "five_hour".into(),
                state: LimitState::Absent,
                read: time(300),
                source: LimitSource::StatusLine,
            }],
        },
        (),
        seen,
    );
    let sentences = [
        ("When you leave the plan, say so in your result, not in a comment or a new document.", true),
        ("Apply each correction only to the subject the person named.", true),
        ("Bring a screenshot or recording of what you built.", true),
        ("Do not invent a rule or a fallback. Say in your terminal what is missing, and carry on with what is clear.", true),
        ("Write no comment that explains or justifies a change. The reason goes in your result.", false),
    ].into_iter().map(|(text, enabled)| BriefSentence {text: text.into(), enabled}).collect();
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
        action_id: None,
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
                session: None,
                added: false,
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
            action_id: None,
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
            group: None,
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
    example::<call::PlanProve>(
        ProveProof {
            project_id: None,
            proof: "proofs/timer/digits".into(),
            terminal: id(6),
            seen: Some("npm test -- timer-digits".into()),
        },
        id(6),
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
    let tokens = Tokens {
        input: Some(10),
        output: Some(4),
        cache_read: Some(900),
        cache_write: Some(40),
        reasoning: None,
        total: 954,
    };
    example::<call::UsageRead>(
        ReadUsage {
            day: Some("2026-12-01".into()),
            zone: 60,
            refresh: false,
            project: Some(project),
            from: Some("2026-11-25".into()),
            to: Some("2026-12-01".into()),
        },
        UsageView {
            read: Some(time(400)),
            reading: false,
            sources: vec![UsageSource {
                agent: "claude".into(),
                tokens: Known::Measured,
                turns: true,
                limits: Known::Measured,
                note: None,
                sub_agents: Known::Measured,
                short: false,
            }],
            limits: vec![AgentLimits {
                agent: "claude".into(),
                plan: Some("max".into()),
                limited: Some(true),
                windows: vec![UsageLimit {
                    kind: LimitKind::Weekly,
                    name: "seven_day".into(),
                    state: LimitState::Used {
                        percent: 21.0,
                        resets: Some(time(900)),
                    },
                    read: time(350),
                    source: LimitSource::GetUsage,
                }],
                reading: false,
                provider: Some(ProviderReading {
                    read: time(350),
                    window_started: Some(time(10)),
                    surfaces: vec![ProviderShare {
                        key: "claude_code".into(),
                        name: Some("Claude Code".into()),
                        percent: Some(100.0),
                        percent_of_limit: Some(21.0),
                    }],
                    models: vec![ProviderModelShare {
                        name: "Fable".into(),
                        used_percent_of_weekly: Some(8.0),
                        allowance_percent_of_weekly: Some(50.0),
                    }],
                    day: None,
                    week: Some(ProviderHabits {
                        requests: Some(9528),
                        sessions: Some(63),
                        habits: vec![ProviderHabit {
                            key: "subagent_heavy".into(),
                            percent: Some(100.0),
                            count: Some(3),
                        }],
                        advice: vec![ProviderAdvice {
                            key: "long_context".into(),
                            percent: Some(87.0),
                            title: "Start fresh when you switch tasks".into(),
                            detail: Some("run /clear".into()),
                        }],
                        agents: vec![ProviderNamed {
                            name: "general-purpose".into(),
                            percent: Some(74.0),
                        }],
                        skills: vec![],
                        plugins: vec![],
                        mcp_servers: vec![],
                    }),
                }),
            }],
            days: vec![UsageDay {
                day: "2026-12-01".into(),
                agent: "claude".into(),
                model: Some("claude-opus".into()),
                project: Some(project),
                tokens: tokens.clone(),
                sub_agents: Tokens::default(),
                known: Known::Measured,
            }],
            sessions: vec![UsageSession {
                agent: "claude".into(),
                session: "0c9e".into(),
                terminal: None,
                folder: Some("/w/p".into()),
                project: Some(project),
                models: vec!["claude-opus".into()],
                first: time(100),
                last: time(300),
                tokens: tokens.clone(),
                sub_agents: Tokens::default(),
                agent_cost_usd: Some(0.5),
                known: Known::Measured,
                note: None,
                unread: 0,
                read: time(310),
                turns: vec![UsageTurn {
                    time: time(100),
                    end: time(300),
                    model: Some("claude-opus".into()),
                    sub_agent: false,
                    tokens: tokens.clone(),
                    writes: vec![TurnWrite {
                        time: time(150),
                        part: Some("part/core".into()),
                        joined: Joined::Session,
                    }],
                }],
                more_turns: 0,
                waits: vec![UsageWait {
                    start: time(200),
                    end: Some(time(250)),
                    source: WaitSource::Permission,
                }],
                worker: false,
            }],
            period: UsagePeriod {
                from: "2026-11-25".into(),
                to: "2026-12-01".into(),
            },
            now: vec![UsageNow {
                session: id(6),
                agent: "claude".into(),
                agent_session: Some("0c9e".into()),
                project,
                terminal: Some(id(5)),
                state: NowState::Working,
                doing: vec![NowDoing {
                    word: LiveWord::Writing,
                    at: "part/core".into(),
                    part: Some("part/core".into()),
                    name: Some("Core".into()),
                    since: time(280),
                }],
                since: Some(time(270)),
                tokens: Some(954),
                tokens_at: Some(time(300)),
                worker: false,
            }],
            projects: vec![UsageShare {
                project: Some(project),
                tokens: tokens.clone(),
                sub_agents: Tokens::default(),
                sessions: 1,
            }],
            project: Some(ProjectUsage {
                project,
                parts: vec![
                    UsagePart {
                        part: Some("part/core".into()),
                        name: Some("Core".into()),
                        tokens: 954,
                        estimated: 0,
                        writes: 1,
                        turns: 1,
                    },
                    UsagePart {
                        part: None,
                        name: None,
                        tokens: 0,
                        estimated: 0,
                        writes: 0,
                        turns: 0,
                    },
                ],
                writes: WriteCoverage {
                    writes: 1,
                    by_session: 1,
                    by_time: 0,
                },
                lines: vec![UsageLines {
                    part: Some("part/core".into()),
                    from: LinesFrom::Commits,
                    package: None,
                    agent: Some("claude".into()),
                    session: Some("0c9e".into()),
                    joined: Some(Joined::Time),
                    added: 120,
                    removed: 14,
                    files: 3,
                    commits: 2,
                }],
                lines_known: Known::Measured,
                lines_note: None,
                lines_read: Some(time(320)),
                runs: vec![UsageRun {
                    package: "package/timer".into(),
                    part: Some("part/core".into()),
                    thought: id(3),
                    state: PackageState::Building,
                    agent: Some("codex".into()),
                    session: Some("019a".into()),
                    terminal: Some(id(4)),
                    started: time(110),
                    last: time(290),
                    tokens: Some(4000),
                    added: Some(40),
                    removed: Some(2),
                    files: Some(1),
                }],
                sessions: vec![UsageSpent {
                    agent: "claude".into(),
                    session: "0c9e".into(),
                    terminal: None,
                    worker: false,
                    first: time(100),
                    last: time(300),
                    tokens: tokens.clone(),
                    main: tokens,
                    sub_agents: vec![],
                    more_sub_agents: 0,
                }],
                more_sessions: 0,
                registry: true,
            }),
        },
        seen,
    );
    example::<call::BoardWrite>(
        EditBoard {
            project_id: Some(project),
            if_rev: rev(9),
            put: vec![BoardItem {
                key: "pin/clock".into(),
                x: 12,
                y: 16,
                part: Some(key.into()),
                by_person: None,
                scope: None,
                group: None,
                title: None,
                pin: Some(BoardPin {
                    author: Some(PlanAuthor::Agent {
                        agent: "codex".into(),
                    }),
                    agent: Some("codex".into()),
                    placed_by_person: None,
                    says: "The dial.".into(),
                    body: PinBody::Note {
                        words: "The dial.".into(),
                        file: None,
                    },
                    follows: None,
                }),
            }],
            remove: vec![],
            plan: None,
            action: None,
            restore_order: None,
        },
        WriteReceipt {
            action_id: None,
            at: "pin/clock".into(),
            ..write
        },
        seen,
    );
    example::<call::PackageReadResult>(
        Ref { id: id(6) },
        PackageResult {
            open: vec![],
            picture: Some(picture.clone()),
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

            matches_picture: Some(true),
            plan_changes: vec![edit],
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
    example::<call::SettingsSentences>(SettingsValues { set: None }, sentences, seen);
}

#[test]
fn a_picture_needs_its_place_and_sentence_and_a_seal_names_the_seen_revision() {
    use serde_json::json;
    for args in [
        json!({"at":"part/core","file":"diagram.svg"}),
        json!({"file":"diagram.svg","sentence":"The service starts agents."}),
    ] {
        assert_eq!(
            call::PictureWrite::args(args).unwrap_err().code,
            Code::Invalid
        );
    }
    assert_eq!(
        call::PlanMarkAgreement::args(json!({"at":"part/core","project_id":id::<ProjectId>(2)}))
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
