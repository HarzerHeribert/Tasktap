//! “The helper” returns proposals and marks. A disabled job stops before reading a project,
//! looking up a credential or contacting a provider. No job writes to a project.
use crate::{
    calls::{self, Cx},
    chatgpt, effects, own, secrets,
    store::{self, Tx},
};
use serde_json::{Value, json};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::mpsc,
};
use tasktap_proto::{call, *};

pub fn choices(tx: &Tx) -> store::Result<ModelChoices> {
    Ok(match tx.pref(PrefKey::ModelChoices)?.map(|p| p.value) {
        Some(PrefValue::ModelChoices(Some(c))) => c,
        _ => ModelChoices {
            helper: None,
            jobs: HelperJobs {
                first_draft: true,
                loose_code: true,
                sentence_picture: true,
                fresh_eyes: true,
                result_line: true,
            },
            agents_model: None,
            disabled_agents: vec![],
        },
    })
}

pub fn settings(cx: &mut Cx, args: SettingsValues<ModelChoices>) -> Result<ModelSettings, Error> {
    if let Some(value) = args.set {
        let helper_model = match &value.helper {
            Some(HelperModel::Local { model }) => Some(model),
            _ => None,
        };
        if helper_model
            .into_iter()
            .chain(&value.agents_model)
            .any(|m| !secrets::plain(m) || m.len() > 200 || m.starts_with('-'))
            || json_len(&value) > MAX_LINE
        {
            return Err(Error::new(
                Code::Invalid,
                "The model choices contain an invalid name or exceed the size limit.",
            ));
        }
        effects::write(cx.core, |tx| {
            tx.put_pref(&PrefValue::ModelChoices(Some(value)))
                .map_err(effects::stored)
        })?;
    }
    effects::read(cx.core, |tx| {
        Ok(ModelSettings {
            choices: choices(tx)?,
            chatgpt: match tx.pref(PrefKey::Chatgpt)?.map(|p| p.value) {
                Some(PrefValue::Chatgpt(c)) => c,
                _ => None,
            },
            local: match tx.pref(PrefKey::OwnModel)?.map(|p| p.value) {
                Some(PrefValue::OwnModel(c)) => c,
                _ => None,
            },
        })
    })
}

enum Provider {
    Chat(String),
    Local(own::Connection),
}
fn provider(tx: &Tx, enabled: fn(&HelperJobs) -> bool) -> store::Result<Option<Provider>> {
    let c = choices(tx)?;
    if !enabled(&c.jobs) || c.helper == Some(HelperModel::Off) {
        return Ok(None);
    }
    if matches!(c.helper, None | Some(HelperModel::Chatgpt)) {
        if let Some(model) = chatgpt::model(tx)? {
            return Ok(Some(Provider::Chat(model)));
        }
        if c.helper.is_some() {
            return Ok(None);
        }
    }
    let Some(mut local) = own::connection(tx)? else {
        return Ok(None);
    };
    if let Some(HelperModel::Local { model }) = c.helper {
        local.model = model
    }
    if !crate::local_model::local(&local.address) {
        return Ok(None);
    }
    Ok(Some(Provider::Local(local)))
}

pub struct Prompt {
    pub instruction: &'static str,
    text: String,
    image: Option<String>,
}
impl Prompt {
    pub fn chat(&self) -> Value {
        match &self.image {
            Some(url) => {
                json!([{"type":"text","text":self.text},{"type":"image_url","image_url":{"url":url}}])
            }
            None => json!(self.text),
        }
    }
    pub fn responses(&self) -> Value {
        match &self.image {
            Some(url) => {
                json!([{"type":"input_text","text":self.text},{"type":"input_image","image_url":url}])
            }
            None => json!(self.text),
        }
    }
}

type Ask = Box<dyn FnOnce(&Prompt) -> Result<String, String> + Send>;
struct Input {
    text: String,
    image: Option<String>,
}
impl From<String> for Input {
    fn from(text: String) -> Self {
        Self { text, image: None }
    }
}
type ReadInput = Box<dyn FnOnce(Option<&own::Connection>) -> Result<Option<Input>, String> + Send>;

fn run<C, T>(
    cx: &mut Cx,
    enabled: fn(&HelperJobs) -> bool,
    instruction: &'static str,
    input: impl FnOnce(&Tx) -> store::Result<ReadInput>,
) -> Option<Control>
where
    C: Call<Result = Option<T>>,
    T: serde::de::DeserializeOwned + serde::Serialize + Send + 'static,
{
    let result = effects::read(cx.core, |tx| match provider(tx, enabled)? {
        Some(p) => Ok(Some((p, input(tx)?))),
        None => Ok(None),
    });
    let (p, read) = match result {
        Ok(Some(x)) => x,
        Ok(None) => return Some(C::reply(cx.id, Ok(None))),
        Err(e) => return Some(C::reply(cx.id, Err(e))),
    };
    let (ask, local): (Ask, _) = match p {
        Provider::Chat(model) => {
            let (give, token) = mpsc::channel();
            chatgpt::renew(cx.core, give);
            let service = cx.core.chatgpt.asking();
            (
                Box::new(move |prompt| {
                    service
                        .ask(&model, prompt, own::FIRST, token, mpsc::channel())
                        .map_err(|e| match e {
                            crate::agents::checks::Failed::Why(s) => s,
                            _ => "ChatGPT could not answer.".into(),
                        })
                }),
                None,
            )
        }
        Provider::Local(to) => {
            let service = cx.core.own.clone();
            let connection = to.clone();
            (
                Box::new(move |prompt| service.ask(&connection, prompt)),
                Some(to),
            )
        }
    };
    calls::off_thread::<C, _>(
        cx,
        move || {
            let Some(data) = read(local.as_ref())? else {
                return Ok(None);
            };
            let answer = ask(&Prompt {
                instruction,
                text: data.text,
                image: data.image,
            })?;
            let answer = answer.trim();
            let answer = answer
                .strip_prefix("```json")
                .and_then(|s| s.strip_suffix("```"))
                .unwrap_or(answer);
            let value: Value =
                serde_json::from_str(answer).map_err(|_| "The helper returned unreadable JSON.")?;
            let value = value
                .get("answer")
                .ok_or("The helper answer is missing.")?
                .clone();
            serde_json::from_value::<Option<T>>(value)
                .map_err(|_| "The helper answer has the wrong shape.".into())
        },
        |_, r: Result<Option<T>, String>| r.map_err(|e| Error::new(Code::Failed, e)),
    )
}

fn root(tx: &Tx, id: ProjectId) -> store::Result<PathBuf> {
    tx.project(id)?
        .filter(|p| p.open && p.kind == ProjectKind::Folder)
        .map(|p| PathBuf::from(p.folder))
        .ok_or(store::Error::NotFound)
}
// The project is the file boundary, including when an entry is a symbolic link.
fn bytes(root: &Path, relative: &str, max: u64) -> Result<Vec<u8>, String> {
    let root = root.canonicalize().map_err(|e| e.to_string())?;
    let p = root
        .join(relative)
        .canonicalize()
        .map_err(|e| e.to_string())?;
    if !p.starts_with(root) || !p.is_file() {
        return Err("The helper needs a file in the open project.".into());
    }
    let mut buf = Vec::new();
    fs::File::open(p)
        .and_then(|f| f.take(max).read_to_end(&mut buf))
        .map_err(|e| e.to_string())?;
    Ok(buf)
}
fn text(root: &Path, path: &str) -> Result<String, String> {
    Ok(String::from_utf8_lossy(&bytes(root, path, 16000)?).into_owned())
}
// Filter the strings individually so redaction never consumes JSON punctuation or another field.
fn safe_text(mut v: Value) -> String {
    fn redact(v: &mut Value) {
        match v {
            Value::String(s) => *s = secrets::redact(s),
            Value::Array(a) => a.iter_mut().for_each(redact),
            Value::Object(o) => o.values_mut().for_each(redact),
            _ => {}
        }
    }
    redact(&mut v);
    v.to_string()
}
fn context(value: Value) -> Result<Option<Input>, String> {
    Ok(Some(safe_text(value).into()))
}
pub fn draft(cx: &mut Cx, a: Ref<ProjectId>) -> Option<Control> {
    run::<call::HelperDraft, DraftProject>(
        cx,
        |j| j.first_draft,
        r#"Draft one purpose sentence and the project's parts using only the README and directory names. Return JSON {"answer":{"purpose":"...","parts":[{"name":"...","text":"..."}]}}."#,
        |tx| {
            let root = root(tx, a.id)?;
            Ok(Box::new(move |_| {
                let mut layout = fs::read_dir(&root)
                    .map_err(|e| e.to_string())?
                    .flatten()
                    .filter_map(|e| e.file_name().into_string().ok())
                    .filter(|s| !s.starts_with('.'))
                    .collect::<Vec<_>>();
                layout.sort();
                layout.truncate(150);
                let readme = ["README.md", "README", "README.rst"]
                    .iter()
                    .find_map(|f| text(&root, f).ok());
                context(json!({"layout":layout,"readme":readme}))
            }))
        },
    )
}
pub fn part(cx: &mut Cx, a: LooseCode) -> Option<Control> {
    run::<call::HelperPart, Vec<LikelyPart>>(
        cx,
        |j| j.loose_code,
        r#"Match each supplied code piece to an existing part key. Leave uncertain pieces out. Copy code objects exactly. Return JSON {"answer":[{"code":{"kind":"file","path":"..."},"part":"part/..."}]}."#,
        |tx| {
            let root = root(tx, a.project_id)?;
            Ok(Box::new(move |_| {
                context(json!({"parts":text(&root,".tasktap/project/parts.md")?,"pieces":a.pieces}))
            }))
        },
    )
}
pub fn picture(cx: &mut Cx, a: CheckPicture) -> Option<Control> {
    run::<call::HelperPicture, PlanMark>(
        cx,
        |j| j.sentence_picture,
        r#"Compare the supplied picture to its caption. If they disagree return JSON {"answer":{"at":"the supplied key","text":"one specific discrepancy"}}. If they agree return {"answer":null}."#,
        |tx| {
            let root = root(tx, a.project_id)?;
            Ok(Box::new(move |local| {
                let f = &a.picture.file;
                let mut data = json!({"at":a.at,"sentence":a.picture.sentence});
                let ext = Path::new(f)
                    .extension()
                    .and_then(|s| s.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase();
                if matches!(ext.as_str(), "svg" | "html" | "htm") {
                    data["picture"] = json!(text(&root, f)?);
                    return context(data);
                }
                let mime = match ext.as_str() {
                    "png" => "image/png",
                    "jpg" | "jpeg" => "image/jpeg",
                    "webp" => "image/webp",
                    _ => return Ok(None),
                };
                if let Some(local) = local
                    && !crate::local_model::vision(local)
                {
                    return Ok(None);
                }
                let buf = bytes(&root, f, 4 * 1024 * 1024 + 1)?;
                if buf.len() > 4 * 1024 * 1024 {
                    return Err("The helper picture exceeds 4 MiB.".into());
                }
                Ok(Some(Input {
                    text: safe_text(data),
                    image: Some(format!("data:{mime};base64,{}", chatgpt::base64(&buf))),
                }))
            }))
        },
    )
}
pub fn review(cx: &mut Cx, a: FreshEyes) -> Option<Control> {
    run::<call::HelperReview, Vec<PlanMark>>(
        cx,
        |j| j.fresh_eyes,
        r#"Review the plan from the builder's and the user's perspectives. If a result is given, compare it to the plan. Mark only specific unclear decisions, uncovered cases (at most three) or user-data concerns. Use supplied element keys. Return JSON {"answer":[{"at":"...","text":"..."}]} with at most five marks."#,
        |tx| {
            let root = root(tx, a.project_id)?;
            let result = a.result.map(|r| tx.result_body(r)).transpose()?.flatten();
            Ok(Box::new(move |_| {
                let mut plan = Vec::new();
                for f in ["purpose.md", "parts.md", "decided.md", "open.md"] {
                    if let Ok(s) = text(&root, &format!(".tasktap/project/{f}")) {
                        plan.push(s)
                    }
                }
                let part = a.at.split('/').nth(1).unwrap_or("");
                if !part.is_empty() && part.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
                    for section in ["flow", "states", "look", "packages"] {
                        if let Ok(s) = text(&root, &format!(".tasktap/project/{section}/{part}.md"))
                        {
                            plan.push(s)
                        }
                    }
                }
                context(json!({"at":a.at,"plan":plan,"result":result}))
            }))
        },
    )
}
pub fn result(cx: &mut Cx, a: Ref<ResultId>) -> Option<Control> {
    run::<call::HelperResult, String>(
        cx,
        |j| j.result_line,
        r#"Write one line naming what was built and anything still waiting, from this result alone. Return JSON {"answer":"..."}."#,
        |tx| {
            let result = tx.result_body(a.id)?.ok_or(store::Error::NotFound)?;
            Ok(Box::new(move |_| {
                context(json!({"result":result.chars().take(16000).collect::<String>()}))
            }))
        },
    )
}
