// “Craft”, the work sign (docs/build/craft-foundation.md). Work shows in the sign and the word, never as a frame: an
// agent's own mark at work lights its parts in turn, clockwise, one turn in --craft-turn; a run that is nobody's shows
// the nine-dot grid, a wave crossing it from its top left. Each lit part carries `data-work="sign"`, the one place the
// motion rule lets a sign move (scripts/motion-check.cjs); every sign of the window runs on one clock (clock.ts), so
// any number of places stay in step. With reduced motion or still effects every part stands still and bright.
//
// A mark's parts are wedges of the mark itself, cut where its own shape parts: between the rays of Claude's spark,
// between the six loops of the OpenAI knot. A mark without such a shape
// turns in eight even wedges. The bounds are angles in degrees, clockwise from the top, measured from each mark's path
// (the radius of its outline by angle, its valleys taken as the bounds).
import type { VNode } from 'preact';
import { useId } from 'preact/hooks';
import '../draw/draw.css';
import './craft.css';
import { turnOf, wedgePath } from './wedge.ts';

export { turnOf };

/** A mark at work inside an existing SVG: `draw` draws the mark in a 24 unit box centred on 12, 12 (once per part);
 *  its parts light in turn. */
export function Turning({ bounds, draw }: { bounds: number[]; draw: () => VNode }) {
  const id = useId();
  const n = bounds.length;
  return (
    <>
      <defs>
        {bounds.map((from, k) => <clipPath key={k} id={id + 'w' + k}><path d={wedgePath(from, bounds[(k + 1) % n]!)} /></clipPath>)}
      </defs>
      {bounds.map((_, k) => <g key={k} data-work="sign" clip-path={'url(#' + id + 'w' + k + ')'} style={{ '--i': k, '--n': n }}>{draw()}</g>)}
    </>
  );
}

/** A standalone mark at work as HTML layers: each wedge is a static SVG clipped with the exact same wedgePath
 *  inside an HTML span whose opacity animation WebKit composites off the main thread instead of repainting SVG
 *  clip-paths at 60 Hz, while keeping exact subpixel clip alignment in Chromium. */
export function TurningSign({ bounds, draw, size, class: cls = 'amark craft-sign' }: {
  bounds: number[]; draw: () => VNode; size?: number; class?: string;
}) {
  const id = useId();
  const n = bounds.length;
  return (
    <span class={cls} data-sign="working" aria-hidden="true" data-working style={size ? { '--g': size } : undefined}>
      {bounds.map((from, k) => (
        <span key={k} data-work="sign" style={{ '--i': k, '--n': n }}>
          <svg viewBox="4 4 16 16" aria-hidden="true">
            <defs><clipPath id={id + 'w' + k}><path d={wedgePath(from, bounds[(k + 1) % n]!)} /></clipPath></defs>
            <g clip-path={'url(#' + id + 'w' + k + ')'}>{draw()}</g>
          </svg>
        </span>
      ))}
    </span>
  );
}

/** A run that is nobody's: nine dots, a wave crossing them from the top left. */
export function Dots({ label }: { label?: string }) {
  const named = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <svg class="craft-sign craft-dots" data-sign="working" viewBox="0 0 16 16" {...named}>
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (
        <circle key={r * 3 + c} data-work="sign" cx={3.5 + c * 4.5} cy={3.5 + r * 4.5} r="1.25" style={{ '--d': r + c }} />
      )))}
    </svg>
  );
}
