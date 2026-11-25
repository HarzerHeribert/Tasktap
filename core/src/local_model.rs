//! “Agents on a local model”: each override belongs to one child process.
//! The local key travels in that child's environment, never in a recorded command line.
use crate::{
    chatgpt, http,
    own::{Connection, Own},
    speech,
};
use serde_json::{Value, json};
use std::{sync::mpsc, time::Duration};
pub const AGENTS: &[&str] = &["codex", "claude", "opencode", "copilot", "pi", "aider"];

pub fn local(address: &str) -> bool {
    speech::server(address).is_ok_and(|s| s.here || s.near)
}

fn post(url: &str, body: &str, key: Option<&str>) -> Option<(u16, Value)> {
    let request = http::Request {
        url,
        key,
        body: http::Body::Json(body),
        limit: Duration::from_secs(5),
    };
    let r = http::send(&request, mpsc::channel()).ok()?;
    Some((r.status, serde_json::from_slice(&r.body).ok()?))
}
/// “The helper”: only send raster bytes when the server advertises image input for this model.
pub fn vision(to: &Connection, key: Option<&str>) -> bool {
    let root = to.address.trim_end_matches("/v1");
    let ollama = format!("{root}/api/show");
    if let Some((200, model)) = post(&ollama, &json!({"model":to.model}).to_string(), key) {
        return model["capabilities"]
            .as_array()
            .is_some_and(|a| a.contains(&json!("vision")));
    }
    let get = |url: &str| -> Option<Value> {
        let r = http::send(
            &http::Request {
                url,
                key,
                body: http::Body::None,
                limit: Duration::from_secs(5),
            },
            mpsc::channel(),
        )
        .ok()?;
        (r.status == 200)
            .then(|| serde_json::from_slice(&r.body).ok())
            .flatten()
    };
    for url in [
        format!("{}/models", to.address),
        format!("{root}/api/v1/models"),
    ] {
        let Some(list) = get(&url) else {
            continue;
        };
        let models = list["data"]
            .as_array()
            .or_else(|| list["models"].as_array());
        if models.into_iter().flatten().any(|m| {
            (m["id"] == to.model || m["key"] == to.model)
                && (m.pointer("/capabilities/vision") == Some(&Value::Bool(true))
                    || m["input_modalities"]
                        .as_array()
                        .is_some_and(|a| a.contains(&json!("image"))))
        }) {
            return true;
        }
    }
    // llama.cpp exposes capabilities for the one model loaded in this server.
    get(&format!("{root}/props"))
        .is_some_and(|s| s.pointer("/modalities/vision") == Some(&Value::Bool(true)))
}
// An empty request has no model or input to run. A validation error in the API's own form
// distinguishes a supported endpoint from a missing route or a server's HTML fallback.
fn speaks(to: &Connection, path: &str, key: Option<&str>) -> bool {
    let url = format!("{}/{}", to.address, path);
    post(&url, "{}", key).is_some_and(|(status, body)| {
        matches!(status, 400 | 422) && !body["error"].is_null()
            || status == 404 && body["error"].to_string().to_lowercase().contains("model")
    })
}

pub fn eligible(to: &Connection, service: &Own) -> Result<Vec<String>, String> {
    if !local(&to.address) {
        return Ok(vec![]);
    }
    let key = service.key(to)?;
    let mut agents = Vec::new();
    for (path, ids) in [
        ("responses", &["codex"][..]),
        ("messages", &["claude"][..]),
        (
            "chat/completions",
            &["opencode", "copilot", "pi", "aider"][..],
        ),
    ] {
        if speaks(to, path, key.as_deref()) {
            agents.extend(ids.iter().map(|s| s.to_string()))
        }
    }
    Ok(agents)
}
pub fn configure(
    id: &str,
    to: &Connection,
    service: &Own,
    argv: &mut Vec<String>,
    env: &mut Vec<(&'static str, String)>,
) -> Result<(), String> {
    if !local(&to.address) {
        return Err("The local server must be on this computer or its private network.".into());
    }
    let key = service.key(to)?;
    let path = match id {
        "codex" => "responses",
        "claude" => "messages",
        "copilot" | "opencode" | "pi" | "aider" => "chat/completions",
        _ => return Err("This agent cannot use the local server.".into()),
    };
    if !speaks(to, path, key.as_deref()) {
        return Err(format!("The local server does not answer {path}."));
    }
    let key = key.unwrap_or_else(|| "ollama".into());
    let mut args = vec![];
    match id {
        "codex" => {
            // “Agents on a local model”: keep the user's sandbox profile and ask them for approval.
            // The hosted auto-review preset also selects a different sandbox.
            if let Some(index) = argv.iter().position(|word| word == "--approve-for-me") {
                argv.splice(
                    index..=index,
                    ["--ask-for-approval".into(), "on-request".into()],
                );
            }
            for setting in [
                "model_provider=\"tasktap\"".into(),
                "model_providers.tasktap.name=\"Local\"".into(),
                format!("model_providers.tasktap.base_url={}", json!(to.address)),
                "model_providers.tasktap.wire_api=\"responses\"".into(),
                "model_providers.tasktap.env_key=\"TASKTAP_MODEL_KEY\"".into(),
                format!("model={}", json!(to.model)),
            ] {
                args.extend(["-c".into(), setting]);
            }
            env.push(("TASKTAP_MODEL_KEY", key));
        }
        "claude" => {
            // “Agents on a local model”: Claude's auto classifier needs its hosted service.
            // Ask the person about tools locally. A policy in their start command takes precedence.
            if let Some(index) = argv
                .windows(2)
                .position(|args| args == ["--permission-mode", "auto"])
            {
                argv[index + 1] = "default".into();
            }
            env.extend([
                (
                    "ANTHROPIC_BASE_URL",
                    to.address.trim_end_matches("/v1").into(),
                ),
                ("ANTHROPIC_AUTH_TOKEN", key),
                ("ANTHROPIC_API_KEY", String::new()),
                ("ANTHROPIC_MODEL", to.model.clone()),
                ("ANTHROPIC_DEFAULT_HAIKU_MODEL", to.model.clone()),
                ("ANTHROPIC_DEFAULT_SONNET_MODEL", to.model.clone()),
                ("ANTHROPIC_DEFAULT_OPUS_MODEL", to.model.clone()),
                ("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1".into()),
            ]);
        }
        "opencode" => {
            let config = json!({"provider":{"tasktap":{"npm":"@ai-sdk/openai-compatible","options":{"baseURL":to.address,"apiKey":key},"models":{&to.model:{"name":to.model}}}}});
            env.push(("OPENCODE_CONFIG_CONTENT", config.to_string()));
            args.extend(["--model".into(), format!("tasktap/{}", to.model)]);
        }
        "pi" => {
            args.extend([
                "--provider".into(),
                "tasktap".into(),
                "--model".into(),
                to.model.clone(),
            ]);
            env.extend([
                ("TASKTAP_PI_URL", to.address.clone()),
                ("TASKTAP_PI_MODEL", to.model.clone()),
                ("TASKTAP_MODEL_KEY", key),
            ]);
        }
        "aider" => {
            args.extend(["--model".into(), format!("openai/{}", to.model)]);
            env.extend([
                ("OPENAI_API_BASE", to.address.clone()),
                ("OPENAI_API_KEY", key),
                ("LITELLM_LOCAL_MODEL_COST_MAP", "True".into()),
            ]);
        }
        "copilot" => env.extend([
            ("COPILOT_PROVIDER_BASE_URL", to.address.clone()),
            ("COPILOT_PROVIDER_TYPE", "openai".into()),
            ("COPILOT_PROVIDER_API_KEY", key),
            ("COPILOT_PROVIDER_WIRE_API", "completions".into()),
            ("COPILOT_PROVIDER_MODEL_ID", to.model.clone()),
            ("COPILOT_PROVIDER_WIRE_MODEL", to.model.clone()),
            ("COPILOT_MODEL", to.model.clone()),
            ("COPILOT_OFFLINE", "true".into()),
        ]),
        _ => unreachable!(),
    }
    argv.splice(1..1, args);
    Ok(())
}
pub fn available(
    cx: &mut crate::calls::Cx,
    _: tasktap_proto::Empty,
) -> Option<tasktap_proto::Control> {
    use tasktap_proto::{Call, Code, Error, call};
    let to = match crate::effects::read(cx.core, crate::own::connection) {
        Ok(Some(to)) => to,
        Ok(None) => return Some(call::LocalAgents::reply(cx.id, Ok(vec![]))),
        Err(e) => return Some(call::LocalAgents::reply(cx.id, Err(e))),
    };
    let service = cx.core.own.clone();
    crate::calls::off_thread::<call::LocalAgents, _>(
        cx,
        move || eligible(&to, &service),
        |_, result| result.map_err(|s| Error::new(Code::Failed, chatgpt::cut(&s, 240))),
    )
}
