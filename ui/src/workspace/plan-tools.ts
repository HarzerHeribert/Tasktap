// “Tools”. A board tool acts on a position. A plan tool writes the same
// element that an agent reads, with the chosen part as its parent.
import type { ElementBody } from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';

export const planTools = ['flow', 'states', 'look', 'decision', 'package', 'challenge'] as const;
export type PlanTool = (typeof planTools)[number];
export const boardTools = ['select', 'note', 'pen', 'picture', 'connection', ...planTools] as const;
export const shortcuts: Record<ToolName, string> = {
  select: 'V',
  note: 'N',
  pen: 'P',
  picture: 'I',
  connection: 'C',
  flow: '1',
  states: '2',
  look: '3',
  decision: '4',
  package: '5',
  challenge: '6',
};
export const toolName = (tool: ToolName) => tool[0]!.toUpperCase() + tool.slice(1);
export function shortcut(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing)
    return;
  return boardTools.find((tool) => shortcuts[tool] === event.key.toUpperCase());
}
export function planBody(tool: Exclude<PlanTool, 'challenge'>, part: string | null): ElementBody {
  if (tool === 'look') return { kind: 'look', at: part, tokens: null };
  if (tool === 'decision') return { kind: 'decision', at: part };
  if (!part) throw Error(toolName(tool) + ' needs a part.');
  if (tool === 'package')
    return {
      kind: 'package',
      part,
      package: { state: 'draft', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] },
    };
  return { kind: tool === 'flow' ? 'step' : 'state', part };
}
