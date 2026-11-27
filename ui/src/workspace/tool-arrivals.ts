// “Tools”. The watched page can contain several commands in one revision.
// Only newly authored pins and proposals identify an agent using a tool.
// Opening a saved board, taking a proposal and moving an agent's old pin stay quiet.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ElementBody, PlanPage } from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';
import { duration } from '../motion/timing.ts';

export type ToolArrival = { id: string; tool: ToolName; at: string; agent: string; action: string };
const changes: Record<ElementBody['kind'], [ToolName, string]> = {
  purpose: ['select', 'proposed a purpose'], part: ['select', 'proposed a part'],
  step: ['flow', 'proposed a flow step'], state: ['states', 'proposed a state'],
  look: ['look', 'proposed a look'], decision: ['decision', 'proposed a decision'],
  package: ['package', 'proposed a package'], question: ['note', 'asked a question'],
};
export function toolArrivals(before: PlanPage, page: PlanPage): ToolArrival[] {
  const result: ToolArrival[] = [];
  const board = new Map(page.board?.map(i => [i.key, i]));
  const exists = new Set(before.board?.map(i => i.key));
  const elements = new Map(page.items.map(i => [i.element.key, i.element]));
  const anchor = (key: string) => {
    const seen = new Set<string>();
    while (key && !board.has(key) && !seen.has(key)) {
      seen.add(key);
      const body = elements.get(key)?.body;
      key = body && ('part' in body ? body.part : 'at' in body ? body.at : null) || '';
    }
    return board.has(key) ? key : board.has('purpose') ? 'purpose' : page.board?.[0]?.key;
  };
  const old = new Set(before.proposals.map(p => p.id));
  for (const p of page.proposals) {
    if (old.has(p.id) || p.author.kind !== 'agent') continue;
    const edit = p.edit;
    const el = edit.kind === 'write' ? edit.element : elements.get(edit.at);
    if (el) elements.set(el.key, el);
    const at = anchor(edit.kind === 'write' ? edit.element.key : edit.at);
    if (!at) continue;
    const [tool, action] = edit.kind === 'picture' ? ['picture' as const, 'showed a picture'] :
      changes[el?.body.kind ?? 'part'];
    result.push({ id:p.id, tool, action, at, agent:p.author.agent });
  }
  for (const i of board.values()) {
    if (exists.has(i.key) || !i.pin?.agent) continue;
    const b = i.pin.body;
    const tool = b.kind === 'line' ? 'connection' : b.kind === 'drawing' ? 'pen' : b.kind;
    const action = b.kind === 'line' ? 'joined these things' : b.kind === 'drawing' ? 'pinned a drawing' : 'pinned a ' + b.kind;
    result.push({ id:i.key, tool, action, at:b.kind === 'line' ? b.from : i.key, agent:i.pin.agent });
  }
  return result;
}
export function useToolArrival(page: PlanPage) {
  const previous = useRef(page);
  const [pending, queue] = useState<ToolArrival[]>([]);
  useEffect(() => {
    const arrivals = toolArrivals(previous.current, page);
    previous.current = page;
    if (arrivals.length) queue(current => [...current, ...arrivals]);
  }, [page]);
  const first = pending[0];
  useEffect(() => {
    if (!first) return;
    const timer = window.setTimeout(() => queue(current => current.slice(1)), duration('--t-arrived'));
    return () => clearTimeout(timer);
  }, [first]);
  return first;
}
