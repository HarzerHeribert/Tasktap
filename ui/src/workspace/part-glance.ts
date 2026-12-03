// “Same page”, 3.5. A part at a glance shows facts that are true without anyone setting them: what has been drawn for
// it (counts by kind and up to three small thumbnails), which agents are working there now, and how many of its entries
// this device has not seen. Nothing in here is a stage: the window never asks the person to set one.
import type { BoardItem, CanvasBoard, CanvasKind, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { boardOf } from './board-scope.ts';

export const parentOf = (e: PlanElement) => 'part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : null;
/** Whether an element stands on a part, directly or through the entry it is attached to. */
export function onPart(e: PlanElement, part: string, items: PlanPage['items']) {
  const seen = new Set<string>();
  let at = parentOf(e);
  while (at && !seen.has(at)) {
    if (at === part) return true;
    seen.add(at);
    const parent = items.find(i => i.element.key === at);
    at = parent && parentOf(parent.element) || null;
  }
  return false;
}

/** What a part holds, in the order the words give it. */
export type Fact = 'mock' | 'flow' | 'diagram' | 'proof' | 'rule' | 'file' | 'point';
export type Count = { fact: Fact; n: number };
export type Thumb = { key: string; kind: CanvasKind; name: string; file?: string };
/** `thumbs`: up to three of the part's boards that have a picture (mocks first); `rest`: what has none (a proof, a text)
 *  counted by kind; `newest`: the key of the newest write at the part this device has not seen. */
export type Glance = { counts: Count[]; thumbs: Thumb[]; rest: Count[]; boards: number; working: string[]; fresh: number; newest?: string };

const order: Fact[] = ['mock', 'flow', 'diagram', 'proof', 'rule', 'file', 'point'];
const words: Record<Fact, [string, string, string, string]> = {
  mock: ['mockup', 'mockups', 'mock', 'mocks'],
  flow: ['flow', 'flows', 'flow', 'flows'],
  diagram: ['diagram', 'diagrams', 'diagram', 'diagrams'],
  proof: ['proof', 'proofs', 'proof', 'proofs'],
  rule: ['rule', 'rules', 'rule', 'rules'],
  file: ['file', 'files', 'file', 'files'],
  point: ['open point', 'open points', 'open point', 'open points'],
};
/** “3 mockups”; `short` is the List's column: “3 mocks”. */
export const countWord = ({ fact, n }: Count, short = false) => n + ' ' + words[fact][(short ? 2 : 0) + (n === 1 ? 0 : 1)];
/** “3 mockups, 1 flow, 1 open point”; `short` is the List's column: “3 mocks, 1 flow”. */
export const countWords = (counts: Count[], short = false) => counts.map((c) => countWord(c, short)).join(', ');
/** A board a part's card shows as a small picture: a mock, a flow, states, an architecture, who does what, a choice. A
 *  proof and a text have no picture; the card counts them beside the pictures. */
export const pictured = (kind: CanvasKind) => kind !== 'proof' && kind !== 'text';
const factOf = (kind: CanvasKind): Fact => kind === 'states' || kind === 'architecture' || kind === 'choice' ? 'diagram' : kind === 'text' ? 'file' : kind === 'lanes' ? 'flow' : kind;
/** A rule binds when it has a ground or the person wrote it; a rule without either binds no one and is no fact. */
const binds = (e: PlanElement) => e.body.kind === 'decision' && (!!e.body.ground || e.author?.kind === 'person');
const mocksFirst = (a: CanvasBoard, b: CanvasBoard) => Number(b.kind === 'mock') - Number(a.kind === 'mock');

/** The key of an entry or board this device has not seen, as the part it stands on, or null. */
function placeOf(page: PlanPage, key: string, part: string, boards: Set<string>, slug: string): boolean {
  if (key === part || boards.has(key)) return true;
  if (key === 'flow/' + slug || key.startsWith('flow/' + slug + '/') || key === 'states/' + slug || key === 'architecture/' + slug) return true;
  const element = page.items.find(i => i.element.key === key)?.element;
  if (element) return onPart(element, part, page.items);
  const item = page.board?.find(i => i.key === key);
  if (item) return item.part === part || item.scope === part;
  const point = page.challenges?.find(p => 'challenge/' + p.id === key);
  return point?.part === part;
}

/** A board's small picture: its kind, and for a mock the picture file. */
function boardThumb(inside: BoardItem[], b: CanvasBoard): Thumb {
  const pin = b.kind === 'mock' ? inside.find(i => i.key === b.key)?.pin?.body : undefined;
  const file = b.kind !== 'mock' ? undefined : b.key.startsWith('picture/') ? b.key.slice(8) : pin?.kind === 'picture' ? pin.file : undefined;
  return { key: b.key, kind: b.kind, name: b.name, file };
}

/** The small picture of any key of the plan, as a part's card shows it: the board it is, the board that draws it (a
 *  step its flow, a state its states, a component its architecture), a picture as a mock, a pin docked under a board
 *  as a mock or a file. None for what no board draws: a rule, an assumption, a point, a part. */
export function thumbOf(page: PlanPage | undefined, key: string): Thumb | undefined {
  if (!page) return;
  for (const c of page.canvases ?? []) {
    const b = c.boards.find(x => x.key === key) ?? c.boards.find(x => x.drawing?.nodes.some(n => n.key === key && n.role === 'entry'));
    if (b) return boardThumb(boardOf(page, c.part), b);
  }
  if (key.startsWith('picture/')) return { key, kind: 'mock', name: key.slice(8), file: key.slice(8) };
  // A part changes when a picture is shown on it: its newest picture is what was put there.
  const part = page.items.find(i => i.element.key === key && i.element.body.kind === 'part')?.element;
  const shown = part?.pictures.at(-1);
  if (shown) return { key: 'picture/' + shown.file, kind: 'mock', name: shown.sentence, file: shown.file };
  const scopes = [undefined, ...(page.canvases ?? []).map(c => c.part)];
  for (const scope of scopes) {
    const pin = boardOf(page, scope).find(i => i.key === key)?.pin;
    if (pin?.body.kind === 'picture') return { key, kind: 'mock', name: pin.says, file: pin.body.file };
    if (pin?.body.kind === 'note' && (scope || pin.body.file)) return { key, kind: 'text', name: pin.says };
  }
  return;
}

export function glanceOf(page: PlanPage, part: string): Glance {
  const canvas = page.canvases?.find(c => c.part === part);
  const boards = (canvas?.boards ?? []).slice().sort(mocksFirst);
  const tally = new Map<Fact, number>();
  for (const b of boards) tally.set(factOf(b.kind), (tally.get(factOf(b.kind)) ?? 0) + 1);
  const rules = page.items.filter(({ element }) => binds(element) && onPart(element, part, page.items)).length;
  if (rules) tally.set('rule', rules);
  const inside = boardOf(page, part);
  const thumbs = boards.filter(b => pictured(b.kind)).slice(0, 3).map(b => boardThumb(inside, b));
  const without = new Map<Fact, number>();
  for (const b of boards) if (!pictured(b.kind)) without.set(factOf(b.kind), (without.get(factOf(b.kind)) ?? 0) + 1);
  const agents: string[] = [];
  for (const live of page.working?.[part] ?? []) if (!agents.includes(live.agent)) agents.push(live.agent);
  const keys = new Set(boards.map(b => b.key));
  const slug = part.replace(/^part\//, '');
  const unseen = (page.unseen ?? []).filter(w => placeOf(page, w.at, part, keys, slug));
  const fresh = new Set(unseen.map(w => w.at)).size;
  // A record's id begins with its time, so the greatest id is the newest write.
  const newest = unseen.reduce<typeof unseen[number] | undefined>((a, w) => (!a || w.record > a.record ? w : a), undefined)?.at;
  const counted = (t: Map<Fact, number>) => order.filter(f => t.has(f)).map(fact => ({ fact, n: t.get(fact)! }));
  return { counts: counted(tally), thumbs, rest: counted(without), boards: boards.length, working: agents, fresh, newest };
}

/** What is working, in words: one agent, two, or a number. */
export function workingWords(names: string[]) {
  return names.length === 1 ? names[0] + ' is working here'
    : names.length === 2 ? names[0] + ' and ' + names[1] + ' are working here' : names.length + ' agents are working here';
}

/** The project's line: what exists, never a stage. */
export function projectFacts(page: PlanPage) {
  const parts = page.items.filter(i => i.element.body.kind === 'part').map(i => i.element.key);
  const drawn = parts.filter(p => glanceOf(page, p).boards > 0).length;
  const sessions = new Set<string>();
  for (const key of parts) for (const live of page.working?.[key] ?? []) sessions.add(live.session);
  return { parts: parts.length, drawn, working: sessions.size };
}
