//! Translate “How agents use the surface” at the tool boundary. Read write destinations
//! from editor arguments, patch headers and literal shell operands.
mod shell;

use serde_json::{Value, json};
use tasktap_proto::{PlanHook, PlanHookAnswer};

pub struct Boundary {
    pub hook: PlanHook,
    name: String,
}

fn patch_paths(patch: &str) -> Vec<String> {
    patch
        .lines()
        .filter_map(|line| {
            [
                "*** Add File: ",
                "*** Delete File: ",
                "*** Update File: ",
                "*** Move to: ",
            ]
            .iter()
            .find_map(|prefix| line.strip_prefix(prefix))
        })
        .map(|path| path.trim_end().to_owned())
        .collect()
}

fn paths(tool: &str, input: &Value) -> Vec<String> {
    match tool.to_ascii_lowercase().as_str() {
        "apply_patch" | "applypatch" => {
            let patch = input
                .as_str()
                .or_else(|| input["command"].as_str())
                .or_else(|| input["patchText"].as_str())
                .or_else(|| input["patch"].as_str())
                .or_else(|| input["input"].as_str())
                .unwrap_or("");
            patch_paths(patch)
        }
        "bash" | "exec_command" | "shell" | "run_shell_command" => {
            let command = input["command"]
                .as_str()
                .or_else(|| input["cmd"].as_str())
                .unwrap_or("");
            shell::paths(command)
        }
        "write" | "edit" | "multiedit" | "notebookedit" | "write_file" | "create" | "replace"
        | "edit_file" | "create_file" | "str_replace_editor" | "strreplace" | "delete"
        | "delete_file" | "edit_notebook" => [
            "file_path",
            "filePath",
            "path",
            "target_file",
            "notebook_path",
            "target_notebook",
        ]
        .iter()
        .filter_map(|key| input[key].as_str().map(str::to_owned))
        .collect(),
        _ => vec![],
    }
}

// Both ends of the tool use the same path and working-directory decoding.
fn destinations(agent: &str, p: &Value) -> Option<(Option<String>, Vec<String>)> {
    let writes: Vec<String> = match agent {
        "opencode" => p["paths"]
            .as_array()?
            .iter()
            .filter_map(Value::as_str)
            .map(String::from)
            .collect(),
        "copilot" => {
            let input = &p["toolArgs"];
            let decoded = input.as_str().and_then(|s| serde_json::from_str(s).ok());
            paths(p["toolName"].as_str()?, decoded.as_ref().unwrap_or(input))
        }
        "pi" => paths(p["tool"].as_str()?, &p["input"]),
        _ => paths(p["tool_name"].as_str()?, &p["tool_input"]),
    };
    let mut cwd = p["cwd"]
        .as_str()
        .or_else(|| p["working_dir"].as_str())
        .map(std::path::PathBuf::from);
    // A shell tool can run its patch from a subfolder of the session.
    if let Some(dir) = p["tool_input"]["workdir"].as_str() {
        cwd = Some(cwd.unwrap_or_default().join(dir));
    }
    let cwd = cwd.map(|dir| dir.to_string_lossy().into_owned());
    Some((cwd, writes))
}

pub fn boundary(agent: &str, args: &[String], payload: &[u8]) -> Option<Boundary> {
    let p: Value = serde_json::from_slice(payload).ok()?;
    let name = match agent {
        "claude" | "codex" | "cursor-agent" | "qwen" | "crush" | "droid" => p["hook_event_name"]
            .as_str()
            .or_else(|| p["event"].as_str())?,
        "goose" => p["event"].as_str()?,
        "copilot" => args.first()?.as_str(),
        "pi" => p["event"].as_str()?,
        #[cfg(feature = "fixtures")]
        "fixture" => p["kind"].as_str()?,
        "opencode" => p["type"].as_str()?,
        _ => return None,
    };
    let child = p["agent_id"].is_string() || p["parent_tool_call_id"].is_string();
    let hook = match name {
        "SessionStart" | "sessionStart" | "ready" if !child && agent != "goose" => PlanHook::Start,
        "PostToolUse" | "postToolUse" | "PostToolUseFailure" | "tool_result" if !child => {
            let (cwd, writes) = destinations(agent, &p).unwrap_or_default();
            if writes.is_empty() {
                PlanHook::Prompt
            } else {
                PlanHook::Wrote {
                    cwd,
                    writes,
                    failed: name == "PostToolUseFailure" || p["isError"] == true,
                }
            }
        }
        "TurnStart"
        | "UserPromptSubmit"
        | "userPromptSubmitted"
        | "before_agent_start"
        | "plan.context"
            if !child && agent != "goose" =>
        {
            PlanHook::Prompt
        }
        "PreToolUse" | "preToolUse" | "tool_call" | "plan.write" => {
            let (cwd, writes) = destinations(agent, &p)?;
            if child || matches!(agent, "cursor-agent" | "opencode" | "copilot") {
                if writes.is_empty() {
                    return None;
                }
                PlanHook::CheckWrite { cwd, writes }
            } else {
                PlanHook::Tool { cwd, writes }
            }
        }
        "Stop" | "agentStop" | "TurnEnd" | "stop" | "plan.stop"
            if !child && !matches!(p["status"].as_str(), Some("aborted" | "error")) =>
        {
            PlanHook::Stop
        }
        _ => return None,
    };
    Some(Boundary {
        hook,
        name: name.into(),
    })
}

impl Boundary {
    pub fn output(&self, agent: &str, answer: &PlanHookAnswer) -> Option<Value> {
        let reason = answer.refuse.as_deref();
        let context = answer.context.as_deref();
        if reason.is_none() && context.is_none() {
            return None;
        }
        if matches!(agent, "pi" | "opencode" | "fixture") {
            return Some(json!(answer));
        }
        // Goose has a block reason but no context field. Hand a new plan back before
        // the next call executes so Goose can choose its next tool against that plan.
        if agent == "goose" {
            return Some(json!({"decision":"block","reason":reason.or(context)?}));
        }
        if agent == "crush" && self.hook != PlanHook::Stop {
            let mut out = json!({});
            if let Some(text) = context {
                out["context"] = text.into();
            }
            if let Some(why) = reason {
                out["decision"] = "deny".into();
                out["reason"] = why.into();
            }
            return Some(out);
        }
        if self.hook == PlanHook::Stop {
            return Some(match agent {
                "cursor-agent" => json!({"followup_message":reason?}),
                _ => json!({"decision":"block","reason":reason?}),
            });
        }
        if agent == "cursor-agent" {
            return Some(match reason {
                Some(why) => json!({"permission":"deny","agent_message":why,"user_message":why}),
                None => json!({"additional_context":context?}),
            });
        }
        let mut fields = json!({});
        if let Some(why) = reason {
            fields["permissionDecision"] = "deny".into();
            fields["permissionDecisionReason"] = why.into();
        }
        if let Some(text) = context {
            fields["additionalContext"] = text.into();
        }
        if agent == "copilot" {
            return Some(fields);
        }
        fields["hookEventName"] = self.name.clone().into();
        Some(json!({"hookSpecificOutput":fields}))
    }
}
