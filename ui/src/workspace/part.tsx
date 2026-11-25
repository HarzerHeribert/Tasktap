// “The project page”: a part owns its views. Resolve pins by element key so a
// question on a flow step stays with that step when the person renames it.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ElementBody, PlanElement, PlanPage, PlanProposal } from '../../../core/proto/protocol.ts';
import { Pictures } from './picture.tsx';
import { Packages } from './packages.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';

import { PartFace, parentOf, onPart, facesFor, pictureView } from './part-face.tsx';
import { scratchPicture } from './picture-data.ts';

const views = { Flow: 'step', States: 'state', Looks: 'look', Decisions: 'decision', Packages: 'package' } as const;
type View = keyof typeof views;
export function Part({ part, page, registry, back, row, proposal, add }: {
  part: PlanElement; page: PlanPage; registry: CodeRegistry; back: () => void; row: (e: PlanElement, pictures?: PlanElement['pictures']) => ComponentChildren;
  proposal: (p: PlanProposal) => ComponentChildren; add: (body: ElementBody, invitation?: string) => ComponentChildren;
}) {
  const [selectedView, select] = useState<View | null>(null);
  const view = selectedView ?? 'Flow';
  const kind = views[view];
  const elements = page.items.map((item) => item.element);
  const get = (key: string) => elements.find((e) => e.key === key);
  const belongs = (e: PlanElement) => onPart(e, part.key, page.items);
  const active = elements.filter((e) => e.body.kind === kind && belongs(e));
  const faces = new Set(selectedView ? [] : facesFor(part, page).map(f => f.picture.file));
  const gallery = part.pictures.filter(p => !faces.has(p.file) && !scratchPicture(p) && pictureView(p, 'part') === view.toLowerCase());
  const pins = (key: string) => elements.filter((e) => e.body.kind === 'question' && e.body.at === key).map(e=>row(e));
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
  const first = !active.length && !gallery.length && !applicable.length;
  const invitation = {step:'Add the first step', state:'Describe the first state', look:'Describe the first look', decision:'Record the first decision', package:'Write the first package'};
  const addEntry = add(body(), first ? invitation[kind] : undefined);
  return <>
    <header class="part-heading"><button type="button" class="part-back" onClick={back}>‹ Project</button>
      <h1>{selectedView ? <button type="button" class="part-overview" onClick={() => select(null)}>{part.name}</button> : part.name}</h1>
    </header>
    {!selectedView && get(part.key) && <PartFace part={part} page={page}/>}
      <div class="plan-views" aria-label="Part views">{(Object.keys(views) as View[]).map(v=>
        <button type="button" key={v} aria-pressed={v===view} onClick={()=>select(v)}>{v}</button>)}</div>
    {kind !== 'package' && <div class="part-purpose">{row(part, [])}</div>}
    <section aria-label={view}>
      {gallery.length > 0 && <Pictures project={page.project_id} at={part.key} rev={page.rev} pictures={gallery}/>}
      <div class={kind === 'step' ? 'plan-flow' : ''}>
      {kind === 'package' ? <Packages page={page} elements={active} row={e => <>{row(e)}{pins(e.key)}</>} add={addEntry}/> : active.map((e) => <div key={e.key}>
        {row(e, e.pictures.filter(p => !faces.has(p.file) && !gallery.some(pic => pic.file === p.file)))}
        {pins(e.key)}
      </div>)}

      {applicable.map(proposal)}
      {kind !== 'package' && get(part.key) && addEntry}
      </div>
    </section>
    {pins(part.key)}
    <RegistryRows part={part} page={page} registry={registry} />
  </>;
}
