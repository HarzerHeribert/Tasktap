//! “The project's folder”: CLI arguments, project selection and the words
//! returned to an agent. A session token always wins over the current folder.

use super::{Bound, FAILED, Fail, Flags, OUTSIDE, USAGE, exit};
use crate::{
    client::Client,
    plan::{self},
};
use align52_proto::{
    self as proto, Call, ChoiceOption, ElementBody, PlacePicture, PlanAuthor, PlanEdit,
    PlanElement, call,
};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

pub const HELP: &str = "Usage:
  align52 project where
  align52 project read [--at <part or pin>]
  align52 project challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence> [--detail <text> | --detail-file <path>]   A point says what would go wrong if it were ignored.
  align52 project challenge finish
  align52 project challenge finding <holds|fails> --says <observation>
  align52 project purpose --says <sentence>
  align52 project vision <for-whom|done-when|left-out> --says <sentence>
  align52 project part <name> [--says <sentence>]
  align52 project step <name> [--at <part>] [--after <step>] [--says <sentence>] [--in <flow>] [--by <who takes it>] [--with <step>]   With --by on every step of a flow the app draws who does what in lanes: choose it when more than one actor is involved and the order matters. Who takes it: You, an agent by its product name, Align52 or an outside service; --with names a step of another lane it happens together with.
  align52 project state <name> --at <part> --says <sentence> [--in <group>]
  align52 project component <name> --at <part> [--says <sentence>] [--in <group>]
  align52 project proof <name> --at <part> --run <command> --says <sentence> [--in <group>]   Writing a proof runs nothing.
  align52 project prove <proof>   Runs the proof's command, as its entry holds it, in a terminal beside the plan, from an Align52 terminal only; its outcome shows on its board and in read --at <proof>.
  align52 project group <name> --at <part>
  align52 project look <name> --at <part> --says <sentence> [--tokens <path>]
  align52 project change <element> --says <sentence> [--said \"<the person's words>\" | --because <proof, record or path:line>]
  align52 project change <point> --detail <text> | --detail-file <path>
  align52 project change <entry> --as <title|badge>
  align52 project decide [--at <element>] <sentence> --said \"<the person's words>\" | --because <proof, record or path:line>
  align52 project assume --at <element> <sentence>
  align52 project question --at <element> <question>
  align52 project choice <question> --at <part>   How a choice was made: choose it when something was decided once for a reason.
  align52 project option <words> --of <choice> [--says <what it would mean>] [--took [--said \"<the person's words>\" | --because <proof, record or path:line>] | --became <rule or assumption>]   The option taken becomes a rule with its ground, or without one an assumption, or is the rule or assumption the plan already holds; a choice is drawn with two options or more and the one taken.
  align52 project remove <element>
  align52 project agree <element> [--clear]
  align52 project take-back <record-id>
  align52 project challenge start --at <part>
  align52 project challenge answer <point> --says <sentence>
  align52 project challenge aside <point> --says <reason>
  align52 project challenge try <point>
  align52 project challenge reopen <point>
  align52 project package <name> --at <part> --says <outcome> [--left-out <item>]... [--settled <item>]... [--reuse <item>]... [--depends <package>]...
  align52 project ready <package>
  align52 project board <edit.json>
  align52 project --as <agent> <command>
  align52 project record [decisions]
  align52 project join <from> <to> --as <joins|leads-to|refers-to|kind-of> --says <words>   Draw a dependency between two cards, two boards of one part, or two states, steps or components of one part. The endpoints and kind already form the sentence. Give --says a verb in one or two words, e.g. reads, starts, or inherits.
  align52 project pin --file <path> --at <part, board or pin> --says <sentence> [--in <group>]   A picture, a mock, a recording or a text file.
  align52 project pin --text <words> --at <part or pin> --says <sentence>
  align52 project pin <file or words> --at <part or pin> --says <sentence>
  align52 project note [--at <element>] <sentence> --said \"<the person's words>\" | --because <proof, record or path:line>
  align52 project show <file> --at <element> --says <sentence> [--in <group>]
  align52 project point <place> --says <sentence>
    Places: an element key or heading, package key, picture file, result, pad, look, registry,
    settings/tasks, settings/agents, settings/behaviour, settings/models, settings/projects,
    settings/voice, settings/appearance, settings/terminal, settings/about
  align52 project unmapped
  align52 project map <path> [--symbol <name>] --at <element>

Create the picture in your project or worker folder. The show command copies the picture into the plan.
A step needs a part or a preceding step. An element can be named by its heading or its key.
A rule needs the person's words or a proof; your own choice is an assumption.";

#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    Scope {
        name: String,
        at: String,
        says: String,
        kind: ScopeKind,
    },
    Remove(String),
    Ready(String),
    Mark {
        at: String,
        agreed: bool,
    },
    TakeBack(String),
    PointAction(proto::PointAction),
    Reopen(proto::PointId),
    BoardFile(String),
    Read,
    ReadAt(String),
    Where,
    Record(bool),
    Join {
        from: String,
        to: String,
        relation: proto::ConnectionKind,
        says: String,
    },
    Pin {
        file: Option<bool>,
        value: String,
        at: String,
        says: String,
        group: Option<String>,
    },
    /// “Same page”: an entry stands as a title, or goes back to its badge.
    Title {
        at: String,
        title: bool,
    },
    Component {
        name: String,
        at: String,
        says: Option<String>,
        group: Option<String>,
    },
    Proof {
        name: String,
        at: String,
        run: String,
        says: String,
        group: Option<String>,
    },
    /// “Proofs”: runs a proof.
    Prove(String),
    Assume {
        at: String,
        text: String,
    },
    Group {
        name: String,
        at: String,
    },
    Point(proto::ProjectPointer),
    Challenge(proto::ChallengeReport),
    Unmapped,
    Map {
        path: String,
        symbol: Option<String>,
        at: String,
    },
    Change {
        at: String,
        says: String,
        ground: Option<Ground>,
    },
    /// `decide` and `note`: a rule, on the whole project without `--at`.
    Note {
        at: Option<String>,
        text: String,
        ground: Option<Ground>,
    },
    Purpose(String),
    Vision {
        slug: String,
        name: String,
        says: String,
    },
    Part {
        name: String,
        says: Option<String>,
    },
    Step {
        name: String,
        at: Option<String>,
        after: Option<String>,
        says: Option<String>,
        flow: Option<String>,
        /// “Two drawings”: who takes the step, and the step it happens together with.
        by: Option<String>,
        with: Option<String>,
    },
    /// “Two drawings”: a choice's question on a part.
    Choice {
        question: String,
        at: String,
    },
    /// “Two drawings”: an option a choice weighed; the one taken becomes a rule with its ground or an assumption, or is
    /// the rule or assumption the plan already holds (`--became`).
    Option {
        name: String,
        of: String,
        says: Option<String>,
        took: bool,
        ground: Option<Ground>,
        became: Option<String>,
    },
    Question {
        at: String,
        question: String,
    },
    /// Keep missing values distinct. The show refusal names each missing piece.
    Show {
        file: String,
        at: Option<String>,
        says: Option<String>,
        group: Option<String>,
    },
}

/// “Same page”: what a rule stands on, as the command names it.
#[derive(Debug, PartialEq, Eq)]
pub enum Ground {
    Said(String),
    Because(String),
}

fn ground(flags: &mut Flags) -> Result<Option<Ground>, Fail> {
    match (flags.take("--said"), flags.take("--because")) {
        (Some(words), None) => Ok(Some(Ground::Said(words))),
        (None, Some(evidence)) => Ok(Some(Ground::Because(evidence))),
        (None, None) => Ok(None),
        _ => Err(Fail(
            USAGE,
            "Give one ground: --said <the person's words> or --because <proof, record or path:line>.".into(),
        )),
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum ScopeKind {
    State(Option<String>),
    Look(Option<String>),
    Package(proto::PackageFields),
}

fn needed(flags: &mut Flags, name: &str, what: &str) -> Result<String, Fail> {
    flags
        .take(name)
        .ok_or_else(|| Fail(USAGE, format!("{what} needs {name}.")))
}

/// The evidence of a point, given as words or as a file.
fn detail(flags: &mut Flags) -> Result<Option<String>, Fail> {
    match (flags.take("--detail"), flags.take("--detail-file")) {
        (words, None) => Ok(words),
        (None, Some(path)) => std::fs::read_to_string(&path).map(Some).map_err(|e| {
            Fail(
                FAILED,
                format!("The detail file {path} cannot be read: {e}"),
            )
        }),
        _ => Err(Fail(
            USAGE,
            "Give the detail as --detail <text> or --detail-file <path>, not both.".into(),
        )),
    }
}

fn parse(args: Vec<OsString>) -> Result<Command, Fail> {
    let mut flags = Flags::parse(args, &["--clear", "--took"])?;
    let words = std::mem::take(&mut flags.words);
    let words: Vec<_> = words.iter().map(String::as_str).collect();
    let syntax = words;
    let command = match syntax.as_slice() {
        ["board", file] => Command::BoardFile((*file).into()),
        ["take-back", record] => Command::TakeBack((*record).into()),
        ["remove", at] => Command::Remove((*at).into()),
        ["ready", at] => Command::Ready((*at).into()),
        ["agree", at] => {
            let agreed = !flags.has("--clear");
            if !agreed {
                flags.switches.remove(0);
            }
            Command::Mark {
                at: (*at).into(),
                agreed,
            }
        }
        ["challenge", "start"] => Command::PointAction(proto::PointAction::Start {
            part: needed(&mut flags, "--at", "A challenge")?,
        }),
        [
            "challenge",
            action @ ("answer" | "aside" | "try" | "reopen"),
            id,
        ] => {
            let point: proto::PointId = serde_json::from_value((*id).into())
                .map_err(|_| Fail(USAGE, "Use the challenge point’s UUID.".into()))?;
            match *action {
                "answer" => Command::PointAction(proto::PointAction::Answer {
                    point,
                    words: needed(&mut flags, "--says", "An answer")?,
                }),
                "aside" => Command::PointAction(proto::PointAction::Aside {
                    point,
                    reason: needed(&mut flags, "--says", "A reason")?,
                }),
                "try" => Command::PointAction(proto::PointAction::Try { point }),
                _ => Command::Reopen(point),
            }
        }
        [kind @ ("state" | "look" | "package"), name] => {
            let at = needed(&mut flags, "--at", "The entry")?;
            let says = needed(&mut flags, "--says", "The entry")?;
            let mut list = |key| std::iter::from_fn(|| flags.take(key)).collect::<Vec<_>>();
            let kind = match *kind {
                "state" => ScopeKind::State(flags.take("--in")),
                "package" => ScopeKind::Package(proto::PackageFields {
                    not_handling: list("--left-out"),
                    cleared_first: list("--settled"),
                    pieces_to_reuse: list("--reuse"),
                    depends_on: list("--depends"),
                    state: proto::PackageState::Draft,
                    kept_with_picture: None,
                }),
                _ => ScopeKind::Look(flags.take("--tokens")),
            };
            Command::Scope {
                name: (*name).into(),
                at,
                says,
                kind,
            }
        }
        ["challenge", "finish"] => Command::Challenge(proto::ChallengeReport::Finish),
        ["challenge", "finding", verdict @ ("holds" | "fails")] => {
            Command::Challenge(proto::ChallengeReport::Finding {
                holds: *verdict == "holds",
                words: flags.take("--says").ok_or_else(|| {
                    Fail(USAGE, "A trial finding needs --says <observation>.".into())
                })?,
            })
        }
        ["challenge", kind] => Command::Challenge(proto::ChallengeReport::Raise {
            kind: serde_json::from_value(serde_json::json!(kind)).map_err(|_| {
                Fail(
                    USAGE,
                    "Use gap, contradiction, assumption or unclear.".into(),
                )
            })?,
            at: flags
                .take("--at")
                .ok_or_else(|| Fail(USAGE, "A challenge needs --at <element>.".into()))?,
            words: flags
                .take("--says")
                .ok_or_else(|| Fail(USAGE, "A challenge needs --says <sentence>.".into()))?,
            detail: detail(&mut flags)?,
        }),
        ["point", place] => Command::Point(proto::ProjectPointer {
            place: (*place).into(),
            says: flags
                .take("--says")
                .ok_or_else(|| Fail(USAGE, "A pointer needs --says <sentence>.".into()))?,
        }),
        ["unmapped"] => Command::Unmapped,
        ["map", path] => Command::Map {
            path: path.trim_start_matches("./").into(),
            symbol: flags.take("--symbol"),
            at: flags
                .take("--at")
                .ok_or_else(|| Fail(USAGE, "Code needs --at <element>.".into()))?,
        },
        ["change", at] if flags.has("--as") => {
            let title = match flags.take("--as").as_deref() {
                Some("title") => true,
                Some("badge") => false,
                _ => return Err(Fail(USAGE, "Use --as title or --as badge.".into())),
            };
            Command::Title {
                at: (*at).into(),
                title,
            }
        }
        ["change", at] => match detail(&mut flags)? {
            Some(text) => Command::PointAction(proto::PointAction::Detail {
                point: serde_json::from_value(at.strip_prefix("challenge/").unwrap_or(at).into())
                    .map_err(|_| {
                        Fail(
                            USAGE,
                            "Only a point has a detail. Use the point’s UUID from align52 project read.".into(),
                        )
                    })?,
                detail: Some(text),
            }),
            None => Command::Change {
                at: (*at).into(),
                says: flags
                    .take("--says")
                    .ok_or_else(|| Fail(USAGE, "A change needs --says <sentence>.".into()))?,
                ground: ground(&mut flags)?,
            },
        },
        ["note" | "decide", sentence] => Command::Note {
            at: flags.take("--at"),
            text: (*sentence).into(),
            ground: ground(&mut flags)?,
        },
        ["assume", sentence] => Command::Assume {
            at: needed(&mut flags, "--at", "An assumption")?,
            text: (*sentence).into(),
        },
        ["component", name] => Command::Component {
            name: (*name).into(),
            at: needed(&mut flags, "--at", "A component")?,
            says: flags.take("--says"),
            group: flags.take("--in"),
        },
        ["proof", name] => Command::Proof {
            name: (*name).into(),
            at: needed(&mut flags, "--at", "A proof")?,
            run: needed(&mut flags, "--run", "A proof")?,
            says: needed(&mut flags, "--says", "A proof")?,
            group: flags.take("--in"),
        },
        ["group", name] => Command::Group {
            name: (*name).into(),
            at: needed(&mut flags, "--at", "A group")?,
        },
        ["prove", proof] => Command::Prove((*proof).into()),
        ["record"] => Command::Record(false),
        ["record", "decisions"] => Command::Record(true),
        ["where"] => Command::Where,
        ["read"] => flags.take("--at").map_or(Command::Read, Command::ReadAt),
        ["join", from, to, extra @ ..] => {
            let usage = || {
                Fail(
                    USAGE,
                    format!(
                        "Use align52 project join '{from}' '{to}' --as <joins|leads-to|refers-to|kind-of> --says '<words>'."
                    ),
                )
            };
            let mut kind = flags.take("--as").ok_or_else(usage)?;
            for word in extra.iter() {
                kind.push(' ');
                kind.push_str(word);
            }
            let relation = match kind.replace(' ', "-").as_str() {
                "joins" => proto::ConnectionKind::Joins,
                "leads-to" => proto::ConnectionKind::LeadsTo,
                "refers-to" => proto::ConnectionKind::RefersTo,
                "kind-of" | "is-a-kind-of" => proto::ConnectionKind::KindOf,
                _ => return Err(usage()),
            };
            Command::Join {
                from: (*from).into(),
                to: (*to).into(),
                relation,
                says: flags.take("--says").ok_or_else(usage)?,
            }
        }
        ["pin", rest @ ..] => {
            let (file, value) = match (rest, flags.take("--file"), flags.take("--text")) {
                ([value], None, None) => (None, (*value).into()),
                ([], Some(path), None) => (Some(true), path),
                ([], None, Some(words)) => (Some(false), words),
                _ => {
                    return Err(Fail(
                        USAGE,
                        "Pin needs one file or text. See align52 project pin --help.".into(),
                    ));
                }
            };
            Command::Pin {
                file,
                value,
                at: flags
                    .take("--at")
                    .ok_or_else(|| Fail(USAGE, "Pin needs --at <part or pin>.".into()))?,
                says: flags
                    .take("--says")
                    .ok_or_else(|| Fail(USAGE, "Pin needs --says <sentence>.".into()))?,
                group: flags.take("--in"),
            }
        }
        ["purpose"] => Command::Purpose(
            flags
                .take("--says")
                .ok_or_else(|| Fail(USAGE, "A purpose needs --says <sentence>.".into()))?,
        ),
        ["vision", slug] => {
            let name = match *slug {
                "for-whom" => "For whom",
                "done-when" => "Done when",
                "left-out" => "Left out",
                _ => return Err(Fail(USAGE, "Use for-whom, done-when or left-out.".into())),
            };
            Command::Vision {
                slug: (*slug).into(),
                name: name.into(),
                says: flags
                    .take("--says")
                    .ok_or_else(|| Fail(USAGE, "A vision line needs --says <sentence>.".into()))?,
            }
        }
        ["part", name] => Command::Part {
            name: (*name).into(),
            says: flags.take("--says"),
        },
        ["step", name] => {
            let at = flags.take("--at");
            let after = flags.take("--after");
            if at.is_none() && after.is_none() {
                return Err(Fail(
                    USAGE,
                    "A step needs --at <part> or --after <step>.".into(),
                ));
            }
            Command::Step {
                name: (*name).into(),
                at,
                after,
                says: flags.take("--says"),
                flow: flags.take("--in"),
                by: flags.take("--by"),
                with: flags.take("--with"),
            }
        }
        ["choice", question] => Command::Choice {
            question: (*question).into(),
            at: flags
                .take("--at")
                .ok_or_else(|| Fail(USAGE, "A choice needs --at <part>.".into()))?,
        },
        ["option", name] => {
            let took = match flags.switches.iter().position(|s| s == "--took") {
                Some(at) => {
                    flags.switches.remove(at);
                    true
                }
                None => false,
            };
            let ground = ground(&mut flags)?;
            let became = flags.take("--became");
            if became.is_some() && (took || ground.is_some()) {
                return Err(Fail(
                    USAGE,
                    "Take an option now with --took and its ground, or name the rule or assumption it already became with --became, not both.".into(),
                ));
            }
            if ground.is_some() && !took {
                return Err(Fail(
                    USAGE,
                    "Only the option taken has a ground: add --took.".into(),
                ));
            }
            Command::Option {
                name: (*name).into(),
                of: flags
                    .take("--of")
                    .ok_or_else(|| Fail(USAGE, "An option needs --of <choice>.".into()))?,
                says: flags.take("--says"),
                took,
                ground,
                became,
            }
        }
        ["question", question] => {
            let at = flags
                .take("--at")
                .ok_or_else(|| Fail(USAGE, "A project question needs --at <element>.".into()))?;
            Command::Question {
                at,
                question: (*question).into(),
            }
        }
        ["show", file] => Command::Show {
            file: (*file).into(),
            at: flags.take("--at"),
            says: flags.take("--says"),
            group: flags.take("--in"),
        },
        _ => {
            return Err(Fail(
                USAGE,
                "See align52 project --help for the project command arguments.".into(),
            ));
        }
    };
    if let Some(flag) = flags.switches.first() {
        return Err(Fail(USAGE, format!("{flag} is not known here")));
    }
    flags.done()?;
    Ok(command)
}

/// The plan as the last write left it, read the way this command read it first.
fn reloaded(root: &Path, in_terminal: bool) -> Result<plan::Plan, Fail> {
    if in_terminal {
        plan::Plan::load_drafts(
            root,
            std::env::var_os("ALIGN52_DATA").as_deref().map(Path::new),
        )
    } else {
        plan::locked(root, Ok)
    }
    .map_err(failure)
}

/// “Two drawings”: after a write, the sentence that says why the board it went to is not drawn yet.
fn not_drawn(root: &Path, in_terminal: bool, key: &str) -> Result<(), Fail> {
    let plan = reloaded(root, in_terminal)?;
    let why = plan
        .canvases()
        .into_iter()
        .flat_map(|c| c.boards)
        .find_map(|b| {
            let holds = b.key == key
                || b.drawing
                    .as_ref()
                    .is_some_and(|d| d.nodes.iter().any(|n| n.key == key));
            holds.then_some(b.refused).flatten()
        });
    if let Some(why) = why {
        println!("Not drawn yet: {why}");
    }
    Ok(())
}

/// “The project's folder”. Only markers for an active tool identify the writer.
/// A key, a configured model or a tool installed on PATH identifies no caller.
fn outside_agent(
    named: Option<String>,
    marker: impl Fn(&str) -> Option<String>,
) -> Result<String, Fail> {
    if let Some(agent) = named {
        return Ok(agent);
    }
    let mut agents = [
        ("CODEX_THREAD_ID", "codex"),
        ("CLAUDECODE", "claude"),
        ("CURSOR_AGENT", "cursor"),
        ("GEMINI_CLI", "gemini"),
        ("OPENCODE", "opencode"),
    ]
    .into_iter()
    .filter(|(key, _)| marker(key).is_some_and(|v| !v.is_empty() && v != "0"))
    .map(|(_, agent)| agent);
    match (agents.next(), agents.next()) {
        (Some(agent), None) => Ok(agent.into()),
        _ => Err(Fail(
            USAGE,
            "Name the outside agent with align52 project --as <agent> <command>.".into(),
        )),
    }
}

pub fn run(mut args: Vec<OsString>) -> ExitCode {
    if args.as_slice() == ["--help"] {
        println!("{HELP}");
        return ExitCode::SUCCESS;
    }
    let outside_name = if args.first().is_some_and(|arg| arg == "--as") {
        if args.len() < 3 {
            return exit(Err(Fail(
                USAGE,
                "Use align52 project --as <agent> <command>.".into(),
            )));
        }
        let name = args.remove(1);
        args.remove(0);
        match name.into_string().ok().filter(|s| {
            !s.is_empty()
                && s.trim() == s
                && !s.contains(['\r', '\n'])
                && !matches!(s.as_str(), "person" | "you" | "helper" | "external")
        }) {
            Some(name) => Some(name),
            None => return exit(Err(Fail(USAGE, "Use an agent name with --as.".into()))),
        }
    } else {
        None
    };
    if let Some((flag, command)) = args.split_last()
        && flag == "--help"
    {
        // Use the published command list so nested help changes with the syntax.
        let mut matches = HELP
            .lines()
            .map(str::trim)
            .filter(|line| {
                line.strip_prefix("align52 project ").is_some_and(|syntax| {
                    let mut words = syntax.split_whitespace();
                    command
                        .iter()
                        .all(|arg| words.next().is_some_and(|word| arg == word))
                })
            })
            .peekable();
        if matches.peek().is_some() {
            for syntax in matches {
                println!("{syntax}");
            }
            return ExitCode::SUCCESS;
        }
    }
    exit(parse(args).and_then(|command| execute(command, outside_name)))
}

// The shell can receive either the installed command or the absolute sidecar path
// from the start brief. The authenticated hook still resolves the receipt in its project.
fn ran_project_command(input: &serde_json::Value, command: &str) -> bool {
    match input {
        serde_json::Value::String(s) => s.match_indices(" project ").any(|(i, matched)| {
            let mut words = s[i + matched.len()..].split_whitespace();
            let mut verb = words.next();
            if verb == Some("--as") {
                words.next();
                verb = words.next();
            }
            if verb != Some(command) {
                return false;
            }
            let prefix = s[..i].trim_end_matches(['\\', '\'', '"']);
            let executable = prefix
                .rsplit(['/', '\\', ' ', '\'', '"'])
                .next()
                .unwrap_or_default();
            matches!(
                executable,
                "align52"
                    | "align52.exe"
                    | "align52-aarch64-apple-darwin"
                    | "align52-x86_64-apple-darwin"
                    | "align52-x86_64-pc-windows-msvc.exe"
            )
        }),
        serde_json::Value::Object(map) => map
            .values()
            .any(|value| ran_project_command(value, command)),
        serde_json::Value::Array(items) => items
            .iter()
            .any(|value| ran_project_command(value, command)),
        _ => false,
    }
}

/// A Codex tool can return plain terminal output or a JSON-wrapped text block.
pub(super) fn posted_picture(payload: &[u8]) -> Option<proto::PictureReference> {
    let event: serde_json::Value = serde_json::from_slice(payload).ok()?;
    if event["hook_event_name"] != "PostToolUse"
        || !event["agent_id"].is_null()
        || !ran_project_command(&event["tool_input"], "show")
    {
        return None;
    }
    let output = event.get("tool_response")?.to_string();
    let (_, placed) = output.split_once("Placed ")?;
    let (file, rest) = placed.split_once(" on ")?;
    let at = rest.split_once('.')?.0;
    Some(proto::PictureReference {
        at: at.into(),
        file: file.into(),
    })
}

fn failure(e: proto::Error) -> Fail {
    let code = if e.message == plan::NO_PROJECT {
        OUTSIDE
    } else {
        FAILED
    };
    Fail(code, e.message)
}
fn rpc<C: Call>(client: &mut Client, args: &C::Args) -> Result<C::Result, Fail> {
    client
        .call::<C>(args)
        .map_err(super::ended)?
        .map_err(failure)
}
pub(super) fn outside(cwd: &Path) -> Result<PathBuf, Fail> {
    // A nested folder of a worker can contain a copied plan. Resolve the
    // worker first. An ordinary clone or independently opened worktree is its
    // own project, including when a parent folder is also a project.
    for dir in cwd.ancestors() {
        if let Some(main) = crate::isolate::Git::worker_project(dir) {
            return Ok(main);
        }
        if dir.join(".git").exists() {
            break;
        }
    }
    for dir in cwd.ancestors() {
        if dir.join(".align52/project").is_dir() {
            return Ok(dir.into());
        }
        if dir.join(".git").exists() {
            break;
        }
    }
    Err(Fail(OUTSIDE, plan::NO_PROJECT.into()))
}

/// A rule's ground as the plan keeps it. In a Align52 terminal the service checks quoted words; outside one the
/// running Align52 does, before the command writes.
fn grounded(given: Ground, in_terminal: bool) -> Result<proto::RuleGround, Fail> {
    Ok(match given {
        Ground::Because(evidence) => proto::RuleGround::Because { evidence },
        Ground::Said(words) if in_terminal => proto::RuleGround::Said {
            words,
            thought: None,
            when: None,
        },
        Ground::Said(words) => super::passing::said(&words)?,
    })
}

fn execute(command: Command, outside_name: Option<String>) -> Result<(), Fail> {
    use proto::LiveWord::*;
    if command == Command::Where {
        return super::passing::location();
    }
    let (word, places) = match &command {
        Command::ReadAt(at) => (Reading, vec![at.clone()]),
        Command::Point(p) => (
            Reading,
            vec![
                p.place
                    .strip_prefix("board/")
                    .unwrap_or(&p.place)
                    .to_owned(),
            ],
        ),
        Command::Change { at, .. }
        | Command::Question { at, .. }
        | Command::Remove(at)
        | Command::Mark { at, .. }
        | Command::Ready(at)
        | Command::Note { at: Some(at), .. }
        | Command::Map { at, .. }
        | Command::Title { at, .. }
        | Command::Assume { at, .. }
        | Command::Scope { at, .. } => (Writing, vec![at.clone()]),
        Command::Pin { at, .. }
        | Command::Component { at, .. }
        | Command::Proof { at, .. }
        | Command::Group { at, .. } => (Drawing, vec![at.clone()]),
        Command::Show { at, .. } => (Drawing, at.iter().cloned().collect()),
        Command::Step { at, after, .. } => (
            Drawing,
            at.as_ref()
                .or(after.as_ref())
                .cloned()
                .into_iter()
                .collect(),
        ),
        Command::Join { from, to, .. } => (Drawing, vec![from.clone(), to.clone()]),
        Command::Choice { at, .. } => (Drawing, vec![at.clone()]),
        Command::Option { of, .. } => (Drawing, vec![of.clone()]),
        Command::Prove(at) => (Testing, vec![at.clone()]),
        Command::Part { name, .. } => (Drawing, vec![name.clone()]),
        Command::Purpose(_) | Command::Vision { .. } => (Writing, vec!["purpose".into()]),
        Command::Challenge(proto::ChallengeReport::Raise { at, .. }) => (Testing, vec![at.clone()]),
        Command::PointAction(proto::PointAction::Start { part }) => (Testing, vec![part.clone()]),
        Command::PointAction(proto::PointAction::Raise { at, .. }) => (Testing, vec![at.clone()]),
        Command::PointAction(
            proto::PointAction::Answer { point, .. }
            | proto::PointAction::Detail { point, .. }
            | proto::PointAction::Aside { point, .. }
            | proto::PointAction::Revise { point, .. }
            | proto::PointAction::Try { point },
        )
        | Command::Reopen(point) => (Testing, vec![point.uuid().to_string()]),
        Command::Challenge(_) => (Testing, vec![String::from("@worker")]),
        Command::TakeBack(id) => (Writing, vec![id.clone()]),
        Command::BoardFile(_) => (Drawing, vec!["board".into()]),
        _ => (Reading, vec![]),
    };
    let agent = outside_agent(outside_name.clone(), |k| std::env::var(k).ok()).ok();
    let mut signal = super::passing::Signal::new(word, places, agent);
    let result = perform(command, outside_name, &mut signal);
    signal.result(&result);
    result
}

fn perform(
    mut command: Command,
    outside_name: Option<String>,
    signal: &mut super::passing::Signal,
) -> Result<(), Fail> {
    if matches!(command, Command::Read | Command::ReadAt(_))
        && let Some(path) = std::env::var_os("ALIGN52_CHALLENGE_READING")
    {
        print!(
            "{}",
            std::fs::read_to_string(path).map_err(|e| failure(plan::read_error(e)))?
        );
        return Ok(());
    }
    if outside_name.is_some()
        && (std::env::var_os(super::SOCKET).is_some() || std::env::var_os(super::TOKEN).is_some())
    {
        return Err(Fail(
            USAGE,
            "The Align52 session already names its agent.".into(),
        ));
    }
    let in_terminal =
        std::env::var_os(super::SOCKET).is_some() || std::env::var_os(super::TOKEN).is_some();
    // “Proofs”: Align52 starts a proof beside the plan and records its outcome; outside its terminals nothing can.
    if !in_terminal && matches!(command, Command::Prove(_)) {
        return Err(Fail(
            USAGE,
            "A proof runs from an Align52 terminal, where Align52 starts it beside the plan and records its outcome.".into(),
        ));
    }
    // Outside a Align52 terminal no run is waiting for a return: the named
    // agent raises its point straight into the plan.
    if !in_terminal
        && !super::returns::queued()
        && let Command::Challenge(proto::ChallengeReport::Raise {
            at,
            kind,
            words,
            detail,
        }) = command
    {
        command = Command::PointAction(proto::PointAction::Raise {
            at,
            kind,
            words,
            detail,
        });
    }
    match command {
        Command::Challenge(report) => {
            return super::returns::send(super::returns::Return::Challenge(report));
        }
        Command::Point(pointer) => {
            return super::returns::send(super::returns::Return::Point(pointer));
        }
        _ => {}
    }
    let _bound = in_terminal.then(|| Bound::new(super::UNREACHABLE.into()));
    let mut client = if in_terminal {
        Some(super::session("project", vec![])?)
    } else {
        None
    };
    let cwd = std::env::current_dir().map_err(|e| failure(plan::read_error(e)))?;
    if let Command::Show { at, says, .. } = &command {
        plan::picture_fields(
            at.as_deref().unwrap_or_default(),
            says.as_deref().unwrap_or_default(),
        )
        .map_err(failure)?;
    }
    let root = match &mut client {
        Some(c) => PathBuf::from(rpc::<call::PlanFolder>(c, &proto::Empty {})?),
        None => outside(&cwd)?,
    };
    // “The project's folder”: a terminal reads the snapshot to resolve names.
    // The service owns every write and its lock. A terminal can read the plan
    // even when its sandbox gives it no writable shared temporary directory.
    let plan = if client.is_some() {
        plan::Plan::load_drafts(
            &root,
            std::env::var_os("ALIGN52_DATA").as_deref().map(Path::new),
        )
    } else {
        plan::locked(&root, Ok)
    }
    .map_err(failure)?;
    let elements = plan.elements();
    let resolve = |name: &str| plan::resolve(&elements, name).map_err(failure);
    let part_key = |at: &str| -> Result<String, Fail> {
        let part = resolve(at)?;
        if part.body != ElementBody::Part {
            return Err(Fail(FAILED, format!("{at} is not a part.")));
        }
        Ok(part.key.clone())
    };
    let attributed = !matches!(
        command,
        Command::Read | Command::ReadAt(_) | Command::Record(_) | Command::Unmapped
    );
    let outside_writer = if !in_terminal && attributed {
        outside_agent(outside_name, |key| std::env::var(key).ok())?
    } else {
        outside_name.unwrap_or_else(|| "external".into())
    };
    let author = PlanAuthor::Agent {
        agent: outside_writer.clone(),
    };
    // “Two drawings”: an option taken writes its rule, then its choice; the second write expects the plan as the first
    // left it.
    let rev = std::cell::Cell::new(plan.rev);
    let mut write = |client: &mut Option<Client>, edit| -> Result<(), Fail> {
        let element = match &edit {
            PlanEdit::Write { element, .. } => Some(element),
            PlanEdit::Remove { at } => elements.iter().find(|element| element.key == *at),
            PlanEdit::Picture { .. } => None,
        };
        let mut landed = None;
        if let Some(element) = element {
            let parent = match &element.body {
                ElementBody::Vision => Some("purpose".into()),
                body => plan::challenge::parent(body).map(str::to_owned),
            };
            signal.at(std::iter::once(element.key.clone())
                .chain(parent.clone())
                .collect());
            landed = if matches!(edit, PlanEdit::Remove { .. }) {
                parent
            } else {
                Some(element.key.clone())
            };
        }
        let words = match &edit {
            PlanEdit::Write { element, .. } => format!("Wrote {} ({}).", element.name, element.key),
            PlanEdit::Remove { at } => format!("Removed {at}."),
            PlanEdit::Picture { at, picture } => format!("Placed {} on {at}.", picture.file),
        };
        if let Some(c) = client {
            rpc::<call::PlanWrite>(
                c,
                &proto::EditPlan {
                    project_id: None,
                    if_rev: Some(rev.get()),
                    edit,
                },
            )?;
        } else {
            plan::locked(&root, |p| {
                p.check(Some(rev.get()))?;
                p.authored(&edit, &author)
            })
            .map_err(failure)?;
        }
        if let Some(at) = landed {
            signal.at(vec![at]);
        }
        println!("{words}");
        Ok(())
    };
    match command {
        Command::BoardFile(file) => {
            let raw = std::fs::read(&file)
                .map_err(|e| Fail(FAILED, format!("Cannot read board edit {file}: {e}")))?;
            let args = serde_json::from_slice::<proto::EditBoard>(&raw)
                .map_err(|e| Fail(USAGE, format!("Invalid board edit: {e}")))?;
            let mut places = args.remove.clone();
            for item in args.put.iter().chain(
                args.remove
                    .iter()
                    .filter_map(|at| plan.board_place(at).ok()),
            ) {
                places.push(item.key.clone());
                places.extend(item.part.clone());
                if let Some(proto::PinBody::Line { from, to, .. }) =
                    item.pin.as_ref().map(|pin| &pin.body)
                {
                    places.extend([from.clone(), to.clone()]);
                }
            }
            signal.at(places);
            let receipt = match &mut client {
                Some(c) => rpc::<call::BoardWrite>(c, &args)?,
                None => plan::locked(&root, |p| p.write_board(args, &author)).map_err(failure)?,
            };
            println!("Wrote the board ({}).", receipt.record);
        }
        Command::TakeBack(record) => {
            if let Ok(places) = plan.record_places(&record) {
                signal.at(places);
            }
            let w = match &mut client {
                Some(c) => rpc::<call::PlanTakeBack>(
                    c,
                    &proto::TakeBackWrite {
                        project_id: None,
                        record: record.clone(),
                    },
                )?,
                None => plan::locked(&root, |p| p.take_back(&record, &author)).map_err(failure)?,
            };
            println!("Took back {record} ({}).", w.at);
        }
        Command::Mark { at, agreed } => {
            let at = resolve(&at)?.key.clone();
            if let Some(c) = &mut client {
                rpc::<call::PlanMarkAgreement>(
                    c,
                    &proto::MarkAgreement {
                        project_id: None,
                        at: at.clone(),
                        agreed,
                        if_rev: plan.rev,
                    },
                )?;
            } else {
                plan::locked(&root, |p| {
                    p.check(Some(plan.rev))?;
                    p.mark(&at, agreed, &author)
                })
                .map_err(failure)?;
            }
            println!(
                "{} {at}.",
                if agreed {
                    "Marked agreed on"
                } else {
                    "Cleared agreement on"
                }
            );
        }
        Command::Remove(at) => {
            // A pin or a note on the board is listed by its key like an element.
            let key = match plan.board_place(&at) {
                Ok(item) if item.pin.is_some() => item.key.clone(),
                _ => resolve(&at)?.key.clone(),
            };
            return write(&mut client, PlanEdit::Remove { at: key });
        }
        Command::Ready(at) => {
            let mut element = resolve(&at)?.clone();
            let ElementBody::Package { package, .. } = &mut element.body else {
                return Err(Fail(FAILED, format!("{at} is not a package.")));
            };
            package.state = proto::PackageState::Ready;
            return write(
                &mut client,
                PlanEdit::Write {
                    element,
                    after: None,
                },
            );
        }
        Command::PointAction(_) | Command::Reopen(_) => {
            let action = match command {
                Command::PointAction(proto::PointAction::Start { part }) => {
                    proto::PointAction::Start {
                        part: resolve(&part)?.key.clone(),
                    }
                }
                Command::PointAction(proto::PointAction::Raise {
                    at,
                    kind,
                    words,
                    detail,
                }) => proto::PointAction::Raise {
                    at: resolve(&at)?.key.clone(),
                    kind,
                    words,
                    detail,
                },
                Command::PointAction(a) => a,
                Command::Reopen(point) => {
                    let expected = plan.point_resolution(point).map_err(failure)?;
                    proto::PointAction::Revise {
                        point,
                        expected,
                        resolution: proto::ChallengeState::Open,
                    }
                }
                _ => unreachable!(),
            };
            if let Some(c) = &mut client {
                rpc::<call::ChallengeChange>(
                    c,
                    &proto::ChangeChallenge {
                        project_id: None,
                        action,
                    },
                )?;
            } else {
                let raised =
                    plan::locked(&root, |p| p.change_point(action, &author)).map_err(failure)?;
                if let Some(point) = raised {
                    println!("Raised the point {}.", point.uuid());
                    return Ok(());
                }
            }
            println!("Recorded the challenge action.");
        }
        Command::Unmapped => {
            for p in crate::registry::unmapped(&root).map_err(failure)? {
                println!("{p}");
            }
        }
        Command::Map { path, symbol, at } => {
            let code = match symbol {
                Some(name) => proto::CodePiece::Symbol { path, name },
                None if path.ends_with('/') => proto::CodePiece::Folder { path },
                None => proto::CodePiece::File { path },
            };
            let at = resolve(&at)?.key.clone();
            if let Some(c) = &mut client {
                rpc::<call::RegistryMap>(
                    c,
                    &proto::MapCode {
                        project_id: None,
                        code,
                        at: at.clone(),
                    },
                )?;
            } else {
                crate::registry::assign(&root, &root, code, &at, &outside_writer, None)
                    .map_err(failure)?;
            }
            println!("Mapped code to {at}.");
        }
        Command::Change { at, says, ground } => {
            let mut element = resolve(&at)?.clone();
            element.text = plan::nonblank("sentence", &says).map_err(failure)?.into();
            if let Some(given) = ground {
                let ElementBody::Decision { ground, .. } = &mut element.body else {
                    return Err(Fail(USAGE, "Only a rule has a ground.".into()));
                };
                *ground = Some(grounded(given, client.is_some())?);
            }
            if matches!(element.body, ElementBody::Question { .. }) {
                element.name.clone_from(&element.text);
            }
            let edit = PlanEdit::Write {
                element,
                after: None,
            };
            return write(&mut client, edit);
        }
        Command::Record(decisions) => {
            let mut args = proto::ReadRecord {
                project_id: None,
                before: None,
                decisions,
            };
            loop {
                let page = match &mut client {
                    Some(c) => rpc::<call::PlanRecord>(c, &args)?,
                    None => plan::locked(&root, |p| p.record_page(&args)).map_err(failure)?,
                };
                for row in page.lines {
                    println!("{}", serde_json::to_string(&row).unwrap());
                }
                args.before = page.next;
                if args.before.is_none() {
                    break;
                }
            }
        }
        Command::Read | Command::ReadAt(_) => {
            if matches!(command, Command::Read)
                && let Some(c) = &mut client
            {
                let changes = rpc::<call::SessionPlanChanges>(c, &proto::Empty {})?;
                if !changes.changes.is_empty() {
                    println!("{}", crate::plan_runs::message(&changes));
                }
            }
            let facts = match &mut client {
                Some(c) => {
                    let mut request = proto::ReadStages {
                        project_id: None,
                        after: None,
                    };
                    let mut facts = rpc::<call::PlanFacts>(c, &request)?;
                    while let Some(after) = facts.next.take() {
                        request.after = Some(after);
                        let page = rpc::<call::PlanFacts>(c, &request)?;
                        facts.parts.extend(page.parts);
                        facts.next = page.next;
                    }
                    facts
                }
                None => plan.stage_facts(&[]),
            };
            if let Command::ReadAt(at) = command {
                // An entry is read as itself; a part or the purpose with its card and what it holds.
                if let Ok(entry) = resolve(&at)
                    && (plan.board_place(&entry.key).is_err()
                        || !matches!(entry.body, ElementBody::Part | ElementBody::Purpose))
                {
                    println!("{} ({})\n{}", entry.name, entry.key, entry.text);
                    for line in plan.entry_details(entry) {
                        println!("{line}");
                    }
                    for line in plan.proof_words(entry) {
                        println!("{line}");
                    }
                    for pic in &entry.pictures {
                        println!("{} ({})", pic.sentence, pic.file);
                    }
                    if let Some(board) = plan.canvas_text(&entry.key) {
                        println!("{board}");
                    }
                    return Ok(());
                }
                // “Same page”: a board the app draws inside a part, in words.
                if let Some(board) = plan.canvas_text(&at) {
                    println!("{board}");
                    return Ok(());
                }
                let key = plan.board_place(&at).map_err(failure)?.key.clone();
                let pins = plan.pins_text(&at).map_err(failure)?;
                print!("{}", plan::stages::words(&facts, Some(&key)));
                println!("{pins}");
                let points = plan.challenge_words(Some(&key));
                if !points.is_empty() {
                    println!("{points}");
                }
            } else {
                print!("{}\n{}", plan.markdown(), plan::stages::words(&facts, None));
                // “Proofs”: how each proof's last run went.
                for e in elements.iter().filter(|e| plan.last_run(&e.key).is_some()) {
                    for line in plan
                        .proof_words(e)
                        .into_iter()
                        .filter(|l| !l.starts_with("Run by"))
                    {
                        println!("{} ({}): {line}", e.name, e.key);
                    }
                }
                let points = plan.challenge_words(None);
                if !points.is_empty() {
                    println!("{points}");
                }
                for line in plan.board_notes() {
                    println!("{line}");
                }
            }
        }
        Command::Join {
            from,
            to,
            relation,
            says,
        } => {
            let args = proto::JoinBoard {
                from,
                to,
                relation,
                says,
                if_rev: plan.rev,
            };
            let key = match &mut client {
                Some(c) => rpc::<call::BoardJoin>(c, &args)?,
                None => plan::locked(&root, |p| p.join(args, author)).map_err(failure)?,
            };
            println!("{key}");
        }
        Command::Pin {
            file,
            value,
            at,
            says,
            group,
        } => {
            let path = cwd.join(&value);
            if file == Some(true) && !path.is_file() {
                return Err(Fail(
                    FAILED,
                    format!("The pin file {} is missing or unreadable.", path.display()),
                ));
            }
            let args = proto::PinAt {
                file: file
                    .unwrap_or_else(|| path.is_file())
                    .then(|| path.to_string_lossy().into_owned()),
                words: value,
                at,
                says,
                if_rev: plan.rev,
                group,
            };
            let key = match &mut client {
                Some(c) => rpc::<call::BoardPinAt>(c, &args)?,
                None => plan::locked(&root, |p| p.pin_at(args, author)).map_err(failure)?,
            };
            signal.at(vec![key.clone()]);
            println!("{key}");
        }
        Command::Show {
            file,
            at,
            says,
            group,
        } => {
            let at = resolve(&at.unwrap_or_default())?.key.clone();
            let args = PlacePicture {
                project_id: None,
                terminal: None,
                at,
                file: file.clone(),
                cwd: Some(cwd.to_string_lossy().into_owned()),
                sentence: says.unwrap_or_default(),
                group,
            };
            let written = match &mut client {
                Some(c) => rpc::<call::PictureWrite>(c, &args)?,
                None => plan::locked(&root, |p| {
                    let source = cwd.join(file).canonicalize().map_err(plan::read_error)?;
                    // Compare canonical with canonical: on Windows a canonical path carries the `\\?\` prefix,
                    // on macOS a temp folder resolves through /private.
                    let inside =
                        |base: &Path| base.canonicalize().is_ok_and(|b| source.starts_with(b));
                    if !inside(&root)
                        && !crate::isolate::Git::worker_project(&cwd)
                            .is_some_and(|main| main == root && inside(&cwd))
                    {
                        return Err(proto::Error::new(
                            proto::Code::Denied,
                            "The picture is outside this project and its worker's copy.",
                        ));
                    }
                    plan::write_picture(&p, &source, &args, &author)
                })
                .map_err(failure)?,
            };
            signal.at(vec![written.picture.file.clone()]);
            println!("Placed {} on {}.", written.picture.file, written.write.at);
        }
        Command::Title { at, title } => {
            let edit = plan.title_edit(&at, title).map_err(failure)?;
            signal.at(vec![at.clone()]);
            match &mut client {
                Some(c) => rpc::<call::BoardWrite>(c, &edit)?,
                None => plan::locked(&root, |p| p.write_board(edit, &author)).map_err(failure)?,
            };
            println!(
                "Placed {at} as {}.",
                if title { "a title" } else { "a badge" }
            );
        }
        Command::Prove(at) => {
            let proof = resolve(&at)?;
            if !matches!(proof.body, ElementBody::Proof { .. }) {
                return Err(Fail(FAILED, format!("{at} is not a proof.")));
            }
            let Some(c) = &mut client else {
                return Err(Fail(USAGE, "A proof runs from an Align52 terminal.".into()));
            };
            let terminal = proto::TerminalId::mint();
            let runs = rpc::<call::PlanProve>(
                c,
                &proto::ProveProof {
                    project_id: None,
                    proof: proof.key.clone(),
                    terminal,
                    seen: None,
                },
            )?;
            if runs == terminal {
                println!(
                    "{} runs in a terminal of its own beside the plan. Its outcome shows on its board and in align52 project read --at {} once it ends.",
                    proof.name, proof.key
                );
            } else {
                println!(
                    "{} runs already. Its outcome shows on its board and in align52 project read --at {} once that run ends.",
                    proof.name, proof.key
                );
            }
        }
        Command::Proof {
            name,
            at,
            run,
            says,
            group,
        } => {
            let part = part_key(&at)?;
            let name = plan::nonblank("name", &name).map_err(failure)?.to_owned();
            let element = PlanElement {
                author: None,
                key: plan.fresh_key(&plan::scoped_prefix("proofs", &part), &name),
                name,
                text: plan::nonblank("sentence", &says).map_err(failure)?.into(),
                body: ElementBody::Proof {
                    part: part.clone(),
                    run: plan::nonblank("command", &run).map_err(failure)?.into(),
                    run_by: None,
                },
                pictures: vec![],
            };
            let Some(group) = group else {
                return write(
                    &mut client,
                    PlanEdit::Write {
                        element,
                        after: None,
                    },
                );
            };
            // The proof and the group its board stands in are one write.
            let words = format!("Wrote {} ({}).", element.name, element.key);
            let edit = proto::EditBoard {
                action: None,
                plan: Some(vec![PlanEdit::Write {
                    element: element.clone(),
                    after: None,
                }]),
                restore_order: None,
                project_id: None,
                if_rev: plan.rev,
                put: vec![plan::canvas_item(&element.key, &part, Some(group))],
                remove: vec![],
            };
            signal.at(vec![element.key.clone(), part]);
            match &mut client {
                Some(c) => rpc::<call::BoardWrite>(c, &edit)?,
                None => plan::locked(&root, |p| p.write_board(edit, &author)).map_err(failure)?,
            };
            println!("{words}");
        }
        Command::Choice { question, at } => {
            let part = part_key(&at)?;
            plan::nonblank("question", &question).map_err(failure)?;
            let key = plan.fresh_key(&plan::scoped_prefix("choices", &part), &question);
            write(
                &mut client,
                PlanEdit::Write {
                    element: PlanElement {
                        author: None,
                        key: key.clone(),
                        name: question.clone(),
                        text: question,
                        body: ElementBody::Choice {
                            part,
                            options: vec![],
                        },
                        pictures: vec![],
                    },
                    after: None,
                },
            )?;
            return not_drawn(&root, client.is_some(), &key);
        }
        Command::Option {
            name,
            of,
            says,
            took,
            ground,
            became,
        } => {
            let became = became
                .map(|b| {
                    let entry = resolve(&b)?;
                    match entry.body {
                        ElementBody::Decision { .. } | ElementBody::Assumption { .. } => {
                            Ok(entry.key.clone())
                        }
                        _ => Err(Fail(
                            FAILED,
                            format!("{b} is neither a rule nor an assumption."),
                        )),
                    }
                })
                .transpose()?;
            let mut choice = resolve(&of)?.clone();
            let ElementBody::Choice { options, .. } = &mut choice.body else {
                return Err(Fail(FAILED, format!("{of} is not a choice.")));
            };
            let name = plan::nonblank("option", &name).map_err(failure)?.to_owned();
            let live = |key: &Option<String>| {
                key.as_deref().is_some_and(|k| {
                    elements.iter().any(|e| {
                        e.key == k
                            && matches!(
                                e.body,
                                ElementBody::Decision { .. } | ElementBody::Assumption { .. }
                            )
                    })
                })
            };
            let at = match options
                .iter()
                .position(|o| plan::slug_of(&o.name) == plan::slug_of(&name))
            {
                Some(at) => at,
                None => {
                    options.push(ChoiceOption {
                        name: name.clone(),
                        says: String::new(),
                        became: None,
                    });
                    options.len() - 1
                }
            };
            options[at].name = name.clone();
            if let Some(says) = says {
                options[at].says = says;
            }
            if took || became.is_some() {
                if let Some(other) = options
                    .iter()
                    .enumerate()
                    .find(|(i, o)| *i != at && live(&o.became))
                    .map(|(_, o)| o.name.clone())
                {
                    return Err(Fail(
                        FAILED,
                        format!(
                            "“{}” took “{other}”: a choice takes one option. Take back its rule or assumption first.",
                            choice.name
                        ),
                    ));
                }
                if live(&options[at].became) && became.is_none() {
                    return Err(Fail(FAILED, format!("“{name}” was taken already.")));
                }
                for o in options.iter_mut() {
                    o.became = None;
                }
            }
            if let Some(key) = became {
                options[at].became = Some(key);
            } else if took {
                // The option taken becomes a rule with its ground, or without one an assumption; it stands at its
                // choice.
                let (prefix, body) = match ground {
                    Some(given) => (
                        "decided",
                        ElementBody::Decision {
                            at: Some(choice.key.clone()),
                            ground: Some(grounded(given, client.is_some())?),
                        },
                    ),
                    None => (
                        "assumed",
                        ElementBody::Assumption {
                            at: choice.key.clone(),
                        },
                    ),
                };
                let key = plan.fresh_key(prefix, &name);
                write(
                    &mut client,
                    PlanEdit::Write {
                        element: PlanElement {
                            author: None,
                            key: key.clone(),
                            name: name.clone(),
                            text: name.clone(),
                            body,
                            pictures: vec![],
                        },
                        after: None,
                    },
                )?;
                rev.set(reloaded(&root, client.is_some())?.rev);
                let ElementBody::Choice { options, .. } = &mut choice.body else {
                    unreachable!("a choice")
                };
                options[at].became = Some(key);
            }
            let key = choice.key.clone();
            write(
                &mut client,
                PlanEdit::Write {
                    element: choice,
                    after: None,
                },
            )?;
            return not_drawn(&root, client.is_some(), &key);
        }
        Command::Question { at, question } => {
            let at = resolve(&at)?.key.clone();
            {
                plan::nonblank("question", &question).map_err(failure)?;
                let key = plan::new_key("open", &question, &elements);
                return write(
                    &mut client,
                    PlanEdit::Write {
                        element: PlanElement {
                            author: None,
                            key,
                            name: question.clone(),
                            text: question,
                            body: ElementBody::Question { at },
                            pictures: vec![],
                        },
                        after: None,
                    },
                );
            }
        }
        command => {
            let (name, says, body, after, prefix) = match command {
                Command::Scope {
                    name,
                    at,
                    says,
                    kind,
                } => {
                    let part = resolve(&at)?;
                    if part.body != ElementBody::Part {
                        return Err(Fail(FAILED, format!("{at} is not a part.")));
                    }
                    let at = part.key.clone();
                    let slug = at.strip_prefix("part/").unwrap_or(&at);
                    let (prefix, body) = match kind {
                        ScopeKind::State(group) => (
                            format!("states/{slug}"),
                            ElementBody::State {
                                part: at,
                                group,
                                ties: vec![],
                            },
                        ),
                        ScopeKind::Look(tokens) => (
                            format!("look/{slug}"),
                            ElementBody::Look {
                                at: Some(at),
                                tokens,
                            },
                        ),
                        ScopeKind::Package(mut package) => {
                            for dep in &mut package.depends_on {
                                *dep = resolve(dep)?.key.clone();
                            }
                            if name.starts_with("package/") {
                                let mut element = resolve(&name)?.clone();
                                let ElementBody::Package {
                                    package: old,
                                    follows,
                                    ..
                                } = &element.body
                                else {
                                    return Err(Fail(FAILED, format!("{name} is not a package.")));
                                };
                                package.state = old.state;
                                package.kept_with_picture = old.kept_with_picture;
                                // Where the person put it among its part's packages stays.
                                let follows = follows.clone();
                                element.body = ElementBody::Package {
                                    part: at,
                                    package: Box::new(package),
                                    follows,
                                };
                                element.text = says;
                                return write(
                                    &mut client,
                                    PlanEdit::Write {
                                        element,
                                        after: None,
                                    },
                                );
                            }
                            (
                                "package".into(),
                                ElementBody::Package {
                                    part: at,
                                    package: Box::new(package),
                                    follows: None,
                                },
                            )
                        }
                    };
                    (name, Some(says), body, None, prefix)
                }
                Command::Note { at, text, ground } => {
                    let at = at
                        .map(|at| resolve(&at).map(|e| e.key.clone()))
                        .transpose()?;
                    let ground = ground
                        .map(|given| grounded(given, client.is_some()))
                        .transpose()?;
                    (
                        text,
                        None,
                        ElementBody::Decision { at, ground },
                        None,
                        "decided".into(),
                    )
                }
                Command::Purpose(says) => (
                    "Purpose".into(),
                    Some(says),
                    ElementBody::Purpose,
                    None,
                    String::new(),
                ),
                Command::Vision { slug, name, says } => (
                    name,
                    Some(says),
                    ElementBody::Vision,
                    None,
                    format!("vision/{slug}"),
                ),
                Command::Part { name, says } => {
                    (name, says, ElementBody::Part, None, "part".into())
                }
                Command::Component {
                    name,
                    at,
                    says,
                    group,
                } => {
                    let part = part_key(&at)?;
                    (
                        name,
                        says,
                        ElementBody::Component {
                            part: part.clone(),
                            group,
                            ties: vec![],
                        },
                        None,
                        plan::scoped_prefix("components", &part),
                    )
                }
                Command::Group { name, at } => {
                    let part = part_key(&at)?;
                    (
                        name,
                        None,
                        ElementBody::Group { part: part.clone() },
                        None,
                        plan::scoped_prefix("groups", &part),
                    )
                }
                Command::Assume { at, text } => (
                    text,
                    None,
                    ElementBody::Assumption {
                        at: resolve(&at)?.key.clone(),
                    },
                    None,
                    "assumed".into(),
                ),
                Command::Step {
                    name,
                    says,
                    at,
                    after,
                    flow,
                    by,
                    with,
                } => {
                    let with = with
                        .as_deref()
                        .map(|w| resolve(w).map(|e| e.key.clone()))
                        .transpose()?;
                    let preceding = after.as_deref().map(resolve).transpose()?;
                    // A step after a step of a named flow continues that flow unless --in names another.
                    let mut flow = flow;
                    let from = match preceding {
                        Some(PlanElement {
                            body:
                                ElementBody::Step {
                                    part, flow: before, ..
                                },
                            ..
                        }) => {
                            if flow.is_none() {
                                flow.clone_from(before);
                            }
                            Some(part)
                        }
                        Some(_) => {
                            return Err(Fail(FAILED, format!("{} is not a step.", after.unwrap())));
                        }
                        None => None,
                    };
                    let part = match at {
                        Some(ref at) => {
                            let part = resolve(at)?;
                            if part.body != ElementBody::Part {
                                return Err(Fail(FAILED, format!("{at} is not a part.")));
                            }
                            if from.is_some_and(|key| *key != part.key) {
                                return Err(Fail(
                                    FAILED,
                                    format!("The step {} does not belong to {at}.", after.unwrap()),
                                ));
                            }
                            &part.key
                        }
                        None => from.expect("an anchor was parsed"),
                    };
                    let prefix = format!("flow/{}", part.strip_prefix("part/").unwrap_or(part));
                    (
                        name,
                        says,
                        ElementBody::Step {
                            part: part.clone(),
                            flow,
                            ties: vec![],
                            by,
                            with,
                        },
                        preceding.map(|e| e.key.clone()),
                        prefix,
                    )
                }
                _ => unreachable!(),
            };
            let name = plan::nonblank("name", &name).map_err(failure)?.to_owned();
            let text = plan::nonblank("sentence", says.as_deref().unwrap_or(&name))
                .map_err(failure)?
                .to_owned();
            let key = if body == ElementBody::Purpose {
                "purpose".into()
            } else if body == ElementBody::Vision {
                prefix
            } else {
                plan.fresh_key(&prefix, &name)
            };
            let element = PlanElement {
                author: None,
                key: key.clone(),
                name: name.clone(),
                body,
                text,
                pictures: vec![],
            };
            // “Two drawings”: a step of who does what stands where it can be drawn truthfully.
            let lanes = matches!(&element.body, ElementBody::Step { by: Some(_), .. });
            if let ElementBody::Step { part, flow, .. } = &element.body
                && lanes
            {
                let before = plan.flow_steps(part, flow.as_deref());
                let mut steps = before.clone();
                let at = after
                    .as_ref()
                    .and_then(|a| steps.iter().position(|s| s.key == *a))
                    .map_or(steps.len(), |i| i + 1);
                steps.insert(at, &element);
                if let (true, Err(why)) = (plan::lanes_of(&before).is_ok(), plan::lanes_of(&steps))
                {
                    return Err(Fail(FAILED, why));
                }
            }
            let edit = PlanEdit::Write { element, after };
            write(&mut client, edit)?;
            if lanes {
                return not_drawn(&root, client.is_some(), &key);
            }
            return Ok(());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parsed(args: &[&str]) -> Command {
        parse(args.iter().map(OsString::from).collect())
            .unwrap_or_else(|Fail(_, why)| panic!("{why}"))
    }

    #[test]
    fn one_active_tool_supplies_the_outside_name_and_an_explicit_name_resolves_ambiguity() {
        let marker =
            |key: &str| matches!(key, "CODEX_THREAD_ID" | "CLAUDECODE").then(|| "1".into());
        assert_eq!(outside_agent(None, marker).err().unwrap().0, USAGE);
        assert_eq!(
            outside_agent(Some("droid".into()), marker).ok().as_deref(),
            Some("droid")
        );
        assert_eq!(
            outside_agent(None, |key| (key == "CODEX_THREAD_ID")
                .then(|| "thread".into()))
            .ok()
            .as_deref(),
            Some("codex")
        );
    }

    #[test]
    fn the_step_keeps_its_part_anchor_and_sentence() {
        assert_eq!(
            parsed(&[
                "step",
                "Agree",
                "--at",
                "Project surface",
                "--after",
                "Point",
                "--says",
                "The person takes the picture."
            ]),
            Command::Step {
                name: "Agree".into(),
                at: Some("Project surface".into()),
                after: Some("Point".into()),
                says: Some("The person takes the picture.".into()),
                flow: None,
                by: None,
                with: None,
            }
        );
    }

    #[test]
    fn a_question_has_a_place_and_words() {
        assert_eq!(
            parsed(&["question", "--at", "Send off", "Who starts work?",]),
            Command::Question {
                at: "Send off".into(),
                question: "Who starts work?".into(),
            }
        );
    }
    #[test]
    fn codex_receipts_recognize_a_quoted_checkout_executable() {
        let input = serde_json::json!({"cmd": r#""/tmp/Tea card/align52-aarch64-apple-darwin" project show draw.svg"#});
        assert!(super::ran_project_command(&input, "show"));
        assert!(super::ran_project_command(
            &serde_json::json!("align52 project --as Nova show draw.svg"),
            "show"
        ));
        assert!(!super::ran_project_command(&input, "point"));
        assert!(!super::ran_project_command(
            &serde_json::json!("another-align52 project show draw.svg"),
            "show"
        ));
    }
}
