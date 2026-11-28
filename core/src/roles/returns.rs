//! “How agents use the surface”: a Tasktap Codex run gets one private return
//! folder. The authenticated hook delivers only these three session calls.
use super::*;
use std::fs;
use tasktap_proto::{BuildReport, ChallengeReport, ProjectPointer, ProposalId};

pub(crate) const ROUTE: &str = "TASKTAP_RETURN_ROUTE";

#[derive(serde::Serialize, serde::Deserialize)]
pub(super) enum Return {
    Point(ProjectPointer),
    Challenge(ChallengeReport),
    Package(BuildReport),
}

pub(crate) fn route() -> (String, String) {
    let path = std::env::temp_dir().join(format!("tasktap-returns-{}", ProposalId::mint().uuid()));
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

pub(super) fn send(value: Return) -> Result<(), Fail> {
    if let Some(dir) = directory().filter(|d| d.is_dir()) {
        let id = ProposalId::mint().uuid().to_string();
        let bytes = serde_json::to_vec(&value).map_err(failed)?;
        if bytes.len() > tasktap_proto::MAX_FRAME {
            return Err(failed("Shorten the task return."));
        }
        crate::agents::checks::whole(&dir.join(id), &bytes).map_err(failed)?;
        println!("Task return queued for the Tasktap hook.");
    } else {
        let mut c = session("project", vec![])?;
        deliver(&mut c, &value)?;
        println!("Task return delivered.");
    }
    Ok(())
}

fn deliver(client: &mut Client, value: &Return) -> Result<(), Fail> {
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
    result.map_err(ended)?.map_err(|e| Fail(FAILED, e.message))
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
            let mut folder = fs::DirBuilder::new();
            #[cfg(unix)]
            {
                use std::os::unix::fs::DirBuilderExt;
                folder.mode(0o700);
            }
            match folder.create(&dir) {
                Ok(()) => Ok(()),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists && dir.is_dir() => Ok(()),
                Err(e) => Err(failed(e)),
            }
        }
        Some("PostToolUse" | "Stop") if dir.is_dir() => {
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
            for path in pending {
                let file = fs::File::open(&path).map_err(failed)?;
                file.lock().map_err(failed)?;
                if !path.exists() {
                    continue;
                }
                let value =
                    serde_json::from_reader((&file).take(tasktap_proto::MAX_FRAME as u64 + 1))
                        .map_err(failed)?;
                deliver(&mut c, &value)?;
                fs::remove_file(path).map_err(failed)?;
            }
            Ok(())
        }
        _ => Ok(()),
    }
}
