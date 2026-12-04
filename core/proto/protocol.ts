// Generated from core/proto. Do not edit: run `BLESS=1 cargo test -p tasktap-proto`.

export const VERSION = 1;
export const MAX_FRAME = 1048576;
export const MAX_DATA_FRAME = 65536;
export const MAX_DATA = 65531;
export const MAX_CREDIT = 4194304;
export const MAX_PENDING_CALLS = 64;
export const MAX_STREAMS = 64;
export const MAX_TERMINAL_CLIENTS = 8;
export const MAX_TERMINAL_SIZE = 1000;
export const READ_HOLD = 2;
export const DECIDED_HOLD = 3;
export const PREVIEWS = 4;
// Bounds of what a call writes into a row; a call over one is `invalid`. MAX_TEXT: a thought's
// text, a question's detail, a text answer. MAX_LINE: a question's prompt and its choices, a
// router's brief, a session's error, a project's name, color, folder and aliases, a device's
// name. Both count bytes of JSON: `new TextEncoder().encode(JSON.stringify(value)).length`.
// MAX_POINTS: the points of a thought's strokes, an empty stroke counting as one.
export const MAX_TEXT = 65536;
export const MAX_LINE = 8192;
export const MAX_POINTS = 2048;
/** The value of each preference while none is stored: deleting one restores it. */
export const PREF_DEFAULTS: { [K in PrefKey]: Extract<Pref, { id: K }>["value"] } = {"agent":null,"agent_commands":[],"agent_options":[],"agent_roles":{"build":"codex","challenge":"codex","check":"claude","draw":"claude"},"agent_weights":[],"capture_key":null,"chatgpt":null,"hold":5,"keep_days":0,"keys":[],"model_choices":null,"motion_ambient":"breathing","no_key":null,"own_agents":[],"own_model":null,"question_key":null,"return_sends":true,"setup_hidden":false,"speech_by":null,"speech_languages":[],"talk_key":null,"terminal_bold_bright":true,"terminal_contrast":true,"terminal_font":"","terminal_line_height":100,"terminal_size":14,"text_size":"default","update_checks":true,"yes_key":null};
export type HostUpdateCalls = { 'host.update': { args: HostUpdateArgs; result: HostUpdate }; 'host.restart': { args: Record<string, never>; result: null } };
/** The keys of Tasktap's own window (core/proto/src/keys.rs): each command's key as the Mac has it, what it does after "for", whether the menu has it, and its key and words on each system. */
export const APP_KEYS: ({ id: string; key: string; name: string; menu: boolean } & { mac: Shortcut; windows: Shortcut; says: { mac: string; windows: string } })[] = [{"id":"new-task","key":"⌘N","mac":{"alt":false,"code":"KeyN","control":false,"meta":true,"shift":false},"menu":true,"name":"New task","says":{"mac":"⌘N","windows":"Ctrl+Shift+N"},"windows":{"alt":false,"code":"KeyN","control":true,"meta":false,"shift":true}},{"id":"new-terminal","key":"⌘T","mac":{"alt":false,"code":"KeyT","control":false,"meta":true,"shift":false},"menu":true,"name":"New terminal","says":{"mac":"⌘T","windows":"Ctrl+Shift+T"},"windows":{"alt":false,"code":"KeyT","control":true,"meta":false,"shift":true}},{"id":"open-workspace","key":"⌘O","mac":{"alt":false,"code":"KeyO","control":false,"meta":true,"shift":false},"menu":true,"name":"New project","says":{"mac":"⌘O","windows":"Ctrl+Shift+O"},"windows":{"alt":false,"code":"KeyO","control":true,"meta":false,"shift":true}},{"id":"pop-out","key":"⇧⌘N","mac":{"alt":false,"code":"KeyN","control":false,"meta":true,"shift":true},"menu":true,"name":"Open project in new window","says":{"mac":"⇧⌘N","windows":"Ctrl+Shift+M"},"windows":{"alt":false,"code":"KeyM","control":true,"meta":false,"shift":true}},{"id":"close-tab","key":"⌘W","mac":{"alt":false,"code":"KeyW","control":false,"meta":true,"shift":false},"menu":true,"name":"Close tab","says":{"mac":"⌘W","windows":"Ctrl+Shift+W"},"windows":{"alt":false,"code":"KeyW","control":true,"meta":false,"shift":true}},{"id":"find","key":"⌘F","mac":{"alt":false,"code":"KeyF","control":false,"meta":true,"shift":false},"menu":true,"name":"Find in terminal","says":{"mac":"⌘F","windows":"Ctrl+Shift+F"},"windows":{"alt":false,"code":"KeyF","control":true,"meta":false,"shift":true}},{"id":"sidebar","key":"⌃⌘S","mac":{"alt":false,"code":"KeyS","control":true,"meta":true,"shift":false},"menu":true,"name":"Show or hide sidebar","says":{"mac":"⌃⌘S","windows":"Ctrl+Shift+S"},"windows":{"alt":false,"code":"KeyS","control":true,"meta":false,"shift":true}},{"id":"split-right","key":"⌘D","mac":{"alt":false,"code":"KeyD","control":false,"meta":true,"shift":false},"menu":true,"name":"Split right","says":{"mac":"⌘D","windows":"Ctrl+Shift+D"},"windows":{"alt":false,"code":"KeyD","control":true,"meta":false,"shift":true}},{"id":"split-down","key":"⇧⌘D","mac":{"alt":false,"code":"KeyD","control":false,"meta":true,"shift":true},"menu":true,"name":"Split down","says":{"mac":"⇧⌘D","windows":"Ctrl+Shift+E"},"windows":{"alt":false,"code":"KeyE","control":true,"meta":false,"shift":true}},{"id":"project-tab","key":"⌘U","mac":{"alt":false,"code":"KeyU","control":false,"meta":true,"shift":false},"menu":true,"name":"Switch between Project and terminal","says":{"mac":"⌘U","windows":"Ctrl+Shift+U"},"windows":{"alt":false,"code":"KeyU","control":true,"meta":false,"shift":true}},{"id":"open-beside","key":"⇧⌘U","mac":{"alt":false,"code":"KeyU","control":false,"meta":true,"shift":true},"menu":true,"name":"Open the plan beside the terminal","says":{"mac":"⇧⌘U","windows":"Ctrl+Shift+Y"},"windows":{"alt":false,"code":"KeyY","control":true,"meta":false,"shift":true}},{"id":"preview","key":"⌘P","mac":{"alt":false,"code":"KeyP","control":false,"meta":true,"shift":false},"menu":true,"name":"Switch between terminal and preview","says":{"mac":"⌘P","windows":"Ctrl+Shift+P"},"windows":{"alt":false,"code":"KeyP","control":true,"meta":false,"shift":true}},{"id":"reload-preview","key":"⌘R","mac":{"alt":false,"code":"KeyR","control":false,"meta":true,"shift":false},"menu":true,"name":"Reload preview","says":{"mac":"⌘R","windows":"Ctrl+Shift+R"},"windows":{"alt":false,"code":"KeyR","control":true,"meta":false,"shift":true}},{"id":"bigger","key":"⌘=","mac":{"alt":false,"code":"Equal","control":false,"meta":true,"shift":false},"menu":true,"name":"Increase terminal text size","says":{"mac":"⌘=","windows":"Ctrl+="},"windows":{"alt":false,"code":"Equal","control":true,"meta":false,"shift":false}},{"id":"smaller","key":"⌘-","mac":{"alt":false,"code":"Minus","control":false,"meta":true,"shift":false},"menu":true,"name":"Decrease terminal text size","says":{"mac":"⌘-","windows":"Ctrl+-"},"windows":{"alt":false,"code":"Minus","control":true,"meta":false,"shift":false}},{"id":"reset","key":"⌘0","mac":{"alt":false,"code":"Digit0","control":false,"meta":true,"shift":false},"menu":true,"name":"Reset terminal text size","says":{"mac":"⌘0","windows":"Ctrl+0"},"windows":{"alt":false,"code":"Digit0","control":true,"meta":false,"shift":false}},{"id":"settings","key":"⌘,","mac":{"alt":false,"code":"Comma","control":false,"meta":true,"shift":false},"menu":true,"name":"Settings","says":{"mac":"⌘,","windows":"Ctrl+,"},"windows":{"alt":false,"code":"Comma","control":true,"meta":false,"shift":false}},{"id":"session","key":"⌘I","mac":{"alt":false,"code":"KeyI","control":false,"meta":true,"shift":false},"menu":true,"name":"Session details","says":{"mac":"⌘I","windows":"Ctrl+Shift+I"},"windows":{"alt":false,"code":"KeyI","control":true,"meta":false,"shift":true}},{"id":"section-thoughts","key":"⌘1","mac":{"alt":false,"code":"Digit1","control":false,"meta":true,"shift":false},"menu":false,"name":"Tasks in Settings","says":{"mac":"⌘1","windows":"Ctrl+1"},"windows":{"alt":false,"code":"Digit1","control":true,"meta":false,"shift":false}},{"id":"section-agents","key":"⌘2","mac":{"alt":false,"code":"Digit2","control":false,"meta":true,"shift":false},"menu":false,"name":"Agents in Settings","says":{"mac":"⌘2","windows":"Ctrl+2"},"windows":{"alt":false,"code":"Digit2","control":true,"meta":false,"shift":false}},{"id":"section-behaviour","key":"⌘3","mac":{"alt":false,"code":"Digit3","control":false,"meta":true,"shift":false},"menu":false,"name":"Behaviour in Settings","says":{"mac":"⌘3","windows":"Ctrl+3"},"windows":{"alt":false,"code":"Digit3","control":true,"meta":false,"shift":false}},{"id":"section-models","key":"⌘4","mac":{"alt":false,"code":"Digit4","control":false,"meta":true,"shift":false},"menu":false,"name":"Models in Settings","says":{"mac":"⌘4","windows":"Ctrl+4"},"windows":{"alt":false,"code":"Digit4","control":true,"meta":false,"shift":false}},{"id":"section-projects","key":"⌘5","mac":{"alt":false,"code":"Digit5","control":false,"meta":true,"shift":false},"menu":false,"name":"Projects in Settings","says":{"mac":"⌘5","windows":"Ctrl+5"},"windows":{"alt":false,"code":"Digit5","control":true,"meta":false,"shift":false}},{"id":"section-voice","key":"⌘6","mac":{"alt":false,"code":"Digit6","control":false,"meta":true,"shift":false},"menu":false,"name":"Voice in Settings","says":{"mac":"⌘6","windows":"Ctrl+6"},"windows":{"alt":false,"code":"Digit6","control":true,"meta":false,"shift":false}},{"id":"section-appearance","key":"⌘7","mac":{"alt":false,"code":"Digit7","control":false,"meta":true,"shift":false},"menu":false,"name":"Appearance in Settings","says":{"mac":"⌘7","windows":"Ctrl+7"},"windows":{"alt":false,"code":"Digit7","control":true,"meta":false,"shift":false}},{"id":"section-terminal","key":"⌘8","mac":{"alt":false,"code":"Digit8","control":false,"meta":true,"shift":false},"menu":false,"name":"Terminal in Settings","says":{"mac":"⌘8","windows":"Ctrl+8"},"windows":{"alt":false,"code":"Digit8","control":true,"meta":false,"shift":false}},{"id":"section-about","key":"⌘9","mac":{"alt":false,"code":"Digit9","control":false,"meta":true,"shift":false},"menu":false,"name":"About in Settings","says":{"mac":"⌘9","windows":"Ctrl+9"},"windows":{"alt":false,"code":"Digit9","control":true,"meta":false,"shift":false}},{"id":"agents","key":"⌘J","mac":{"alt":false,"code":"KeyJ","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose agent","says":{"mac":"⌘J","windows":"Ctrl+Shift+J"},"windows":{"alt":false,"code":"KeyJ","control":true,"meta":false,"shift":true}},{"id":"places","key":"⌘K","mac":{"alt":false,"code":"KeyK","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose destination","says":{"mac":"⌘K","windows":"Ctrl+Shift+K"},"windows":{"alt":false,"code":"KeyK","control":true,"meta":false,"shift":true}},{"id":"weights","key":"⌘L","mac":{"alt":false,"code":"KeyL","control":false,"meta":true,"shift":false},"menu":false,"name":"Choose task weight","says":{"mac":"⌘L","windows":"Ctrl+Shift+L"},"windows":{"alt":false,"code":"KeyL","control":true,"meta":false,"shift":true}},{"id":"undo","key":"⌘Z","mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":false},"menu":false,"name":"Undo","says":{"mac":"⌘Z","windows":"Ctrl+Z"},"windows":{"alt":false,"code":"KeyZ","control":true,"meta":false,"shift":false}},{"id":"copy","key":"⌘C","mac":{"alt":false,"code":"KeyC","control":false,"meta":true,"shift":false},"menu":false,"name":"Copy","says":{"mac":"⌘C","windows":"Ctrl+Shift+C"},"windows":{"alt":false,"code":"KeyC","control":true,"meta":false,"shift":true}},{"id":"paste","key":"⌘V","mac":{"alt":false,"code":"KeyV","control":false,"meta":true,"shift":false},"menu":false,"name":"Paste","says":{"mac":"⌘V","windows":"Ctrl+Shift+V"},"windows":{"alt":false,"code":"KeyV","control":true,"meta":false,"shift":true}},{"id":"stop","key":"⌘⌫","mac":{"alt":false,"code":"Backspace","control":false,"meta":true,"shift":false},"menu":false,"name":"Stop session","says":{"mac":"⌘⌫","windows":"Ctrl+Backspace"},"windows":{"alt":false,"code":"Backspace","control":true,"meta":false,"shift":false}},{"id":"end","key":"⌘↓","mac":{"alt":false,"code":"ArrowDown","control":false,"meta":true,"shift":false},"menu":false,"name":"Go to end of terminal","says":{"mac":"⌘↓","windows":"Ctrl+End"},"windows":{"alt":false,"code":"End","control":true,"meta":false,"shift":false}}];
/** The keys a text field keeps, which the key held to talk may not be. */
export const FIELD_KEYS: ({ name: string } & { mac: Shortcut; windows: Shortcut; says: { mac: string; windows: string } })[] = [{"mac":{"alt":false,"code":"KeyA","control":false,"meta":true,"shift":false},"name":"Select all","says":{"mac":"⌘A","windows":"Ctrl+A"},"windows":{"alt":false,"code":"KeyA","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyX","control":false,"meta":true,"shift":false},"name":"Cut","says":{"mac":"⌘X","windows":"Ctrl+X"},"windows":{"alt":false,"code":"KeyX","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyC","control":false,"meta":true,"shift":false},"name":"Copy","says":{"mac":"⌘C","windows":"Ctrl+C"},"windows":{"alt":false,"code":"KeyC","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyV","control":false,"meta":true,"shift":false},"name":"Paste","says":{"mac":"⌘V","windows":"Ctrl+V"},"windows":{"alt":false,"code":"KeyV","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":false},"name":"Undo","says":{"mac":"⌘Z","windows":"Ctrl+Z"},"windows":{"alt":false,"code":"KeyZ","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"KeyZ","control":false,"meta":true,"shift":true},"name":"Redo","says":{"mac":"⇧⌘Z","windows":"Ctrl+Y"},"windows":{"alt":false,"code":"KeyY","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowLeft","control":false,"meta":true,"shift":false},"name":"the start of a line","says":{"mac":"⌘←","windows":"Ctrl+←"},"windows":{"alt":false,"code":"ArrowLeft","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowRight","control":false,"meta":true,"shift":false},"name":"the end of a line","says":{"mac":"⌘→","windows":"Ctrl+→"},"windows":{"alt":false,"code":"ArrowRight","control":true,"meta":false,"shift":false}},{"mac":{"alt":true,"code":"ArrowLeft","control":false,"meta":false,"shift":false},"name":"the word before","says":{"mac":"⌥←","windows":"Ctrl+Shift+←"},"windows":{"alt":false,"code":"ArrowLeft","control":true,"meta":false,"shift":true}},{"mac":{"alt":true,"code":"ArrowRight","control":false,"meta":false,"shift":false},"name":"the word after","says":{"mac":"⌥→","windows":"Ctrl+Shift+→"},"windows":{"alt":false,"code":"ArrowRight","control":true,"meta":false,"shift":true}},{"mac":{"alt":true,"code":"Backspace","control":false,"meta":false,"shift":false},"name":"deleting a word","says":{"mac":"⌥⌫","windows":"Ctrl+Backspace"},"windows":{"alt":false,"code":"Backspace","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowUp","control":false,"meta":true,"shift":false},"name":"the start of the text","says":{"mac":"⌘↑","windows":"Ctrl+Home"},"windows":{"alt":false,"code":"Home","control":true,"meta":false,"shift":false}},{"mac":{"alt":false,"code":"ArrowDown","control":false,"meta":true,"shift":false},"name":"the end of the text","says":{"mac":"⌘↓","windows":"Ctrl+End"},"windows":{"alt":false,"code":"End","control":true,"meta":false,"shift":false}}];
/** The few keys Windows has its own way, both in a Mac's signs. */
export const WINDOWS_KEYS: Record<string, string> = {"⇧⌘D":"⌃⇧E","⇧⌘N":"⌃⇧M","⇧⌘U":"⌃⇧Y","⌘Z":"⌃Z","⌘[":"⌥←","⌘↓":"⌃End"};

/**
 * Who may make a call (design §2): authorization is per call.
 */
export type Access = "anyone" | "device" | "session" | "either" | "ability";

export type Action = "answer.affirm" | "answer.deny";

/**
 * “Two drawings”: who takes a step: the person, an agent by its product, the app itself, or an outside service.
 */
export type ActorKind = "person" | "agent" | "app" | "service";

/**
 * `look.add`: a folder the person keeps projects in, or an agent's
 * history (`agent`), as a look; read at once unless `on` is false
 * (the person said "Not now"). The reply names the look, an older one
 * when that folder or agent has one already, which is then switched as
 * `on` says.
 */
export type AddLook = { id: LookId, folder?: string | null, agent?: string | null, on?: boolean | null, };

/**
 * `project.add`. The reply is the id of the project that holds the folder,
 * which is an older one when the folder was already added.
 */
export type AddProject = { id: ProjectId, folder: string, name?: string | null,
/**
 * Make the folder first, inside a folder that is there: a new project
 * a model proposed and the person said yes to.
 */
create?: boolean, };

/**
 * `session.adopt`: an agent a person started by hand in a Tasktap shell
 * becomes a session of that shell's terminal (design §4). The token names
 * the terminal; the reply is the new session. The session belongs to the
 * connection that adopted it and ends with it.
 */
export type Adopt = {
/**
 * The agent's name, as `tasktap hook <agent>` takes it.
 */
agent: string,
/**
 * The folder the person started it in.
 */
cwd: string, };

/**
 * How the person starts one of the core's agents (design §7): what they
 * would type in a terminal up to where the task goes. The words before the
 * agent's program are a program of theirs that runs it, the words after it
 * their own arguments, and Tasktap's arguments for a run follow. No shell
 * reads it.
 */
export type AgentCommand = {
/**
 * The agent, by the id `agents.detect` lists: one Tasktap brings.
 */
agent: string,
/**
 * Its command line, apart by spaces, with quotes around a word that
 * has spaces: `caffeinate -i claude --model opus`.
 */
command: string, };

/**
 * One agent as found on this computer, and what its runs can do: a row of
 * the in-memory `agents` collection, and of the reply of `agents.detect`.
 */
export type AgentHealth = {
/**
 * Its id, as a capture and `tasktap hook` name it.
 */
id: string,
/**
 * Its name, as every sentence about it says it.
 */
name: string,
/**
 * The program that starts it, as a person types it: what the person's
 * command for it names (the `agent_commands` preference). A core of
 * 2.0.0 names none, and takes no command of the person's.
 */
program?: string,
/**
 * It runs on this system. One that does not yet is listed, and runs nothing.
 */
supported: boolean,
/**
 * The revision of the change that last put the row.
 */
rev: Rev,
/**
 * When its commands last said what follows; zero while they never have.
 */
checked: Time,
/**
 * The person added it (the `own_agents` preference): it can be changed
 * and removed.
 */
own: boolean,
/**
 * What a person should know of it that nothing else here says.
 */
note: string | null,
/**
 * Its own commands say whether it is signed in. One whose do not is
 * never shown as signed in or out: `signed_in` stays none.
 */
checks: boolean,
/**
 * What the person can let it do beyond its default (the
 * `agent_options` preference).
 */
options: Array<AgentOption>,
/**
 * Its program is on the PATH the core's terminals get; where the
 * person starts it their own way, the first word of their command is,
 * or names a file that may be run.
 */
installed: boolean,
/**
 * Why the person's command for it does not start it, as a sentence:
 * Tasktap finds no program by its first word, this build refuses it, or
 * asked for the agent's version it did not start the agent.
 */
command_fails: string | null,
/**
 * As it reports its version.
 */
version: string | null,
/**
 * Whether it is signed in; none when it could not be told.
 */
signed_in: boolean | null,
/**
 * Whom it is signed in as, or how, as it says.
 */
identity: string | null,
/**
 * What follows is what its commands said at `checked` and not since:
 * this core has not run them yet and a core before it kept their answer,
 * or they could not say this time whether it is signed in.
 */
stale: boolean,
/**
 * Its tool said, asked to place a thought, that the person's plan or
 * key has reached its usage limit: it is not asked again before this
 * time (design §8). Kept for the next core.
 */
limited: Time | null,
/**
 * Its runs report through hooks; one that does not reports by exiting.
 */
events: boolean,
/**
 * A new run can continue an ended session's conversation.
 */
resume: boolean,
/**
 * Where its permission requests are answered; none: none are heard.
 */
permissions: ReplyVia | null,
/**
 * Where the questions it asks the person are answered; none: none are heard.
 */
questions: ReplyVia | null,
/**
 * How Tasktap gives it a model at the start of a run: its row in
 * Settings has a ladder. None where Tasktap does not know how.
 */
passes: Passes | null, };

/**
 * An agent's limits.
 */
export type AgentLimits = { agent: string,
/**
 * The plan of the account, as the agent names it.
 */
plan: string | null,
/**
 * Whether the account has a subscription's limits at all; absent
 * while not known.
 */
limited: boolean | null, windows: Array<UsageLimit>,
/**
 * A reading is under way.
 */
reading: boolean,
/**
 * Claude Code's own reading of the week, as the provider's figures and
 * words; absent where the provider gave none.
 */
provider: ProviderReading | null, };

/**
 * Something an agent does only when the person lets it: a switch in its
 * row, off until they turn it on.
 */
export type AgentOption = {
/**
 * Its name in the `agent_options` preference, after the agent's id and a dot.
 */
id: string,
/**
 * The switch's name.
 */
name: string,
/**
 * What turning it on allows, as a sentence for the person.
 */
allows: string, };

export type AgentRoles = { draw: string, challenge: string, build: string, check: string, };

/**
 * One line of an agent's ladder: what a new run of `agent` at `weight`
 * asks for, each as the agent itself takes it. An empty one is the agent's
 * own.
 */
export type AgentWeight = { agent: string, weight: Weight, model: string, effort: string, };

/**
 * The reply of `agents.detect`: the rows of the agents asked about, as
 * they are now, in the order the core lists its agents.
 */
export type Agents = { agents: Array<AgentHealth>, };

/**
 * “Plan and page”: changed means an earlier seal no longer matches.
 */
export type Agreement = "unagreed" | "agreed" | "changed";

/**
 * The receipt of an answer, stored before it is sent.
 */
export type Answer = { device_id: DeviceId | null, created: Time,
/**
 * When the waiter confirmed it with `question.received`.
 */
delivered: Time | null, } & ({ "kind": "affirm" } | { "kind": "deny" } | { "kind": "choice", choice: number, } | { "kind": "text", text: string, } | { "kind": "terminal" });

/**
 * `question.answer`. Settles only the question it names.
 */
export type AnswerQuestion = { id: QuestionId, } & ({ "kind": "affirm" } | { "kind": "deny" } | { "kind": "choice", choice: number, } | { "kind": "text", text: string, } | { "kind": "terminal" });

/**
 * `question.ask`: the reply is the answer, once there is one.
 */
export type Ask = {
/**
 * The asker's key, kept per session: asking again with it reaches the
 * same question, and the same key from another session is another one.
 */
request: string, prompt: string, detail?: string | null,
/**
 * What asks: `permission` for a permission request a hook waits on;
 * without it, `agent`, a question of the agent's own. A session never
 * asks as the `router`: that is `invalid`.
 */
source?: QuestionSource | null, } & ({ "kind": "confirm" } | { "kind": "choice", choices: Array<string>, } | { "kind": "text" });

/**
 * `question.withdraw` and `question.received`: the asker names its question
 * by its own key, the only name it holds while it waits. The key reaches
 * only its own session's questions.
 */
export type AskKey = { request: string,
/**
 * `question.received` only: the answer came, but could not be given
 * to the agent (its form takes nothing of that kind), so nothing was.
 */
undelivered?: boolean, };

/**
 * `thought.update`: sends a thought to a project, or on to a session: a
 * note, a thought a router asks about, or one placed and still held,
 * which is placed anew.
 */
export type Assign = { id: ThoughtId,
/**
 * A workspace; or, in its place, `card_id`: a project Tasktap knows
 * that is not open, which opens when the thought starts there.
 */
project_id?: ProjectId, card_id?: CardId,
/**
 * Or a session that can take a follow-up: the thought continues it.
 */
session_id?: SessionId, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * Names one attempt to start a process, so a repeated call never starts it twice.
 */
export type AttemptId = string;

export type Auth = { device: DeviceId, key: Secret,
/**
 * Present when a local peer registers this device on first contact.
 */
register?: Register | null, } | { token: Secret, };

export type BoardAction = "paste" | "drop" | "cut" | "duplicate";

export type BoardDirection = "undo" | "redo";

export type BoardFileBytes = { bytes: Array<number>, size: number, stamp: string, };

export type BoardHistory = { project_id: ProjectId, action_id: BoardId, direction: BoardDirection, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * Identifies a board action or its portable assets.
 */
export type BoardId = string;

export type BoardItem = { key: string, x: number, y: number, part: string | null,
/**
 * “Board order”, D2: the person dragged this entry to its place. A pin or note
 * with a part and without this mark is drawn docked under its part's card; only
 * a place the person made is drawn free. Writes by agents and helpers clear it.
 */
by_person?: boolean,
/**
 * “Same page”: the key of the part whose canvas holds this item. Absent on the project board. A scoped
 * item keeps no place the service gives it: the window lays the part's canvas out, and only a place the
 * person made (`by_person`) is stored. `part` of a scoped item names the board it docks under.
 */
scope?: string,
/**
 * “Same page”: the free name of the group the item stands in on its part's canvas.
 */
group?: string,
/**
 * “Same page”: a decision, an assumption, a point or a note that stands freely as a large sentence.
 */
title?: boolean, pin: BoardPin | null, };

export type BoardPin = {
/**
 * The last writer. A quoted agent remains the speaker in agent.
 */
author?: PlanAuthor,
/**
 * “Hands on the board”. The credited agent supplied the content and the
 * person placed this copy. Only fresh agent actions light the tool tray.
 */
placed_by_person?: boolean, says: string, agent: string | null, body: PinBody,
/**
 * “Document”: the entry this pin reads after among its part's pins: another pin of the part, or the part
 * itself for the top. Kept where the person put a note in the part view; without it the pin reads where its
 * first write puts it.
 */
follows?: string, };

export type BoardRevision = { rev: Rev, action_id: BoardId | null, };

export type BoardUpload = {
/**
 * Preserve the filename of an asset copied with a plan element.
 */
asset_name?: string, project_id: ProjectId, id: BoardId, extension: string, offset: number, bytes: Array<number>, last: boolean, };

export type BriefSentence = { text: string, enabled: boolean, };

/**
 * A worker supplies its findings. The authenticated session supplies their identity.
 */
export type BuildReport = {
/**
 * “Packages, send-off and results”. Unresolved observations in the report.
 */
open: Array<string>, built: Array<string>, learned: Array<string>, turned: Array<ResultTurn>, plan_changes: Array<PlanEdit>, matches_picture: boolean | null, };

/**
 * A call id, unique among the caller's pending calls.
 */
export type CallId = number;

/**
 * One choice of an ambiguous route, as its question shows it.
 */
export type Candidate = { label: string, to: Place,
/**
 * Why it is a choice, in a few words; empty when nothing says.
 */
why: string, };

/**
 * “Same page”: one board on a part's canvas.
 */
export type CanvasBoard = {
/**
 * `flow/<part>`, `flow/<part>/<flow>`, `states/<part>`, `architecture/<part>`, a proof's key,
 * `picture/<file>`, a pin's key, or a choice's key.
 */
key: string, kind: CanvasKind,
/**
 * "Flow", a named flow's name, "States", "Architecture", a proof's name, a picture's or a pin's sentence, a
 * choice's question.
 */
name: string,
/**
 * The group it stands in: the one its board item names, else its kind's: "Flow", "States",
 * "Architecture", "Proofs", "Mocks", "Texts", "Who does what" or "Choices".
 */
group: string,
/**
 * What the app draws on a flow, states, architecture, lanes or choice board.
 */
drawing?: Drawing,
/**
 * “Two drawings”: why the drawing cannot be drawn truthfully yet, in one sentence that says what is missing. The
 * board shows this sentence in place of its drawing.
 */
refused?: string, };

/**
 * “Same page”: what a board on a part's canvas holds. “Two drawings”: `lanes`, a flow whose steps name who takes
 * them, drawn as who does what in order; `choice`, how a choice was made.
 */
export type CanvasKind = "flow" | "states" | "architecture" | "proof" | "mock" | "text" | "lanes" | "choice";

/**
 * `thought.capture`. A project or session given here is the person's own
 * pick, which routes the thought without asking the router.
 */
export type Capture = {
/**
 * “Terminals first”. Place announced for a worker, while its turn runs.
 */
work_at?: WorkAt,
/**
 * Words and paths explicitly selected in the project Composer.
 */
board_context?: string,
/**
 * “Same page”: what a follow-up to a session is about: the keys of the entries, boards or part selected
 * beside its terminal. The agent receives the person's words and then one line per key,
 * `About "<name>" in <Part> (tasktap project read --at "<key>").`, and nothing else. A follow-up ignores
 * `board_context`; a new task keeps it as its brief.
 */
about?: Array<string>, id: ThoughtId, text: string, strokes: Array<Array<[number, number]>>, source: Source, mode?: Mode | null, project_id?: ProjectId | null,
/**
 * A project Tasktap knows that is not open, picked by the person: it
 * opens when the thought starts there, not before.
 */
card_id?: CardId | null, session_id?: SessionId | null,
/**
 * The agent a new run of the thought uses, by the id `agents.detect`
 * lists; without one, the `agent` preference, else the first agent
 * this core has. The agent named runs the thought or nobody does: one
 * its row of the `agents` collection says is not installed, or not
 * signed in, is refused as `failed` with that for a message, and one
 * no build has as `invalid`. A follow-up uses its session's agent,
 * whatever is named here.
 */
agent?: string | null,
/**
 * “Agents on a local model”: the selected server for this run. Absent on ordinary runs.
 */
local_server?: string | null,
/**
 * The model a new run asks its agent for; without one, the agent's own default.
 */
model?: string | null,
/**
 * How heavy the task is: the line of the agent's ladder (`agent_weights`)
 * a new run starts on; without one, Standard. A model named above wins.
 */
weight?: Weight | null,
/**
 * The session the person was in when they captured, which the router
 * sends the thought on to unless its text names another project. Not
 * a pick: unlike `session_id`, the router still decides (design §8).
 */
current?: SessionId | null,
/**
 * The workspace in view when the thought was said in Tasktap's window
 * (the one its capture sheet was opened in). There, with `current`, the
 * names decide where they are sure, as before a model decided every
 * task (the chip says the session or the project); a model decides
 * where the chip says Auto, and is told the view. Not a pick either.
 */
view?: ProjectId | null,
/**
 * The chip says Auto in Tasktap's window (chosen, or nothing else
 * says a place): a model decides, also where the names are sure.
 */
auto?: boolean,
/**
 * The person pressed Return on the target they saw while writing (a
 * `route.preview` of exactly these words): the choice they took, from
 * 0, among those that preview gave. The model is not asked again; its
 * answer to the preview stands. Without it, or where the preview is not
 * there any more, the model is asked as for any task.
 */
taken?: number, };

/**
 * What Tasktap knows of one folder that is, or holds a copy of, a
 * project (docs/projects-design.md): not a workspace, and no right to
 * read, show or open anything in it. A card becomes a workspace, a
 * `projects` row, when a thought starts there or the person opens it.
 */
export type Card = { id: CardId, rev: Rev,
/**
 * Canonical and unique among cards.
 */
folder: string,
/**
 * What it is called: the folder's name.
 */
name: string,
/**
 * Other names it goes by: the one its package file gives, when that
 * differs, and those the person gave it.
 */
names: Array<string>,
/**
 * Of `names`, those the person gave it: kept whatever a look finds.
 */
given: Array<string>,
/**
 * Names a look found that the person took away: not given it again.
 */
dropped: Array<string>,
/**
 * One line about it, from its README or its package file; empty when none says.
 */
about: string,
/**
 * The file the line is from.
 */
about_from: string | null,
/**
 * Why Tasktap takes it for a project, strongest first.
 */
why: Array<Evidence>,
/**
 * The agents whose history names it, by id.
 */
agents: Array<string>,
/**
 * Which repository it is: `remote <host/path>` for one with a remote,
 * `root <commit>` by its first commit for one without; none for a
 * folder without Git. Copies of one repository share it.
 */
repo: string | null,
/**
 * The repository's first commit (`root <commit>`), for one with Git
 * whether or not it has a remote: a clone of a folder on this machine
 * has no remote of its own, and is a copy of the repository it was
 * made from by this.
 */
root: string | null,
/**
 * Another copy of the repository of that card, which is the project:
 * shown under it, never as a project of its own.
 */
copy_of: CardId | null,
/**
 * A folder inside that card's project where an agent was started.
 */
inside: CardId | null,
/**
 * The workspace of this folder, once it is one.
 */
project_id: ProjectId | null,
/**
 * When work last happened in it as far as Tasktap knows: an agent's
 * history, or a thought of Tasktap's.
 */
used: Time | null,
/**
 * The looks that found it the last time each was read.
 */
looks: Array<LookId>,
/**
 * The person said it is not a project: never offered, never placed
 * into, and kept so that a look does not bring it back.
 */
hidden: boolean,
/**
 * The person chose this copy as the project.
 */
main: boolean,
/**
 * Its folder was there the last time Tasktap looked.
 */
available: boolean,
/**
 * Where its agent works (design §7, "Isolation"), as the person chose
 * it in Settings: its workspace takes it when it is made, and follows
 * it whenever it is changed (`put cards`).
 */
isolate: Isolate, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * What Tasktap knows of one folder that is, or holds a copy of, a project.
 */
export type CardId = string;

/**
 * What the person corrects of a card; a missing field is left as it is.
 */
export type CardPatch = {
/**
 * The names the person gives it, beside its own.
 */
names?: Array<string> | null,
/**
 * Not a project: never offered, never placed into.
 */
hidden?: boolean | null,
/**
 * This copy is the project, not another of its copies.
 */
main?: boolean | null,
/**
 * Where its agent works: kept on the card, and given to its workspace
 * too, now or when it is made.
 */
isolate?: Isolate | null, };

export type ChallengeKind = "gap" | "contradiction" | "assumption" | "unclear";

export type ChallengePart = { project_id: ProjectId, part: string, };

export type ChallengePoint = {
/**
 * “Challenge and roles”. Who supplied the current resolution.
 */
resolved_by?: PlanAuthor, id: PointId, run: ThoughtId, part: string, at: string, kind: ChallengeKind, words: string, agent: string,
/**
 * The evidence of the point. The sentence says it, the detail proves it.
 */
detail?: string, resolution: ChallengeState, };

export type ChallengeReport = { "do": "raise", at: string, kind: ChallengeKind, words: string, detail?: string, } | { "do": "finish" } | { "do": "finding", holds: boolean, words: string, };

export type ChallengeState = { "state": "open" } | { "state": "answered", words: string, } | { "state": "aside", reason: string, } | { "state": "tried", holds: boolean, finding: string, };

export type ChallengeView = { reviewer: string | null, reviewed: ThoughtId | null, changed: boolean, running: ThoughtId | null, trial: PointId | null, };

/**
 * One committed transaction, or one chunk of a snapshot.
 *
 * A snapshot arrives before the reply to `sub` as frames marked `snap`, of
 * at most 256 KiB of JSON each. A transaction too large for one frame is cut
 * the same way, without `snap`: several frames in a row with the same `rev`
 * and nothing between them, each holding whole rows, a set's rows before its
 * deletions (so a collection may appear in more than one set). Every frame
 * of a snapshot or a transaction but the last is marked `more`, so a client
 * applies a transaction whole once its last frame has arrived.
 */
export type Change = { rev: Rev, snap?: boolean, more?: boolean, sets: Array<Set>, };

export type ChangeChallenge = { project_id?: ProjectId | null, action: PointAction, };

export type ChangedElement = { at: string, name: string, change: string,
/**
 * The last visible sentence when the element was removed.
 */
sentence: string, };

/**
 * One file of a worktree's changes. A binary file counts no lines.
 */
export type ChangedFile = { path: string, change: FileChange, insertions: number | null, deletions: number | null, };

export type Changes = "none" | "pending" | "kept" | "discarded";

/**
 * Where the sign-in with ChatGPT stands, and the model placing asks for.
 */
export type ChatGpt = { state: SignIn,
/**
 * While signed in: the model placing asks for, as the account's list
 * names it, and the name the list shows for it.
 */
model: string | null, name: string | null,
/**
 * Why the last sign-in did not finish, in OpenAI's or the system's own
 * words (`failed`).
 */
error: string | null, };

export type CheckPicture = { project_id: ProjectId, at: string, picture: PlanPicture, };

/**
 * “Two drawings”: one option a choice weighed: its words, what it would mean (`option --says`), and for the option
 * taken the key of the rule or assumption it became.
 */
export type ChoiceOption = { name: string, says?: string, became?: string, };

export type Close = { s: StreamId, why?: CloseWhy | null, };

/**
 * `project.close`: no terminal starts in the project until `project.add`
 * names its folder again. With `stop`, its running terminals are stopped in
 * the same step, as `terminal.stop` does; without, they keep running.
 */
export type CloseProject = { id: ProjectId, stop: boolean, };

export type CloseWhy = "done" | "overflow" | "gone" | "denied";

export type Code = "unknown" | "invalid" | "denied" | "conflict" | "gone" | "kept_copy_remains" | "not_built" | "kept_checkout_changed" | "kept_other_branch" | "copy_in_use" | "failed";

export type CodeExcerpt = { first_line: number, text: string, };

export type CodeOwnership = { "kind": "with_part", at: string, agreed_hash: string | null, last_session: SessionId | null, } | { "kind": "changed_outside", at: string, agreed_hash: string | null, } | { "kind": "no_part_yet" };

/**
 * “The code registry”: paths start at the project root. A symbol uses
 * the name the language gives it, including its enclosing name if needed.
 */
export type CodePiece = { "kind": "folder", path: string, } | { "kind": "file", path: string, } | { "kind": "symbol", path: string, name: string, };

export type Collection = "thoughts" | "projects" | "sessions" | "terminals" | "questions" | "results" | "layouts" | "prefs" | "devices" | "previews" | "looks" | "cards" | "glance" | "agents" | "dictations";

export type ConnectionKind = "joins" | "leads-to" | "refers-to" | "kind-of";

/**
 * A kind 0 frame. Unknown fields are ignored, so a newer peer may add fields
 * without bumping the version.
 */
export type Control = { "t": "hello" } & Hello | { "t": "welcome" } & Welcome | { "t": "refuse" } & Refuse | { "t": "call" } & Request | { "t": "reply" } & Reply | { "t": "change" } & Change | { "t": "credit" } & Credit | { "t": "mark" } & Mark | { "t": "close" } & Close;

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * The core itself, named in `welcome` so a client can hold records from several cores.
 */
export type CoreId = string;

/**
 * The result of `core.status`.
 */
export type CoreStatus = { build: string, v: Versions,
/**
 * Live terminals, which retiring now would end.
 */
terminals: number,
/**
 * Opaque identity of the live terminals that an immediate restart would end.
 */
terminal_set?: string, };

/**
 * Grants `n` more bytes on stream `s`.
 */
export type Credit = { s: StreamId, n: number, };

/**
 * Where a model put a thought, the brief it wrote for that place, and the
 * agent the person chose for the thought (none: the usual one).
 */
export type Decided = { to: Place, brief: string | null, agent: string | null, };

/**
 * `delete`: removes plain data, a preview, and a terminal that is not
 * running with its history and its previews, the only way history is
 * removed by hand; one a session refers to is `conflict`. Deleting a
 * preference restores its default.
 */
export type Delete = { "c": "prefs", id: PrefKey, } | { "c": "layouts", id: ProjectId, } | { "c": "thoughts", id: ThoughtId, } | { "c": "terminals", id: TerminalId, } | { "c": "previews", id: PreviewId, } | { "c": "cards", id: CardId, } | { "c": "looks", id: LookId, };

export type DeliveryAgent = { session: SessionId, agent: string, };

/**
 * `agents.detect`: whether each agent this core can run is installed on the
 * PATH its terminals get and signed in, as the agent itself says. Without
 * `agents`, every one. Each check runs the agent's own commands, each at
 * most 4 s. A core runs them only here and the first time in its life that
 * a thought is given to the agent, never as it starts: a client calls this
 * when the person looks at their agents, picks one, or asks to check again.
 * With `unchecked`, only the agents whose commands this core has not run
 * yet are checked, so the call may be made each time the person looks.
 */
export type DetectAgents = { agents?: Array<string> | null, unchecked: boolean, };

export type Device = { id: DeviceId, rev: Rev, name: string, last_seen: Time | null, revoked: boolean, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type DeviceId = string;

/**
 * A dictation that is under way or has ended without becoming a thought
 * (design §8): its words are there to be placed in a field, or it failed.
 * Memory only: one that became its thought has no row.
 */
export type Dictation = { id: DictationId, rev: Rev, phase: DictationPhase,
/**
 * What was heard: the transcript so far while a recorder that
 * transcribes reports it, and the whole of it once it is `heard`, or
 * when it could not be captured.
 */
text: string,
/**
 * How loud the microphone is, 0 to 100, while recording.
 */
level: number, target: DictationTarget,
/**
 * Why it failed, in words the interface shows as they are.
 */
error: string | null, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type DictationId = string;

/**
 * `heard`: the words are in `text`, and the core does nothing with
 * them; the interface places them in its field.
 */
export type DictationPhase = "recording" | "transcribing" | "heard" | "failed";

/**
 * What a dictation becomes.
 */
export type DictationTarget = { "kind": "thought" } & Capture | { "kind": "text" };

/**
 * The reply of `thought.changes`: the files, and the stream of the diff
 * as `git diff` prints it, which ends once all of it is sent.
 */
export type Diff = { stream: Opened,
/**
 * The files changed, by path, as many as fit a reply.
 */
files: Array<ChangedFile>,
/**
 * Files changed that `files` leaves out.
 */
more: number,
/**
 * Bytes of the diff. The stream carries at most [`MAX_DIFF`] of them.
 */
size: number,
/**
 * The stream ends before the diff does.
 */
cut: boolean, };

/**
 * “Document”: one paragraph of the document: an existing entry by its key, and where it stands.
 */
export type DocumentEntry = {
/**
 * An element's key, a pin's key, `picture/<file>` for a picture shown on a part's canvas, or
 * `challenge/<point>` for an open point.
 */
key: string, section: DocumentSection,
/**
 * What it looks like: the group the entry stands in on its part's canvas.
 */
group?: string,
/**
 * What it looks like: the canvas board the entry is drawn on (`PartCanvas.boards`); a proof, a picture and a
 * pin standing as a board are their own board.
 */
board?: string, };

/**
 * “Document”: the whole project, then each part in the order the plan lists them, with its entries in reading
 * order.
 */
export type DocumentPart = {
/**
 * The part's key. Absent for what belongs to the whole project, which comes first.
 */
part?: string, entries: Array<DocumentEntry>, };

/**
 * “Document”: the sections of a part, in reading order. `about`: the part's own sentence, or the purpose and
 * the vision lines; `built`: its packages; `looks`: its canvas and screen drawings; `pinned`: its pins;
 * `rules`: its decisions; `assumed`: its assumptions; `open`: its open points, then its questions;
 * `other`: blocks of a newer plan format.
 */
export type DocumentSection = "about" | "built" | "looks" | "pinned" | "rules" | "assumed" | "open" | "other";

export type DraftPart = { name: string, text: string, };

export type DraftProject = { purpose: string, vision?: DraftVision, parts: Array<DraftPart>, };

export type DraftVision = { for_whom: string, done_when: string, left_out: string, };

export type DrawPicture = { project_id: ProjectId, if_rev: Rev, drawing: BoardId, at: string, sentence: string,
/**
 * The scratch pad exports one standalone SVG. It is always displayed as an image.
 */
svg: string, };

/**
 * “Same page”: the nodes and the labelled, directed edges of a board the app draws, in the plan's order.
 */
export type Drawing = { nodes: Array<DrawnNode>, edges: Array<DrawnEdge>,
/**
 * “Two drawings”: the lanes of who does what, one per actor, in the order each first takes a step.
 */
lanes?: Array<DrawnLane>, };

export type DrawingView = "flow" | "states" | "looks";

export type DrawnEdge = { from: string, to: string, kind: EdgeKind,
/**
 * The tie's words; empty on a `next` edge.
 */
says: string, };

/**
 * “Two drawings”: one lane of who does what: its name as the plan says it (“You” for the person, an agent's product
 * name, “Tasktap”, a service's own name) and, for an agent, the agent whose mark it carries.
 */
export type DrawnLane = { name: string, actor: ActorKind, agent?: string, };

export type DrawnNode = { key: string, name: string, says: string, role: NodeRole,
/**
 * The box the node stands in (`--in` on a state or a component).
 */
group?: string,
/**
 * “Two drawings”: on a lanes board, the index of the lane in `Drawing.lanes` the step stands in.
 */
lane?: number,
/**
 * “Two drawings”: on a lanes board, the step's position from the left; steps that happen together share one.
 */
column?: number,
/**
 * “Two drawings”: on a choice board, what the option taken became. Its node's key is that entry's key.
 */
taken?: Taken, };

/**
 * “Same page”: an edge of a drawing: the step that follows in a flow's order, or a tie of its kind, written as a
 * tie's kind is (`leads-to`).
 */
export type EdgeKind = "next" | "leads-to" | "joins" | "refers-to" | "kind-of";

export type EditBoard = { action?: BoardAction,
/**
 * “Hands on the board”: apply the part's plan and its board places together.
 */
plan?: Array<PlanEdit>,
/**
 * Original order of the plan entries when undo restores a cut.
 */
restore_order?: Array<string>,
/**
 * A session may omit its own project, as `tasktap project` does. A device names the open project.
 */
project_id: ProjectId | null, if_rev: Rev, put: Array<BoardItem>, remove: Array<string>, };

export type EditPad = { project_id: ProjectId, set?: ScratchPad | null, };

/**
 * “What an agent writes holds at once”. Agents and the person use the same revision-checked edit.
 */
export type EditPlan = { project_id?: ProjectId | null, edit: PlanEdit,
/**
 * A stale revision is a conflict. The caller can read the changed plan.
 */
if_rev?: Rev | null, };

export type ElementBody = { "kind": "other" } | { "kind": "purpose" } | { "kind": "vision" } | { "kind": "part" } | { "kind": "step", part: string,
/**
 * “Same page”: the named flow the step belongs to (`step --in <flow>`). Without one the step is in
 * its part's one unnamed flow.
 */
flow?: string,
/**
 * “Same page”: branches from this step to other steps of its part.
 */
ties?: Array<ElementTie>,
/**
 * “Two drawings”: who takes the step (`step --by`): “You” for the person, an agent's product name, “Tasktap”
 * or an outside service. A flow whose steps name who takes them is drawn as who does what, in lanes.
 */
by?: string,
/**
 * “Two drawings”: the key of the step this one happens together with (`step --with`): both share a column.
 */
with?: string, } | { "kind": "state", part: string,
/**
 * “Same page”: the group the state is boxed in on its part's states board (`state --in <group>`).
 */
group?: string,
/**
 * “Same page”: transitions from this state to other states of its part.
 */
ties?: Array<ElementTie>, } | { "kind": "component", part: string,
/**
 * The group the component is boxed in on its part's architecture board (`component --in <group>`).
 */
group?: string,
/**
 * What this component talks to: other components of its part.
 */
ties?: Array<ElementTie>, } | { "kind": "proof", part: string, run: string,
/**
 * “Proofs”: who wrote the command (`Run by:` in its file). The service sets it on every write: the writer
 * when the command changed, the earlier one when it did not.
 */
run_by?: PlanAuthor, } | { "kind": "assumption", at: string, } | { "kind": "group", part: string, } | { "kind": "choice", part: string, options?: Array<ChoiceOption>, } | { "kind": "look", at: string | null, tokens: string | null, } | { "kind": "decision", at: string | null,
/**
 * “Same page”: what the rule stands on. An agent's rule needs one; the person's own needs none. A rule
 * an agent wrote without one binds no one until someone grounds it or takes it back.
 */
ground?: RuleGround, } | { "kind": "question", at: string, } | { "kind": "package", part: string,
/**
 * Boxed: a package's fields are the largest body, and every edit carries one element.
 */
package: PackageFields,
/**
 * “Document”: the entry this package reads after among its part's packages: another package of the part,
 * or the part itself for the top (`Follows:` in its file). Kept where the person put it in the part view;
 * without it the package reads where its first write puts it.
 */
follows?: string, };

/**
 * “Same page”: a tie from one entry of a part to another, kept with the entry it starts at: a transition
 * between states (`leads-to`), a branch between steps (`leads-to`), or what a component talks to.
 */
export type ElementTie = { to: string, relation: ConnectionKind, says: string, };

/**
 * Arguments of a call that takes none: `{}`.
 */
export type Empty = Record<string, never>;

/**
 * How a file of text is encoded, in the words a page's `TextDecoder`
 * takes. UTF-16 only where the file says so with its first bytes.
 */
export type Encoding = "utf-8" | "utf-16le" | "utf-16be";

/**
 * The one error shape of every failed call.
 */
export type Error = { code: Code, message: string,
/**
 * Operating-system diagnostics for Details when the action has a shorter message.
 */
details?: string, };

/**
 * Why a folder is taken for a project, strongest first.
 */
export type Evidence = "opened" | "agent" | "git" | "package" | "signs";

/**
 * `type`: a file became a link, or the reverse.
 */
export type FileChange = "added" | "modified" | "deleted" | "type";

/**
 * What a file is, by its first bytes and then by its name
 * (`file.read`): the formats a web view draws, text, and everything
 * else, which no preview shows.
 */
export type FileKind = "text" | "markdown" | "html" | "svg" | "png" | "jpeg" | "gif" | "webp" | "pdf" | "other";

/**
 * The reply of `file.read`.
 */
export type FileRead = {
/**
 * The file's bytes from its first, which ends once all of them are
 * sent, or at the cut. None when there is nothing to send: the file
 * still has the stamp `unless` named, or it is of the kind `other`.
 */
stream: Opened | null,
/**
 * Bytes in the file.
 */
size: number, kind: FileKind,
/**
 * For text of every kind (text, markdown, html, svg): how to decode it.
 */
encoding: Encoding | null,
/**
 * The stream ends before the file does: text of more than
 * [`MAX_FILE_TEXT`] bytes is cut there, between two characters.
 */
cut: boolean,
/**
 * Changes whenever the file does: its size and when it was last
 * written. To be handed back as `unless`.
 */
stamp: string, };

/**
 * `projects.find`: the projects a text names or points at, the likeliest
 * first: by name as written, as speech writes it, and by the line about
 * each. With no text, the most recently used.
 */
export type Find = { text: string,
/**
 * At most 8; 3 without.
 */
limit?: number | null,
/**
 * `text` is a whole thought: the places its own words name or
 * describe. Otherwise it is typed into a field to find a project: the
 * projects whose names it matches.
 */
thought: boolean, };

export type Finds = { found: Array<Found>, };

/**
 * What `dictation.finish` may turn a dictation into: only the words.
 */
export type FinishAs = "text";

/**
 * `dictation.finish`: the recording is over. With `as: "text"` a
 * dictation started for a new thought ends as words only, as one started
 * with the `text` target does: the person let go and wants to read or
 * edit before sending, so nothing is captured and the words are in its
 * row once it is `heard`. It counts until the thought is captured: also
 * in a second finish while the words are still on their way.
 */
export type FinishDictation = { id: DictationId, as?: FinishAs | null, };

/**
 * `fixture.clock`: from now on the core's clock reads `now` and moves only
 * when called again; every hold that has ended by then ends before the reply.
 */
export type FixtureClock = { now: Time, };

export type FixtureCommit = { project: ProjectId, time: Time,
/**
 * The agent its co-author line names.
 */
agent: string | null, files: Array<FixtureFile>, };

export type FixtureFile = { path: string,
/**
 * The part, in place of the code registry's.
 */
part: string | null, added: number | null, removed: number | null, };

/**
 * One launch: the terminal it started takes the session's id, and carries
 * the session token a real launch puts in the agent's environment.
 */
export type FixtureLaunch = { thought: ThoughtId, session: SessionId, prompt: string, token: Secret, };

/**
 * What the fixture launcher and host were asked, oldest first.
 */
export type FixtureLog = { launched: Array<FixtureLaunch>,
/**
 * The thoughts of the follow-ups handed to a running session.
 */
delivered: Array<ThoughtId>,
/**
 * Follow-ups that `pause` keeps untyped, one to an adopted session while
 * its shim holds the terminal for it.
 */
held: Array<ThoughtId>, killed: Array<TerminalId>, settled: Array<ThoughtId>,
/**
 * The questions the host would have been told about.
 */
notified: Array<QuestionId>,
/**
 * The thoughts it would have been told wait for the person's key.
 */
waited: Array<ThoughtId>, };

/**
 * `fixture.records`: writes rows only the state machine writes otherwise, so
 * records can be proven without it (design §13): the thoughts and projects
 * given are inserted or replaced and the questions, with their answers,
 * and results inserted, in one
 * transaction published like a `put`'s. Other collections are `invalid`.
 * Only a core built with its test fixtures answers it.
 */
export type FixtureRecords = { sets: Array<Set>, };

/**
 * `fixture.script`: selects the fixture router and launcher, which a core
 * built with its test fixtures has instead of the real ones (design §13), and
 * scripts them. Until it is called such a core has neither, like a release
 * build. The reply is everything they were asked since.
 */
export type FixtureScript = {
/**
 * What the router answers for every thought from now on.
 */
route: Route,
/**
 * The launcher refuses every launch, delivery and settle with this.
 */
refuse?: string | null,
/**
 * The launcher starts each run in a terminal the store refuses (one of a
 * project that does not exist), so recording the launch fails.
 */
unrecordable: boolean,
/**
 * A follow-up waits untyped, one to an adopted session held by its
 * shim, until a script without `pause` arrives.
 */
pause: boolean,
/**
 * Runs start for real: new captures name this agent, and the core's
 * launcher starts them in terminals. Without it the fixture launcher
 * only records what it is asked, as `refuse` and `unrecordable` say.
 */
agent?: string | null, };

/**
 * `fixture.stream`: a stream of known bytes with no terminal behind it, for
 * tests and measurement (design §13). Only a core built with its test
 * fixtures answers it. The reply is the stream.
 *
 * Both directions carry the fixture's bytes from offset 0: byte `i` is the
 * top byte of the 32-bit product `(i mod 65521) × 0x9E3779B1`. The core
 * closes the stream with `done` once it sent `send` bytes and took
 * `receive` bytes, or with `denied` at the first byte taken that differs.
 */
export type FixtureStream = {
/**
 * What the caller grants the core on this stream at once.
 */
credit: number,
/**
 * Bytes the core sends.
 */
send: Offset,
/**
 * Bytes the core takes. It never grants more than are still to come.
 */
receive: Offset,
/**
 * Most bytes the core puts in one data frame, and the credit it keeps
 * granted toward it; up to `MAX_CREDIT`.
 */
chunk: number,
/**
 * Offsets of the sent bytes where the core puts a plain mark, ascending.
 */
marks?: Array<Offset>, };

/**
 * `fixture.usage`: figures a page check gives the service instead of an
 * agent's files, git and the plan's record. Only a core built with its test
 * fixtures answers it.
 */
export type FixtureUsage = {
/**
 * Sessions with their turns, stored as a reading would.
 */
sessions: Array<UsageSession>, limits: Array<AgentLimits>, waits: Array<FixtureWait>, writes: Array<FixtureWrite>, commits: Array<FixtureCommit>,
/**
 * Live sessions given as they are.
 */
now: Array<UsageNow>, };

export type FixtureWait = { agent: string,
/**
 * The agent's own id of the session.
 */
session: string, start: Time, end: Time | null, source: WaitSource, };

/**
 * A record line of an agent's: when it wrote and where in the plan.
 */
export type FixtureWrite = { project: ProjectId, agent: string,
/**
 * The agent's own id of the session, as a line from a Tasktap terminal
 * names it; absent as from an outside agent.
 */
session: string | null, time: Time,
/**
 * The entry's key; `part/<name>` is that part.
 */
place: string, };

export type FolderStart = { readme: string | null, sources: number, folders: Array<string>, };

export type FollowPointer = { session: SessionId, pointer: ProjectPointer, };

/**
 * One project `projects.find` found.
 */
export type Found = {
/**
 * A workspace, or a project Tasktap knows that is not open.
 */
to: Place, name: string,
/**
 * Its folder as a person reads it: `~/work/cuegrid`.
 */
folder: string,
/**
 * Why it is found, in a few words.
 */
why: string, };

export type FreshEyes = { project_id: ProjectId, at: string,
/**
 * Present for the check after a build.
 */
result?: ResultId | null, };

/**
 * What a host shows with no page running. Memory only.
 */
export type Glance = { rev: Rev, working: number, needs_you: number,
/**
 * Done and not read yet.
 */
done: number,
/**
 * Failed and not read yet: stopped, refused, interrupted or ended
 * without an answer, and not yet seen (`thought.read`) or retried.
 */
failed: number,
/**
 * The question affirm and deny act on: the oldest open one unless
 * `question.focus` chose another.
 */
question: QuestionId | null,
/**
 * `core.retire {when: idle}` was called: the core exits when its last terminal ends.
 */
retiring: boolean,
/**
 * When the usage figures (`usage.read`) last changed; zero before.
 */
usage: Time, };

/**
 * `route.guess`: where a task being written would go by the core's ranking
 * alone, which asks and sends no one (the quiet target).
 */
export type Guess = { to: Place | null, };

export type Hello = { v: Versions, role: Role,
/**
 * Free text naming the program, for logs.
 */
client: string, auth?: Auth | null,
/**
 * The `host.*` calls a host answers.
 */
abilities?: Array<string>, };

export type HelperJobs = { first_draft: boolean, loose_code: boolean, sentence_picture: boolean, fresh_eyes: boolean, result_line: boolean, };

export type HelperModel = { "kind": "off" } | { "kind": "chatgpt" } | { "kind": "local", model: string, };

/**
 * `route.hint`: where a capture would go, asked while it is typed (the
 * destination chip). The same match the router makes, with no effect.
 */
export type Hint = { text: string,
/**
 * As `thought.capture`'s `current`.
 */
current?: SessionId | null,
/**
 * As `thought.capture`'s `view`: said in Tasktap's window.
 */
view?: ProjectId | null, };

/**
 * `history`: finished thoughts older than `before`, newest first; with
 * `after`, first the questions and results of `before` after that id.
 */
export type History = { before?: ThoughtId | null, after?: string | null, limit: Limit, };

/**
 * Thoughts that left the live set, each with its questions and results,
 * cut where the rows stop fitting one snapshot chunk: a short page is not
 * the end, an empty one is.
 */
export type HistoryPage = { thoughts: Array<Thought>, questions: Array<Question>, results: Array<TurnResult>,
/**
 * Set when the page was cut among a thought's questions and results:
 * the id of the last it holds, in id order (nil for none). The next
 * page asks with it as `after` and that thought as `before`: the last
 * in `thoughts`, or the `before` this page was asked with.
 */
after?: string, };

/**
 * A question opened, or (`thought` in its place) a thought a model was
 * torn about waits for the person's key. `title` and `body` are the
 * words a system notification says; `session` is the session whose
 * terminal shows the question (a click brings the window there), none for
 * the router's question and a waiting thought, which Home shows.
 */
export type HostNotify = { question: QuestionId | null, thought: ThoughtId | null, title: string, body: string, session: SessionId | null,
/**
 * The thought waits no more: what was shown of it is taken back.
 */
withdrawn?: boolean,
/**
 * Said once as a host comes (the app started, or the core did), before
 * each one's own: every thought that waits for the person now. What
 * was shown of any other is taken back, also from an earlier run.
 */
waiting?: Array<ThoughtId>, };

export type HostUpdate = { "state": "off" } | { "state": "unknown" } | { "state": "looking" } | { "state": "current", version: string, } | { "state": "available", version: string, notes: string, } | { "state": "downloading", version: string, percent: number | null, } | { "state": "installing", version: string, } | { "state": "restarting", version: string, } | { "state": "restart_failed", operation: RestartOperation, version: string, why: string, details: string, } | { "state": "failed", operation: UpdateFailureOperation, details: string, why: string, version: string | null, };

export type HostUpdateArgs = { look?: boolean, now?: boolean, install?: boolean, };

/**
 * Who the core took the connection to be.
 */
export type Identity = "device" | "session" | "none";

/**
 * `input`: a key press from any device, bound to the question it was shown for.
 */
export type Input = { action: Action, question: QuestionId, };

/**
 * When a thought gets its own worktree; `busy` means when the project has
 * a session that is not idle or ended.
 */
export type Isolate = "busy" | "always" | "never";

export type JoinBoard = { from: string, to: string, relation: ConnectionKind, says: string, if_rev: Rev, };

/**
 * How a write to the plan was tied to the turn that made it.
 */
export type Joined = "session" | "time";

/**
 * How a figure is known.
 */
export type Known = "measured" | "estimated" | "unknown";

export type LaunchPackage = { project_id?: ProjectId | null, package: string, attempt: AttemptId, };

/**
 * A project's workspace layout; the tree is the UI's and opaque to the core.
 */
export type Layout = {
/**
 * The project's id.
 */
id: ProjectId, rev: Rev, tree: unknown, };

export type LayoutPatch = { tree: unknown, };

export type LikelyPart = { code: CodePiece, part: string, };

/**
 * A page size from 1 to 100, which bounds every history reply.
 */
export type Limit = number;

/**
 * The window a limit counts over.
 */
export type LimitKind = "five_hour" | "weekly" | "model" | "spend" | "other";

/**
 * Where a limit was read.
 */
export type LimitSource = "get_usage" | "status_line" | "rollout" | "status_payload";

/**
 * What the provider said of one window.
 */
export type LimitState = { "state": "used", percent: number, resets: Time | null, } | { "state": "absent" } | { "state": "unknown", why: string, };

/**
 * Where counted lines come from.
 */
export type LinesFrom = "commits" | "package";

/**
 * `own_model.list`: the models the server at `address` lists. No key is
 * sent with it, ever: the address may be half typed.
 */
export type ListModels = { address: string, };

/**
 * The reply to `dictation.start`.
 */
export type Listening = {
/**
 * Where the samples go, 16 kHz, one channel, signed 16-bit
 * little-endian, when the core transcribes; none: the caller
 * transcribes and reports with `dictation.report`.
 */
stream: Opened | null,
/**
 * The longest a recording lasts.
 */
seconds: number, };

/**
 * “Same page”: a live session of the project, the agent it runs and its terminal.
 */
export type LiveAgent = { session: SessionId, terminal: TerminalId | null, agent: string, };

export type LiveFolder = {
/**
 * Outside commands name the open checkout. A terminal uses its token.
 */
folder: string | null, };

export type LiveMark = { agent: string, terminal: TerminalId | null, at: string, word: LiveWord, since: Time, refusal: string | null, };

export type LivePage = { version: string, marks: Array<LiveMark>, };

/**
 * “Terminals first”. These messages belong to an open window or command.
 */
export type LiveWord = "reading" | "writing" | "building" | "testing" | "drawing";

/**
 * One place Tasktap looks for projects (docs/projects-design.md): an
 * agent's history, or a folder the person keeps projects in.
 */
export type Look = { id: LookId, rev: Rev, kind: LookKind,
/**
 * Of an agent's history: the agent, by its id.
 */
agent: string | null,
/**
 * Of a folder to look in: the folder, canonical.
 */
folder: string | null,
/**
 * Read when Tasktap looks. The person switches it; an agent's history
 * is off until they turn it on.
 */
on: boolean, state: LookState,
/**
 * The projects it found the last time it was read.
 */
found: number,
/**
 * When it was last read.
 */
looked: Time | null,
/**
 * What stopped it, in words: why it read nothing, or that it stopped
 * before it read all there is.
 */
note: string | null,
/**
 * What it reads as it was when it was last read: the modified times
 * of its folders, as one value; of a folder to look in, followed by
 * the folders it watches, one a line. When they are the same, nothing
 * new is there to find and it is not read again.
 */
stamp: string | null, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * One place Tasktap learns of projects from: an agent's history, or a folder to look in.
 */
export type LookId = string;

/**
 * What a look reads. Another kind (an account on a code host) is one
 * more word here and one more row of the core's table of kinds.
 */
export type LookKind = "agent" | "folder";

/**
 * What the person changes of a look.
 */
export type LookPatch = { on?: boolean | null, };

export type LookState = "new" | "ready" | "gone" | "many" | "failed" | "denied";

/**
 * `projects.look`: every look that is on, read again; what it found is
 * in the `looks` and `cards` records.
 */
export type Looked = {
/**
 * The projects Tasktap knows now, copies not counted.
 */
projects: number,
/**
 * Milliseconds the looking took.
 */
ms: number, };

export type LooseCode = { project_id: ProjectId, pieces: Array<CodePiece>, };

export type MapCode = { project_id: ProjectId | null, code: CodePiece, at: string, };

/**
 * Something that happened at byte offset `at` of stream `s`.
 */
export type Mark = { s: StreamId, at: Offset, size?: Size | null,
/**
 * Replay is over; bytes from here on are live.
 */
live?: boolean,
/**
 * The reader fell out of the ring, or reconnected from an offset no
 * longer in it; a replay follows.
 */
gap?: boolean,
/**
 * With `gap`: the source offset of the byte after this mark, where the
 * replay starts. From here on stream offset `at + k` is source offset
 * `from + k`, as `Opened.from` says for stream offset 0.
 */
from?: Offset | null,
/**
 * Present once the process exited: its code, or null when it has none.
 */
exit?: number | null, };

export type MarkAgreement = { project_id?: ProjectId | null, at: string, agreed: boolean, if_rev: Rev, };

export type MessageKind = "handoff" | "heads_up" | "claim";

export type Mode = "ask" | "nudge" | "note";

export type ModelChoices = {
/**
 * Absent until chosen. Resolve to signed-in ChatGPT, then local, then off.
 */
helper: HelperModel | null, jobs: HelperJobs, agents_model: string | null,
/**
 * Eligible agents are enabled initially. These ids were switched off.
 */
disabled_agents: Array<string>, };

/**
 * “Settings › Models”: the existing sign-in and local-server calls own
 * their connection details. Only the person's choices below are writable.
 */
export type ModelSettings = { chatgpt: ChatGpt | null, local: OwnModel | null, choices: ModelChoices, };

/**
 * The names of the models a server lists, as it names them.
 */
export type Models = { models: Array<string>, };

export type MotionAmbient = "off" | "still" | "breathing";

/**
 * A new project a model proposed: a folder `name` in `place`, the folder
 * where most of the person's projects are, as the person writes it (`~`
 * for their home); `folder`, the whole path. Where that folder is there
 * already (`exists`), it is offered as the folder it is.
 */
export type NewProject = { name: string, place: string, folder: string, exists: boolean, };

/**
 * “Same page”: a node of a drawing: an entry of the part, the part itself as the subject of its
 * architecture, or another part it is joined to on the project board. “Two drawings”: an option a choice weighed.
 */
export type NodeRole = "entry" | "subject" | "neighbour" | "option";

/**
 * The editable fields of a note; a missing one is left as it is.
 */
export type NotePatch = { text?: string | null, strokes?: Array<Array<[number, number]>> | null, };

/**
 * What a live mark says a session does: a verb and a place in the plan.
 */
export type NowDoing = { word: LiveWord,
/**
 * The mark's place: an entry's key, a part's, or a package's.
 */
at: string,
/**
 * The part that place belongs to, where the plan says.
 */
part: string | null,
/**
 * The place's name in the plan.
 */
name: string | null, since: Time, };

/**
 * Where a live session stands.
 */
export type NowState = "starting" | "working" | "waiting" | "prompt";

/**
 * `projects.offer`: what Tasktap can look at, found by `stat` alone,
 * with nothing inside read: the agents whose history is on this machine
 * and the folders a person may keep projects in.
 */
export type Offer = { agents: Array<OfferedAgent>, places: Array<OfferedPlace>, };

export type OfferedAgent = {
/**
 * By the id `agents.detect` lists.
 */
agent: string, name: string, };

export type OfferedPlace = {
/**
 * Canonical.
 */
folder: string,
/**
 * The projects Tasktap knows directly in it: a folder derived from
 * them has some; one of the usual names (`~/projects`) may have none.
 */
projects: number, };

/**
 * A byte position in a stream since it opened.
 */
export type Offset = number;

/**
 * `preview.open`: shows a file, or a web address of this machine, beside
 * a terminal. The same target beside the same terminal again is the
 * preview it already has.
 */
export type OpenPreview = {
/**
 * The terminal it is shown beside. A device names it; an agent's is
 * the terminal of its token, and it may name no other.
 */
terminal?: TerminalId | null,
/**
 * A path, whole, from `cwd` or from the home folder with `~/`; or a
 * web address.
 */
target: string,
/**
 * The folder a path that is not whole is taken from; without it, the
 * folder the terminal started in.
 */
cwd?: string | null, };

/**
 * `terminal.open`: attaches to terminal `id` and replies with a stream of
 * its output, which also carries input to it. With `start`, a terminal no
 * record has yet is started first; the same id with the same `start`
 * attaches, with another is `conflict`. Without `start`, an id no record
 * has is `gone`. A terminal is never started twice: one that exited or was
 * lost is replayed from its history (design §3, §9).
 *
 * The stream starts at `from` while that offset is still in the
 * terminal's ring; otherwise with a `gap` mark and a replay from the ring's
 * start, and at the ring's start when `from` is left out. The reply's
 * `from` says where it started. Then come a size mark with the size in
 * effect there, the bytes, a size mark at each later resize, a `live` mark
 * where the ring ended at the time of opening, an `exit` mark after the
 * last byte, and the close, `done`. `cols` and `rows` resize a running
 * terminal: the last caller wins. Input is accepted while the process runs,
 * from at most `MAX_TERMINAL_CLIENTS` clients attached at once: one more
 * open of a running terminal is `conflict` until one closes its stream.
 */
export type OpenTerminal = { id: TerminalId, start?: StartTerminal | null, cols: number, rows: number,
/**
 * The terminal offset the caller has everything before.
 */
from?: Offset | null,
/**
 * What the caller grants the core on this stream at once.
 */
credit: number, };

/**
 * The reply of a call that opens a stream; that call's args carry the
 * credit the caller grants toward it.
 */
export type Opened = { s: StreamId,
/**
 * Bytes the core lets the caller send on this stream.
 */
credit: number,
/**
 * For a source with offsets of its own, a terminal's output: the offset
 * in that source of the stream's first byte. Stream offsets (a mark's
 * `at`) count from 0 on every stream; source offsets are what a
 * reconnect names.
 */
from?: Offset | null, };

/**
 * An agent the person added (design §7): any program that takes what it is
 * told as an argument, does the work and exits. Tasktap hears nothing of
 * it but its end.
 */
export type OwnAgent = {
/**
 * `own-` and 1 to 16 lower-case letters and digits, made where it is
 * added and never changed: thoughts and sessions keep it.
 */
id: string,
/**
 * As the person calls it, 1 to 40 characters.
 */
name: string,
/**
 * Its command line: the program, then its arguments, apart by spaces,
 * with quotes around one that has spaces; `{prompt}` in an argument
 * is what the run is told. No shell reads it.
 */
command: string,
/**
 * The person removed it: it runs nothing and is not listed, and is
 * kept so that what it ran still says who ran it, and so that it can
 * be added back as it was.
 */
removed?: boolean, };

/**
 * The model placing asks at an address of the person's choosing, in the
 * form OpenAI's chat completions have (Ollama, LM Studio, llama.cpp, vLLM
 * and most hosted services speak it).
 */
export type OwnModel = {
/**
 * The server's address up to its `/chat/completions` and `/models`,
 * for example `http://127.0.0.1:11434/v1`.
 */
address: string,
/**
 * The model's name as that server lists it.
 */
model: string, };

/**
 * Machine-local work on the package. The portable package stays in the plan.
 */
export type PackageActivity = { choose_reviewer: boolean, runs: Array<PackageRun>, checks: Array<PackageCheck>, messages: Array<PackageMessage>, };

export type PackageCheck = { at: string, result: ResultId | null, readers: number, marks: Array<PlanMark>, line: string | null, error: string | null, };

/**
 * “Packages, send-off and results”: the outcome is the element's text.
 * Dependencies are package keys in this project.
 */
export type PackageFields = {
/**
 * The comparison the person kept, carried with the package to another machine.
 */
kept_with_picture?: boolean, not_handling: Array<string>, cleared_first: Array<string>, pieces_to_reuse: Array<string>, depends_on: Array<string>, state: PackageState, };

export type PackageMessage = { session: SessionId, agent: string, message: PostMessage, };

export type PackageMessagePage = { messages: Array<PackageMessage>, next: number | null, };

export type PackageResult = {
/**
 * The newest picture supplied at dispatch.
 */
picture?: PlanPicture,
/**
 * Unresolved observations supplied by the worker.
 */
open: Array<string>, id: ResultId, thought_id: ThoughtId, project_id: ProjectId, package: string, built: Array<string>, learned: Array<string>, turned: Array<ResultTurn>, matches_picture: boolean | null, plan_changes: Array<PlanEdit>, };

export type PackageRun = { used?: number, agent?: string, followed_picture?: boolean, picture_path: string | null, package: string, thought: ThoughtId, result: ResultId | null, state: PackageState, };

export type PackageState = "draft" | "ready" | "changed" | "building" | "returned" | "kept" | "discarded";

export type PackageSummaryPage = { choose_reviewer: boolean, runs: Array<PackageRun>, checks: Array<PackageCheck>, message_counts: Record<string, number>, next: string | null, };

/**
 * “Same page”: a part's canvas: its groups and the boards standing in them.
 */
export type PartCanvas = { part: string,
/**
 * The groups in order: those made with `tasktap project group` in file order, then the names the boards
 * stand in, in the order of the boards.
 */
groups: Array<string>,
/**
 * Every board of the part: flows, states, architecture, proofs, mocks and texts, in that order.
 */
boards: Array<CanvasBoard>, };

/**
 * “Same page”: one session's unseen entries in one part, counted by what they are.
 */
export type PartPuts = {
/**
 * The part's key. Absent for entries of the whole project: the purpose, a vision line, a rule without
 * `At`, a pin of no part.
 */
part: string | null,
/**
 * Entries that are neither rules nor assumptions: steps, states, components, proofs, pictures, pins,
 * points, questions, packages and groups.
 */
things: number,
/**
 * Decisions.
 */
rules: number,
/**
 * Assumptions.
 */
assumptions: number,
/**
 * Up to three of the entries' keys, newest first, for thumbnails.
 */
keys: Array<string>, };

/**
 * “Three stages”: facts describe the plan at read time and never gate an action.
 */
export type PartStage = {
/**
 * “Three stages”. A flow, state or picture exists in plan.facts.
 */
drawn?: boolean, sketched: boolean, agreed: boolean, tested: boolean, open_challenges: number, building: boolean, built: boolean,
/**
 * Last local observation of a change to this part or its plan entries.
 */
changed?: Time, };

/**
 * What an agent's ladder can hold, and what the person's own command for
 * the agent already names, which a ladder never overrides.
 */
export type Passes = {
/**
 * Tasktap knows how to pass it an effort too.
 */
effort: boolean,
/**
 * The person's own command names a model.
 */
model_named: boolean,
/**
 * The person's own command names an effort.
 */
effort_named: boolean, };

/**
 * What placing a thought with an agent costs the person (design §8):
 * nothing more than they pay already, as a subscription's small model
 * is included in it (`plan`), or what their provider bills for each
 * use, as with a key, or where Tasktap cannot know (`billed`).
 */
export type Pays = "plan" | "billed";

/**
 * Written only by the state machine.
 */
export type Phase = "captured" | "routed" | "working" | "done" | "failed";

/**
 * “The picture panel”. Show the latest picture placed by the session.
 */
export type PicturePanel = { shown: PlacedPicture, };

/**
 * The hook presents only a picture already written at this project key.
 */
export type PictureReference = { at: string, file: string, };

export type PinAt = { at: string, says: string, words: string, file: string | null, if_rev: Rev,
/**
 * “Same page”: with `at` a part, the pin stands on that part's canvas in this group.
 */
group?: string, };

export type PinBody = { "kind": "note", words: string,
/**
 * The name of the text file the words were pinned from, as `tasktap project pin --file notes.md` gave it.
 */
file?: string, } | { "kind": "picture", file: string, } | { "kind": "drawing", pad: ScratchPad, width: number, } | { "kind": "line", from: string, to: string, relation: ConnectionKind, } | { "kind": "shape", shape: ShapeKind, w: number, h: number, color: string, weight: number, } | { "kind": "other" };

/**
 * Where a thought goes: a new run in a project, or a follow-up to a session.
 */
export type Place = { "project": ProjectId } | { "session": SessionId } | { "card": CardId };

export type PlacePicture = { project_id?: ProjectId | null,
/**
 * A device may name a terminal. A session always shows beside its own.
 */
terminal?: TerminalId | null, at: string, file: string,
/**
 * The CLI's working folder, for a relative source in a worker's copy.
 */
cwd?: string | null, sentence: string,
/**
 * “Same page”: the picture stands on its part's canvas in this group.
 */
group?: string, };

/**
 * An agent that can place thoughts, as `route.terms` lists it.
 */
export type PlaceTool = {
/**
 * The agent, by the id `agents.detect` lists.
 */
agent: string,
/**
 * The model its tool is asked for.
 */
model: string,
/**
 * What a placing costs the person, as far as Tasktap can tell.
 */
pays: Pays,
/**
 * About how long it takes to place a spoken thought, in milliseconds,
 * as measured; none where it was not.
 */
ms: number | null, };

/**
 * How a thought's place came about (design §5): who decided where it
 * goes, or that it waits for later. The last decision counts: a
 * thought kept for later that the person then sends somewhere is
 * `picked`.
 */
export type Placed = "picked" | "name" | "model" | "follow_up" | "answer" | "kept" | "kept_answer" | "kept_name" | "kept_model";

export type PlacedPicture = { at: string, picture: PlanPicture, terminal: TerminalId | null, };

export type PlanActivity = { unread: { [key in string]?: Array<DeliveryAgent> }, unplaced: { [key in string]?: Array<DeliveryAgent> }, different: Array<string>, };

export type PlanAuthor = { "kind": "person" } | { "kind": "agent", agent: string, } | { "kind": "helper" };

/**
 * “How agents use the surface”: each hook receives the changes for its
 * authenticated terminal. The core also uses this batch for terminal input
 * and the person's next message. An empty batch has no instruction.
 */
export type PlanChanges = { project_id: ProjectId, rev: Rev, changes: Array<ChangedElement>, };

export type PlanEdit = { "kind": "write", element: PlanElement, after: string | null, } | { "kind": "remove", at: string, } | { "kind": "picture", at: string, picture: PlanPicture, };

export type PlanElement = {
/**
 * “The project’s folder”. The By line credits the last writer. Older blocks have no mark.
 */
author?: PlanAuthor,
/**
 * The Key line in the file, or `purpose` for the purpose sentence.
 */
key: string, name: string,
/**
 * For a package this is its outcome. A question's heading is its prompt.
 */
text: string, body: ElementBody, pictures: Array<PlanPicture>, };

/**
 * What an answering hook observed. The caller's token identifies the run and project.
 */
export type PlanHook = { "kind": "start" } | { "kind": "prompt" } | { "kind": "context" } | { "kind": "check_write", cwd: string | null, writes: Array<string>, } | { "kind": "tool", cwd: string | null, writes: Array<string>, } | { "kind": "wrote", cwd: string | null, writes: Array<string>, failed: boolean, } | { "kind": "stop" };

export type PlanHookAnswer = { context: string | null, refuse: string | null, };

export type PlanItem = { element: PlanElement, agreement: Agreement,
/**
 * “Proofs”: a proof's newest run, as its record line holds it: who asked, when, and the run's facts.
 */
last_run?: ProjectRecord, };

/**
 * “The helper”: five separate calls keep each job's input and answer small.
 * A null answer means the helper or job is off. A mark points into the plan.
 */
export type PlanMark = { at: string, text: string, };

export type PlanPage = { activity?: PlanActivity,
/**
 * Device-local marks for items on this page. Selecting a card acknowledges its displayed writes.
 */
unseen?: Array<SeenWrite>, record_version?: string, project_id: ProjectId, rev: Rev, items: Array<PlanItem>, board?: Array<BoardItem>, challenges?: Array<ChallengePoint>,
/**
 * “Same page”: per live session of the project, the entries it wrote that this device has not seen, by
 * part. Only the page that ends a read (`next` null) carries it.
 */
puts?: Array<SessionPuts>,
/**
 * “Same page”: per part's key, the sessions working there now: working, and their latest plan or code
 * write belongs to that part. Only the page that ends a read carries it.
 */
working?: { [key in string]?: Array<LiveAgent> },
/**
 * “Same page”: per part that has any, what stands on its canvas, ready to lay out. Only the page that
 * ends a read carries it.
 */
canvases?: Array<PartCanvas>,
/**
 * “Document”: the plan in one reading order, from what belongs to the whole project to the last part. Only
 * the page that ends a read carries it.
 */
document?: Array<DocumentPart>, next: string | null, };

/**
 * A file path relative to the project root and the sentence in the plan.
 * A live local preview uses a file containing its local address.
 */
export type PlanPicture = { view?: DrawingView, file: string, sentence: string, };

/**
 * “Home”: a missing agent reports no usage. A missing limit is unknown.
 * The unit and the reporting period belong to the agent's own plan.
 */
export type PlanUsage = { run?: RunUsage, agent: string, plan: string, unit: string, used: number, limit: number | null, resets: Time | null, };

export type PointAction = { "do": "start", part: string, } | { "do": "raise", at: string, kind: ChallengeKind, words: string, detail?: string, } | { "do": "detail", point: PointId, detail: string | null, } | { "do": "answer", point: PointId, words: string, } | { "do": "aside", point: PointId, reason: string, } | { "do": "try", point: PointId, } | { "do": "revise", point: PointId, expected: ChallengeState, resolution: ChallengeState, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 * A challenge point, stable across readings and machines.
 */
export type PointId = string;

export type PostMessage = { package: string, kind: MessageKind, text: string, };

/**
 * A preference row: `{id, value, rev}`, where the key fixes the value's type.
 */
export type Pref = { rev: Rev, } & ({ "id": "hold", "value": number } | { "id": "agent", "value": string | null } | { "id": "motion_ambient", "value": MotionAmbient } | { "id": "terminal_font", "value": string } | { "id": "terminal_size", "value": number } | { "id": "terminal_line_height", "value": number } | { "id": "speech_by", "value": SpeechBy | null } | { "id": "speech_languages", "value": Array<string> } | { "id": "keys", "value": Array<string> } | { "id": "return_sends", "value": boolean } | { "id": "capture_key", "value": Shortcut | null } | { "id": "talk_key", "value": Shortcut | null } | { "id": "question_key", "value": Shortcut | null } | { "id": "yes_key", "value": Shortcut | null } | { "id": "no_key", "value": Shortcut | null } | { "id": "keep_days", "value": number } | { "id": "terminal_bold_bright", "value": boolean } | { "id": "terminal_contrast", "value": boolean } | { "id": "text_size", "value": TextSize } | { "id": "agent_options", "value": Array<string> } | { "id": "own_agents", "value": Array<OwnAgent> } | { "id": "agent_commands", "value": Array<AgentCommand> } | { "id": "agent_weights", "value": Array<AgentWeight> } | { "id": "agent_roles", "value": AgentRoles } | { "id": "setup_hidden", "value": boolean } | { "id": "update_checks", "value": boolean } | { "id": "chatgpt", "value": ChatGpt | null } | { "id": "own_model", "value": OwnModel | null } | { "id": "model_choices", "value": ModelChoices | null });

export type PrefKey = "hold" | "agent" | "motion_ambient" | "terminal_font" | "terminal_size" | "terminal_line_height" | "speech_by" | "speech_languages" | "keys" | "return_sends" | "capture_key" | "talk_key" | "keep_days" | "terminal_bold_bright" | "terminal_contrast" | "text_size" | "agent_options" | "own_agents" | "setup_hidden" | "update_checks" | "question_key" | "yes_key" | "no_key" | "agent_commands" | "chatgpt" | "own_model" | "agent_weights" | "model_choices" | "agent_roles";

/**
 * A preference write: `{id, patch}`, where the key fixes the value's type.
 */
export type PrefPatch = { "id": "hold", "patch": number } | { "id": "agent", "patch": string | null } | { "id": "motion_ambient", "patch": MotionAmbient } | { "id": "terminal_font", "patch": string } | { "id": "terminal_size", "patch": number } | { "id": "terminal_line_height", "patch": number } | { "id": "speech_by", "patch": SpeechBy | null } | { "id": "speech_languages", "patch": Array<string> } | { "id": "return_sends", "patch": boolean } | { "id": "capture_key", "patch": Shortcut | null } | { "id": "talk_key", "patch": Shortcut | null } | { "id": "question_key", "patch": Shortcut | null } | { "id": "yes_key", "patch": Shortcut | null } | { "id": "no_key", "patch": Shortcut | null } | { "id": "keep_days", "patch": number } | { "id": "terminal_bold_bright", "patch": boolean } | { "id": "terminal_contrast", "patch": boolean } | { "id": "text_size", "patch": TextSize } | { "id": "agent_options", "patch": Array<string> } | { "id": "own_agents", "patch": Array<OwnAgent> } | { "id": "setup_hidden", "patch": boolean } | { "id": "update_checks", "patch": boolean } | { "id": "agent_roles", "patch": AgentRoles } | { "id": "agent_weights", "patch": Array<AgentWeight> } | { "id": "agent_commands", "patch": Array<AgentCommand> };

/**
 * Something shown beside a terminal (design §9, "Previews"): a file, or a
 * web address of this machine. `preview.open` writes it, under the rules
 * of what may be shown, and `delete` closes it; it goes with its
 * terminal's record. Where it stands is the layout's.
 */
export type Preview = { id: PreviewId, rev: Rev,
/**
 * The terminal it is shown beside, a session's or a shell's.
 */
terminal_id: TerminalId, kind: PreviewKind,
/**
 * A file's whole path with every link followed, as `file.read` takes
 * it; or the web address, as it was given.
 */
target: string,
/**
 * The file's name, or the address's host and port.
 */
title: string,
/**
 * Who opened it: the person at a device, or the agent in the
 * terminal with `tasktap preview`.
 */
by: PreviewBy, };

export type PreviewBy = "person" | "agent";

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type PreviewId = string;

export type PreviewKind = "file" | "web";

/**
 * `route.preview`: the model that places tasks is asked about the words
 * written so far, which starts nothing and makes no task. `task` is the id
 * the task will have; at most [`PREVIEWS`](crate::PREVIEWS) are sent for it, and
 * a newer one drops the answer of an older.
 */
export type PreviewWords = { task: ThoughtId, text: string,
/**
 * As `thought.capture`'s `current` and `view`: a preview is made for no
 * task said in Tasktap's window, so the core sends nothing for one.
 */
current?: SessionId | null, view?: ProjectId | null, };

/**
 * What a preview found: where the model puts the task, its first choice
 * first, or the places it is torn between; none where there is nothing to
 * show (nothing sent, the model had no answer, or it is for the person to say).
 */
export type Previewed = { choices: Array<Place>,
/**
 * The model was asked with exactly the words sent: the choices stand for
 * them, and Return may take one. False where a last word was held back
 * (it looked like the start of a key): they stand for fewer words.
 */
whole: boolean, };

export type Project = { id: ProjectId, rev: Rev, name: string,
/**
 * Canonical and unique among projects.
 */
folder: string, kind: ProjectKind, color: string, aliases: Array<string>, git: boolean, isolate: Isolate, open: boolean, available: boolean, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type ProjectId = string;

export type ProjectKind = "folder" | "scratch";

export type ProjectOptions = { project_id: ProjectId, set?: ProjectSettings | null, };

/**
 * The editable fields of a project; a missing one is left as it is.
 */
export type ProjectPatch = { name?: string | null, color?: string | null, aliases?: Array<string> | null, isolate?: Isolate | null, };

export type ProjectPointer = { place: string, says: string, };

/**
 * “Package 28. Record”. A stable place and its name at the time of the action.
 */
export type ProjectRecord = {
/**
 * “Record”. Inverse data for an atomic write, absent on legacy or informational rows.
 */
blocks?: Array<RecordedBlock>, id: string, when: Time, who: string, tool: string, action: string, thing: string, place: string, decision: boolean, replaces: string | null,
/**
 * “Same page”: the session that wrote from a Tasktap terminal, and that terminal. Absent for the person,
 * the helper, an outside agent and lines written before this field.
 */
session?: SessionId, terminal?: TerminalId,
/**
 * “Proofs”: on a proof's run line, the run.
 */
proof?: ProofRun, };

export type ProjectSettings = { plan_in_git: boolean, agents_md: boolean, };

export type ProjectStage = "vision" | "plan" | "build";

/**
 * One project's figures over the period.
 */
export type ProjectUsage = { project: ProjectId,
/**
 * Every part of the plan in its order, then the parts no longer in it
 * that turns wrote to, then the turns that wrote to no part.
 */
parts: Array<UsagePart>, writes: WriteCoverage,
/**
 * Lines per part, source and session.
 */
lines: Array<UsageLines>,
/**
 * Whether the lines were read: unknown with the reason in
 * `lines_note` when the folder is no git checkout or git could not be
 * asked.
 */
lines_known: Known, lines_note: string | null,
/**
 * When git's numbers were last read.
 */
lines_read: Time | null, runs: Array<UsageRun>,
/**
 * The sessions with turns in the period, the largest first.
 */
sessions: Array<UsageSpent>,
/**
 * Sessions left out of `sessions` to keep the answer small.
 */
more_sessions: number,
/**
 * The project has a code registry that maps at least one file or folder
 * to an element; false says no file of the project is mapped to a part,
 * whatever its commits changed.
 */
registry: boolean, };

export type ProjectView = { stage: string, part: string | null, entries: Array<string>, };

/**
 * How a proof's run stands: it runs; it ended with exit status 0, with another status (or could not start), by
 * a signal; or it was interrupted, because its terminal was closed or the service ended while it ran.
 */
export type ProofOutcome = "running" | "passed" | "failed" | "signalled" | "interrupted";

/**
 * One run of a proof, on the record line it writes: tool `Proof`, place the proof's key, action `started` while it
 * runs and `ran` once it ended.
 */
export type ProofRun = { outcome: ProofOutcome,
/**
 * The command that ran: the proof's `Run:` as its entry held it at the press. A proof whose command differs
 * now has not run since its command changed.
 */
command: string,
/**
 * The terminal it ran in.
 */
terminal: TerminalId, started: Time,
/**
 * Absent while it runs.
 */
ended?: Time,
/**
 * A failed run's exit status; absent when the command could not start.
 */
exit?: number, };

/**
 * `plan.prove`: runs a proof's command, as its entry holds it now, in a terminal of its own. The command is read
 * from the entry, never from the caller.
 */
export type ProveProof = {
/**
 * A session may omit its own project. A device names the open project.
 */
project_id?: ProjectId | null,
/**
 * The proof's key.
 */
proof: string,
/**
 * The terminal the run gets, minted by the caller: the same id again is the same press.
 */
terminal: TerminalId,
/**
 * The command the caller showed the person before the press. When the entry holds another one now, nothing
 * runs and the call is `conflict`.
 */
seen?: string | null, };

export type ProviderAdvice = { key: string, percent: number | null,
/**
 * The provider's short title.
 */
title: string, detail: string | null, };

export type ProviderHabit = { key: string,
/**
 * The share of the use it drives, 0 to 100.
 */
percent: number | null, count: number | null, };

/**
 * The provider's reading of one period's use.
 */
export type ProviderHabits = { requests: number | null, sessions: number | null,
/**
 * Which habits drive the use (`subagent_heavy`, `long_context`,
 * `cron` for sessions active over many hours), by the provider's keys.
 */
habits: Array<ProviderHabit>,
/**
 * The provider's advice, each with its own short title.
 */
advice: Array<ProviderAdvice>,
/**
 * Which kinds of sub-agent, skill, plugin and tool server took what share.
 */
agents: Array<ProviderNamed>, skills: Array<ProviderNamed>, plugins: Array<ProviderNamed>, mcp_servers: Array<ProviderNamed>, };

/**
 * One model's own window measured against the weekly allowance.
 */
export type ProviderModelShare = {
/**
 * The model or group the window is scoped to, by the provider's name.
 */
name: string,
/**
 * What it has taken of the weekly allowance, 0 to 100.
 */
used_percent_of_weekly: number | null,
/**
 * What it may take of the weekly allowance, 0 to 100.
 */
allowance_percent_of_weekly: number | null, };

export type ProviderNamed = { name: string, percent: number | null, };

/**
 * What `get_usage` says of the week beyond its windows, read by field name;
 * every figure and word here is the provider's.
 */
export type ProviderReading = {
/**
 * When the provider said it.
 */
read: Time,
/**
 * When the weekly window the shares count in began.
 */
window_started: Time | null,
/**
 * `seven_day_breakdown.rows`: the share of the weekly window's use per
 * surface (Claude Code, chats, Cowork, other).
 */
surfaces: Array<ProviderShare>,
/**
 * `weekly_scoped_shares`: how much of the weekly allowance a model's
 * own window may take and has taken.
 */
models: Array<ProviderModelShare>,
/**
 * `behaviors.day`: today.
 */
day: ProviderHabits | null,
/**
 * `behaviors.week`: the last seven days.
 */
week: ProviderHabits | null, };

/**
 * One surface's part of the weekly window.
 */
export type ProviderShare = {
/**
 * The provider's key: `claude_code`, `chat`, `cowork`, `other`.
 */
key: string,
/**
 * The provider's own name of it.
 */
name: string | null,
/**
 * Its share of the window's use, 0 to 100.
 */
percent: number | null,
/**
 * Its use as a share of the weekly limit, 0 to 100.
 */
percent_of_limit: number | null, };

/**
 * `put`: writes plain data. Fields the state machine owns cannot be named
 * here: a patch with a field it does not have is `invalid`.
 */
export type Put = {
/**
 * Refused with `conflict` unless the row is still at this revision.
 */
if_rev?: Rev | null, } & ({ "c": "prefs" } & PrefPatch | { "c": "layouts", id: ProjectId, patch: LayoutPatch, } | { "c": "projects", id: ProjectId, patch: ProjectPatch, } | { "c": "cards", id: CardId, patch: CardPatch, } | { "c": "looks", id: LookId, patch: LookPatch, } | { "c": "thoughts", id: ThoughtId, patch: NotePatch, });

/**
 * Everything except `state` and `answer` is written once.
 */
export type Question = { id: QuestionId, rev: Rev, thought_id: ThoughtId | null, session_id: SessionId | null, turn: number | null, source: QuestionSource,
/**
 * Of a router's question (`source: router`): where each of its
 * `choices` sends the thought, in their order, a folder or a session
 * by its id. None for every other question, and in a row older than
 * the field.
 */
places: Array<Place> | null,
/**
 * Of a router's question: why each of its `choices` is there, in a
 * few words ("named in it", "invoices, export"), or empty. None for
 * every other question, and in a row older than the field.
 */
notes: Array<string> | null,
/**
 * Of a router's question: the new project a model proposed for the
 * thought, which the question offers first; none for every other.
 */
create: NewProject | null,
/**
 * Of a router's question about a follow-up whose session's agent asks
 * as it was to start: that question, where it is the agent's own and
 * takes free words, which the question offers first to answer with the
 * thought's words (`affirm`); none for every other.
 */
answers?: QuestionId, prompt: string, detail: string | null, reply_via: ReplyVia, state: QuestionState, answer: Answer | null, } & ({ "kind": "confirm" } | { "kind": "choice", choices: Array<string>, } | { "kind": "text" });

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type QuestionId = string;

export type QuestionSource = "agent" | "permission";

export type QuestionState = "open" | "answered" | "withdrawn";

export type ReadBoardFile = { project_id: ProjectId, file: string, offset: number, stamp: string | null, };

/**
 * `thought.changes`: the changes of a thought's worktree against the
 * commit it started from, committed on its branch or not. The reply lists
 * the files; the stream carries the diff, the whole or one file's.
 */
export type ReadChanges = { id: ThoughtId,
/**
 * What the caller grants the core on the stream at once.
 */
credit: number,
/**
 * One file's diff instead of the whole: a path the list names.
 */
path?: string | null, };

/**
 * `file.read`: the bytes of a file inside a folder the person opened in
 * Tasktap, or inside a copy Tasktap made of one, as a stream.
 */
export type ReadFile = {
/**
 * The file's whole path. Links on the way to it are followed before
 * the rule is applied.
 */
path: string,
/**
 * What the caller grants the core on the stream at once.
 */
credit: number,
/**
 * The `stamp` of an earlier reply: when the file still has it, nothing
 * is read and the reply has no stream. How a preview asks whether its
 * file changed.
 */
unless?: string | null, };

export type ReadPackageMessages = { project_id?: ProjectId, package: string, after: number | null, };

export type ReadPackageSummary = { project_id: ProjectId, cursor: string | null, };

/**
 * Read the first page immediately. With `since`, wait for a different plan
 * revision. Pass `next` back as `cursor` for the rest of the same revision.
 */
export type ReadPlan = {
/**
 * Wake this reader for record changes without invalidating an editor's revision.
 */
since_record?: string,
/**
 * A session may omit its own project. A device names the open project.
 */
project_id?: ProjectId | null, since?: Rev | null, cursor?: string | null, };

export type ReadRecord = { project_id?: ProjectId | null, before?: string | null, decisions: boolean, };

export type ReadRegistry = { project_id: ProjectId, cursor?: string | null, };

/**
 * An absent cursor starts at the first part in key order.
 */
export type ReadStages = { project_id?: ProjectId | null, after?: string | null, };

/**
 * `usage.read`: everything a usage view draws.
 */
export type ReadUsage = {
/**
 * The day whose sessions to give, `YYYY-MM-DD` in `zone`; today when absent.
 */
day: string | null,
/**
 * The caller's offset from UTC in minutes, east positive.
 */
zone: number,
/**
 * Read the limits again now, where an agent allows it.
 */
refresh: boolean,
/**
 * Narrows `sessions` to this project and adds its view (`project`).
 */
project: ProjectId | null,
/**
 * The first and last day `projects` and `project` count, `YYYY-MM-DD` in
 * `zone`, inclusive, within the last 30 days; the seven days ending
 * today when absent.
 */
from: string | null, to: string | null, };

/**
 * Why a thought failed.
 */
export type Reason = "launch" | "turn_failed" | "interrupted" | "exited" | "stopped";

export type ReconcileCode = { project_id: ProjectId, at: string, if_rev: Rev, };

export type RecordPage = { lines: Array<ProjectRecord>, next: string | null, };

/**
 * The previous Markdown block or pin JSON and its sibling position. A null
 * previous block means insertion. A null digest means the write removed it.
 */
export type RecordedBlock = { at: string, file: string, previous: string | null, previous_after: string | null, written_digest: string | null, };

/**
 * Arguments that name one record.
 */
export type Ref<I> = { id: I, };

export type Refuse = { why: RefuseWhy, };

export type RefuseWhy = "auth" | "revoked";

export type Register = { name: string, };

export type RegistryEntry = { code: CodePiece, ownership: CodeOwnership, };

export type RegistryPage = { entries: Array<RegistryEntry>, no_part_yet: number, next: string | null, };

export type Reply = { id: CallId, } & ({ "ok": unknown } | { "err": Error });

/**
 * `core`: a waiting caller receives the answer. `terminal`: the person
 * answers in the agent's terminal.
 */
export type ReplyVia = "core" | "terminal";

/**
 * `dictation.report`, from a recorder that transcribes: while recording,
 * the transcript so far and the level; once finished, the transcript.
 */
export type ReportDictation = { id: DictationId, text?: string | null,
/**
 * 0 to 100.
 */
level?: number | null, };

/**
 * A `call` frame. The name stays text so that a name this side does not know
 * still gets a `reply` with `unknown` instead of ending the connection.
 */
export type Request = { id: CallId, name: string, args: object, };

/**
 * `terminal.resize`: one size per terminal, the last caller's. It reaches
 * the process and becomes a size mark at the offset where it happened.
 */
export type ResizeTerminal = { id: TerminalId, cols: number, rows: number, };

export type RestartOperation = "restart";

export type RestoreLine = { project_id: ProjectId, at: string, change_rev: Rev, if_rev: Rev, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type ResultId = string;

export type ResultKind = "answer" | "failure" | "changes";

export type ResultTurn = {
/**
 * Original zero-based report position. A reversal never renumbers remaining turns.
 */
index?: number, text: string, undo: PlanEdit | null, };

/**
 * The arguments of `core.retire`.
 */
export type Retire = { when: When, expected_terminal_set?: string, };

/**
 * Orders committed changes within one run of the core.
 */
export type Rev = number;

export type RevertTurn = { result: ResultId,
/**
 * Zero-based index in the stored result. The core supplies the inverse.
 */
index: number, };

export type ReviewPackage = { check: FreshEyes, worker: string, reviewer: string, };

/**
 * The revision a snapshot was taken at, or a write committed at.
 */
export type Revision = { rev: Rev, };

export type Role = "page" | "host" | "cli";

/**
 * Where a router sends a thought (design §8): the answer of `route.hint`,
 * and what `fixture.script` has the fixture router answer.
 */
export type Route = { "confidence": "clear", to: Place, brief: string, said: string | null, } | { "confidence": "ambiguous", prompt: string, candidates: Array<Candidate>, } | { "confidence": "unknown" };

/**
 * `route.terms`: what placing by a model sends and to whom (design §8),
 * retained for readers of the earlier protocol.
 */
export type RouteTerms = {
/**
 * The instructions the model gets with every thought, in full.
 */
instructions: string,
/**
 * What is sent with them, one line for each kind of field.
 */
sends: Array<string>,
/**
 * How much of each text is sent, in one sentence; a core of 2.0.0 says none.
 */
cuts?: string,
/**
 * The version of these terms, which an agreement names: one to an
 * older version covers nothing.
 */
terms: number,
/**
 * The agents whose tool can be asked, in the order Tasktap proposes:
 * those that cost the person nothing more first, then the fastest.
 */
tools: Array<PlaceTool>, };

/**
 * How a thought found its destination and its brief (design §8).
 */
export type Routing = {
/**
 * Who was asked: an agent's id for the model behind its tool, or
 * `local` for the match on names.
 */
by: string,
/**
 * The model asked, when one was.
 */
model: string | null,
/**
 * Still being asked: the thought does not launch before the answer
 * or the end of its time limit.
 */
pending: boolean,
/**
 * Why the model was not asked or its answer not used, and the match
 * on names, or the person's words as they are, were.
 */
fallback: string | null,
/**
 * The person's words that justify a follow-up to a session.
 */
quote: string | null,
/**
 * A few words a model gave the work for a name: the name of the
 * session a new run of the thought starts.
 */
title: string | null,
/**
 * Why the match on names started it where it did when no name was
 * said for certain, in a few words: what only that project has
 * ("its name and “widgetpack”").
 */
lead: string | null,
/**
 * Milliseconds the answer took.
 */
ms: number | null,
/**
 * The other places a model was torn between, after the one the
 * thought went to, the likelier first: the decision line offers each
 * on a key of its own (design §8, "The decision").
 */
others: Array<Place>,
/**
 * What a model decided, kept while the person may place the thought
 * anew on the decision line: back where the model put it, it has the
 * model's brief and the agent it had; anywhere else, the person's own
 * words and the agent they chose for it.
 */
decided: Decided | null,
/**
 * A tool was found to no longer offer the model asked of it while this
 * thought was placed: the page asks for the terms again.
 */
lost?: boolean, };

/**
 * Rows put whole, and ids of rows that stopped being live.
 */
export type Rows<R, I> = { put?: Array<R>, del?: Array<I>, };

/**
 * “Same page”: what a rule stands on.
 */
export type RuleGround = { "kind": "said", words: string, thought?: ThoughtId, when?: Time, } | { "kind": "because", evidence: string, };

/**
 * `idle`: a shell with nothing running in it, waiting for a command;
 * `running`: a program, a job or an agent's session (`what`); `ended`:
 * its program exited; `unknown`: the system does not say.
 */
export type RunState = "idle" | "running" | "ended" | "unknown";

/**
 * “Settings › Agents”. A run can report its own usage figures.
 * “Vision and Build”. An identified token reading from a single worker session.
 */
export type RunUsage = { reading: string, tokens: number, };

/**
 * `terminal.runs`: what runs in a terminal, as the core sees it when asked,
 * which is when the person closes it; nothing watches it meanwhile.
 */
export type Runs = { state: RunState,
/**
 * What runs, by name, what has the terminal's foreground first: an
 * agent's live session by its agent's name, a program by its command
 * line, a job left in the background by its own.
 */
what: Array<string>,
/**
 * The live session of an agent in it, idle or not.
 */
session: SessionId | null, };

/**
 * `plan.said`: an outside command asks the running Tasktap whether the person typed these words in the
 * project of this folder.
 */
export type SaidQuote = { folder: string | null, quote: string, };

export type ScratchLabel = { color: number, x: number, y: number, text: string, };

/**
 * “The picture panel”: unfinished ink can be saved before it has a caption or a part.
 */
export type ScratchPad = { drawing: BoardId, part: string, caption: string, names: Array<string>, colors: Array<string>, strokes: Array<ScratchStroke>, labels: Array<ScratchLabel>, shapes: Array<ScratchShape>, version: number, };

/**
 * A shape on the pad, in the pad's 640 x 400 space. The w and h rule is the pin's.
 */
export type ScratchShape = { kind: ShapeKind, color: number, weight: number, x: number, y: number, w: number, h: number, text: string, };

export type ScratchStroke = { color: number,
/**
 * 1 to 3 (thin, medium, bold); missing means the medium weight.
 */
weight?: number, points: Array<[number, number]>, };

/**
 * 32 random bytes as 64 hex digits: a device key or a session token.
 */
export type Secret = string;

export type SeeWrites = { project_id: ProjectId, writes: Array<SeenWrite>, };

export type SeenWrite = { at: string, record: string,
/**
 * “Same page”: the session whose write this is, when it wrote from a Tasktap terminal. The window sends
 * back what it was given; the service compares only `at` and `record`.
 */
session?: SessionId,
/**
 * “Keys that say their outcome”: the write added the entry, so taking it back removes the entry; otherwise
 * taking it back restores what the entry held before. The service ignores it on the way back.
 */
added?: boolean, };

/**
 * `key.remove`: the server whose key goes.
 */
export type Server = { server: string, };

export type Session = { id: SessionId, rev: Rev, project_id: ProjectId, agent: string, terminal_id: TerminalId | null,
/**
 * Started by hand in a shell rather than launched by the core.
 */
adopted: boolean, state: SessionState,
/**
 * The thought of the current turn.
 */
thought_id: ThoughtId | null, turn: number,
/**
 * The agent's own handle for resuming.
 */
resume: string | null, name: string | null, named_at: Time | null, local_server?: string | null, model: string | null,
/**
 * The effort its run was started with, when one was named.
 */
effort?: string | null,
/**
 * The weight its run was started on, when the person's ladder gave it
 * a model or an effort.
 */
weight?: Weight | null, cwd: string, exit: number | null, error: string | null, pointer?: ProjectPointer,
/**
 * The last 40 activity lines, oldest first; kept in memory only.
 */
activity: Array<string>, };

/**
 * `session.event`: what the session's agent reports, in the core's one vocabulary.
 */
export type SessionEvent = {
/**
 * The sender's own id for this event; the core ignores a repeat.
 */
id: string,
/**
 * The session's turn the event belongs to, when the sender knows it; a
 * turn start names the turn it begins. The core ignores an event for
 * another turn (design §5).
 */
turn?: number | null,
/**
 * Sent for one of the agent's sub-agents, whose events the core ignores.
 */
subagent?: boolean,
/**
 * The agent's own handle for continuing this conversation in a later
 * run, when its report carries one; the session keeps the latest.
 */
resume?: string | null, } & ({ "kind": "ready" } | { "kind": "turn_started", prompt?: string | null, } | { "kind": "activity", text: string, } | { "kind": "continued", request?: string | null, } | { "kind": "turn_finished", answer?: string | null, } | { "kind": "turn_failed", error?: string | null, } | { "kind": "turn_interrupted" } | { "kind": "question", question: Ask, } | { "kind": "exited", code?: number | null, });

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type SessionId = string;

/**
 * “Same page”: what one live session put into the plan that this device has not seen yet.
 */
export type SessionPuts = { session: SessionId, terminal: TerminalId | null, agent: string,
/**
 * The parts it wrote in, the part of its newest unseen entry first.
 */
parts: Array<PartPuts>, };

/**
 * Written only by the state machine. A session with an open question
 * shows asking; that is read from its questions, not stored here.
 */
export type SessionState = "starting" | "idle" | "working" | "ended";

/**
 * The rows of one collection that one change touches.
 */
export type Set = { "c": "thoughts" } & Rows<Thought, ThoughtId> | { "c": "projects" } & Rows<Project, ProjectId> | { "c": "sessions" } & Rows<Session, SessionId> | { "c": "terminals" } & Rows<Terminal, TerminalId> | { "c": "questions" } & Rows<Question, QuestionId> | { "c": "results" } & Rows<TurnResult, ResultId> | { "c": "layouts" } & Rows<Layout, ProjectId> | { "c": "prefs" } & Rows<Pref, PrefKey> | { "c": "devices" } & Rows<Device, DeviceId> | { "c": "previews" } & Rows<Preview, PreviewId> | { "c": "looks" } & Rows<Look, LookId> | { "c": "cards" } & Rows<Card, CardId> | { "c": "glance", put: Array<Glance>, } | { "c": "agents" } & Rows<AgentHealth, string> | { "c": "dictations" } & Rows<Dictation, DictationId>;

/**
 * `key.set`: stores the key of a server in the system's credential
 * store. No call returns a key.
 */
export type SetKey = { server: string, key: string, };

/**
 * `own_model.set`: the model at `address` that places tasks, with the key
 * it takes where it takes one. An empty `key` leaves the one stored for
 * that address as it is; a new address has none until one is given. No call
 * returns a key.
 */
export type SetOwnModel = { address: string, model: string, key?: string | null, };

/**
 * “Settings › Behaviour”. The window replaces the ordered start sentences.
 * The optional expected list protects an edit made in another window.
 */
export type SetSentences = { sentences: Array<BriefSentence>, expected_sentences?: Array<BriefSentence> | null, };

/**
 * No `set` reads the values. A write returns the values the core kept.
 */
export type SettingsValues<T> = { set?: T | null, };

/**
 * “Keeping work”. A person can discard a pending copy or reverse a kept result
 * once its session has ended. The attempt makes a repeat answer from its record.
 */
export type Settle = { id: ThoughtId, attempt: AttemptId, };

/**
 * The kinds of shape the drawing bar draws. A free line stays a stroke of a drawing.
 */
export type ShapeKind = "line" | "arrow" | "box" | "ellipse" | "diamond" | "text";

/**
 * `shim.hold`, which the core calls on the shim of an adopted session before
 * it types a follow-up into the shell's terminal (design §7). With `hold` the
 * shim confirms its agent runs in the foreground and keeps the terminal
 * until a call without it, sent once the text is written; a shim whose agent
 * has ended answers `gone`. With `stop` the shim ends its agent, as
 * `thought.stop` stops a run, and never the shell it runs in.
 */
export type ShimHold = { hold: boolean, stop: boolean, };

/**
 * A key combination in a portable form: the modifiers held, and the key
 * by its place on the keyboard, the `code` of a keyboard event in a page
 * (`Space`, `KeyJ`, `F5`). Never a display string: each side writes it
 * out in its system's own words.
 */
export type Shortcut = { control: boolean,
/**
 * Option on a Mac.
 */
alt: boolean, shift: boolean,
/**
 * Command on a Mac, the Windows key elsewhere.
 */
meta: boolean, code: string, };

export type ShowCode = { project_id: ProjectId, code: CodePiece, };

export type ShowProjectView = { project_id: ProjectId, window: string, view: ProjectView | null, };

/**
 * `waiting`: for the person, in their browser. `no_plan`: signed in,
 * but the use of the person's ChatGPT plan was not allowed, so nothing
 * was kept. `no_model`: signed in, but the account is not offered the
 * model placing asks for, so the sign-in was ended. `signed_out`:
 * OpenAI refused to renew the sign-in.
 */
export type SignIn = "waiting" | "signed_in" | "failed" | "no_plan" | "no_model" | "signed_out";

export type SignalWork = { folder: string | null, agent: string | null, places: Array<string>, word: LiveWord, refusal: string | null, };

/**
 * A terminal size: `[cols, rows]`.
 */
export type Size = [number, number];

export type Source = "typed" | "voice" | "terminal" | "generated";

/**
 * What the `speech_by` preference names: a server that speaks the
 * OpenAI transcription endpoint, and the model it is asked for.
 */
export type SpeechBy = {
/**
 * Where `/v1/audio/transcriptions` is added: `https://api.openai.com`.
 */
server: string, model: string, };

/**
 * `speech.terms`: what a speech service is sent (design §8), for the
 * person to read before they consent with the `speech_by` preference.
 */
export type SpeechTerms = {
/**
 * What is sent, one line for each thing.
 */
sent: Array<string>,
/**
 * What is added to the server's address: where it is sent.
 */
path: string,
/**
 * The longest recording, which is the most that is sent at once.
 */
seconds: number, };

export type StageFacts = {
/**
 * “Three stages”. Counts nonempty vision sentences in plan.facts.
 */
vision_lines_written?: number, current: ProjectStage, total_parts: number, tested_parts: number, built_parts: number, building_packages: number, returned_packages: number, parts: { [key in string]?: PartStage }, next: string | null, };

/**
 * `thought.start`. The attempt is committed before anything is spawned, so
 * repeating this call never launches twice.
 */
export type Start = { id: ThoughtId, attempt: AttemptId, };

/**
 * `dictation.start` (design §8): the caller records, and is the only one
 * that may finish the dictation.
 */
export type StartDictation = { id: DictationId, target: DictationTarget,
/**
 * The caller can transcribe by itself when no speech service is set up.
 */
local: boolean, };

/**
 * What a new terminal runs.
 */
export type StartTerminal = {
/**
 * The open project whose folder it runs in; without one it runs in the
 * person's home folder and belongs to no project.
 */
project?: ProjectId | null,
/**
 * The program and its arguments, started directly with no shell around
 * it; empty starts the person's login shell.
 */
argv: Array<string>,
/**
 * By default the program's name.
 */
title?: string | null, };

/**
 * The window remembers its last selection on this device. The core checks
 * that the folder is still open before the shell restores it.
 */
export type StartupProject = { last?: ProjectId | null, };

/**
 * Derived in the same transaction as the phase: `needs_you` while the
 * thought has any open question, otherwise its phase.
 */
export type Status = "needs_you" | "captured" | "routed" | "working" | "done" | "failed";

/**
 * A stream id, never reused on its connection.
 */
export type StreamId = number;

/**
 * One sub-agent's tokens in a session.
 */
export type SubAgentSpent = {
/**
 * The agent's own id of the sub-agent (its file or thread).
 */
id: string,
/**
 * The recorded task, or the agent's recorded name or kind.
 */
name: string | null,
/**
 * Models seen in its counted turns during this period.
 */
models: Array<string>, tokens: number, };

/**
 * `sub`: a second one replaces the first; an empty list ends it.
 */
export type Subscribe = { collections: Array<Collection>, };

export type TakeBackWrite = { project_id?: ProjectId | null, record: string, };

/**
 * “Two drawings”: the rule or assumption an option taken became, and what it stands on: a rule's ground, and whether
 * it binds (a ground, or the person wrote it); an assumption binds no one.
 */
export type Taken = { kind: TakenKind, ground?: RuleGround, binds: boolean, };

/**
 * “Two drawings”: what the option taken in a choice became.
 */
export type TakenKind = "rule" | "assumption";

export type Terminal = {
/**
 * “The workspace”. Present in the first terminal row of a core-started worker.
 */
worker?: WorkerKind, id: TerminalId, rev: Rev, project_id: ProjectId | null, kind: TerminalKind, title: string, cwd: string, argv: Array<string>, cols: number, rows: number, state: TerminalState, exit: number | null,
/**
 * Bytes of output, as of the row's last write: at start, at each
 * resize, and at exit, when it is final. A stream counts the rest.
 */
offset: Offset, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type TerminalId = string;

export type TerminalKind = "shell" | "agent" | "task";

export type TerminalState = "running" | "exited" | "lost";

export type TextSize = "small" | "default" | "large";

/**
 * The primary record. A note is a thought with mode `note`.
 */
export type Thought = { id: ThoughtId, rev: Rev, text: string, strokes: Array<Array<[number, number]>>, source: Source, mode: Mode, phase: Phase, status: Status, reason: Reason | null, live: boolean, project_id: ProjectId | null,
/**
 * The project Tasktap knows and the person has not opened that the
 * thought goes to: it becomes a workspace, its `project_id`, when the
 * thought starts there, and stays named here, so what is said of the
 * thought can say it is new there. None in a row older than the field.
 */
card_id: CardId | null, session_id: SessionId | null, brief: string | null,
/**
 * How it found its destination and its brief; none when no router was
 * asked: a note, or a pick whose words go on as they are.
 */
route: Routing | null,
/**
 * How its place came about, written when it is placed or kept for
 * later; none until then, and in a row older than the field.
 */
placed: Placed | null, agent: string | null, local_server?: string | null, model: string | null,
/**
 * How heavy the person said the task is, when they did: the line of
 * the agent's ladder (`agent_weights`) its new run starts on. None is
 * Standard.
 */
weight?: Weight | null, workdir: Workdir | null, hold_until: Time | null, read: boolean, created: Time, updated: Time, };

/**
 * A UUID v7 in text, minted by whoever creates the record.
 */
export type ThoughtId = string;

/**
 * Milliseconds since the Unix epoch.
 */
export type Time = number;

/**
 * Token counters. A counter the agent does not record is absent.
 */
export type Tokens = {
/**
 * Input not read from a cache.
 */
input: number | null, output: number | null, cache_read: number | null, cache_write: number | null,
/**
 * The part of `output` the agent counts as reasoning.
 */
reasoning: number | null,
/**
 * Every token the agent counted: input, output and both caches, as
 * the agent itself totals them where it does.
 */
total: number, };

/**
 * A result of a turn.
 */
export type TurnResult = { id: ResultId, rev: Rev, thought_id: ThoughtId, session_id: SessionId | null, turn: number | null, kind: ResultKind, summary: string, };

/**
 * `session.turn_usage`: a session's turn ended, or its agent reported
 * limits. The service reads the session's files from where it stopped.
 */
export type TurnUsage = {
/**
 * The file the agent keeps the session in, as its hook names it.
 */
transcript: string | null,
/**
 * The agent's own id of the session, where its file is found by it.
 */
session: string | null,
/**
 * Limits the hook's payload carried.
 */
limits: Array<UsageLimit>, };

/**
 * One write to the plan in a turn.
 */
export type TurnWrite = { time: Time,
/**
 * The part of the entry written (`part/<name>`); absent for an entry of
 * the whole project and for one no longer in the plan.
 */
part: string | null, joined: Joined, };

export type UpdateFailureOperation = "check" | "download" | "install";

/**
 * The tokens of one agent, model and project on one day.
 */
export type UsageDay = {
/**
 * `YYYY-MM-DD` in the zone asked for, by when each turn began.
 */
day: string, agent: string, model: string | null, project: ProjectId | null, tokens: Tokens,
/**
 * The part of `tokens` sub-agents used.
 */
sub_agents: Tokens, known: Known, };

/**
 * One window of an agent's limits, as last read.
 */
export type UsageLimit = { kind: LimitKind,
/**
 * The provider's own name of the window: a limit id, a model, a bucket.
 */
name: string, state: LimitState,
/**
 * When the provider said it.
 */
read: Time, source: LimitSource, };

/**
 * Lines added and removed, measured, by part and, where certain, by session.
 */
export type UsageLines = {
/**
 * The part the files belong to: through the project's code registry
 * for commits, the package's part for a worktree. Absent for files no
 * part holds.
 */
part: string | null, from: LinesFrom,
/**
 * The package of a worktree's lines.
 */
package: string | null,
/**
 * The agent and its own id of the session the lines are attributed to:
 * for commits, only when a commit names one agent as its co-author and
 * one session of that agent in the project was in a turn at the commit's
 * time; for a worktree, its worker's session.
 */
agent: string | null, session: string | null, joined: Joined | null, added: number, removed: number,
/**
 * Files whose lines were counted; a binary file counts none.
 */
files: number,
/**
 * Commits counted; none for a worktree.
 */
commits: number, };

/**
 * One live session of Tasktap's.
 */
export type UsageNow = { session: SessionId, agent: string,
/**
 * The agent's own id of the session, once its hooks named it.
 */
agent_session: string | null, project: ProjectId, terminal: TerminalId | null, state: NowState,
/**
 * What its live marks say it does; empty where no mark says.
 */
doing: Array<NowDoing>,
/**
 * Since when it is in `state`: when its wait began, when the service saw
 * it start working, or when its last turn ended; absent where the
 * service did not see the change.
 */
since: Time | null,
/**
 * Its tokens with its sub-agents as of its last turn read; absent
 * before one was read.
 */
tokens: number | null,
/**
 * When that turn ended.
 */
tokens_at: Time | null,
/**
 * It runs as a worker in a pane of Tasktap's.
 */
worker: boolean, };

/**
 * One part's tokens and writes over the period. A turn's tokens, its
 * sub-agents' included, go to the parts it wrote to in the share of its
 * writes there; a turn that wrote to no part goes to the row without one.
 */
export type UsagePart = {
/**
 * `part/<name>`; absent for the turns that wrote to no part.
 */
part: string | null,
/**
 * Its name in the plan; absent for a part no longer in it.
 */
name: string | null, tokens: number,
/**
 * The part of `tokens` that is estimated: from turns that wrote to more
 * than one part, or sub-agents tied to a turn by time. The rest is
 * measured.
 */
estimated: number, writes: number, turns: number, };

/**
 * Days, `YYYY-MM-DD` in the zone asked for, inclusive.
 */
export type UsagePeriod = { from: string, to: string, };

/**
 * One package run of the project in the period.
 */
export type UsageRun = {
/**
 * `package/<name>`.
 */
package: string, part: string | null, thought: ThoughtId, state: PackageState, agent: string | null,
/**
 * The agent's own id of its worker's session.
 */
session: string | null, terminal: TerminalId | null, started: Time,
/**
 * When its run last changed: its return, its keeping.
 */
last: Time,
/**
 * Its worker's session's tokens with sub-agents, as read.
 */
tokens: number | null,
/**
 * Its worktree's changes as last measured; absent before a measure.
 * A kept run's lines are in its commits as well.
 */
added: number | null, removed: number | null, files: number | null, };

/**
 * One session of an agent on this machine, with its sub-agents.
 */
export type UsageSession = { agent: string,
/**
 * The agent's own id of the session.
 */
session: string,
/**
 * The terminal of Tasktap's that ran it, when one did.
 */
terminal: TerminalId | null,
/**
 * The folder it worked in, when the agent records one.
 */
folder: string | null,
/**
 * The project of Tasktap's that holds `folder`.
 */
project: ProjectId | null, models: Array<string>, first: Time, last: Time, tokens: Tokens,
/**
 * The part of `tokens` its sub-agents used.
 */
sub_agents: Tokens,
/**
 * What the agent itself estimated the session cost, in US dollars:
 * its own estimate, never a bill. Absent where the agent records none.
 */
agent_cost_usd: number | null, known: Known,
/**
 * Why its figures can be short.
 */
note: string | null,
/**
 * Its records that should have named their counts and did not; they
 * are not in these figures.
 */
unread: number,
/**
 * When the service last read its files.
 */
read: Time,
/**
 * Its turns on the day asked for, newest last; empty in a stored row.
 */
turns: Array<UsageTurn>,
/**
 * Turns on that day left out of `turns` to keep the answer small.
 */
more_turns: number,
/**
 * Its waits on the person that overlap the day asked for, oldest first;
 * empty in a stored row.
 */
waits: Array<UsageWait>,
/**
 * It ran as a worker in a pane of Tasktap's. The service sets it from its
 * own terminals; only a fixture session's given value stands.
 */
worker: boolean, };

/**
 * One project's tokens over the period.
 */
export type UsageShare = {
/**
 * Absent for the sessions whose folder is in no project.
 */
project: ProjectId | null, tokens: Tokens,
/**
 * The part of `tokens` sub-agents used.
 */
sub_agents: Tokens, sessions: number, };

/**
 * How the service knows one agent's figures.
 */
export type UsageSource = { agent: string, tokens: Known,
/**
 * Its figures come per turn.
 */
turns: boolean, limits: Known,
/**
 * What a reader of its figures should know.
 */
note: string | null,
/**
 * Whether its figures name its sub-agents' tokens: unknown where it
 * reports none.
 */
sub_agents: Known,
/**
 * Its own count can run short of what it used, so a view says it beside
 * the figure.
 */
short: boolean, };

/**
 * Where one session's tokens went over the period: its own thread and
 * each sub-agent.
 */
export type UsageSpent = { agent: string, session: string, terminal: TerminalId | null, worker: boolean, first: Time, last: Time,
/**
 * Its tokens in the period, sub-agents included.
 */
tokens: Tokens,
/**
 * The part of `tokens` its own thread used.
 */
main: Tokens,
/**
 * Its sub-agents, the largest first.
 */
sub_agents: Array<SubAgentSpent>,
/**
 * Earlier services capped the list. This service always sends zero.
 */
more_sub_agents: number, };

/**
 * One turn of a session, or one part of it on one model: for Copilot,
 * which records its counts only when a run of it ends, one run.
 */
export type UsageTurn = {
/**
 * When its first counted record was written.
 */
time: Time,
/**
 * When its last counted record was written.
 */
end: Time, model: string | null,
/**
 * A sub-agent's turn, counted in its parent session.
 */
sub_agent: boolean, tokens: Tokens,
/**
 * Its writes to its project's plan, oldest first: each record line of
 * the writer's agent made while this turn was under way. A sub-agent's
 * turn takes those made while its own session's thread was in no turn.
 * Empty in a stored row.
 */
writes: Array<TurnWrite>, };

export type UsageView = {
/**
 * When the service last finished reading the agents' folders.
 */
read: Time | null,
/**
 * A reading of the agents' folders is under way.
 */
reading: boolean, sources: Array<UsageSource>, limits: Array<AgentLimits>,
/**
 * The last 30 days, oldest first.
 */
days: Array<UsageDay>,
/**
 * The sessions with turns on the day asked for; of the project asked
 * for only, where one is.
 */
sessions: Array<UsageSession>,
/**
 * The days `projects` and `project` count.
 */
period: UsagePeriod,
/**
 * Every live session of Tasktap's, across projects.
 */
now: Array<UsageNow>,
/**
 * Tokens per project over the period, the largest first.
 */
projects: Array<UsageShare>,
/**
 * The project asked for.
 */
project: ProjectUsage | null, };

/**
 * One wait of a session on the person: from when its question or its
 * permission opened until it was answered or withdrawn.
 */
export type UsageWait = { start: Time,
/**
 * Absent while it still waits.
 */
end: Time | null, source: WaitSource, };

/**
 * `[min, max]`, both inclusive.
 */
export type Versions = [number, number];

/**
 * What made an agent wait on the person.
 */
export type WaitSource = "question" | "permission";

export type WatchCode = { project_id: ProjectId, since: string | null, };

/**
 * How heavy a task is, as the person says it when they start it.
 */
export type Weight = "light" | "standard" | "heavy";

export type Welcome = {
/**
 * The highest shared version, or 0 when none is shared.
 */
v: number, core: CoreId, build: string, as: Identity,
/**
 * Names rather than typed calls: a newer core lists calls this crate does not know.
 */
calls: Array<string>, };

export type When = "now" | "idle";

/**
 * What a scoped worker was sent to do at this place.
 */
export type WorkAt = { at: string, word: LiveWord, };

/**
 * The worktree a thought runs in when its project isolates (design §7,
 * "Isolation"). It belongs to this thought alone; follow-ups to its
 * sessions work in it too.
 */
export type Workdir = {
/**
 * “Packages, send-off and results”. Project-relative paths in a failed automatic merge.
 */
conflict_files?: Array<string>,
/**
 * `<data>/worktrees/<name>`, canonical.
 */
path: string,
/**
 * `tasktap/<name>`, made for this worktree from `base`.
 */
branch: string,
/**
 * The branch Keep brings the changes into, recorded at creation: the
 * one the project folder was on. None when it was on no branch (a
 * detached HEAD); Keep then refuses and the branch is the person's to merge.
 */
destination: string | null,
/**
 * The commit the worktree started from: the project folder's HEAD then.
 */
base: string,
/**
 * The project folder had uncommitted changes of its own when the
 * worktree was made. The run started from `base` without them, and
 * they stay where they are.
 */
left_out: boolean, changes: Changes,
/**
 * The changes against `base`, committed on the branch or not, as the
 * last look found them: files changed, lines added, lines removed.
 */
files: number, insertions: number, deletions: number, };

/**
 * “The workspace”. Publish the terminal before the worker starts its first turn.
 */
export type WorkerKind = "package" | "challenge" | "trial" | "draft" | "read_back" | "reviewer";

/**
 * How many of the period's writes of agents to the plan were tied to a turn.
 */
export type WriteCoverage = {
/**
 * Every line of an agent's in the project's record in the period.
 */
writes: number, by_session: number, by_time: number, };

export type WriteDraft = { project_id: ProjectId, if_rev: Rev, draft: DraftProject, };

export type WriteReceipt = {
/**
 * “Hands on the board”. A grouped person edit can be undone or redone
 * from its board history as well as taken back from its Record line.
 */
action_id?: BoardId, rev: Rev, at: string, record: string, };

export type WrittenPicture = { write: WriteReceipt, picture: PlanPicture, terminal: TerminalId | null, };

/** Every call: its arguments, its result, and who may make it. */
export type Calls = {
  "sub": { args: Subscribe; result: Revision; access: "device" };
  "put": { args: Put; result: Revision; access: "device" };
  "delete": { args: Delete; result: Revision; access: "device" };
  "history": { args: History; result: HistoryPage; access: "device" };
  "thought.capture": { args: Capture; result: null; access: "device" };
  "thought.update": { args: Assign; result: null; access: "device" };
  "thought.start": { args: Start; result: null; access: "device" };
  "thought.stop": { args: Ref<ThoughtId>; result: null; access: "device" };
  "thought.retry": { args: Ref<ThoughtId>; result: null; access: "device" };
  "thought.settle": { args: Settle; result: null; access: "device" };
  "thought.read": { args: Ref<ThoughtId>; result: null; access: "device" };
  "thought.changes": { args: ReadChanges; result: Diff; access: "device" };
  "question.ask": { args: Ask; result: Answer; access: "session" };
  "question.answer": { args: AnswerQuestion; result: null; access: "device" };
  "question.withdraw": { args: AskKey; result: null; access: "session" };
  "question.received": { args: AskKey; result: null; access: "session" };
  "question.focus": { args: Ref<QuestionId>; result: null; access: "device" };
  "session.event": { args: SessionEvent; result: null; access: "session" };
  "session.adopt": { args: Adopt; result: SessionId; access: "session" };
  "route.hint": { args: Hint; result: Route; access: "device" };
  "route.guess": { args: Hint; result: Guess; access: "device" };
  "route.preview": { args: PreviewWords; result: Previewed; access: "device" };
  "route.terms": { args: Empty; result: RouteTerms; access: "device" };
  "placings.count": { args: Empty; result: number; access: "device" };
  "placings.clear": { args: Empty; result: null; access: "device" };
  "agents.detect": { args: DetectAgents; result: Agents; access: "device" };
  "chatgpt.sign_in": { args: Empty; result: string; access: "device" };
  "chatgpt.sign_out": { args: Empty; result: null; access: "device" };
  "own_model.set": { args: SetOwnModel; result: null; access: "device" };
  "own_model.remove": { args: Empty; result: null; access: "device" };
  "own_model.list": { args: ListModels; result: Models; access: "device" };
  "terminal.open": { args: OpenTerminal; result: Opened; access: "device" };
  "terminal.resize": { args: ResizeTerminal; result: null; access: "device" };
  "terminal.stop": { args: Ref<TerminalId>; result: null; access: "device" };
  "terminal.runs": { args: Ref<TerminalId>; result: Runs; access: "device" };
  "project.add": { args: AddProject; result: ProjectId; access: "device" };
  "project.scan": { args: Empty; result: null; access: "device" };
  "project.close": { args: CloseProject; result: null; access: "device" };
  "plan.start": { args: Ref<ProjectId>; result: FolderStart; access: "device" };
  "project.live": { args: WatchCode; result: LivePage; access: "device" };
  "project.signal": { args: SignalWork; result: null; access: "anyone" };
  "project.view": { args: ShowProjectView; result: null; access: "device" };
  "project.where": { args: LiveFolder; result: ProjectView | null; access: "anyone" };
  "plan.said": { args: SaidQuote; result: RuleGround; access: "anyone" };
  "plan.folder": { args: Empty; result: string; access: "session" };
  "session.plan_hook": { args: PlanHook; result: PlanHookAnswer; access: "session" };
  "challenge.read": { args: ChallengePart; result: ChallengeView; access: "device" };
  "challenge.report": { args: ChallengeReport; result: Empty; access: "session" };
  "plan.record": { args: ReadRecord; result: RecordPage; access: "either" };
  "plan.read": { args: ReadPlan; result: PlanPage; access: "either" };
  "plan.board_history": { args: BoardHistory; result: BoardRevision; access: "device" };
  "plan.join": { args: JoinBoard; result: string; access: "session" };
  "plan.pin": { args: PinAt; result: string; access: "session" };
  "plan.board_file": { args: ReadBoardFile; result: BoardFileBytes; access: "device" };
  "plan.board_upload": { args: BoardUpload; result: string; access: "device" };
  "plan.restore": { args: RestoreLine; result: Revision; access: "device" };
  "project.point": { args: ProjectPointer; result: Empty; access: "session" };
  "project.follow": { args: FollowPointer; result: Empty; access: "device" };
  "picture.review": { args: Ref<PreviewId>; result: PicturePanel | null; access: "device" };
  "picture.pad": { args: EditPad; result: ScratchPad | null; access: "device" };
  "picture.draw": { args: DrawPicture; result: PlanPicture; access: "device" };
  "session.plan_changes": { args: Empty; result: PlanChanges; access: "session" };
  "package.activity": { args: ProjectId | null; result: PackageActivity; access: "either" };
  "package.summary": { args: ReadPackageSummary; result: PackageSummaryPage; access: "device" };
  "package.messages": { args: ReadPackageMessages; result: PackageMessagePage; access: "either" };
  "package.report": { args: BuildReport; result: null; access: "session" };
  "package.post": { args: PostMessage; result: null; access: "session" };
  "package.review": { args: ReviewPackage; result: PackageCheck; access: "device" };
  "registry.read": { args: ReadRegistry; result: RegistryPage; access: "device" };
  "registry.map": { args: MapCode; result: null; access: "either" };
  "registry.show": { args: ShowCode; result: CodeExcerpt; access: "device" };
  "registry.watch": { args: WatchCode; result: string; access: "device" };
  "registry.suggest": { args: Empty; result: Array<LikelyPart> | null; access: "session" };
  "helper.draft": { args: Ref<ProjectId>; result: DraftProject | null; access: "device" };
  "helper.part": { args: LooseCode; result: Array<LikelyPart> | null; access: "device" };
  "helper.picture": { args: CheckPicture; result: PlanMark | null; access: "device" };
  "helper.review": { args: FreshEyes; result: Array<PlanMark> | null; access: "device" };
  "helper.result": { args: Ref<ResultId>; result: string | null; access: "device" };
  "session.usage": { args: PlanUsage; result: null; access: "session" };
  "session.turn_usage": { args: TurnUsage; result: null; access: "session" };
  "settings.models": { args: SettingsValues<ModelChoices>; result: ModelSettings; access: "device" };
  "models.agents": { args: Empty; result: Array<string>; access: "device" };
  "settings.project": { args: ProjectOptions; result: ProjectSettings; access: "device" };
  "plan.write": { args: EditPlan; result: WriteReceipt; access: "either" };
  "plan.seen": { args: SeeWrites; result: Empty; access: "device" };
  "plan.take_back": { args: TakeBackWrite; result: WriteReceipt; access: "either" };
  "plan.mark": { args: MarkAgreement; result: Revision; access: "either" };
  "plan.write_draft": { args: WriteDraft; result: Revision; access: "device" };
  "plan.facts": { args: ReadStages; result: StageFacts; access: "either" };
  "picture.write": { args: PlacePicture; result: WrittenPicture; access: "either" };
  "picture.present": { args: PictureReference; result: null; access: "session" };
  "registry.write_review": { args: ReconcileCode; result: Revision | null; access: "device" };
  "challenge.change": { args: ChangeChallenge; result: Empty; access: "either" };
  "package.launch": { args: LaunchPackage; result: ThoughtId; access: "either" };
  "plan.prove": { args: ProveProof; result: TerminalId; access: "either" };
  "package.revert_turn": { args: RevertTurn; result: null; access: "either" };
  "agents.usage": { args: Empty; result: Array<PlanUsage>; access: "device" };
  "usage.read": { args: ReadUsage; result: UsageView; access: "device" };
  "plan.board_write": { args: EditBoard; result: WriteReceipt; access: "either" };
  "package.read_result": { args: Ref<ResultId>; result: PackageResult; access: "either" };
  "project.startup": { args: StartupProject; result: ProjectId | null; access: "device" };
  "settings.sentences": { args: SettingsValues<SetSentences>; result: Array<BriefSentence>; access: "device" };
  "look.add": { args: AddLook; result: LookId; access: "device" };
  "projects.offer": { args: Empty; result: Offer; access: "device" };
  "projects.look": { args: Empty; result: Looked; access: "device" };
  "projects.find": { args: Find; result: Finds; access: "device" };
  "file.read": { args: ReadFile; result: FileRead; access: "device" };
  "preview.open": { args: OpenPreview; result: PreviewId; access: "either" };
  "input": { args: Input; result: null; access: "device" };
  "dictation.start": { args: StartDictation; result: Listening; access: "device" };
  "dictation.report": { args: ReportDictation; result: null; access: "device" };
  "dictation.finish": { args: FinishDictation; result: null; access: "device" };
  "dictation.cancel": { args: Ref<DictationId>; result: null; access: "device" };
  "speech.terms": { args: Empty; result: SpeechTerms; access: "device" };
  "key.set": { args: SetKey; result: null; access: "device" };
  "key.remove": { args: Server; result: null; access: "device" };
  "device.revoke": { args: Ref<DeviceId>; result: null; access: "device" };
  "core.status": { args: Empty; result: CoreStatus; access: "anyone" };
  "core.retire": { args: Retire; result: null; access: "device" };
  "shim.hold": { args: ShimHold; result: null; access: "ability" };
  "host.notify": { args: HostNotify; result: null; access: "ability" };
  "fixture.stream": { args: FixtureStream; result: Opened; access: "device" };
  "fixture.script": { args: FixtureScript; result: FixtureLog; access: "device" };
  "fixture.copy_completed": { args: Settle; result: null; access: "device" };
  "fixture.clock": { args: FixtureClock; result: null; access: "device" };
  "fixture.records": { args: FixtureRecords; result: Revision; access: "device" };
  "fixture.usage": { args: FixtureUsage; result: null; access: "device" };
};
