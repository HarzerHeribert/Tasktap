import { listPins, pinnedFile } from './board-scope.ts';
import { Difference } from './delivery.tsx';
import { LiveMarks } from './live-work.tsx';
import type { DrawingView, PlanElement, PlanPage, PlanPicture } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { openPad } from './model.ts';
import { WholePicture } from './picture.tsx';
import { scratchPicture } from './picture-data.ts';
import { onPart, parentOf } from './part-glance.ts';

export { onPart, parentOf };

export function pictureView(pic: PlanPicture, kind: PlanElement['body']['kind']): DrawingView {
  return pic.view ?? (kind === 'state' ? 'states' : kind === 'look' ||
    (kind === 'part' && !pic.file.toLowerCase().endsWith('.svg')) ? 'looks' : 'flow');
}
export function facesFor(part: PlanElement, page: PlanPage, all = false) {
  const gallery = new Map<string, {picture:PlanPicture; view:DrawingView}>();
  const faces = new Map<'looks' | 'works', { picture: PlanPicture; view: DrawingView }>();
  // “Realignment”, row 1.4: the card shows the newest picture of the part, agreed or not. A picture kept on the part
  // itself takes precedence over a step illustration.
  const sources = page.items.filter(i => ['step', 'state', 'look'].includes(i.element.body.kind)
    && parentOf(i.element) === part.key);
  const direct = page.items.find(i => i.element.key === part.key);
  if (direct) sources.push(direct);
  for (const {element} of sources) for (const picture of element.pictures) {
    if (scratchPicture(picture) || !/\.(svg|png|webp|jpe?g|gif|html?)$/i.test(picture.file)) continue;
    const view = pictureView(picture, element.body.kind);
    faces.set(view === 'looks' ? 'looks' : 'works', {picture, view});
    if(all)gallery.set(picture.file,{picture,view});
  }
  const cover=[faces.get('looks'), faces.get('works')].filter(f => f !== undefined);
  if (all) for (const pin of listPins(page, part.key)) {
    const file = pinnedFile(pin);
    if (file && !gallery.has(file)) gallery.set(file, { picture: { file, sentence: pin.pin!.says }, view: 'looks' });
  }
  for (const face of cover) gallery.delete(face.picture.file);
  return all ? [...cover,...gallery.values()] : cover;
}
export async function askForDrawing(part: PlanElement, page: PlanPage) {
  const brief = [
    'Draw ' + part.name,
    'Read the part, steps, states, decisions and pinned drawings with tasktap project read --at ' + part.key + '.',
    'If .tasktap/project/code.json exists, read the bindings for this part and inspect their source files. Choose the drawing kind that best explains the part.',
    drawingInstructions(part.key, {kind:'Misread', x:50, y:50, question:'Does this relationship match the part?', answers:[]}),
  ].join('\n');
  openPad(page.project_id, {...cap, face: {part: part.key, brief}});
}

export function PartFace({ part, page }: { part: PlanElement; page: PlanPage }) {
  const faces = facesFor(part, page, true);
  if (!faces.length) return null;
  const neighbours = faces.map(f => f.picture);
  return <div class="part-faces picture-strip" data-many={faces.length > 2 || undefined}>{faces.map(({picture, view}) =>
    <div key={picture.file} class="part-face" data-view={view}>
      <LiveMarks at={picture.file}/>
      <WholePicture project={page.project_id} picture={picture} rev={page.rev} at={part.key} neighbours={neighbours}/>
      <div class="face-caption"><span>{picture.sentence}</span><Difference page={page} file={picture.file}/></div>
    </div>
  )}</div>;
}
