// “Same page”, 3.3: what the boards of a part's canvas show. The board component (board.tsx) places them; these are
// their faces: a board's name over what it holds, the counted badges of the entries tied to it, an entry opened beside
// its board, a sentence placed as a title, a group's label with the Play key of a flow, and the List's rows.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { BoardItem, CanvasBoard, PlanAuthor, PlanPage } from '../../../core/proto/protocol.ts';
import { Diagram, type Played } from '../draw/diagram.tsx';
import { Drawing } from '../drawings/index.tsx';
import { AuthorMark, authorName, knownWriter } from './authored.tsx';
import { foretell } from './outcome.tsx';
import { arriving } from './arrivals.ts';
import { entryOf } from './board-pin.tsx';
import { FacePicture } from './picture.tsx';
import { fontOf, roomBeside, wholeWords } from './name-cut.ts';
import type { CanvasEntry, EntryKind, GroupLabel } from './part-canvas.ts';
import { proofFact } from './proof-run.ts';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import { Glyph } from '../ui.tsx';
import { agentName } from '../page.ts';

const KIND_NAME: Record<EntryKind, string> = { decision: 'Rule', point: 'Point', assumption: 'Assumption' };
const POINT_NAME = { gap: 'Gap', contradiction: 'Contradiction', assumption: 'Assumption', unclear: 'Unclear' } as const;
export const entryKindName = (e: CanvasEntry) => (e.point ? POINT_NAME[e.point.kind] ?? KIND_NAME.point : KIND_NAME[e.kind]);

/** The glyph of an entry's kind: the tool's own for a decision and a point; an assumption is a decision drawn open. */
export function EntryGlyph({ kind }: { kind: EntryKind }) {
  if (kind === 'assumption')
    return <svg class="entry-glyph-assumed" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4 4 10-10" stroke-dasharray="2.5 3" /></svg>;
  return <Drawing name={kind === 'point' ? 'challenge' : 'decision'} />;
}

/** The counted badges of the entries tied to one board (or to the part's caption), one per kind. */
export function Badges({ entries, open, opened, on }: { entries: CanvasEntry[]; open: (key: string) => void; opened?: string; on: string }) {
  const kinds = (['decision', 'point', 'assumption'] as const).map((k) => [k, entries.filter((e) => e.kind === k)] as const).filter(([, l]) => l.length);
  if (!kinds.length) return null;
  return (
    <span class="canvas-badges">
      {kinds.map(([kind, list]) => {
        const current = list.find((e) => e.key === opened);
        const next = current ? list[(list.indexOf(current) + 1) % list.length]! : list[0]!;
        const noun = KIND_NAME[kind].toLowerCase();
        return (
          <button key={kind} type="button" class="canvas-badge" data-kind={kind} aria-expanded={!!current}
            aria-label={list.length + ' ' + noun + (list.length === 1 ? '' : 's') + ' on ' + on}
            onClick={(e) => { e.stopPropagation(); open(current && list.length === 1 ? '' : next.key); }}>
            <EntryGlyph kind={kind} /><span class="canvas-badge-count">{list.length}</span>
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

/** A board's name over it: the writer's mark, the name in two lines at most, the word “new” while it is new to this
 *  device, its badges. The name stands in a band of fixed height (`NAME_BAND` in board.css) at the band's foot, and
 *  below 100 % holds its size on the screen inside that band (board-view.ts, DETAIL), so no zoom moves a board. A name
 *  longer than its lines is cut after its last whole word that fits (name-cut.ts), as the zoom and the badges leave it
 *  room. */
export function BoardName({ name, author, fresh, children }: { name: string; author?: PlanAuthor | null; fresh: boolean; children?: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, show] = useState(name);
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
  }, [name]);
  return (
    <div class="canvas-board-name">
      <div class="canvas-name-row">
        <span class="mark-column">{author && <AuthorMark author={author} fresh={fresh} />}</span>
        <strong ref={ref} data-name data-full={name}><ChangeText text={shown} /></strong>
        {fresh && <em class="canvas-new">new</em>}
        {children}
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
/** A mock is its picture: whole, at its own size up to the cap, one hairline round it. */
function MockFace({ project, rev, file, sentence }: { project: string; rev: number; file: string; sentence: string }) {
  const [own, setOwn] = useState<{ w: number; h: number }>();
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
  return (
    <div ref={ref} class="canvas-board-frame" data-kind="mock" data-sized={shown ? '' : undefined}
      data-own={own ? Math.round(own.w) + 'x' + Math.round(own.h) : undefined}
      style={shown ? { width: shown.w + 'px', height: shown.h + 'px' } : undefined}>
      {file && <FacePicture project={project} rev={rev} picture={{ file, sentence }} sized={(s) => setOwn((was) => (was && was.w === s.w && was.h === s.h ? was : s))} />}
    </div>
  );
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
export function BoardFace({ page, project, board, item, played, chosen, movable = false, run }: {
  page: PlanPage; project: string; board: CanvasBoard; item?: BoardItem; played?: Played; chosen?: string; movable?: boolean; run?: (proof: string, command: string) => void;
  /** A List row's thumbnail. */
  thumb?: boolean;
}) {
  const body = item?.pin?.body;
  switch (board.kind) {
    case 'mock': {
      const file = body?.kind === 'picture' ? body.file : board.key.startsWith('picture/') ? board.key.slice('picture/'.length) : '';
      return <MockFace project={project} rev={page.rev} file={file} sentence={board.name} />;
    }
    case 'flow':
    case 'states':
    case 'architecture':
    case 'lanes':
    case 'choice':
      return (
        <div class="canvas-board-frame" data-kind={board.kind} data-playing={played?.at ? '' : undefined}>
          <Diagram project={project} board={board} movable={movable} played={board.kind === 'flow' ? played : undefined} chosen={chosen} />
        </div>
      );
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

/** “Proofs”: a proof's board. Its sentence; its command, with the mark of the agent that wrote it, and the key that runs
 *  it in a terminal beside the plan (while the pointer or the keyboard is on the key, the command it runs is marked);
 *  under them the fact of its last run, a still word with its time and the mark of the agent that asked for it. The
 *  fact's row stands whether or not the proof has run, so that nothing moves when a run starts or its outcome arrives;
 *  the outcome arrives as one of the round's arrivals and then is still. */
function ProofFace({ proof, run }: { proof?: PlanPage['items'][number]; run?: (proof: string, command: string) => void }) {
  const e = proof?.element;
  const command = e?.body.kind === 'proof' ? e.body.run : '';
  const by = e?.body.kind === 'proof' ? e.body.run_by ?? e.author : undefined;
  const last = proof?.last_run;
  const fact = proofFact(last, command);
  const asked = last?.who && last.who !== 'you' && last.who !== 'outside' ? last.who : undefined;
  const word = useRef<HTMLSpanElement>(null), shown = useRef<string | undefined>(undefined);
  // The outcome's arrival: a new run's line (running, then its end) arrives where the last one stood, and then is still.
  useLayoutEffect(() => {
    const id = last?.id ?? '', was = shown.current;
    shown.current = id;
    const el = word.current;
    if (was === undefined || was === id || !el) return;
    if (motionAllowed()) el.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: duration('--t-row'), easing: token('--ease') });
    else {
      el.setAttribute('data-arrived', '');
      window.setTimeout(() => el.removeAttribute('data-arrived'), duration('--draw-still'));
    }
  }, [last?.id]);
  // While the pointer or the keyboard is on the key, the command it runs is marked.
  const [runs, foretold] = useState(false);
  const writer = by?.kind === 'agent' && knownWriter(by) ? by : undefined;
  return (
    <div class="canvas-board-frame" data-kind="proof" data-run={fact?.state}>
      {e?.text && <p class="canvas-proof-sentence">{e.text}</p>}
      <div class="canvas-proof-run">
        <span class="mark-column">{writer && <span class="author-mark" role="img" title={'Command written by ' + authorName(writer)} aria-label={'Command written by ' + authorName(writer)}>
          <Glyph agent={writer.agent} size={14} /></span>}</span>
        <code data-runs={runs || undefined}>{command}</code>
        {run && e && command && <button type="button" class="canvas-key"
          title={fact?.state === 'running' ? 'Shows the terminal ' + command + ' runs in' : 'Runs ' + command + ' in a new terminal beside the plan'}
          onPointerEnter={() => foretold(true)} onPointerLeave={() => foretold(false)} onFocus={() => foretold(true)} onBlur={() => foretold(false)}
          onClick={(ev) => { ev.stopPropagation(); run(e.key, command); }}>Run in a terminal</button>}
      </div>
      <p class="canvas-proof-fact" aria-live="polite">
        <span class="mark-column">{asked && <span class="author-mark" role="img" title={'Run by ' + agentName(asked)} aria-label={'Run by ' + agentName(asked)}>
          <Glyph agent={asked} size={14} /></span>}</span>
        {fact && <span ref={word} key={last?.id} class="canvas-proof-word" data-state={fact.state}>{fact.words}{fact.time && <time>{' ' + fact.time}</time>}</span>}
      </p>
    </div>
  );
}

/** A group's label: its name, its count and, for a group that holds a flow, the Play key that lights each step in
 *  turn. */
export function GroupLabelView({ label, playing, play }: { label: GroupLabel; playing: boolean; play: () => void }) {
  return (
    <div class="canvas-group-label" data-fits data-group={label.name} style={{ left: label.x + 'px', top: label.y + 'px' }}>
      <h2>{label.name}</h2>
      <span class="canvas-group-count">{label.count}</span>
      {label.flows.length > 0 && <button type="button" class="canvas-key" aria-pressed={playing} onClick={play}>
        {(playing ? 'Playing the ' : 'Play the ') + (label.flows.length > 1 ? 'flows' : 'flow')}</button>}
    </div>
  );
}

/** An entry opened from its badge, lying in the free room beside its board. Its keys name their thing and their result:
 *  it shows as a title, goes into the person's message as a chip (nothing is sent), is removed, or, a point, is closed
 *  without an answer; while a removing key has the pointer or the keyboard, the entry shows as about to go. */
export function EntryPanel({ entry, at, fresh, close, keys, measured }: {
  entry: CanvasEntry; at: { x: number; y: number }; fresh: boolean; close: () => void;
  keys: { title: () => void; tell: () => void; takeBack?: () => void; setAside?: () => void };
  measured: (size: { x: number; y: number }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) measured({ x: el.offsetWidth, y: el.offsetHeight });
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
  return (
    <div ref={ref} class="canvas-entry" role="group" aria-label={entryKindName(entry) + ': ' + entry.sentence} data-entry={entry.key}
      style={{ left: at.x + 'px', top: at.y + 'px' }} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <div class="canvas-entry-head">
        <span class="canvas-entry-kind"><EntryGlyph kind={entry.kind} />{entryKindName(entry)}</span>
        {knownWriter(entry.author) && <span class="canvas-entry-by"><AuthorMark author={entry.author} fresh={fresh} />{authorName(entry.author)}</span>}
        {fresh && <em class="canvas-new">new</em>}
      </div>
      <p class="canvas-entry-sentence"><ChangeText text={entry.sentence} /></p>
      {entry.detail && <p class="canvas-entry-detail">{entry.detail}</p>}
      {ground && (
        <dl class="canvas-entry-ground">
          <dt>{ground.kind === 'said' ? 'Said' : 'Because'}</dt>
          <dd>{ground.kind === 'said' ? ground.words : ground.evidence}</dd>
        </dl>
      )}
      <div class="canvas-entry-keys">
        <button type="button" class="canvas-key" onClick={keys.title}>Show as title</button>
        <button type="button" class="canvas-key" onClick={keys.tell}>Add to my message</button>
        {keys.takeBack && <button type="button" class="canvas-key" data-outcome-key="leaves" title={'Removes “' + entry.sentence + '”'}
          {...foretell(() => [[entry.key, 'leaves']])} onClick={keys.takeBack}>Remove this {KIND_NAME[entry.kind].toLowerCase()}</button>}
        {keys.setAside && <button type="button" class="canvas-key" data-outcome-key="leaves" title={'Closes “' + entry.sentence + '” without an answer'}
          {...foretell(() => [[entry.key, 'leaves']])} onClick={keys.setAside}>Close this point unanswered</button>}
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
