// “Many views”, the Document: the plan read from the first part to the last, in the one reading order the service
// gives (`PlanPage.document`, docs/build/document-service.md). Every block is one entry of the plan, or one drawing made
// of the consecutive entries of one board; nothing here is kept apart from the plan.
import type { BoardItem, CanvasBoard, ChallengePoint, DocumentSection, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';

export type Block =
  | { kind: 'purpose' | 'vision' | 'lede' | 'package' | 'proof' | 'rule' | 'assumption' | 'question' | 'entry'; key: string; element: PlanElement }
  /** A board drawn by the diagram module: `keys` are the entries the reading order lists on it. */
  | { kind: 'drawing'; key: string; board: CanvasBoard; keys: string[] }
  /** A picture shown on a part's canvas (`picture/<file>`, held by `element`), or a picture pinned (`item`). */
  | { kind: 'picture'; key: string; file: string; sentence: string; element?: PlanElement; item?: BoardItem }
  | { kind: 'note'; key: string; item: BoardItem }
  | { kind: 'point'; key: string; point: ChallengePoint };
export type Section = { section: DocumentSection; blocks: Block[] };
/** The whole project (`key` empty) or one part, with its sections in reading order and every key it reads. */
export type Chapter = { key: string; part?: PlanElement; sections: Section[]; keys: string[] };

/** The keys a block stands for: an entry's own, or a drawing's entries. */
export const keysOf = (b: Block) => (b.kind === 'drawing' ? b.keys : [b.key]);

/** The page's document as chapters of blocks. An entry the page no longer holds is left out; a page without a
 *  document reads as nothing. */
export function readDocument(page: PlanPage): Chapter[] {
  const elements = new Map(page.items.map((i) => [i.element.key, i.element]));
  const items = new Map((page.board ?? []).map((i) => [i.key, i]));
  const boards = new Map((page.canvases ?? []).flatMap((c) => c.boards.map((b) => [b.key, b] as const)));
  const points = new Map((page.challenges ?? []).map((p) => ['challenge/' + p.id, p]));
  const picture = (key: string): Block | undefined => {
    const file = key.slice('picture/'.length);
    for (const element of page.items.map((i) => i.element)) {
      const shown = element.pictures.find((p) => p.file === file);
      if (shown) return { kind: 'picture', key, file, sentence: shown.sentence, element };
    }
  };
  const pinned = (key: string, item: BoardItem): Block | undefined => {
    const body = item.pin?.body;
    if (!body || body.kind === 'line') return;
    if (body.kind === 'picture') return { kind: 'picture', key, file: body.file, sentence: item.pin!.says, item };
    return { kind: 'note', key, item };
  };
  const single = (key: string): Block | undefined => {
    if (key.startsWith('challenge/')) {
      const point = points.get(key);
      return point && { kind: 'point', key, point };
    }
    if (key.startsWith('picture/')) return picture(key);
    const item = items.get(key);
    if (item?.pin) return pinned(key, item);
    const element = elements.get(key);
    if (!element) return;
    switch (element.body.kind) {
      case 'purpose': return { kind: 'purpose', key, element };
      case 'vision': return { kind: 'vision', key, element };
      case 'part': return { kind: 'lede', key, element };
      case 'package': return { kind: 'package', key, element };
      case 'proof': return { kind: 'proof', key, element };
      case 'decision': return { kind: 'rule', key, element };
      case 'assumption': return { kind: 'assumption', key, element };
      case 'question': return { kind: 'question', key, element };
      default: return { kind: 'entry', key, element };
    }
  };
  return (page.document ?? []).map((part) => {
    const sections: Section[] = [];
    const keys: string[] = [];
    for (const entry of part.entries) {
      let section = sections.at(-1);
      if (section?.section !== entry.section) sections.push((section = { section: entry.section, blocks: [] }));
      const board = entry.board ? boards.get(entry.board) : undefined;
      const last = section.blocks.at(-1);
      let block: Block | undefined;
      // Consecutive entries one board draws are one drawing; a pin docked under it reads after it, as itself.
      if (board?.drawing?.nodes.some((n) => n.key === entry.key)) {
        if (last?.kind === 'drawing' && last.board.key === board.key) {
          last.keys.push(entry.key);
          keys.push(entry.key);
          continue;
        }
        block = { kind: 'drawing', key: board.key, board, keys: [entry.key] };
      } else block = single(entry.key);
      if (!block) continue;
      section.blocks.push(block);
      keys.push(...keysOf(block));
    }
    return { key: part.part ?? '', part: part.part ? elements.get(part.part) : undefined, sections: sections.filter((s) => s.blocks.length), keys };
  });
}
