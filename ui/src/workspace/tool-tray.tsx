import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { travel } from '../prism/effects.tsx';
import { Arrived } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { agentName } from '../page.ts';
import { boardTools, shortcuts, toolName } from './plan-tools.ts';
import type { ToolArrival } from './tool-arrivals.ts';
import './tool-tray.css';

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
    const lit = label?.closest('.board-worktable')?.querySelector('.tool-tray [data-sign=arrived]')?.closest('button');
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
  const [play, setPlay] = useState<{ tool: ToolName; n: number }>();
  const [pointed, setPointed] = useState<ToolName>();
  const [focused, setFocused] = useState<ToolName>();
  const hint = pointed ?? focused;
  const hintRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = hintRef.current;
    const rail = tip?.parentElement;
    const key = rail?.querySelector<HTMLElement>('[data-tool="' + hint + '"]');
    const pane = rail?.closest<HTMLElement>('.board-worktable, .project-page');
    if (!tip || !rail || !key || !pane) return;
    // The hint stands beside its key, inside the pane, laid over the board: placed, never laid out.
    const place = () => {
      const field = key.getBoundingClientRect();
      const bounds = pane.getBoundingClientRect();
      const middle = field.top + (field.height - tip.offsetHeight) / 2;
      tip.style.top = Math.max(bounds.top, Math.min(middle, bounds.bottom - tip.offsetHeight)) - rail.getBoundingClientRect().top + 'px';
    };
    place();
    const tray = key.parentElement!;
    tray.addEventListener('scroll', place);
    const observer = new ResizeObserver(place);
    observer.observe(rail);
    return () => { tray.removeEventListener('scroll', place); observer.disconnect(); };
  }, [hint]);
  useLayoutEffect(() => onHint?.(hint), [hint]);
  const replay = (tool: ToolName) => setPlay(last => ({ tool, n: (last?.n ?? 0) + 1 }));
  const rest = () => { setPointed(undefined); setFocused(undefined); };
  return (
    <div class="tool-rail">
      <div
        class="tool-tray"
        role="toolbar"
        aria-label={part ? 'Part tools' : 'Board tools'}
        aria-orientation="vertical"
        onPointerLeave={() => setPointed(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') rest();
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const keys = [...e.currentTarget.querySelectorAll('button')];
          const index = keys.indexOf(e.target as HTMLButtonElement);
          e.preventDefault();
          e.stopPropagation();
          const next = keys[(index + (e.key === 'ArrowUp' ? -1 : 1) + keys.length) % keys.length]!;
          next.focus({ preventScroll: true });
          const field = next.getBoundingClientRect(), tray = e.currentTarget.getBoundingClientRect();
          if (field.top < tray.top) e.currentTarget.scrollTop += field.top - tray.top;
          else if (field.bottom > tray.bottom) e.currentTarget.scrollTop += field.bottom - tray.bottom;
        }}
      >
        {boardTools.map((tool) => (
          <button
            key={tool}
            type="button"
            data-tool={tool}
            aria-label={toolName(tool)}
            aria-keyshortcuts={shortcuts[tool]}
            aria-pressed={value === undefined ? undefined : value === tool}
            aria-describedby={hint === tool ? id : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') { setPointed(tool); replay(tool); }
            }}
            onPointerLeave={() => setPointed(undefined)}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) { setPointed(undefined); setFocused(tool); replay(tool); }
            }}
            onBlur={() => setFocused(undefined)}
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
          <kbd>{shortcuts[hint]}</kbd>
        </div>
      )}
    </div>
  );
}
