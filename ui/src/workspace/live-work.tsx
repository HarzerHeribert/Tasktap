// “Terminals first”. A visible board follows one activity read. Opening another
// window starts with a snapshot, including workers already in their terminals.
import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LivePage, LiveMark, PlanPage, ProjectView } from '../../../core/proto/protocol.ts';
import { agentName, call, serves } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { focusSession, planWindow, windowLabel } from './model.ts';
import type { XY } from './board-view.ts';
import './live-work.css';
import { boardOf } from './plan-reader.ts';
import { installBreathing } from './live-breath.ts';

installBreathing();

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

function hint(mark: LiveMark) {
  const since = new Date(mark.since).toLocaleTimeString();
  return agentName(mark.agent) + ' ' + mark.word + ' since ' + since + (mark.refusal ? ' — ' + mark.refusal : '');
}

/** “Same page”: the agent's mark at the place it acts, with the activity in words where there is room (“Writing in
 *  Core”); the mark breathes with the place on their one clock, the words stand still. */
function AgentAtWork({ mark, name }: { mark: LiveMark; name?: string }) {
  const title = hint(mark);
  const words = mark.word.charAt(0).toUpperCase() + mark.word.slice(1) + (name ? ' in ' + name : '');
  // The agent's own mark breathes with the place it acts at (arrivals.css); its words stand still and bright.
  const content = <><span class="live-glyph" data-live><Glyph agent={mark.agent} size={14}/></span><span class="live-words">{words}</span></>;
  const terminal = mark.terminal;
  if (!terminal) return <span class="live-outside" title={title} aria-label={title}>{content}</span>;
  const show = () => {
    if (planWindow) void call('host.show', { surface: 'workspace', at: terminal }).catch(() => {});
    else focusSession(terminal);
  };
  return <button type="button" title={title} aria-label={title} onClick={show}>{content}</button>;
}

export function LiveMarks({ at, position, name }: { at: string; position?: XY; name?: string }) {
  const marks = useContext(LivePlaces).get(at);
  const [more, expand] = useState(false);
  if (!marks?.length) return null;
  const item = (mark: LiveMark) => <AgentAtWork key={JSON.stringify([mark.agent, mark.terminal])} mark={mark} name={name}/>;
  const refusal = marks.find(m => m.refusal)?.refusal;
  const content = <div class="live-marks" data-live-at={at} onMouseDown={e => e.stopPropagation()}
    onPointerDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    <div class="live-agents">
      {marks.slice(0, 3).map(item)}
      {marks.length > 3 && <button type="button" aria-expanded={more} aria-label={marks.slice(3).map(hint).join(', ')}
        onClick={() => expand(!more)}>+{marks.length - 3}</button>}
    </div>
    {more && marks.length > 3 && <div class="live-more">{marks.slice(3).map(item)}</div>}
    {refusal && <span class="live-refusal" title={refusal}>{refusal}</span>}
  </div>;
  return position ? <div class="board-live" style={{ left: position.x + 'px', top: position.y + 'px' }}>{content}</div> : content;
}
