// “Tools”, “Three stages” and “Package 30. Prism, the picked hand”. One hand draws the eleven tools, the board,
// the stage mark and the stage line: white light draws what is there, colour draws what a tool makes. A drawing
// plays what its tool makes once per `play`, and rests on its last frame.
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { PartStage, ProjectStage, StageFacts } from '../../../core/proto/protocol.ts';
import { duration } from '../motion/timing.ts';
import { curve, Scene } from '../prism/scene.ts';
import { sparksAt } from '../prism/sparks.ts';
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

const steps = ['sketched', 'agreed', 'tested', 'building', 'built'] as const;
/** Five rising steps, 16 px high, filled from the ramp: a part further along shows more of it. A step that does
 *  not hold is dim; a step skipped on the way to a later one stays a hollow outline. */
export function StageMark({ facts }: { facts?: PartStage }) {
  shared();
  const label = facts ? steps.map((s) => s + (facts[s] ? ' yes' : ' no')).join(', ') : 'Part stages unavailable';
  const ref = useRef<SVGSVGElement>(null),
    was = useRef(facts);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = facts;
    const bars = ref.current?.querySelectorAll('rect');
    if (!before || !facts || !bars) return;
    // A step that begins to hold lands on the spring. Tested and Built each share the upward burst.
    const scene = new Scene();
    steps.forEach((s, i) => {
      if (facts[s] && !before[s])
        scene.a(bars[i], [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { ms: duration('--t-card'), curve: curve().spring });
    });
    const reached = facts.built && !before.built ? bars[4] : facts.tested && !before.tested ? bars[2] : undefined;
    if (reached) sparksAt(reached, { n: 14, speed: 140, dir: -Math.PI / 2, arc: 2.6, g: 120 });
    return () => scene.stop();
  }, [facts?.sketched, facts?.agreed, facts?.tested, facts?.building, facts?.built]);
  const last = facts ? steps.findLastIndex((s) => facts[s]) : -1;
  return (
    <svg ref={ref} class="stage-mark" width="28" height="16" viewBox="0 0 28 16" role="img" aria-label={label}>
      <title>{label}</title>
      {steps.map((s, i) => {
        const h = 4 + i * 3,
          x = i * 6;
        return !facts?.[s] && i < last ? (
          <rect key={s} class="skipped" x={x + 0.5} y={16 - h + 0.5} width="3" height={h - 1} rx=".8" />
        ) : (
          <rect key={s} class={facts?.[s] ? 'holds' : undefined} x={x} y={16 - h} width="4" height={h} rx="1" />
        );
      })}
    </svg>
  );
}

/** The three stages, each with one fact and a third of the ramp filled as far as its fact holds. */
export function StageLine({ facts, selected = facts.current, open }: { facts: StageFacts; selected?: ProjectStage; open: (stage: ProjectStage) => void }) {
  const labels = {
    vision: facts.vision_lines_taken + ' of 4 lines taken',
    plan: facts.tested_parts + ' of ' + facts.total_parts + (facts.total_parts === 1 ? ' part tested' : ' parts tested'),
    build: facts.building_packages + ' building, ' + facts.returned_packages + ' returned',
  };
  const of = (n: number) => (facts.total_parts ? n / facts.total_parts : 0);
  const share = { vision: facts.vision_lines_taken / 4, plan: of(facts.tested_parts), build: of(facts.built_parts) };
  return (
    <nav class="stage-line" aria-label="Project stages">
      {(['vision', 'plan', 'build'] as const).map((stage) => (
        <button key={stage} aria-current={selected === stage ? 'step' : undefined} onClick={() => open(stage)}>
          <i class="stage-bar" aria-hidden="true">
            <i style={{ clipPath: 'inset(0 ' + (100 - Math.min(1, share[stage]) * 100).toFixed(1) + '% 0 0)' }} />
          </i>
          <b>{stage[0]!.toUpperCase() + stage.slice(1)}</b>
          <span title={labels[stage]}>{labels[stage]}</span>
        </button>
      ))}
    </nav>
  );
}
