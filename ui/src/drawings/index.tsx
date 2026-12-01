// “Tools” and “Package 30. Prism, the picked hand”. One hand draws the tools and the board: white light draws what is
// there, colour draws what a tool makes. A drawing plays what its tool makes once per `play`, and rests on its last frame.
import { useLayoutEffect, useRef } from 'preact/hooks';
import { duration } from '../motion/timing.ts';
import { Scene } from '../prism/scene.ts';
import { defs, hand, layers, type DrawingName } from './hand.ts';
import { plays } from './plays.ts';
import '../prism/prism.css';

export type ToolName = Exclude<DrawingName, 'board'>;
export const tools = (Object.keys(hand) as DrawingName[]).filter((n): n is ToolName => n !== 'board');

// The gradients, the glow and the clips every drawing shares stand once in the page.
function shared() {
  if (document.getElementById('prism-defs')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'prism-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.innerHTML = '<defs>' + defs + '</defs>';
  document.body.appendChild(svg);
}
const frame = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.5',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
} as const;

/** A tool's drawing at 24 px, or `large` with its light on a layer of its own so the drawing can lean. */
export function Drawing({ name, play = 0, large = false }: { name: DrawingName; play?: number; large?: boolean }) {
  shared();
  const ref = useRef<Element>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!play || !root) return;
    const scene = new Scene(duration('--t-play') / 1200);
    plays[name]((part) => root.querySelector<SVGGeometryElement>('[data-p="' + part + '"]'), scene, large);
    return () => scene.stop();
  }, [name, play]);
  const { s, l } = layers(name);
  if (large)
    return (
      <span class="prism-large" data-drawing={name} ref={ref as never}>
        <svg {...frame} class="prism-line" dangerouslySetInnerHTML={{ __html: s }} />
        <svg {...frame} class="prism-light" dangerouslySetInnerHTML={{ __html: l }} />
      </span>
    );
  return (
    <svg {...frame} width="24" height="24" class="tool-drawing" data-drawing={name} ref={ref as never}>
      <g key={play} data-play={play || undefined} dangerouslySetInnerHTML={{ __html: s + l }} />
    </svg>
  );
}
