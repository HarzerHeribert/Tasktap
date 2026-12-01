// “Keys that say their outcome” (the owner, 2026-12-01): a key names its thing and its result, and What changed is a
// real comparison. These are the words for both: the noun of an entry, the words that differ between two sentences,
// and the one statement that says what else a write changed when its sentence stayed.
import type { BoardItem, ElementBody, PlanElement, PlanPage, RecordedBlock } from '../../../core/proto/protocol.ts';
import { blockSentence } from './written.ts';

const ELEMENT_NOUN: Record<ElementBody['kind'], string> = {
  decision: 'rule', assumption: 'assumption', question: 'question', part: 'part', step: 'step', state: 'state', component: 'component',
  proof: 'proof', look: 'look', package: 'package', vision: 'vision line', purpose: 'purpose', group: 'group', other: 'document',
};
const PIN_NOUN: Record<string, string> = { note: 'note', picture: 'picture', drawing: 'drawing', shape: 'shape', line: 'connection', other: 'pin' };
const TOOL_NOUN: Record<string, string> = {
  Challenge: 'point', Decision: 'rule', Question: 'question', Part: 'part', Flow: 'step', States: 'state', Architecture: 'component',
  Proof: 'proof', Assumption: 'assumption', Group: 'group', Look: 'look', Package: 'package', Vision: 'vision line', Document: 'document',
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
