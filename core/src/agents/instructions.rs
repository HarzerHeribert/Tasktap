//! Instruction channels supported by the launch form of each adapter.
use super::Agent;
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Channel {
    Append,
    Hook,
    CursorRule,
    OpenCode,
    Goose,
    ReadFile,
    #[cfg(feature = "fixtures")]
    Fixture,
    Message,
}

impl Channel {
    pub fn of(agent: &dyn Agent) -> Self {
        match agent.id() {
            "claude" | "pi" | "qwen" => Self::Append,
            "codex" | "copilot" | "crush" | "droid" => Self::Hook,
            "cursor-agent" => Self::CursorRule,
            "opencode" => Self::OpenCode,
            "goose" => Self::Goose,
            "aider" => Self::ReadFile,
            #[cfg(feature = "fixtures")]
            "fixture" | "fixture-probed" | "fixture-silent" => Self::Fixture,
            _ => Self::Message,
        }
    }

    /// Rule files belong to this session, even when two runs start together.
    pub fn home(self, home: PathBuf, session: align52_proto::SessionId) -> PathBuf {
        if matches!(self, Self::CursorRule | Self::ReadFile) {
            home.join("runs").join(session.uuid().to_string())
        } else {
            home
        }
    }

    pub fn configure(
        self,
        instructions: &str,
        home: &Path,
        argv: &mut Vec<String>,
        files: &mut Vec<(&'static str, String)>,
        env: &mut Vec<(&'static str, String)>,
    ) {
        match self {
            Self::Append => {
                argv.splice(1..1, ["--append-system-prompt".into(), instructions.into()]);
            }
            #[cfg(feature = "fixtures")]
            Self::Fixture => {
                let message = argv.len() - 1;
                argv.splice(
                    message..message,
                    ["--instructions".into(), instructions.into()],
                );
            }
            Self::Goose => {
                // This flag belongs to the 'run' subcommand.
                argv.splice(2..2, ["--system".into(), instructions.into()]);
            }
            Self::ReadFile => {
                files.push(("instructions.md", instructions.into()));
                let file = home.join("instructions.md");
                argv.splice(1..1, ["--read".into(), file.to_string_lossy().into_owned()]);
            }
            Self::CursorRule => {
                let header = "---\ndescription: Align52 run instructions\nalwaysApply: true\n---";
                files.push((
                    "plugin/rules/align52.mdc",
                    format!("{header}\n{instructions}"),
                ));
            }
            Self::OpenCode => env.push(("ALIGN52_START_INSTRUCTIONS", instructions.into())),
            Self::Hook | Self::Message => {}
        }
    }
}
