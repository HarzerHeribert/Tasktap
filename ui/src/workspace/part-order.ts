import type { PlanPage } from '../../../core/proto/protocol.ts';

const ranks = new WeakMap<PlanPage, Map<string, number>>();

/** “Document”: entries in the plan's one reading order, as the service gives it on the page that ends a read, the
 *  same in every window. Packages and pins read as they were added, and one the person put after another stands
 *  there (`follows`). An entry the page does not list yet keeps the order it was given in, after the listed ones. */
export function readingOrder<T extends { key: string }>(page: PlanPage, entries: T[]): T[] {
  let rank = ranks.get(page);
  if (!rank) {
    rank = new Map((page.document ?? []).flatMap((part) => part.entries).map((entry, at) => [entry.key, at]));
    ranks.set(page, rank);
  }
  const at = (key: string) => rank.get(key) ?? rank.size;
  return [...entries].sort((a, b) => at(a.key) - at(b.key));
}
