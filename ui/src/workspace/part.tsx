// “The project page”: a part owns its views. Resolve pins by element key so a
// question on a flow step stays with that step when the person renames it.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ElementBody, PartStage, PlanElement, PlanPage, PlanProposal } from '../../../core/proto/protocol.ts';
import { PartMark } from './part-list.tsx';
import { projectName } from './model.ts';
import { Pictures } from './picture.tsx';
import { BoardPinView } from './board-pin.tsx';
import { Packages } from './packages.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';

import { PartFace, parentOf, onPart, facesFor, pictureView } from './part-face.tsx';
import { scratchPicture } from './picture-data.ts';

const views = { Flow: 'step', States: 'state', Looks: 'look', Decisions: 'decision', Packages: 'package' } as const;
type View = keyof typeof views;
export function Part({ editingPackage, stage, initialPackage, part, page, registry, back, go, row, proposal, add }: {
  editingPackage?: string; stage?: PartStage; initialPackage?: string; part: PlanElement; page: PlanPage; registry: CodeRegistry; back: () => void; go: (key: string) => void; row: (e: PlanElement, pictures?: PlanElement['pictures']) => ComponentChildren;
  proposal: (p: PlanProposal) => ComponentChildren; add: (bodies: ElementBody[]) => ComponentChildren;
}) {
  const [selectedView, select] = useState<View | null>(initialPackage ? 'Packages' : null);
  const elements = page.items.map((item) => item.element);
  const get = (key: string) => elements.find((e) => e.key === key);
  const belongs = (e: PlanElement) => onPart(e, part.key, page.items);
  const visible = (Object.keys(views) as View[]).filter(v => {
    const shows = (e: PlanElement) => belongs(e) && e.body.kind === views[v];
    return elements.some(shows) || page.proposals.some(p => p.edit.kind === 'write' && shows(p.edit.element)) ||
      part.pictures.some(pic => !scratchPicture(pic) && pictureView(pic,'part') === v.toLowerCase());
  });
  const view = selectedView && visible.includes(selectedView) ? selectedView : visible[0];
  const kind = view && views[view];
  const active = elements.filter((e) => e.body.kind === kind && belongs(e));
  const faces = new Set(selectedView ? [] : facesFor(part, page).map(f => f.picture.file));
  const gallery = part.pictures.filter(p => !faces.has(p.file) && !scratchPicture(p) && pictureView(p, 'part') === view?.toLowerCase());
  const pins = (key: string) => elements.filter((e) => e.body.kind === 'question' && e.body.at === key).map(e=>row(e));
  const applicable = page.proposals.filter(({ edit }) => {
    const e = edit.kind === 'write' ? edit.element : get(edit.at);
    return e && (e.key === part.key || (belongs(e) && e.body.kind === kind) || (parentOf(e) === part.key && e.body.kind === 'question') ||
      (e.body.kind === 'question' && active.some((a) => a.key === parentOf(e))));
  });
  const body = (kind: typeof views[View]): ElementBody => {
    switch (kind) {
      case 'state': case 'step': return { kind, part: part.key };
      case 'decision': return { kind, at: part.key };
      case 'look': return { kind, at: part.key, tokens: null };
      case 'package': return { kind, part: part.key, package: { state: 'draft', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] } };
    }
  };
  return <>
    <header class="part-heading path-heading"><h1 aria-label="Project path">
      <button type="button" title={projectName(page.project_id)} onClick={back}>{projectName(page.project_id)}</button>
      <span aria-hidden="true">›</span>
      <button type="button" title={part.name} onClick={() => {select(null); go(part.key);}}>{part.name}</button>
      {initialPackage && <><span aria-hidden="true">›</span><button title={get(initialPackage)?.name} onClick={() => go(initialPackage)}>{get(initialPackage)?.name}</button></>}
    </h1>
    <button class="path-up" type="button" onClick={initialPackage ? () => go(part.key) : back}><kbd>esc</kbd>{initialPackage ? 'Part' : 'Board'}</button>
      <PartMark facts={stage}/>
      {add(Object.values(views).map(body))}
    </header>
    {!selectedView && get(part.key) && <PartFace part={part} page={page}/>}
      <div class="plan-views" aria-label="Part views">{visible.map(v=>
        <button type="button" key={v} aria-pressed={v===view} onClick={()=>select(v)}>{v}</button>)}</div>
    {kind !== 'package' && <div class="part-purpose">{row(part, [])}</div>}
    {(view || applicable.length > 0) && <section aria-label={view}>
      {gallery.length > 0 && <Pictures project={page.project_id} at={part.key} rev={page.rev} pictures={gallery}/>}
      <div class={kind === 'step' ? 'plan-flow' : ''}>
      {kind === 'package' ? <Packages editing={editingPackage} page={page} elements={active} row={e => <>{row(e)}{pins(e.key)}</>} initial={initialPackage} openPackage={go}/> : active.map((e) => <div key={e.key}>
        {row(e, e.pictures.filter(p => !faces.has(p.file) && !gallery.some(pic => pic.file === p.file)))}
        {pins(e.key)}
      </div>)}

      {applicable.map(proposal)}
      </div>
    </section>}
    {page.board?.some(i=>i.part===part.key&&i.pin?.body.kind!=='line') && <section class="part-pins" aria-label="Pins"><h2>Pinned here</h2><div>{page.board.filter(i=>i.part===part.key&&i.pin&&i.pin.body.kind!=='line').map(i=><div key={i.key} class="part-pin"><BoardPinView item={i} page={page}/></div>)}</div></section>}
    {pins(part.key)}
    <RegistryRows part={part} page={page} registry={registry} />
  </>;
}
