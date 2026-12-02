// “Package 28. Record”. Keep days in local time. The cursor belongs to the
// chosen filter so a page of ordinary work cannot hide an older decision. “Realignment”, decision 2: a line that
// kept the previous blocks offers Take back while the pointer or the keyboard is on it.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanPage, ProjectRecord, RecordPage } from '../../../core/proto/protocol.ts';
import { agentName, call, records, redraw } from '../page.ts';
import { DeliveryRings } from './delivery.tsx';
import { spell } from '../keys.ts';
import { planFor, takeBack } from './plan-reader.ts';
import { AuthorMark, TAKE_BACK_KEY, isTakeBackKey } from './authored.tsx';
import { OfferKey } from './board-keys.tsx';
import { nounOfTool } from './change-words.ts';
import { foretell, putBack, sentenceCase, undoLabel } from './outcome.tsx';
import { Failed, Loading } from '../signs/index.tsx';
import { Drawing, tools, type ToolName } from '../drawings/index.tsx';
import { canvasName } from './part-canvas.ts';
import { Fold } from './fold.tsx';
import { carriedEntry } from './board-selection.ts';
import { outcomeWords } from './proof-run.ts';
import { focusSession, planWindow } from './model.ts';
import './project-record.css';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const seconds = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
/** “Proofs”: a run's facts, opened under its line: the command that ran, how it ended, when, who asked, and its terminal. */
function ProofFacts({ line, visit }: { line: ProjectRecord; visit: (line: ProjectRecord) => void }) {
  const run = line.proof!;
  const terminal = records.terminals.get(run.terminal);
  const showTerminal = () => {
    if (planWindow) void call('host.show', { surface: 'workspace', at: run.terminal }).catch(() => {});
    else focusSession(run.terminal);
  };
  const took = run.ended != null ? Math.max(0, Math.round((run.ended - run.started) / 1000)) : undefined;
  return <dl class="record-facts">
    <dt>Command</dt><dd><code>{run.command}</code></dd>
    <dt>Outcome</dt><dd data-state={run.outcome}>{outcomeWords(run)}</dd>
    <dt>Started</dt><dd><time dateTime={new Date(run.started).toISOString()}>{seconds.format(run.started)}</time></dd>
    {run.ended != null && <><dt>Ended</dt><dd><time dateTime={new Date(run.ended).toISOString()}>{seconds.format(run.ended)}</time></dd></>}
    {took != null && <><dt>Took</dt><dd>{took < 60 ? took + ' s' : Math.round(took / 60) + ' min'}</dd></>}
    <dt>Asked by</dt><dd>{speaker(line.who)}</dd>
    <dt>Terminal</dt><dd>{terminal ? <button type="button" class="btn" onClick={showTerminal}>Show the terminal</button> : 'Closed'}</dd>
    <dd class="record-facts-keys"><button type="button" class="btn" onClick={() => visit(line)}>Show on board</button></dd>
  </dl>;
}
const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const actors: Record<string, string> = { you: 'You', helper: 'Helper', outside: 'Outside Tasktap', external: 'External agent' };
// “Readable at every zoom”: a board inside a part that the service names by its key (a picture's file, a flow's or a
// diagram's place) is named as its canvas names it, in quotes like a sentence.
const actionText = (line: ProjectRecord, page?: PlanPage | null) => {
  const board = line.thing === line.place && page ? canvasName(page, line.place)?.name : undefined;
  if (board) return line.action + ' “' + board + '”';
  return ['Decision','Run','Package','Question','Note','Proof'].includes(line.tool) ? line.action + ' “' + line.thing + '”' : line.action + ' ' + line.thing;
};
const otherTools: Record<string, ToolName | 'board'> = { vision:'board', part:'select', board:'board', question:'note', drawing:'pen', run:'package' };
function RecordTool({ name }: { name: string }) {
  const kind = name.toLowerCase();
  const drawing = tools.find(t => t === kind) ?? otherTools[kind] ?? 'board';
  return <Drawing name={drawing}/>;
}
const speaker = (id: string) => actors[id] ?? agentName(id);
/** “Keys that say their outcome”: what taking a line back does, in the key's words, and its way back. A line that
 *  added an entry removes it; one that removed an entry puts it back; a change, or a take-back of one, is undone. */
export function lineOutcome(line: ProjectRecord) {
  const blocks = line.blocks ?? [], noun = nounOfTool(line.tool);
  if (blocks.every(b => b.previous == null)) return { label: 'Remove this ' + noun, said: sentenceCase(noun) + ' removed', back: 'Put back the ' + noun };
  if (blocks.every(b => b.written_digest == null)) return { label: 'Put back this ' + noun, said: sentenceCase(noun) + ' put back', back: 'Remove the ' + noun + ' again' };
  if (line.action === 'took back') return { label: 'Put back the change', said: 'Change put back', back: 'Undo the change again' };
  return { label: undoLabel(speaker(line.who)), said: 'Change undone', back: 'Put back the change' };
}
/** A line in words: who did what to which thing. */
export const recordWords = (line: ProjectRecord) => speaker(line.who) + ' ' + actionText(line);

// “Same page”: where the Rules view sends the person, to the line that grounds a rule. The Record reads on until it has
// that line, opens the run that holds it and stands on it.
const points = new Map<string, string>();
export function openRecordAt(project: string, id: string) {
  points.set(project, id.replace(/^record\//, ''));
  const reader = planFor(project);
  reader.review = 'record';
  reader.boardPoint = undefined;
  redraw();
}

// “Same page”: within a day, consecutive lines of one writer and session with one action are one run. Runs of two or
// more stand as one row that says how many; a single line stays a row.
const nouns: Record<string, string> = { Challenge: 'points', Decision: 'rules', Question: 'questions', Part: 'parts', Flow: 'steps',
  States: 'states', Architecture: 'components', Proof: 'proofs', Assumption: 'assumptions', Group: 'groups', Look: 'looks',
  Package: 'packages', Vision: 'vision lines', Document: 'documents', Registry: 'files', Pen: 'drawings', Agreement: 'agreements' };
type Run = { id: string; lines: ProjectRecord[] };
const FIRST = 3;
export function runsOf(lines: ProjectRecord[]): Run[] {
  const runs: Run[] = [];
  for (const line of lines) {
    const run = runs.at(-1), last = run?.lines.at(-1);
    if (run && last && last.who === line.who && last.session === line.session && last.action === line.action) run.lines.push(line);
    else runs.push({ id: line.id, lines: [line] });
  }
  return runs;
}
const runWords = (run: Run) => {
  const tools = new Set(run.lines.map(l => l.tool));
  const noun = tools.size === 1 ? nouns[[...tools][0]!] ?? 'things' : 'things';
  return speaker(run.lines[0]!.who) + ' ' + run.lines[0]!.action + ' ' + run.lines.length + ' ' + noun;
};

export function ProjectRecordView({ project, name, version, back, visit, historical }: {
  project: string; name: string; version?: string; back: () => void;
  visit: (line: ProjectRecord) => void; historical?: ProjectRecord;
}) {
  const [decisions, filter] = useState(false);
  const [page, setPage] = useState<RecordPage | undefined>();
  const [error, fail] = useState('');
  const [reading, busy] = useState(false);
  const [attempt, retry] = useState(0);
  const generation = useRef(0);
  const [usedFilter, setUsedFilter] = useState(false);
  const [taking, setTaking] = useState('');
  const [refusal, refuse] = useState<{ line: string; words: string }>();
  // Runs the person opened, runs that show every line, and the line the Rules view pointed at.
  const [opened, open] = useState<Set<string>>(() => new Set());
  // Proof runs whose facts stand open.
  const [facts, showFacts] = useState<Set<string>>(() => new Set());
  const [whole, showWhole] = useState<Set<string>>(() => new Set());
  const [point, setPoint] = useState(() => { const id = points.get(project); points.delete(project); return id; });
  // “Many views”: without a pointed line, the Record opens on the newest line that wrote the entry selected in another
  // reading.
  const [place, setPlace] = useState(() => {
    const key = point ? '' : carriedEntry(project);
    return planFor(project).page?.items.some(i => i.element.key === key) || /^(pin|challenge|picture)\//.test(key) ? key : '';
  });
  const [stood, stand] = useState<string>();
  const hops = useRef(0);
  const toggle = (set: Set<string>, id: string, change: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    change(next);
  };
  const takeLineBack = async (line: ProjectRecord) => {
    const page = planFor(project).page;
    if (!page || taking) return;
    setTaking(line.id); refuse(undefined);
    try {
      const receipt = await takeBack(project, line.id), outcome = lineOutcome(line);
      putBack(project, receipt.record, outcome.said, outcome.back);
      retry(n => n + 1);
    }
    catch (e) { refuse({ line: line.id, words: e instanceof Error ? e.message : String(e) }); }
    finally { setTaking(''); }
  };
  async function read(before?: string) {
    const current = ++generation.current;
    busy(true);
    fail('');
    try {
      const result = await call('plan.record', { project_id: project, before, decisions });
      if (current === generation.current)
        setPage(last => before && last ? { lines: [...last.lines, ...result.lines], next: result.next } : result);
    } catch (e) {
      if (current === generation.current) fail(e instanceof Error ? e.message : String(e));
    } finally {
      if (current === generation.current) busy(false);
    }
  }
  useEffect(() => {
    void read();
    return () => { generation.current++; };
  }, [project, version, decisions, attempt]);
  const latest = new Map<string, string>();
  const days = new Map<string, ProjectRecord[]>();
  const today = date.format(Date.now());
  for (const line of page?.lines ?? []) {
    if (decisions && !line.decision) continue;
    if (!latest.has(line.place)) latest.set(line.place, line.id);
    const stamp = date.format(line.when);
    const key = stamp === today ? 'Today' : stamp;
    const group = days.get(key) ?? [];
    group.push(line);
    days.set(key, group);
  }
  // The pointed line: read on until the record holds it, open its run, then stand on it.
  useEffect(() => {
    if ((!point && !place) || !page || reading || error) return;
    const wanted = (l: ProjectRecord) => (point ? l.id === point : l.place === place);
    const day = [...days.values()].flatMap(runsOf).find(run => run.lines.some(wanted));
    if (day) {
      const at = day.lines.findIndex(wanted);
      if (day.lines.length > 1) open(set => new Set(set).add(day.id));
      if (at >= FIRST) showWhole(set => new Set(set).add(day.id));
      stand(day.lines[at]!.id);
      setPoint(undefined);
      setPlace('');
    } else if (page.next && hops.current++ < 40) void read(page.next);
    else { setPoint(undefined); setPlace(''); }
  }, [page, point, place, reading]);
  const scroller = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!stood) return;
    const row = scroller.current?.querySelector<HTMLElement>('[data-line="' + CSS.escape(stood) + '"] .record-row');
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    row.focus({ preventScroll: true });
  }, [stood, opened, whole]);
  // A line inside an opened run leaves the writer's name to the run's row, which states it once; its mark stays, lit
  // while the line is new to this device.
  const row = (line: ProjectRecord, inRun = false) => {
    const who = speaker(line.who);
    const run = line.proof;
    const detail = line.replaces ? 'Replaces “' + line.replaces + '”' : run ? outcomeWords(run) : line.tool;
    const words = who + ' ' + actionText(line, planFor(project).page) + ' at ' + clock.format(line.when) + (detail ? ' ' + detail : '');
    const author = line.who === 'helper' ? {kind:'helper' as const} : line.who === 'you' ? {kind:'person' as const}
      : line.who === 'outside' ? undefined : {kind:'agent' as const,agent:line.who};
    const undoable = !!line.blocks?.length;
    return <div class="record-line" key={line.id} data-line={line.id} data-pointed={stood === line.id || undefined}>
      <button type="button" class="record-row" onClick={() => run ? toggle(facts, line.id, showFacts) : visit(line)} title={words} aria-label={words}
        aria-expanded={run ? facts.has(line.id) : undefined} data-proof={run?.outcome}
        aria-keyshortcuts={undoable ? 'Alt+Meta+Z' : undefined}
        onKeyDown={e => { if (undoable && isTakeBackKey(e)) { e.preventDefault(); void takeLineBack(line); } }}>
        <span class="record-who"><span class="mark-column"><AuthorMark author={author} fresh={!!planFor(project).page?.unseen?.some(w => w.record === line.id)}/></span>{!inRun && <span>{who}</span>}</span>
        <span class="record-action">{actionText(line, planFor(project).page)}</span>
        <time dateTime={new Date(line.when).toISOString()}>at {clock.format(line.when)}</time>
        {detail && <span class="record-tool"><RecordTool name={line.tool}/>{detail}</span>}
        <span class="entry-end">{latest.get(line.place) === line.id && <DeliveryRings page={planFor(project).page} at={line.place}/>}</span>
      </button>
      {undoable && <button type="button" class="btn take-back" disabled={!!taking} title={lineOutcome(line).label + ': ' + actionText(line) + '  ' + spell(TAKE_BACK_KEY)}
        {...foretell(() => [], (key) => [key.closest('.record-line')!])}
        onClick={() => void takeLineBack(line)}>
        <span>{lineOutcome(line).label}</span>{taking === line.id ? <Loading local label="Taking back"/> : <kbd>{spell(TAKE_BACK_KEY)}</kbd>}
      </button>}
      {refusal?.line === line.id && <Failed>{refusal.words}</Failed>}
      {run && <Fold open={facts.has(line.id)}>{fold => <div {...fold} class={fold.class + ' record-proof'}><div class="fold-lines">
        <ProofFacts line={line} visit={visit}/></div></div>}</Fold>}
    </div>;
  };
  const group = (run: Run) => {
    if (run.lines.length === 1) return row(run.lines[0]!);
    const words = runWords(run), newest = run.lines[0]!, shown = opened.has(run.id), every = whole.has(run.id);
    const unseen = planFor(project).page?.unseen;
    const sign = newest.who === 'helper' ? {kind:'helper' as const}
      : newest.who === 'you' || newest.who === 'outside' ? undefined : {kind:'agent' as const,agent:newest.who};
    const lines = every ? run.lines : run.lines.slice(0, FIRST);
    return <div class="record-run" key={run.id} data-run={run.id} data-count={run.lines.length}>
      <div class="record-line record-run-head">
        <button type="button" class="record-row" aria-expanded={shown} onClick={() => toggle(opened, run.id, open)}
          title={words} aria-label={words + ', newest at ' + clock.format(newest.when)}>
          <span class="record-who"><span class="mark-column"><AuthorMark author={sign} fresh={!!unseen?.some(w => run.lines.some(l => l.id === w.record))}/></span><span>{speaker(newest.who)}</span></span>
          <span class="record-action">{words.slice(speaker(newest.who).length + 1)}<span class="record-chevron record-chevron-inline" aria-hidden="true"/></span>
          <span class="record-when"><time dateTime={new Date(newest.when).toISOString()}>at {clock.format(newest.when)}</time><span class="record-chevron" aria-hidden="true"/></span>
        </button>
      </div>
      <Fold open={shown}>{fold => <div {...fold} class={fold.class + ' record-run-lines'} role="group" aria-label={words}><div class="fold-lines">
        {lines.map(l => row(l, true))}
        {!every && run.lines.length > FIRST && <div class="record-line record-more"><button type="button" class="record-row" onClick={() => toggle(whole, run.id, showWhole)}>
          <span class="record-action">{run.lines.length - FIRST} more</span></button></div>}
      </div></div>}</Fold>
    </div>;
  };
  return <section class="project-record" aria-label="Project record" ref={scroller}>
    <header class="part-heading path-heading">
      <h1><button type="button" title={name} onClick={back}>{name}</button><span aria-hidden="true">›</span>Record</h1>
      {!historical && (usedFilter || !!page?.lines.length) && <nav class="plan-view-switch" aria-label="Record filter">
        {['All', 'Rules'].map((label, i) => <button key={label} type="button" aria-pressed={decisions === !!i}
          onClick={() => { if (decisions !== !!i) { setUsedFilter(true); setPage(undefined); filter(!!i); } }}>{label}</button>)}
      </nav>}
      <button class="path-up" onClick={back}><kbd>esc</kbd>Board</button>
    </header>
    {historical ? <div class="record-entry">
      <h2>{speaker(historical.who)} {actionText(historical, planFor(project).page)}</h2>
      <p class="record-tool"><RecordTool name={historical.tool}/>{historical.tool} <time dateTime={new Date(historical.when).toISOString()}>{date.format(historical.when)} {clock.format(historical.when)}</time></p>
      {historical.replaces && <p>Replaces “{historical.replaces}”</p>}
      <button type="button" class="btn" onClick={() => visit(historical)}>Back to record</button>
    </div> : <>
      {error && <Failed>{error} <button type="button" class="btn" onClick={() => retry(n => n + 1)}>Read record again</button></Failed>}
      {reading && !page && <Loading label="Reading project record"/>}
      {[...days].map(([day, lines]) => <section key={day} class="record-day" aria-label={day}>
        <h2>{day}</h2>
        {runsOf(lines).map(group)}
      </section>)}
      {page?.next && <button class="btn record-older" disabled={reading} onClick={() => void read(page.next!)}>Earlier entries{reading && <Loading local label="Reading project record"/>}</button>}
    </>}
    <div class="view-foot"><OfferKey project={project}/></div>
  </section>;
}
