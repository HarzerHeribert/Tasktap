// “Terminals first”. A visible board follows one activity read. Opening another
// window starts with a snapshot, including workers already in their terminals.
import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LivePage, LiveMark, PlanPage, ProjectView } from '../../../core/proto/protocol.ts';
import { agentName, call, serves } from '../page.ts';
import { Clock, Shimmer, WorkSign } from '../craft/index.tsx';
import { focusSession, planWindow, windowLabel } from './model.ts';
import { BoardThing, type HandMotion } from './board-hand-motion.tsx';
import { worldPosition, type XY } from './part-canvas.ts';
import './live-work.css';
import { boardOf } from './plan-reader.ts';

type Places = Map<string, LiveMark[]>;
const empty: Places = new Map();
export const LivePlaces = createContext<Places>(empty);

function index(page: PlanPage, marks: LiveMark[]): Places {
  const result: Places = new Map();
  const parents = new Map<string, string>();
  const headings = new Map<string, string[]>();
  const keys = new Set<string>();
  const parts = new Set<string>();

  function add(at: string, mark: LiveMark) {
    const group = result.get(at) ?? [];
    if (!group.some(m => m.agent === mark.agent && m.terminal === mark.terminal)) group.push(mark);
    result.set(at, group);
  }

  for (const { element } of page.items) {
    const { key, name, body } = element;
    keys.add(key);
    if (body.kind === 'part') parts.add(key);
    headings.set(name.trim(), [...headings.get(name.trim()) ?? [], key]);
    const parent = 'part' in body ? body.part : 'at' in body ? body.at : body.kind === 'vision' ? 'purpose' : null;
    if (parent) parents.set(key, parent);
    for (const picture of element.pictures) parents.set(picture.file, key);
  }
  for (const item of boardOf(page)) if (item.part) parents.set(item.key, item.part);
  for (const point of page.challenges ?? []) parents.set(point.id, point.at === point.id ? point.part : point.at);

  // Keep a brief refusal legible when the same agent has a longer-running job here.
  const newest = [...marks].sort((a, b) => Number(!!b.refusal) - Number(!!a.refusal) || b.since - a.since);
  for (const mark of newest) {
    const places = keys.has(mark.at) ? [mark.at] : headings.get(mark.at.trim()) ?? [mark.at];
    for (const at of places) {
      const section = mark.word === 'testing' ? 'challenge:' : mark.word === 'building' ? 'code:' : '';
      add(parts.has(at) && section ? section + at : at, mark);
      const seen = new Set<string>();
      let owner: string | undefined = at;
      while (owner && !seen.has(owner)) {
        seen.add(owner);
        add('board:' + owner, mark);
        owner = parents.get(owner);
      }
    }
  }
  return result;
}

export function useLivePlaces(project: string, page?: PlanPage) {
  const [marks, set] = useState<LiveMark[]>([]);
  const ready = serves('project.live') && !!page;
  useEffect(() => {
    let watching = true;
    set([]);
    async function follow() {
      let since: string | null = null;
      while (watching) {
        const snapshot: LivePage = await call('project.live', { project_id: project, since });
        if (!watching) return;
        set(snapshot.marks);
        since = snapshot.version;
      }
    }
    if (ready) void follow().catch(error => {
      if (watching) console.warn('Could not read project activity.', error);
    });
    return () => { watching = false; };
  }, [project, ready]);
  return useMemo(() => page && marks.length ? index(page, marks) : empty, [page, marks]);
}

export function useProjectView(project: string, view: ProjectView, visible: boolean) {
  const ready = serves('project.view') && visible;
  const latest = useRef(view);
  latest.current = view;
  const entries = JSON.stringify(view.entries);
  useEffect(() => {
    if (!ready) return;
    const report = () => {
      void call('project.view', { project_id: project, window: windowLabel, view: latest.current }).catch(() => {});
    };
    report();
    window.addEventListener('focus', report);
    return () => window.removeEventListener('focus', report);
  }, [project, ready, view.stage, view.part, entries]);
  useEffect(() => () => {
    if (ready) void call('project.view', { project_id: project, window: windowLabel, view: null }).catch(() => {});
  }, [project, ready]);
}

export function hint(mark: LiveMark) {
  const since = new Date(mark.since).toLocaleTimeString();
  return agentName(mark.agent) + ' ' + mark.word + ' since ' + since + (mark.refusal ? ' — ' + mark.refusal : '');
}

/** What an agent does at a place, as a statement with the agent as its subject: “Claude Code writes in Core”. */
const VERBS: Record<string, string> = { writing: 'writes', drawing: 'draws', testing: 'tests', building: 'builds', reading: 'reads', checking: 'checks' };
export const doesWords = (mark: LiveMark, name?: string, agent = true) =>
  (agent ? agentName(mark.agent) + ' ' : '') + (VERBS[mark.word] ?? mark.word) + (name ? ' in ' + name : '');

/** “Craft”: the agent at the place it acts, as its work sign (its own mark, its parts lit in turn), the shimmering
 *  statement of what it does there (“Claude Code writes in Core”) and the clock since it began; on the window's one
 *  clock with every other place where work goes on. */
export function AgentAtWork({ mark, name }: { mark: LiveMark; name?: string }) {
  const title = hint(mark);
  const content = <><WorkSign agent={mark.agent} size={14}/><span class="live-words"><Shimmer>{doesWords(mark, name)}</Shimmer></span><Clock since={mark.since}/></>;
  const terminal = mark.terminal;
  if (!terminal) return <span class="live-outside" title={title} aria-label={title}>{content}</span>;
  const show = () => {
    if (planWindow) void call('host.show', { surface: 'workspace', at: terminal }).catch(() => {});
    else focusSession(terminal);
  };
  return <button type="button" title={title} aria-label={title} onClick={show}>{content}</button>;
}

/** “Craft”: where a place's row has no room for the words of work (a part's row in the List's table, a part's group
 *  in the Rules), the first agent's work sign and its verb, after the row's own name. It takes its room from the name,
 *  which the row already cuts, so the row keeps its height and its columns. */
export function LiveSign({ at }: { at: string }) {
  const marks = useContext(LivePlaces).get(at);
  const mark = marks?.[0];
  if (!mark) return null;
  return <span class="live-sign" title={hint(mark)} aria-label={hint(mark)} role="img"><WorkSign agent={mark.agent} size={14}/>
    <span aria-hidden="true"><Shimmer>{doesWords(mark, undefined, false)}</Shimmer></span></span>;
}

/** `refusal`: only a refusal that stands at the place, where the place's own head shows the work (a part's card). */
export function LiveMarks({ at, position, motion, origin = position, name, refusal: only = false }: { at: string; position?: XY; origin?: XY; motion?: HandMotion; name?: string; refusal?: boolean }) {
  const marks = useContext(LivePlaces).get(at);
  const [more, expand] = useState(false);
  if (!marks?.length || (only && !marks.some(m => m.refusal))) return null;
  const item = (mark: LiveMark) => <AgentAtWork key={JSON.stringify([mark.agent, mark.terminal])} mark={mark} name={name}/>;
  const refusal = marks.find(m => m.refusal)?.refusal;
  const content = <div class="live-marks" data-live-at={at} onMouseDown={e => e.stopPropagation()}
    onPointerDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    {!only && <div class="live-agents">
      {marks.slice(0, 3).map(item)}
      {marks.length > 3 && <button type="button" aria-expanded={more} aria-label={marks.slice(3).map(hint).join(', ')}
        onClick={() => expand(!more)}>+{marks.length - 3}</button>}
    </div>}
    {!only && more && marks.length > 3 && <div class="live-more">{marks.slice(3).map(item)}</div>}
    {refusal && <span class="live-refusal" title={refusal}>{refusal}</span>}
  </div>;
  return position ? <BoardThing class="board-live" at={position} origin={origin!} motion={motion} style={worldPosition(position)}>{content}</BoardThing> : content;
}
