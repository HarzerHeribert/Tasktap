//! “The helper” returns suggestions and marks. A disabled job stops before reading a project,
//! looking up a credential or contacting a provider. Registry writes apply their result through the plan service.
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
    pub schema: Value,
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

// “The helper”: constrain generation to the public reply shape where the provider supports schemas.
fn answer_schema(job: Name, input: &Value) -> Value {
    fn object(properties: Value) -> Value {
        let keys = properties
            .as_object()
            .unwrap()
            .keys()
            .cloned()
            .collect::<Vec<_>>();
        json!({"type":"object","properties":properties,"required":keys,"additionalProperties":false})
    }
    fn array(item: Value) -> Value {
        json!({"type":"array","items":item})
    }
    let string = json!({"type":"string"});
    let mut keys = vec![];
    if let Some(at) = input["at"].as_str() {
        keys.push(at);
    }
    keys.extend(part_keys(input));
    let mark = object(json!({"at":{"type":"string","enum":keys},"text":string}));
    let answer = match job {
        Name::HelperDraft => object(
            json!({"purpose":string,"vision":object(json!({"for_whom":string,"done_when":string,"left_out":string})),"parts":array(object(json!({"name":string,"text":string,"folders":array(string.clone())})))}),
        ),
        Name::HelperPart | Name::RegistrySuggest => {
            let path =
                object(json!({"kind":{"type":"string","enum":["file","folder"]},"path":string}));
            let symbol = object(
                json!({"kind":{"type":"string","enum":["symbol"]},"path":string,"name":string}),
            );
            let parts = part_keys(input);
            let field = if parts.is_empty() {
                string.clone()
            } else {
                json!({"type":"string","enum":parts})
            };
            array(object(json!({"part":field,"code":{"anyOf":[path,symbol]}})))
        }
        Name::HelperPicture => json!({"anyOf":[mark,{"type":"null"}]}),
        Name::HelperReview => array(mark),
        Name::HelperResult | Name::RegistryWrite => string,
        _ => unreachable!("only the five helper calls generate answers"),
    };
    object(json!({"answer":answer}))
}

fn part_keys(input: &Value) -> Vec<&str> {
    input["keys"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect()
}
type Ask = Box<dyn FnOnce(&Prompt) -> Result<String, String> + Send>;
#[derive(Clone)]
struct Input {
    text: String,
    image: Option<String>,
}
impl From<String> for Input {
    fn from(text: String) -> Self {
        Self { text, image: None }
    }
}
type ReadInput =
    Box<dyn FnOnce(Option<&(own::Connection, own::Own)>) -> Result<Option<Input>, String> + Send>;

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
    generate::<C, T, T>(cx, enabled, instruction, input, None, |value| {
        Ok(Some(value))
    })
}

// “The helper”. Registry writes apply the answer under the project lock before replying.
fn generate<C, T, R>(
    cx: &mut Cx,
    enabled: fn(&HelperJobs) -> bool,
    instruction: &'static str,
    input: impl FnOnce(&Tx) -> store::Result<ReadInput>,
    hints: Option<crate::registry::HintCache>,
    finish: impl FnOnce(T) -> Result<Option<R>, String> + Send + 'static,
) -> Option<Control>
where
    C: Call<Result = Option<R>>,
    T: serde::de::DeserializeOwned + Send + 'static,
    R: serde::Serialize + Send + 'static,
{
    match prepare::<C, T>(cx.core, enabled, instruction, input, hints) {
        Ok(Some(work)) => calls::off_thread::<C, _>(
            cx,
            move || work()?.map(finish).transpose().map(Option::flatten),
            |_, r| r.map_err(|e| Error::new(Code::Failed, e)),
        ),
        Ok(None) => Some(C::reply(cx.id, Ok(None))),
        Err(e) => Some(C::reply(cx.id, Err(e))),
    }
}
type HelperWork<T> = Box<dyn FnOnce() -> Result<Option<T>, String> + Send>;
fn prepare<C, T>(
    core: &mut crate::serve::Core,
    enabled: fn(&HelperJobs) -> bool,
    instruction: &'static str,
    input: impl FnOnce(&Tx) -> store::Result<ReadInput>,
    hints: Option<crate::registry::HintCache>,
) -> Result<Option<HelperWork<T>>, Error>
where
    C: Call,
    T: serde::de::DeserializeOwned + Send + 'static,
{
    let result = effects::read(core, |tx| match provider(tx, enabled)? {
        Some(p) => Ok(Some((p, input(tx)?))),
        None => Ok(None),
    });
    let (p, read) = match result {
        Ok(Some(x)) => x,
        Ok(None) => return Ok(None),
        Err(e) => return Err(e),
    };
    let model_key = hints.as_ref().map(|_| match &p {
        Provider::Chat(model) => format!("chatgpt/{model}"),
        Provider::Local(c) => format!("{}/{}", c.address, c.model),
    });
    let (ask, local): (Ask, _) = match p {
        Provider::Chat(model) => {
            let (give, token) = mpsc::channel();
            chatgpt::renew(core, give);
            let service = core.chatgpt.asking();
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
            let service = core.own.clone();
            let caps = service.clone();
            let connection = to.clone();
            (
                Box::new(move |prompt| service.ask(&connection, prompt)),
                Some((to, caps)),
            )
        }
    };
    Ok(Some(Box::new(move || {
        let Some(data) = read(local.as_ref())? else {
            return Ok(None);
        };
        let input: Value =
            serde_json::from_str(&data.text).map_err(|_| "The helper input is invalid.")?;
        let prompt = Prompt {
            instruction,
            schema: answer_schema(C::NAME, &input),
            text: data.text,
            image: data.image,
        };
        let answer = if let (Some(hints), Some(model)) = (hints, model_key) {
            let key = crate::agents::digest(&[model.as_bytes(), prompt.text.as_bytes()]);
            let mut answers = hints.lock().map_err(|_| "The helper cache closed.")?;
            if let Some(answer) = answers.get(&key) {
                answer.clone()
            } else {
                let answer = ask(&prompt)?;
                answers.insert(key, answer.clone());
                answer
            }
        } else {
            ask(&prompt)?
        };
        let answer = answer.trim();
        let answer = answer
            .strip_prefix("```json")
            .and_then(|s| s.strip_suffix("```"))
            .unwrap_or(answer);
        let value: Value =
            serde_json::from_str(answer).map_err(|_| "The helper returned unreadable JSON.")?;
        let mut value = value
            .get("answer")
            .ok_or("The helper answer is missing.")?
            .clone();
        if C::NAME == Name::HelperDraft
            && (value["purpose"]
                .as_str()
                .is_none_or(|text| text.trim().is_empty())
                || ["for_whom", "done_when", "left_out"].iter().any(|key| {
                    value["vision"][key]
                        .as_str()
                        .is_none_or(|s| s.trim().is_empty())
                })
                || value["parts"].as_array().is_none_or(Vec::is_empty))
        {
            return Err("The helper returned no project draft.".into());
        }
        if C::NAME == Name::HelperDraft
            && let Some(parts) = value["parts"].as_array_mut()
        {
            for part in parts {
                let valid = |name: &&str| {
                    *name == "."
                        || input["folders"]
                            .as_array()
                            .is_some_and(|dirs| dirs.iter().any(|d| d.as_str() == Some(*name)))
                };
                let sources = part["folders"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .filter(valid)
                    .map(|s| {
                        if s == "." {
                            "project root".to_owned()
                        } else {
                            format!("{s}/")
                        }
                    })
                    .collect::<Vec<_>>();
                if sources.is_empty()
                    && input["folders"]
                        .as_array()
                        .is_some_and(|dirs| !dirs.is_empty())
                {
                    return Err("The draft did not name a source folder for each part.".into());
                }
                if let Some(text) = part["text"].as_str() {
                    part["text"] = json!(format!(
                        "{text}\nRead from {}",
                        if sources.is_empty() {
                            "project root".into()
                        } else {
                            sources.join(", ")
                        }
                    ));
                }
            }
        }
        if matches!(C::NAME, Name::HelperPart | Name::RegistrySuggest)
            && let Some(parts) = value.as_array_mut()
        {
            let keys = part_keys(&input);
            parts.retain(|p| {
                p["part"].as_str().is_some_and(|k| keys.contains(&k))
                    && input["pieces"]
                        .as_array()
                        .is_some_and(|pieces| pieces.contains(&p["code"]))
            });
        }
        if C::NAME == Name::HelperPicture && !value.is_null() && value["at"] != input["at"] {
            return Err("The picture mark names another element.".into());
        }
        if C::NAME == Name::HelperResult
            && let Some(line) = value.as_str()
        {
            value = json!(line.split_whitespace().collect::<Vec<_>>().join(" "));
        }
        if C::NAME == Name::HelperReview
            && let Some(marks) = value.as_array_mut()
        {
            let keys = part_keys(&input);
            marks.retain(|m| {
                m["at"] == input["at"] || m["at"].as_str().is_some_and(|key| keys.contains(&key))
            });
            marks.truncate(5);
        }
        serde_json::from_value::<Option<T>>(value)
            .map_err(|_| "The helper answer has the wrong shape.".to_string())
    })))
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
pub fn folder_start(cx: &mut Cx, a: Ref<ProjectId>) -> Option<Control> {
    let p = match crate::plan::project(cx, Some(a.id)) {
        Ok(p) => p,
        Err(e) => return Some(call::PlanStart::reply(cx.id, Err(e))),
    };
    calls::off_thread::<call::PlanStart, _>(
        cx,
        move || crate::registry::folder_start(Path::new(&p.folder)).map(|(facts, _)| facts),
        |_, result| result,
    )
}
pub fn draft(cx: &mut Cx, a: Ref<ProjectId>) -> Option<Control> {
    run::<call::HelperDraft, DraftProject>(
        cx,
        |j| j.first_draft,
        r#"Read the README and layout. State what a person can do with this project in one short sentence. Draft who uses it, an observable finish, and its scope boundary. Use only capabilities and platforms supported by the evidence. Say which point the README leaves open if needed. Group related operations into functional parts with human-readable names. For each part list the exact top folders supporting it in folders, or "." for files at the project root. A file such as README.md is evidence, never a proposed part. Return JSON {"answer":{"purpose":"...","vision":{"for_whom":"...","done_when":"...","left_out":"..."},"parts":[{"name":"...","text":"...","folders":["..."]}]}}."#,
        |tx| {
            let root = root(tx, a.id)?;
            Ok(Box::new(move |_| {
                let (facts, layout) =
                    crate::registry::folder_start(&root).map_err(|e| e.message)?;
                if facts.sources == 0 && facts.readme.is_none() {
                    return Ok(None);
                }
                let readme = facts.readme.as_ref().and_then(|f| text(&root, f).ok());
                context(json!({"layout":layout,"folders":facts.folders,"readme":readme}))
            }))
        },
    )
}
pub fn part(cx: &mut Cx, a: LooseCode) -> Option<Control> {
    parts_for::<call::HelperPart>(cx, a)
}
pub(crate) fn parts_for<C: Call<Result = Option<Vec<LikelyPart>>>>(
    cx: &mut Cx,
    a: LooseCode,
) -> Option<Control> {
    let cache = cx
        .core
        .registry
        .hints
        .entry(a.project_id)
        .or_default()
        .clone();
    generate::<C, Vec<LikelyPart>, Vec<LikelyPart>>(
        cx,
        |j| j.loose_code,
        r#"For each matching code piece copy its code object exactly. Set part to a literal identifier from keys. Return a JSON object whose answer is an array of these code and part pairs. Omit pieces with no likely part."#,
        |tx| {
            let root = root(tx, a.project_id)?;
            Ok(Box::new(move |_| {
                let parts = text(&root, ".tasktap/project/parts.md")?;
                // Plan element keys are public identifiers. Keep them as separate values:
                // in free text the secret filter correctly treats “Key: …” as a credential.
                let keys = parts
                    .lines()
                    .filter_map(|line| line.strip_prefix("Key: "))
                    .map(str::trim)
                    .filter(|key| key.starts_with("part/"))
                    .collect::<Vec<_>>();
                context(json!({"parts":parts,"keys":keys,"pieces":a.pieces}))
            }))
        },
        Some(cache),
        |value| Ok(Some(value)),
    )
}
pub fn picture(cx: &mut Cx, a: CheckPicture) -> Option<Control> {
    run::<call::HelperPicture, PlanMark>(
        cx,
        |j| j.sentence_picture,
        r#"Compare the supplied picture to its caption. Read the visible words and shapes in the picture itself. If a detail contradicts the caption, state both observations in text: "The picture shows [actual detail]. The caption says [claimed detail]." Use the exact visible words when lettering differs. Return {"answer":{"at":"<supplied at key>","text":"<observations>"}}. When the caption agrees with the picture, return {"answer":null}."#,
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
                if let Some((to, service)) = local
                    && !crate::local_model::vision(to, service.key(to)?.as_deref())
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
        |tx| review_input(tx, a),
    )
}
fn review_input(tx: &Tx, a: FreshEyes) -> store::Result<ReadInput> {
    let root = root(tx, a.project_id)?;
    if let Some(id) = a.result {
        let owner = tx
            .turn_result(id)?
            .and_then(|r| tx.thought(r.thought_id).transpose())
            .transpose()?;
        if owner.and_then(|t| t.project_id) != Some(a.project_id) {
            return Err(store::Error::NotFound);
        }
    }
    let returned = a
        .result
        .map(|id| crate::packages::returned(tx, id))
        .transpose()?
        .flatten();
    let result = match &returned {
        Some(r) => Some(serde_json::to_string(r)?),
        None => a.result.map(|r| tx.result_body(r)).transpose()?.flatten(),
    };
    let code_root = returned
        .map(|r| tx.thought(r.thought_id))
        .transpose()?
        .flatten()
        .and_then(|t| t.workdir)
        .map(|w| PathBuf::from(w.path))
        .unwrap_or_else(|| root.clone());
    Ok(Box::new(move |_| {
        let mut plan = Vec::new();
        for f in [
            "purpose.md",
            "vision.md",
            "parts.md",
            "decided.md",
            "open.md",
        ] {
            if let Ok(s) = text(&root, &format!(".tasktap/project/{f}")) {
                plan.push(s)
            }
        }
        let leaf = a.at.split('/').nth(1).unwrap_or("");
        let mut parent = None;
        if a.at.starts_with("package/")
            && let Ok(package) = text(&root, &format!(".tasktap/project/packages/{leaf}.md"))
        {
            parent = package
                .lines()
                .find_map(|s| s.strip_prefix("At: part/"))
                .map(str::to_owned);
            plan.push(package);
        }
        let part = parent.as_deref().unwrap_or(leaf);
        if !part.is_empty() && part.chars().all(|c| c.is_alphanumeric() || c == '-') {
            for section in ["flow", "states", "look"] {
                if let Ok(s) = text(&root, &format!(".tasktap/project/{section}/{part}.md")) {
                    plan.push(s)
                }
            }
        }
        // “Fresh eyes”: only open source files explicitly named in the plan.
        let keys: Vec<_> = plan
            .iter()
            .flat_map(|s| s.lines())
            .filter_map(|s| s.strip_prefix("Key: "))
            .map(str::trim)
            .collect();
        let mut code = serde_json::Map::new();
        for path in plan.iter().flat_map(|s| s.split('`').skip(1).step_by(2)) {
            let relative = Path::new(path);
            if code.len() >= 8 {
                break;
            }
            if relative
                .components()
                .any(|c| !matches!(c, std::path::Component::Normal(_)))
                || path.split('/').any(|s| s.starts_with('.'))
                || !matches!(
                    relative.extension().and_then(|x| x.to_str()),
                    Some(
                        "rs" | "ts"
                            | "tsx"
                            | "js"
                            | "jsx"
                            | "py"
                            | "go"
                            | "c"
                            | "cpp"
                            | "h"
                            | "swift"
                            | "css"
                            | "html"
                            | "java"
                            | "kt"
                            | "rb"
                            | "sh"
                            | "cs"
                            | "vue"
                            | "svelte"
                            | "zig"
                            | "toml"
                    )
                )
            {
                continue;
            }
            if let Ok(source) = bytes(&code_root, path, 4096) {
                code.insert(path.to_owned(), json!(String::from_utf8_lossy(&source)));
            }
        }
        // File names are user text too. Keep them in values so both the name
        // and source pass through the filter, even if two names redact alike.
        let code: Vec<_> = code
            .into_iter()
            .map(|(file, source)| json!({ "file": file, "source": source }))
            .collect();
        context(json!({"at":a.at,"keys":keys,"plan":plan,"code":code,"result":result}))
    }))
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

pub(crate) fn reconcile(
    cx: &mut Cx,
    input: impl FnOnce() -> Result<Value, String> + Send + 'static,
    finish: impl FnOnce(String) -> Result<Option<Revision>, String> + Send + 'static,
) -> Option<Control> {
    generate::<call::RegistryWrite, String, Revision>(
        cx,
        |jobs| jobs.loose_code,
        "A person is reconciling an existing plan element with code changed outside Tasktap. Use the current source as evidence. Identify the concrete behaviour that changed, including meaningful values and names. Rewrite the old text to describe what the code does now. Keep other facts that still hold. Return the revised plan sentence as the answer string.",
        |_| Ok(Box::new(move |_| context(input()?))),
        None,
        finish,
    )
}

// “Fresh-eyes check”. Each reader starts with the same scoped material and
// sees no other reader's answer. The package worker supplies no credentials.
const READERS: [&str; 2] = [
    "Read as someone new to this project. Reconstruct the outcome and its prerequisites. Write one short question per mark about an unclear decision. Before a build, the implementation is still to come. Compare the returned build to the agreed plan when present. Return JSON {\"answer\":[{\"at\":\"...\",\"text\":\"...\"}]} with at most two marks.",
    "Read as the implementer with only the plan and named source. Ask one short question per undecided case. Before a build, review only decisions the plan leaves open. Include consequences for user data where relevant. On a return compare the supplied code to the plan. Return JSON {\"answer\":[{\"at\":\"...\",\"text\":\"...\"}]} with at most three marks.",
];

type ReaderConnection = (own::Connection, own::Own);

fn result_reader(
    core: &mut crate::serve::Core,
) -> Result<(String, Option<ReaderConnection>), Error> {
    let role = effects::read(core, crate::plan::challenge::roles)?.check;
    let who = crate::plan::challenge::identity(&role).to_owned();
    let local = if let Some((model, _)) = crate::plan::challenge::model(core, &role)? {
        let mut connection = effects::read(core, own::connection)?
            .ok_or_else(|| Error::new(Code::Invalid, "Set the local model in Settings."))?;
        connection.model = model;
        Some((connection, core.own.clone()))
    } else {
        None
    };
    Ok((who, local))
}

fn role_marks(
    pane: &crate::terminal::Reviewer,
    who: &str,
    local: Option<&ReaderConnection>,
    instruction: &str,
    text: &str,
) -> Result<Vec<PlanMark>, String> {
    let response =
        crate::agents::checks::fresh_review(pane, who, local, &format!("{instruction}\n\n{text}"))?;
    let json = response
        .trim()
        .trim_start_matches("```json")
        .trim_end_matches("```");
    let answer: Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    serde_json::from_value(answer["answer"].clone()).map_err(|e| e.to_string())
}

// “Challenge and roles”. Keep the existing automatic check when it was
// enabled. Each perspective uses the result role and the same frozen input.
fn automatic_result_reader(
    core: &mut crate::serve::Core,
    a: &FreshEyes,
) -> Result<Option<(String, Option<ReaderConnection>)>, Error> {
    let Some(id) = a.result else { return Ok(None) };
    if !effects::read(core, |tx| Ok(provider(tx, |j| j.fresh_eyes)?.is_some()))? {
        return Ok(None);
    }
    let reader = result_reader(core)?;
    let worker = effects::read(core, |tx| {
        let result = crate::packages::returned(tx, id)?.ok_or(store::Error::NotFound)?;
        Ok(tx.thought(result.thought_id)?.and_then(|t| t.agent))
    })?;
    if worker.as_ref() == Some(&reader.0) {
        return Err(Error::new(
            Code::Invalid,
            "The worker cannot review its own build.",
        ));
    }
    Ok(Some(reader))
}

pub(crate) fn check_package(core: &mut crate::serve::Core, a: FreshEyes, event: String) {
    let mut work = Vec::new();
    // Freeze the first read for both perspectives even if Keep removes the copy.
    let material = std::sync::Arc::new(std::sync::OnceLock::new());
    let reader = automatic_result_reader(core, &a);
    let initial_error = reader.as_ref().err().map(|e| e.message.clone());
    let reader = reader.ok().flatten();
    for instruction in READERS {
        if a.result.is_some() {
            if let Some((who, local)) = reader.clone() {
                let Ok(read) = effects::read(core, |tx| review_input(tx, a.clone())) else {
                    continue;
                };
                let shared = material.clone();
                let pane = crate::terminal::reviewer(core, a.project_id, a.at.clone(), who.clone());
                let at = a.at.clone();
                let job: HelperWork<Vec<PlanMark>> = Box::new(move || {
                    let Some(input) = shared.get_or_init(|| read(None)).clone()? else {
                        return Ok(None);
                    };
                    let data: Value =
                        serde_json::from_str(&input.text).map_err(|e| e.to_string())?;
                    let keys = part_keys(&data);
                    let marks = role_marks(&pane, &who, local.as_ref(), instruction, &input.text)?
                        .into_iter()
                        .filter(|m| m.at == at || keys.contains(&m.at.as_str()))
                        .collect();
                    Ok(Some(marks))
                });
                work.push(job);
            }
            continue;
        }
        let job = prepare::<call::HelperReview, Vec<PlanMark>>(
            core,
            |j| j.fresh_eyes,
            instruction,
            |tx| {
                let read = review_input(tx, a.clone())?;
                let shared = material.clone();
                Ok(Box::new(move |local| {
                    shared.get_or_init(|| read(local)).clone()
                }))
            },
            None,
        );
        if let Ok(Some(job)) = job {
            work.push(job);
        }
    }
    let line=a.result.and_then(|id|prepare::<call::HelperResult,String>(core,|j|j.result_line,
        "Summarize what was built and what waits in one line. Return JSON with a string named answer.",
        |tx|{
            let r=crate::packages::returned(tx,id)?.ok_or(store::Error::NotFound)?;
            Ok(Box::new(move |_|context(json!({"built":r.built,"open":r.open}))))
        },None).ok().flatten());
    if work.is_empty() && line.is_none() && initial_error.is_none() {
        return;
    }
    let project = a.project_id;
    let Ok(slot) = effects::write(core, |tx| {
        tx.reserve_check(project, &event).map_err(effects::stored)
    }) else {
        return;
    };
    calls::aside(
        core,
        move || {
            let mut marks = Vec::new();
            let mut completed = 0;
            let mut error = initial_error;
            for (index, job) in work.into_iter().enumerate() {
                match job() {
                    Ok(Some(findings)) => {
                        completed += 1;
                        for m in findings.into_iter().take(if index == 0 { 2 } else { 3 }) {
                            if !m.text.trim().is_empty() && !marks.contains(&m) {
                                marks.push(m)
                            }
                        }
                    }
                    Err(why) => error = Some(why),
                    _ => (),
                }
            }
            PackageCheck {
                at: a.at,
                result: a.result,
                readers: completed,
                marks,
                line: line.and_then(|job| job().ok().flatten()),
                error,
            }
        },
        move |core, r| {
            if let Some(check) = r {
                let _ = effects::write(core, |tx| {
                    if !tx.finish_check(slot, &check).map_err(effects::stored)? {
                        return Ok(());
                    }
                    if let Some(p) = tx.project(project).map_err(effects::stored)? {
                        tx.update_project(&p).map_err(effects::stored)?;
                    }
                    Ok(())
                });
            }
        },
    );
}

pub(crate) fn choose_reviewer(tx: &Tx) -> store::Result<bool> {
    Ok(choices(tx)?.jobs.fresh_eyes && provider(tx, |j| j.fresh_eyes)?.is_none())
}

pub(crate) fn manual_review(cx: &mut Cx, mut a: ReviewPackage) -> Option<Control> {
    let (reviewer, local) = match result_reader(cx.core) {
        Ok(reader) => reader,
        Err(e) => return Some(call::PackageReview::reply(cx.id, Err(e))),
    };
    a.reviewer = reviewer;
    let mut make = || -> Result<ReadInput, Error> {
        if !matches!(a.reviewer.as_str(), "claude" | "codex") || a.worker == a.reviewer {
            return Err(Error::new(
                Code::Invalid,
                "Choose a different agent for the fresh-eyes check.",
            ));
        }
        let allowed = effects::read(cx.core, choose_reviewer)?;
        if !allowed && a.check.result.is_none() {
            return Err(Error::new(
                Code::Conflict,
                "Fresh-eyes checks use the helper selected in Models.",
            ));
        }
        let p = crate::plan::project(cx, Some(a.check.project_id))?;
        if !crate::plan::Plan::load(Path::new(&p.folder))?
            .elements()
            .iter()
            .any(|e| e.key == a.check.at && matches!(e.body, ElementBody::Package { .. }))
        {
            return Err(Error::new(
                Code::Invalid,
                "Choose a package in the project.",
            ));
        }
        if let Some(id) = a.check.result {
            let result = effects::read(cx.core, |tx| crate::packages::returned(tx, id))?
                .filter(|r| r.package == a.check.at && r.project_id == p.id)
                .ok_or_else(|| Error::new(Code::Gone, "The result belongs to another package."))?;
            if effects::read(cx.core, |tx| tx.thought(result.thought_id))?
                .and_then(|t| t.agent)
                .as_ref()
                == Some(&a.reviewer)
            {
                return Err(Error::new(
                    Code::Invalid,
                    "The worker cannot review its own build.",
                ));
            }
        }
        effects::read(cx.core, |tx| review_input(tx, a.check.clone()))
    };
    let input = match make() {
        Ok(i) => i,
        Err(e) => return Some(call::PackageReview::reply(cx.id, Err(e))),
    };
    let project = a.check.project_id;
    let event = a
        .check
        .result
        .map(|r| r.uuid().to_string())
        .unwrap_or_else(|| format!("ready-{}", a.check.at));
    let pane = crate::terminal::reviewer(cx.core, project, a.check.at.clone(), a.reviewer.clone());
    calls::off_thread::<call::PackageReview, _>(
        cx,
        move || -> Result<PackageCheck, String> {
            let text = input(None)?.ok_or("The reviewer needs a plan.")?.text;
            let data: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
            let keys = part_keys(&data);
            let mut marks = Vec::new();
            for (index, instruction) in READERS.iter().enumerate() {
                let findings = role_marks(&pane, &a.reviewer, local.as_ref(), instruction, &text)?;
                for m in findings
                    .into_iter()
                    .filter(|m| {
                        !m.text.trim().is_empty()
                            && (m.at == a.check.at || keys.contains(&m.at.as_str()))
                    })
                    .take(2 + index)
                {
                    if !marks.contains(&m) {
                        marks.push(m)
                    }
                }
            }
            Ok(PackageCheck {
                at: a.check.at,
                result: a.check.result,
                readers: 2,
                marks,
                line: None,
                error: None,
            })
        },
        move |core, result| {
            let check = result.map_err(|msg| Error::new(Code::Failed, msg))?;
            effects::write(core, |tx| {
                tx.put_package_check(project, &event, &check)
                    .map_err(effects::stored)?;
                if let Some(p) = tx.project(project).map_err(effects::stored)? {
                    tx.update_project(&p).map_err(effects::stored)?
                }
                Ok(())
            })?;
            Ok(check)
        },
    )
}
