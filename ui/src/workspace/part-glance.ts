// “Same page”, 3.5. A part at a glance shows facts that are true without anyone setting them: what has been drawn for
// it (counts by kind and up to three small thumbnails), which agents are working there now, and how many of its entries
// this device has not seen. Nothing in here is a stage: the window never asks the person to set one.
import type { CanvasBoard, CanvasKind, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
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
export type Fact = 'mock' | 'flow' | 'diagram' | 'proof' | 'rule' | 'file';
export type Count = { fact: Fact; n: number };
export type Thumb = { key: string; kind: CanvasKind; name: string; file?: string };
export type Glance = { counts: Count[]; thumbs: Thumb[]; boards: number; working: string[]; fresh: number };

const order: Fact[] = ['mock', 'flow', 'diagram', 'proof', 'rule', 'file'];
const words: Record<Fact, [string, string, string, string]> = {
  mock: ['mockup', 'mockups', 'mock', 'mocks'],
  flow: ['flow', 'flows', 'flow', 'flows'],
  diagram: ['diagram', 'diagrams', 'diagram', 'diagrams'],
  proof: ['proof', 'proofs', 'proof', 'proofs'],
  rule: ['rule', 'rules', 'rule', 'rules'],
  file: ['file', 'files', 'file', 'files'],
};
/** “3 mockups, 1 flow”; `short` is the List's column: “3 mocks, 1 flow”. */
export const countWords = (counts: Count[], short = false) =>
  counts.map(({ fact, n }) => n + ' ' + words[fact][(short ? 2 : 0) + (n === 1 ? 0 : 1)]).join(', ');
const factOf = (kind: CanvasKind): Fact => kind === 'states' || kind === 'architecture' ? 'diagram' : kind === 'text' ? 'file' : kind;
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

export function glanceOf(page: PlanPage, part: string): Glance {
  const canvas = page.canvases?.find(c => c.part === part);
  const boards = (canvas?.boards ?? []).slice().sort(mocksFirst);
  const tally = new Map<Fact, number>();
  for (const b of boards) tally.set(factOf(b.kind), (tally.get(factOf(b.kind)) ?? 0) + 1);
  const rules = page.items.filter(({ element }) => binds(element) && onPart(element, part, page.items)).length;
  if (rules) tally.set('rule', rules);
  const inside = boardOf(page, part);
  const thumbs = boards.slice(0, 3).map((b): Thumb => {
    const pin = b.kind === 'mock' ? inside.find(i => i.key === b.key)?.pin?.body : undefined;
    const file = b.kind !== 'mock' ? undefined : b.key.startsWith('picture/') ? b.key.slice(8) : pin?.kind === 'picture' ? pin.file : undefined;
    return { key: b.key, kind: b.kind, name: b.name, file };
  });
  const agents: string[] = [];
  for (const live of page.working?.[part] ?? []) if (!agents.includes(live.agent)) agents.push(live.agent);
  const keys = new Set(boards.map(b => b.key));
  const slug = part.replace(/^part\//, '');
  const fresh = new Set((page.unseen ?? []).filter(w => placeOf(page, w.at, part, keys, slug)).map(w => w.at)).size;
  return { counts: order.filter(f => tally.has(f)).map(fact => ({ fact, n: tally.get(fact)! })), thumbs, boards: boards.length, working: agents, fresh };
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
