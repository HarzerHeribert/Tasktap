// “Keys that say their outcome” (the owner, 2026-12-01): a key names its thing and its result, and What changed is a
// real comparison. These are the words for both: the noun of an entry, the words that differ between two sentences,
// and the one statement that says what else a write changed when its sentence stayed.
import type { BoardItem, ElementBody, PlanEdit, PlanElement, PlanPage, RecordedBlock } from '../../../core/proto/protocol.ts';
import { blockSentence } from './written.ts';

const ELEMENT_NOUN: Record<ElementBody['kind'], string> = {
  decision: 'rule', assumption: 'assumption', question: 'question', part: 'part', step: 'step', state: 'state', component: 'component',
  proof: 'proof', look: 'look', package: 'package', vision: 'vision line', purpose: 'purpose', group: 'group', other: 'document', choice: 'choice',
};
const PIN_NOUN: Record<string, string> = { note: 'note', picture: 'picture', drawing: 'drawing', shape: 'shape', line: 'connection', other: 'pin' };
const TOOL_NOUN: Record<string, string> = {
  Challenge: 'point', Decision: 'rule', Question: 'question', Part: 'part', Flow: 'step', States: 'state', Architecture: 'component',
  Proof: 'proof', Assumption: 'assumption', Group: 'group', Choice: 'choice', Look: 'look', Package: 'package', Vision: 'vision line', Document: 'document',
  Registry: 'file', Pen: 'drawing', Note: 'note', Picture: 'picture', Pin: 'pin', Board: 'board', Agreement: 'agreement',
};

/** An entry's noun in the app's words: rule, assumption, point, part, note, picture… */
export function nounOf(page: PlanPage | undefined, key: string): string {
  if (key.startsWith('challenge/')) return 'point';
  const e = page?.items.find((i) => i.element.key === key)?.element;
  if (e) return ELEMENT_NOUN[e.body.kind] ?? 'entry';
  const pin = page?.board?.find((i) => i.key === key)?.pin;
  if (pin) return PIN_NOUN[pin.body.kind] ?? 'pin';
  if (key.startsWith('picture/')) return 'picture';
  return 'entry';
}
/** The noun of an element as written, before any page holds it. */
export const nounOfElement = (e: PlanElement) => (e.key.startsWith('challenge/') ? 'point' : ELEMENT_NOUN[e.body.kind] ?? 'entry');
/** The noun of what a record line's tool writes. */
export const nounOfTool = (tool: string) => TOOL_NOUN[tool] ?? 'entry';

/** What taking a write back does to one entry: an entry the write added goes; one it changed returns to before. */
export const removes = (blocks: RecordedBlock[]) => blocks.some((b) => b.file !== 'board/places.jsonl' && b.previous == null);

export type Words = { kind: 'same' | 'del' | 'ins'; words: string }[];
/** The words of `was` and `now` once each: unchanged words plain, removed and added words marked, in reading order. */
export function wordDiff(was: string, now: string): Words {
  const a = was.split(/\s+/).filter(Boolean), b = now.split(/\s+/).filter(Boolean);
  // Longest common subsequence of words, from the end, so the walk below reads forwards.
  const n = a.length, m = b.length, len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const out: Words = [];
  const push = (kind: Words[number]['kind'], word: string) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.words += ' ' + word;
    else out.push({ kind, words: word });
  };
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { push('same', a[i]!); i++; j++; }
    // Removed words read before the words that replace them.
    else if (i < n && (j >= m || len[i + 1]![j]! >= len[i]![j + 1]!)) push('del', a[i++]!);
    else push('ins', b[j++]!);
  }
  return out;
}

/** A markdown block's heading and its metadata lines, by field. */
function fields(block: string) {
  const lines = block.replace(/\r\n/g, '\n').split('\n');
  const name = lines[0]?.replace(/^#+ /, '') ?? '';
  const meta: [string, string][] = [];
  for (const line of lines.slice(1)) {
    const at = line.indexOf(': ');
    if (!line.trim() || at < 0 || !/^[A-Z][A-Za-z -]*$/.test(line.slice(0, at))) break;
    meta.push([line.slice(0, at), line.slice(at + 2)]);
  }
  return { name, meta };
}
const TIE_WORDS: Record<string, string> = { 'leads-to': 'Leads to', joins: 'Joins', 'refers-to': 'Refers to', 'kind-of': 'Kind of' };
/** The metadata lines the service writes for an element (core/src/plan/files.rs `render`), but its key and writer. */
function metaOf(e: PlanElement): [string, string][] {
  const meta: [string, string][] = [], b = e.body;
  const ties = (list?: { to: string; relation: string; says: string }[]) => list?.forEach((t) => meta.push([TIE_WORDS[t.relation] ?? 'Joins', t.to + ' | ' + t.says]));
  switch (b.kind) {
    case 'look': if (b.at) meta.push(['At', b.at]); if (b.tokens) meta.push(['Tokens', b.tokens]); break;
    case 'decision':
      if (b.at) meta.push(['At', b.at]);
      if (b.ground?.kind === 'said') meta.push(['Said', b.ground.words]);
      if (b.ground?.kind === 'because') meta.push(['Because', b.ground.evidence]);
      break;
    case 'question': case 'assumption': meta.push(['At', b.at]); break;
    case 'step': if (b.flow) meta.push(['In', b.flow]); ties(b.ties); break;
    case 'state': case 'component': if (b.group) meta.push(['In', b.group]); ties(b.ties); break;
    case 'proof': meta.push(['Run', b.run]); break;
    case 'package': meta.push(['At', b.part]); b.package.depends_on.forEach((d) => meta.push(['Depends', d])); break;
  }
  for (const p of e.pictures) meta.push([p.view ? p.view[0]!.toUpperCase() + p.view.slice(1) + ' picture' : 'Picture', p.file + ' | ' + p.sentence]);
  return meta;
}
const ASPECT: Record<string, string> = {
  At: 'place', Tokens: 'look', Said: 'ground', 'Said in': 'ground', 'Said on': 'ground', Because: 'ground', In: 'group', 'Leads to': 'ties',
  Joins: 'ties', 'Refers to': 'ties', 'Kind of': 'ties', Run: 'command', Depends: 'dependencies', State: 'state', Picture: 'picture',
  'Flow picture': 'picture', 'States picture': 'picture', 'Looks picture': 'picture', 'Kept with picture': 'picture',
};
const IGNORED = new Set(['Key', 'By', 'State', 'Kept with picture', 'Said in', 'Said on']);
const json = (raw: string) => { try { return JSON.parse(raw) as Record<string, unknown>; } catch { return undefined; } };
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export type Change = {
  /** The write added the entry: nothing stood before it. */
  added: boolean;
  /** The sentence before the write; undefined where the write left the sentence as it was. */
  was?: string;
  /** What else the write changed, as nouns: place, group, ties, ground, picture, detail… */
  aspects: string[];
  /** The write moved the entry on its board or canvas. */
  moved: boolean;
};
/** What one write changed at one entry, from the blocks it recorded there and what the entry holds now. */
export function changeAt(blocks: RecordedBlock[], now: { sentence: string; element?: PlanElement; item?: BoardItem }): Change {
  const change: Change = { added: removes(blocks), aspects: [], moved: false };
  const aspect = (a: string) => { if (!change.aspects.includes(a)) change.aspects.push(a); };
  for (const b of blocks) {
    if (b.previous == null) continue;
    if (b.file === 'board/places.jsonl') {
      const before = json(b.previous), item = now.item;
      if (!before || !item) { change.moved = true; continue; }
      if (!same(before.title, item.title)) aspect(item.title ? 'title' : 'badge');
      if (!same(before.group, item.group)) aspect('group');
      if (!same(before.part, item.part) || before.x !== item.x || before.y !== item.y) change.moved = true;
    } else if (b.file.startsWith('board/pins/')) {
      const before = json(b.previous) as { says?: string; body?: { kind?: string } } | undefined;
      if (before?.says != null && before.says.trim() !== now.sentence.trim()) change.was = before.says;
      if (!same(before?.body, now.item?.pin?.body)) aspect(before?.body?.kind === 'picture' ? 'picture' : before?.body?.kind === 'line' ? 'ends' : 'detail');
    } else if (b.previous.startsWith('#')) {
      const sentence = blockSentence(b.previous);
      if (sentence !== now.sentence.trim()) change.was = sentence;
      const e = now.element;
      if (!e) continue;
      const before = fields(b.previous);
      if (before.name.trim() !== e.name.trim() && before.name.trim() !== sentence && e.name.trim() !== now.sentence.trim()) aspect('name');
      const lines = (m: [string, string][]) => m.filter(([k]) => !IGNORED.has(k)).map(([k, v]) => k + ': ' + v).sort();
      const was = lines(before.meta), is = lines(metaOf(e));
      for (const line of [...was.filter((l) => !is.includes(l)), ...is.filter((l) => !was.includes(l))]) aspect(ASPECT[line.slice(0, line.indexOf(': '))] ?? 'details');
    } else {
      const before = json(b.previous) as { words?: string; detail?: string | null } | undefined;
      if (before?.words != null && before.words.trim() !== now.sentence.trim()) change.was = before.words;
      else if (before && 'detail' in before) aspect('detail');
      else aspect('details');
    }
  }
  return change;
}

/** “Craft”: the picture a write replaced at an entry and the one it holds now, where it put a picture of another file in
 *  the place of one: from the blocks it recorded there and what the entry holds now. */
export function pictureChange(blocks: RecordedBlock[], now: { element?: PlanElement; item?: BoardItem }): { was: string; now: string } | undefined {
  for (const b of blocks) {
    if (b.previous == null) continue;
    if (b.file.startsWith('board/pins/')) {
      const before = (json(b.previous) as { body?: { kind?: string; file?: string } } | undefined)?.body, after = now.item?.pin?.body;
      if (before?.kind === 'picture' && before.file && after?.kind === 'picture' && after.file !== before.file) return { was: before.file, now: after.file };
    } else if (b.previous.startsWith('#') && now.element) {
      const was = fields(b.previous).meta.filter(([k]) => ASPECT[k] === 'picture' && !IGNORED.has(k)).map(([, v]) => v.split(' | ')[0]!.trim());
      const is = now.element.pictures.map((p) => p.file);
      const old = was.find((f) => !is.includes(f)), fresh = is.find((f) => !was.includes(f));
      if (old && fresh) return { was: old, now: fresh };
    }
  }
  return undefined;
}

const list = (words: string[]) => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1);
/** The comparison's heading: whose change and to what, in one statement. */
export function changeStatement(writer: string, noun: string, change: Change): string {
  if (change.added) return writer + ' added this ' + noun;
  const parts = [...(change.was !== undefined ? ['sentence'] : []), ...change.aspects.filter((a) => a !== 'title' && a !== 'badge')];
  const shown = change.aspects.includes('title') ? 'showed this ' + noun + ' as a title' : change.aspects.includes('badge') ? 'showed this ' + noun + ' as a badge' : '';
  const said = [
    ...(shown ? [shown] : []),
    ...(change.moved ? ['moved this ' + noun] : []),
  ];
  if (parts.length) said.push(said.length ? 'changed its ' + list(parts) : 'changed this ' + noun + '’s ' + list(parts));
  return writer + ' ' + (said.length ? list(said) : 'wrote this ' + noun + ' again as it was');
}

/** What a key at the lower left changes, per entry, while the pointer or the keyboard is on it. */
type Outcome = [key: string, outcome: 'leaves' | 'returns'][];
/** The person's way back after their own write of a plan entry: it names the entry and what the press does to it. */
export function wayBackWords(noun: string, original: PlanElement | undefined, after: PlanElement | undefined): { label: string; outcome: Outcome } {
  if (!original) return { label: 'Remove the new ' + noun, outcome: after ? [[after.key, 'leaves']] : [] };
  if (after) return { label: 'Undo your change to the ' + noun, outcome: [[original.key, 'returns']] };
  return { label: 'Put back the ' + noun, outcome: [] };
}
/** The words of the board's own Undo and Redo after the person's edit (“Keys that say their outcome”): each key names
 *  the thing the edit acted on and what its press does to it, and says which entries it takes away or brings back. */
export type BoardStepWords = { undo: string; redo: string; undoes: Outcome; redoes: Outcome };
const plural = (noun: string) => (noun.endsWith('y') ? noun.slice(0, -1) + 'ies' : noun + 's');
/** The thing an edit acted on: a part by its name, one entry by its noun, several of a kind by their count. What the
 *  edit itself writes names what the page does not hold yet. */
export function boardThing(page: PlanPage | undefined, keys: string[], put: BoardItem[] = [], plan: PlanEdit[] = []): string {
  const element = (key: string) => page?.items.find((i) => i.element.key === key)?.element
    ?? plan.flatMap((e) => (e.kind === 'write' && e.element.key === key ? [e.element] : []))[0];
  const noun = (key: string) => {
    const e = element(key), pin = put.find((i) => i.key === key)?.pin;
    return e ? nounOfElement(e) : pin ? PIN_NOUN[pin.body.kind] ?? 'pin' : nounOf(page, key);
  };
  if (keys.length === 1) {
    const e = element(keys[0]!);
    return e?.body.kind === 'part' && e.name.trim() ? e.name.trim() : 'the ' + noun(keys[0]!);
  }
  const nouns = new Set(keys.map(noun));
  return keys.length + ' ' + (nouns.size === 1 ? plural([...nouns][0]!) : 'things');
}
/** The words for one edit of the board, read against the page it was made on: what it added, removed, moved or
 *  otherwise changed, on the board or in the plan beside it. */
export function boardStepWords(page: PlanPage | undefined, put: BoardItem[], remove: string[], plan: PlanEdit[] = []): BoardStepWords {
  const was = new Map((page?.board ?? []).map((i) => [i.key, i]));
  const held = (key: string) => was.has(key) || !!page?.items.some((i) => i.element.key === key);
  const added: string[] = [], removed: string[] = [], moved: string[] = [], changed: string[] = [];
  for (const i of put) {
    const w = was.get(i.key);
    if (!w) { added.push(i.key); continue; }
    const { x, y, by_person: _bp, ...now } = i, { x: wx, y: wy, by_person: _wbp, ...before } = w;
    (JSON.stringify(now) === JSON.stringify(before) && (x !== wx || y !== wy) ? moved : changed).push(i.key);
  }
  for (const key of remove) if (held(key)) removed.push(key);
  for (const e of plan) {
    const key = e.kind === 'write' ? e.element.key : e.at;
    if (e.kind === 'remove') removed.push(key);
    else (held(key) ? changed : added).push(key);
  }
  const keys = [...new Set([...added, ...removed, ...moved, ...changed])];
  const thing = boardThing(page, keys, put, plan), all = (o: 'leaves' | 'returns', list: string[]): Outcome => list.map((k) => [k, o]);
  const kinds = [added, removed, moved, changed].filter((l) => l.length).length;
  if (kinds === 1 && added.length) return { undo: 'Remove ' + thing, redo: 'Add ' + thing + ' again', undoes: all('leaves', added), redoes: [] };
  if (kinds === 1 && removed.length) return { undo: 'Put back ' + thing, redo: 'Remove ' + thing + ' again', undoes: [], redoes: all('leaves', removed) };
  if (kinds === 1 && moved.length) return { undo: 'Move ' + thing + ' back', redo: 'Move ' + thing + ' again', undoes: all('returns', moved), redoes: all('returns', moved) };
  return { undo: 'Undo your change to ' + thing, redo: 'Redo your change to ' + thing,
    undoes: [...all('leaves', added), ...all('returns', [...moved, ...changed])], redoes: [...all('leaves', removed), ...all('returns', [...moved, ...changed])] };
}

/** The action supplied by the service is separate from the writer and the entry's own words. */
const actionTints = {
  passed: ['add', 'added', 'wrote', 'put back', 'passed', 'pasted', 'duplicated', 'dropped', 'kept', 'completed',
    'answered', 'finished reading', 'redo', 'redid', 'returned', 'returns'],
  failed: ['remove', 'removed', 'took back', 'failed', 'failed to finish', 'cut', 'cleared agreement', 'undo', 'undid', 'leaves'],
  waits: ['stopped', 'waiting', 'open', 'asked', 'raised', 'reopened'],
  active: ['move', 'moved', 'selected', 'changed', 'changed the detail of', 'edited', 'placed', 'showed', 'decided',
    'agreed to', 'marked agreed', 'mapped', 'set aside', 'took'],
} as const;
type ActionTint = keyof typeof actionTints;
const tintByAction = new Map<string, ActionTint>();
for (const tint of Object.keys(actionTints) as ActionTint[]) {
  for (const verb of actionTints[tint]) tintByAction.set(verb, tint);
}
export const actionTint = (action: string) => tintByAction.get(action.toLowerCase());
