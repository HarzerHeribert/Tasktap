//! “Packages, send-off and results”: the session token identifies the speaker.
//! A confirmation is read back by the core before the worker can start.
use super::{FAILED, Fail, USAGE, ended, exit, session, waited, words};
use std::{ffi::OsString, io::Read, process::ExitCode};
use tasktap_proto::*;

const MESSAGE: &str = "tasktap message <handoff|heads-up|claim> <package-key> <text>\ntasktap message read <package-key>";
/// Deprecated. Package A removes the confirmation branch of build and the waits spelling.
const PACKAGE: &str = "tasktap package build <package-key>\ntasktap package result <result-id>\ntasktap package undo <result-id> <turn-index>\nThe worker comes from Builds packages in Settings.\ntasktap package report\nSupply one JSON object on standard input. Include at least one sentence in built or waits. learned also takes a list of sentences. Each entry in turned describes a change from the plan with text and an optional undo edit. plan_changes takes a list of edits. matches_picture takes true, false or null. Omitted lists are empty. The open list names unresolved points and takes precedence over waits.\nExample: {\"built\":[\"The timer plays a chime.\"]}";
pub fn run(role: &str, args: Vec<OsString>) -> ExitCode {
    let help = if role == "message" { MESSAGE } else { PACKAGE };
    if args.as_slice() == ["--help"]
        || (role == "package"
            && (args.as_slice() == ["build", "--help"]
                || args.as_slice() == ["report", "--help"]
                || args.as_slice() == ["undo", "--help"]
                || args.as_slice() == ["result", "--help"]))
    {
        println!("{help}");
        return ExitCode::SUCCESS;
    }
    if role == "message"
        && let [command, flag] = args.as_slice()
        && flag == "--help"
        && matches!(
            command.to_str(),
            Some("read" | "handoff" | "heads-up" | "claim")
        )
    {
        if command == "read" {
            println!("tasktap message read <package-key>");
        } else {
            println!("tasktap message {} <package-key> <text>", command.display());
        }
        return ExitCode::SUCCESS;
    }
    exit((|| {
        let args = words(args)?;
        let args: Vec<_> = args.iter().map(String::as_str).collect();
        let connect = || session(role, vec![]);
        let refused = |e: Error| Fail(FAILED, e.message);
        match (role, args.as_slice()) {
            ("message", ["read", key]) => {
                let mut client = connect()?;
                let mut request = ReadPackageMessages {
                    project_id: None,
                    package: (*key).into(),
                    after: None,
                };
                loop {
                    let page = client
                        .call::<call::PackageMessages>(&request)
                        .map_err(ended)?
                        .map_err(refused)?;
                    for m in page.messages {
                        println!(
                            "{} {}: {}",
                            m.agent,
                            match m.message.kind {
                                MessageKind::Claim => "Claim",
                                MessageKind::Handoff => "Handoff",
                                MessageKind::HeadsUp => "Heads-up",
                            },
                            m.message.text
                        );
                    }
                    request.after = page.next;
                    if request.after.is_none() {
                        break;
                    }
                }
            }
            ("message", [kind, key, text]) => {
                let kind = match *kind {
                    "handoff" => MessageKind::Handoff,
                    "heads-up" => MessageKind::HeadsUp,
                    "claim" => MessageKind::Claim,
                    _ => return Err(Fail(USAGE, help.into())),
                };
                connect()?
                    .call::<call::PackagePost>(&PostMessage {
                        kind,
                        package: (*key).into(),
                        text: (*text).into(),
                    })
                    .map_err(ended)?
                    .map_err(refused)?;
            }
            ("package", ["result", id]) => {
                let result = serde_json::from_value((*id).into())
                    .map_err(|_| Fail(USAGE, "Use the package result’s UUID.".into()))?;
                let report = connect()?
                    .call::<call::PackageReadResult>(&Ref { id: result })
                    .map_err(ended)?
                    .map_err(refused)?;
                println!("{}", serde_json::to_string(&report).unwrap());
            }
            ("package", ["undo", id, index]) => {
                let result = serde_json::from_value((*id).into())
                    .map_err(|_| Fail(USAGE, "Use the package result’s UUID.".into()))?;
                let index = index
                    .parse()
                    .map_err(|_| Fail(USAGE, "Use the turn’s zero-based index.".into()))?;
                connect()?
                    .call::<call::PackageRevertTurn>(&RevertTurn { result, index })
                    .map_err(ended)?
                    .map_err(refused)?;
                println!("Undid turn {index} of {id}.");
            }
            ("package", ["report"]) => {
                let mut bytes = Vec::new();
                std::io::stdin()
                    .take(MAX_TEXT as u64 + 1)
                    .read_to_end(&mut bytes)
                    .map_err(|e| {
                        Fail(
                            USAGE,
                            format!(
                                "Cannot read the report: {e}. See tasktap package report --help."
                            ),
                        )
                    })?;
                if bytes.len() > MAX_TEXT {
                    return Err(Fail(
                        USAGE,
                        format!(
                            "Shorten the report to {MAX_TEXT} bytes. See tasktap package report --help."
                        ),
                    ));
                }
                let report = serde_json::from_slice(&bytes).map_err(|e| {
                    Fail(
                        USAGE,
                        format!("Invalid report: {e}. See tasktap package report --help."),
                    )
                })?;
                super::returns::send(super::returns::Return::Package(report))?;
            }
            ("package", ["build", key]) => {
                let a = DispatchPackage {
                    package: (*key).into(),
                    attempt: AttemptId::mint(),
                };
                let mut c = connect()?;
                let reply = c.call::<call::PackageDispatch>(&a).map_err(ended)?;
                let id = match reply {
                    Err(e)
                        if e.code == Code::Denied
                            && e.message == "Ask the person before sending off this package." =>
                    {
                        let ask = Ask {
                            request: crate::packages::send_request(&a),
                            kind: QuestionKind::Confirm,
                            prompt: crate::packages::send_prompt(&a),
                            detail: None,
                            source: None,
                        };
                        if waited(&mut c, &ask)?.response != Response::Affirm {
                            return Err(Fail(FAILED, "The person declined the build.".into()));
                        }
                        c.call::<call::PackageDispatch>(&a)
                            .map_err(ended)?
                            .map_err(refused)?
                    }
                    other => other.map_err(refused)?,
                };
                println!("{}", id.uuid());
            }
            _ => return Err(Fail(USAGE, help.into())),
        }
        Ok(())
    })())
}
