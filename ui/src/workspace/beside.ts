// “Same page”, the terminal and beside: what an agent put into the plan, in words for the strip under its terminal,
// and the names and kinds of the entries the strip shows and the task field is about. Read from the service's page,
// never from an agent's prose.
import type { ElementBody, PinBody, PlanPage, SessionPuts } from '../../../core/proto/protocol.ts';
import type { DrawingName } from '../drawings/hand.ts';
import { boardOf } from './board-scope.ts';

/** The strip's sentence in its pieces: "<Agent> put 3 things and set 1 rule in " `lead`, the part's name, and
 *  " and 2 other parts" `others`, the piece the strip leaves out first when room is short. */
export type PutWords = { lead: string; part: string; others: string };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "Claude Code put 3 things, set 1 rule and made 2 assumptions in Core and 1 other part". `place` names a part by its
 *  key; a part of null is the whole project. */
export function putWords(agent: string, puts: SessionPuts, place: (part: string | null) => string): PutWords | undefined {
  const sum = (field: 'things' | 'rules' | 'assumptions') => puts.parts.reduce((n, p) => n + p[field], 0);
  const things = sum('things'), rules = sum('rules'), assumptions = sum('assumptions');
  const did = [
    things > 0 && 'put ' + count(things, 'thing', 'things'),
    rules > 0 && 'set ' + count(rules, 'rule', 'rules'),
    assumptions > 0 && 'made ' + count(assumptions, 'assumption', 'assumptions'),
  ].filter((d): d is string => !!d);
  const first = puts.parts[0];
  if (!did.length || !first) return;
  const others = puts.parts.length - 1;
  return {
    lead: `${agent} ${did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did.at(-1) : did[0]} in `,
    part: place(first.part),
    others: others > 0 ? ` and ${count(others, 'other part', 'other parts')}` : '',
  };
}

/** The newest keys a session put there, across its parts, newest part first: at most `n`. A part's own key (a picture
 *  shown on the part changes the part) is no thing put in it. */
export const newestKeys = (puts: SessionPuts, n = 3) => puts.parts.flatMap((p) => p.keys.filter((k) => k !== p.part)).slice(0, n);

const elementGlyph: Record<ElementBody['kind'], DrawingName> = {
  other: 'note', purpose: 'note', vision: 'note', part: 'board', question: 'challenge', decision: 'decision', step: 'flow',
  state: 'states', look: 'look', package: 'package', component: 'connection', proof: 'package', assumption: 'note', group: 'board',
};
const pinGlyph: Record<PinBody['kind'], DrawingName> = { note: 'note', picture: 'picture', drawing: 'pen', line: 'connection', shape: 'pen', other: 'note' };
const boardGlyph: Record<string, DrawingName> = { flow: 'flow', states: 'states', architecture: 'connection', proof: 'package', mock: 'picture', text: 'note' };

/** One entry, a board or a pin of the plan as the window names it: its name, and the drawing of the tool that makes
 *  its kind. Found on every canvas; a key the page does not hold keeps its key as its name. */
export function entryOf(page: PlanPage | undefined, key: string): { name: string; glyph: DrawingName } {
  const element = page?.items.find((i) => i.element.key === key)?.element;
  if (element) return { name: element.name, glyph: elementGlyph[element.body.kind] };
  for (const canvas of page?.canvases ?? []) {
    const board = canvas.boards.find((b) => b.key === key);
    if (board) return { name: board.name, glyph: boardGlyph[board.kind] ?? 'board' };
  }
  const scopes = [undefined, ...(page?.canvases ?? []).map((c) => c.part)];
  for (const scope of scopes) {
    const pin = boardOf(page, scope).find((i) => i.key === key)?.pin;
    if (pin) return { name: pin.says, glyph: pinGlyph[pin.body.kind] };
  }
  const point = page?.challenges?.find((p) => 'challenge/' + p.id === key);
  if (point) return { name: point.words, glyph: 'challenge' };
  if (key.startsWith('picture/')) {
    const file = key.slice('picture/'.length);
    const picture = page?.items.flatMap((i) => i.element.pictures).find((p) => p.file === file);
    return { name: picture?.sentence ?? file, glyph: 'picture' };
  }
  return { name: key, glyph: 'note' };
}
