// “Tools”. The watched page can contain several commands in one revision.
// Only newly authored pins and proposals identify an agent using a tool.
// Opening a saved board, taking a proposal and moving an agent's old pin stay quiet.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ElementBody, PlanPage } from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';
import { duration } from '../motion/timing.ts';

export type ToolArrival = {
  id: string;
  tool: ToolName;
  at: string;
  agent: string;
  action: string;
  question?: string;
};
const changes: Record<ElementBody['kind'], [ToolName, string]> = {
  purpose: ['select', 'proposed a purpose'],
  vision: ['select', 'proposed a vision line'],
  part: ['select', 'proposed a part'],
  step: ['flow', 'proposed a flow step'],
  state: ['states', 'proposed a state'],
  look: ['look', 'proposed a look'],
  decision: ['decision', 'proposed a decision'],
  package: ['package', 'proposed a package'],
  question: ['note', 'asked a question'],
};
export function toolArrivals(before: PlanPage, page: PlanPage): ToolArrival[] {
  const result: ToolArrival[] = [];
  const board = new Map(page.board?.map((i) => [i.key, i]));
  const exists = new Set(before.board?.map((i) => i.key));
  const elements = new Map(page.items.map((i) => [i.element.key, i.element]));
  const anchor = (key: string) => {
    const seen = new Set<string>();
    while (key && !board.has(key) && !seen.has(key)) {
      seen.add(key);
      const body = elements.get(key)?.body;
      key = (body && ('part' in body ? body.part : 'at' in body ? body.at : null)) || '';
    }
    return board.has(key) ? key : board.has('purpose') ? 'purpose' : page.board?.[0]?.key;
  };
  const old = new Set(before.proposals.map((p) => p.id));
  for (const p of page.proposals) {
    if (old.has(p.id) || p.author.kind !== 'agent') continue;
    const edit = p.edit;
    const el = edit.kind === 'write' ? edit.element : elements.get(edit.at);
    if (el) elements.set(el.key, el);
    const at = anchor(edit.kind === 'write' ? edit.element.key : edit.at);
    if (!at) continue;
    const [tool, action] =
      edit.kind === 'picture' ? ['picture' as const, 'showed a picture'] : changes[el?.body.kind ?? 'part'];
    result.push({ id: p.id, tool, action, at, agent: p.author.agent });
  }
  // “The project's folder”. A waiting CLI question has a UUID key and
  // keeps its answer in the text. A person's Point has a named key.
  const known = new Set(before.challenges?.map(p => p.id));
  for (const p of page.challenges ?? []) {
    if (!known.has(p.id)) result.push({id:p.id, tool:'challenge', action:'challenged ' + p.kind, at:board.has(p.at) ? p.at : p.part, agent:p.agent});
  }
  const existing = new Set(before.items.map((i) => i.element.key));
  for (const { element } of page.items) {
    if (element.body.kind !== 'question' || element.text || existing.has(element.key)) continue;
    const id = /^open\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.exec(element.key)?.[1];
    const at = id && anchor(element.body.at);
    if (id && at)
      result.push({
        id: element.key,
        tool: 'note',
        action: 'asked a question',
        at,
        agent: 'external',
        question: id,
      });
  }
  for (const i of board.values()) {
    if (exists.has(i.key) || !i.pin?.agent || i.pin.placed_by_person) continue;
    const b = i.pin.body;
    const tool = b.kind === 'line' ? 'connection' : b.kind === 'drawing' || b.kind === 'shape' ? 'pen' : b.kind;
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
        ...page.items.map((i) => i.element.key),
        ...page.proposals.map((p) => p.id),
        ...(page.board ?? []).map((i) => i.key),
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
