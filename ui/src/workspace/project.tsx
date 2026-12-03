import { DeliveryRings, UnplacedFiles } from './delivery.tsx';
import { ChallengeCount, Failed, Loading, Refused } from '../signs/index.tsx';
// “Realignment” (2026-11-28): the project surface shows what agents and the person wrote; it never asks. Every write
// holds at once and carries its writer's mark. The person changes anything in place: Return or a double-click edits
// the selected entry where it stands, Delete removes it, Go back (⌘Z) undoes the person's last write and Take back
// (⌥⌘Z) takes back an agent's new write. A revision arriving from a file or another window redraws in place and never
// requests focus.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { BoardItem, ElementBody, PlanEdit, PlanElement, PlanPage, ProjectRecord, SeenWrite, WriteReceipt } from '../../../core/proto/protocol.ts';
import { records, redraw, serves } from '../page.ts';
import { planBody, type PlanTool } from './plan-tools.ts';
import { Capture } from '../capture.tsx';
import { ProjectRecordView } from './project-record.tsx';
import { RulesView } from './project-rules.tsx';
import { ui, open, openPad, focusSession, besideOf, label } from './model.ts';
import {LivePlaces,LiveMarks,useLivePlaces,useProjectView} from './live-work.tsx';
import { carriedEntry, carry, enterCanvas, selection, selectBoard } from './board-selection.ts';
import { choosePartMode, partMode, scopeOfKey } from './part-canvas.ts';
import { showOnBoard } from './board-view.ts';
import { DocumentView } from './document.tsx';
import { ProjectStatistics, StatisticsIcon } from './statistics.tsx';
import { PartViewSwitch } from './part-canvas.tsx';
import { ProjectFacts } from './project-facts.tsx';
import { rememberVisionLine, VisionLines } from './vision.tsx';
import { BuildTable } from './build-table.tsx';
import './vision-build.css';
import { PartList } from './part-list.tsx';
import { useStages } from './stage-data.ts';
import { ProjectBoard } from './board.tsx';
import { Look } from './look.tsx';
import { PackageEntry, PackageLines, Packages } from './packages.tsx';
import { Pictures } from './picture.tsx';
import { onPart, parentOf } from './part-face.tsx';
import { ProjectStart } from './project-start.tsx';
import { Part } from './part.tsx';
import { editKey, newKey, planFor, takeBack, write, writePlan, boardOf } from './plan-reader.ts';
import { OfferKey } from './board-keys.tsx';
import { spell } from '../keys.ts';
import { RegistryRows, ownedBy, useRegistry } from './registry.tsx';
import { AuthorMark, TakeBackKey, WhatChanged, isTakeBackKey, takeBackWrite } from './authored.tsx';
import { Foretold, offered } from './outcome.tsx';
import { nounOf, nounOfElement, wayBackWords } from './change-words.ts';
import { uuid7 } from '../client.ts';
import { entryOf } from './board-pin.tsx';
import './project.css';

/** An entry being written in place: an existing one (`key`) or a new one (`key` empty) at the place it will stand.
 *  `field: 'note'` marks a note pinned to the part named by the body's `at`. */
export type Entry = { key: string; body: ElementBody; name: string; text: string; rev: number; then?: PlanTool; after?: string | null;
  field?: string; compared?: boolean; pin?: BoardItem; original?: PlanElement;
  /** A note's pinned words that say more than its sentence, edited in their own field. */
  detail?: string };
/** What a part's tool adds where the entry will stand. `note` is a note pinned to the part. */
export type Adding = ElementBody['kind'] | 'note';
type Undo = { inverse: PlanEdit; rev: number; record: string };
const undoByProject = new Map<string, Undo>();
/** The key that puts the caret into the project pane's Composer. */
export const COMPOSER_KEY = '/';
const names: Record<ElementBody['kind'], string> = { other: 'entry', purpose: 'purpose', vision: 'vision line', part: 'part', question: 'question', decision: 'decision', step: 'step', state: 'state', look: 'look', package: 'package', component: 'component', proof: 'proof', assumption: 'assumption', group: 'group', choice: 'choice' };
function prefix(body: ElementBody) {
  switch (body.kind) {
    case 'step': return 'flow/' + body.part.replace(/^part\//, '');
    case 'state': return 'states/' + body.part.replace(/^part\//, '');
    case 'question': return 'open';
    case 'decision': return 'decided';
    default: return body.kind;
  }
}
const keyFor = (page: PlanPage, body: ElementBody, name: string) => body.kind === 'purpose' ? 'purpose' :
  newKey(page.items.map((i) => i.element), prefix(body), name);
/** The core credits the writer; the window never claims an author on a write. */
const plain = ({ author: _author, ...element }: PlanElement): PlanElement => element;
/** Where a new entry of a body stands: its part, its element, or the project. */
const placeOf = (body: ElementBody) => 'part' in body ? body.part : 'at' in body ? body.at : null;

function Group({ name, count, children }: { name: string; count?: number; children: ComponentChildren }) {
  return <section class="plan-group" aria-label={name}><header><h2>{name}</h2>{!!count && <span>{count}</span>}</header>{children}</section>;
}

export function ProjectPage({ project, visible = true }: { project: string; visible?: boolean }) {
  const reader = planFor(project);
  const page = reader.page;
  const stages = useStages(page ? project : '', page?.rev);
  const [list, showList] = useState(false);
  const registry = useRegistry(project, !!page);
  const [historical, setHistorical] = useState<ProjectRecord>();
  const [challenge, setChallenge] = useState('');
  const [selected, choose] = useState('');
  const [editing, edit] = useState<Entry | null>(null);
  const [busy, setBusy] = useState('');
  // Decision 1: writes that were new when the person opened this part, selected this row or opened Vision. The core
  // has them as seen; the window keeps their sign and their Take back for the visit.
  const [visit, setVisit] = useState<{ place: string; writes: Map<string, SeenWrite> }>({ place: '', writes: new Map() });
  const locked = useRef(false);
  const scroller=useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pointed = scroller.current?.querySelector('[data-pointed-entry]');
    if (pointed) pointed.scrollIntoView({block:'nearest'});
    else scroller.current?.scrollTo(0,0);
  }, [reader.review]);
  const destination = reader.boardPoint;
  useLayoutEffect(() => {
    if (destination) { showList(false); edit(null); }
  }, [destination]);
  const [error, say] = useState('');
  // The in-place editor takes the caret where it opens; closing it gives the caret back to its row.
  const opener = useRef<{ key: string; field?: string } | undefined>(undefined);
  useLayoutEffect(() => {
    const root = scroller.current;
    if (editing) {
      const form = root?.querySelector<HTMLElement>('.entry-editor, .package-editor');
      (root?.querySelector<HTMLElement>('.flow-name[data-first]') ?? form?.querySelector<HTMLElement>('[data-first]') ?? form?.querySelector<HTMLElement>('input, textarea'))?.focus();
    } else if (opener.current !== undefined) {
      const { key, field } = opener.current;
      opener.current = undefined;
      if (document.activeElement !== document.body) return;
      const node = key ? root?.querySelector<HTMLButtonElement>('[data-step="' + CSS.escape(key) + '"]') : null;
      const row = key ? root?.querySelector('[data-element="' + CSS.escape(key) + '"]') : null;
      // A package line gives the caret back to the line it was opened from.
      ((field && row?.querySelector<HTMLElement>('[aria-label="Edit ' + CSS.escape(field) + '"]')) || node || row?.querySelector<HTMLElement>('.plan-line,button') ||
        root?.querySelector<HTMLElement>('.path-up,.project-facts button'))?.focus({preventScroll:true});
    }
  }, [editing?.key, editing?.body.kind, editing?.field, !!editing]);
  const startEditing = (entry: Entry) => { opener.current = { key: entry.key || selected, field: entry.field }; say(''); if (!entry.key) choose(''); edit(entry); };
  const stopEditing = () => { if (editing) opener.current = { key: editing.key || selected, field: editing.field }; say(''); edit(null); };
  useEffect(() => reader.listen(), [reader]);
  // Section 4 of the owner's first try: one key puts the caret into the Composer from anywhere in the project pane
  // (board, list, part), as long as the keyboard is not in a field or a terminal. Its cap stands in the field at rest.
  useEffect(() => {
    const type = (e: KeyboardEvent) => {
      if (e.key !== COMPOSER_KEY || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.isComposing) return;
      const at = e.target as Element, pane = scroller.current?.parentElement;
      if (!pane || at.closest('input,textarea,select,[contenteditable=true],.xterm,[role=menu],[popover]:popover-open')) return;
      if (at !== document.body && !pane.contains(at)) return;
      if (at === document.body && !pane.getClientRects().length) return;
      const field = pane.querySelector<HTMLTextAreaElement>('.project-composer textarea');
      if (!field) return;
      e.preventDefault();
      field.focus();
    };
    window.addEventListener('keydown', type);
    return () => window.removeEventListener('keydown', type);
  }, []);
  useEffect(() => { reader.unread = false; }, [reader, page]);
  const run = async (key: string, action: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(key);
    say('');
    try { await action(); }
    catch (e) { say(e instanceof Error ? e.message : String(e)); }
    finally { locked.current = false; setBusy(''); }
  };
  const focusPath = useRef(false);
  useLayoutEffect(() => {
    if (!focusPath.current) return;
    focusPath.current = false;
    // A part's canvas takes the keyboard itself (its Escape leaves for the board); a page without one gives it to the
    // way back.
    scroller.current?.querySelector<HTMLElement>(canvasView ? '.project-board' : '.path-up,.project-board')?.focus({preventScroll:true});
  },[reader.review, challenge]);
  const to = (place?: string) => {
    focusPath.current = true;
    setChallenge('');
    setHistorical(undefined);
    reader.review = place;
    reader.boardPoint = undefined;
    choose(''); edit(null); redraw();
  };
  // “Many views”: arriving at the Board from another reading of the plan, the entry selected there is found on the
  // board: on the project board where it stands there, or on its part's canvas, opened. An entry no board shows
  // (a package, a question) stays selected for the readings that show it.
  const arriveOnBoard = () => {
    to();
    const key = carriedEntry(project), now = planFor(project).page;
    if (!key || !now) return;
    const scope = scopeOfKey(now, key);
    if (!scope && !boardOf(now).some((i) => i.key === key)) return;
    if (!scope && selection(project).length === 1 && selection(project)[0] === key) return;
    showOnBoard(project, key);
  };
  const up = () => {
    if (historical) return setHistorical(undefined);
    if (editing) return stopEditing();
    if (selected) return select('');
    if (challenge) return setChallenge('');
    if (reader.review === 'rules' || reader.review === 'record' || reader.review === 'document' || reader.review === 'statistics') return arriveOnBoard();
    const item = page?.items.find(i => i.element.key === reader.review)?.element;
    if (item?.body.kind !== 'package') return to();
    const part = item.body.part;
    to(page?.items.some(i => i.element.key === part) ? part : 'build');
  };
  useLayoutEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.key !== 'Escape' || ui.sheet || !(editing || reader.review || selected)) return;
      const el = event.target as Element;
      if (el.closest('.xterm,[role=menu],.surface-menu,.terminal-find,.project-board')) return;
      const pane = scroller.current?.closest('.pane');
      if (pane && !pane.contains(el) && !pane.classList.contains('focus')) return;
      if (!editing && el.matches('input,textarea,[contenteditable=true]')) return;
      event.preventDefault(); up();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  });
  const issue = error || reader.error;
  const elements = page?.items.map((i) => i.element) ?? [];
  const get = (key: string) => elements.find((e) => e.key === key);
  const pointed = reader.review ? get(reader.review) : undefined;
  const pointedPart = pointed && (pointed.body.kind === 'part' ? pointed.key : pointed.body.kind === 'package' ? pointed.body.part : '');
  const showLook = !destination && reader.review === 'look';
  // A part the person adds opens as its own page, its name and sentence written where they will stand.
  const freshPart = editing && !editing.key && editing.body.kind === 'part' ? editing : undefined;
  // “Same page”: a point on the board of a part's canvas keeps that part open.
  const part: PlanElement | undefined = reader.boardPoint && reader.review !== pointedPart ? undefined : get(pointedPart || '') ??
    (freshPart && { key: '', name: freshPart.name, text: freshPart.text, body: freshPart.body, pictures: [] });
  const stage = reader.review === 'vision' || reader.review === 'build' ? reader.review : 'plan';
  const live = useLivePlaces(project, page);
  // “Same page”, 3.3: a part opens as its canvas, or as its List when the person chose it or nothing is drawn there. A
  // selection belongs to the canvas it was made on.
  const canvasView = !!part?.key && pointed?.key === part.key && challenge !== part.key && partMode(project, page, part.key) === 'canvas';
  enterCanvas(project, part?.key ?? '');
  const boardKeys = (!reader.review && !list) || canvasView || reader.review === 'rules' ? selection(project) : [];
  const picture = reader.review?.startsWith('picture/') ? reader.review.slice('picture/'.length) : undefined;
  const entry = editing?.key || selected || picture || (pointed && pointed.body.kind !== 'part' ? pointed.key : '');
  const keys = entry ? [entry] : boardKeys;
  let viewPart = part?.key || null;
  if (!viewPart && keys.length === 1) {
    const key = keys[0]!;
    const item = picture ? elements.find(e => e.pictures.some(p => p.file === picture)) : get(key);
    viewPart = item?.body.kind === 'part' ? item.key : boardOf(page).find(i => i.key === key)?.part ??
      page?.challenges?.find(p => 'challenge/' + p.id === key)?.part ?? null;
    if (!viewPart && item && page) viewPart = elements.find(e => e.body.kind === 'part' && onPart(item, e.key, page.items))?.key ?? null;
  }
  useProjectView(project, {
    stage: !page?.items.length && !reader.review ? 'vision' : stage,
    part: viewPart, entries: keys,
  }, visible);
  // Decision 1: opening a part acknowledges what is new in it; opening Vision, the four lines. The visit keeps those
  // signs for as long as the person stays.
  const visitPlace = part?.key ? 'part:' + part.key : stage === 'vision' ? 'vision' : '';
  useEffect(() => {
    if (!page) return;
    const keys = !visitPlace ? [] : visitPlace === 'vision' ? ['purpose', 'vision/for-whom', 'vision/done-when', 'vision/left-out'] : [
      part!.key, ...elements.filter((e) => onPart(e, part!.key, page.items)).map((e) => e.key),
      ...(page.challenges ?? []).filter(p => p.part === part!.key).map(p => 'challenge/' + p.id),
      ...boardOf(page).filter((i) => i.part === part!.key).map((i) => i.key),
      ...boardOf(page, part!.key).map((i) => i.key),
    ];
    const writes = reader.acknowledge(keys);
    setVisit((was) => {
      if (!writes.length && was.place === visitPlace) return was;
      const kept = was.place === visitPlace ? new Map(was.writes) : new Map<string, SeenWrite>();
      for (const w of writes) kept.set(w.at, w);
      return { place: visitPlace, writes: kept };
    });
  }, [visitPlace, page?.rev, page?.unseen?.length]);
  /** The newest write still shown as new at this entry: the core's unseen one, or one this visit acknowledged. */
  const newWrite = (key: string) => {
    const write = reader.newWrites(key).at(-1) ?? visit.writes.get(key);
    if (!write) return;
    if ((get(key)?.author ?? boardOf(page).find(i => i.key === key)?.pin?.author)?.kind === 'person') return undefined;
    return write;
  };
  const select = (key: string) => {
    if (editing) edit(null);
    choose(key);
    carry(project, key);
    const writes = key ? reader.acknowledge([key]) : [];
    if (writes.length) {
      setVisit((was) => {
        const kept = new Map(was.writes);
        for (const w of writes) kept.set(w.at, w);
        return { place: was.place, writes: kept };
      });
    }
  };
  // The selected entry answers its keys even where a press does not focus the row (WebKit leaves the focus on the
  // page): Return edits it in place, Delete removes it, ⌥⌘Z takes back an agent's new write.
  useLayoutEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!selected || editing || event.defaultPrevented || event.isComposing || ui.sheet) return;
      const at = event.target as Element;
      if (at !== document.body && (!scroller.current?.contains(at) || at.closest('input,textarea,[contenteditable=true],.xterm,[role=menu],.project-board,.tool-tray'))) return;
      const entry = page?.items.find((i) => i.element.key === selected)?.element;
      if (event.key === 'Enter' && at.closest('button')) return;
      if (!scroller.current?.getClientRects().length) return;
      const fresh = newWrite(selected);
      if (isTakeBackKey(event) && fresh) { event.preventDefault(); void takeBackWrite(project, fresh); return; }
      if (!entry) return;
      if (event.key === 'Enter' && !event.shiftKey && !event.metaKey) { event.preventDefault(); editExisting(entry, entry.key === part?.key ? 'text' : undefined); }
      else if ((event.key === 'Delete' || event.key === 'Backspace') && !event.metaKey && entry.body.kind !== 'purpose') { event.preventDefault(); void remove(entry); }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  if (!page) return <div class="project-page"><article>{issue
    ? <><Failed>{issue} <button class="btn" onClick={() => void reader.read()}>Read plan again</button></Failed>
      {reader.errorDetails && <details><summary>Details</summary>{reader.errorDetails}</details>}</>
    : <Loading label="Reading project plan" />}</article></div>;
  const remember = (key: string, receipt: Pick<WriteReceipt, 'record' | 'rev'>, after?: PlanElement) => {
    if (rememberVisionLine(page,key,after,receipt.rev)) return;
    const original = get(key);
    const undo: Undo = { rev: receipt.rev, record: receipt.record, inverse: original ? write(plain(original)) : { kind: 'remove', at: key } };
    undoByProject.set(project, undo);
    // Section 1 of the owner's first try: the way back stands at the lower left for a moment after the change
    // (board-keys.tsx), and ⌘Z takes it while it stands. A later change of the plan ends it. “Keys that say their
    // outcome”: it names the entry and what the press does to it, and shows that in place before the press.
    const noun = after ? nounOfElement(after) : nounOf(page, key);
    const { label, outcome } = wayBackWords(noun, original, after);
    offered(project, label, () => {
      const now = planFor(project).page;
      if (!now || undoByProject.get(project) !== undo || undo.rev !== now.rev) return;
      return run(editKey(undo.inverse), async () => {
        await takeBack(project, undo.record); undoByProject.delete(project);
      });
    }, spell('⌘Z'), outcome, original && after && original.text !== after.text ? { at: key, text: original.text } : undefined, true);
  };
  /** Start the in-place entry a tool adds, at the place it will stand. */
  const add = (body: ElementBody, then?: PlanTool, rev = page.rev, after?: string | null) =>
    startEditing({ key: '', body, name: '', text: '', rev, then, after });
  const usePlanTool = (tool: PlanTool, at: string | null, rev = page.rev, after?: string | null) => {
    const place = at ?? undefined;
    // “Same page”: an entry written by hand in a part is written in its List, where it then stands.
    if (at) choosePartMode(project, at, 'list');
    if (place !== reader.review) to(place);
    if (tool === 'challenge') { setChallenge(at ?? ''); return; }
    if (!at && (tool === 'look' || tool === 'decision')) to('details');
    const body = planBody(tool, at);
    if (at && after === undefined) after = elements.filter(e => e.body.kind === body.kind && placeOf(e.body) === at).at(-1)?.key ?? null;
    add(body, undefined, rev, after);
  };
  /** Note in a part's rail: a question or mark at the selected entry, or a note pinned to the part. */
  const useNote = (at: string, entry?: string, after?: string | null) => entry
    ? startEditing({ key: '', body: { kind: 'question', at: entry }, name: '', text: '', rev: page.rev, after })
    : startEditing({ key: '', body: { kind: 'decision', at }, name: '', text: '', rev: page.rev, field: 'note', after });
  const save = (form: Entry) => run(form.key || 'new', async () => {
    if (form.field === 'note' || form.pin) return saveNote(form);
    let body = form.body;
    if (body.kind === 'package') {
      const p=body.package;
      const lines=(v:string[])=>v.map(s=>s.trim()).filter(Boolean);
      body={...body,package:{...p, not_handling:lines(p.not_handling),cleared_first:lines(p.cleared_first),pieces_to_reuse:lines(p.pieces_to_reuse),depends_on:lines(p.depends_on)}};
    }
    const text = form.text.trim();
    const name = body.kind === 'question' || (body.kind === 'decision' && (!form.original || form.original.name === form.original.text)) ? text : body.kind === 'purpose' ? 'Purpose' : form.name.trim();
    if (!text || !name) throw new Error(!text ? 'The sentence is empty.' : 'The name is empty.');
    const key = form.key || keyFor(page, body, name);
    // A new package put among its part's packages reads there in every window: it follows the one before it, or its part.
    const placed: ElementBody = !form.key && body.kind === 'package' && form.after !== undefined ? { ...body, follows: form.after ?? body.part } : body;
    const element = { key, body: placed, name, text, pictures: form.original?.pictures ?? [] };
    let receipt: Pick<WriteReceipt, 'record' | 'rev'>;
    if (!form.key && form.after !== undefined && body.kind !== 'package') {
      // The board transaction inserts into the same Markdown block order used by the command.
      const order = elements.map(e => e.key);
      const first = elements.find(e => e.body.kind === body.kind && placeOf(e.body) === placeOf(body));
      const index = form.after ? order.indexOf(form.after) + 1 : first ? order.indexOf(first.key) : order.length;
      order.splice(index, 0, key);
      receipt = await reader.editBoard([], [], form.rev, [write(element)], order);
    } else receipt = await writePlan(project, write(element), form.rev);
    remember(key, receipt, element);
    opener.current = { key, field: form.field };
    edit(null);
    if (form.then) usePlanTool(form.then, key, receipt.rev);
    else if (!form.key && body.kind === 'part') to(key);
    else if (part) select(key);
  });
  // A note on the part is a board note pinned to the part's card, so the board shows it beside the card too.
  async function saveNote(form: Entry) {
    const words = form.text.trim();
    const at = placeOf(form.body);
    if (!words || !at) throw new Error('The note is empty.');
    if (form.pin?.pin) {
      // The field is the sentence; a note's detail keeps its own words, and without them the note is its sentence.
      const pin = form.pin.pin, detail = form.detail?.replace(/^\n+|\s+$/g, '');
      const body = pin.body.kind === 'note' ? {...pin.body, words: detail || words} : pin.body;
      await reader.editBoard([{...form.pin,pin:{...pin,says:words,body}}],[],form.rev);
      edit(null); return;
    }
    const card = boardOf(page).find((i) => i.key === at);
    const near = boardOf(page).filter((i) => i.part === at).length;
    // A note put among its part's notes reads there in every window: it follows the one before it, or its part.
    const pin: BoardItem = { key: 'pin/' + uuid7(), x: (card?.x ?? 0) + near * 24, y: (card?.y ?? 0) + 260 + near * 24, part: at,
      pin: { agent: null, says: words, body: { kind: 'note', words }, ...(form.after !== undefined ? { follows: form.after ?? at } : {}) } };
    await reader.editBoard([pin], [], form.rev);
    select(pin.key); edit(null);
  }
  const remove = (e: PlanElement) => run(e.key, async () => {
    const receipt = await writePlan(project, { kind: 'remove', at: e.key }, page.rev);
    remember(e.key, receipt);
    choose('');
  });
  const editorFor = (form: Entry) => {
    const stale = form.rev !== page.rev;
    const kind = form.body.kind;
    const note = form.field === 'note';
    const inFlow = !!part && kind === 'step';
    const named = !form.pin && !note && !inFlow && !['purpose', 'question', 'vision', 'decision'].includes(kind) && !(part?.key && kind === 'part' && form.field === 'text');
    const field = form.pin ? 'Sentence' : note ? 'Note' : kind === 'step' || kind === 'part' || kind === 'look' ? 'Description' : names[kind][0]!.toUpperCase() + names[kind].slice(1);
    const current = form.key ? get(form.key) : undefined;
    const currentPin = form.pin && boardOf(page).find(i => i.key === form.key);
    return <form class="entry-editor" data-element={form.key || undefined} data-adding={form.key ? undefined : note ? 'note' : kind}
      aria-label={form.key ? 'Edit ' + (form.name || names[kind]) : 'New ' + (note ? 'note' : names[kind])}
      onSubmit={(e) => { e.preventDefault(); if (!stale || !form.key) void save(form); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); stopEditing(); }
        if (inFlow && e.key === 'Tab' && e.shiftKey && e.target instanceof HTMLTextAreaElement) {
          e.preventDefault(); scroller.current?.querySelector<HTMLInputElement>('.flow-name')?.focus();
        }
        if (e.key === 'Enter' && !e.shiftKey && e.target instanceof HTMLTextAreaElement) { e.preventDefault(); e.currentTarget.requestSubmit(); }
      }}>
      {named && <input class="entry-name" aria-label="Name" placeholder={kind === 'step' ? 'Step name' : names[kind][0]!.toUpperCase() + names[kind].slice(1) + ' name'} data-first={form.field !== 'text' || undefined}
        value={form.name} onInput={(e) => edit({ ...form, name: e.currentTarget.value })} />}
      <textarea class="entry-text" rows={1} aria-label={field} placeholder={field}
        data-first={!named || form.field === 'text' || undefined}
        value={form.text} onInput={(e) => edit({ ...form, text: e.currentTarget.value })} />
      {form.detail !== undefined && <textarea class="entry-more" rows={1} aria-label="Detail" placeholder="Detail"
        value={form.detail} onInput={(e) => edit({ ...form, detail: e.currentTarget.value })} />}
      {form.body.kind === 'look' && <input class="entry-theme" aria-label="Theme file" placeholder="ui/src/tokens.css"
        value={form.body.tokens ?? ''} onInput={(e) => form.body.kind === 'look' && edit({ ...form, body: { ...form.body, tokens: e.currentTarget.value || null } })} />}
      {stale && form.key ? <Refused>{form.name || names[kind]} changed while you were editing. <button type="button" class="btn" onClick={() => {
        edit({ ...form, rev: page.rev, compared: true, original: current ?? form.original, pin: currentPin ?? form.pin });
      }}>Compare edits</button></Refused> : form.compared && (current || currentPin) && <section class="edit-comparison" aria-label="Current wording">
        <h3>Current wording</h3><p>{current?.name}</p><p>{current?.text ?? currentPin?.pin?.says}</p></section>}
      {error && <Refused>{error}</Refused>}
      <div class="plan-actions">
        <button class="btn" aria-label="Keep" disabled={!!busy || !form.text.trim() || ((named || inFlow) && !form.name.trim()) || (stale && !!form.key)}>Keep<kbd>↩</kbd></button>
        <button class="btn" aria-label="Cancel" type="button" onClick={stopEditing}>Cancel<kbd>esc</kbd></button>
      </div>
    </form>;
  };
  function editPackage(form: Entry) {
    const body = form.body;
    if (body.kind !== 'package') return null;
    const stale = form.rev !== page!.rev && !!form.key;
    return <form class="package-editor" aria-label={form.key ? 'Edit package' : 'New package'} data-element={form.key || undefined}
      onSubmit={e => { e.preventDefault(); if (!stale) void save(form); }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); stopEditing(); }
        if (e.key === 'Enter' && !e.shiftKey && e.target instanceof HTMLTextAreaElement) {
          e.preventDefault(); e.currentTarget.requestSubmit();
        }
      }}>
      <PackageLines name={form.name} outcome={form.text} value={body.package}
        focus={form.field} change={(name,text,fields) => edit({...form,name,text,body:{...body,package:fields}})}/>
      {error && <Failed>{error}</Failed>}
      {stale && <p role="status">The package brief changed.</p>}
      <div class="plan-actions">
        <button class="key" disabled={!!busy || stale || !form.name.trim() || !form.text.trim()}>Save</button>
        <button type="button" class="btn" onClick={stopEditing}>{stale ? 'Read current brief' : 'Cancel'}</button>
      </div>
    </form>;
  }
  /** The in-place editor of a new entry, where `kind` entries at `at` stand; null when nobody adds one there. */
  const adding = (kind: Adding, at: string | null) => {
    if (!editing || editing.key) return null;
    const note = editing.field === 'note';
    if (kind === 'note' ? !note : note || editing.body.kind !== kind) return null;
    if (placeOf(editing.body) !== at) return null;
    return editing.body.kind === 'package' ? editPackage(editing) : editorFor(editing);
  };
  const editExisting = (e: PlanElement, field?: string) =>
    startEditing({ key: e.key, body: e.body, name: e.name, text: e.text, rev: page.rev, field, original: e });
  /** One entry of the plan as a row. Pressing selects it; Return or a double-click edits it in place; Delete removes
   *  it; ⌥⌘Z takes back an agent's new write while its sign stands. */
  function row(e: PlanElement, pictures = e.pictures, section?: string, more?: ComponentChildren): ComponentChildren {
    if (editing?.key === e.key && (e.key || freshPart)) return editing.body.kind === 'package' ? <div key={e.key} class="plan-row package-brief">{editPackage(editing)}</div>
      : <div key={e.key || 'new'} class="plan-row">{editorFor(editing)}</div>;
    if (e.key === reader.review && !get(e.key)) return null;
    const current = selected === e.key;
    const pointCount = page!.challenges?.filter(p=>p.at===e.key && p.resolution.state==='open').length ?? 0;
    const partHeading = part?.key === e.key;
    // The List's outline reads entries as the part view does; its steps carry their names, since no flow picture stands above them.
    const outline = section === 'outline-entry', summary = section === 'part-entry' || outline;
    const readsAsSentence = summary || partHeading || e.body.kind === 'decision' || (!!section && section.toLowerCase() === e.name.trim().toLowerCase());
    const fresh = newWrite(e.key);
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.metaKey) { event.preventDefault(); editExisting(e, partHeading ? 'text' : undefined); }
      else if ((event.key === 'Delete' || event.key === 'Backspace') && !event.metaKey && e.body.kind !== 'purpose') { event.preventDefault(); void remove(e); }
      else if (isTakeBackKey(event) && fresh) { event.preventDefault(); void takeBackWrite(project, fresh); }
    };
    // “Craft”: in the List, a package in the form of the purpose (packages.tsx).
    if (e.body.kind === 'package' && outline) return <PackageEntry key={e.key} page={page!} element={e} selected={current} fresh={!!fresh}
      select={() => select(current ? '' : e.key)} edit={() => editExisting(e)} open={() => to(e.key)} onKeyDown={keys}
      keys={<><button type="button" class="btn" onClick={() => editExisting(e)}>Change</button>
        {fresh && <><TakeBackKey project={project} write={fresh} name={e.name}/><WhatChanged project={project} write={fresh} now={e.text}/></>}{more}</>}/>;
    if (e.body.kind === 'package' && !summary) return <div key={e.key} data-element={e.key} data-live={live.has(e.key) || undefined} class={'plan-row package-brief' + (current ? ' selected' : '')}>
      <LiveMarks at={e.key}/>
      <PackageLines name={e.name} outcome={e.text} value={e.body.package} author={e.author} fresh={!!fresh}
        delivery={section !== 'package-in-list' && <DeliveryRings page={page} at={e.key}/>} start={field => editExisting(e, field)}/>
      {pictures.length > 0 && <Pictures project={project} at={e.key} rev={page!.rev} pictures={pictures}/>}
    </div>;
    return <div key={e.key} data-element={e.key} data-live={live.has(e.key) || undefined} class={'plan-row' + (summary ? ' summary-row' : '') + (current ? ' selected' : '') + (busy === e.key ? ' changing' : '')}>
      <LiveMarks at={e.key}/>
      <button type="button" class="plan-line" tabIndex={0} title={e.name === e.text ? e.name : e.name + ' — ' + e.text} aria-expanded={current}
        aria-keyshortcuts="Enter Delete" onClick={() => select(current ? '' : e.key)} onDblClick={() => editExisting(e, partHeading ? 'text' : undefined)}
        onKeyDown={keys}>
        <span class="mark-column"><AuthorMark author={e.author} fresh={!!fresh}/></span>
        <span class={e.body.kind === 'purpose' ? 'purpose' : 'sentence'}>{readsAsSentence || e.body.kind === 'purpose' || e.body.kind === 'question' ? (summary && [...(outline ? ['step'] : []),'state','package','look'].includes(e.body.kind) && e.name !== e.text ? <><span class="entry-title">{e.name}</span>{e.text}</> : <Foretold project={project} at={e.key}>{e.text}</Foretold>) : e.name}</span>
        <span class="row-trailing">{!partHeading && <ChallengeCount count={pointCount}/>}<span class="entry-end">
          {!(summary && !outline && e.body.kind === 'step') && <DeliveryRings page={page} at={e.key}/>}</span></span>
      </button>
      {(current || !!part || showLook || reader.review === e.key) && <>
        {!readsAsSentence && e.body.kind !== 'purpose' && e.body.kind !== 'question' && e.text !== e.name && <p>{e.text}</p>}
        {!showLook && e.body.kind === 'look' && e.body.tokens && <code>{e.body.tokens}</code>}
        {pictures.length > 0 && !(showLook && e.body.kind === 'look') && <Pictures project={project} at={e.key} rev={page!.rev} pictures={pictures} />}
      </>}
      {current && <div class="row-keys">
        <button type="button" class="btn" onClick={() => editExisting(e, partHeading ? 'text' : undefined)}>Change</button>
        {summary && e.body.kind === 'package' && <button type="button" class="btn open-package" onClick={() => to(e.key)}>Open package</button>}
        {fresh && <>
        <TakeBackKey project={project} write={fresh} name={e.name}/>
        <WhatChanged project={project} write={fresh} now={e.text}/></>}
        {more}
      </div>}

    </div>;
  }
  const of = (kind: ElementBody['kind']) => elements.filter((e) => e.body.kind === kind);
  const looks = of('look').filter((e) => !parentOf(e));
  const purpose = of('purpose')[0];
  const parts = of('part');
  const onBoard = !part && !showLook && !reader.review && (!!purpose || parts.length > 0 || !!boardOf(page).length);
  const back = () => to();
  const projectName = records.projects.get(project)?.name ?? 'Project';
  const path = (name:string, parent='Board', leave=back, view?: ComponentChildren) => <header class="part-heading path-heading">
    <h1 aria-label={name}><button onClick={back} title={projectName}>{projectName}</button><span aria-hidden="true">›</span><span class="path-name" title={name}>{name}</span></h1>
    {view}<button class="path-up" onClick={leave}><kbd>esc</kbd>{parent}</button></header>;
  const chooseView = (key: string) => (mode: 'canvas' | 'list') => { choosePartMode(project, key, mode); redraw(); };
  const atRoot = !part && !showLook && (!reader.review || stage !== 'plan');
  const hasRules = elements.some(e => e.body.kind === 'decision' || e.body.kind === 'assumption');
  const stageHead = atRoot && <header class="stage-head">
    <h1 class="sr">{projectName}</h1>
    {page && <ProjectFacts page={page} building={stage === 'build'} openBuild={() => to('build')}/>}
    {(!!parts.length || page.record_version || hasRules) && <nav class="plan-view-switch" aria-label="Plan view">
      {!!parts.length && <>{[false,true].map(asList => <button type="button" key={String(asList)}
        aria-pressed={stage === 'plan' && list === asList} onClick={() => { const fromList = list; showList(asList); if (!asList && fromList) arriveOnBoard(); else to(); }}>{asList ? 'List' : 'Board'}</button>)}</>}
      {!!page.document?.length && <button type="button" onClick={() => to('document')}>Document</button>}
      {hasRules && <button type="button" onClick={() => to('rules')}>Rules</button>}
      {page.record_version && <button type="button" onClick={() => to('record')}>Record</button>}
      {serves('usage.read') && <><span class="plan-view-apart" aria-hidden="true"/><button type="button" class="plan-view-stats" onClick={() => to('statistics')}><StatisticsIcon/>Statistics</button></>}
    </nav>}
  </header>;
  const openRecord = (line: ProjectRecord) => {
    if (historical) { setHistorical(undefined); return; }
    // The line's entry becomes the selection the other readings open on.
    if (get(line.place) || /^(pin|challenge|picture)\//.test(line.place)) carry(project, line.place);
    const point = page.challenges?.find(p => 'challenge/' + p.id === line.place);
    if (point) { to(point.part); setChallenge(point.part); return; }
    if (line.tool === 'Vision' && get(line.place)) return to('vision');
    if (line.place.startsWith('picture/') && elements.some(e => e.pictures.some(pic => 'picture/' + pic.file === line.place))) return to(line.place);
    if (line.place === 'pad') return openPad(project);
    if (line.place.startsWith('pin/') && boardOf(page).some(i => i.key === line.place)) {
      to(); reader.boardPoint = line.place; showList(false); redraw(); return;
    }
    if (get(line.place) || line.place === 'registry') return to(line.place);
    if (line.place.startsWith('thought/')) {
      const thought = records.thoughts.get(line.place.slice(8));
      if (thought?.session_id && thought.phase === 'working' && focusSession(thought.session_id)) return;
      if (thought) return open({kind:'review',thought:thought.id,report:true});
    }
    if (line.place.startsWith('session/') && focusSession(line.place.slice(8))) return;
    setHistorical(line);
  };
  const details = reader.review === 'details';
  const single = reader.review && !details ? get(reader.review) : undefined;
  return <LivePlaces.Provider value={live}><div ref={scroller} class={'project-page'+((onBoard&&!list)||canvasView?' board-page':'')} role="tabpanel" aria-label="Project" onMouseDown={(e) => {
    // A pointer can review the plan beside a shell without ending typing there.
    // Tab still reaches every control, and starting an edit focuses its field.
    if (document.activeElement?.closest('.xterm') && (e.target as Element).closest('button')) e.preventDefault();
  }}>{stageHead}{canvasView && path(part!.name, 'Board', back, <PartViewSwitch mode="canvas" choose={chooseView(part!.key)}/>)}{atRoot && !reader.review && <UnplacedFiles activity={page.activity}/>}<article>
    {stages.error && !(onBoard && list) && <Failed>{stages.error} <button class="btn" onClick={stages.reload}>Read the parts again</button></Failed>}
    {!editing && issue && <Failed>{issue} {reader.error && <button class="btn" onClick={() => void reader.read()}>Read plan again</button>}</Failed>}
    {issue === reader.error && reader.errorDetails && <details><summary>Details</summary>{reader.errorDetails}</details>}
    {stage === 'vision' ? <section aria-label="Vision">
      {page.items.length ? <VisionLines page={page} fresh={visit.writes}/> : <ProjectStart page={page}/>}
      <div class="view-foot"><OfferKey project={project}/></div>
    </section> : stage === 'build' ? <BuildTable key={project} page={page} open={to}/> : reader.review === 'rules' ? <RulesView key={project} project={project} name={projectName} page={page} back={arriveOnBoard}/> : reader.review === 'record' ? <ProjectRecordView key={project} project={project} name={projectName}
      version={page.record_version} back={arriveOnBoard} historical={historical} visit={openRecord}/> : reader.review === 'statistics' ? <ProjectStatistics key={project} project={project} name={projectName} back={arriveOnBoard}/> : reader.review === 'document' ? <DocumentView key={project} project={project} name={projectName}
      page={page} back={arriveOnBoard} open={to} openList={() => { showList(true); to(); }}/> : showLook ? <>
      {path('Look')}
      <Look project={project} page={page} looks={looks} expanded row={row}/>
      {adding('look', null)}
    </> : reader.review === 'registry' ? <>
      {path('Code registry')}
      <RegistryRows page={page} registry={registry} all/>
    </> : reader.review?.startsWith('picture/') ? <>
      {path('Picture')}
      {elements.map(e=><Pictures project={project} at={e.key} rev={page.rev} pictures={e.pictures.filter(pic=>'picture/'+pic.file===reader.review)} />)}
    </> : single && !['part','package'].includes(single.body.kind) ? <>
      {path(single.name)}
      {row(single)}
    </> : canvasView ? <ProjectBoard key={project + '\n' + part!.key} scope={part!.key} caption={part} page={page} openPart={to}
        addPart={then=>add({kind:'part'},then)} usePlanTool={usePlanTool} status={() => undefined} fresh={key => !!newWrite(key)} leave={back}/>
    : part ? <Part key={part.key || 'new'} view={part.key ? chooseView(part.key) : undefined}
      editing={editing} change={editExisting}
      changePin={pin => {
        const entry = entryOf(pin);
        startEditing({key:pin.key,pin,field:'note',body:{kind:'decision',at:part.key},name:'',text:entry?.sentence ?? pin.pin?.says ?? '',
          detail:pin.pin?.body.kind === 'note' ? entry?.words ?? '' : undefined,rev:page.rev});
      }}
      pinEditor={editing?.pin && editorFor(editing)}
      stepName={editing?.body.kind === 'step' && <input type="text" class="flow-name" aria-label="Step name" placeholder="Step name"
        data-first={editing.field !== 'text' || undefined} data-new={!editing.key || undefined} value={editing.name}
        onInput={event => edit({...editing, name: event.currentTarget.value})}
        onKeyDown={event => {
          event.stopPropagation();
          if (event.isComposing) return;
          if (event.key === 'Escape') { event.preventDefault(); stopEditing(); }
          if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
            event.preventDefault(); scroller.current?.querySelector<HTMLTextAreaElement>('.entry-editor textarea')?.focus();
          }
        }}/>}
      initialPackage={pointed && pointed.body.kind === 'package' ? pointed.key : undefined} part={part} page={page} registry={registry}
      back={back} openPackage={to} row={row} adding={adding} useTool={(tool, at, after) => usePlanTool(tool, at, page.rev, after)} useNote={useNote} selected={selected} select={select}
      challenge={!!part.key && challenge === part.key} newWrite={newWrite} editingPackage={editing?.body.kind === 'package' ? editing.key || undefined : undefined}/> : pointed && pointed.body.kind === 'package' ? <>
      {path(pointed.name,'Build',()=>to('build'))}
      <Packages page={page} elements={[pointed]} initial={pointed.key} editing={editing?.key || undefined} row={row}/>
    </> : <>
      {!onBoard && !purpose && <ProjectStart page={page}/>}
      {onBoard && list && !!parts.length && <PartList page={page} facts={stages.facts} error={stages.error} retry={stages.reload} open={to}
        selected={selected} select={select} row={row} newWrite={newWrite} toBoard={() => { showList(false); to(); }}/>}
      {onBoard && list && !!parts.length && <div class="view-foot"><OfferKey project={project}/></div>}
      {onBoard && (!list || !parts.length) && <ProjectBoard key={project} page={page} openPart={to}
        addPart={then=>add({kind:'part'},then)} usePlanTool={usePlanTool}
        details={()=>{reader.review='details';selectBoard(project,[]);}}
        status={key=>ownedBy(registry.entries,page,key).some(r=>r.ownership.kind==='changed_outside')?'Changed outside Tasktap':undefined}>
        {purpose && !parts.length && <ProjectStart page={page} purpose={purpose.text}/>}
      </ProjectBoard>}
      {details && <>{path('Project details')}
      {(looks.length > 0 || adding('look', null)) && <section aria-label="Look"><Look project={project} page={page} looks={looks} open={() => {reader.review='look';redraw();}} row={row}/>{adding('look', null)}</section>}
      <div class="plan-decisions">
      {of('question').length > 0 && <Group name="Open questions" count={of('question').length}>{of('question').map(e=>row(e))}</Group>}
      {(of('decision').length > 0 || adding('decision', null)) && <Group name="Decided" count={of('decision').length}>{of('decision').map(e=>row(e))}{adding('decision', null)}</Group>}
      </div>
      {!!parts.length && <RegistryRows page={page} registry={registry} />}
      <RegistryRows page={page} registry={registry} changes /></>}
    </>}
  </article></div>
    {(onBoard || (part && part.key) || reader.review === 'rules') && !editing && !ui.sheet && (() => {
      // Asking an agent about a thing is the Composer with that thing selected. Beside the terminal Open beside paired
      // it with, the Composer addresses that terminal's session, about the entries selected here: with nothing
      // selected inside a part, the part itself. On a part's canvas the boards and entries selected there are the chip.
      const paired = besideOf(project), picked = selection(project);
      const at = canvasView ? (picked.length ? undefined : part!.key)
        : part ? (selected && get(selected) ? selected : pointed?.body.kind === 'package' ? pointed.key : part.key) : undefined;
      const about = picked.length ? picked : at ? [at] : list && selected ? [selected] : [];
      return <div class="project-composer">
        <Capture key={(part?.key ?? 'board') + (paired ? ' ' + paired.session : '')} raised weights line="Task" part={at} project={project} shortcut={COMPOSER_KEY}
          session={paired?.session} beside={paired && { title: label(paired.terminal), about }}
          agents={() => open({ kind:'settings', at:'agents' })} speech={() => open({ kind:'settings', at:'voice' })} />
      </div>;
    })()}</LivePlaces.Provider>;
}
