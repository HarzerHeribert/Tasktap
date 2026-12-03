// “Same page”, 3.3: what the boards of a part's canvas show. The board component (board.tsx) places them; these are
// their faces: a board's name over what it holds, the counted badges of the entries tied to it, an entry opened beside
// its board, a sentence placed as a title, a group's label with the Play key of a flow, and the List's rows.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { BoardItem, CanvasBoard, CanvasKind, LiveMark, PlanAuthor, PlanPage } from '../../../core/proto/protocol.ts';
import { Diagram, type Played } from '../draw/diagram.tsx';
import { Drawing } from '../drawings/index.tsx';
import { AuthorMark, authorName, knownWriter } from './authored.tsx';
import { WriterMark } from './writer-mark.tsx';
import { foretell } from './outcome.tsx';
import { arriving } from './arrivals.ts';
import { entryOf } from './board-pin.tsx';
import { FacePicture } from './picture.tsx';
import { fontOf, roomBeside, wholeWords } from '../craft/index.tsx';
import type { CanvasEntry, EntryKind, GroupLabel } from './part-canvas.ts';
import { proofFact, type ProofState } from './proof-run.ts';
import { Clock, Cut, Dots, Head, Key, Shimmer, Verdict, Well, Word, WorkSign, crossOnce, type Tint } from '../craft/index.tsx';
import { Glyph } from '../ui.tsx';
import { AgentAtWork, LivePlaces, doesWords } from './live-work.tsx';
import { assetPath, readAsset } from './picture-data.ts';

const KIND_NAME: Record<EntryKind, string> = { decision: 'Rule', point: 'Point', assumption: 'Assumption' };
const POINT_NAME = { gap: 'Gap', contradiction: 'Contradiction', assumption: 'Assumption', unclear: 'Unclear' } as const;
export const entryKindName = (e: CanvasEntry) => (e.point ? POINT_NAME[e.point.kind] ?? KIND_NAME.point : KIND_NAME[e.kind]);

/** The glyph of an entry's kind: the tool's own for a decision and a point; an assumption is a decision drawn open. */
export function EntryGlyph({ kind }: { kind: EntryKind }) {
  if (kind === 'assumption')
    return <svg class="entry-glyph-assumed" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4 4 10-10" stroke-dasharray="2.5 3" /></svg>;
  return <Drawing name={kind === 'point' ? 'challenge' : 'decision'} />;
}

/** The entries of one board (or of the part itself) by kind, and what a press on a kind's badge opens: the next entry
 *  of that kind, or none when its only one is open. */
function byKind(entries: CanvasEntry[], opened?: string) {
  return (['decision', 'point', 'assumption'] as const).map((k) => [k, entries.filter((e) => e.kind === k)] as const).filter(([, l]) => l.length).map(([kind, list]) => {
    const current = list.find((e) => e.key === opened);
    const next = current ? list[(list.indexOf(current) + 1) % list.length]! : list[0]!;
    const noun = KIND_NAME[kind].toLowerCase();
    return { kind, list, current, next: current && list.length === 1 ? '' : next.key, label: (on: string) => list.length + ' ' + noun + (list.length === 1 ? '' : 's') + ' on ' + on };
  });
}

/** The counted badges of the entries tied to one board, one per kind: its glyph and its number. */
export function Badges({ entries, open, opened, on }: { entries: CanvasEntry[]; open: (key: string) => void; opened?: string; on: string }) {
  const kinds = byKind(entries, opened);
  if (!kinds.length) return null;
  return (
    <span class="canvas-badges">
      {kinds.map((k) => (
        <button key={k.kind} type="button" class="canvas-badge" data-kind={k.kind} aria-expanded={!!k.current} aria-label={k.label(on)}
          onClick={(e) => { e.stopPropagation(); open(k.next); }}>
          <EntryGlyph kind={k.kind} /><span class="canvas-badge-count">{k.list.length}</span>
        </button>
      ))}
    </span>
  );
}

/** “Craft”: the part's own entries under its sentence, as columns: a quiet word with its glyph over its count, and
 *  what is new since the person last looked beside the count. A column opens what its badge opened. */
const COUNT_WORD: Record<EntryKind, string> = { decision: 'Rules', point: 'Open points', assumption: 'Assumptions' };
/** The quiet line glyph of a kind, in the word's own tone. */
const COUNT_GLYPH: Record<EntryKind, JSX.Element> = {
  decision: <><path d="M2.4 11.6h2.8c1.5 0 2.3-.7 3-2l1.5-2.8c.7-1.3 1.6-2 3-2h.9" /><path d="M11.8 3l1.9 1.8-1.9 1.8" /><path d="M2.4 4.8h2.8c.8 0 1.4.2 1.9.6" /></>,
  point: <><path d="M9.6 3H4.6A1.6 1.6 0 0 0 3 4.6v6.8A1.6 1.6 0 0 0 4.6 13h6.8a1.6 1.6 0 0 0 1.6-1.6V7.6" /><path d="M7.2 9.3l.4-1.9 4.7-4.7 1.5 1.5-4.7 4.7z" /></>,
  assumption: <path d="M3.2 8.4l3.1 3.1 6.5-7" stroke-dasharray="2.2 2.2" />,
};
export function Counts({ entries, open, opened, on, fresh }: { entries: CanvasEntry[]; open: (key: string) => void; opened?: string; on: string; fresh: (key: string) => boolean }) {
  const kinds = byKind(entries, opened);
  if (!kinds.length) return null;
  return (
    <span class="canvas-counts">
      {kinds.map((k) => {
        const new_ = k.list.filter((e) => fresh(e.key)).length;
        return (
          <button key={k.kind} type="button" class="canvas-badge canvas-count" data-kind={k.kind} aria-expanded={!!k.current}
            aria-label={k.label(on) + (new_ ? ', ' + new_ + ' new' : '')} onClick={(e) => { e.stopPropagation(); open(k.next); }}>
            <span class="canvas-count-word"><svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true">{COUNT_GLYPH[k.kind]}</svg>{COUNT_WORD[k.kind]}</span>
            <span class="canvas-count-value"><span class="canvas-badge-count">{k.list.length}</span>{new_ > 0 && <small>{new_ + ' new'}</small>}</span>
          </button>
        );
      })}
    </span>
  );
}

/** “Same page”, a whiteboard that reacts: a sentence an agent changes shows the change for a moment, the old words
 *  struck, then the new ones arriving, and rests. A change by the person, or on opening, shows at once. */
export function ChangeText({ text, words = false }: { text: string; words?: boolean }) {
  const last = useRef(text);
  const [phase, setPhase] = useState<{ was: string; now: boolean }>();
  useLayoutEffect(() => {
    if (last.current === text) return;
    const was = last.current;
    last.current = text;
    if (!arriving()) return setPhase(undefined);
    setPhase({ was, now: false });
    const next = window.setTimeout(() => setPhase({ was, now: true }), 1000);
    const rest = window.setTimeout(() => setPhase(undefined), 1700);
    return () => (clearTimeout(next), clearTimeout(rest));
  }, [text]);
  const split = (t: string) => (words ? t.split(/(\s+)/).map((w, i) => (w.trim() ? <span key={i}>{w}</span> : w)) : t);
  if (phase && !phase.now) return <s class="arrival-was" title={text}>{split(phase.was)}</s>;
  if (phase?.now) return <span class="arrival-now">{split(text)}</span>;
  return <>{split(text)}</>;
}

/** The marks of the agents at work at these places, each agent once. */
function marksAt(live: Map<string, LiveMark[]>, places: string[]) {
  const seen = new Set<string>();
  return places.flatMap((p) => live.get(p) ?? []).filter((m) => {
    const k = m.agent + '\n' + m.terminal;
    return !seen.has(k) && !!seen.add(k);
  });
}

/** “Craft”, a board with its name: the writer's mark carries “new” (lit) and “at work” (the agent's work sign); the
 *  words of work and their clock stand at the right end of the board's own name row, never over the group's heading. */
function BoardWork({ marks, at }: { marks: LiveMark[]; at: string }) {
  const stop = (e: Event) => e.stopPropagation();
  return (
    <span class="live-marks canvas-work" data-live-at={at} onMouseDown={stop} onPointerDown={stop} onDblClick={stop} onClick={stop}>
      <AgentAtWork mark={marks[0]!} />
      {marks.length > 1 && <span class="canvas-work-more">{'+' + (marks.length - 1)}</span>}
    </span>
  );
}

/** A board's name over it: the writer's mark (or the work sign of an agent at work there), the name in two lines at
 *  most, the word “new” while it is new to this device, its badges, and the words of work at the row's right end. The
 *  name stands in a band of fixed height (`NAME_BAND` in board.css) at the band's foot, and below 100 % holds its size
 *  on the screen inside that band (board-view.ts, DETAIL), so no zoom moves a board. A name longer than its lines is
 *  cut after its last whole word that fits (craft/cut.ts), as the zoom, the badges and the words of work leave it room.
 *  `places` are the live places (live-work.tsx) whose work shows on this board. */
/** The mark that says who wrote a board and what goes on there: the writer's own mark, lit while the board is new to this
 *  device, or the work sign of the agent at work there. `size` 14 on a name row, 16 in a head's tile. */
function BoardMark({ author, fresh, marks, size = 14 }: { author?: PlanAuthor | null; fresh: boolean; marks: LiveMark[]; size?: number }) {
  const at = marks[0];
  if (at) return <span class="author-mark" data-working role="img" aria-label={doesWords(at)}><WorkSign agent={at.agent} size={size} /></span>;
  if (!author || !knownWriter(author)) return null;
  return size === 14 ? <AuthorMark author={author} fresh={fresh} />
    : <span class="author-mark" data-new={fresh || undefined} role="img" aria-label={'Written by ' + authorName(author) + (fresh ? ', new since your last visit' : ', seen')}>
      <Glyph agent={author.kind === 'helper' ? 'own' : author.kind === 'agent' ? author.agent : 'unknown'} size={size} /></span>;
}

/** A board's name over it. On a picture (`kind` mock) it shows only where the picture's head steps back (the middle
 *  level), on the top of the picture's surface; `banded`: the picture keeps the band of a name, because a board with a
 *  name stands in its row. */
export function BoardName({ name, author, fresh, kind, places = [], banded = false, children }: {
  name: string; author?: PlanAuthor | null; fresh: boolean; kind?: CanvasKind; places?: string[]; banded?: boolean; children?: ComponentChildren;
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, show] = useState(name);
  const marks = marksAt(useContext(LivePlaces), places);
  const working = marks.map((m) => m.agent + m.terminal).join();
  useLayoutEffect(() => {
    const el = ref.current, row = el?.parentElement;
    if (!el || !row) return;
    let frame = 0;
    const fit = () => {
      const look = getComputedStyle(el), lines = parseInt(look.getPropertyValue('-webkit-line-clamp')) || 2;
      show(wholeWords(name, roomBeside(el, row, row.clientWidth), fontOf(look), lines));
    };
    fit();
    // The room follows the board's width, the zoom's hold and the badges beside the name, on the next frame.
    const room = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    room.observe(row);
    for (const c of row.children) if (c !== el) room.observe(c);
    return () => { room.disconnect(); cancelAnimationFrame(frame); };
  }, [name, working]);
  const at = marks[0];
  return (
    <div class="canvas-board-name" data-kind={kind} data-banded={(kind === 'mock' && banded) || undefined}>
      <div class="canvas-name-row">
        <span class="mark-column"><BoardMark author={author} fresh={fresh} marks={marks} /></span>
        <strong ref={ref} data-name data-full={name}><ChangeText text={shown} /></strong>
        {fresh && <em class="canvas-new">new</em>}
        {children}
        {at && <BoardWork marks={marks} at={places[0] ?? ''} />}
      </div>
    </div>
  );
}

/** “Same page”, readable at every zoom: a mock is shown at its own size, at its own density, up to this cap and with
 *  its proportions. 960 is the widest picture that leaves an opened entry (340 px) room beside it at 100 % in a window
 *  1440 px wide; a picture as tall as the cap is wide shows a phone's screen at a readable width. */
export const MOCK_CAP = { w: 960, h: 960 };
/** A page drawn in HTML has no size of its own: it is shown as a window of the cap's width. */
const PAGE_SIZE = { w: MOCK_CAP.w, h: 600 };
export const capped = (s: { w: number; h: number }) => {
  const k = Math.min(1, MOCK_CAP.w / s.w, MOCK_CAP.h / s.h);
  return { w: Math.round(s.w * k), h: Math.round(s.h * k) };
};
const PICTURE_GLYPH = (
  <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.4" y="3" width="11.2" height="10" rx="1.6" /><circle cx="6" cy="6.6" r="1.1" />
    <path d="M2.8 11.6l3.4-3.2 2.4 2.2 1.8-1.6 2.9 2.6" /></svg>
);
const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
/** A file the service did not find, as against one it found and could not read. */
const gone = (why: string) => /does not exist|no such file|not found/i.test(why);

/** “Craft”, a picture or a mock: one surface. Its head: the picture's sentence as the statement, “Picture” and the day
 *  its file was written in the facts; under it, in the well, the picture whole at its own size up to the cap. A picture
 *  that cannot be read says so in its head (“This picture's file is missing”) with the one key that reads it again, and
 *  its path stands in the well, cut at the letter and whole under the pointer. `bare`: the picture alone, for a List
 *  row's thumbnail. */
function MockFace({ project, rev, file, sentence, bare = false, author, fresh = false, places = [], badges }: {
  project: string; rev: number; file: string; sentence: string; bare?: boolean;
  author?: PlanAuthor | null; fresh?: boolean; places?: string[]; badges?: ComponentChildren;
}) {
  const marks = marksAt(useContext(LivePlaces), places);
  const [own, setOwn] = useState<{ w: number; h: number }>();
  const [read, told] = useState<{ error: string; reload: () => void; written?: number }>();
  const ref = useRef<HTMLDivElement>(null);
  // A page drawn in HTML takes the size of a window; a recording its own once its frames are known.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = () => {
      if (el.querySelector('.face-art[data-format=html]')) setOwn((s) => s ?? PAGE_SIZE);
      const video = el.querySelector('video');
      if (video?.videoWidth) setOwn({ w: video.videoWidth, h: video.videoHeight });
    };
    seen();
    const watch = new MutationObserver(seen);
    watch.observe(el, { childList: true, subtree: true });
    el.addEventListener('loadedmetadata', seen, true);
    return () => (watch.disconnect(), el.removeEventListener('loadedmetadata', seen, true));
  }, [file]);
  const shown = own && capped(own);
  const picture = file && <FacePicture project={project} rev={rev} picture={{ file, sentence }} told={bare ? undefined : told}
    sized={(s) => setOwn((was) => (was && was.w === s.w && was.h === s.h ? was : s))} />;
  const size = shown ? { width: shown.w + 'px', height: shown.h + 'px' } : undefined;
  const own_ = own ? Math.round(own.w) + 'x' + Math.round(own.h) : undefined;
  if (bare) return <div ref={ref} class="canvas-board-frame" data-kind="mock" data-sized={shown ? '' : undefined} data-own={own_} style={size}>{picture}</div>;
  const missing = !!read?.error;
  // The surface is as wide as its picture and the well round it; its head's sentence wraps inside that width.
  return (
    <div class="canvas-board-frame craft-surface" data-kind="mock" data-sized={shown ? '' : undefined} data-own={own_} data-missing={missing || undefined}
      style={shown && !missing ? { '--picture-w': shown.w + 'px' } : undefined}>
      <Head tile={marks.length || knownWriter(author) ? <BoardMark author={author} fresh={fresh} marks={marks} size={16} /> : PICTURE_GLYPH}
        statement={missing ? (gone(read.error) ? 'This picture\u2019s file is missing' : 'This picture could not be read') : sentence}
        facts={<><span>Picture</span>{!missing && read?.written ? <span>{DAY.format(read.written)}</span> : null}</>}
        keys={badges || marks.length || missing ? <span class="canvas-head-end">
          {badges}
          {marks.length > 0 && <BoardWork marks={marks} at={places[0] ?? ''} />}
          {missing && <Key onClick={(e) => { e.stopPropagation(); read.reload(); }}>Read picture again</Key>}
        </span> : undefined} />
      <div class="craft-well canvas-picture-well">
        {missing && <span class="canvas-picture-gone"><span class="canvas-picture-says">{sentence}</span><Cut code text={file} /></span>}
        <div ref={ref} class="canvas-picture" style={size}>{picture}</div>
      </div>
    </div>
  );
}

/** “States against a flow”: states belong to one thing, the part they were written at; their surface begins with it in
 *  quiet words, “The Core is”. */
function subjectOf(page: PlanPage, board: CanvasBoard): string | undefined {
  const first = board.drawing?.nodes.find((n) => n.role !== 'neighbour')?.key;
  const body = page.items.find((i) => i.element.key === first)?.element.body;
  const part = body && 'part' in body ? body.part : undefined;
  const name = page.items.find((i) => i.element.key === part)?.element.name;
  return name ? (/^the\s/i.test(name) ? name : 'The ' + name) + ' is' : undefined;
}

/** Far: a group is one block with its name and its count; a board the person moved out of its group's row is a
 *  block without words. The name may reach past a narrow block over the free room at its right (`room`, in the
 *  plane's pixels), never further. */
export function GroupBlock({ name, count, box, room }: { name?: string; count?: number; box: { x: number; y: number; w: number; h: number }; room: number }) {
  return (
    <>
      <div class="canvas-group-block" data-group={name} aria-hidden="true"
        style={{ left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' }} />
      {name && (
        <div class="canvas-block-label" data-group={name} aria-hidden="true"
          style={{ left: box.x + 'px', top: box.y + 'px', maxWidth: 'calc(' + Math.round(room) + 'px / var(--hold, 1))' }}>
          <strong>{name}</strong><span class="canvas-group-count">{count}</span>
        </div>
      )}
    </>
  );
}

/** What a board holds. `played`: a flow being played or played to its end; `movable`: a diagram's nodes can be dragged and
 *  chosen; `chosen`: the node a pointer from elsewhere brought. */
export function BoardFace({ page, project, board, item, played, chosen, movable = false, run, thumb = false, author, fresh, places, badges }: {
  page: PlanPage; project: string; board: CanvasBoard; item?: BoardItem; played?: Played; chosen?: string; movable?: boolean; run?: (proof: string, command: string) => void;
  /** A List row's thumbnail. */
  thumb?: boolean;
  /** A picture's writer and whether it is new, the live places whose work shows on it, its badges: in its own head. */
  author?: PlanAuthor | null; fresh?: boolean; places?: string[]; badges?: ComponentChildren;
}) {
  const body = item?.pin?.body;
  switch (board.kind) {
    case 'mock': {
      const file = body?.kind === 'picture' ? body.file : board.key.startsWith('picture/') ? board.key.slice('picture/'.length) : '';
      return <MockFace project={project} rev={page.rev} file={file} sentence={board.name} bare={thumb} author={author} fresh={fresh} places={places} badges={badges} />;
    }
    case 'flow':
    case 'states':
    case 'architecture':
    case 'lanes':
    case 'choice': {
      const subject = board.kind === 'states' && !board.refused ? subjectOf(page, board) : undefined;
      return (
        <div class="canvas-board-frame craft-surface" data-kind={board.kind} data-playing={played?.at ? '' : undefined}>
          {subject && <p class="diagram-subject">{subject}</p>}
          <Diagram project={project} board={board} movable={movable} played={board.kind === 'flow' ? played : undefined} chosen={chosen} />
        </div>
      );
    }
    case 'proof': {
      const proof = page.items.find((i) => i.element.key === board.key);
      return <ProofFace proof={proof} run={run} />;
    }
    case 'text': {
      const entry = item && entryOf(item);
      const words = body?.kind === 'note' ? body.words : '';
      return (
        <div class="canvas-board-frame" data-kind="text">
          {entry?.file && <span class="canvas-text-file">{entry.file}</span>}
          <p class="canvas-text-words">{words}</p>
        </div>
      );
    }
  }
}

/** “Proofs”, in the approved manner (“Craft”): a proof's board is one surface. Its head: the tile with the verdict, the
 *  claim, the facts of its last run (“Not run yet”, “Running since 4:13 PM 0:42”, “Passed 9:05 AM 3 min 12 s”,
 *  “Failed, exit 1 9:06 AM 48 s”, “Stopped 4:14 PM”, “Not run since its command changed”) and the one key, which runs it
 *  in a terminal beside the plan, or shows that terminal while it runs; while the pointer or the keyboard is on the key,
 *  the command it runs is marked. Under the head, in the well, the command with the mark of the agent that wrote it,
 *  cut at the letter and whole under the pointer. The board never changes its size when a run starts or ends: the key
 *  is as wide as its widest label, and every state's facts stand on the one line. A run's outcome arrives with one
 *  crossing of the board's light. */
const VERDICT: Record<ProofState, () => ComponentChildren> = {
  none: () => <Verdict is="open" />, changed: () => <Verdict is="open" />, running: () => <Dots label="Running" />,
  passed: () => <Verdict is="passed" />, failed: () => <Verdict is="failed" />, stopped: () => <Verdict is="stopped" />,
};
const TINT: Partial<Record<ProofState, Tint>> = { none: 'quiet', changed: 'quiet', passed: 'passed', failed: 'failed' };
const RUN = 'Run in a terminal', SHOW = 'Show its terminal';
function ProofFace({ proof, run }: { proof?: PlanPage['items'][number]; run?: (proof: string, command: string) => void }) {
  const e = proof?.element;
  const command = e?.body.kind === 'proof' ? e.body.run : '';
  const by = e?.body.kind === 'proof' ? e.body.run_by ?? e.author : undefined;
  const last = proof?.last_run;
  const fact = proofFact(last, command);
  const running = fact.state === 'running';
  const frame = useRef<HTMLDivElement>(null), shown = useRef<string | undefined>(undefined);
  // The outcome's arrival: a new run's end crosses the board once with its light, and then is still.
  useLayoutEffect(() => {
    const id = last?.id ?? '', was = shown.current;
    shown.current = id;
    if (was === undefined || was === id || running) return;
    crossOnce(frame.current?.closest('.board-card'));
  }, [last?.id, running]);
  // While the pointer or the keyboard is on the key, the command it runs is marked.
  const [runs, foretold] = useState(false);
  const writer = by?.kind === 'agent' && knownWriter(by) ? by : undefined;
  const facts = (
    <span class="craft-facts-live" aria-live="polite">
      {running ? <Shimmer>{fact.word}</Shimmer> : <Word tint={TINT[fact.state]}>{fact.word}</Word>}
      {fact.at && <span>{fact.at}</span>}
      {fact.took && <span>{fact.took}</span>}
      {fact.since !== undefined && <Clock since={fact.since} />}
    </span>
  );
  const key = run && e && command && (
    <Key also={[RUN, SHOW]} title={running ? 'Shows the terminal ' + command + ' runs in' : 'Runs ' + command + ' in a new terminal beside the plan'}
      onPointerEnter={() => foretold(true)} onPointerLeave={() => foretold(false)} onFocus={() => foretold(true)} onBlur={() => foretold(false)}
      onClick={(ev) => { ev.stopPropagation(); run(e.key, command); }}>{running ? SHOW : RUN}</Key>
  );
  return (
    <div ref={frame} class="canvas-board-frame craft-surface" data-kind="proof" data-run={fact.state}>
      <Head tile={VERDICT[fact.state]()} statement={e?.text || e?.name} facts={facts} keys={key || undefined} />
      <Well who={writer && <span class="author-mark" role="img" title={'Command written by ' + authorName(writer)} aria-label={'Command written by ' + authorName(writer)}>
        <Glyph agent={writer.agent} size={16} /></span>}>
        <Cut code text={command} marked={runs} />
      </Well>
    </div>
  );
}

/** The glyph of what a group holds, quiet, before its name. */
const KIND_GLYPH: Record<CanvasKind, JSX.Element> = {
  states: <><circle cx="4.4" cy="8" r="2.2" /><circle cx="11.6" cy="8" r="2.2" /><path d="M6.6 8h2.8" /></>,
  flow: <><rect x="1.8" y="2.6" width="5.2" height="4" rx="1.2" /><rect x="9" y="9.4" width="5.2" height="4" rx="1.2" /><path d="M4.4 6.6v3.2c0 .8.4 1.6 1.4 1.6H9" /></>,
  architecture: <><rect x="1.8" y="2.4" width="5" height="4" rx="1.2" /><rect x="1.8" y="9.6" width="5" height="4" rx="1.2" /><rect x="10" y="6" width="4.2" height="4" rx="1.2" /><path d="M6.8 4.4h1.4V8H10M6.8 11.6h1.4V8" /></>,
  proof: <><rect x="2.4" y="2.4" width="11.2" height="11.2" rx="2.4" /><path d="M5.2 8.2l1.9 1.9 3.8-4" /></>,
  mock: <><rect x="2.4" y="3" width="11.2" height="10" rx="1.6" /><circle cx="6" cy="6.6" r="1.1" /><path d="M2.8 11.6l3.4-3.2 2.4 2.2 1.8-1.6 2.9 2.6" /></>,
  text: <><path d="M4 2.4h5l3 3v8.2H4z" /><path d="M9 2.4v3h3M6 8.6h4M6 10.8h3" /></>,
  lanes: <><path d="M2.4 4.6h11.2M2.4 11.4h11.2" /><rect x="3.4" y="6.4" width="4" height="3.2" rx="1" /><rect x="8.6" y="6.4" width="4" height="3.2" rx="1" /></>,
  choice: <><circle cx="3.6" cy="8" r="1.6" /><path d="M5.2 8h2.2l2.6-3.6h2.4M7.4 8l2.6 3.6h2.4" /></>,
};

/** “Craft”, a group heading: a quiet line directly over its boards at their left edge, the glyph of what it holds, its
 *  name and its count, and for a group that holds a flow the key that plays it, right beside the count; no line and no
 *  box of its own. It stands over the names of its first row: as low as their lines leave it room (`--lines`, the
 *  most lines of those names), so that one gap parts it from them. */
export function GroupLabelView({ label, playing, play }: { label: GroupLabel; playing: boolean; play: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(2);
  useLayoutEffect(() => {
    const plane = ref.current?.parentElement;
    if (!plane) return;
    const names = () => label.first.flatMap((k) => {
      const n = plane.querySelector<HTMLElement>(':scope > [data-board-key="' + CSS.escape(k) + '"] .canvas-name-row > strong');
      return n ? [n] : [];
    });
    const count = () => setLines(Math.max(1, ...names().map((n) => Math.round(n.offsetHeight / (parseFloat(getComputedStyle(n).lineHeight) || 18)))));
    let frame = 0;
    count();
    const watch = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(count); });
    for (const n of names()) watch.observe(n);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [label.first.join('\n')]);
  const many = label.flows.length > 1 ? 'flows' : 'flow';
  return (
    <div ref={ref} class="canvas-group-label" data-fits data-group={label.name} data-kind={label.kind} data-bare={label.bare !== undefined || undefined}
      style={{ left: label.x + 'px', top: label.y + 'px', '--lines': lines, ...(label.bare !== undefined ? { '--bare-at': label.bare + 'px' } : {}) }}>
      {label.kind && <svg class="canvas-group-glyph" viewBox="0 0 16 16" aria-hidden="true">{KIND_GLYPH[label.kind]}</svg>}
      <h2>{label.name}</h2>
      <span class="canvas-group-count">{label.count}</span>
      {label.flows.length > 0 && <Key also={['Play the ' + many, 'Playing the ' + many]} aria-pressed={playing} onClick={play}>
        {(playing ? 'Playing the ' : 'Play the ') + many}</Key>}
    </div>
  );
}

// The person's mark, as the window's one writer's mark draws it (writer-mark.tsx).
const PERSON_GLYPH = <WriterMark author={{ kind: 'person' }} label={false} />;
const FILE_GLYPH = (
  <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.4h5l3 3v8.2H4z" /><path d="M9 2.4v3h3M7 8.2 5.8 9.6 7 11M9 8.2l1.2 1.4L9 11" /></svg>
);

/** What an entry stands on, as one state word in its tint: a rule proven by a record or a place in the code, the
 *  person's own rule (their words, or written by them), a rule with no ground, an assumption, which binds no one. */
function standing(entry: CanvasEntry): { word: string; tint?: Tint } | undefined {
  if (entry.kind === 'assumption') return { word: 'Assumption' };
  if (entry.kind !== 'decision') return undefined;
  if (entry.ground?.kind === 'because') return { word: 'Proven', tint: 'passed' };
  if (entry.ground?.kind === 'said' || entry.author?.kind === 'person') return { word: 'Your rule' };
  return { word: 'No ground', tint: 'quiet' };
}

/** A place in the code a rule is proven by (`core/src/serve.rs:20`): its path and its line. */
const PLACE = /^([\w.@+-]+(?:\/[\w.@+-]+)*\.\w+):(\d+)(?:-\d+)?$/;
const lines = new Map<string, Promise<string | undefined>>();
/** The line of code a ground names, read from the project's folder once per visit. */
function useCodeLine(project: string, evidence: string) {
  const place = PLACE.exec(evidence.trim());
  const [line, setLine] = useState<string>();
  useEffect(() => {
    if (!place) return;
    let live = true;
    const key = project + '\n' + place[1];
    let text = lines.get(key);
    if (!text) {
      text = (async () => {
        try {
          const { bytes } = await readAsset(assetPath(project, place[1]!));
          return bytes ? await bytes.text() : undefined;
        } catch { return undefined; }
      })();
      lines.set(key, text);
    }
    void text.then((t) => live && setLine(t?.split('\n')[Number(place[2]) - 1]?.trim() || undefined));
    return () => { live = false; };
  }, [project, evidence]);
  return { place: !!place, line };
}

/** “Craft”: a rule's ground, in its well: the line of code under its path where it is a place in the code, else the
 *  record or proof it names, in its words. */
function GroundWell({ project, evidence }: { project: string; evidence: string }) {
  const { place, line } = useCodeLine(project, evidence);
  if (!place) return <Well who={FILE_GLYPH}><p class="canvas-entry-words">{evidence}</p></Well>;
  return (
    <Well who={FILE_GLYPH}>
      <span class="canvas-entry-code"><Cut code text={evidence} label={'In ' + evidence} />{line && <Cut code text={line} />}</span>
    </Well>
  );
}

/** An entry opened from its badge, lying in the free room beside its board: one surface in the approved manner. Its
 *  head: a tile with what the entry stands on (a tick for a proven rule, the writer's mark, the person's for their own
 *  rule), the sentence whole, and in the facts its state word in its tint (“No ground”, “Proven”, “Your rule”,
 *  “Assumption”), its kind and its writer, and “new”. Under the head, in wells: the point's or the rule's detail, the
 *  person's own words as a quote, or the ground, a place in the code as that line under its path. Its keys stand in
 *  one row, naming their thing and their result: it goes into the person's message as a chip (nothing is sent), shows
 *  as a title, is removed (the one key in red), or, a point, is closed without an answer; while a removing key has the
 *  pointer or the keyboard, the entry shows as about to go. */
export function EntryPanel({ project, entry, at, fresh, close, keys, measured }: {
  project: string; entry: CanvasEntry; at: { x: number; y: number }; fresh: boolean; close: () => void;
  keys: { title: () => void; tell: () => void; takeBack?: () => void; setAside?: () => void };
  measured: (size: { x: number; y: number }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Its size places it beside its board; a line of code read after it opened makes it taller.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let was = '';
    const tell = () => {
      const now = el.offsetWidth + 'x' + el.offsetHeight;
      if (now !== was) { was = now; measured({ x: el.offsetWidth, y: el.offsetHeight }); }
    };
    tell();
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    return () => watch.disconnect();
  }, [entry.key, entry.sentence, entry.detail]);
  // Escape takes one thing at a time: an opened entry first, and only the next Escape reaches the canvas (board.tsx:
  // the selection, then the way out). The key is the entry's exactly while the entry stands: a layout effect takes it in
  // the render that shows the entry and gives it back in the render that removes it. A passive effect would take it a
  // frame late and give it back a frame late, so that a quick Escape would leave the part or be swallowed.
  useLayoutEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [close]);
  const ground = entry.ground;
  const state = standing(entry);
  const writer = knownWriter(entry.author) ? entry.author : undefined;
  const tile = state?.word === 'Proven' ? <Verdict is="passed" />
    : state?.word === 'Your rule' || entry.author?.kind === 'person' ? PERSON_GLYPH
    : writer ? <span class="author-mark" data-new={fresh || undefined}><Glyph agent={writer.kind === 'helper' ? 'own' : writer.kind === 'agent' ? writer.agent : 'unknown'} size={16} /></span>
    : entry.kind === 'point' ? <Verdict is="open" /> : <EntryGlyph kind={entry.kind} />;
  const kind = entryKindName(entry);
  const facts = <>
    {state && <Word tint={state.tint}>{state.word}</Word>}
    {kind !== state?.word && <span>{kind}</span>}
    {writer && <span>{authorName(writer)}</span>}
    {fresh && <Word tint="active">new</Word>}
  </>;
  const leaves = (fn: () => void, title: string, label: string) => (
    <Key data-flat="" data-ends="" data-outcome-key="leaves" title={title} {...foretell(() => [[entry.key, 'leaves']])} onClick={fn}>{label}</Key>
  );
  return (
    <div ref={ref} class="canvas-entry craft-surface" role="group" aria-label={kind + ': ' + entry.sentence} data-entry={entry.key} data-kind={entry.kind} data-stands={state?.word}
      style={{ left: at.x + 'px', top: at.y + 'px' }} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <Head tile={tile} statement={<span class="canvas-entry-sentence"><ChangeText text={entry.sentence} /></span>} facts={facts} />
      {entry.detail && <Well><p class="canvas-entry-detail">{entry.detail}</p></Well>}
      {ground?.kind === 'said' && <Well who={PERSON_GLYPH}><q class="canvas-entry-said">{ground.words}</q></Well>}
      {ground?.kind === 'because' && <GroundWell project={project} evidence={ground.evidence} />}
      <div class="canvas-entry-keys">
        <Key onClick={keys.tell}>Add to my message</Key>
        <Key data-flat="" onClick={keys.title}>Show as title</Key>
        {keys.takeBack && leaves(keys.takeBack, 'Removes “' + entry.sentence + '”', 'Remove this ' + KIND_NAME[entry.kind].toLowerCase())}
        {keys.setAside && leaves(keys.setAside, 'Closes “' + entry.sentence + '” without an answer', 'Close this point unanswered')}
      </div>
    </div>
  );
}

/** A decision, a point or a note standing freely as a large sentence. Selected, it offers “Show as badge”. */
export function TitleFace({ entry, fresh, selected, back }: { entry: CanvasEntry; fresh: boolean; selected: boolean; back: () => void }) {
  return (
    <>
      <span class="canvas-title-kind"><EntryGlyph kind={entry.kind} />{entryKindName(entry)}<AuthorMark author={entry.author} fresh={fresh} />{fresh && <em class="canvas-new">new</em>}</span>
      <span class="canvas-title-sentence"><ChangeText text={entry.sentence} words /></span>
      <span class="canvas-title-held" aria-hidden="true">{entry.sentence}</span>
      {selected && <button type="button" class="canvas-key" onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); back(); }}>Show as badge</button>}
    </>
  );
}

/** Canvas or List, for the inside of a part. */
export function PartViewSwitch({ mode, choose }: { mode: 'canvas' | 'list'; choose: (mode: 'canvas' | 'list') => void }) {
  return (
    <nav class="plan-view-switch part-view-switch" aria-label="Part view">
      {(['canvas', 'list'] as const).map((m) => (
        <button type="button" key={m} aria-pressed={mode === m} onClick={() => choose(m)}>{m === 'canvas' ? 'Canvas' : 'List'}</button>
      ))}
    </nav>
  );
}

/** A board's face shrunk to fit a row's thumbnail; a face that grows (a diagram once fonts load) shrinks again in the
 *  next frame. */
function Thumb({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const face = ref.current!, box = face.parentElement!;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const w = face.offsetWidth, h = face.offsetHeight;
      if (w && h) face.style.setProperty('--thumb', String(Math.min(box.clientWidth / w, box.clientHeight / h)));
    };
    fit();
    const watch = new ResizeObserver(() => { if (!frame) frame = requestAnimationFrame(fit); });
    watch.observe(face);
    return () => (cancelAnimationFrame(frame), watch.disconnect());
  }, []);
  return <span class="part-group-thumb" aria-hidden="true" inert><span ref={ref} class="part-group-thumb-face">{children}</span></span>;
}

/** The List of a part: its canvas's groups as short rows, each with a thumbnail of its board and the counts of what is
 *  tied to it. A row travels to its board on the canvas. */
export function PartGroups({ page, project, groups, boards, entries, docked, open }: {
  page: PlanPage; project: string; groups: string[]; boards: CanvasBoard[]; entries: CanvasEntry[];
  docked: (board: string) => number; open: (key: string) => void;
}) {
  const names = [...groups, ...boards.map((b) => b.group)].filter((g, i, all) => all.indexOf(g) === i);
  return (
    <div class="part-groups" role="group" aria-label="Boards">
      {names.map((name) => {
        const members = boards.filter((b) => b.group === name);
        if (!members.length) return null;
        return (
          <section key={name} class="part-group" data-group={name}>
            <header><h2>{name}</h2><span class="section-count">{members.length}</span></header>
            {members.map((b) => {
              const tied = entries.filter((e) => e.holder === b.key);
              const counts = (['decision', 'point', 'assumption'] as const).map((k) => [k, tied.filter((e) => e.kind === k).length] as const).filter(([, n]) => n);
              const files = docked(b.key);
              const item = page.board?.find((i) => i.key === b.key);
              return (
                <button type="button" key={b.key} class="part-group-row" data-board={b.key} onClick={() => open(b.key)}>
                  <Thumb><BoardFace page={page} project={project} board={b} item={item} thumb /></Thumb>
                  <span class="part-group-name">{b.name}</span>
                  <span class="part-group-counts">
                    {counts.map(([k, n]) => <span key={k} class="part-group-count" data-kind={k} aria-label={n + ' ' + KIND_NAME[k].toLowerCase() + (n === 1 ? '' : 's')}><EntryGlyph kind={k} />{n}</span>)}
                    {files > 0 && <span class="part-group-count" data-kind="text" aria-label={files + (files === 1 ? ' text' : ' texts')}><Drawing name="note" />{files}</span>}
                  </span>
                </button>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
