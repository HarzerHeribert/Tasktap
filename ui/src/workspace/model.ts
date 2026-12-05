// The workspace page: what it holds while it runs, and what the person does in it. Every record
// is the core's. Each workspace's arrangement is its project's `layouts` record: kept here as a
// copy that changes at once and is written back a moment later, never as the page's own data.
import { discardChanges } from '../changes.tsx';
import { past } from './past.ts';
import { roleAgent } from './role-agents.ts';
import type { Runs, Session, SessionPuts, StartTerminal, Thought } from '../../../core/proto/protocol.ts';
import { cap, type DrawIntent } from '../capture.tsx';
import { CallError, uuid7 } from '../client.ts';
import { agentName, call, endedSays, fail, focus, openQuestions, page, pref, records, redraw, sentence, serves, title, unheard, why } from '../page.ts';
import type { State } from '../ui.tsx';
import { blankPad, closePad, closeProjectPads, flushProjectPads, padFor } from './pad-store.ts';
import { answersPad, drawRoute, rememberRoute } from './draw-route.ts';
import { placedFile } from './picture-data.ts';
import { planFor } from './plan-reader.ts';
import { showOnBoard } from './board-view.ts';
import { scopeOfKey } from './part-canvas.ts';
import { selectBoard } from './board-selection.ts';
import { snap } from './appearance.ts';
import * as L from './layout.ts';
import { currentLook, engine, engines } from './terminal.ts';

export * from '../page.ts';

/** The workspace of terminals that belong to no project (agent sign-in). Never stored. */
export const LOOSE = 'loose';

export type Sheet =
  | { kind: 'move'; project: string; id: string }
  | { kind: 'capture'; session: string }
  | { kind: 'reply'; question: string }
  | { kind: 'settings'; at?: 'thoughts' | 'behaviour' | 'models' | 'projects' | 'voice' | 'agents' | 'appearance' | 'terminal' | 'about' }
  | { kind: 'speech' }
  | { kind: 'settle'; thought: string }
  | { kind: 'session'; id: string };

/** The workspace this window is for, when it is a workspace's own window (`?project=`, host/src/workspace.rs): it shows
 *  that workspace on its own. */
const ONLY = new URLSearchParams(location.search).get('project');
/** The host's name for this window. */
export const drawWindow = !!ONLY && new URLSearchParams(location.search).get('tab') === 'draw';
export const planWindow = !!ONLY && new URLSearchParams(location.search).get('tab') === 'project';
export const windowLabel = ONLY ? `ws-${planWindow ? 'plan-' : drawWindow ? 'draw-' : ''}${ONLY}` : 'workspace';
const lastTerminal = new Map<string, string>();

export const ui = {
  /** 'empty', 'statistics', a project id, or LOOSE. */
  view: ONLY ?? 'empty',
  only: ONLY,
  /** The workspaces that are out, each in a window of its own: this page lets them go, and a click on their rows brings
   *  their windows forward. */
  out: new Set<string>(),
  drawsOut: new Set<string>(),
  plansOut: new Set<string>(),
  sidebar: !ONLY,
  /** The sidebar is sliding in or out: it is shown until it has. */
  slide: '' as '' | 'in' | 'out',
  /** The region that answers focus entering it, for the second it does (main.tsx greet). */
  greet: '' as '' | 'side' | 'main',
  sheet: null as Sheet | null,
  find: '',
  /** Terminals this page asked the core to start, until their stream opens. */
  starting: new Map<string, StartTerminal>(),
  /** What to type into a new shell once it is live: the agent the person chose. */
  typing: new Map<string, string>(),
  /** Terminals being stopped, which must not get a tab back while they end. */
  stopping: new Set<string>(),
  /** Terminals the core would not show here, each with its reason: one is open in as many places as it allows. */
  full: new Map<string, string>(),
  openErrors: new Map<string, string>(),
  /** What the core would not show beside a terminal, by that terminal: its sentence, and what was asked for. */
  refused: new Map<string, { said: string; target: string; cwd: string }>(),
  /** Workspaces whose sessions are folded away in the sidebar. */
  folded: new Set<string>(),
  /** The first snapshot arrived: until then nothing is reconciled. */
  ready: false,
  /** The window is the key window: only then does what a pane shows count as seen. */
  active: false,
  /** The appearance part of Settings has its microphone trial on: the motion listens. */
  voice: false,
  /** The window is narrower than the sidebar and a workspace need; the sidebar then comes over the content (`peek`). */
  narrow: false,
  peek: false,
};

/** What had the keyboard when a sheet came down: it has it again when the sheet is put away, unless what put it
 *  away sends the keyboard somewhere else. */
let opener: Element | null = null;
// “Frames”. Setup opened from a draft returns to that draft and its opening key.
let draftBehindSettings: {sheet:Extract<Sheet,{kind:'capture'}>; key:import('../page.ts').FocusTarget; agentMenu:boolean} | null = null;
export const reportViews = new Map<string, boolean>();
type PaneCommand = { kind: 'find'; id: string } | { kind: 'open-workspace'; drawing?: DrawIntent };
export const open = (d: Sheet | PaneCommand | { kind:'review'; thought:string; report?:boolean }) => {
  if (d.kind === 'open-workspace') return void pickFolder(d.drawing);
  if (d.kind === 'find') {
    if (!records.terminals.has(d.id)) return;
    ui.find = d.id;
    redraw();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.terminal-find input')?.select());
    return;
  }
  if (d.kind === 'review') {
    reportViews.set(d.thought,!!d.report);
    const thought = records.thoughts.get(d.thought) ?? past.thoughts.find(t => t.id === d.thought);
    const owner = thought?.project_id ?? records.sessions.get(thought?.session_id ?? '')?.project_id;
    const project = owner && records.projects.get(owner)?.open ? owner : LOOSE;
    if (ui.out.has(project) || planWindow || drawWindow) {
      const at=(d.report?'report:':'result:')+d.thought;
      return void (ui.out.has(project) ? call('host.window',{do:'front',project,at}) : call('host.show',{surface:'workspace',at})).catch(fail);
    }
    if (ui.sheet) dismiss();
    setLayout(project,L.open(layout(project),'result:'+d.thought));
    return show(project);
  }
  if (!ui.sheet) {
    const trigger = window.event?.target;
    opener = trigger instanceof Element && window.event?.type === 'click' ? trigger.closest('button,[role=button]') ?? document.activeElement : document.activeElement;
  }
  if (d.kind !== 'settings' && d.kind !== 'speech') draftBehindSettings = null;
  ui.sheet = d;
  redraw();
};
/** “The workspace”: closing a sheet returns the Composer to its visible project. */
export const dismiss = () => {
  draftBehindSettings = null;
  if (ui.sheet && opener instanceof HTMLElement && opener !== document.body && opener.isConnected) page.focus = opener;
  else if (ui.sheet) page.focus = ui.view === 'empty' ? '.empty-window .key' : '.pane.focus .tab[aria-selected=true]';
  opener = null;
  Object.assign(cap, {agents:false, choosing:false});
  ui.sheet = null;
  const usual = ui.view;
  Object.assign(cap, { current: null, usual: usual && records.projects.get(usual)?.kind === 'folder' ? usual : undefined });
  redraw();
};

export function openDraftSettings(sheet:Extract<Sheet,{kind:'capture'}>, row?:HTMLButtonElement) {
  // The sign-in control can disappear after setup. Its selected agent is then the return key.
  const choice = row?.dataset.agent ? `button[data-agent="${CSS.escape(row.dataset.agent)}"]` : 'button.sign';
  const key: import('../page.ts').FocusTarget = row
    ? (scope) => {
        const list = scope.querySelector('.agent-list');
        if (!list) return null;
        return list.querySelector<HTMLElement>(choice) ?? list.querySelector<HTMLElement>('[aria-selected=true]');
      }
    : '.task-actions .mic';
  draftBehindSettings = {sheet,key,agentMenu:!!row};
  open({kind:'settings',at:row ? 'agents' : 'voice'});
}

export function closeSettings() {
  const draft = draftBehindSettings;
  if (!draft) return dismiss();
  draftBehindSettings = null;
  cap.agents = draft.agentMenu;
  ui.sheet = draft.sheet;
  page.focus = draft.key;
  redraw();
}

// ——— Layouts, written through to the core ———

const layouts = new Map<string, L.Layout>();
const seen = new Map<string, number>();
/** Writes waiting for their moment, writes the core has not answered, and the revision of this
 *  page's last write: a record at or below it, or one that arrives while this page writes, is
 *  this page's own echo, never a reason to go back to an older arrangement. */
const writes = new Map<string, number>();
const inflight = new Map<string, number>();
const ours = new Map<string, number>();

export function layout(project: string): L.Layout {
  let l = layouts.get(project);
  if (!l) layouts.set(project, (l = L.normalize(records.layouts.get(project)?.tree)));
  return l;
}

/** A workspace's previews, each with its terminal: they have their places in its layout as its terminals do. */
const previewsOf = (project: string): L.Beside[] =>
  [...records.previews.values()].filter((p) => projectOf(p.terminal_id) === project && !((ui.drawsOut.has(project) || L.paneOf(layout(project),L.DRAW)) && answersPad(project,p))).map((p) => ({ id: p.id, of: p.terminal_id, tab: ui.narrow }));

const hasProjectTab = (project: string) => serves('plan.read') && records.projects.get(project)?.kind === 'folder';

export function setLayout(project: string, l: L.Layout, store = true) {
  if (planWindow || drawWindow) return;
  l = L.beside(l, previewsOf(project));
  l = L.withProject(l, hasProjectTab(project) && !ui.plansOut.has(project));
  const active = L.selectedPane(l)?.active;
  if (active && active !== L.PROJECT && active !== L.DRAW && !active.startsWith('result:') && !records.previews.has(active)) lastTerminal.set(project, active);
  if (l === layouts.get(project)) return;
  layouts.set(project, l);
  pairing(project);
  redraw();
  if (!store || project === LOOSE) return;
  clearTimeout(writes.get(project));
  writes.set(project, window.setTimeout(() => {
    writes.delete(project);
    inflight.set(project, (inflight.get(project) ?? 0) + 1);
    void call('put', { c: 'layouts', id: project, patch: { tree: layouts.get(project) } })
      .then((r) => ours.set(project, Math.max(ours.get(project) ?? 0, r.rev)), fail)
      .finally(() => inflight.set(project, (inflight.get(project) ?? 1) - 1));
  }, 250));
}
/** Writes what a drag left once it ends. */
export const store = (project: string) => setLayout(project, { ...layout(project) });

/** The project a terminal belongs to, LOOSE for none. */
export function projectOf(id: string): string {
  const t = records.terminals.get(id);
  if (t) return t.project_id ?? LOOSE;
  const start = ui.starting.get(id);
  if (start) return start.project ?? LOOSE;
  for (const [p, l] of layouts) if (L.tabs(l).includes(id) || l.background.includes(id)) return p;
  return LOOSE;
}

/** The open workspaces, by name; Scratch only while something runs in it. */
export function workspaces() {
  return [...records.projects.values()]
    .filter((p) => p.open && (p.kind === 'folder' || [...records.terminals.values()].some((t) => t.project_id === p.id && t.state === 'running')))
    .sort((a, b) => Number(a.kind === 'scratch') - Number(b.kind === 'scratch') || a.name.localeCompare(b.name));
}

const running = (project: string) =>
  [...records.terminals.values()].filter((t) => (t.project_id ?? LOOSE) === project && t.state === 'running' && !ui.stopping.has(t.id));

const agentTabs = new Map<string,{project: string; pane?: string}>();
export function awaitAgentTab(request: string, project: string, pane?: string) {
  agentTabs.set(request, {project,pane});
  return () => agentTabs.delete(request);
}

let receivedSnapshot = false;
const pictureRevisions = new Map<string, number>();

/** Brings every open workspace's layout in step with the core's terminals (layout.reconcile),
 *  and follows a layout another device wrote. */
export function reconcile(widening?: boolean) {
  if (!ui.ready || planWindow || drawWindow) return;
  for (const [id, {request}] of countdowns) {
    if (request.project !== LOOSE && !records.projects.get(request.project)?.open) cancelEnding(id);
  }
  for (const [id, row] of records.layouts) {
    if (seen.get(id) === row.rev) continue;
    seen.set(id, row.rev);
    if (writes.has(id) || inflight.get(id) || row.rev <= (ours.get(id) ?? 0)) continue;
    layouts.set(id, L.normalize(row.tree));
  }
  // A page keeps the arrangement of the workspaces it shows, and never of one that is out in another window.
  for (const project of [...workspaces().map((p) => p.id), LOOSE].filter((p) => (ui.only ? p === ui.only : !ui.out.has(p)))) {
    const known = new Set([...records.terminals.values()].filter((t) => (t.project_id ?? LOOSE) === project).map((t) => t.id));
    for (const id of ui.starting.keys()) known.add(id);
    const beside = previewsOf(project);
    for (const p of beside) known.add(p.id);
    if (hasProjectTab(project)) known.add(L.PROJECT);
    let l = layout(project);
    // Keep an explicitly started session in the requested pane even if its
    // terminal arrives in an earlier snapshot than its session record.
    for (const [id, target] of agentTabs) {
      if (target.project !== project) continue;
      const thought = records.thoughts.get(id);
      const terminal = records.sessions.get(thought?.session_id ?? '')?.terminal_id;
      if (terminal && known.has(terminal)) {
        const from = L.paneOf(l, terminal);
        if (from && target.pane && from.id !== target.pane) l = L.move(l, terminal, target.pane);
        l = L.open(l, terminal, target.pane);
        agentTabs.delete(id);
        focusTerminal(terminal);
      } else if (thought?.phase === 'failed') {
        agentTabs.delete(id);
        fail(why(thought));
      }
    }
    if (!ui.drawsOut.has(project)) known.add(L.DRAW);
    for (const tab of L.tabs(l)) if (tab.startsWith('result:') && (records.thoughts.has(tab.slice(7)) || past.thoughts.some(t => t.id === tab.slice(7)))) known.add(tab);
    const incoming = running(project).map(t=>t.id);
    const workers = incoming.filter(id => records.terminals.get(id)?.worker);
    const width = (project === ui.view && document.querySelector<HTMLElement>('.deck')?.clientWidth) || window.innerWidth;
    const placed = L.placeWorkers(l, workers, ui.narrow, undefined, width);
    const arrived = placed !== l;
    const route = drawRoute(project);
    const source = route.terminal ?? [...records.sessions.values()].find(s=>s.thought_id===route.request)?.terminal_id;
    const fitted = widening === undefined ? placed : L.fitDraw(placed,source ?? undefined,ui.narrow);
    let next = L.beside(L.reconcile(fitted, incoming, known), beside, undefined, widening);
    // “The picture panel”: two terminals can share one pane of preview tabs.
    // A later post reveals its own tab without selecting the pane or taking input.
    for (const p of beside) {
      if (!placedFile(project, records.previews.get(p.id)!)) continue;
      const revision = records.previews.get(p.id)!.rev, old = pictureRevisions.get(p.id);
      pictureRevisions.set(p.id, revision);
      const pane = L.paneOf(next, p.id);
      if (old !== undefined && old !== revision && !ui.narrow && pane && pane.active !== p.id && pane.id !== next.selected && pane.id !== L.paneOf(next,p.of)?.id) {
        next = { ...L.select(next,pane.id,p.id), selected:next.selected };
      }
    }
    setLayout(project, next);
    if (arrived && receivedSnapshot && project !== ui.view) show(project);
  }
  receivedSnapshot = true;
  for (const id of pictureRevisions.keys()) if (!records.previews.has(id)) pictureRevisions.delete(id);
  for (const [id, e] of engines) {
    if (records.terminals.has(id) || ui.starting.has(id)) continue;
    e.dispose();
    engines.delete(id);
    ui.full.delete(id);
    ui.openErrors.delete(id);
  }
}

// ——— What a terminal is doing ———

/** What a terminal's mark says: its session's state, in the mark's terms and in words. */
export type Cue = { s: State; words: string; activity?: string };

/** The session in a terminal: its newest. */
export function sessionOf(terminal: string): Session | undefined {
  let found: Session | undefined;
  for (const s of records.sessions.values()) if (s.terminal_id === terminal && (!found || s.id > found.id)) found = s;
  return found;
}
export const thoughtOf = (s: Session | undefined): Thought | undefined => (s?.thought_id ? records.thoughts.get(s.thought_id) : undefined);
export const questionOf = (s: Session | undefined) => s?.terminal_id && records.terminals.get(s.terminal_id)?.state === 'running'
  ? openQuestions().find(q => q.session_id === s.id) : undefined;

/** The state a tab, a sidebar row and the rail show for a terminal. */
export function cue(id: string): Cue {
  const t = records.terminals.get(id);
  const s = sessionOf(id);
  const q = questionOf(s);
  if (q) return { s: 'asks', words: q.reply_via === 'terminal' ? 'Asks in its terminal' : q.source === 'permission' ? 'Asks permission' : 'Needs your answer', activity: q.prompt };
  const th = thoughtOf(s);
  if (th?.workdir?.conflict_files?.length) return { s: 'failed', words: 'Merge conflict', activity: th.workdir.conflict_files.join(', ') };
  if (th && !th.read && th.status === 'failed') return { s: 'failed', words: 'Failed', activity: why(th) };
  if (th && unheard(th)) return { s: 'ended', words: 'Ended', activity: endedSays(th) };
  if (th?.status === 'done') return { s: 'ready', words: th.workdir?.changes === 'kept' ? 'Changes kept' : 'Result ready' };
  if (ui.openErrors.has(id)) return { s: 'failed', words: 'Terminal unavailable' };
  if (ui.starting.has(id) || (!t && !ui.stopping.has(id))) return { s: 'working', words: 'Opening' };
  if (!t || t.state !== 'running' || ui.stopping.has(id)) {
    const words = ui.stopping.has(id) ? 'Stopping' : t?.state === 'lost' ? 'Not running' : t?.exit === null ? 'Stopped' : t?.exit === 0 ? 'Exited' : `Exited (${t?.exit})`;
    return { s: 'ended', words };
  }
  const activity = s?.activity.at(-1);
  if (s?.state === 'working' || s?.state === 'starting') return { s: 'working', words: s.state === 'starting' ? 'Starting' : 'Working', activity };
  if (s?.state === 'idle') return { s: 'ended', words: 'Waiting for a prompt' };
  // A shell whose agent has ended, typed there or the one a run's terminal goes on as, is a shell again.
  if (t.kind === 'shell' && (!s || s.state === 'ended')) return { s: 'shell', words: 'Shell' };
  return { s: 'working', words: 'Running', activity };
}

/** A tab's name: its session's thought or name, else the terminal's title. */
export function label(id: string): string {
  if (id === L.DRAW) return 'Draw';
  if (id.startsWith('result:')) return 'Result';
  if (id === L.PROJECT) return 'Project';
  const worker = records.terminals.get(id);
  if (worker?.worker && worker.title) return worker.title;
  const preview = records.previews.get(id);
  if (preview) return preview.title;
  const s = sessionOf(id);
  const name = s && (s.name || thoughtOf(s)?.text.trim().split('\n', 1)[0] || agentName(s.agent));
  return name || records.terminals.get(id)?.title || ui.starting.get(id)?.title || 'Terminal';
}

export const textSize = (id: string) => layout(projectOf(id)).sizes[id] ?? currentLook().fontSize;

// ——— What the person does ———

/** The pane the toolbar and the keyboard act on in the workspace shown, and what it shows: its terminal, or the
 *  preview in front in it. */
export function current() {
  const project = ui.view;
  if (project === 'empty' || project === 'statistics') return undefined;
  if (drawWindow) return { project, surface:L.DRAW };
  if (planWindow) return { project, projectTab: true, pane: undefined, id: undefined, preview: undefined };
  const pane = L.selectedPane(layout(project)), at = pane?.active ?? undefined;
  const preview = at !== undefined && records.previews.has(at);
  if (at === L.DRAW || at?.startsWith('result:')) return {project, pane:pane?.id, surface:at};
  return { project, pane: pane?.id, projectTab: at === L.PROJECT, id: preview || at === L.PROJECT ? undefined : at, preview: preview ? at : undefined };
}

export function show(view: string) {
  if (ui.only && view !== ui.only) return;
  if (ui.ready && !['empty','statistics',LOOSE].includes(view) && !records.projects.get(view)?.open) return;
  if (ui.out.has(view)) return void call('host.window', { do: 'front', project: view }).catch(fail);
  ui.peek = false;
  if (view === 'empty') page.focus = '.empty-window .key';
  if (records.projects.get(view)?.kind === 'folder') {
    localStorage.setItem('align52.lastProject', view);
    localStorage.setItem('align52.visited.' + view, String(Date.now()));
  }
  ui.view = view;
  if (view !== 'empty' && view !== 'statistics') {
    const pane = L.selectedPane(layout(view));
    if (pane?.active) focusTerminal(pane.active);
  }
  redraw();
}

/** A project name takes the person back to their terminal. Explicit Project actions
 * alone move focus to the plan (“The workspace”). */
function terminalTab(project: string) {
  const l = layout(project);
  const active = L.selectedPane(l)?.active;
  const candidates = [active, active && records.previews.get(active)?.terminal_id, lastTerminal.get(project), ...L.tabs(l)];
  return candidates.find((id): id is string => !!id && id !== L.PROJECT && id !== L.DRAW && !id.startsWith('result:') && !records.previews.has(id) && !!L.paneOf(l, id));
}
export function openPad(target?: string, provided: DrawIntent = cap) {
  const { draft, agent, local, current: from } = provided;
  const folder = (id?: string | null) => id && records.projects.get(id)?.kind === 'folder' && records.projects.get(id)?.open ? id : undefined;
  const project = (provided.face || provided.question ? folder(target) : undefined) ?? folder(ui.view) ?? folder(target) ?? folder(localStorage.getItem('align52.lastProject')) ?? workspaces().find(p=>p.kind==='folder')?.id;
  if (!project) return open({kind:'open-workspace', drawing:{draft,agent,local,current:from}});
  if (ui.sheet) dismiss();
  const intent = { draft, agent, local, current: from, face: provided.face, challengePoint:provided.challengePoint, boardPin: provided.boardPin, question: provided.question };
  const out = ui.drawsOut.has(project);
  if (!drawWindow && (out || ui.out.has(project) || planWindow)) {
    const key = 'align52.draw.' + uuid7();
    localStorage.setItem(key, JSON.stringify({project, intent}));
    const at = 'draw:' + key;
    return void (out || ui.out.has(project) ? call('host.window',{do:'front', project, ...(out ? {tab:'draw'} : {}), at}) :
      call('host.show',{surface:'workspace',at})).catch(fail);
  }
  const route = drawRoute(project);
  const terminal = (from && records.sessions.get(from)?.project_id === project && records.sessions.get(from)?.terminal_id) ||
    (drawWindow ? route.terminal : terminalTab(project));
  if (!route.request || intent.face || intent.question || intent.boardPin) {
    if (provided !== cap) Object.assign(cap, { agent, local });
    if (route.intent.boardPin !== intent.boardPin) void closePad(project, route.intent.boardPin);
    rememberRoute(project, { terminal, intent });
    // The pad takes the sentence when it has none, also when it is open already and reads no more on its own.
    if (draft) void padFor(project, intent.boardPin).load(draft);
  }
  if (!drawWindow) {
    setLayout(project,L.openDraw(layout(project),intent.boardPin ? L.PROJECT : terminal,ui.narrow));
    show(project);
  }
  const face = intent.face;
  if (face?.brief) void sendDrawing(project, face.part, face.brief).catch(fail);
  else if (face) {
    const store = padFor(project);
    void store.load().then(() => {
      if (!store.value || store.error) throw Error(store.error || 'The scratch could not be read.');
      store.change({ ...(route.request && !route.intent.face?.brief ? blankPad('', store.value.version) : store.value), part: face.part });
    }).catch(fail);
  }
  redraw();
}

export function drawingTarget(project: string) {
  const route = drawRoute(project);
  const terminal = drawWindow || route.request || route.intent.question ? route.terminal :
    L.drawNeighbor(layout(project), route.terminal, new Set(records.terminals.keys()));
  const current = terminal ? sessionOf(terminal) : undefined;
  const role = roleAgent('draw');
  const session = current && current.state !== 'ended' && current.agent === role.agent && (current.local_server ?? undefined) === role.local?.local_server ? current : undefined;
  const choice = {agent:role.agent, local:role.local, available:role.available};
  return { terminal, session, choice };
}

export async function sendDrawing(project: string, part: string | undefined, text: string, request = uuid7()) {
  const route = drawRoute(project);
  const { terminal, session, choice } = drawingTarget(project);
  if (!choice.available) throw Error('The drawing agent needs its local model in Settings.');
  rememberRoute(project, { ...route, savedAnswer:undefined, terminal, part, request,
    intent: { ...route.intent, agent: choice.agent, local: choice.local, current: session?.id ?? null },
    before: Object.fromEntries([...records.previews.values()].map(p => [p.id, p.rev])),
  });
  redraw();
  try {
    await call('thought.capture', { id: request, work_at:part ? {at:part,word: 'drawing'} : undefined, text, source: 'generated', strokes: [], project_id: project,
      ...(session ? {session_id: session.id} : {agent: choice.agent, ...choice.local}) });
  } catch (error) {
    if (drawRoute(project).request === request) rememberRoute(project, route);
    redraw();
    throw error;
  }
}
export function showTerminals(project: string) {
  if (ui.out.has(project)) return void call('host.window', { do: 'front', project, at: project }).catch(fail);
  const id = running(project).length || project === LOOSE ? terminalTab(project) : L.paneOf(layout(project), L.PROJECT) ? L.PROJECT : undefined;
  if (id) {
    setLayout(project, L.open(layout(project), id));
    const pane = L.paneOf(layout(project), id);
    // “The workspace”: restore the caret when this pane is drawn, including
    // when its WebKit window is coming back before its next animation frame.
    if (pane && id !== L.PROJECT) page.focus = `.pane[data-pane="${CSS.escape(pane.id)}"] .term:not([hidden]) .xterm-helper-textarea`;
  }
  show(project);
}
export function switchProject(project: string) {
  if (!hasProjectTab(project)) return;
  // The window with the terminals knows which one the person used last.
  if (planWindow || drawWindow) return void call('host.show', { surface: 'workspace', at: project }).catch(fail);
  if (ui.plansOut.has(project)) return void call('host.window', { do: 'front', project, tab: 'project' }).catch(fail);
  const terminal = terminalTab(project);
  if (current()?.projectTab && terminal) {
    setLayout(project, L.open(layout(project), terminal));
    return focusTerminal(terminal);
  }
  setLayout(project, L.open(layout(project), L.PROJECT));
  requestAnimationFrame(() => focus('.tab[data-id="project"]'));
}

// ——— “Same page”: Project beside a terminal ———

/** What Open beside paired: a terminal, the pane it stands in, and the pane at its right that Project took. Made only
 *  by Open beside, never guessed from where panes stand; kept for as long as this window runs. */
type Pairing = { terminal: string; home: string; plan: string };
const pairings = new Map<string, Pairing>();
/** The pairing of a project while it holds: it ends when either pane closes or Project moves, out of its pane or out
 *  into a window of its own. */
function pairing(project: string): Pairing | undefined {
  const p = pairings.get(project);
  if (!p) return;
  const l = layout(project);
  if (!ui.plansOut.has(project) && L.paneOf(l, L.PROJECT)?.id === p.plan && L.paneOf(l, p.terminal)?.id === p.home) return p;
  pairings.delete(project);
}
/** A terminal's agent session while it runs; a shell and an agent that ended have none. */
const agentIn = (terminal: string) => {
  const s = sessionOf(terminal);
  return s && s.state !== 'ended' ? s : undefined;
};
/** The terminal the Project pane is paired with and its agent session, while both panes are open. */
export function besideOf(project: string): { terminal: string; session: string } | undefined {
  const p = pairing(project), s = p && agentIn(p.terminal);
  return p && s ? { terminal: p.terminal, session: s.id } : undefined;
}
/** The session of the terminal the Project pane is paired with, or nothing. */
export const besideSession = (project: string) => besideOf(project)?.session;

/** The part each session last wrote to, as this window saw it on a page. */
const wroteLast = new Map<string, string | null>();
/** What the session in `terminal` put into the plan that this device has not seen, newest part first. */
export function putsOf(project: string, terminal: string): SessionPuts | undefined {
  const s = sessionOf(terminal);
  const puts = planFor(project).page?.puts?.find((p) => p.terminal === terminal || (!!s && p.session === s.id));
  if (!puts?.parts.length) return;
  wroteLast.set(puts.session, puts.parts[0]!.part);
  return puts.parts.some((p) => p.things + p.rules + p.assumptions > 0) ? puts : undefined;
}
/** The part a session last wrote to: the newest of its unseen entries, the part it works in now, or the last one
 *  this window saw it write to. */
function lastPart(project: string, session: string): string | null | undefined {
  const working = Object.entries(planFor(project).page?.working ?? {}).find(([, agents]) => agents?.some((a) => a.session === session))?.[0];
  return working ?? wroteLast.get(session);
}
/** “Craft”: where a terminal's agent is in the plan: the part it writes in now (its session working, its latest write
 *  in that part), else the part it last wrote to, as this window saw it; a part only, never the whole project. */
export function partOf(project: string, terminal: string): { part: string; now: boolean } | undefined {
  const s = agentIn(terminal);
  if (!s) return;
  const now = s.state === 'working' ? Object.entries(planFor(project).page?.working ?? {}).find(([, agents]) => agents?.some((a) => a.session === s.id))?.[0] : undefined;
  if (now) return { part: now, now: true };
  const last = putsOf(project, terminal)?.parts.find((p) => p.part)?.part ?? wroteLast.get(s.id);
  return last ? { part: last, now: false } : undefined;
}
/** Project at what a terminal's agent put there: the newest of its unseen entries, else the part it last wrote to, else
 *  the board. `key` names an entry; `part` the part to open. */
export type BesideAt = { key?: string; part?: string | null };
export function besideAt(project: string, terminal: string | undefined): BesideAt {
  if (!terminal) return {};
  const first = putsOf(project, terminal)?.parts[0];
  // The newest entry in the part, past the part's own key, which a picture shown on the part writes too.
  if (first) return { key: first.keys.find((k) => k !== first.part) ?? first.keys[0], part: first.part };
  const s = agentIn(terminal);
  return { part: s ? lastPart(project, s.id) : undefined };
}
/** Shows `at` in the Project of this page: the part opens, and the camera comes to the entry at reading size. */
export function showBeside(project: string, at: BesideAt) {
  const reader = planFor(project);
  // Going into a part starts with nothing selected there.
  selectBoard(project, []);
  reader.review = at.part ?? undefined;
  reader.boardPoint = undefined;
  // The part opens as its canvas, framed on the entry at reading size (board-view.ts); an entry no canvas draws leaves
  // the part to open as it would, and an entry of the whole project frames it on the project board.
  if (at.key && (scopeOfKey(reader.page, at.key) === (at.part ?? '') || !at.part)) showOnBoard(project, at.key, { reading: true });
  redraw();
}

/** “Open beside” (`open-beside`): the project's one Project tab moves into a pane at the right of the terminal, taking
 *  60 % of its width, and is paired with it while both stand there; if it already stands paired with this terminal,
 *  that pane shows. Project opens at what the terminal's agent put there (`besideAt`). With the plan in its own window,
 *  that window comes forward and shows it. The keyboard stays where the person was. Nothing waits for it. */
export function openBeside(project: string, from?: string) {
  if (!hasProjectTab(project) || planWindow || drawWindow) return;
  const l = layout(project), held = pairing(project);
  const terminal = from ?? held?.terminal ?? terminalTab(project);
  const at = besideAt(project, terminal);
  if (ui.plansOut.has(project))
    return void call('host.window', { do: 'front', project, tab: 'project', at: 'beside:' + JSON.stringify({ project, ...at }), focus: false }).catch(fail);
  if (!terminal || !L.paneOf(l, terminal)) return;
  const inProject = current()?.projectTab;
  if (held?.terminal === terminal) setLayout(project, { ...L.select(l, held.plan, L.PROJECT), selected: inProject ? held.plan : held.home });
  else {
    const next = L.besideTerminal(l, terminal);
    setLayout(project, inProject ? { ...next, selected: L.paneOf(next, L.PROJECT)!.id } : next);
    const now = layout(project), home = L.paneOf(now, terminal), plan = L.paneOf(now, L.PROJECT);
    if (agentIn(terminal) && home && plan) pairings.set(project, { terminal, home: home.id, plan: plan.id });
  }
  showBeside(project, at);
  if (!inProject) focusTerminal(terminal);
}

/** Keyboard to a terminal once it is on screen. */
export function focusTerminal(id: string) {
  requestAnimationFrame(() => {
    const e = engines.get(id);
    // “Before ending a running session”. A tab activation can reach this frame
    // after the person has already moved to Stop, Close or their retry key.
    if (ui.sheet || document.activeElement?.closest('[data-ending]')) return;
    if (current()?.id === id && e?.element.isConnected) focus(e.term.textarea);
    else if (L.selectedPane(layout(ui.view))?.active === id) focus('.pane.focus .tab[aria-selected=true]');
  });
}

/** A new terminal in a workspace: a login shell, or `argv`; in pane `into`, or in a new pane
 *  beside it along `axis`. With `type`, that command is typed into the shell once it is live, so
 *  an agent started this way runs under the shell's observer like one the person typed. */
export function newTerminal(project: string, opts: { into?: string; axis?: 'x' | 'y'; argv?: string[]; title?: string; type?: string; agent?: string } = {}) {
  const id = uuid7();
  ui.starting.set(id, { project: project === LOOSE ? null : project, argv: opts.argv ?? [], ...(opts.title ? { title: opts.title } : {}), ...(opts.agent ? { agent: opts.agent } : {}) });
  if (opts.type) ui.typing.set(id, opts.type);
  const l = layout(project);
  const into = opts.into ?? L.selectedPane(l)?.id;
  setLayout(project, opts.axis && into ? L.split(l, into, opts.axis, id) : L.open(l, id, into));
  ui.view = project;
  focusTerminal(id);
  redraw();
  return id;
}

const attaching = new Set<string>();
/** Opens a tab's stream: a terminal this page starts is started by the same call. One the core will not show in one
 *  more place (`conflict`) says so in its pane, in the core's words, and is not asked for again until the person does. */
export async function attach(id: string, again = false) {
  const e = engine(id);
  if (e.attached || attaching.has(id) || ((ui.full.has(id) || ui.openErrors.has(id)) && !again)) return;
  attaching.add(id);
  const start = ui.starting.get(id);
  try {
    await e.attach(start);
    ui.openErrors.delete(id);
    ui.full.delete(id);
    ui.starting.delete(id);
    const typed = ui.typing.get(id);
    if (typed) {
      ui.typing.delete(id);
      e.type(typed + '\r');
    }
  } catch (err) {
    if (!engines.has(id)) return;
    if (!start && err instanceof CallError && err.code === 'conflict') ui.full.set(id, sentence(err.message));
    else ui.openErrors.set(id, err instanceof Error ? err.message : String(err));
  } finally {
    attaching.delete(id);
  }
  redraw();
}

/** Closing a tab: a terminal closes as `closeTerminal` says. A preview is closed for good: its record goes, and the
 *  keyboard is its terminal's again. */
export function closeTab(project: string, id: string) {
  if (id === L.DRAW || id.startsWith('result:')) {
    if (id === L.DRAW) void closePad(project, drawRoute(project).intent.boardPin);
    setLayout(project,L.close(layout(project),id));
    const next = L.selectedPane(layout(project))?.active;
    if (next) focusTerminal(next);
    return;
  }
  if (id === L.PROJECT) return switchProject(project);
  const shows = records.previews.get(id);
  if (!shows) return void closeTerminal(project, id);
  void call('delete', { c: 'previews', id }).catch(fail);
  records.previews.delete(id);
  setLayout(project, L.close(layout(project), id));
  focusTerminal(shows.terminal_id);
}

const ENDED: Runs = { state: 'ended', what: [], session: null };

/** What runs in a terminal, as the core says when asked: never guessed here. One the page is stopping, or whose row
 *  says it is not running, has ended; one the core cannot answer for runs something it cannot name. */
export async function runsIn(id: string): Promise<Runs> {
  const t = records.terminals.get(id);
  if (!t || t.state !== 'running' || ui.stopping.has(id)) return ENDED;
  try {
    return await call('terminal.runs', { id });
  } catch (e) {
    return e instanceof CallError && e.code === 'gone' ? ENDED : { state: 'unknown', what: [], session: null };
  }
}

type EndRequest =
  | { kind: 'close-tab'; project: string; id: string; runs: Runs }
  | { kind: 'stop'; project: string; id: string; runs?: Runs }
  | { kind: 'close-workspace'; project: string; busy: { id: string; runs: Runs }[] }
  | { kind: 'discard'; project: string; id: string; thought: Thought; runs: Runs };
export interface Countdown {
  request: EndRequest;
  phase: 'countdown' | 'sending' | 'failed';
  reason?: string;
  deadline: number;
  timer: number;
  returnTo: HTMLElement | null;
}
export const countdowns = new Map<string, Countdown>();
const checking = new Set<string>();

export function cancelEnding(key: string, restoreFocus = false) {
  const pending = countdowns.get(key);
  if (!pending) return;
  clearTimeout(pending.timer);
  countdowns.delete(key);
  redraw();
  if (restoreFocus) {
    const active = current()?.id;
    if (pending.request.kind !== 'close-workspace' && active && active !== key) focusTerminal(active);
    else if (pending.returnTo?.isConnected) focus(pending.returnTo);
    else if (pending.request.kind !== 'close-workspace') focusTerminal(key);
  }
}

/** Package 31. The deadline and every retry belong to the original session or project. */
export async function finishEnding(request: EndRequest) {
  const project = request.project;
  const id = request.kind === 'close-workspace' ? project : request.id;
  const previous = countdowns.get(id);
  if (previous?.phase === 'sending') return;
  const returnTo = previous?.returnTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  clearTimeout(previous?.timer);
  countdowns.set(id, { request, phase: 'sending', timer: 0, deadline: 0, returnTo });
  redraw();
  try {
    if (request.kind === 'close-workspace') {
      await finishClose(project, request.busy.length > 0);
      for (const [key, other] of countdowns) {
        if (key !== id && other.request.project === project) cancelEnding(key);
      }
    } else if (request.kind === 'discard') {
      const thought = records.thoughts.get(request.thought.id) ?? request.thought;
      const stopsCopy = resultTerminal(thought)?.id === id;
      if (stopsCopy) await stop(project, id, false);
      await discardChanges(thought, stopsCopy);
    } else {
      await stop(project, id, request.kind === 'close-tab');
    }
    const actedHere = document.activeElement?.closest<HTMLElement>('[data-ending]')?.dataset.ending === id;
    cancelEnding(id);
    if (actedHere && request.kind === 'stop') {
      const active = current()?.id;
      if (active) focusTerminal(active);
      else if (returnTo?.isConnected) focus(returnTo);
    }
  } catch (error) {
    countdowns.set(id, { request, phase: 'failed', reason: error instanceof Error ? error.message : String(error), timer: 0, deadline: 0, returnTo });
    redraw();
  }
}

function beforeEnding(key: string, request: EndRequest) {
  const deadline = Date.now() + 10_000;
  const timer = window.setTimeout(() => finishEnding(request), 10_000);
  const returnTo = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  countdowns.set(key, { request, phase: 'countdown', deadline, timer, returnTo });
  redraw();
}

// “Packages, send-off and results”. Reversing an integrated change acts on the
// project. Only the session still using this task’s working copy can be stopped.
function resultTerminal(t: Thought) {
  if (!t.workdir || t.workdir.changes === 'kept' || t.workdir.changes === 'discarded') return;
  const session = records.sessions.get(t.session_id ?? '');
  const terminal = records.terminals.get(session?.terminal_id ?? '');
  if (terminal?.state === 'running' && session?.state !== 'ended' && session?.thought_id === t.id &&
      sessionOf(terminal.id)?.id === session.id) return terminal;
}

/** “Ending running work”. Discard shares the terminal's Undo deadline when it would stop a process. */
export async function discardResult(t: Thought) {
  const terminal = resultTerminal(t);
  if (!terminal) return discardChanges(t);
  const runs = await runsIn(terminal.id);
  const pending = countdowns.get(terminal.id);
  if (pending?.phase === 'sending' || pending?.request.kind === 'discard') return;
  if (pending) cancelEnding(terminal.id);
  const request: EndRequest = {kind:'discard', id:terminal.id, project:projectOf(terminal.id), thought:t, runs};
  if (runs.state === 'idle' || runs.state === 'ended') return finishEnding(request);
  beforeEnding(terminal.id, request);
}

/** All close keys consult the same process facts, including the cross on a sidebar row. */
export async function closeTerminal(project: string, id: string, kind: 'stop' | 'close-tab' = 'close-tab') {
  const pending = countdowns.get(id);
  if (pending?.phase === 'sending') return;
  if (pending?.request.kind === kind) return finishEnding(pending.request);
  if (pending) cancelEnding(id);
  if (checking.has(id)) return;
  checking.add(id);
  const runs = await runsIn(id).finally(() => checking.delete(id));
  if (runs.state === 'idle') return finishEnding({ kind, project, id, runs });
  if (runs.state === 'ended') return kind === 'close-tab' && closed(project, id);
  beforeEnding(id, { kind, project, id, runs });
}

/** A terminal out of its workspace: its tab, or its row in the background, and its surface. The keyboard goes to the
 *  tab now in front. */
function closed(project: string, id: string) {
  const wasActive = project === ui.view && L.selectedPane(layout(project))?.active === id;
  ui.starting.delete(id);
  ui.typing.delete(id);
  ui.openErrors.delete(id);
  ui.full.delete(id);
  setLayout(project, L.close(layout(project), id));
  engines.get(id)?.dispose();
  engines.delete(id);
  const next = L.selectedPane(layout(project))?.active;
  if (next && wasActive) focusTerminal(next);
}

export function keepInBackground(project: string, id: string) {
  if (countdowns.get(id)?.phase === 'sending') return;
  cancelEnding(id);
  setLayout(project, L.background(layout(project), id));
  engines.get(id)?.detach();
}

/** Ends a terminal's process; its record and history stay. A run's own stop names its thought. */
async function stop(project: string, id: string, close: boolean) {
  const s = sessionOf(id);
  const th = thoughtOf(s);
  if (th && (s?.state === 'working' || s?.state === 'starting') && !s.adopted) {
    await call('thought.stop', { id: th.id });
  } else {
    await call('terminal.stop', { id });
  }
  // Keep the core's last running record from putting a successfully closed tab back.
  if (close) {
    ui.stopping.add(id);
    closed(project, id);
    setTimeout(() => { ui.stopping.delete(id); redraw(); }, 3000);
  }
}

/** A background session back in a tab, with its history; nothing is started. */
export function restore(project: string, id: string) {
  setLayout(project, L.open(layout(project), id));
  show(project);
  focusTerminal(id);
}

/** Shows the terminal named by a session link: its tab is selected or opened. */
export function focusSession(at: string, via = at) {
  const s = records.sessions.get(at);
  const id = s?.terminal_id ?? at;
  if (!records.terminals.has(id)) return false;
  const project = projectOf(id);
  // A workspace that is out shows it in its own window, which is brought forward at it.
  if (ui.out.has(project)) return (void call('host.window', { do: 'front', project, at: via }).catch(fail), true);
  if (ui.only && project !== ui.only) return false;
  setLayout(project, L.open(layout(project), id));
  show(project);
  focusTerminal(id);
  return true;
}

/** A session's details, from the session or its terminal. A terminal with no session, a plain shell, has none. */
export function details(at: string | undefined) {
  const s = records.sessions.get(at ?? '') ?? sessionOf(at ?? '');
  if (s) open({ kind: 'session', id: s.id });
  return !!s;
}

/** A project has one ending decision covering all its processes, including sidebar sessions. */
export async function closeWorkspace(project: string) {
  const pending = countdowns.get(project);
  if (pending) return finishEnding(pending.request);
  if (checking.has(project)) return;
  checking.add(project);
  const all = await Promise.all(running(project).map(async (t) => ({ id: t.id, runs: await runsIn(t.id) })))
    .finally(() => checking.delete(project));
  const busy = all.filter((t) => t.runs.state === 'running' || t.runs.state === 'unknown');
  if (busy.length) return beforeEnding(project, { kind: 'close-workspace', project, busy });
  await finishEnding({ kind: 'close-workspace', project, busy: all.filter(t => t.runs.state === 'idle') });
}

async function finishClose(project: string, stopAll: boolean) {
  await flushProjectPads(project);
  await call('project.close', { id: project, stop: stopAll });
  closeProjectPads(project);
  planFor(project).boardHistories.clear();
  for (const id of [...L.tabs(layout(project)), ...layout(project).background]) {
    ui.starting.delete(id);
    ui.openErrors.delete(id);
    ui.full.delete(id);
    ui.typing.delete(id);
    engines.get(id)?.dispose();
    engines.delete(id);
  }
  if (ui.view === project) show(workspaces().find((p) => p.id !== project)?.id ?? 'empty');
}

/** “The workspace”: an empty folder opens on its plan. Only New terminal starts a shell. */
export async function openWorkspace(folder: string, create = false, drawing?: DrawIntent) {
  try {
    const id = await call('project.add', { id: uuid7(), folder, create });
    if (serves('plan.read')) planFor(id).folderOpened();
    dismiss();
    showTerminals(id);
    if (drawing) openPad(id,drawing);
    if (!serves('plan.read') && !running(id).length) await newTerminal(id);
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}

export async function pickFolder(drawing?: DrawIntent) {
  if (ui.sheet) dismiss();
  const folder = await call('host.pick', { folder: true }).catch(fail);
  return folder ? openWorkspace(folder,false,drawing) : false;
}

export function textSizeBy(id: string, change: 1 | -1 | 0) {
  const project = projectOf(id);
  const l = layout(project);
  // A step is to the next size whose cells differ: sizes between whole pixels of cell width look the same.
  const family = currentLook().fontFamily, at = textSize(id);
  let next = at + change;
  while (change && snap(family, next) === snap(family, at) && next > 6 && next < 40) next += change;
  setLayout(project, L.textSize(l, id, change === 0 ? null : next));
  engines.get(id)?.setSize(textSize(id));
}

export async function copy(id: string) {
  const text = engines.get(id)?.term.getSelection();
  if (text) await call('host.clipboard', { text }).catch(fail);
}

export async function paste(id: string) {
  const text = await call('host.clipboard', {}).catch(fail);
  if (!text) return;
  engines.get(id)?.paste(text);
  focusTerminal(id);
}

export function readSoon(t: Thought | undefined) {
  if (!t || t.read || !ui.active || (t.status !== 'done' && t.status !== 'failed')) return;
  const timer = window.setTimeout(() => {
    if (records.thoughts.get(t.id)?.read === false) void call('thought.read', { id:t.id }).catch(() => {});
  }, 1200);
  return () => window.clearTimeout(timer);
}


/** A workspace goes out into a window of its own, which stands where the content area is, so that its terminals keep
 *  their size (host/src/workspace.rs `pop`). */
export async function popOut(project: string, tab?: 'project' | 'draw') {
  if (planWindow || drawWindow || (ui.only && !tab) || project === LOOSE) return;
  const side = document.querySelector('.side')?.getBoundingClientRect().width ?? 0;
  if (tab==='draw') {
    const route=drawRoute(project);
    if (!route.request) {
      const terminal=L.drawNeighbor(layout(project),route.terminal,new Set(records.terminals.keys()));
      rememberRoute(project, { ...route, terminal, intent: { ...route.intent, agent: cap.agent, local: cap.local } });
    }
    try { await padFor(project,route.intent.boardPin).flush(); } catch (e) { return fail(e); }
  }
  void call('host.window', { do: 'pop', project, tab, w: Math.round(innerWidth - side), h: Math.round(innerHeight) }).catch(fail);
}

/** The host says which workspaces are out, and which came back (`back`). A workspace that went out is let go: its
 *  terminals close their streams and keep their screens, and the page shows another view if it was in this one. One that
 *  came back is shown again, and its terminals resume where they were. */
export function applyOut(out: string[], back?: string | null) {
  const before = ui.out;
  if (planWindow || drawWindow) return;
  ui.plansOut = new Set(out.filter((id) => id.startsWith('plan-')).map((id) => id.slice(5)));
  const wasOut = ui.drawsOut;
  ui.drawsOut = new Set(out.filter(id => id.startsWith('draw-')).map(id => id.slice(5)));
  for (const project of wasOut) if (!ui.drawsOut.has(project) && back === 'draw-'+project) {
    const l = layout(project), previous = L.selectedPane(l);
    const returned = L.openDraw(l,drawRoute(project).terminal,ui.narrow);
    const terminal = drawRoute(project).terminal;
    const pane = terminal && L.paneOf(returned,terminal);
    setLayout(project,pane && terminal ? L.open(returned,terminal) : previous && !ui.narrow ? {...returned, selected:previous.id} : returned);
    if (pane && terminal) focusTerminal(terminal);
  }
  out = out.filter((id) => !id.startsWith('plan-') && !id.startsWith('draw-'));
  ui.out = new Set(out.filter((p) => p !== ui.only));
  reconcile();
  if (ui.only) return redraw();
  for (const project of out) {
    if (before.has(project)) continue;
    for (const id of [...L.tabs(layout(project)), ...layout(project).background]) engines.get(id)?.detach();
    if (ui.view === project) show(workspaces().find((p) => !ui.out.has(p.id))?.id ?? 'empty');
  }
  if (back && before.has(back) && !ui.out.has(back)) show(back);
  redraw();
}
