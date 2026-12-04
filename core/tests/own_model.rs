//! Placing by a model at an address the person names (design §8, "Your own
//! model"): setting it up, the question it is asked and the answers it gives,
//! what it is allowed to reach and what a key may do, through the real binary.
//!
//! No test reaches a real model: the server is one of this file on this
//! machine, which answers in the chat-completions form and writes down every
//! request it gets, its headers among them. The credential store of a core
//! built with its fixtures is in memory. A key is built from parts, as the
//! secret-shaped strings of tests are, since GitHub refuses a push that holds
//! one.

mod common;

use common::*;
use serde_json::{Value, json};
use std::collections::VecDeque;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use align52_proto::{
    AddProject, Code, Empty, FixtureClock, ListModels, OwnModel, PrefKey, PrefValue, ProjectId,
    SetOwnModel, ThoughtId, call,
};

/// What the made-up server answers a question with.
#[derive(Clone)]
enum Reply {
    /// A completion whose message holds this text.
    Says(String),
    /// A refusal with this status and body.
    Status(u16, Value),
    /// A redirect to another address.
    Redirect(String),
    /// The reply after this many milliseconds.
    After(u64, Box<Reply>),
}

/// One request the server got.
#[derive(Clone, Debug)]
struct Seen {
    method: String,
    path: String,
    authorization: Option<String>,
    body: Value,
}

#[derive(Default)]
struct State {
    seen: Vec<Seen>,
    replies: VecDeque<Reply>,
    /// The `response_format` types it answers with 400.
    rejects: Vec<&'static str>,
    models: Vec<&'static str>,
    image_input: bool,
    /// It answers a list of models with this status.
    list_status: Option<u16>,
}

struct Server {
    base: String,
    st: Arc<Mutex<State>>,
}

impl Server {
    fn start() -> Server {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
        let st: Arc<Mutex<State>> = Default::default();
        let shared = st.clone();
        std::thread::spawn(move || {
            for conn in listener.incoming().flatten() {
                let st = shared.clone();
                std::thread::spawn(move || serve(conn, &st));
            }
        });
        Server { base, st }
    }

    /// The address a model is at on this server.
    fn address(&self) -> String {
        format!("{}/v1", self.base)
    }

    fn with<T>(&self, f: impl FnOnce(&mut State) -> T) -> T {
        f(&mut self.st.lock().unwrap())
    }

    fn says(&self, reply: Reply) {
        self.with(|s| s.replies.push_back(reply));
    }

    /// The questions it was asked, in order.
    fn asked(&self) -> Vec<Seen> {
        let all = self.with(|s| s.seen.clone());
        all.into_iter().filter(|r| r.method == "POST").collect()
    }
}

fn serve(mut conn: TcpStream, st: &Mutex<State>) {
    let (mut data, mut chunk) = (Vec::new(), [0; 16 << 10]);
    let split = loop {
        if let Some(at) = data.windows(4).position(|w| w == b"\r\n\r\n") {
            break at;
        }
        match conn.read(&mut chunk) {
            Ok(n @ 1..) => data.extend_from_slice(&chunk[..n]),
            _ => return,
        }
    };
    let head = String::from_utf8_lossy(&data[..split]).into_owned();
    let header = |name: &str| {
        (head.lines().skip(1))
            .find_map(|l| {
                l.split_once(':')
                    .filter(|(k, _)| k.eq_ignore_ascii_case(name))
            })
            .map(|(_, v)| v.trim().to_owned())
    };
    let length: usize = header("content-length")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let mut body = data[split + 4..].to_vec();
    while body.len() < length {
        match conn.read(&mut chunk) {
            Ok(n @ 1..) => body.extend_from_slice(&chunk[..n]),
            _ => return,
        }
    }
    let line = head.lines().next().unwrap_or_default();
    let mut parts = line.split(' ');
    let (method, path) = (
        parts.next().unwrap_or_default(),
        parts.next().unwrap_or_default(),
    );
    let body: Value = serde_json::from_slice(&body).unwrap_or_default();
    let mut reply = {
        let mut s = st.lock().unwrap();
        s.seen.push(Seen {
            method: method.into(),
            path: path.into(),
            authorization: header("authorization"),
            body: body.clone(),
        });
        match path {
            "/v1/models" => {
                let data: Vec<_> = s
                    .models
                    .iter()
                    .map(|m| json!({ "id": m, "object": "model","input_modalities": if s.image_input {vec!["text","image"]} else {vec!["text"]} }))
                    .collect();
                let status = s.list_status.unwrap_or(200);
                Reply::Status(status, json!({ "object": "list", "data": data }))
            }
            "/v1/chat/completions" => {
                let format = body["response_format"]["type"].as_str().unwrap_or_default();
                match s.rejects.contains(&format) {
                    true => Reply::Status(
                        400,
                        json!({ "error": { "message": format!("{format} is not supported") } }),
                    ),
                    false => s
                        .replies
                        .pop_front()
                        .unwrap_or(Reply::Status(500, json!({}))),
                }
            }
            _ => Reply::Status(404, json!({})),
        }
    };
    while let Reply::After(ms, then) = reply {
        std::thread::sleep(Duration::from_millis(ms));
        reply = *then;
    }
    let (status, extra, text) = match reply {
        Reply::Says(text) => {
            let completion = json!({ "choices": [{ "index": 0, "finish_reason": "stop",
                "message": { "role": "assistant", "content": text } }] });
            (200, String::new(), completion.to_string())
        }
        Reply::Status(status, body) => (status, String::new(), body.to_string()),
        Reply::Redirect(to) => (307, format!("Location: {to}\r\n"), String::new()),
        Reply::After(..) => unreachable!(),
    };
    let head = format!(
        "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n",
        text.len()
    );
    let _ = conn.write_all(head.as_bytes());
    let _ = conn.write_all(text.as_bytes());
}

/// A key as a service's are shaped, built from parts.
const KEY: &str = concat!("sk", "-", "proj", "-", "Zq81mXp0aLd7", "TeSt", "kEy99");

/// A core with two projects, its clock standing still, and a server of this
/// file to place with.
struct Placing {
    // First, so the core ends before its folder is removed.
    _core: Core,
    w: Watch,
    data: Folder,
    server: Server,
    app: ProjectId,
}

impl Placing {
    fn new(prefix: &str) -> Placing {
        Placing::with(prefix, &[])
    }

    /// The same, the core told `env` (name, value).
    fn with(prefix: &str, env: &[(&str, &str)]) -> Placing {
        let data = Folder::new(prefix);
        let server = Server::start();
        let path = path_with(&agents(&data.0));
        let mut all = vec![("PATH", path.as_str())];
        all.extend_from_slice(env);
        let core = Core::start_patient(
            &data.0,
            &[],
            &all,
            if prefix == "helper-ollama" {
                Duration::from_secs(600)
            } else {
                Duration::from_secs(90)
            },
        );
        let mut w = core.watch();
        let mut add = |name: &str| {
            let folder = data.0.join(name);
            std::fs::create_dir_all(&folder).unwrap();
            let add = AddProject {
                id: ProjectId::mint(),
                folder: folder.to_str().unwrap().into(),
                name: None,
                create: false,
            };
            w.ok::<call::ProjectAdd>(&add)
        };
        let app = add("app");
        std::fs::create_dir_all(data.0.join("route")).unwrap();
        w.ok::<call::FixtureClock>(&FixtureClock {
            now: time(wall_ms()),
        });
        Placing {
            _core: core,
            w,
            data,
            server,
            app,
        }
    }

    fn set_up(&mut self, address: &str, model: &str, key: Option<&str>) {
        let args = SetOwnModel {
            address: address.into(),
            model: model.into(),
            key: key.map(Into::into),
        };
        self.w.ok::<call::OwnModelSet>(&args);
        self.w.sync();
    }

    fn own(&self) -> Option<OwnModel> {
        match self.w.model.prefs.get(&PrefKey::OwnModel) {
            Some(PrefValue::OwnModel(own)) => own.clone(),
            _ => None,
        }
    }

    fn keys(&self) -> Vec<String> {
        match self.w.model.prefs.get(&PrefKey::Keys) {
            Some(PrefValue::Keys(keys)) => keys.clone(),
            _ => Vec::new(),
        }
    }

    /// The key is in no file of the data folder and no record the pages got.
    fn key_kept_nowhere(&self, key: &str) {
        let fixture = |path: &std::path::Path| {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            path.parent() == Some(&*self.data.0.join("agents")) && name.starts_with("fixture-agent")
        };
        let mut files = vec![self.data.0.clone()];
        let mut texts = Vec::new();
        while let Some(path) = files.pop() {
            match std::fs::read_dir(&path) {
                Ok(dir) => files.extend(dir.flatten().map(|e| e.path())),
                Err(_) if fixture(&path) => {}
                Err(_) => texts.push((path.clone(), std::fs::read(&path).unwrap_or_default())),
            }
        }
        let records = json!({ "stored": self.w.model.stored(),
            "prefs": self.w.model.prefs.values().collect::<Vec<_>>() });
        texts.push(("records".into(), records.to_string().into_bytes()));
        for (path, bytes) in &texts {
            assert!(
                !bytes.windows(key.len()).any(|w| w == key.as_bytes()),
                "the key is in {}",
                path.display()
            );
        }
    }
}

#[test]
fn plain_http_goes_only_to_this_machine_or_a_private_network_and_a_key_only_over_https_or_here() {
    let mut p = Placing::new("own-reach");
    let set = |address: &str, key: Option<&str>| SetOwnModel {
        address: address.into(),
        model: "tiny".into(),
        key: key.map(Into::into),
    };
    for address in [
        "http://example.com/v1",
        "https://api.example.com/v1",
        "http://8.8.8.8/v1",
        "http://172.32.0.1/v1",
        "http://[2001:db8::1]/v1",
        "ftp://127.0.0.1/v1",
        "127.0.0.1/v1",
        "http://127.0.0.1:11434/v1/",
        "http://127.0.0.1:11434/v1?x=1",
        "http://user@127.0.0.1/v1",
        // curl would take these for patterns, and call several hosts.
        "https://{a.com,b.com}/v1",
        "https://api[1-9].example.com/v1",
        "https://api.example.com/{v1,v2}",
        "http://[1-9]/v1",
        "http://[127.0.0.1]/v1",
    ] {
        let refused = p.w.refused::<call::OwnModelSet>(&set(address, None));
        assert_eq!(refused.code, Code::Invalid, "{address}");
        let listed = ListModels {
            address: address.into(),
        };
        assert_eq!(
            p.w.refused::<call::OwnModelList>(&listed).code,
            Code::Invalid,
            "{address}"
        );
    }
    assert_eq!(p.own(), None);
    for address in [
        "http://127.0.0.1:11434/v1",
        "http://localhost:11434/v1",
        "http://[::1]:11434/v1",
        "http://10.1.2.3:8000/v1",
        "http://172.16.0.9/v1",
        "http://192.168.1.20:1234/v1",
        "http://169.254.1.1/v1",
        "http://[fd00::1]:8080/v1",
        "https://192.168.1.20/v1",
    ] {
        p.w.ok::<call::OwnModelSet>(&set(address, None));
    }
    // A key goes over https or to this machine, not over a network's plain http.
    let lan =
        p.w.refused::<call::OwnModelSet>(&set("http://192.168.1.20:1234/v1", Some(KEY)));
    assert_eq!(lan.code, Code::Invalid);
    assert!(!lan.message.contains(KEY));
    p.w.ok::<call::OwnModelSet>(&set("https://192.168.1.20/v1", Some(KEY)));
    p.w.ok::<call::OwnModelSet>(&set("http://127.0.0.1:11434/v1", Some(KEY)));
    // A name that is no model's.
    let odd = SetOwnModel {
        model: "two words".into(),
        ..set("http://127.0.0.1:11434/v1", None)
    };
    assert_eq!(p.w.refused::<call::OwnModelSet>(&odd).code, Code::Invalid);
    // A key with a space is no key.
    let spaced =
        p.w.refused::<call::OwnModelSet>(&set("http://127.0.0.1:11434/v1", Some("two words")));
    assert_eq!(spaced.code, Code::Invalid);
}

#[test]
fn the_models_a_server_lists_are_listed_for_the_chooser_with_no_key() {
    let mut p = Placing::new("own-models");
    let address = p.server.address();
    p.server
        .with(|s| s.models = vec!["llama3.1:8b", "qwen2.5-coder:7b"]);
    let list = |address: &str| ListModels {
        address: address.into(),
    };
    let models = p.w.ok::<call::OwnModelList>(&list(&address)).models;
    assert_eq!(models, ["llama3.1:8b", "qwen2.5-coder:7b"]);
    assert_eq!(p.server.with(|s| s.seen[0].path.clone()), "/v1/models");
    // The address may be half typed: no key is sent with a look, not even
    // the one stored for this very address.
    p.set_up(&address, "llama3.1:8b", Some(KEY));
    p.w.ok::<call::OwnModelList>(&list(&address));
    assert_eq!(
        p.server.with(|s| s.seen.last().unwrap().path.clone()),
        "/v1/models"
    );
    assert!(
        p.server
            .with(|s| s.seen.iter().all(|r| r.authorization.is_none()))
    );
    // A server that refuses, and one nobody listens at, say so.
    p.server.with(|s| s.list_status = Some(401));
    let refused = p.w.refused::<call::OwnModelList>(&list(&address));
    assert_eq!(refused.code, Code::Failed);
    assert!(!refused.message.contains(KEY));
    let none =
        p.w.refused::<call::OwnModelList>(&list("http://127.0.0.1:9/v1"));
    assert_eq!(none.code, Code::Failed);
    p.key_kept_nowhere(KEY);
}

/// The agreement as it stands: `(agent, model, on)` of each row.
#[test]
fn a_key_kept_for_speech_at_the_address_stays_when_the_own_model_is_set_up_or_removed() {
    let mut p = Placing::new("own-shared-key");
    let address = p.server.address();
    let key = align52_proto::SetKey {
        server: address.clone(),
        key: KEY.into(),
    };
    p.w.ok::<call::KeySet>(&key);
    let by = align52_proto::SpeechBy {
        server: address.clone(),
        model: "whisper".into(),
    };
    let target = align52_proto::PutTarget::Prefs(align52_proto::PrefPatch::SpeechBy(Some(by)));
    p.w.ok::<call::Put>(&align52_proto::Put {
        target,
        if_rev: None,
    });
    // Set up with no key typed, the address stays among the keys.
    p.set_up(&address, "tiny", None);
    p.w.sync();
    assert_eq!(p.keys(), std::slice::from_ref(&address));
    // So does it when the own model's key goes with a removal.
    p.set_up(&address, "tiny", Some(KEY));
    p.w.ok::<call::OwnModelRemove>(&Empty {});
    p.w.sync();
    assert_eq!(p.keys(), std::slice::from_ref(&address));
    // Another address, left for this one, takes its key and nothing more.
    let elsewhere = Server::start();
    p.set_up(&elsewhere.address(), "tiny", Some(KEY));
    p.set_up(&address, "tiny", None);
    assert_eq!(p.keys(), std::slice::from_ref(&address));
}

#[path = "common/helper_jobs.rs"]
mod helper_jobs;

#[test]
fn five_helper_jobs_use_local_chat_and_off_makes_no_request() {
    let mut p = Placing::new("helper-local");
    p.set_up(&p.server.address(), "tiny", Some(KEY));
    let server = &p.server;
    helper_jobs::exercise(
        &p._core,
        &mut p.w,
        p.app,
        &p.data.0.join("app"),
        |v| server.says(Reply::Says(v.to_string())),
        true,
    );
    let requests = server.asked();
    assert_eq!(requests.len(), 5);
    assert!(requests[3].body.to_string().contains("fn tide_marker"));
    assert!(requests[3].body.to_string().contains("fn second_clock"));
    assert!(
        requests[3]
            .body
            .to_string()
            .contains("Read the harbour scale.")
    );
    assert!(
        !requests[3]
            .body
            .to_string()
            .contains("examplefixturebasename")
    );
    assert!(!requests[3].body.to_string().contains("fn unrelated_marker"));
    assert!(requests.iter().all(|r| r.body["model"] == "tiny"
        && r.authorization.as_deref() == Some(&format!("Bearer {KEY}"))));
    p.key_kept_nowhere(KEY);
}

#[test]
#[ignore = "requires an explicitly supplied local Ollama address and model"]
fn installed_ollama_answers_each_helper_job() {
    let mut p = Placing::new("helper-ollama");
    p.set_up(
        &std::env::var("ALIGN52_TEST_OLLAMA").unwrap(),
        &std::env::var("ALIGN52_TEST_MODEL").unwrap(),
        None,
    );
    #[cfg(unix)]
    p.w.c
        .stream()
        .set_read_timeout(Some(Duration::from_secs(75)))
        .unwrap();
    let agents = p.w.ok::<call::LocalAgents>(&Empty {});
    for id in ["codex", "claude", "opencode", "copilot", "pi", "aider"] {
        assert!(agents.contains(&id.to_owned()), "{agents:?}");
    }
    helper_jobs::exercise(
        &p._core,
        &mut p.w,
        p.app,
        &p.data.0.join("app"),
        |_| {},
        false,
    );
}

#[test]
fn helper_credentials_stay_at_the_configured_address_on_a_redirect() {
    let mut p = Placing::new("helper-redirect");
    std::fs::write(p.data.0.join("app/README.md"), "Read tide times.").unwrap();
    p.set_up(&p.server.address(), "tiny", Some(KEY));
    let other = Server::start();
    p.server
        .says(Reply::After(1, Box::new(Reply::Redirect(other.address()))));
    assert!(!matches!(
        p.w.raw("helper.draft", json!({"id":p.app})),
        align52_proto::Outcome::Ok(_)
    ));
    assert!(other.asked().is_empty());
}

#[test]
fn a_raster_picture_only_reaches_a_model_that_accepts_images() {
    let mut p = Placing::new("helper-vision");
    p.set_up(&p.server.address(), "tiny", Some(KEY));
    p.server.with(|s| s.models = vec!["tiny"]);
    std::fs::write(p.data.0.join("app/clock.png"), [137, 80, 78, 71]).unwrap();
    let args = json!({"project_id":p.app,"at":"part/clock","picture":{"file":"clock.png","sentence":"The clock is blue."}});
    assert!(
        matches!(p.w.raw("helper.picture",args.clone()),align52_proto::Outcome::Ok(v) if v.is_null())
    );
    assert!(
        !p.server
            .asked()
            .iter()
            .any(|r| r.path.ends_with("/chat/completions"))
    );
    p.server.with(|s| s.image_input = true);
    p.server.says(Reply::Says(
        json!({"answer":{"at":"part/clock","text":"The clock is red."}}).to_string(),
    ));
    assert!(
        matches!(p.w.raw("helper.picture",args),align52_proto::Outcome::Ok(v) if v["text"]=="The clock is red.")
    );
    let asks = p.server.asked();
    let job = asks
        .iter()
        .find(|r| r.path.ends_with("/chat/completions"))
        .unwrap();
    assert!(
        job.body
            .to_string()
            .contains("data:image/png;base64,iVBORw==")
    );
}

#[test]
fn the_next_prompt_prints_the_helpers_likely_part_beside_its_file() {
    use align52_proto::{FixtureScript, Route};
    use std::io::Write;
    use std::process::{Command, Stdio};
    let mut p = Placing::new("tt-registry-hint");
    p.set_up(&p.server.address(), "tiny", None);
    let root = p.data.0.join("app");
    std::fs::create_dir_all(root.join(".align52/project")).unwrap();
    std::fs::write(
        root.join(".align52/project/parts.md"),
        include_str!("fixtures/project-plan/parts.md"),
    )
    .unwrap();
    let script = FixtureScript {
        route: Route::Unknown,
        refuse: None,
        unrecordable: false,
        pause: false,
        agent: None,
    };
    p.w.ok::<call::FixtureScript>(&script);
    let mut capture = typed(ThoughtId::mint(), "Add a new source file");
    capture.project_id = Some(p.app);
    capture.agent = Some("fixture".into());
    p.w.ok::<call::ThoughtCapture>(&capture);
    let log = p.w.ok::<call::FixtureScript>(&script);
    let token = &log.launched.last().unwrap().token;
    let mut agent = p._core.agent(token);
    agent.ready();
    agent.begin();
    let hook = |payload: Value| {
        let mut c = Command::new(common::EXE)
            .args(["hook", "claude"])
            .current_dir(&root)
            .env("HOME", &p.data.0)
            .env("USERPROFILE", &p.data.0)
            .env("ALIGN52_SOCKET", p.data.0.join("core.sock"))
            .env(
                "ALIGN52_TOKEN",
                serde_json::to_value(token).unwrap().as_str().unwrap(),
            )
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        c.stdin
            .take()
            .unwrap()
            .write_all(payload.to_string().as_bytes())
            .unwrap();
        let out = c.wait_with_output().unwrap();
        assert!(out.status.success());
        String::from_utf8(out.stdout).unwrap()
    };
    let editor = |name: &str| json!({"hook_event_name":name,"tool_name":"Write","tool_use_id":"1","cwd":root,"tool_input":{"file_path":"clock.rs"}});
    hook(editor("PreToolUse"));
    std::fs::write(root.join("clock.rs"), "fn clock() {}").unwrap();
    hook(editor("PostToolUse"));
    let suggestion =
        json!({"answer":[{"code":{"kind":"file","path":"clock.rs"},"part":"part/core"}]});
    p.server.says(Reply::Says(suggestion.to_string()));
    assert!(hook(json!({"hook_event_name":"Stop"})).is_empty());
    assert!(p.server.asked().is_empty());
    let out: Value = serde_json::from_str(&hook(
        json!({"hook_event_name":"UserPromptSubmit","prompt":"Continue"}),
    ))
    .unwrap();
    assert!(
        out["hookSpecificOutput"]["additionalContext"]
            .as_str()
            .unwrap()
            .contains("clock.rs (likely part/core)")
    );
    assert_eq!(p.server.asked().len(), 1);
}

/// A transition on the Project page starts independent readers. Its two
/// prompts have no terminal or builder history, including after a build.
fn ready_clock(p: &mut Placing) -> align52_proto::PackageCheck {
    use align52_proto::*;
    let root = p.data.0.join("app");
    let folder = root.join(".align52/project");
    std::fs::create_dir_all(folder.join("packages")).unwrap();
    std::fs::write(
        folder.join("parts.md"),
        "# Parts\n\n## Harbour\nKey: part/harbour\n\nShow the harbour clock.\n",
    )
    .unwrap();
    std::fs::write(folder.join("packages/clock.md"),"# Clock\nKey: package/clock\nAt: part/harbour\nState: draft\n\n## Outcome\n\nShow tide times. Which harbour to use is undecided.\n\n## Reuse\n\n`clock.rs`\n").unwrap();
    std::fs::write(root.join("clock.rs"), "fn tide_time() {}").unwrap();
    let page = p.w.ok::<call::PlanRead>(&ReadPlan {
        since_record: None,
        project_id: Some(p.app),
        since: None,
        cursor: None,
    });
    let mut e = page
        .items
        .into_iter()
        .find(|i| i.element.key == "package/clock")
        .unwrap()
        .element;
    let ElementBody::Package { package, .. } = &mut e.body else {
        panic!()
    };
    package.state = PackageState::Ready;
    p.w.ok::<call::PlanWrite>(&EditPlan {
        project_id: Some(p.app),
        if_rev: Some(page.rev),
        edit: PlanEdit::Write {
            element: e,
            after: None,
        },
    });
    let deadline = std::time::Instant::now() + Duration::from_secs(200);
    loop {
        let a = p.w.ok::<call::PackageActivity>(&Some(p.app));
        assert!(
            a.runs.is_empty(),
            "review must never launch the working agent"
        );
        if let Some(c) = a.checks.into_iter().find(|c| c.at == "package/clock") {
            return c;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "the two readers return"
        );
        std::thread::sleep(Duration::from_millis(150));
    }
}
#[test]
fn marking_a_package_ready_uses_two_fresh_readers_and_no_worker() {
    let mut p = Placing::new("pkg-readers");
    p.set_up(&p.server.address(), "tiny", None);
    for text in [
        "Which harbour supplies the tide times?",
        "What happens when the tide service is unavailable?",
    ] {
        p.server.says(Reply::Says(
            json!({"answer":[{"at":"package/clock","text":text}]}).to_string(),
        ));
    }
    let check = ready_clock(&mut p);
    assert_eq!(check.readers, 2);
    assert_eq!(check.marks.len(), 2);
    assert_eq!(check.error, None);
    let requests = p.server.asked();
    assert_eq!(requests.len(), 2);
    assert_ne!(
        requests[0].body["messages"][0],
        requests[1].body["messages"][0]
    );
    assert!(
        requests
            .iter()
            .all(|r| r.body.to_string().contains("fn tide_time"))
    );
}
#[test]
#[ignore = "requires a loopback Ollama server with the specified model installed"]
fn marking_ready_on_installed_ollama_returns_marks() {
    let mut p = Placing::new("helper-ollama");
    p.set_up(
        &std::env::var("ALIGN52_TEST_OLLAMA").unwrap(),
        &std::env::var("ALIGN52_TEST_MODEL").unwrap(),
        None,
    );
    let check = ready_clock(&mut p);
    eprintln!("Fresh readers: {}; marks: {:?}", check.readers, check.marks);
    assert_eq!(check.error, None);
    assert_eq!(check.readers, 2);
    assert!((1..=5).contains(&check.marks.len()));
}
