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

const examples: Record<ToolName, [string, string]> = {
  select: ['A frame drawn around the card Tea card', 'Select moves a card or opens a part.'],
  note: ['A note: Oolong steeps at 90 °C, never at a full boil.', 'Note pins words to the board.'],
  pen: ['A stroke around Tea card, marked bigger photo', 'Pen draws a stroke or joins two things.'],
  picture: ['The picture shop-front.jpg', 'Picture pins images, mocks or clips.'],
  connection: ['Tea list opens Tea card', 'Connection joins two things.'],
  flow: ['Pick a tea, set the strength, start the steep', 'Flow lays out the steps of a part.'],
  states: ['Steep timer: idle, steeping, done', 'States show how a part can change.'],
  look: ['The screen Sencha', 'Look describes how a part appears.'],
  decision: ['Sound at the end? Chime, not silent.', 'Decision records what was settled.'],
  package: ['Steep timer, 3 pieces for Codex', 'Package defines work for an agent.'],
  challenge: ['Steep timer: What if the phone sleeps mid-steep?', 'Challenge gets a second agent’s review.'],
};
// “Tools”. Keep the label beside its card, readable even when the board
// is fitted to a phone. Following the camera never moves keyboard focus.
export function ToolPlace({ agent, action }: { agent: string; action: string }) {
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
    const lit = ref.current?.closest('.board-worktable')?.querySelector('.tool-tray button:has([data-sign=arrived])');
    if (lit && ref.current && !ref.current.hidden) return travel(lit, ref.current);
  }, [agent, action]);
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
  const [tip, show] = useState<{ tool: ToolName; top: number; play: number }>();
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
    svg.querySelectorAll('.dr').forEach((el, i) => scene.draw(el, duration('--t-row') + i * 160, 620, curve().glide));
    return () => scene.stop();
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
  const describe = (tool: ToolName, button: HTMLButtonElement) => {
    if (pointing.current === tool) return;
    clear();
    pointing.current = tool;
    timer.current = window.setTimeout(() => {
      const root = button.closest<HTMLElement>('.tool-rail')!;
      const bounds = root.getBoundingClientRect();
      const pane = root.closest('.project-page')!.getBoundingClientRect();
      const top = Math.max(
        pane.top - bounds.top,
        Math.min(button.getBoundingClientRect().top, pane.bottom - 300) - bounds.top,
      );
      close(false);
      show({ tool, top, play: ++serial.current });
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
              if (e.pointerType !== 'touch') describe(tool, e.currentTarget);
            }}
            onPointerMove={(e) =>
              lean(e.currentTarget.closest('.tool-rail')?.querySelector<HTMLElement>('.prism-large'), e.currentTarget, e)
            }
            onPointerLeave={clear}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) describe(tool, e.currentTarget);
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
          style={{ top: tip.top + 'px' }}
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
              aria-label={examples[tip.tool][0]}
              dangerouslySetInnerHTML={{ __html: figures[tip.tool] }}
            />
          </div>
          <p>{examples[tip.tool][1]}</p>
        </div>
      )}
    </div>
  );
}
