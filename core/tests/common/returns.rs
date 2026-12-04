//! “How agents use the surface”: a shell with only the route can return work to its own task.
use super::EXE;
use align52_proto::Secret;
use serde_json::{Value, json};
use std::{
    io::Write,
    path::Path,
    process::{Command, Stdio},
};

pub fn hook(data: &Path, token: &Secret, agent: &str, payload: Value) -> Value {
    let mut child = Command::new(EXE)
        .args(["hook", agent])
        .env_clear()
        .env("HOME", data.join("home"))
        .env("ALIGN52_RETURN_ROUTE", data.join("return-route"))
        .env("ALIGN52_SOCKET", data.join("core.sock"))
        .env(
            "ALIGN52_TOKEN",
            serde_json::to_value(token).unwrap().as_str().unwrap(),
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(payload.to_string().as_bytes())
        .unwrap();
    let out = child.wait_with_output().unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    if out.stdout.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&out.stdout).unwrap()
    }
}

pub fn queued_return(data: &Path, token: &Secret, args: &[&str], input: &[u8]) {
    hook(
        data,
        token,
        "codex",
        json!({"hook_event_name":"SessionStart","session_id":"sandboxed"}),
    );
    let mut command = Command::new(EXE)
        .args(args)
        .env_clear()
        .env("HOME", data.join("home"))
        .env("ALIGN52_RETURN_ROUTE", data.join("return-route"))
        .env("CODEX_THREAD_ID", "sandboxed")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    command.stdin.take().unwrap().write_all(input).unwrap();
    let out = command.wait_with_output().unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    assert!(String::from_utf8(out.stdout).unwrap().contains("queued"));
    hook(
        data,
        token,
        "codex",
        json!({"hook_event_name":"PostToolUse","tool_name":"Bash","session_id":"sandboxed"}),
    );
}
