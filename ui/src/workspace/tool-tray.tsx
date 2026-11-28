// “Tools”. The example belongs to the tool under the pointer or keyboard.
// Re-entering a tool starts one new play of the shared drawing.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { figures } from '../drawings/figures.ts';
import { Lamp, lean, travel } from '../prism/effects.tsx';
import { curve, Scene } from '../prism/scene.ts';
import { Arrived } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { agentName } from '../page.ts';
import { duration, motionAllowed } from '../motion/timing.ts';
import { boardTools, planTools, shortcuts, toolName } from './plan-tools.ts';
import type { ToolArrival } from './tool-arrivals.ts';
import './tool-tray.css';

const examples: Record<ToolName, string> = {
  select: 'A frame drawn around the card Tea card',
  note: 'A note: Oolong steeps at 90 °C, never at a full boil.',
  pen: 'A stroke around Tea card, marked bigger photo',
  picture: 'The picture shop-front.jpg',
  connection: 'Tea list opens Tea card',
  flow: 'Pick a tea, set the strength, start the steep',
  states: 'Steep timer: idle, steeping, done',
  look: 'The screen Sencha',
  decision: 'Sound at the end? Chime, not silent.',
  package: 'Build the steep timer',
  challenge: 'Steep timer: What if the phone sleeps mid-steep?',
};
// “Tools”. Keep the label beside its card, readable even when the board
// is fitted to a phone. Following the camera never moves keyboard focus.
export function ToolPlace({ agent, action, tool }: { agent: string; action: string; tool: ToolName }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const label = ref.current!;
    const card = label.parentElement!;
    const board = card.closest<HTMLElement>('.project-board')!;
    const place = () => {
      const view = board.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const zoom = Number(card.parentElement!.dataset.zoom) || 1;
      label.hidden =
        box.right < view.left || box.left > view.right || box.bottom < view.top || box.top > view.bottom;
      if (label.hidden) return;
      label.style.maxWidth = view.width + 'px';
      const width = label.offsetWidth;
      const left = Math.max(view.left, Math.min(box.left, view.right - width));
      label.dataset.below = String(box.top < view.top + label.offsetHeight + 8);
      label.style.transform = 'translateX(' + (left - box.left) / zoom + 'px) scale(' + 1 / zoom + ')';
    };
    place();
    board.addEventListener('boardview', place);
    return () => board.removeEventListener('boardview', place);
  }, [agent, action]);
  // “Package 30”, point 6. The agent's light travels once from the tool it used to this place.
  useLayoutEffect(() => {
    const label = ref.current;
    const lit = label?.closest('.board-worktable')?.querySelector('.tool-tray button:has([data-sign=arrived])');
    if (!label || label.hidden || !lit) return;
    const impact = tool === 'challenge'
      ? label.parentElement?.querySelector('.challenge-count [data-sign=needs-you]') ?? label
      : undefined;
    return travel(lit, label, impact);
  }, [agent, action, tool]);
  const words = (agent === 'external' ? 'External agent' : agentName(agent)) + ' ' + action;
  return (
    <span class="tool-place" role="status" title={words} ref={ref}>
      <Glyph agent={agent} size={14} />
      <span>{words}</span>
    </span>
  );
}
export function ToolTray({
  value,
  choose,
  part,
  arrival,
}: {
  value?: ToolName;
  choose: (tool: ToolName) => void;
  part?: boolean;
  arrival?: ToolArrival;
}) {
  const id = useId();
  const [tip, show] = useState<{ tool: ToolName; play: number }>();
  const [closing, close] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const serial = useRef(0);
  const pointing = useRef<ToolName | undefined>(undefined);
  // The example plays with its tool: its pieces arrive one after another and its lit lines draw themselves.
  const figure = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = figure.current;
    if (!svg) return;
    const scene = new Scene();
    [...svg.children].forEach((el, i) =>
      scene.a(el, [{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }], {
        at: duration('--t-step') * (i + 1),
        ms: duration('--t-row'),
      }),
    );
    svg.querySelectorAll('.dr').forEach((el, i) => scene.draw(el, duration('--t-row') + i * duration('--t-step'), duration('--t-card'), curve().glide));
    return () => scene.stop();
  }, [tip?.play]);
  useLayoutEffect(() => {
    const example = figure.current?.closest<HTMLElement>('.tool-example');
    const rail = example?.parentElement;
    const pane = rail?.closest<HTMLElement>('.board-worktable, .project-page');
    const key = rail?.querySelector<HTMLElement>('[data-tool="' + tip?.tool + '"]');
    if (!example || !rail || !pane || !key) return;
    const place = () => {
      const view = pane.getBoundingClientRect();
      const button = key.getBoundingClientRect();
      const middle = button.top + (button.height - example.offsetHeight) / 2;
      const top = Math.max(view.top, Math.min(middle, view.bottom - example.offsetHeight));
      example.style.top = top - rail.getBoundingClientRect().top + 'px';
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(pane);
    resize.observe(example);
    pane.addEventListener('scroll', place);
    return () => {
      resize.disconnect();
      pane.removeEventListener('scroll', place);
    };
  }, [tip?.play]);
  const clear = () => {
    pointing.current = undefined;
    clearTimeout(timer.current);
    clearTimeout(hideTimer.current);
    close(true);
    hideTimer.current = window.setTimeout(
      () => show(undefined),
      motionAllowed() ? duration('--t-menu-out') : 0,
    );
  };
  useLayoutEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(hideTimer.current);
    },
    [],
  );
  const describe = (tool: ToolName) => {
    if (pointing.current === tool) return;
    clear();
    pointing.current = tool;
    timer.current = window.setTimeout(() => {
      close(false);
      show({ tool, play: ++serial.current });
    }, duration('--t-feedback'));
  };
  return (
    <div class="tool-rail">
      <div
        class="tool-tray"
        role="toolbar"
        aria-label={part ? 'Part tools' : 'Board tools'}
        aria-orientation="vertical"
        onKeyDown={(e) => {
          if (e.key === 'Escape') clear();
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const keys = [...e.currentTarget.querySelectorAll('button')];
          const index = keys.indexOf(e.target as HTMLButtonElement);
          e.preventDefault();
          e.stopPropagation();
          keys[(index + (e.key === 'ArrowUp' ? -1 : 1) + keys.length) % keys.length]?.focus();
        }}
      >
        <Lamp />
        {(part ? planTools : boardTools).map((tool) => (
          <button
            key={tool}
            type="button"
            data-tool={tool}
            aria-label={toolName(tool)}
            aria-keyshortcuts={shortcuts[tool]}
            aria-pressed={value === undefined ? undefined : value === tool}
            aria-describedby={tip?.tool === tool ? id : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') describe(tool);
            }}
            onPointerMove={(e) =>
              lean(e.currentTarget.closest('.tool-rail')?.querySelector<HTMLElement>('.prism-large'), e.currentTarget, e)
            }
            onPointerLeave={clear}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) describe(tool);
            }}
            onBlur={clear}
            onClick={() => {
              clear();
              choose(tool);
            }}
          >
            <Drawing name={tool} play={tip?.tool === tool ? tip.play : 0} />
            {arrival?.tool === tool && <Arrived key={arrival.id} />}
          </button>
        ))}
      </div>
      {tip && (
        <div
          key={tip.play}
          id={id}
          aria-hidden={closing}
          role="tooltip"
          class="tool-example"
        >
          <header>
            <strong>{toolName(tip.tool)}</strong>
            <kbd>{shortcuts[tip.tool]}</kbd>
          </header>
          <div class="tool-sample">
            <Drawing name={tip.tool} play={tip.play} large />
            <svg
              ref={figure}
              class="tool-figure"
              data-drawing={tip.tool}
              viewBox="0 0 300 128"
              role="img"
              aria-label={examples[tip.tool]}
              dangerouslySetInnerHTML={{ __html: figures[tip.tool] }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
