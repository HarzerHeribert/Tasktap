// “Keys that say their outcome” (the owner, 2026-12-01): “what is that take back and what is what changed? … calls
// for an action a user cannot know the outcome”. Nothing in the window asks to confirm, so a key that removes or undoes
// names its thing and its result, and while the pointer or the keyboard is on it what it removes shows as about to go
// and what an undo brings back stands where it returns. After the press the way back stands at the lower left for a
// moment with ⌘Z: the service takes back a take-back too (core/tests/project_plan.rs, “a take back is taken back”).
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { PlanAuthor, ProjectRecord } from '../../../core/proto/protocol.ts';
import { agentName, call, fail, redraw } from '../page.ts';
import { spell } from '../keys.ts';
import { offer, offerStands } from './board-keys.tsx';
import { takeBack } from './plan-reader.ts';

/** The writer of a record line in words. */
export function writerOfLine(who: string) {
  return who === 'you' ? 'You' : who === 'helper' ? 'Helper' : who === 'outside' ? 'An outside writer' : who === 'external' ? 'An external agent' : agentName(who);
}
/** The writer of an entry in words, or none for the person and for an unknown writer. */
export function writerName(author?: PlanAuthor | null) {
  if (!author || author.kind === 'person') return undefined;
  if (author.kind === 'helper') return 'Helper';
  return author.agent?.trim() ? agentName(author.agent) : undefined;
}
/** The undo key's words: whose change it undoes. */
export const undoLabel = (writer?: string) => (writer === 'You' ? 'Undo your change' : writer ? 'Undo ' + writer + '’s change' : 'Undo this change');

const lines = new Map<string, Promise<ProjectRecord | null>>();
/** One line of the project's record, read on request; null when the record no longer holds it. */
export function recordLine(project: string, record: string): Promise<ProjectRecord | null> {
  const id = project + '\n' + record;
  const cached = lines.get(id);
  if (cached) return cached;
  const read = (async () => {
    let before: string | undefined;
    for (let page = 0; page < 20; page++) {
      const found: { lines: ProjectRecord[]; next: string | null } = await call('plan.record', { project_id: project, before, decisions: false });
      const line = found.lines.find((l) => l.id === record);
      if (line) return line;
      if (!found.next) break;
      before = found.next;
    }
    return null;
  })();
  lines.set(id, read);
  void read.then((l) => { if (!l) lines.delete(id); }, () => lines.delete(id));
  return read;
}
/** The record line of one write; undefined while it is read, null when the record does not hold it. */
export function useRecordLine(project: string, record: string | undefined) {
  const [line, setLine] = useState<{ record: string; line: ProjectRecord | null }>();
  useEffect(() => {
    if (!record) return;
    let here = true;
    recordLine(project, record).then((l) => here && setLine({ record, line: l }), () => here && setLine({ record, line: null }));
    return () => { here = false; };
  }, [project, record]);
  return record && line?.record === record ? line.line : undefined;
}

// The earlier sentence an undo brings back, by entry, while its key stands. A sentence that can return stacks it under
// itself unseen, so showing it while the key has the pointer or the keyboard moves nothing.
const earlier = new Map<string, string>();
const watching = new Map<string, Set<() => void>>();
export function setEarlier(project: string, key: string, was: string | undefined) {
  const id = project + '\n' + key;
  if (earlier.get(id) === was) return;
  if (was === undefined) earlier.delete(id);
  else earlier.set(id, was);
  for (const again of watching.get(id) ?? []) again();
}
/** A sentence an undo can bring back. A board keeps its faces between draws, so the sentence watches its own key. */
export function Foretold({ project, at, children }: { project: string; at: string; children: ComponentChildren }) {
  const id = project + '\n' + at;
  const [, draw] = useState(0);
  useEffect(() => {
    const again = () => draw((n) => n + 1);
    const set = watching.get(id) ?? new Set();
    watching.set(id, set.add(again));
    return () => { set.delete(again); if (!set.size) watching.delete(id); };
  }, [id]);
  const was = earlier.get(id);
  if (was === undefined) return <>{children}</>;
  return <span class="foretold" data-foretold={at}><span class="foretold-now">{children}</span><span class="foretold-was" aria-hidden="true">{was}</span></span>;
}

/** What a key changes, per entry: `leaves` the entry goes; `returns` it returns to what it held before. */
export type Foretelling = [key: string, outcome: 'leaves' | 'returns'][];
const places = (key: string) => {
  const k = CSS.escape(key);
  return `[data-board-key="${k}"],[data-element="${k}"],[data-dock-key="${k}"],.rule-row[data-key="${k}"],.canvas-entry[data-entry="${k}"],[data-foretold="${k}"],[data-point="${k}"]`;
};
/** Handlers for a key: while the pointer or the keyboard is on it, the places of what it changes show the outcome.
 *  The preview is state, not a marking made once: which key has the pointer or the keyboard, and what that key, as last
 *  drawn, would change. Every change of the page marks those places again, so a place drawn after the key (an earlier
 *  sentence that arrives a render later) or drawn anew carries the preview, and a key drawn anew under the pointer keeps
 *  it. A key that appears under a resting pointer has the pointer. The preview ends when the pointer and the keyboard
 *  have left the key, or when the key is gone and no key holds the keyboard or stands under the pointer. */
export function foretell(what: () => Foretelling | undefined, also?: (key: Element) => Element[]) {
  const telling: Telling = { what, also };
  return {
    ref: (key: Element | null) => {
      if (!key) return;
      const first = !tellings.has(key);
      tellings.set(key, telling);
      if (first && pointer && !(active?.key === key)) requestAnimationFrame(() => { if (key.isConnected && under(key)) begin(key, 'pointer'); });
      else if (active?.key === key) refresh();
    },
    onPointerEnter: (e: Event) => begin(e.currentTarget as Element, 'pointer'),
    onPointerLeave: (e: Event) => end(e.currentTarget as Element, 'pointer'),
    onFocus: (e: Event) => begin(e.currentTarget as Element, 'keyboard'),
    onBlur: (e: Event) => end(e.currentTarget as Element, 'keyboard'),
  };
}
type Telling = { what: () => Foretelling | undefined; also?: (key: Element) => Element[] };
/** What each key on the page would change, as it was last drawn. */
const tellings = new WeakMap<Element, Telling>();
/** One preview at a time: the key with the pointer or the keyboard, by which, and the places it marks. */
let active: { key: Element; by: Set<'pointer' | 'keyboard'>; marked: Map<Element, string>; watch: MutationObserver } | undefined;
/** Where the pointer rests, so a key drawn under it knows it has the pointer though no pointer event comes. */
let pointer: { x: number; y: number } | undefined;
if (typeof window !== 'undefined') {
  // A key that came under a resting pointer may never be told the pointer entered, and then is not told it left: the
  // pointer's own moves end its preview.
  const moved = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (active?.by.has('pointer') && !active.key.contains(e.target as Node)) end(active.key, 'pointer');
  };
  window.addEventListener('pointermove', moved, { capture: true, passive: true });
  window.addEventListener('pointerdown', moved, { capture: true, passive: true });
  window.addEventListener('pointerout', (e) => {
    if (e.relatedTarget) return;
    pointer = undefined;
    if (active?.by.has('pointer')) end(active.key, 'pointer');
  }, { capture: true, passive: true });
}
const under = (key: Element) => {
  const hit = pointer && document.elementFromPoint(pointer.x, pointer.y);
  return !!hit && key.contains(hit);
};
function begin(key: Element, by: 'pointer' | 'keyboard') {
  if (active?.key !== key) {
    clearForetold();
    const watch = new MutationObserver(refresh);
    watch.observe(document.body, { childList: true, subtree: true });
    active = { key, by: new Set(), marked: new Map(), watch };
  }
  active.by.add(by);
  refresh();
}
function end(key: Element, by: 'pointer' | 'keyboard') {
  if (active?.key !== key) return;
  active.by.delete(by);
  if (!active.by.size) clearForetold();
}
/** Marks again what the key with the pointer or the keyboard would change. A key drawn anew passes the preview on to the
 *  key that now holds the keyboard or stands under the pointer. */
function refresh() {
  if (!active) return;
  if (!active.key.isConnected) {
    const focused = document.activeElement, hit = pointer && document.elementFromPoint(pointer.x, pointer.y);
    const next = focused && tellings.has(focused) ? focused : active.by.has('pointer') ? keyAt(hit) : undefined;
    if (!next) return clearForetold();
    active.key = next;
    active.by = new Set([next === focused ? 'keyboard' : 'pointer']);
  }
  const telling = tellings.get(active.key), want = new Map<Element, string>();
  for (const [at, outcome] of telling?.what() ?? []) for (const el of document.querySelectorAll(places(at))) want.set(el, outcome);
  for (const el of telling?.also?.(active.key) ?? []) want.set(el, 'leaves');
  for (const el of active.marked.keys()) if (!want.has(el)) el.removeAttribute('data-outcome');
  for (const [el, outcome] of want) if (el.getAttribute('data-outcome') !== outcome) el.setAttribute('data-outcome', outcome);
  active.marked = want;
}
/** The key that foretells, if a point of the page lies in one. */
function keyAt(el: Element | null | undefined) {
  for (let at = el; at; at = at.parentElement) if (tellings.has(at)) return at;
}
function clearForetold() {
  if (!active) return;
  for (const el of active.marked.keys()) el.removeAttribute('data-outcome');
  active.watch.disconnect();
  active = undefined;
}

/** A standing key's preview at the lower left (board-keys.tsx `offer`): what its press removes or brings back shows
 *  while the pointer or the keyboard is on it. An earlier sentence it brings back is stacked unseen under the sentence
 *  for as long as the key stands, so showing it moves nothing. */
export function offered(project: string, label: string, run: () => unknown, keys: string, outcome: Foretelling, was?: { at: string; text: string }, plan = false) {
  if (was) setEarlier(project, was.at, was.text);
  const id = offer(project, label, run, keys, { preview: foretell(() => outcome), plan });
  if (!was) return;
  const drop = () => {
    if (offerStands(project, id)) setTimeout(drop, 250);
    else setEarlier(project, was.at, undefined);
  };
  setTimeout(drop, 250);
}
/** After a removal or an undo: what happened, and the key that puts it back, with ⌘Z, for a moment. */
export function wayBack(project: string, said: string, label: string, run: () => unknown) {
  offer(project, label, run, spell('⌘Z'), { said, undo: true });
}
/** The way back of a recorded write: taking back the take-back. */
export function putBack(project: string, record: string | undefined, said: string, label: string) {
  if (record) wayBack(project, said, label, () => takeBack(project, record).catch(fail).finally(redraw));
}
export const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
