// Unified part entries for both the project's List (an unfolded part) and a part's own List view.
// One entry component with two layouts switched by container width: picture entries stand as 16:10 tiles
// on wide panes (>= 700 px content column) and as 76x48 rows on narrow panes; all other entries keep the
// 76 px leading cell, sentence, maker and day columns so every sentence and column lines up down the List.
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type {
  BoardItem,
  CanvasBoard,
  ChallengePoint,
  PlanAuthor,
  PlanElement,
  PlanPage,
  SeenWrite,
} from '../../../core/proto/protocol.ts';
import { call, serves } from '../page.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Cut, Key, Well, Word } from '../craft/index.tsx';
import { TakeBackKey, WhatChanged } from './authored.tsx';
import { writtenAt } from './beside.ts';
import { BoardPinView, EntryDetail, detailOf, docks, entryOf, hasDetail, writerOf } from './board-pin.tsx';
import { boardOf, listPins, pinnedFile } from './board-scope.ts';
import { DeliveryRings, Difference } from './delivery.tsx';
import { Fold } from './fold.tsx';
import { KindThumb } from './kind-thumb.tsx';
import { LiveMarks } from './live-work.tsx';
import { Foretold } from './outcome.tsx';
import { canvasOf, scopeOfKey } from './part-canvas.ts';
import { BoardFace, EntryGlyph, KIND_GLYPH, Thumb } from './part-canvas.tsx';
import { facesFor, parentOf } from './part-face.tsx';
import { readingOrder } from './part-order.ts';
import { Chevron, InsertPlace, Section } from './part-sections.tsx';
import { FacePicture } from './picture.tsx';
import type { PlanTool } from './plan-tools.ts';
import type { Adding, Entry as EditingEntry } from './project.tsx';
import { WriterMark, authorName, knownWriter, writerOfWho } from './writer-mark.tsx';
import './list-entries.css';

const SHORT_DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const FULL_DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const PIN_NAMES: Record<string, string> = { note: 'Note', picture: 'Picture', drawing: 'Drawing', shape: 'Shape', other: 'Pin' };
const POINT_KINDS: Record<string, string> = { gap: 'Gap', contradiction: 'Contradiction', assumption: 'Assumption', unclear: 'Unclear' };
const DIAGRAM_KINDS = new Set(['flow', 'lanes', 'states', 'architecture', 'choice']);

export type Lookup = (key: string) => PlanElement | undefined;

export const planKinds = [
  ['flow', 'step', 'Steps'],
  ['states', 'state', 'States'],
  ['look', 'look', 'Screen drawings'],
  ['decision', 'decision', 'Decisions'],
  ['package', 'package', 'Packages'],
] as const;

export const listKinds = new Set<string>(['question', 'assumption', ...planKinds.map(([, kind]) => kind)]);

export const pinKinds = [
  ['note', 'note', 'Notes'],
  ['picture', 'picture', 'Pictures'],
  ['pen', 'drawing', 'Drawings'],
  ['select', 'other', 'Pins'],
] as const;

export type PartEntry =
  | { kind: 'element'; key: string; element: PlanElement }
  | { kind: 'pin'; key: string; item: BoardItem }
  | { kind: 'mockup'; key: string; name: string; file: string; ownerKey: string; author?: PlanAuthor | null }
  | { kind: 'board'; key: string; board: CanvasBoard; item?: BoardItem; author?: PlanAuthor | null; nodeKeys: string[] }
  | { kind: 'point'; key: string; point: ChallengePoint };

export type PartGroup = {
  id: string;
  tool: ToolName;
  name: string;
  entries: PartEntry[];
  /** Picture and mockup groups switch between wide 16:10 tiles and narrow 76x48 rows. */
  pictures?: boolean;
  /** Element kind for groups that accept inline insertion in a part's List view. */
  elementKind?: 'step' | 'state' | 'look' | 'decision' | 'package' | 'question' | 'note';
};

export const pointKey = (point: ChallengePoint) => 'challenge/' + point.id;
export const openPoints = (page: PlanPage) => (page.challenges ?? []).filter((p) => p.resolution.state === 'open');

export const lookupElements = (page: PlanPage): Lookup => {
  const elements = new Map(page.items.map(({ element }) => [element.key, element]));
  return (key) => elements.get(key);
};

/** The part an element belongs to, through its parents. */
export function elementPartOf(element: PlanElement, parts: Set<string>, get: Lookup) {
  const seen = new Set<string>();
  let at = parentOf(element);
  while (at && !seen.has(at)) {
    if (parts.has(at)) return at;
    seen.add(at);
    const parent = get(at);
    at = parent ? parentOf(parent) : null;
  }
  return null;
}

/** A day in the short form the window uses elsewhere: “Today”, “2 Dec”, or with year when older. */
export function formatShortDay(ms?: number, now = Date.now()): string {
  if (ms === undefined || !Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms), today = new Date(now);
  if (d.toDateString() === today.toDateString()) return 'Today';
  return d.getFullYear() === today.getFullYear() ? SHORT_DAY.format(ms) : FULL_DAY.format(ms);
}

/** Extract the millisecond timestamp from a UUID v7 string (a challenge point id or `pin/<uuid7>` key). */
export function uuid7Time(id: string): number | undefined {
  const clean = id.replace(/^pin\//, '').replace(/-/g, '');
  if (!/^[0-9a-f]{12}7/i.test(clean)) return undefined;
  const ms = parseInt(clean.slice(0, 12), 16);
  return Number.isFinite(ms) && ms > 1e12 && ms < 8.64e15 ? ms : undefined;
}

/** When a point was raised, as a short day. */
export function raisedOn(id: string) {
  return formatShortDay(uuid7Time(id)) || undefined;
}

/** Cached entry write times and picture writers read from `plan.record`. */
export type EntryRecordInfo = {
  dates: Map<string, number>;
  writers: Map<string, PlanAuthor>;
};

const EMPTY_INFO: EntryRecordInfo = { dates: new Map(), writers: new Map() };
const recordCache = new Map<string, EntryRecordInfo>();

export function useEntryDates(project: string, recordVersion?: string): EntryRecordInfo {
  const cacheKey = project + '\n' + (recordVersion ?? '');
  const [info, setInfo] = useState<EntryRecordInfo>(() => recordCache.get(cacheKey) ?? EMPTY_INFO);
  useEffect(() => {
    const cached = recordCache.get(cacheKey);
    if (cached) {
      setInfo(cached);
      return;
    }
    if (!project || !serves('plan.record')) return;
    let live = true;
    void (async () => {
      const dates = new Map<string, number>();
      const writers = new Map<string, PlanAuthor>();
      let before: string | undefined;
      for (let i = 0; i < 20; i++) {
        const batch = await call('plan.record', { project_id: project, decisions: false, before });
        for (const line of batch.lines) {
          if (!dates.has(line.place)) dates.set(line.place, line.when);
          if (line.tool === 'Picture') {
            const picKey = 'pic:' + line.place + '\n' + line.thing.trim();
            if (!dates.has(picKey)) dates.set(picKey, line.when);
            if (!writers.has(picKey)) writers.set(picKey, writerOfWho(line.who));
          }
        }
        before = batch.next ?? undefined;
        if (!live || !before) break;
      }
      if (!live) return;
      const next = { dates, writers };
      recordCache.set(cacheKey, next);
      setInfo(next);
    })().catch(() => {});
    return () => { live = false; };
  }, [cacheKey]);
  return info;
}

/** “Craft”: an open point's evidence, read from its detail. */
export type Evidence = { path?: string; words: string };
const curly = (s: string) => s.replace(/"([^"\n]*)"/g, '“$1”');
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const flat = (s: string) => s.replace(/^\s*[-*]\s+/gm, '').replace(/\s*\n\s*/g, ' ').trim();
export function evidenceOf(detail: string) {
  const evidence: Evidence[] = [];
  let todo: string | undefined;
  for (const block of detail.trim().split(/\n\s*\n/)) {
    const text = block.trim();
    const asked = /^to do:\s*/i.exec(text);
    if (asked) { const rest = flat(text.slice(asked[0].length)); if (rest) todo = upper(curly(rest)); continue; }
    const lines = text.split('\n');
    if (!/^[-*]\s+/.test(lines[0]!)) { evidence.push({ words: curly(flat(text)) }); continue; }
    const items: string[] = [];
    for (const line of lines) {
      if (/^\s*[-*]\s+/.test(line)) items.push(line.replace(/^\s*[-*]\s+/, ''));
      else if (items.length) items[items.length - 1] += ' ' + line.trim();
    }
    for (const item of items) {
      const m = /^`([^`\s]+)`:?\s*([\s\S]*)$/.exec(item);
      evidence.push(m && m[2] ? { path: m[1], words: upper(curly(m[2])) } : { words: upper(curly(item)) });
    }
  }
  return { evidence, todo };
}

function Said({ text }: { text: string }) {
  return <>{text.split('`').map((s, i) => (i % 2 ? <code key={i} class="point-code">{s}</code> : s))}</>;
}

/** “Show on board”: the board item the camera travels to for an outline entry. */
export function boardTarget(page: PlanPage, key: string): string | undefined {
  const placed = (at: string | null | undefined) => (at && boardOf(page).some((i) => i.key === at) ? at : undefined);
  const pin = boardOf(page).find((i) => i.key === key && i.pin);
  if (pin) return !docks(pin) || placed(pin.part) ? key : undefined;
  const point = page.challenges?.find((p) => pointKey(p) === key);
  if (point) return placed(point.part);
  const get = lookupElements(page), element = get(key);
  if (!element) return scopeOfKey(page, key) ? key : undefined;
  const parts = new Set(page.items.filter((i) => i.element.body.kind === 'part').map((i) => i.element.key));
  return placed(element.body.kind === 'part' ? key : elementPartOf(element, parts, get));
}

/** One part's groups in the shared order used by both the project's List and the part's own List view. */
export function partGroupsOf(page: PlanPage, part: string, parts: Set<string>, get: Lookup, includeEmpty?: string): PartGroup[] {
  const scoped = page.items.map((i) => i.element).filter((e) => e.body.kind !== 'part' && elementPartOf(e, parts, get) === part);
  const element = (e: PlanElement): PartEntry => ({ kind: 'element', key: e.key, element: e });
  const groups: PartGroup[] = planKinds.map(([tool, kind, name]) => {
    const found = scoped.filter((e) => e.body.kind === kind);
    return { id: tool, tool, name, elementKind: kind, entries: (kind === 'package' ? readingOrder(page, found) : found).map(element) };
  });
  const assumptions = scoped.filter((e) => e.body.kind === 'assumption');
  if (assumptions.length) {
    groups.push({ id: 'assumption', tool: 'decision', name: 'Assumptions', entries: assumptions.map(element) });
  }
  groups.push({
    id: 'challenge',
    tool: 'challenge',
    name: 'Open points',
    entries: openPoints(page).filter((p) => p.part === part).map((point) => ({ kind: 'point', key: pointKey(point), point })),
  });
  groups.push({
    id: 'questions',
    tool: 'note',
    name: 'Questions',
    elementKind: 'question',
    entries: scoped.filter((e) => e.body.kind === 'question').map(element),
  });
  const pins = listPins(page, part);
  for (const [tool, kind, name] of pinKinds) {
    const kept = pins.filter((i) => i.pin!.body.kind === kind || (kind === 'drawing' && i.pin!.body.kind === 'shape'));
    groups.push({
      id: kind,
      tool,
      name,
      pictures: kind === 'picture',
      elementKind: kind === 'note' ? 'note' : undefined,
      entries: readingOrder(page, kept).map((item) => ({ kind: 'pin', key: item.key, item })),
    });
  }
  const canvas = canvasOf(page, part);
  const inside = boardOf(page, part);
  const mockups = canvas?.boards.filter((b) => b.kind === 'mock' && !pins.some((i) => i.key === b.key)) ?? [];
  const mockEntries: Extract<PartEntry, { kind: 'mockup' }>[] = mockups.map((b) => {
    const pin = inside.find((i) => i.key === b.key && i.pin);
    const owner = [get(part), ...scoped].find((e) => e?.pictures.some((p) => 'picture/' + p.file === b.key));
    const file = b.key.startsWith('picture/') ? b.key.slice('picture/'.length) : pinnedFile(pin) ?? '';
    return { kind: 'mockup', key: b.key, name: b.name, file, ownerKey: owner?.key ?? part, author: pin ? writerOf(pin) : owner?.author };
  });
  const seenFiles = new Set([
    ...mockEntries.map((m) => m.file),
    ...pins.map((i) => pinnedFile(i)).filter((f): f is string => !!f),
  ]);
  const holder = get(part);
  if (holder) {
    for (const { picture } of facesFor(holder, page)) {
      if (seenFiles.has(picture.file)) continue;
      seenFiles.add(picture.file);
      const owner = [holder, ...scoped].find((e) => e.pictures.some((p) => p.file === picture.file));
      mockEntries.push({
        kind: 'mockup',
        key: 'picture/' + picture.file,
        name: picture.sentence || picture.file,
        file: picture.file,
        ownerKey: owner?.key ?? part,
        author: owner?.author,
      });
    }
  }
  if (mockEntries.length) {
    groups.push({
      id: 'mockups',
      tool: 'picture',
      name: 'Mockups',
      pictures: true,
      entries: mockEntries,
    });
  }
  const diagrams = canvas?.boards.filter((b) => DIAGRAM_KINDS.has(b.kind)) ?? [];
  if (diagrams.length) {
    groups.push({
      id: 'diagrams',
      tool: 'flow',
      name: 'Diagrams',
      entries: diagrams.map((board) => {
        const nodeKeys = board.drawing?.nodes.filter((n) => n.role !== 'neighbour').map((n) => n.key) ?? [];
        const author = get(board.key)?.author ?? nodeKeys.map((k) => get(k)?.author).find(Boolean) ?? get(part)?.author;
        const item = inside.find((i) => i.key === board.key);
        return { kind: 'board', key: board.key, board, item, author, nodeKeys };
      }),
    });
  }
  const proofs = canvas?.boards.filter((b) => b.kind === 'proof') ?? [];
  if (proofs.length) {
    groups.push({
      id: 'proofs',
      tool: 'decision',
      name: 'Proofs',
      entries: proofs.map((board) => {
        const el = get(board.key);
        const author = (el?.body.kind === 'proof' ? el.body.run_by : undefined) ?? el?.author ?? get(part)?.author;
        const item = inside.find((i) => i.key === board.key);
        return { kind: 'board', key: board.key, board, item, author, nodeKeys: [] };
      }),
    });
  }
  return groups.filter((g) => g.entries.length > 0 || (includeEmpty !== undefined && g.id === includeEmpty));
}

/** Leading sign centred in the 76 px cell so every sentence starts on the same column. */
export function EntrySignCell({ kind }: { kind: string }) {
  let glyph: ComponentChildren;
  switch (kind) {
    case 'step': glyph = <Drawing name="flow" />; break;
    case 'state': glyph = <Drawing name="states" />; break;
    case 'look': glyph = <Drawing name="look" />; break;
    case 'decision': glyph = <Drawing name="decision" />; break;
    case 'assumption': glyph = <EntryGlyph kind="assumption" />; break;
    case 'package': glyph = <Drawing name="package" />; break;
    case 'point': glyph = <Drawing name="challenge" />; break;
    case 'question':
      glyph = <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6" /><path d="M6.1 6a2 2 0 0 1 4 .3c0 1.5-2.1 1.7-2.1 3.2M8 11.6h.01" />
      </svg>;
      break;
    case 'note': glyph = <Drawing name="note" />; break;
    case 'drawing': glyph = <Drawing name="pen" />; break;
    case 'picture': glyph = <Drawing name="picture" />; break;
    case 'proof':
      glyph = <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true">{KIND_GLYPH.proof}</svg>;
      break;
    case 'flow':
    case 'lanes':
    case 'states':
    case 'architecture':
    case 'choice':
      glyph = <svg class="craft-glyph" viewBox="0 0 16 16" aria-hidden="true">{KIND_GLYPH[kind]}</svg>;
      break;
    default: glyph = <Drawing name="select" />; break;
  }
  return <span class="entry-cell entry-cell-sign" aria-hidden="true">{glyph}</span>;
}

/** Maker column: the maker's mark in the maker's own colour plus agent name; person entries show the person's sign. */
export function EntryMakerCell({ author, fresh = false }: { author?: PlanAuthor | null; fresh?: boolean }) {
  const showName = knownWriter(author) && author.kind !== 'person';
  const name = showName ? authorName(author) : '';
  return (
    <span class="entry-maker" title={showName ? name : undefined}>
      <WriterMark author={author} fresh={fresh} row uncredited label={!showName} />
      {name && <span class="entry-maker-name">{name}</span>}
    </span>
  );
}

/** Day column: short day, “new” in its patina colour where fresh, and optional trailing delivery/challenge indicators. */
export function EntryDayCell({ ms, fresh = false, extra }: { ms?: number; fresh?: boolean; extra?: ComponentChildren }) {
  const text = formatShortDay(ms);
  return (
    <span class="entry-day row-trailing">
      {text && <span class="entry-day-text">{text}</span>}
      {fresh && <span class="entry-new">new</span>}
      {extra}
    </span>
  );
}

/** Picture or file thumbnail cell (76x48 in row layout, full-width 16:10 in tile layout). */
function EntryMediaCell({ page, file, sentence, onWritten }: {
  page: PlanPage; file: string; sentence: string; onWritten?: (ms?: number) => void;
}) {
  return (
    <span class="entry-cell entry-cell-media" inert>
      <FacePicture project={page.project_id} rev={page.rev} picture={{ file, sentence }} onWritten={onWritten} />
    </span>
  );
}

function MockupEntryRow({ page, entry, current, fresh, recordInfo, toggle, show }: {
  page: PlanPage;
  entry: Extract<PartEntry, { kind: 'mockup' }>;
  current: boolean;
  fresh?: SeenWrite;
  recordInfo: EntryRecordInfo;
  toggle: () => void;
  show: (key: string) => void;
}) {
  const [written, setWritten] = useState<number>();
  const picKey = 'pic:' + entry.ownerKey + '\n' + entry.name.trim();
  const author = entry.author ?? recordInfo.writers.get(picKey);
  const ms = recordInfo.dates.get(entry.key) ?? recordInfo.dates.get(picKey) ?? written ?? (fresh ? writtenAt(fresh.record) : undefined);
  return (
    <div key={entry.key} data-element={entry.key} class={'plan-row summary-row list-entry-row list-picture-entry' + (current ? ' selected' : '')}>
      <button type="button" class="plan-line list-entry-line" aria-expanded={current} onClick={toggle}>
        {entry.file ? <EntryMediaCell page={page} file={entry.file} sentence={entry.name} onWritten={setWritten} /> : <EntrySignCell kind="picture" />}
        <span class="sentence">{entry.name}{entry.file && <Difference page={page} file={entry.file} />}</span>
        <EntryMakerCell author={author} fresh={!!fresh} />
        <EntryDayCell ms={ms} fresh={!!fresh} />
      </button>
      {current && <div class="row-keys"><Key onClick={() => show(entry.key)}>Show mockup on canvas</Key></div>}
    </div>
  );
}

/** Whether an entry has its own visual cell (picture, mock, file with extension, live diagram or sketch). */
export function entryHasOwnCell(entry: PartEntry): boolean {
  if (entry.kind === 'mockup') return !!entry.file;
  if (entry.kind === 'pin') {
    if (pinnedFile(entry.item)) return true;
    const body = entry.item.pin?.body;
    return body?.kind === 'drawing' || (body?.kind === 'shape' && body.shape !== 'text');
  }
  if (entry.kind === 'board') return DIAGRAM_KINDS.has(entry.board.kind) && !!entry.board.drawing && !entry.board.refused;
  return false;
}

function PinEntryRow({ page, entry, current, fresh, recordInfo, reveal, toggle, showKey, changePin, editable, groupHasCell }: {
  page: PlanPage;
  entry: Extract<PartEntry, { kind: 'pin' }>;
  current: boolean;
  fresh?: SeenWrite;
  recordInfo: EntryRecordInfo;
  reveal?: string;
  toggle: () => void;
  showKey?: ComponentChildren;
  changePin?: (pin: BoardItem) => void;
  editable?: boolean;
  groupHasCell: boolean;
}) {
  const [written, setWritten] = useState<number>();
  const { item } = entry;
  const pin = item.pin!;
  const shown = entryOf(item);
  const file = pinnedFile(item);
  const sentence = shown?.sentence || pin.says.trim() || PIN_NAMES[pin.body.kind]!;
  const isPicture = pin.body.kind === 'picture';
  const isDrawing = pin.body.kind === 'drawing' || (pin.body.kind === 'shape' && pin.body.shape !== 'text');
  const ms = recordInfo.dates.get(entry.key) ?? uuid7Time(entry.key) ?? written ?? (fresh ? writtenAt(fresh.record) : undefined);
  const cell = !groupHasCell ? null : file
    ? <EntryMediaCell page={page} file={file} sentence={sentence} onWritten={setWritten} />
    : isDrawing
      ? <span class="entry-cell entry-cell-media entry-cell-sketch" inert><BoardPinView item={item} page={page} showAuthor={false} caption={false} /></span>
      : <span class="entry-cell entry-cell-spacer" aria-hidden="true" />;
  const keys = (
    <div class="row-keys">
      {editable && changePin && pin.body.kind !== 'other' && <button type="button" class="btn" onClick={() => changePin(item)}>Change</button>}
      {fresh && <><TakeBackKey project={page.project_id} write={fresh} /><WhatChanged project={page.project_id} write={fresh} now={pin.says} /></>}
      {showKey}
    </div>
  );
  return (
    <div key={entry.key} data-element={entry.key} data-board-key={entry.key}
      class={'plan-row summary-row list-entry-row outline-pin' + (isPicture ? ' list-picture-entry' : '') + (current ? ' selected' : '')}>
      <LiveMarks at={entry.key} />
      <button type="button" class={'plan-line list-entry-line' + (groupHasCell ? '' : ' list-entry-plain')} title={sentence} aria-expanded={current}
        onClick={toggle} onDblClick={editable && changePin && pin.body.kind !== 'other' ? () => changePin(item) : undefined}>
        {cell}
        <span class="sentence">
          <Foretold project={page.project_id} at={entry.key}>{sentence}</Foretold>
          {shown?.words && !shown.file && !current && <span class="entry-explanation">{shown.words}</span>}
          {file && <Difference page={page} file={file} />}
        </span>
        <EntryMakerCell author={writerOf(item)} fresh={!!fresh} />
        <EntryDayCell ms={ms} fresh={!!fresh} extra={<span class="entry-end"><DeliveryRings page={page} at={entry.key} /></span>} />
      </button>
      {(() => {
        if (shown && !hasDetail(shown)) return current && keys;
        return (
          <Fold open={current} still={reveal === entry.key}>
            {(fold) => <div {...fold}><div class="fold-lines">
              {shown
                ? <EntryDetail {...detailOf(shown)} inspect={entry.key} address={shown.address} project={page.project_id} rev={page.rev} />
                : <EntryDetail><BoardPinView item={item} page={page} showAuthor={false} caption={false} /></EntryDetail>}
              {keys}
            </div></div>}
          </Fold>
        );
      })()}
    </div>
  );
}

/** Shared keyboard navigation across rows and tile grids for both Project List and Part List. */
export const LIST_ROW = '[data-outline], .list-entries .section-toggle, .list-entries .plan-line, .outline-points .plan-line';
export const LIST_GROUP = '[data-outline], .section-toggle';

export function handleListKeys(
  root: HTMLElement | null,
  event: KeyboardEvent,
  opts: {
    rowFor?: (key: string) => HTMLElement | null | undefined;
    openPart?: (key: string) => void;
    setPart?: (key: string, opened: boolean) => void;
    setPoints?: (opened: boolean) => void;
  } = {},
) {
  if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const target = event.target as HTMLElement;
  if (!root || !target.matches(LIST_ROW)) return;
  const all = [...root.querySelectorAll<HTMLElement>(LIST_ROW)];
  const index = all.indexOf(target);
  const group = target.matches(LIST_GROUP), expanded = target.getAttribute('aria-expanded') === 'true';
  const above = (el: HTMLElement) => {
    if (el.matches('[data-outline]')) return null;
    const section = el.closest('.part-section');
    if (section && !el.matches('.section-toggle')) return section.querySelector<HTMLElement>('.section-toggle');
    if (el.closest('.outline-points')) return opts.rowFor?.('open-points') ?? null;
    return el.closest('tr')?.previousElementSibling?.querySelector<HTMLElement>('[data-outline]') ?? null;
  };
  const toggle = (el: HTMLElement, opened: boolean) => {
    if (el.matches('.section-toggle')) return el.click();
    if (el.dataset.outline === 'points') return opts.setPoints?.(opened);
    if (el.dataset.key) opts.setPart?.(el.dataset.key, opened);
  };
  const go = (el: HTMLElement | null | undefined) => {
    event.preventDefault();
    el?.focus();
  };

  // Multi-column tile grid navigation: arrow keys move in reading order, left/right within a line and up/down across lines.
  const grid = !group ? target.closest<HTMLElement>('.entry-list-pictures') : null;
  const isTileGrid = !!grid && getComputedStyle(grid).display === 'grid';
  if (isTileGrid && grid) {
    const tiles = [...grid.querySelectorAll<HTMLElement>(':scope > .plan-row > .plan-line')];
    const ti = tiles.indexOf(target);
    const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length);
    if (ti >= 0) {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (ti + 1 < tiles.length) tiles[ti + 1]!.focus();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (ti > 0) tiles[ti - 1]!.focus();
        else above(target)?.focus();
        return;
      }
      if (event.key === 'ArrowDown') {
        if (ti + cols < tiles.length) return go(tiles[ti + cols]);
        const rowStart = Math.floor(ti / cols) * cols;
        if (rowStart + cols < tiles.length) return go(tiles[tiles.length - 1]);
        const after = all.indexOf(tiles[tiles.length - 1]!) + 1;
        return go(all[after]);
      }
      if (event.key === 'ArrowUp') {
        if (ti - cols >= 0) return go(tiles[ti - cols]);
        const before = all.indexOf(tiles[0]!) - 1;
        return go(all[before]);
      }
    }
  }

  switch (event.key) {
    case 'ArrowDown': return go(all[index + 1]);
    case 'ArrowUp': return go(all[index - 1]);
    case 'ArrowRight':
      event.preventDefault();
      if (!group || (!target.matches('.section-toggle') && target.dataset.filled === undefined)) return;
      if (!expanded) toggle(target, true);
      else if (all[index + 1] && above(all[index + 1]!) === target) all[index + 1]!.focus();
      return;
    case 'ArrowLeft':
      event.preventDefault();
      if (group && expanded) toggle(target, false);
      else above(target)?.focus();
      return;
    case 'Enter':
      if (target.dataset.outline === 'part' && target.dataset.key) { event.preventDefault(); opts.openPart?.(target.dataset.key); }
      else if (target.dataset.outline === 'points') { event.preventDefault(); opts.setPoints?.(!expanded); }
      return;
    case 'Escape': {
      if (!group && expanded) return;
      const innermost = group && expanded ? target : above(target);
      if (!innermost) return;
      event.preventDefault();
      innermost.focus();
      toggle(innermost, false);
      return;
    }
  }
}

/** The unified groups of one part: used identically in the project's List (unfolded part) and in a part's own List view. */
export function PartEntries({
  page,
  part,
  parts,
  get,
  recordInfo,
  selected,
  select,
  newWrite,
  row,
  show,
  isOpen,
  toggleGroup,
  reveal,
  mode,
  editing,
  adding,
  insert,
  useNote,
  changePin,
  pinEditor,
  pointActions,
  writingGroup,
}: {
  page: PlanPage;
  part: string;
  parts: Set<string>;
  get: Lookup;
  recordInfo: EntryRecordInfo;
  selected: string;
  select: (key: string) => void;
  newWrite: (key: string) => SeenWrite | undefined;
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string, more?: ComponentChildren, dateMs?: number) => ComponentChildren;
  show: (key: string) => void;
  isOpen: (group: PartGroup) => boolean;
  toggleGroup: (group: PartGroup) => void;
  reveal?: string;
  mode: 'outline' | 'part';
  editing?: EditingEntry | null;
  adding?: (kind: Adding, at: string | null) => ComponentChildren;
  insert?: (tool: PlanTool, after?: string | null) => void;
  useNote?: (at: string, entry?: string, after?: string | null) => void;
  changePin?: (pin: BoardItem) => void;
  pinEditor?: ComponentChildren;
  pointActions?: (point: ChallengePoint) => ComponentChildren;
  writingGroup?: string;
}) {
  const project = page.project_id;
  const groups = partGroupsOf(page, part, parts, get, writingGroup);
  const showKey = (key: string) => {
    const target = boardTarget(page, key);
    return target && (
      <button type="button" class="btn show-on-board" onClick={(e) => { e.stopPropagation(); if (e.detail < 2) show(target); }}>
        Show on board
      </button>
    );
  };
  const renderEntry = (entry: PartEntry, groupHasCell: boolean) => {
    const fresh = newWrite(entry.key);
    if (entry.kind === 'element') {
      const e = entry.element, holder = get(part);
      const faces = new Set(holder ? facesFor(holder, page).map((f) => f.picture.file) : []);
      const ms = recordInfo.dates.get(e.key) ?? (fresh ? writtenAt(fresh.record) : undefined);
      return row(
        e,
        e.pictures.filter((p) => !faces.has(p.file)),
        mode === 'outline' ? 'outline-entry' : 'part-entry',
        mode === 'outline' ? showKey(e.key) : undefined,
        ms,
      );
    }
    const current = selected === entry.key;
    const toggle = () => select(current ? '' : entry.key);
    if (entry.kind === 'mockup') {
      return <MockupEntryRow key={entry.key} page={page} entry={entry} current={current} fresh={fresh}
        recordInfo={recordInfo} toggle={toggle} show={show} />;
    }
    if (entry.kind === 'board') {
      const { board, item, nodeKeys } = entry;
      const ms = recordInfo.dates.get(entry.key) ?? nodeKeys.map((k) => recordInfo.dates.get(k)).find((t): t is number => t !== undefined) ?? (fresh ? writtenAt(fresh.record) : undefined);
      const canDraw = DIAGRAM_KINDS.has(board.kind) && !!board.drawing && !board.refused;
      return (
        <div key={entry.key} data-element={entry.key} data-board={board.key}
          class={'plan-row summary-row list-entry-row' + (current ? ' selected' : '')}>
          <button type="button" class={'plan-line list-entry-line' + (groupHasCell ? '' : ' list-entry-plain')} aria-expanded={current} onClick={toggle}>
            {groupHasCell && (canDraw
              ? <span class="entry-cell entry-cell-media entry-cell-diagram" aria-hidden="true" inert>
                  {board.kind === 'flow'
                    ? <KindThumb page={page} thumb={{ key: board.key, kind: 'flow', name: board.name }} />
                    : <Thumb><BoardFace page={page} project={project} board={board} item={item} thumb /></Thumb>}
                </span>
              : <EntrySignCell kind={board.kind} />)}
            <span class="sentence">{board.name}</span>
            <EntryMakerCell author={entry.author} fresh={!!fresh} />
            <EntryDayCell ms={ms} fresh={!!fresh} />
          </button>
          {current && <div class="row-keys"><Key onClick={() => show(board.key)}>Show on board</Key></div>}
        </div>
      );
    }
    if (entry.kind === 'point') {
      const { point } = entry, target = boardTarget(page, entry.key);
      const read = point.detail?.trim() ? evidenceOf(point.detail) : undefined;
      const ms = recordInfo.dates.get(entry.key) ?? uuid7Time(point.id) ?? (fresh ? writtenAt(fresh.record) : undefined);
      const raised = formatShortDay(ms);
      const subject = get(point.at)?.name || page.board?.find((i) => i.key === point.at)?.pin?.says ||
        page.canvases?.flatMap((c) => c.boards).find((b) => b.key === point.at)?.name || get(point.part)?.name;
      const subjectKey = get(point.at) || scopeOfKey(page, point.at) || page.board?.some((i) => i.key === point.at) ? point.at : point.part;
      const subjectLink = subject && <button class="thing-link" role="link" onClick={() => show(subjectKey)}>{subject}</button>;
      const extraActions = pointActions?.(point);
      const takes = (fresh || extraActions) && <div class="row-keys point-keys">
        {extraActions}
        {fresh && <TakeBackKey project={project} write={fresh} />}
      </div>;
      return (
        <div key={entry.key} data-element={entry.key} data-kind={point.kind}
          class={'plan-row point-entry outline-point list-entry-row' + (current ? ' selected' : '')}>
          <button type="button" class="plan-line point-select inner-point list-entry-line list-entry-plain" aria-expanded={current} onClick={toggle}>
            <span class="sentence"><Foretold project={project} at={entry.key}>{point.words}</Foretold></span>
            <EntryMakerCell author={{ kind: 'agent', agent: point.agent }} fresh={!!fresh} />
            <EntryDayCell ms={ms} fresh={!!fresh} extra={<span class="entry-end"><DeliveryRings page={page} at={entry.key} /></span>} />
          </button>
          {current && (
            <div class="point-expanded">
              {subjectLink}
              <span class="craft-facts">
                <span>{POINT_KINDS[point.kind] ?? 'Open point'}</span>
                {raised && <span>{raised}</span>}
                {fresh && <Word tint="active">new</Word>}
              </span>
              {mode === 'outline' && target && showKey(entry.key)}
            </div>
          )}
          {read ? (
            <Fold open={current} still={reveal === entry.key}>
              {(fold) => <div {...fold}><div class="fold-lines">
                <Well who={<WriterMark author={{ kind: 'agent', agent: point.agent }} fresh={!!fresh} row uncredited />}>
                  <div class="point-evidence">{read.evidence.map((e, i) => <div class="point-ev" key={i}>
                    {e.path && <Cut code text={e.path} />}<p><Said text={e.words} /></p>
                  </div>)}</div>
                </Well>
                {read.todo && <div class="point-todo craft-fact"><span class="craft-label">To do</span><p>{read.todo}</p></div>}
                {takes}
              </div></div>}
            </Fold>
          ) : current && takes}
        </div>
      );
    }
    if (mode === 'part' && editing?.key === entry.key && pinEditor) {
      return <div key={entry.key} class="part-pin" data-board-key={entry.key}>{pinEditor}</div>;
    }
    return (
      <PinEntryRow key={entry.key} page={page} entry={entry} current={current} fresh={fresh}
        recordInfo={recordInfo} reveal={reveal} toggle={toggle}
        showKey={mode === 'outline' ? showKey(entry.key) : undefined}
        changePin={changePin} editable={mode === 'part'} groupHasCell={groupHasCell} />
    );
  };

  return (
    <div class="list-entries">
      {groups.map((group) => {
        const opened = isOpen(group);
        const writing = mode === 'part' && adding && group.elementKind
          ? (group.elementKind === 'question'
            ? (editing?.body.kind === 'question' && editing.body.at ? adding('question', editing.body.at) : null)
            : adding(group.elementKind, part))
          : null;
        const canInsertElement = mode === 'part' && insert && group.elementKind && ['step', 'state', 'look', 'decision', 'package'].includes(group.elementKind);
        const canInsertQuestion = mode === 'part' && useNote && group.elementKind === 'question';
        const canInsertNote = mode === 'part' && useNote && group.elementKind === 'note';
        const noun = group.elementKind === 'look' ? 'screen drawing' : group.elementKind;
        const topInsert = canInsertElement
          ? <InsertPlace label={'Add a ' + noun + ' at the top'} add={() => insert(group.id as PlanTool, null)} />
          : canInsertQuestion
            ? <InsertPlace label="Add a question at the top" add={() => {
                const first = group.entries[0];
                const at = first?.kind === 'element' && first.element.body.kind === 'question' && first.element.body.at || part;
                useNote(part, at, null);
              }} />
            : canInsertNote
              ? <InsertPlace label="Add a note at the top" add={() => useNote(part, undefined, null)} />
              : null;
        const afterInsert = (e: PartEntry) => {
          if (canInsertElement && e.kind === 'element') {
            return <InsertPlace label={'Add a ' + noun + ' after ' + e.element.name} add={() => insert(group.id as PlanTool, e.key)} />;
          }
          if (canInsertQuestion && e.kind === 'element') {
            return <InsertPlace label={'Add a question after ' + e.element.name} add={() => useNote(part,
              e.element.body.kind === 'question' && e.element.body.at || part, e.key)} />;
          }
          if (canInsertNote && e.kind === 'pin') {
            return <InsertPlace label={'Add a note after ' + e.item.pin!.says} add={() => useNote(part, undefined, e.key)} />;
          }
          return null;
        };
        return (
          <Section key={group.id} tool={group.tool} name={group.name} count={group.entries.length}
            open={opened || !!writing} toggle={() => toggleGroup(group)}>
            {topInsert && <div class="insert-at-top">{topInsert}</div>}
            {writing && editing?.after === null && writing}
            {(() => {
              const groupHasCell = !!group.pictures || group.entries.some(entryHasOwnCell);
              const listClass = 'entry-list' + (group.pictures ? ' entry-list-pictures' : '') + (groupHasCell ? ' entry-list-media' : ' entry-list-plain');
              return (
                <div class={listClass}>
                  {group.entries.map((e, idx) => {
                    const join = afterInsert(e);
                    return (
                      <Fragment key={e.key}>
                        {join
                          ? <div class="part-entry entry-with-join">{renderEntry(e, groupHasCell)}{join}</div>
                          : renderEntry(e, groupHasCell)}
                        {writing && idx < group.entries.length - 1 && editing?.after === e.key && writing}
                      </Fragment>
                    );
                  })}
                </div>
              );
            })()}
            {writing && (editing?.after === undefined || editing?.after === group.entries.at(-1)?.key) && writing}
          </Section>
        );
      })}
    </div>
  );
}
