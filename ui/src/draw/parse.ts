// The input form an agent writes: a kind, a title, then one line per node or edge.
//
//   states "How long the Core runs."
//     Not running -> Running : a window opens
//     "Waiting 60 s" -> Running : something starts
//
// Lines:  Name                       a node (a state, a component, a step)
//         A -> B [: words]           an edge, words optional; A -> B -> C chains
//         A ..> B [: words]          an edge drawn dashed (refers to)
//         subject Name               architecture: the component the picture is about
//         group "Name": A, B, C      architecture: a box around these components
//         pin Name at X Y            a position the person dragged a node to
//         # comment
// Names are bare words up to "->", ":" or "," or quoted with "...". In a flow, bare steps on
// consecutive lines follow each other.
import type { Kind, Model, ModelNode } from './model.ts';

const KINDS: Record<string, Kind> = { states: 'states', state: 'states', architecture: 'architecture', arch: 'architecture', components: 'architecture', flow: 'flow', steps: 'flow' };

type Part = { name?: string; arrow?: 'solid' | 'dashed' };

/** Splits "A -> B ..> C" into names and arrows; quoted names keep anything inside. */
function names(src: string): Part[] {
  const out: Part[] = [];
  let i = 0;
  const skip = (): void => { while (src[i] === ' ' || src[i] === '\t') i++; };
  while (i < src.length) {
    skip();
    if (i >= src.length) break;
    if (src.startsWith('->', i)) { out.push({ arrow: 'solid' }); i += 2; continue; }
    if (src.startsWith('..>', i)) { out.push({ arrow: 'dashed' }); i += 3; continue; }
    if (src[i] === '"' || src[i] === '“') {
      const close = src[i] === '"' ? '"' : '”';
      const j = src.indexOf(close, i + 1);
      if (j < 0) throw new Error('A name opens a quote and never closes it: ' + src.slice(i));
      out.push({ name: src.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < src.length && !src.startsWith('->', j) && !src.startsWith('..>', j)) j++;
    const name = src.slice(i, j).trim();
    if (name) out.push({ name });
    i = j;
  }
  return out;
}

/** The first ":" outside quotes separates the edge from its words. */
function splitWords(line: string): [string, string] {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') q = !q;
    if (c === ':' && !q) return [line.slice(0, i), line.slice(i + 1).trim()];
  }
  return [line, ''];
}

const unquote = (s: string): string => s.trim().replace(/^["“](.*)["”]$/, '$1').trim();

export function parse(text: string): Model {
  const lines = text.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (!lines.length) throw new Error('The diagram is empty.');
  const head = lines[0]!.trim().match(/^(\w+)\s*(.*)$/);
  const kind = head ? KINDS[head[1]!.toLowerCase()] : undefined;
  if (!head || !kind) throw new Error('The first line names the kind: states, architecture or flow.');
  const model: Model = { kind, title: unquote(head[2] || ''), nodes: [], edges: [], groups: [] };
  const byName = new Map<string, ModelNode>();
  const node = (name: string | undefined): ModelNode => {
    if (!name) throw new Error('A line names an empty node.');
    let n = byName.get(name);
    if (!n) { n = { id: 'n' + model.nodes.length, name, idx: model.nodes.length }; byName.set(name, n); model.nodes.push(n); }
    return n;
  };
  let previousStep: ModelNode | null = null;
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^subject\s+(.+)$/i))) { node(unquote(m[1]!)).subject = true; previousStep = null; continue; }
    if ((m = line.match(/^pin\s+(.+?)\s+at\s+(-?[\d.]+)\s+(-?[\d.]+)$/i))) { node(unquote(m[1]!)).pin = { x: +m[2]!, y: +m[3]! }; continue; }
    if ((m = line.match(/^group\s+("[^"]*"|[^:]+):\s*(.*)$/i))) {
      const g = { id: 'g' + model.groups.length, name: unquote(m[1]!), idx: model.groups.length };
      model.groups.push(g);
      for (const part of m[2]!.split(',').map(unquote).filter(Boolean)) node(part).group = g.id;
      previousStep = null;
      continue;
    }
    const [path, words] = splitWords(line);
    const parts = names(path);
    const only = parts[0];
    if (parts.length === 1 && only && only.name) {
      const n = node(only.name);
      if (model.kind === 'flow' && previousStep && previousStep !== n) model.edges.push({ id: 'e' + model.edges.length, from: previousStep.id, to: n.id, words: '', idx: model.edges.length, dashed: false });
      previousStep = model.kind === 'flow' ? n : null;
      continue;
    }
    previousStep = null;
    for (let i = 0; i + 2 < parts.length + 1; i += 2) {
      const a = parts[i], arrow = parts[i + 1], b = parts[i + 2];
      if (!a?.name || !arrow?.arrow || !b?.name) throw new Error('An edge reads "A -> B : words": ' + line);
      const last = i + 3 >= parts.length;
      model.edges.push({ id: 'e' + model.edges.length, from: node(a.name).id, to: node(b.name).id, words: last ? words : '', idx: model.edges.length, dashed: arrow.arrow === 'dashed' });
    }
  }
  return model;
}
