// “Same page”: the small picture of one thing the plan holds, the same wherever it stands, on a part's card on the
// project board (3.5) and in the strip under an agent's terminal (3.1). A mock shows its picture reduced; a flow,
// states, an architecture, a proof and a file each a small drawing of its kind; an entry no board draws (a rule, an
// assumption, a point) the drawing of the tool that makes it, in the same frame.
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { Drawing } from '../drawings/index.tsx';
import type { DrawingName } from '../drawings/hand.ts';
import { FacePicture } from './picture.tsx';
import type { Thumb } from './part-glance.ts';
import './kind-thumb.css';

/** What a kind of board looks like when it is small: drawn by the app, with the same hand as the boards themselves. */
function KindGlyph({ kind }: { kind: Thumb['kind'] }) {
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

/** One thing's small picture. `thumb` names a board kind; without one, `glyph` is the tool's drawing in the same frame. */
export function KindThumb({ page, thumb, glyph, class: name }: { page: PlanPage; thumb?: Thumb; glyph?: DrawingName; class?: string }) {
  if (!thumb) return <span class={'kind-thumb' + (name ? ' ' + name : '')} data-kind="entry"><Drawing name={glyph ?? 'note'}/></span>;
  return <span class={'kind-thumb' + (name ? ' ' + name : '')} data-kind={thumb.kind} title={thumb.name}>
    {thumb.file ? <FacePicture project={page.project_id} picture={{ file: thumb.file, sentence: thumb.name }} rev={page.rev}/> : <KindGlyph kind={thumb.kind}/>}
  </span>;
}
