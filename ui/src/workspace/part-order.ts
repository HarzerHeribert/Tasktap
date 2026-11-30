/** Notes keep their board positions and packages have separate files. The part pane remembers
 * its reading order for these lists. Unknown keys follow in the order supplied by the core. */
export function readingOrder<T extends {key:string}>(project: string, part: string, kind: string, entries: T[]) {
  let saved: unknown;
  try { saved = JSON.parse(localStorage.getItem(orderKey(project,part,kind)) ?? '[]'); } catch { /* Storage may be unavailable. */ }
  const order: string[] = Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : [];
  const rank = new Map(order.map((key,index) => [key,index]));
  return [...entries].sort((a,b) => (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity));
}

function orderKey(project: string, part: string, kind: string) {
  return 'tasktap.part-order.' + project + '/' + part + '/' + kind;
}

export function rememberPosition(project: string, part: string, kind: string, key: string, after: string | null, entries: {key:string}[]) {
  const order = readingOrder(project,part,kind,entries).map(e => e.key);
  order.splice(after ? order.indexOf(after) + 1 : 0, 0, key);
  // Saving the entry already succeeded even if this window cannot persist its reading preference.
  try { localStorage.setItem(orderKey(project,part,kind),JSON.stringify(order)); } catch { /* Use file order on the next visit. */ }
}
