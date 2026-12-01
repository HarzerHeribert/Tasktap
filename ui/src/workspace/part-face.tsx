import type { ComponentChildren } from 'preact';
import { Difference } from './delivery.tsx';
import { LiveMarks } from './live-work.tsx';
import type { DrawingView, PlanElement, PlanPage, PlanPicture } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { cap } from '../capture.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { openPad } from './model.ts';
import { FacePicture } from './picture.tsx';
import { KindThumb } from './kind-thumb.tsx';
import { scratchPicture } from './picture-data.ts';
import { countWords, glanceOf, workingWords, onPart, parentOf } from './part-glance.ts';
import './part-glance.css';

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
  const faces = facesFor(part, page);
  if (!faces.length) return null;
  return <div class="part-faces">{faces.map(({picture, view}) =>
    <div key={picture.file} class="part-face" data-view={view}>
      <LiveMarks at={picture.file}/>
      <FacePicture project={page.project_id} picture={picture} rev={page.rev}/>
      <div class="face-caption"><span>{picture.sentence}</span><Difference page={page} file={picture.file}/></div>
    </div>
  )}</div>;
}

/** A part's card on the top-level board: its name and the facts that are true without anyone setting them. A part
 *  nobody has drawn for is only its name, drawn quieter. */
export function PartGlance({ page, part, open = 0, children }: { page: PlanPage; part: PlanElement; open?: number; children?: ComponentChildren }) {
  const g = glanceOf(page, part.key);
  const names = g.working.map(agentName);
  const bare = !g.counts.length && !g.working.length && !g.fresh && !open;
  return <div class="glance" data-bare={bare || undefined}>
    <strong class="glance-room" aria-hidden="true">{part.name}</strong>
    <strong class="glance-name">{part.name}</strong>
    {g.thumbs.length > 0 && <div class="glance-thumbs">{g.thumbs.map(t => <KindThumb key={t.key} class="glance-thumb" page={page} thumb={t}/>)}</div>}
    {(g.counts.length > 0 || open > 0) && <div class="glance-counts">
      <span class="glance-words">{countWords(open > 0 ? [...g.counts, { fact: 'point', n: open }] : g.counts)}</span>
    </div>}
    {(g.working.length > 0 || g.fresh > 0) && <div class="glance-live">
      {g.working.length > 0 && <span class="glance-working">
        <span class="glance-marks">{g.working.slice(0, 2).map(a => <Glyph key={a} agent={a} size={14} working/>)}</span>
        <span>{workingWords(names)}</span>
      </span>}
      {g.fresh > 0 && <span class="glance-new" title={g.fresh + (g.fresh === 1 ? ' entry' : ' entries') + ' you have not seen'}>{g.fresh} new</span>}
    </div>}
    {children}
  </div>;
}
