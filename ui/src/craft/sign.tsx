// “Craft”, the work sign (docs/build/craft-foundation.md). Work shows in the sign and the word, never as a frame: an
// agent's own mark at work lights its parts in turn, clockwise, one turn in --craft-turn; a run that is nobody's shows
// the nine-dot grid, a wave crossing it from its top left. Each lit part carries `data-work="sign"`, the one place the
// motion rule lets a sign move (scripts/motion-check.cjs); every sign of the window runs on one clock (clock.ts), so
// any number of places stay in step. With reduced motion or still effects every part stands still and bright.
//
// A mark's parts are wedges of the mark itself, cut where its own shape parts: between the rays of Claude's spark,
// between the six loops of the OpenAI knot, between the four points of Gemini's star. A mark without such a shape
// turns in eight even wedges. The bounds are angles in degrees, clockwise from the top, measured from each mark's path
// (the radius of its outline by angle, its valleys taken as the bounds).
import type { VNode } from 'preact';
import { useId } from 'preact/hooks';
import '../draw/draw.css';
import './craft.css';

const EVEN = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5];
const TURNS: Record<string, number[]> = {
  claude: [27, 62, 90, 115, 135, 160, 192, 220, 247, 277, 310, 348],
  codex: [15, 75, 135, 195, 255, 315],
  chatgpt: [15, 75, 135, 195, 255, 315],
  gemini: [45, 135, 225, 315],
  cursor: [30, 90, 150, 210, 270, 330],
  droid: [35, 80, 125, 170, 215, 260, 305, 350],
  qwen: [15, 70, 130, 185, 250, 310],
  own: [0, 45, 90, 135, 180, 225, 270, 315],
};
/** The angles a product's mark parts at; eight even wedges for any other. */
export const turnOf = (product: string) => TURNS[product] ?? EVEN;

/** The wedge between two angles, from the centre of a 24 unit box out past its corners. */
function wedge(from: number, to: number) {
  const r = 17, at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return (12 + r * Math.sin(a)).toFixed(2) + ' ' + (12 - r * Math.cos(a)).toFixed(2);
  };
  const span = (to - from + 360) % 360 || 360;
  return 'M12 12L' + at(from) + 'A' + r + ' ' + r + ' 0 ' + (span > 180 ? 1 : 0) + ' 1 ' + at(to) + 'Z';
}

/** A mark at work: `draw` draws the mark in a 24 unit box centred on 12, 12 (once per part); its parts light in turn.
 *  It stands inside the mark's own svg, as that svg's direct children. */
export function Turning({ bounds, draw }: { bounds: number[]; draw: () => VNode }) {
  const id = useId();
  const n = bounds.length;
  return (
    <>
      <defs>
        {bounds.map((from, k) => <clipPath key={k} id={id + 'w' + k}><path d={wedge(from, bounds[(k + 1) % n]!)} /></clipPath>)}
      </defs>
      {bounds.map((_, k) => <g key={k} data-work="sign" clip-path={'url(#' + id + 'w' + k + ')'} style={{ '--i': k, '--n': n }}>{draw()}</g>)}
    </>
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
