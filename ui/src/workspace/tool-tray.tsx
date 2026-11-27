// “Tools”. The example belongs to the tool under the pointer or keyboard.
// Re-entering a tool starts one new play of the shared drawing.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Arrived } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { agentName } from '../page.ts';
import { duration, motionAllowed } from '../motion/timing.ts';
import { boardTools, planTools, shortcuts, toolName } from './plan-tools.ts';
import type { ToolArrival } from './tool-arrivals.ts';
import './tool-tray.css';

const examples: Record<ToolName, [string, string]> = {
  select: ['Tea picker', 'Select moves a card or opens a part.'],
  note: ['Keep the time beside the tea name.', 'Note pins words to the board.'],
  pen: ['', 'Pen draws a stroke or joins two things.'],
  picture: ['', 'Picture pins an image, a mock or a recording.'],
  connection: ['Tea picker → Steep timer', 'Connection joins two things.'],
  flow: ['Pick a tea → See time → Start', 'Flow lays out the steps of a part.'],
  states: ['Empty   /   Steeping   /   Done', 'States show how a part can change.'],
  look: ['', 'Look describes how a part appears.'],
  decision: ['The timer runs with the window closed.', 'Decision records what was settled.'],
  package: ['Build the tea picker', 'Package defines work for an agent.'],
  challenge: [
    'Gap — What happens if the steep stops early?',
    'Challenge asks another agent to check a part.',
  ],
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
        Math.min(button.getBoundingClientRect().top, pane.bottom - 132) - bounds.top,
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
          style={{ top: tip.top }}
        >
          <header>
            <strong>{toolName(tip.tool)}</strong>
            <kbd>{shortcuts[tip.tool]}</kbd>
          </header>
          <div class="tool-sample">
            {tip.tool === 'picture' ? (
              <img
                alt="Sencha tea tin"
                src={new URL('../../../scripts/fixtures/tea-tin.svg', import.meta.url).href}
              />
            ) : tip.tool === 'pen' ? (
              <svg viewBox="0 0 150 32" role="img" aria-label="A hand-drawn stroke">
                <path
                  d="M4 22 Q22 1 31 12 T53 16 Q64 7 70 16 T88 18 Q110 7 142 13"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            ) : tip.tool === 'look' ? (
              <>
                <span>Sencha</span>
                <strong class="tool-clock">03:00</strong>
              </>
            ) : (
              examples[tip.tool][0]
            )}
          </div>
          <p>{examples[tip.tool][1]}</p>
        </div>
      )}
    </div>
  );
}
