//! The argument contract for “The project's folder”. The plan in the core
//! (package 1) supplies the operation for each parsed command.

use super::{FAILED, Fail, Flags, USAGE, exit};
use std::ffi::OsString;
use std::process::ExitCode;

pub const HELP: &str = "Usage:
  tasktap project read
  tasktap project propose part <name> [--says <sentence>]
  tasktap project propose step <name> [--at <part>] [--after <step>] [--says <sentence>]
  tasktap project ask --at <element> <question> [--answer <choice>]...
  tasktap project show <file> --at <element> --says <sentence>

A step needs a part or a preceding step. An element can be named by its heading or its key.";

#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    Read,
    ProposePart {
        name: String,
        says: Option<String>,
    },
    ProposeStep {
        name: String,
        at: Option<String>,
        after: Option<String>,
        says: Option<String>,
    },
    Ask {
        at: String,
        question: String,
        answers: Vec<String>,
    },
    /// Keep missing values distinct. The show refusal names each missing piece.
    Show {
        file: String,
        at: Option<String>,
        says: Option<String>,
    },
}

fn parse(args: Vec<OsString>) -> Result<Command, Fail> {
    let mut flags = Flags::parse(args, &[])?;
    let words = std::mem::take(&mut flags.words);
    let words: Vec<_> = words.iter().map(String::as_str).collect();
    let command = match words.as_slice() {
        ["read"] => Command::Read,
        ["propose", "part", name] => Command::ProposePart {
            name: (*name).into(),
            says: flags.take("--says"),
        },
        ["propose", "step", name] => {
            let at = flags.take("--at");
            let after = flags.take("--after");
            if at.is_none() && after.is_none() {
                return Err(Fail(
                    USAGE,
                    "A proposed step needs --at <part> or --after <step>.".into(),
                ));
            }
            Command::ProposeStep {
                name: (*name).into(),
                at,
                after,
                says: flags.take("--says"),
            }
        }
        ["ask", question] => {
            let at = flags
                .take("--at")
                .ok_or_else(|| Fail(USAGE, "A project question needs --at <element>.".into()))?;
            let answers = std::iter::from_fn(|| flags.take("--answer")).collect();
            Command::Ask {
                at,
                question: (*question).into(),
                answers,
            }
        }
        ["show", file] => Command::Show {
            file: (*file).into(),
            at: flags.take("--at"),
            says: flags.take("--says"),
        },
        _ => {
            return Err(Fail(
                USAGE,
                "See tasktap project --help for the project command arguments.".into(),
            ));
        }
    };
    flags.done()?;
    Ok(command)
}

pub fn run(args: Vec<OsString>) -> ExitCode {
    if args.as_slice() == ["--help"] {
        println!("{HELP}");
        return ExitCode::SUCCESS;
    }
    exit(parse(args).and_then(|_| Err(Fail(FAILED, "not built yet".into()))))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parsed(args: &[&str]) -> Command {
        parse(args.iter().map(OsString::from).collect())
            .unwrap_or_else(|Fail(_, why)| panic!("{why}"))
    }

    #[test]
    fn the_step_keeps_its_part_anchor_and_sentence() {
        assert_eq!(
            parsed(&[
                "propose",
                "step",
                "Agree",
                "--at",
                "Project surface",
                "--after",
                "Point",
                "--says",
                "The person takes the picture."
            ]),
            Command::ProposeStep {
                name: "Agree".into(),
                at: Some("Project surface".into()),
                after: Some("Point".into()),
                says: Some("The person takes the picture.".into()),
            }
        );
    }

    #[test]
    fn the_questions_numbered_answers_keep_the_callers_order() {
        assert_eq!(
            parsed(&[
                "ask",
                "--at",
                "Send off",
                "Who starts work?",
                "--answer",
                "Me",
                "--answer",
                "An agent"
            ]),
            Command::Ask {
                at: "Send off".into(),
                question: "Who starts work?".into(),
                answers: vec!["Me".into(), "An agent".into()],
            }
        );
    }
}
