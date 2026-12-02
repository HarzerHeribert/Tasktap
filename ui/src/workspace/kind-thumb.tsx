// “Same page”: the small picture of one thing the plan holds, the same wherever it stands, on a part's card on the
// project board (3.5) and in the strip under an agent's terminal (3.1). A mock shows its picture reduced; a flow,
// states, an architecture, a proof and a file each a small drawing of its kind; an entry no board draws (a rule, an
// assumption, a point) the drawing of the tool that makes it, in the same frame.
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { Drawing } from '../drawings/index.tsx';
import type { DrawingName } from '../drawings/hand.ts';
import { FacePicture } from './picture.tsx';
import type { Thumb } from './part-glance.ts';
import '../draw/draw.css';
import './kind-thumb.css';

/** What a kind of board looks like when it is small, drawn by the app with the drawings' own hand: marks joined by
 *  short lines, no words and no frame, one mark lit, legible at 28 px high. */
function KindGlyph({ kind }: { kind: Thumb['kind'] }) {
  const frame = { viewBox: '0 0 46 28', width: 46, height: 28, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
  switch (kind) {
    case 'flow': return <svg {...frame}><rect x="2.75" y="9.75" width="10.5" height="8.5" rx="2.5"/><rect x="17.75" y="9.75" width="10.5" height="8.5" rx="2.5" class="lit"/><rect x="32.75" y="9.75" width="10.5" height="8.5" rx="2.5"/><path d="M13.25 14h4.5M28.25 14h4.5"/></svg>;
    case 'states': return <svg {...frame}><circle cx="11" cy="14" r="5"/><circle cx="35" cy="14" r="5" class="lit"/><path d="M15.5 11.5Q23 6.5 30.5 11.5M30.5 16.5Q23 21.5 15.5 16.5"/></svg>;
    case 'architecture': return <svg {...frame}><rect x="2.75" y="10.25" width="9" height="7.5" rx="2"/><rect x="17.75" y="9.75" width="10.5" height="8.5" rx="2.5" class="lit"/><rect x="34.25" y="3.25" width="9" height="7.5" rx="2"/><rect x="34.25" y="17.25" width="9" height="7.5" rx="2"/><path d="M11.75 14h6M28.25 14h1.5a2 2 0 0 0 2-2V9a2 2 0 0 1 2-2M29.75 14a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2"/></svg>;
    case 'proof': return <svg {...frame}><path d="M13 9l5 5-5 5" class="lit"/><path d="M22 19h11"/></svg>;
    // “Two drawings”: who does what, steps stepping from lane to lane; how a choice was made, a question over its
    // options with the one taken lit.
    case 'lanes': return <svg {...frame}><rect x="2.75" y="3.25" width="9" height="6.5" rx="2"/><rect x="18.5" y="10.75" width="9" height="6.5" rx="2" class="lit"/><rect x="34.25" y="18.25" width="9" height="6.5" rx="2"/><path d="M11.75 6.5h1.5a2 2 0 0 1 2 2v3.5a2 2 0 0 0 2 2h1.25M27.5 14h1.5a2 2 0 0 1 2 2v3.5a2 2 0 0 0 2 2h1.25"/></svg>;
    case 'choice': return <svg {...frame}><rect x="2.75" y="2.75" width="15" height="6" rx="2"/><rect x="13.75" y="11.25" width="14" height="5" rx="1.75" class="lit"/><rect x="13.75" y="19.75" width="14" height="5" rx="1.75"/><path d="M7.5 8.75v11.5a2 2 0 0 0 2 2h4.25M7.5 11.75a2 2 0 0 0 2 2h4.25"/></svg>;
    default: return <svg {...frame}><path d="M16.5 5.75h9l4.75 4.75v11.75h-13.75z"/><path d="M25.5 5.75v4.75h4.75M20 15h7M20 18.5h5" class="lit"/></svg>;
  }
}

/** One thing's small picture. `thumb` names a board kind; without one, `glyph` is the tool's drawing in the same frame. */
export function KindThumb({ page, thumb, glyph, class: name }: { page: PlanPage; thumb?: Thumb; glyph?: DrawingName; class?: string }) {
  if (!thumb) return <span class={'kind-thumb' + (name ? ' ' + name : '')} data-kind="entry"><Drawing name={glyph ?? 'note'}/></span>;
  return <span class={'kind-thumb' + (name ? ' ' + name : '')} data-kind={thumb.kind} title={thumb.name}>
    {thumb.file ? <FacePicture project={page.project_id} picture={{ file: thumb.file, sentence: thumb.name }} rev={page.rev}/> : <KindGlyph kind={thumb.kind}/>}
  </span>;
}
