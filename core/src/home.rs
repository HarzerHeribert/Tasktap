//! “Home”: figures observed by this machine. A model's context capacity and an
//! account's allowance measure different things. Only the provider sets a limit.

use crate::calls::{Caller, Cx};
use crate::{effects, questions};
use serde_json::Value;
use std::path::Path;
use tasktap_proto::{Code, Empty, Error, HomeNumbers, PlanUsage, Time};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};

/// “Settings › Agents”. Only figures reported during their current period are returned.
pub(crate) fn usage(cx: &mut Cx, _: Empty) -> Result<Vec<PlanUsage>, Error> {
    let now = cx.core.seams.now();
    effects::read(cx.core, |tx| tx.usage(now))
}

pub(crate) fn numbers(cx: &mut Cx, _: Empty) -> Result<HomeNumbers, Error> {
    let now = cx.core.seams.now();
    effects::read(cx.core, |tx| {
        let (matched_results, kept_results, discarded_results) = tx.package_totals()?;
        Ok(HomeNumbers {
            usage: tx.usage(now)?,
            waiting_agents: tx.waiting_agents()?,
            matched_results,
            kept_results,
            discarded_results,
        })
    })
}

pub(crate) fn report(cx: &mut Cx, mut row: PlanUsage) -> Result<(), Error> {
    let Caller::Session(terminal) = cx.who else {
        return Err(Error::new(Code::Denied, "Usage comes from a session."));
    };
    let session = questions::session(cx.core, terminal)?;
    if row.agent != session.agent
        || row.plan.trim().is_empty()
        || row.plan.len() > 256
        || !matches!(row.unit.as_str(), "tokens" | "percent")
        || row.used < 0.
        || row.limit.is_some_and(|l| l < 0.)
        || row.unit == "percent" && (row.used > 100. || row.limit != Some(100.))
    {
        return Err(Error::new(
            Code::Invalid,
            "The usage reading does not match this session.",
        ));
    }
    let run = row.run.take();
    if run.as_ref().is_some_and(|u| {
        row.unit != "tokens"
            || u.reading.is_empty()
            || u.reading.len() > 256
            || u.tokens > (1 << 53)
    }) {
        return Err(Error::new(Code::Invalid, "Invalid run token count."));
    }
    if session.local_server.is_some() {
        if row.unit == "percent" {
            return Ok(());
        }
        row.plan = format!("Local model, {}", row.plan);
    }
    if row.resets.is_some_and(|end| end <= cx.core.seams.now()) {
        return Ok(());
    }
    effects::write(cx.core, |tx| {
        let mut changed = tx.put_usage(&row).map_err(effects::stored)?;
        if let (Some(id), Some(run)) = (session.thought_id, run) {
            changed |= tx
                .package_usage(id, session.id, &run)
                .map_err(effects::stored)?;
        }
        if changed {
            // The subscribed pages refresh their numbers on this session's revision.
            tx.update_session(&session).map_err(effects::stored)?;
        }
        Ok(())
    })
}

fn tokens(agent: &str, plan: &str, used: Option<u64>) -> Option<PlanUsage> {
    Some(PlanUsage {
        run: None,
        agent: agent.into(),
        plan: plan.into(),
        unit: "tokens".into(),
        used: used? as f64,
        limit: None,
        resets: None,
    })
}

fn percent(agent: &str, plan: String, used: f64, resets: Option<Time>) -> Option<PlanUsage> {
    (plan.len() <= 256 && !plan.trim().is_empty() && (0. ..=100.).contains(&used)).then(|| {
        PlanUsage {
            run: None,
            agent: agent.into(),
            plan,
            unit: "percent".into(),
            used,
            limit: Some(100.),
            resets,
        }
    })
}

fn codex_windows(limits: &Value) -> Vec<PlanUsage> {
    let mut rows = vec![];
    for name in ["primary", "secondary"] {
        let w = &limits[name];
        let Some(used) = w["used_percent"].as_f64() else {
            continue;
        };
        let period = match w["window_minutes"].as_u64() {
            Some(300) => "5 hours".to_string(),
            Some(10080) => "Weekly".to_string(),
            Some(1) => "1 minute".into(),
            Some(n) => format!("{n} minutes"),
            None => format!("{name} window"),
        };
        let label = [
            limits["plan_type"].as_str(),
            limits["limit_id"].as_str().filter(|s| *s != "codex"),
            Some(&period),
        ]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" / ");
        let resets = w["resets_at"]
            .as_u64()
            .and_then(|s| s.checked_mul(1000))
            .and_then(Time::new);
        rows.extend(percent("codex", label, used, resets));
    }
    rows
}

/// Only the file named by this run's hook, and only its bounded tail. No search
/// through the person's other conversations, settings, or credentials (“Home”).
fn transcript(agent: &str, p: &Value) -> Vec<PlanUsage> {
    let Some(path) = p["transcript_path"]
        .as_str()
        .map(Path::new)
        .filter(|p| p.is_file())
    else {
        return vec![];
    };
    let Some(tail) = crate::roles::end_of(path) else {
        return vec![];
    };
    let mut rows = vec![];
    let mut windows = std::collections::HashSet::new();
    for line in tail.lines().rev() {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if agent == "claude" {
            if v["type"] != "assistant" || v["message"]["role"] != "assistant" {
                continue;
            }
            let u = &v["message"]["usage"];
            if let (Some(i), Some(o)) = (u["input_tokens"].as_u64(), u["output_tokens"].as_u64()) {
                let total = [
                    i,
                    o,
                    u["cache_read_input_tokens"].as_u64().unwrap_or(0),
                    u["cache_creation_input_tokens"].as_u64().unwrap_or(0),
                ]
                .into_iter()
                .try_fold(0u64, u64::checked_add);
                rows.extend(tokens(agent, "Last request", total));
                break;
            }
        } else if v["type"] == "event_msg" && v["payload"]["type"] == "token_count" {
            let e = &v["payload"];
            if !rows.iter().any(|r| r.unit == "tokens") {
                rows.extend(tokens(
                    agent,
                    "Last session",
                    e.pointer("/info/total_token_usage/total_tokens")
                        .and_then(Value::as_u64),
                ));
            }
            // A subscription can change mid-session. An older snapshot of the
            // same allowance must not reintroduce its previous periods (“Home”).
            let limits = &e["rate_limits"];
            if limits.is_object()
                && windows.insert(limits["limit_id"].as_str().unwrap_or("codex").to_owned())
            {
                rows.extend(codex_windows(limits));
            }
        }
    }
    rows
}

fn claude_run_tokens(transcript: impl std::io::BufRead) -> Option<u64> {
    let mut requests = std::collections::HashMap::new();
    for line in transcript.lines() {
        let line = line.ok()?;
        let Ok(event) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if event["type"] != "assistant" {
            continue;
        }
        let message = &event["message"];
        let usage = &message["usage"];
        let tokens = usage["input_tokens"]
            .as_u64()?
            .checked_add(usage["output_tokens"].as_u64()?)?
            .checked_add(usage["cache_read_input_tokens"].as_u64().unwrap_or(0))?
            .checked_add(usage["cache_creation_input_tokens"].as_u64().unwrap_or(0))?;
        requests.insert(message["id"].as_str()?.to_owned(), tokens);
    }
    (!requests.is_empty())
        .then(|| requests.values().copied().try_fold(0u64, u64::checked_add))
        .flatten()
}

pub(crate) fn from_hook(agent: &str, payload: &[u8]) -> Vec<PlanUsage> {
    let mut rows = readings(agent, payload);
    let Some(row) = rows.iter_mut().find(|row| row.unit == "tokens") else {
        return rows;
    };
    let Ok(p) = serde_json::from_slice::<Value>(payload) else {
        return rows;
    };
    let reading = match agent {
        "codex" | "agy" => Some(("session", row.used as u64)),
        "claude" => {
            // “Vision and Build”. Scan only the named transcript of an isolated
            // worker. Home keeps its bounded last-request reading for other runs.
            std::env::var_os("TASKTAP_DATA")
                .and_then(|data| {
                    Path::new(&data)
                        .join(crate::isolate::FOLDER)
                        .canonicalize()
                        .ok()
                })
                .filter(|copies| {
                    p["cwd"]
                        .as_str()
                        .and_then(|cwd| Path::new(cwd).canonicalize().ok())
                        .is_some_and(|cwd| cwd.starts_with(copies))
                })
                .and_then(|_| std::fs::File::open(p["transcript_path"].as_str()?).ok())
                .and_then(|file| claude_run_tokens(std::io::BufReader::new(file)))
                .map(|n| ("session", n))
        }
        "pi" => p["sessionTokens"].as_u64().map(|n| ("session", n)),
        "cursor-agent" => p["generation_id"].as_str().map(|id| (id, row.used as u64)),
        "opencode" => p["id"].as_str().map(|id| (id, row.used as u64)),
        _ => None,
    };
    row.run = reading.map(|(id, tokens)| tasktap_proto::RunUsage {
        reading: id.into(),
        tokens,
    });
    rows
}

fn readings(agent: &str, payload: &[u8]) -> Vec<PlanUsage> {
    let Ok(p) = serde_json::from_slice::<Value>(payload) else {
        return vec![];
    };
    let event = p["hook_event_name"].as_str().unwrap_or("");
    let row = match agent {
        "codex" | "claude" if event == "Stop" && p["agent_id"].is_null() => {
            return transcript(agent, &p);
        }
        "agy" => {
            let mut rows: Vec<_> = p["quota"]
                .as_object()
                .into_iter()
                .flatten()
                .filter_map(|(name, bucket)| {
                    let remaining = bucket["remaining_fraction"].as_f64()?;
                    let resets = bucket["reset_time"]
                        .as_str()
                        .and_then(|s| OffsetDateTime::parse(s, &Rfc3339).ok())
                        .and_then(|t| u64::try_from(t.unix_timestamp_nanos() / 1_000_000).ok())
                        .and_then(Time::new);
                    percent(agent, name.clone(), (1. - remaining) * 100., resets)
                })
                .collect();
            let context = &p["context_window"];
            let total = context["total_input_tokens"]
                .as_u64()
                .zip(context["total_output_tokens"].as_u64())
                .and_then(|(i, o)| i.checked_add(o));
            rows.extend(tokens(agent, "Last session", total));
            return rows;
        }
        "cursor-agent" if event == "stop" => tokens(
            agent,
            "Last generation",
            p["input_tokens"]
                .as_u64()
                .zip(p["output_tokens"].as_u64())
                .and_then(|(i, o)| i.checked_add(o)),
        ),
        "qwen" if event == "Stop" => tokens(agent, "Last input", p["input_tokens"].as_u64()),
        "pi" if p["event"] == "agent_settled" => {
            tokens(agent, "Last request", p["totalTokens"].as_u64())
        }
        "opencode" if p["type"] == "session.step.ended" => {
            let u = &p["data"]["tokens"];
            let total = [
                "/input",
                "/output",
                "/reasoning",
                "/cache/read",
                "/cache/write",
            ]
            .into_iter()
            .try_fold(0u64, |n, path| n.checked_add(u.pointer(path)?.as_u64()?));
            tokens(agent, "Last step", total)
        }
        _ => None,
    };
    row.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn provider_windows_count_minutes() {
        for (n, expected) in [(0, "0 minutes"), (1, "1 minute"), (2, "2 minutes")] {
            let rows = codex_windows(
                &serde_json::json!({"primary":{"used_percent":25,"window_minutes":n}}),
            );
            assert_eq!(rows[0].plan, expected);
        }
    }

    #[test]
    fn claude_counts_each_request_once_including_its_cache() {
        let transcript = br#"{"type":"assistant","message":{"id":"a","usage":{"input_tokens":4,"output_tokens":1}}}
{"type":"user"}
{"type":"assistant","message":{"id":"a","usage":{"input_tokens":4,"output_tokens":3,"cache_read_input_tokens":8}}}
{"type":"assistant","message":{"id":"b","usage":{"input_tokens":2,"output_tokens":5,"cache_creation_input_tokens":6}}}
"#;
        assert_eq!(claude_run_tokens(&transcript[..]), Some(28));
        assert_eq!(claude_run_tokens(&b""[..]), None);
    }

    #[test]
    fn cursor_reports_its_generation_without_an_account_limit() {
        let rows = from_hook(
            "cursor-agent",
            include_bytes!("../tests/fixtures/agents/cursor-agent/stop.json"),
        );
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0].used, rows[0].limit), (5216., None));
    }
}
