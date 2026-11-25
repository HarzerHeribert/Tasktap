// “The project page”: a part owns its views. Resolve pins by element key so a
// question on a flow step stays with that step when the person renames it.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ElementBody, PlanElement, PlanPage, PlanPicture, PlanProposal } from '../../../core/proto/protocol.ts';
import { Packages } from './packages.tsx';
import { Picture } from './picture.tsx';

import { RegistryRows, type CodeRegistry } from './registry.tsx';

export function Pictures({ pictures, project, at, rev, review, proposal }: { pictures: PlanPicture[]; project: string; at: string; rev: number; review?: boolean; proposal?: string }) {
  return <>{pictures.map(p => <Picture key={p.file} project={project} at={at} rev={rev} picture={p} review={review} proposal={proposal}/>)}</>;
}
export function PackageFields({ body }: { body: Extract<ElementBody, { kind: 'package' }> }) {
  const p = body.package;
  const fields: [string, string[]][] = [['Not handling', p.not_handling], ['Cleared first', p.cleared_first], ['Pieces to reuse', p.pieces_to_reuse], ['Depends on', p.depends_on]];
  return <dl class="plan-fields">{fields.filter(([label, values]) => label !== 'Depends on' || values.length).map(([label, values]) =>
    <div key={label}><dt>{label}</dt>{!values.length && <dd>None</dd>}{values.map((text, i) => <dd key={i}>{text}</dd>)}</div>)}</dl>;
}
export const parentOf = (e: PlanElement) => 'part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : null;

const views = { Flow: 'step', States: 'state', Looks: 'look', Decisions: 'decision', Packages: 'package' } as const;
type View = keyof typeof views;
export function Part({ part, page, registry, back, row, proposal, add }: {
  part: PlanElement; page: PlanPage; registry: CodeRegistry; back: () => void; row: (e: PlanElement) => ComponentChildren;
  proposal: (p: PlanProposal) => ComponentChildren; add: (body: ElementBody) => ComponentChildren;
}) {
  const [view, select] = useState<View>('Flow');
  const kind = views[view];
  const elements = page.items.map((item) => item.element);
  const get = (key: string) => elements.find((e) => e.key === key);
  const belongs = (e: PlanElement) => {
    const seen = new Set<string>();
    let parent = parentOf(e);
    while (parent && !seen.has(parent)) {
      if (parent === part.key) return true;
      seen.add(parent);
      const ancestor = get(parent);
      parent = ancestor ? parentOf(ancestor) : null;
    }
    return false;
  };
  const active = elements.filter((e) => e.body.kind === kind && belongs(e));
  const pins = (key: string) => elements.filter((e) => e.body.kind === 'question' && e.body.at === key).map(row);
  const applicable = page.proposals.filter(({ edit }) => {
    const e = edit.kind === 'write' ? edit.element : get(edit.at);
    return e && (e.key === part.key || (belongs(e) && e.body.kind === kind) || (parentOf(e) === part.key && e.body.kind === 'question') ||
      (e.body.kind === 'question' && active.some((a) => a.key === parentOf(e))));
  });
  const body = (): ElementBody => {
    switch (kind) {
      case 'state': case 'step': return { kind, part: part.key };
      case 'decision': return { kind, at: part.key };
      case 'look': return { kind, at: part.key, tokens: null };
      case 'package': return { kind, part: part.key, package: { state: 'draft', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] } };
    }
  };
  return <>
    <button type="button" class="btn" onClick={back}>‹ Project</button>
    <h1>{part.name}</h1>
    <div class="plan-views" aria-label="Part views">{(Object.keys(views) as View[]).map((v) =>
      <button type="button" key={v} aria-pressed={v === view} onClick={() => select(v)}>{v}</button>)}</div>
    {row(part)}
    {pins(part.key)}
    <section aria-label={view} class={kind === 'step' ? 'plan-flow' : ''}>
      {kind === 'package' ? <Packages page={page} elements={active} row={e => <>{row(e)}{pins(e.key)}</>} add={add(body())}/> : active.map((e) => <div key={e.key}>{row(e)}{pins(e.key)}</div>)}
      {applicable.map(proposal)}
      {kind !== 'package' && get(part.key) && add(body())}
    </section>
    <RegistryRows part={part} page={page} registry={registry} />
  </>;
}
