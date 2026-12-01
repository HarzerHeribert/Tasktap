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
/** Handlers for a key: while the pointer or the keyboard is on it, the places of what it changes show the outcome. */
export function foretell(what: () => Foretelling | undefined, also?: (key: Element) => Element[]) {
  const show = (e: Event) => {
    const key = e.currentTarget as Element, marked: Element[] = [];
    clearForetold();
    for (const [at, outcome] of what() ?? []) for (const el of document.querySelectorAll(places(at))) { el.setAttribute('data-outcome', outcome); marked.push(el); }
    for (const el of also?.(key) ?? []) { el.setAttribute('data-outcome', 'leaves'); marked.push(el); }
    // A key that goes while it has the keyboard sends no blur: the preview ends with the key.
    const gone = new MutationObserver(() => { if (!key.isConnected) clearForetold(); });
    gone.observe(document.body, { childList: true, subtree: true });
    shown = { marked, gone };
  };
  return { onPointerEnter: show, onPointerLeave: clearForetold, onFocus: show, onBlur: clearForetold };
}
/** One preview at a time: the key with the pointer or the keyboard. */
let shown: { marked: Element[]; gone: MutationObserver } | undefined;
function clearForetold() {
  if (!shown) return;
  for (const el of shown.marked) el.removeAttribute('data-outcome');
  shown.gone.disconnect();
  shown = undefined;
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
