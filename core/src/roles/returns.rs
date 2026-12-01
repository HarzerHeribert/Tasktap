//! “How agents use the surface”: a Tasktap Codex run gets one private return
//! folder. The authenticated hook delivers only these three session calls.
use super::*;
use std::fs;
use tasktap_proto::{BoardId, BuildReport, ChallengeReport, ProjectPointer};

pub(crate) const ROUTE: &str = "TASKTAP_RETURN_ROUTE";

#[derive(serde::Serialize, serde::Deserialize)]
pub(super) enum Return {
    Point(ProjectPointer),
    Challenge(ChallengeReport),
    Package(BuildReport),
}

pub(crate) fn route() -> (String, String) {
    let path = std::env::temp_dir().join(format!("tasktap-returns-{}", BoardId::mint().uuid()));
    let name = path.to_string_lossy().into_owned();
    let setting = format!("shell_environment_policy.set.{ROUTE}={}", json!(name));
    (name, setting)
}

fn failed(e: impl std::fmt::Display) -> Fail {
    Fail(
        FAILED,
        format!(
            "The task return could not be queued or delivered. Run the command again in the Tasktap task. {e}"
        ),
    )
}

fn directory() -> Option<PathBuf> {
    std::env::var_os(ROUTE).map(PathBuf::from)
}

/// A Tasktap hook is listening for this shell's returns.
pub(super) fn queued() -> bool {
    directory().is_some_and(|d| d.join("listening").is_file())
}

pub(crate) fn close(dir: &Path) {
    // A shell left open after the task ends cannot queue another return. Keep
    // any unconfirmed payload for recovery, even if the agent exited abruptly.
    let _ = fs::remove_file(dir.join("listening"));
    let _ = fs::remove_dir(dir);
}

#[derive(serde::Serialize, serde::Deserialize, PartialEq)]
struct Listener {
    thread: Option<String>,
    owner: String,
}

fn listener(dir: &Path) -> Result<Listener, Fail> {
    serde_json::from_slice(&fs::read(dir.join("listening")).map_err(failed)?).map_err(failed)
}

fn owner() -> Result<String, Fail> {
    let token = std::env::var(TOKEN).map_err(failed)?;
    use sha2::{Digest, Sha256};
    Ok(Sha256::digest(token.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

pub(super) fn send(value: Return) -> Result<(), Fail> {
    if let Some(dir) = directory().filter(|d| d.join("listening").is_file()) {
        let bound = listener(&dir)?;
        if let (Some(expected), Ok(actual)) = (&bound.thread, std::env::var("CODEX_THREAD_ID"))
            && expected != &actual
        {
            return Err(failed("This hook belongs to a different Codex task."));
        }
        let id = BoardId::mint().uuid().to_string();
        let bytes = serde_json::to_vec(&value).map_err(failed)?;
        if bytes.len() > tasktap_proto::MAX_FRAME {
            return Err(failed("Shorten the task return."));
        }
        crate::agents::checks::whole(&dir.join(&id), &bytes).map_err(failed)?;
        if listener(&dir).ok().as_ref() != Some(&bound) && dir.join(&id).exists() {
            let _ = fs::remove_file(dir.join(id));
            return Err(failed(
                "The task ended before its hook could accept the return.",
            ));
        }
        println!("Task return queued for the Tasktap hook.");
    } else {
        let _bound = Bound::new(i32::from(UNREACHABLE));
        let mut c = session("project", vec![])?;
        deliver(&mut c, &value)?.map_err(|e| Fail(FAILED, e.message))?;
        println!("Task return delivered.");
    }
    Ok(())
}

fn deliver(client: &mut Client, value: &Return) -> Result<Result<(), tasktap_proto::Error>, Fail> {
    let result = match value {
        Return::Point(point) => client
            .call::<call::ProjectPoint>(point)
            .map(|r| r.map(drop)),
        Return::Challenge(report) => client
            .call::<call::ChallengeReport>(report)
            .map(|r| r.map(drop)),
        Return::Package(report) => client
            .call::<call::PackageReport>(report)
            .map(|r| r.map(drop)),
    };
    result.map_err(ended)
}

fn deliver_queued(
    client: &mut Client,
    value: &Return,
) -> Result<Result<(), tasktap_proto::Error>, Fail> {
    // A sandboxed command may have queued its return. Its authenticated hook
    // now knows whether the core accepted it and can show the actual refusal.
    let (word, at) = match value {
        Return::Point(p) => (tasktap_proto::LiveWord::Reading, p.place.as_str()),
        Return::Challenge(ChallengeReport::Raise { at, .. }) => {
            (tasktap_proto::LiveWord::Testing, at.as_str())
        }
        Return::Challenge(_) => (tasktap_proto::LiveWord::Testing, "@worker"),
        Return::Package(_) => (tasktap_proto::LiveWord::Writing, "@worker"),
    };
    let mut signal = super::passing::Signal::new(word, vec![at.into()], None);
    let result = deliver(client, value);
    if let Ok(Err(e)) = &result {
        signal.result(&Err(Fail(FAILED, e.message.clone())));
    }
    result
}

pub(super) fn hook(payload: &[u8]) -> Result<(), Fail> {
    let Some(dir) = directory() else {
        return Ok(());
    };
    let event: Value = serde_json::from_slice(payload).map_err(failed)?;
    if !event["agent_id"].is_null() {
        return Ok(());
    }
    match event["hook_event_name"].as_str() {
        Some("SessionStart") => {
            // Authentication establishes that this hook actually has a recipient.
            let _client = session("hook", vec![])?;
            let folder = fs::DirBuilder::new();
            #[cfg(unix)]
            let folder = {
                use std::os::unix::fs::DirBuilderExt;
                let mut folder = folder;
                folder.mode(0o700);
                folder
            };
            match folder.create(&dir) {
                Ok(()) => Ok(()),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists && dir.is_dir() => Ok(()),
                Err(e) => Err(failed(e)),
            }?;
            let bound = Listener {
                thread: event["session_id"].as_str().map(str::to_owned),
                owner: owner()?,
            };
            if dir.join("listening").exists() && listener(&dir)? != bound {
                return Err(failed(
                    "This return folder already belongs to another task.",
                ));
            }
            crate::agents::checks::whole(
                &dir.join("listening"),
                &serde_json::to_vec(&bound).map_err(failed)?,
            )
            .map_err(failed)
        }
        Some("PostToolUse" | "Stop") if dir.is_dir() => {
            let bound = listener(&dir)?;
            if bound.owner != owner()?
                || matches!((event["session_id"].as_str(),bound.thread.as_deref()),(Some(actual),Some(expected)) if actual!=expected)
            {
                return Err(failed("This hook belongs to another task."));
            }
            let mut pending = Vec::new();
            for entry in fs::read_dir(&dir).map_err(failed)? {
                let entry = entry.map_err(failed)?;
                if Uuid::parse_str(&entry.file_name().to_string_lossy()).is_ok()
                    && entry.file_type().map_err(failed)?.is_file()
                {
                    pending.push(entry.path());
                }
            }
            pending.sort();
            if pending.is_empty() {
                return Ok(());
            }
            let mut c = session("hook", vec![])?;
            let mut refused = None;
            for path in pending {
                let file = match fs::File::open(&path) {
                    Ok(file) => file,
                    Err(e) if e.kind() == io::ErrorKind::NotFound => continue,
                    Err(e) => return Err(failed(e)),
                };
                file.lock().map_err(failed)?;
                if !path.exists() {
                    continue;
                }
                let value =
                    serde_json::from_reader((&file).take(tasktap_proto::MAX_FRAME as u64 + 1));
                match value {
                    Ok(value) => {
                        if let Err(e) = deliver_queued(&mut c, &value)? {
                            refused = Some(Fail(FAILED, e.message));
                        }
                    }
                    Err(e) => refused = Some(failed(e)),
                }
                fs::remove_file(path).map_err(failed)?;
            }
            refused.map_or(Ok(()), Err)
        }
        _ => Ok(()),
    }
}
