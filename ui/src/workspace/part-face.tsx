import type { ComponentChildren } from 'preact';
import { Difference } from './delivery.tsx';
import { LiveMarks } from './live-work.tsx';
import type { DrawingView, PlanElement, PlanPage, PlanPicture } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { ChallengeCount } from '../signs/index.tsx';
import { cap } from '../capture.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { openPad } from './model.ts';
import { FacePicture } from './picture.tsx';
import { scratchPicture } from './picture-data.ts';
import { countWords, glanceOf, workingWords, onPart, parentOf, type Thumb } from './part-glance.ts';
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

/** What a kind of board looks like when it is small: drawn by the app, with the same hand as the boards themselves. */
function Glyph46({ kind }: { kind: Thumb['kind'] }) {
  const frame = { viewBox: '0 0 46 28', width: 46, height: 28, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
  const edge = <rect x=".5" y=".5" width="45" height="27" rx="4" class="edge"/>;
  switch (kind) {
    case 'flow': return <svg {...frame}>{edge}<rect x="5" y="9" width="9" height="10" rx="2"/><rect x="18.5" y="9" width="9" height="10" rx="2" class="lit"/><rect x="32" y="9" width="9" height="10" rx="2"/><path d="M14 14h4.5M27.5 14H32"/></svg>;
    case 'states': return <svg {...frame}>{edge}<circle cx="13" cy="14" r="4.5"/><circle cx="33" cy="14" r="4.5" class="lit"/><path d="M17.5 11.5Q23 7 28.5 11.5M28.5 16.5Q23 21 17.5 16.5"/></svg>;
    case 'architecture': return <svg {...frame}>{edge}<rect x="4" y="10" width="9" height="8" rx="2"/><rect x="18" y="10" width="10" height="8" rx="2" class="lit"/><rect x="33" y="4" width="9" height="7" rx="2"/><rect x="33" y="17" width="9" height="7" rx="2"/><path d="M13 14h5M28 14h2.5V7.5H33M30.5 14v6.5H33"/></svg>;
    case 'proof': return <svg {...frame}>{edge}<path d="M12 9.5l5 4.5-5 4.5" class="lit"/><path d="M21 19h11"/></svg>;
    default: return <svg {...frame}>{edge}<path d="M16 6.5h10l5 5V21.5H16z"/><path d="M26 6.5v5h5M19 15.5h9M19 18.5h6" class="lit"/></svg>;
  }
}

function ThumbView({ page, thumb }: { page: PlanPage; thumb: Thumb }) {
  return <span class="glance-thumb" data-kind={thumb.kind} title={thumb.name}>
    {thumb.file ? <FacePicture project={page.project_id} picture={{ file: thumb.file, sentence: thumb.name }} rev={page.rev}/> : <Glyph46 kind={thumb.kind}/>}
  </span>;
}

/** A part's card on the top-level board: its name and the facts that are true without anyone setting them. A part
 *  nobody has drawn for is only its name, drawn quieter. */
export function PartGlance({ page, part, open = 0, children }: { page: PlanPage; part: PlanElement; open?: number; children?: ComponentChildren }) {
  const g = glanceOf(page, part.key);
  const names = g.working.map(agentName);
  const bare = !g.counts.length && !g.working.length && !g.fresh && !open;
  return <div class="glance" data-bare={bare || undefined}>
    <strong class="glance-name">{part.name}</strong>
    {g.thumbs.length > 0 && <div class="glance-thumbs">{g.thumbs.map(t => <ThumbView key={t.key} page={page} thumb={t}/>)}</div>}
    {(g.counts.length > 0 || open > 0) && <div class="glance-counts">
      {g.counts.length > 0 && <span class="glance-words">{countWords(g.counts)}</span>}
      {open > 0 && <ChallengeCount count={open}/>}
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
