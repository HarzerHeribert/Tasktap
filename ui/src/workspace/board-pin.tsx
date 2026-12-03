// “Board order”, D1 and D2. An entry on the board is one sentence: a pin or note shows its writer's mark, the glyph its
// tool has in the tool tray and its sentence. Everything else it holds is its detail: pinned words, a link's address, a
// file, or the picture shown larger. The detail shows in place under the sentence while the entry is selected. A path, a
// `file:line` reference or an address moves to the next line whole and never breaks in its middle.
import { Fragment, type ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Head, Light, Well, crossOnce } from '../craft/index.tsx';
import type { BoardItem, PlanAuthor, PlanPage } from '../../../core/proto/protocol.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { call, fail } from '../page.ts';
import { AuthorMark, authorName, knownWriter } from './authored.tsx';
import { Foretold } from './outcome.tsx';
import { inline, type Inline } from './markdown.ts';
import { FacePicture } from './picture.tsx';
import { PadShapes, inkColors, line } from './scratch-canvas.tsx';
import { ShapeOutline, strokeWidth, shapeColor } from './shapes.tsx';
import { FileGlyph, NoteGlyph, WriterMark } from './writer-mark.tsx';
import './entry-card.css';

/** A file a picture pin shows as a picture: an image, a self-contained mock or a recording. Any other file is a file. */
const PICTURE = /\.(png|jpe?g|webp|gif|svg|avif|html?|mp4|m4v|webm|mov)$/i;
const ADDRESS = /^https?:\/\/\S+$/i;

export type Entry = {
  sentence: string;
  /** The tool tray's glyph for the entry's kind. */
  glyph: ToolName;
  /** Pinned words that say more than the sentence. */
  words?: string;
  /** A link's address. When it is the sentence itself, the sentence opens it. */
  address?: string;
  /** A file that is not a picture. */
  file?: string;
  /** An image, mock or recording. */
  picture?: string;
};

/** The order of kinds in a dock and in the part's outline: the tool tray's. */
export const entryKinds = ['note', 'picture', 'other'] as const;

/** D2: a pin or note made at a part stays with that part, drawn as a row under its card, until the person drags it out
 *  onto the board (`by_person`). Drawings and shapes keep the place they were drawn at. */
export const docks = (i: BoardItem) => !!i.part && !i.by_person && (entryKinds as readonly string[]).includes(i.pin?.body.kind ?? '');

/** The speaker of quoted words comes first: a note the person pinned from an agent's terminal keeps that agent's mark. */
export const writerOf = (i: BoardItem): PlanAuthor | undefined =>
  i.pin?.agent ? { kind: 'agent', agent: i.pin.agent } : i.pin?.author ?? undefined;

const leaf = (file: string) => file.split('/').filter(Boolean).at(-1) ?? file;

/** The entry a pin or note makes on the board, or nothing for a drawing, a shape or a connection. */
export function entryOf(item: BoardItem): Entry | undefined {
  const pin = item.pin;
  if (!pin) return;
  const says = pin.says.trim(), body = pin.body;
  if (body.kind === 'note') {
    // A pinned text file keeps its own name beside its words.
    const words = body.words.trim(), file = body.file;
    const address = !file && ADDRESS.test(words) ? words : undefined;
    const sentence = says || address || words.split('\n')[0]!.trim();
    return { sentence, glyph: 'note', address, file, words: !address && (file || words !== sentence) ? body.words : undefined };
  }
  if (body.kind === 'picture') {
    const sentence = says || leaf(body.file);
    return PICTURE.test(body.file) ? { sentence, glyph: 'picture', picture: body.file } : { sentence, glyph: 'picture', file: body.file };
  }
  if (body.kind === 'other') return { sentence: says, glyph: 'select' };
}

/** Whether the entry holds more than its sentence. */
export const hasDetail = (e: Entry, picture = true) => !!(e.words || e.file || (picture && e.picture) || (e.address && e.address !== e.sentence));

/** A whole token: it keeps to one line when the line has room for it. Only a token longer than the whole line breaks,
 *  after a slash or a dash. */
function Whole({ text, as = 'span' }: { text: string; as?: 'span' | 'code' }) {
  const parts = text.split(/(?<=[/\-_?&=])/);
  const Tag = as;
  return <Tag class="entry-token">{parts.map((p, n) => <Fragment key={n}>{n > 0 && <wbr />}{p}</Fragment>)}</Tag>;
}

function Address({ to, children }: { to: string; children?: ComponentChildren }) {
  return <a class="entry-token" href={to} title={to} draggable={false} onClick={(e) => {
    e.preventDefault();
    e.stopPropagation();
    void call('host.open', { target: to }).catch(fail);
  }}>{children ?? <Whole text={to} />}</a>;
}

// A path (with a slash), or a file name with its extension and an optional line: `board.rs`, `wire.rs:130`.
const TOKEN = /[\p{L}\p{N}_.@~+-]*\/[\p{L}\p{N}_.@~+/:#=?&%-]*[\p{L}\p{N}_/]|[\p{L}\p{N}_-]+\.[\p{L}][\p{L}\p{N}]{0,5}(?::\d+(?:[-–]\d+)?)?/gu;
// The punctuation that touches a token goes with it to the next line: `(board.rs:12),` never leaves a lone bracket.
const OPENING = /[(["“‘]+$/u, CLOSING = /^[)\]"”’:;,.!?…]+/u;
type Part = string | { token: ComponentChildren } | { node: ComponentChildren };
function parts(s: Inline[]): Part[] {
  const out: Part[] = [];
  s.forEach((p, n) => {
    if (typeof p === 'string') {
      let at = 0;
      for (const m of p.matchAll(TOKEN)) {
        out.push(p.slice(at, m.index), { token: <Whole key={n + '.' + m.index} text={m[0]} /> });
        at = m.index + m[0].length;
      }
      out.push(p.slice(at));
    } else if (p.t === 'code') out.push({ token: <Whole key={n} as="code" text={p.s} /> });
    else if (p.t === 'a') out.push({ token: <Address key={n} to={p.to}>{p.s.length === 1 && p.s[0] === p.to ? undefined : <Line s={p.s} />}</Address> });
    else out.push({ node: p.t === 'b' ? <strong key={n}><Line s={p.s} /></strong> : <em key={n}><Line s={p.s} /></em> });
  });
  return out;
}
function Line({ s }: { s: Inline[] }) {
  const all = parts(s), out: ComponentChildren[] = [];
  all.forEach((p, n) => {
    if (typeof p === 'string') return void (p && out.push(p));
    if ('node' in p) return void out.push(p.node);
    const last = out.at(-1), next = all[n + 1];
    const before = typeof last === 'string' ? last.match(OPENING)?.[0] ?? '' : '';
    const after = typeof next === 'string' ? next.match(CLOSING)?.[0] ?? '' : '';
    if (before) out[out.length - 1] = (last as string).slice(0, -before.length);
    if (after) all[n + 1] = (next as string).slice(after.length);
    out.push(before || after ? <span key={'g' + n} class="entry-glued">{before}{p.token}{after}</span> : p.token);
  });
  return <>{out}</>;
}
/** Words as an agent writes them: each line kept, a list item hanging from its bullet, code, links and paths whole. */
export function EntryWords({ text }: { text: string }) {
  return <>{text.split('\n').map((l, n) => {
    const item = l.match(/^\s*[-*•]\s+(.*)$/);
    return item ? <span key={n} class="entry-item"><span class="entry-bullet" aria-hidden="true">•</span><span><Line s={inline(item[1]!)} /></span></span>
      : <span key={n} class="entry-text">{l.trim() ? <Line s={inline(l)} /> : ' '}</span>;
  })}</>;
}

/** An entry's sentence. A link whose sentence is its address opens from it. */
export function EntrySentence({ entry, project, at }: { entry: Entry; project?: string; at?: string }) {
  const words = entry.address && entry.address === entry.sentence ? <Address to={entry.address} /> : <Line s={inline(entry.sentence)} />;
  return <span class="entry-sentence">{project && at ? <Foretold project={project} at={at}>{words}</Foretold> : words}</span>;
}

/** Mark, kind and sentence in three columns, so that sentences start at the same place. */
export function EntryLine({ item, entry, fresh = false, hidden, draggable, project }: { item: BoardItem; entry: Entry; fresh?: boolean; hidden?: boolean; draggable?: boolean; project?: string }) {
  return <span class="entry-line" aria-hidden={hidden || undefined} draggable={draggable || undefined}>
    <span class="mark-column"><AuthorMark author={writerOf(item)} fresh={fresh} /></span>
    <span class="entry-glyph"><Drawing name={entry.glyph} /></span>
    <EntrySentence entry={entry} project={project} at={item.key} />
  </span>;
}

/** An entry's detail: words with their line breaks, a link's address, a file's name or a picture. At most 440 by 320 px;
 *  longer detail scrolls inside the block. The part view, the List and the board show a detail with this block. A
 *  drawing's strokes come as children. */
export function EntryDetail({ words, address, file, picture, sentence = '', project, rev = 0, children }: {
  words?: string;
  address?: string;
  file?: string;
  picture?: string;
  sentence?: string;
  project?: string;
  rev?: number;
  children?: ComponentChildren;
}) {
  if (!words?.trim() && !address && !file && !(picture && project) && !children) return null;
  return (
    <div class="entry-detail" onWheel={(e) => {
      // The detail scrolls by itself; zooming still reaches the board.
      const el = e.currentTarget;
      if (!e.metaKey && !e.ctrlKey && el.scrollHeight > el.clientHeight) e.stopPropagation();
    }}>
      {children}
      {picture && project && <FacePicture project={project} rev={rev} picture={{ file: picture, sentence }} />}
      {file && <div class="entry-words"><Whole text={leaf(file)} /></div>}
      {words?.trim() && <div class="entry-words"><EntryWords text={words.replace(/^\n+|\s+$/g, '')} /></div>}
      {address && <div class="entry-words"><Address to={address} /></div>}
    </div>
  );
}

/** The detail an entry holds, for `EntryDetail`. `picture: false` leaves out a picture that is already shown. */
export const detailOf = (e: Entry, picture = true) => ({
  words: e.words,
  address: e.address !== e.sentence ? e.address : undefined,
  file: e.file,
  picture: picture ? e.picture : undefined,
  sentence: e.sentence,
});

/** The opened entry keeps inside the board's view: it is no wider than the room to the board's right edge (never
 *  narrower than the entry itself), and its detail no taller than the room to the lower edge. */
function roomFor(open: HTMLElement | null) {
  const board = open?.closest<HTMLElement>('.project-board');
  if (!open || !board) return;
  const fit = () => {
    const zoom = Number(board.querySelector<HTMLElement>('.board-plane')?.dataset.zoom) || 1,
      view = board.getBoundingClientRect();
    open.style.setProperty('--open-room', Math.max(0, Math.floor((view.right - 8 - open.getBoundingClientRect().left) / zoom)) + 'px');
    const detail = open.querySelector('.entry-detail');
    if (detail) open.style.setProperty('--detail-room', Math.max(0, Math.floor((view.bottom - 8 - detail.getBoundingClientRect().top) / zoom)) + 'px');
  };
  fit();
  board.addEventListener('boardview', fit);
  return () => board.removeEventListener('boardview', fit);
}

/** A selected entry opened in place: its line again, with the whole sentence, and its detail under the sentence. It lies
 *  over what is beneath it and takes no room on the board. A free picture keeps its picture on top. */
export function EntryOpen({ item, page, fresh, pictureFirst = false }: { item: BoardItem; page: PlanPage; fresh?: boolean; pictureFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => roomFor(ref.current), []);
  const entry = entryOf(item);
  if (!entry) return null;
  return (
    <div class="entry-open" ref={ref} data-picture-first={pictureFirst || undefined}>
      {pictureFirst && entry.picture && <FacePicture project={page.project_id} rev={page.rev} picture={{ file: entry.picture, sentence: entry.sentence }} />}
      {/* The opened line lies over the entry's own line and is dragged like it: onto the board, a terminal or the Composer. */}
      <EntryLine item={item} entry={entry} fresh={fresh} hidden draggable project={page.project_id} />
      <EntryDetail {...detailOf(entry, !pictureFirst)} project={page.project_id} rev={page.rev} />
    </div>
  );
}

/** “Craft”: the day a pin was made, from its key, a UUID v7 that begins with the time it was made; none for a key of
 *  another form. */
export function madeOn(key: string, now = Date.now()) {
  const m = /^pin\/([0-9a-f]{8})-([0-9a-f]{4})-7/i.exec(key);
  if (!m) return;
  const at = parseInt(m[1]! + m[2]!, 16), year = new Date(at).getFullYear() !== new Date(now).getFullYear();
  return new Intl.DateTimeFormat(undefined, year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }).format(at);
}
/** What a pinned entry is, in a word. */
const kindWord = (item: BoardItem, e: Entry) => (item.pin?.body.kind === 'other' ? 'Pin' : e.glyph === 'picture' ? 'File' : e.address ? 'Link' : 'Note');

/** “Craft”: a pinned entry on the board as one surface's head: what it is as the tile's glyph (lit while new), its
 *  sentence whole, and what it is, who wrote it if an agent did, and since when: “Note Claude Code Nov 28”. */
export function EntryCard({ item, entry, fresh = false, project }: { item: BoardItem; entry: Entry; fresh?: boolean; project?: string }) {
  const day = madeOn(item.key), writer = writerOf(item);
  // An agent the plan knows is named as the entry's writer; the person's own entry, or one from outside, is not.
  const by = writer?.kind === 'agent' && knownWriter(writer) ? authorName(writer) : undefined;
  return <Head tile={<span class="entry-tile" data-new={fresh || undefined}>{entry.glyph === 'picture' ? <FileGlyph /> : <NoteGlyph />}</span>}
    statement={<EntrySentence entry={entry} project={project} at={item.key} />}
    facts={<><span>{kindWord(item, entry)}</span>{by && <span class="entry-by">{by}</span>}{day && <span>{day}</span>}</>} />;
}

/** “Craft”: a pinned entry opened: its head again, and what it holds whole in the well, with the mark of whoever wrote
 *  it. It lies over the entry, as the entry grown, and takes no room on the board. */
export function EntryCardOpen({ item, page, fresh }: { item: BoardItem; page: PlanPage; fresh?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => roomFor(ref.current), []);
  // It opens as the note is selected: its light crosses it once, as a selected board's does (form A).
  useLayoutEffect(() => crossOnce(ref.current), []);
  const entry = entryOf(item);
  if (!entry) return null;
  const words = entry.words?.replace(/^\n+|\s+$/g, '');
  return (
    <div class="entry-open entry-card-open craft-surface" ref={ref}>
      <Light />
      {/* The head lies over the entry's own head and is dragged like it: onto the board, a terminal or the Composer. */}
      <div class="entry-card-head" aria-hidden="true" draggable><EntryCard item={item} entry={entry} fresh={fresh} project={page.project_id} /></div>
      <Well who={<WriterMark author={writerOf(item)} fresh={fresh} />}>
        <div class="entry-detail entry-card-words" onWheel={(e) => {
          const el = e.currentTarget;
          if (!e.metaKey && !e.ctrlKey && el.scrollHeight > el.clientHeight) e.stopPropagation();
        }}>
          {entry.file && <div class="entry-words"><Whole text={leaf(entry.file)} /></div>}
          {words && <div class="entry-words"><EntryWords text={words} /></div>}
          {entry.address && entry.address !== entry.sentence && <div class="entry-words"><Address to={entry.address} /></div>}
        </div>
      </Well>
    </div>
  );
}

/** A pin's own face on the board: an entry's picture and line, a shape's outline, or a drawing's strokes. */
export function BoardPinView({ item, page, showAuthor = true, caption = true, fresh = false }: { item: BoardItem; page: PlanPage; fresh?: boolean; showAuthor?: boolean; caption?: boolean }) {
  const pin = item.pin;
  if (!pin) return null;
  const body = pin.body;
  const entry = entryOf(item);
  if (entry)
    return <>
      {entry.picture && <FacePicture project={page.project_id} rev={page.rev} picture={{ file: entry.picture, sentence: entry.sentence }} />}
      <EntryLine item={item} entry={entry} fresh={fresh} project={page.project_id} />
    </>;
  const author = writerOf(item);
  const name = authorName(author);
  const palette = [
    ...inkColors.map((c) => 'var(--sketch-' + c + ')'),
    ...(body.kind === 'drawing' ? body.pad.colors : []),
  ];
  return (
    <>
      {body.kind === 'shape' && body.shape !== 'text' && (
        <svg class="board-sketch" viewBox={`-3 -3 ${Math.abs(body.w)+6} ${Math.abs(body.h)+6}`} aria-label={pin.says || body.shape}>
          <ShapeOutline kind={body.shape} w={body.w} h={body.h} color={shapeColor(body.color)} weight={body.weight}/>
        </svg>
      )}
      {body.kind === 'drawing' && (
        <svg
          class="board-sketch"
          viewBox="0 0 640 400"
          aria-label={pin.says}
          fill="none"
          stroke-width={Math.max(3, 1600 / body.width)}
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          {body.pad.strokes.map((s, i) => (
            <path key={i} d={line(s)} stroke={palette[s.color]} stroke-width={s.weight ? (strokeWidth(s.weight) * 640) / body.width : undefined} />
          ))}
          <PadShapes shapes={body.pad.shapes ?? []} palette={palette} />
          {body.pad.labels.map((l, i) => (
            <text key={i} x={l.x} y={l.y} fill={palette[l.color]}>
              {l.text}
            </text>
          ))}
        </svg>
      )}
      {showAuthor && author?.kind !== 'person' && (
        <span class="board-author" title={'Written by ' + name}>
          <AuthorMark author={author} fresh={fresh}/>{author?.kind === 'agent' && name !== 'Unknown agent' && name}
        </span>
      )}
      {caption && pin.says && <span class="board-caption">{pin.says}</span>}
    </>
  );
}
