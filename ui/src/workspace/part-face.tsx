import { Drawing } from '../drawings/index.tsx';
import type { DrawingView, PlanElement, PlanPage, PlanPicture } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { openPad } from './model.ts';
import { FacePicture, viewNames } from './picture.tsx';
import { scratchPicture } from './picture-data.ts';
import { readRegistry } from './registry-data.ts';
import { ownedBy } from './registry.tsx';

export const parentOf = (e: PlanElement) => 'part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : null;
export function onPart(e: PlanElement, part: string, items: PlanPage['items']) {
  const seen = new Set<string>();
  let at = parentOf(e);
  while (at && !seen.has(at)) {
    if (at === part) return true;
    seen.add(at);
    const parent = items.find(i => i.element.key === at);
    at = parent && parentOf(parent.element) || null;
  }
  return false;
}

export function pictureView(pic: PlanPicture, kind: PlanElement['body']['kind']): DrawingView {
  return pic.view ?? (kind === 'state' ? 'states' : kind === 'look' ||
    (kind === 'part' && !pic.file.toLowerCase().endsWith('.svg')) ? 'looks' : 'flow');
}
export function facesFor(part: PlanElement, page: PlanPage, all = false) {
  const gallery = new Map<string, {picture:PlanPicture; view:DrawingView}>();
  const faces = new Map<'looks' | 'works', { picture: PlanPicture; view: DrawingView }>();
  // A picture explicitly kept on the part takes precedence over a step illustration.
  const sources = page.items.filter(i => i.agreement === 'agreed' && ['step', 'state', 'look'].includes(i.element.body.kind)
    && parentOf(i.element) === part.key);
  const direct = page.items.find(i => i.element.key === part.key && i.agreement === 'agreed');
  if (direct) sources.push(direct);
  for (const {element} of sources) for (const picture of element.pictures) {
    if (scratchPicture(picture) || !/\.(svg|png|webp|jpe?g|gif|html?)$/i.test(picture.file)) continue;
    const view = pictureView(picture, element.body.kind);
    faces.set(view === 'looks' ? 'looks' : 'works', {picture, view});
    if(all)gallery.set(picture.file,{picture,view});
  }
  const cover=[faces.get('looks'), faces.get('works')].filter(f => f !== undefined);
  for (const face of cover) gallery.delete(face.picture.file);
  return all ? [...cover,...gallery.values()] : cover;
}
export async function askForDrawing(part: PlanElement, page: PlanPage) {
  const registry = await readRegistry(page.project_id, () => true);
  const content = page.items.map(i => i.element).filter(e => onPart(e, part.key, page.items) &&
    ['step','state','decision'].includes(e.body.kind));
  const brief = [
    'Draw ' + part.name,
    'Draw the part ' + part.key + ' from its plan and registered code. Choose the kind that best explains it.',
    part.name + ' — ' + part.text,
    ...content.map(e => e.body.kind + ': ' + e.name + ' — ' + e.text),
    'Inspect these registered pieces in the project before drawing: ' +
      JSON.stringify(ownedBy(registry ?? [], page, part.key).map(r => r.code)),
    drawingInstructions(part.key, {kind:'Misread', x:50, y:50, question:'Does this relationship match the part?', answers:[]}),
  ].join('\n');
  openPad(page.project_id, {...cap, face: {part: part.key, brief}});
}

export function PartFace({ part, page, card = false, index = 0 }: { part: PlanElement; page: PlanPage; card?: boolean; index?: number }) {
  const faces = facesFor(part, page, card && index > 0);
  if (!faces.length) return null;
  return <div class="part-faces">{(card ? [faces[index % faces.length]!] : faces).map(({picture, view}) =>
    <div key={picture.file} class="part-face" data-view={view}>
      <FacePicture project={page.project_id} picture={picture} rev={page.rev}/>
      {!card && <div class="face-caption"><Drawing name={view === 'looks' ? 'look' : view}/><strong>{viewNames[view]}</strong><span>{picture.sentence}</span></div>}
    </div>
  )}</div>;
}
