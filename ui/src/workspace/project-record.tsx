import type { ComponentChildren } from 'preact';
// “Package 28. Record”. Keep days in local time. The cursor belongs to the
// chosen filter so a page of ordinary work cannot hide an older decision. “Realignment”, decision 2: a line that
// kept the previous blocks offers Take back while the pointer or the keyboard is on it.
// “Craft”: a run is one surface with a head (the writer's mark, what it did, its day, time and part, and the key that
// shows every line) and its lines in a well, each with its kind at the right. While the agent writes there, the head
// says so with its work sign, the shimmering word and the clock, and its lines arrive one by one. A proof's run reads as
// the proof on the canvas: who ran what, how it ended with its times, the command in the well and the one key.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LiveMark, PlanPage, ProjectRecord, RecordPage } from '../../../core/proto/protocol.ts';
import { agentName, call, fail as failed, records, redraw } from '../page.ts';
import { uuid7 } from '../client.ts';
import { Clock, Cut, Head, Key, Shimmer, Surface, Well, WorkSign, Word } from '../craft/index.tsx';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import { LivePlaces, doesWords } from './live-work.tsx';
import { focusTerminal, layout as layoutOf, setLayout } from './model.ts';
import * as L from './layout.ts';
import { PROJECT, paneOf } from './layout.ts';
import { DeliveryRings } from './delivery.tsx';
import { spell } from '../keys.ts';
import { planFor, takeBack } from './plan-reader.ts';
import { TAKE_BACK_KEY, isTakeBackKey } from './authored.tsx';
import { WriterMark } from './writer-mark.tsx';
import { OfferKey } from './board-keys.tsx';
import { agentColor } from '../ui.tsx';
import { actionTint, nounOfTool } from './change-words.ts';
import { foretell, putBack, sentenceCase, undoLabel } from './outcome.tsx';
import { Failed, Loading } from '../signs/index.tsx';
import { Drawing, tools, type ToolName } from '../drawings/index.tsx';
import { showOnBoard } from './board-view.ts';
import { canvasName, scopeOfKey } from './part-canvas.ts';
import { carriedEntry } from './board-selection.ts';
import { PinThumbnail } from './picture.tsx';
import { Fold } from './fold.tsx';
import { outcomeWords, tookWords } from './proof-run.ts';
import { focusSession, planWindow } from './model.ts';
import { partOf } from './project-rules.tsx';
import './project-record.css';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
/** A day as the facts say it: “Today”, “Dec 1”, and the year only when it is another. */
const dayWords = (ms: number, now = Date.now()) => new Date(ms).toDateString() === new Date(now).toDateString() ? 'Today'
  : new Date(ms).getFullYear() === new Date(now).getFullYear() ? shortDay.format(ms) : date.format(ms);
function tileStyle(who: string) {
  return { '--record-writer': agentColor(who === 'helper' ? 'own' : who),
    '--record-fill': who === 'you' ? '13%' : '14%', '--record-ring': who === 'you' ? '28%' : '30%' };
}

/** Paint only the verb. A phrasal verb keeps its particle, a failure keeps its exit code in the facts' tone. */
function Action({ words, action = words }: { words: string; action?: string }) {
  const verb = /^(put back|took back|set aside|[^ ,]+)/i.exec(words)?.[0] ?? '';
  return <><Word tint={actionTint(action) ?? actionTint(verb)}>{verb}</Word>{words.slice(verb.length)}</>;
}

/** The name of the part a place stands in, for a head's facts. */
function partName(page: PlanPage | undefined | null, place: string) {
  if (!page) return undefined;
  const element = page.items.find(i => i.element.key === place)?.element;
  const part = element?.body.kind === 'part' ? element.key : element ? partOf(element, page)
    : page.board?.find(i => i.key === place)?.part ?? page.challenges?.find(p => 'challenge/' + p.id === place || p.id === place)?.part;
  return part ? page.items.find(i => i.element.key === part)?.element.name : undefined;
}
/** The part named by a live mark's place (a key, or a heading as the agent named it). */
function markPart(page: PlanPage | undefined | null, mark: LiveMark) {
  const at = page?.items.find(i => i.element.key === mark.at || i.element.name.trim() === mark.at.trim())?.element.key ?? mark.at;
  return partName(page, at);
}
const actors: Record<string, string> = { you: 'You', helper: 'Helper', outside: 'Outside Align52', external: 'External agent' };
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
export const recordWords = (line: ProjectRecord, page?: PlanPage | null) => speaker(line.who) + ' ' + actionText(line, page);
/** What a line in a run wrote, the run's head saying who and how: the thing alone, a board by its canvas's name. */
const thingText = (line: ProjectRecord, page?: PlanPage | null) => (line.thing === line.place && page ? canvasName(page, line.place)?.name : undefined) ?? line.thing;
function statement(line: ProjectRecord, words: string, subject?: string) {
  const writer = speaker(line.who);
  const at = subject ? words.lastIndexOf(subject) : -1;
  if (at >= 0) return <>{writer} <Action words={words.slice(writer.length + 1, at)} action={line.action}/><span class="record-subject">{subject}</span>{words.slice(at + subject!.length)}</>;
  return <>{writer} <Action words={words.slice(writer.length + 1)} action={line.action}/></>;
}
/** How long before its mark an agent's newest line may stand and still belong to the run it writes now. */
const LATE = 60_000;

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
    // A proof's run is a thing of its own: it never joins the lines around it.
    if (run && last && !line.proof && !last.proof && last.who === line.who && last.session === line.session && last.action === line.action) run.lines.push(line);
    else runs.push({ id: line.id, lines: [line] });
  }
  return runs;
}
const runWords = (run: Run) => {
  const tools = new Set(run.lines.map(l => l.tool));
  const noun = tools.size === 1 ? nouns[[...tools][0]!] ?? 'things' : 'things';
  return speaker(run.lines[0]!.who) + ' ' + run.lines[0]!.action + ' ' + run.lines.length + ' ' + noun;
};

export function ProjectRecordView({ project, path, version, visit, historical }: {
  project: string; path: ComponentChildren; version?: string;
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
  // Runs that show every line, and the line the Rules view pointed at.
  const [whole, showWhole] = useState<Set<string>>(() => new Set());
  const [point, setPoint] = useState(() => { const id = points.get(project); points.delete(project); return id; });
  // “Many views”: without a pointed line, the Record opens on the newest line that wrote the entry selected in another
  // reading.
  const [place, setPlace] = useState(() => {
    const key = point ? '' : carriedEntry(project);
    return planFor(project).page?.items.some(i => i.element.key === key) || /^(pin|challenge|picture)\//.test(key) ? key : '';
  });
  const [stood, stand] = useState<string>();
  // The run the window opened to reach a pointed line: its fold opens at once.
  const travelled = useRef('');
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
      if (at >= FIRST) { travelled.current = day.id; showWhole(set => new Set(set).add(day.id)); }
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
  }, [stood, whole]);
  // Where an agent writes now: its newest run (begun since its mark stood, in the same terminal where both say one)
  // is the run being written; an agent whose first line has not arrived yet stands above the day as a run to come.
  const places = useContext(LivePlaces);
  // Only an agent that writes into the plan has a run being written; a test or a build shows where it runs.
  const marks = [...new Map([...places.values()].flat().filter(m => m.word === 'writing' || m.word === 'drawing')
    .map(m => [m.agent + '\n' + (m.terminal ?? ''), m])).values()];
  const plan = planFor(project).page;
  const allRuns = [...days.values()].flatMap(runsOf);
  const writing = new Map<string, LiveMark>();
  const coming: LiveMark[] = [];
  for (const mark of marks) {
    const run = allRuns.find(r => r.lines[0]!.who === mark.agent && !r.lines[0]!.proof);
    const newest = run?.lines[0];
    if (run && newest && newest.when >= mark.since - LATE && (!mark.terminal || !newest.terminal || mark.terminal === newest.terminal)) writing.set(run.id, mark);
    else if (!decisions && !historical) coming.push(mark);
  }
  // A line that arrives settles into its well, one by one: opacity and a few pixels, nothing else moves.
  const seen = useRef<Set<string> | null>(null);
  useLayoutEffect(() => {
    const root = scroller.current;
    if (!root || !page) return;
    const lines = [...root.querySelectorAll<HTMLElement>('.record-lines > [data-line]')];
    const known = seen.current;
    seen.current = new Set(lines.map(l => l.dataset.line!));
    if (!known || !motionAllowed()) return;
    lines.filter(l => !known.has(l.dataset.line!)).forEach((l, n) => l.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
      { duration: duration('--draw-settle'), delay: n * duration('--draw-settle') / 2, easing: token('--draw-ease'), fill: 'backwards' }));
  });

  const isNew = (line: ProjectRecord) => !!plan?.unseen?.some(w => w.record === line.id);
  /** The key that takes a line back, shown while the pointer or the keyboard is on its line. */
  const takeKey = (line: ProjectRecord) => <button type="button" class="btn take-back" disabled={!!taking} title={lineOutcome(line).label + ': ' + actionText(line) + '  ' + spell(TAKE_BACK_KEY)}
    {...foretell(() => [], (key) => [key.closest('.record-line, .record-single')!])}
    onClick={(e) => { e.stopPropagation(); void takeLineBack(line); }}>
    <span>{lineOutcome(line).label}</span>{taking === line.id ? <Loading local label="Taking back"/> : <kbd>{spell(TAKE_BACK_KEY)}</kbd>}
  </button>;
  const takes = (line: ProjectRecord) => (e: KeyboardEvent) => { if (line.blocks?.length && isTakeBackKey(e)) { e.preventDefault(); void takeLineBack(line); } };
  const canvasTarget = (line: ProjectRecord) => plan && (plan.board?.some(i => i.key === line.place) || scopeOfKey(plan, line.place));
  const follow = (line: ProjectRecord) => canvasTarget(line) ? showOnBoard(project, line.place) : visit(line);
  // Only the latest entry for a pin can show its current file.
  const thumbnail = (line: ProjectRecord) => {
    if (!line.place.startsWith('pin/') || latest.get(line.place) !== line.id) return null;
    const item = plan?.board?.find(i => i.key === line.place);
    return plan && item ? <PinThumbnail page={plan} item={item}/> : null;
  };
  /** One line in a run's well: its kind's glyph, what it wrote, its kind at the right. */
  const lineOf = (line: ProjectRecord) => {
    const what = thingText(line, plan);
    const words = speaker(line.who) + ' ' + actionText(line, plan) + ' at ' + clock.format(line.when) + ' ' + line.tool;
    return <div class="record-line" key={line.id} data-line={line.id} data-pointed={stood === line.id || undefined} data-new={isNew(line) || undefined}>
      <button type="button" class="record-row" role={canvasTarget(line) ? 'link' : undefined} onClick={() => follow(line)} title={words} aria-label={words}
        aria-keyshortcuts={line.blocks?.length ? 'Alt+Meta+Z' : undefined} onKeyDown={takes(line)}>
        <span class="record-kind" aria-hidden="true"><RecordTool name={line.tool}/></span>
        <span class="record-action"><span class={canvasTarget(line) ? 'record-subject' : undefined}>{what}</span>{line.replaces && <span class="record-replaces">Replaces “{line.replaces}”</span>}</span>
        <span class="record-tool">{thumbnail(line)}{line.tool}</span>
        <span class="entry-end">{latest.get(line.place) === line.id && <DeliveryRings page={plan} at={line.place}/>}</span>
      </button>
      {!!line.blocks?.length && takeKey(line)}
      {refusal?.line === line.id && <Failed>{refusal.words}</Failed>}
    </div>;
  };
  /** The tile of a run that is nobody's work now: its writer's mark, lit while the run holds a line new to this device. */
  const writerTile = (who: string, fresh: boolean) => <span class="record-writer" data-new={fresh || undefined} title={speaker(who)}><WriterMark who={who} fresh={fresh} label={false}/></span>;
  const workHead = (mark: LiveMark) => <Head tile={<WorkSign agent={mark.agent}/>} statement={doesWords(mark, markPart(plan, mark))}
    facts={<><Shimmer>{mark.word === 'drawing' ? 'Drawing' : 'Writing'}</Shimmer><span>since {clock.format(mark.since)}</span><Clock since={mark.since}/></>}/>;
  /** A proof's run, as the proof on the canvas: who ran what, how it ended and when, the one key, the command in the well. */
  const proofRun = (line: ProjectRecord) => {
    const run = line.proof!, running = run.outcome === 'running';
    const proof = plan?.items.find(i => i.element.key === line.place)?.element;
    const command = proof?.body.kind === 'proof' ? proof.body.run : undefined;
    const terminal = records.terminals.get(run.terminal);
    const ended = run.ended ?? line.when;
    const words = speaker(line.who) + ' ran “' + line.thing + '”';
    const showTerminal = () => {
      if (planWindow) void call('host.show', { surface: 'workspace', at: run.terminal }).catch(() => {});
      else focusSession(run.terminal);
    };
    const again = async () => {
      if (!command) return;
      try {
        const id = uuid7();
        const runs: string = await call('plan.prove', { project_id: project, proof: line.place, terminal: id, seen: command });
        if (runs !== id) return void focusSession(runs);
        const l = layoutOf(project), into = paneOf(l, PROJECT)?.id;
        setLayout(project, into ? L.split(l, into, 'x', id) : L.open(l, id));
        focusTerminal(id);
      } catch (e) { failed(e); } finally { redraw(); }
    };
    const key = running ? (terminal ? 'Show its terminal' : undefined) : command ? 'Run again' : undefined;
    return <Surface key={line.id} class="record-proof-run" style={tileStyle(line.who)} live={running} data-line={line.id} data-proof={run.outcome} data-pointed={stood === line.id || undefined}>
      <Head tile={writerTile(line.who, isNew(line))}
        statement={<button type="button" class="record-row" role={canvasTarget(line) ? 'link' : undefined} title={'Show “' + line.thing + '” on the board'} aria-label={words} onClick={() => follow(line)}>{speaker(line.who)} ran “<span class={canvasTarget(line) ? 'record-subject' : undefined}>{line.thing}</span>”</button>}
        facts={running ? <><Shimmer>Running</Shimmer><span>since {clock.format(run.started)}</span><Clock since={run.started}/></>
          : <><span><Action words={outcomeWords(run)}/></span><span>{dayWords(ended)}</span><span><time dateTime={new Date(ended).toISOString()}>{clock.format(ended)}</time></span>
            {(run.outcome === 'passed' || run.outcome === 'failed') && run.ended != null && <span>{tookWords(run.ended - run.started)}</span>}</>}
        keys={key && <Key also={['Run again', 'Show its terminal']} onClick={running ? showTerminal : () => void again()}>{key}</Key>}/>
      <Well who={<WriterMark who={line.who} label={false}/>}><Cut code text={run.command}/></Well>
    </Surface>;
  };
  /** A run: one surface, its head saying who did what and where, its lines in the well. A single line is its head. */
  const group = (run: Run) => {
    const newest = run.lines[0]!;
    if (newest.proof) return proofRun(newest);
    const mark = writing.get(run.id);
    const fresh = run.lines.some(isNew);
    const facts = <><span>{dayWords(newest.when)}</span><span><time dateTime={new Date(newest.when).toISOString()}>{clock.format(newest.when)}</time></span>
      {partName(plan, newest.place) && <span>{partName(plan, newest.place)}</span>}</>;
    if (run.lines.length === 1 && !mark) {
      const words = recordWords(newest, plan);
      const said = words + ' at ' + clock.format(newest.when) + ' ' + (newest.replaces ? 'Replaces “' + newest.replaces + '”' : newest.tool);
      return <Surface key={run.id} class="record-run record-single" style={tileStyle(newest.who)} data-run={run.id} data-count={1} data-line={newest.id} data-pointed={stood === newest.id || undefined} data-new={fresh || undefined}>
        <Head tile={writerTile(newest.who, fresh)} statement={<><button type="button" class="record-row" role={canvasTarget(newest) ? 'link' : undefined} title={said} aria-label={said}
          aria-keyshortcuts={newest.blocks?.length ? 'Alt+Meta+Z' : undefined} onKeyDown={takes(newest)} onClick={() => follow(newest)}>{statement(newest, words, canvasTarget(newest) ? thingText(newest, plan) : undefined)}</button>
          {newest.replaces && <span class="record-replaces">Replaces “{newest.replaces}”</span>}</>}
          facts={<>{facts}{thumbnail(newest)}<span>{newest.tool}</span></>}
          keys={<span class="record-end">{!!newest.blocks?.length && takeKey(newest)}{latest.get(newest.place) === newest.id && <span class="entry-end"><DeliveryRings page={plan} at={newest.place}/></span>}</span>}/>
        {refusal?.line === newest.id && <Failed>{refusal.words}</Failed>}
      </Surface>;
    }
    const words = runWords(run), every = whole.has(run.id), n = run.lines.length;
    const rest = run.lines.slice(FIRST);
    const all = 'Show all ' + n, fewer = 'Show the newest ' + FIRST;
    return <Surface key={run.id} class="record-run" style={tileStyle(newest.who)} live={!!mark} data-run={run.id} data-count={n} data-live={mark ? '' : undefined} data-new={fresh || undefined}>
      {mark ? workHead(mark) : <Head tile={writerTile(newest.who, fresh)} statement={statement(newest, words, canvasTarget(newest) ? thingText(newest, plan) : undefined)} facts={facts}
        keys={n > FIRST && <Key also={[all, fewer]} aria-expanded={every} onClick={() => toggle(whole, run.id, showWhole)}>{every ? fewer : all}</Key>}/>}
      <Well><div class="record-lines" role="group" aria-label={words}>{run.lines.slice(0, FIRST).map(lineOf)}
        {rest.length > 0 && <Fold open={every} still={travelled.current === run.id}>{fold => <div {...fold} class={fold.class + ' record-more-lines'}>
          <div class="fold-lines">{rest.map(lineOf)}</div></div>}</Fold>}</div></Well>
    </Surface>;
  };
  return <section class="project-record" aria-label="Project record" ref={scroller}>
    <header class="stage-head path-heading">
      {path}
      {!historical && (usedFilter || !!page?.lines.length) && <nav class="plan-view-switch" aria-label="Record filter">
        {['All', 'Rules'].map((label, i) => <button key={label} type="button" aria-pressed={decisions === !!i}
          onClick={() => { if (decisions !== !!i) { setUsedFilter(true); setPage(undefined); filter(!!i); } }}>{label}</button>)}
      </nav>}
    </header>
    <div class="view-body">
      {historical ? <div class="record-entry">
        <h2>{statement(historical, recordWords(historical, planFor(project).page))}</h2>
        <p class="record-tool"><RecordTool name={historical.tool}/>{thumbnail(historical)}{historical.tool} <time dateTime={new Date(historical.when).toISOString()}>{date.format(historical.when)} {clock.format(historical.when)}</time></p>
        {historical.replaces && <p>Replaces “{historical.replaces}”</p>}
        <button type="button" class="btn" onClick={() => visit(historical)}>Back to record</button>
      </div> : <div class="record-runs">
        {error && <Failed>{error} <button type="button" class="btn" onClick={() => retry(n => n + 1)}>Read record again</button></Failed>}
        {reading && !page && <Loading label="Reading project record"/>}
        {coming.map(mark => <Surface key={'coming\n' + mark.agent + '\n' + (mark.terminal ?? '')} class="record-run record-coming" style={tileStyle(mark.agent)} live data-live="">{workHead(mark)}</Surface>)}
        {[...days].map(([day, lines]) => <section key={day} class="record-day" aria-label={day}>
          <h2 class="sr">{day}</h2>
          {runsOf(lines).map(group)}
        </section>)}
        {page?.next && <button class="btn record-older" disabled={reading} onClick={() => void read(page.next!)}>Earlier entries{reading && <Loading local label="Reading project record"/>}</button>}
      </div>}
      <div class="view-foot"><OfferKey project={project}/></div>
    </div>
  </section>;
}
