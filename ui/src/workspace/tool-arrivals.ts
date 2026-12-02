// “Tools”. The watched page can contain several commands in one revision. “Realignment”, row 1.21: what an agent
// writes holds at once, so each entry an agent wrote or changed, and each new agent pin, lights its tool once and
// labels its card. Opening a saved board, the person's own writes and moving an agent's old pin stay quiet.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ElementBody, PlanPage } from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';
import { duration } from '../motion/timing.ts';
import { boardOf } from './board-scope.ts';

export type ToolArrival = {
  id: string;
  tool: ToolName;
  at: string;
  agent: string;
  action: string;
};
const changes: Record<ElementBody['kind'], [ToolName, string]> = {
  other: ['select', 'wrote an entry'],
  purpose: ['select', 'wrote the purpose'],
  vision: ['select', 'wrote a vision line'],
  part: ['select', 'wrote a part'],
  step: ['flow', 'wrote a flow step'],
  state: ['states', 'wrote a state'],
  look: ['look', 'wrote a look'],
  decision: ['decision', 'wrote a decision'],
  package: ['package', 'wrote a package'],
  question: ['note', 'wrote a question'],
  component: ['select', 'wrote a component'],
  proof: ['select', 'wrote a proof'],
  assumption: ['decision', 'wrote an assumption'],
  group: ['select', 'wrote a group'],
  choice: ['decision', 'wrote a choice'],
};
export function toolArrivals(before: PlanPage, page: PlanPage): ToolArrival[] {
  const result: ToolArrival[] = [];
  const board = new Map(boardOf(page).map((i) => [i.key, i]));
  const exists = new Set(boardOf(before).map((i) => i.key));
  const elements = new Map(page.items.map((i) => [i.element.key, i.element]));
  const anchor = (key: string) => {
    const seen = new Set<string>();
    while (key && !board.has(key) && !seen.has(key)) {
      seen.add(key);
      const body = elements.get(key)?.body;
      key = (body && ('part' in body ? body.part : 'at' in body ? body.at : null)) || '';
    }
    return board.has(key) ? key : board.has('purpose') ? 'purpose' : boardOf(page)[0]?.key;
  };
  const was = new Map(before.items.map((i) => [i.element.key, i.element]));
  for (const { element } of page.items) {
    const author = element.author;
    if (author?.kind !== 'agent') continue;
    const earlier = was.get(element.key);
    if (earlier && JSON.stringify(earlier) === JSON.stringify(element)) continue;
    const at = anchor(element.key);
    if (!at) continue;
    const morePictures = !!earlier && element.pictures.length > earlier.pictures.length;
    const [tool, action] = morePictures ? ['picture' as const, 'showed a picture']
      : earlier ? [changes[element.body.kind][0], 'changed ' + element.name] : changes[element.body.kind];
    result.push({ id: element.key + '@' + page.rev, tool, action, at, agent: author.agent });
  }
  const known = new Set(before.challenges?.map(p => p.id));
  for (const p of page.challenges ?? []) {
    if (!known.has(p.id)) result.push({id:p.id, tool:'challenge', action:'challenged ' + p.kind, at:board.has(p.at) ? p.at : p.part, agent:p.agent});
  }
  for (const i of board.values()) {
    if (exists.has(i.key) || !i.pin?.agent || i.pin.placed_by_person) continue;
    const b = i.pin.body;
    const tool = b.kind === 'line' ? 'connection' : b.kind === 'drawing' || b.kind === 'shape' ? 'pen' : b.kind === 'other' ? 'select' : b.kind;
    const action =
      b.kind === 'line'
        ? 'connected to ' + (elements.get(b.to)?.name || board.get(b.to)?.pin?.says || b.to)
        : b.kind === 'drawing'
          ? 'pinned a drawing'
          : b.kind === 'shape'
            ? b.shape === 'text' ? 'wrote on the board' : 'drew ' + (/^[ae]/.test(b.shape) ? 'an ' : 'a ') + b.shape
            : 'pinned a ' + b.kind;
    result.push({ id: i.key, tool, action, at: b.kind === 'line' ? b.from : i.key, agent: i.pin.agent });
  }
  return result;
}
export function useToolArrival(page: PlanPage) {
  const previous = useRef(page);
  const [shown] = useState(
    () =>
      new Set([
        ...page.items.map((i) => i.element.key + '@' + page.rev),
        ...boardOf(page).map((i) => i.key),
      ]),
  );
  const [pending, queue] = useState<ToolArrival[]>([]);
  useLayoutEffect(() => {
    const arrivals = toolArrivals(previous.current, page).filter((a) => !shown.has(a.id));
    for (const arrival of arrivals) shown.add(arrival.id);
    previous.current = page;
    if (arrivals.length) queue((current) => [...current, ...arrivals]);
  }, [page]);
  const first = pending[0];
  const [last, keep] = useState<ToolArrival>();
  useLayoutEffect(() => {
    if (!first) return;
    // The light finishes after one play. Its name and mark can still be
    // read at rest until the next command or a press on the board.
    const timer = window.setTimeout(() => {
      keep(first);
      queue((current) => current.slice(1));
    }, duration('--t-arrived'));
    return () => clearTimeout(timer);
  }, [first]);
  // “Signs”. A hand on the board interrupts the whole sequence, including
  // commands that arrived together and are still waiting to light.
  const dismiss = () => {
    if (first) queue([]);
    if (last) keep(undefined);
  };
  return { arrival: first ?? last, dismiss };
}
