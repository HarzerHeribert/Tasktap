// “Tools”. Resting on a tool plays its drawing inside its own key and shows a compact hint beside the key: the
// tool's name, its shortcut and one line of what the tool makes. Nothing of it takes room in the layout, so hovering
// the rail never moves, scrolls, pans or resizes the board (the owner, 2026-11-28).
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Lamp, travel } from '../prism/effects.tsx';
import { Arrived } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { agentName } from '../page.ts';
import { duration } from '../motion/timing.ts';
import { boardTools, planTools, shortcuts, toolName } from './plan-tools.ts';
import type { ToolArrival } from './tool-arrivals.ts';
import './tool-tray.css';

/** One line per tool: what the tool makes for the person, in the guide's words. Each line names its thing. */
export const toolLines: Record<ToolName, string> = {
  select: 'Select picks parts and pins to move, copy or connect.',
  note: 'A note keeps a thought in words beside a part.',
  pen: 'Pen sketches how something works with shapes, arrows and lines.',
  picture: 'A picture pins a screenshot, mock or recording to the board.',
  connection: 'A connection says how two things relate, with a line or an arrow.',
  flow: 'A flow lays out the steps of a part in order.',
  states: 'States list what a part can be in, from idle to done.',
  look: 'Look keeps the theme, pictures and rules a screen follows.',
  decision: 'A decision records what was settled, so no agent guesses again.',
  package: 'A package is one piece of work an agent can build.',
  challenge: 'A challenge has a second agent find gaps before anything is built.',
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
      ? label.parentElement?.querySelector('.challenge-count [data-sign=challenge-point]') ?? label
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
  onHint,
}: {
  value?: ToolName;
  choose: (tool: ToolName) => void;
  part?: boolean;
  arrival?: ToolArrival;
  /** The tool whose hint stands, so a part's page can light the section that tool adds to. */
  onHint?: (tool?: ToolName) => void;
}) {
  const id = useId();
  // `play` counts the plays of the drawing in the key under the pointer or keyboard; `hint` is the tool whose hint
  // shows. The first hint waits for a short rest; the next tool's hint follows at once while one is up.
  const [play, setPlay] = useState<{ tool: ToolName; n: number }>();
  const [hint, setHint] = useState<ToolName>();
  const timer = useRef<number | undefined>(undefined);
  const serial = useRef(0);
  const shown = useRef(false);
  const hintRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = hintRef.current;
    const rail = tip?.parentElement;
    const key = rail?.querySelector<HTMLElement>('[data-tool="' + hint + '"]');
    const pane = rail?.closest<HTMLElement>('.board-worktable, .project-page');
    if (!tip || !rail || !key || !pane) return;
    // The hint stands beside its key, inside the pane, laid over the board: placed, never laid out.
    const view = pane.getBoundingClientRect(),
      button = key.getBoundingClientRect();
    const middle = button.top + (button.height - tip.offsetHeight) / 2;
    const top = Math.max(view.top, Math.min(middle, view.bottom - tip.offsetHeight));
    tip.style.top = top - rail.getBoundingClientRect().top + 'px';
  }, [hint]);
  useLayoutEffect(() => () => (clearTimeout(timer.current), clearTimeout(gap.current)), []);
  useLayoutEffect(() => onHint?.(hint), [hint]);
  const rest = () => {
    clearTimeout(timer.current);
    shown.current = false;
    setHint(undefined);
  };
  // Moving from one key to the next passes through a short gap between them: the hint waits a step before it
  // leaves, so the next key's hint follows at once.
  const gap = useRef<number | undefined>(undefined);
  const point = (tool: ToolName) => {
    clearTimeout(gap.current);
    if (play?.tool !== tool) setPlay({ tool, n: ++serial.current });
    clearTimeout(timer.current);
    if (shown.current) setHint(tool);
    else
      timer.current = window.setTimeout(() => {
        shown.current = true;
        setHint(tool);
      }, duration('--t-feedback'));
  };
  const leave = () => {
    clearTimeout(gap.current);
    setPlay(undefined);
    rest();
  };
  const step = () => {
    clearTimeout(gap.current);
    gap.current = window.setTimeout(leave, duration('--t-step'));
  };
  return (
    <div class="tool-rail">
      <div
        class="tool-tray"
        role="toolbar"
        aria-label={part ? 'Part tools' : 'Board tools'}
        aria-orientation="vertical"
        onPointerLeave={leave}
        onKeyDown={(e) => {
          if (e.key === 'Escape') rest();
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const keys = [...e.currentTarget.querySelectorAll('button')];
          const index = keys.indexOf(e.target as HTMLButtonElement);
          e.preventDefault();
          e.stopPropagation();
          keys[(index + (e.key === 'ArrowUp' ? -1 : 1) + keys.length) % keys.length]?.focus({ preventScroll: true });
        }}
      >
        <Lamp />
        {/* “Realignment”, decision 9: a part's rail is the board's rail. The plan tools follow a hairline. */}
        {boardTools.map((tool) => (
          <button
            data-group={planTools.some((t) => t === tool) ? 'plan' : 'board'}
            key={tool}
            type="button"
            data-tool={tool}
            aria-label={toolName(tool)}
            aria-keyshortcuts={shortcuts[tool]}
            aria-pressed={value === undefined ? undefined : value === tool}
            aria-describedby={hint === tool ? id : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') point(tool);
            }}
            onPointerLeave={step}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) point(tool);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node | null)) leave();
            }}
            onClick={() => {
              rest();
              choose(tool);
            }}
          >
            <Drawing name={tool} play={play?.tool === tool ? play.n : 0} />
            {arrival?.tool === tool && <Arrived key={arrival.id} />}
          </button>
        ))}
      </div>
      {hint && (
        <div ref={hintRef} id={id} role="tooltip" class="tool-hint">
          <strong>{toolName(hint)}</strong>
          <kbd class="keycap">{shortcuts[hint]}</kbd>
          <span>{toolLines[hint]}</span>
        </div>
      )}
    </div>
  );
}
