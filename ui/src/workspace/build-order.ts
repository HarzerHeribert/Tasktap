// “Vision and Build”. Walk the board backwards to the preceding packages.
// A pin or a part without a package can carry the connection on to another part.
import type { PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { boardOf } from './plan-reader.ts';

export function buildOrder(page: PlanPage) {
  const names = new Map(page.items.map(({element}) => [element.key, element.name]));
  const packages = new Map<string, PlanElement>();
  const onPart = new Map<string, string[]>();
  const upstream = new Map<string, string[]>();
  for (const {element} of page.items) {
    if (element.body.kind !== 'package') continue;
    packages.set(element.key, element);
    const list = onPart.get(element.body.part) ?? [];
    list.push(element.key);
    onPart.set(element.body.part, list);
  }
  const attached = new Map(boardOf(page).filter(item => item.part).map(item => [item.key, item.part!]));
  for (const item of boardOf(page)) {
    const edge = item.pin?.body;
    if (edge?.kind !== 'line' || edge.relation !== 'leads-to') continue;
    // A connection to a pin on a part belongs to that part, as in project read.
    const from = attached.get(edge.from) ?? edge.from;
    const to = attached.get(edge.to) ?? edge.to;
    const list = upstream.get(to) ?? [];
    list.push(from);
    upstream.set(to, list);
  }

  const compare = (a: string, b: string) =>
    (names.get(a) ?? a).localeCompare(names.get(b) ?? b) || a.localeCompare(b);
  const preceding = new Map<string, string[]>();
  for (const [part, keys] of onPart) {
    const previous = new Set<string>();
    const seen = new Set([part]);
    const queue = [...upstream.get(part) ?? []];
    for (let i = 0; i < queue.length; i++) {
      const next = queue[i]!;
      if (seen.has(next)) continue;
      seen.add(next);
      const found = onPart.get(next);
      if (found) for (const key of found) previous.add(key);
      else queue.push(...upstream.get(next) ?? []);
    }
    for (const key of keys) {
      const body = packages.get(key)!.body;
      const dependencies = body.kind === 'package' ? body.package.depends_on : [];
      const all = new Set([...previous, ...dependencies]);
      all.delete(key);
      preceding.set(key, [...all].sort(compare));
    }
  }

  // A back edge in a cycle has no valid before/after order. Keep each member
  // visible once, and still place downstream packages after their predecessors.
  const ordered: PlanElement[] = [];
  const seen = new Set<string>();
  for (const key of [...packages.keys()].sort(compare)) {
    const stack = [{key, finish:false}];
    while (stack.length) {
      const entry = stack.pop()!;
      const item = packages.get(entry.key);
      if (!item) continue;
      if (entry.finish) { ordered.push(item); continue; }
      if (seen.has(entry.key)) continue;
      seen.add(entry.key);
      stack.push({...entry, finish:true});
      for (const before of [...preceding.get(entry.key) ?? []].reverse()) stack.push({key:before, finish:false});
    }
  }
  return {ordered, preceding, names};
}
