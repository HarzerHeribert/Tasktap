//! “Terminals first”. Attach to the running core only. The project command also
//! works on an offline checkout, so losing a signal cannot change its result.
use super::*;
use tasktap_proto::{LiveFolder, LiveWord, SignalWork};

fn running() -> Option<Client> {
    let socket = std::env::var_os(SOCKET);
    let data = if let Some(socket) = socket.as_ref() {
        Path::new(socket).parent()?.to_owned()
    } else if let Some(dir) = std::env::var_os("TASKTAP_DATA") {
        dir.into()
    } else if cfg!(target_os = "macos") {
        PathBuf::from(std::env::var_os("HOME")?).join("Library/Application Support/Tasktap")
    } else {
        PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("Tasktap")
    };
    let auth = if socket.is_some() {
        Some(Auth::Session {
            token: serde_json::from_value(std::env::var(TOKEN).ok()?.into()).ok()?,
        })
    } else {
        None
    };
    Client::hello(
        client::connect(&data).ok()?,
        Hello {
            v: Versions(VERSION, VERSION),
            role: Role::Cli,
            client: "tasktap project".into(),
            auth,
            abilities: vec![],
        },
    )
    .ok()?
    .ok()
}
fn folder() -> Option<String> {
    if std::env::var_os(SOCKET).is_some() {
        return None;
    }
    {
        let cwd = std::env::current_dir().ok()?;
        project::outside(&cwd).unwrap_or(cwd)
    }
    .canonicalize()
    .ok()?
    .to_str()
    .map(str::to_owned)
}
/// “Same page”: the person's words that a quote matches, as the running Tasktap finds them in what the person
/// typed in this folder's project.
pub(super) fn said(quote: &str) -> Result<tasktap_proto::RuleGround, Fail> {
    let mut client = running().ok_or_else(|| {
        Fail(
            FAILED,
            "The person's words are checked by the running Tasktap, which this command cannot reach. Run it with Tasktap open, or write an assumption (assume).".into(),
        )
    })?;
    client
        .call::<call::PlanSaid>(&tasktap_proto::SaidQuote {
            folder: folder(),
            quote: quote.into(),
        })
        .map_err(ended)?
        .map_err(|e| Fail(FAILED, e.message))
}

pub(super) fn location() -> Result<(), Fail> {
    let view = match running() {
        Some(mut c) => c
            .call::<call::ProjectWhere>(&LiveFolder { folder: folder() })
            .map_err(ended)?
            .ok()
            .flatten(),
        None => None,
    };
    if let Some(v) = view {
        println!("Stage: {}", v.stage);
        if let Some(part) = &v.part {
            println!("Part: {part}");
        }
        for key in &v.entries {
            println!("Selected: {key}");
        }
        if !v.entries.is_empty() {
            return Ok(());
        }
    }
    println!("nothing selected");
    Ok(())
}

pub(super) struct Signal {
    client: Option<Client>,
    args: SignalWork,
}
impl Signal {
    pub(super) fn new(word: LiveWord, places: Vec<String>, agent: Option<String>) -> Self {
        let mut signal = Self {
            client: if places.is_empty() { None } else { running() },
            args: SignalWork {
                folder: folder(),
                agent,
                word,
                places,
                refusal: None,
            },
        };
        signal.send();
        signal
    }
    fn send(&mut self) {
        if let Some(c) = &mut self.client {
            let _ = c.call::<call::ProjectSignal>(&self.args);
        }
    }
    pub(super) fn at(&mut self, places: Vec<String>) {
        if !places.is_empty() && self.args.places != places {
            self.args.places = places;
            self.send();
        }
    }
    pub(super) fn result(&mut self, result: &Result<(), Fail>) {
        if let Err(Fail(_, why)) = result {
            self.args.refusal = Some(why.clone());
            self.send();
        }
    }
}
