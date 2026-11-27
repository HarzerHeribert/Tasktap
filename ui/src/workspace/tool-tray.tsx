// “Tools”. The example belongs to the tool under the pointer or keyboard.
// Re-entering a tool starts one new play of the shared drawing.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Arrived } from '../signs/index.tsx';
import { duration } from '../motion/timing.ts';
import { boardTools, planTools, shortcuts, toolName } from './plan-tools.ts';
import type { ToolArrival } from './tool-arrivals.ts';
import './tool-tray.css';

const examples: Record<ToolName, [string, string]> = {
  select: ['Tea picker', 'Select moves a card or opens a part with a double press.'],
  note: ['Keep the time beside the tea name.', 'Note pins words to the board.'],
  pen: ['', 'Pen draws a stroke or joins the two things it touches.'],
  picture: ['', 'Picture pins an image to the board.'],
  connection: ['Tea picker → Steep timer', 'Connection joins two things and names their relationship.'],
  flow: ['Pick a tea → See time → Start', 'Flow lays out the steps of a part.'],
  states: ['Empty   /   Steeping   /   Done', 'States describe a part in different situations.'],
  look: ['', 'Look describes how a part appears.'],
  decision: ['The timer runs with the window closed.', 'Decision records what was settled.'],
  package: ['Build the tea picker', 'Package defines a piece of work for an agent.'],
  challenge: ['Gap — What happens if the steep stops early?', 'Challenge asks a second agent to examine a part.'],
};
export function ToolTray({ value, choose, part, arrival }: {
  value?: ToolName; choose: (tool: ToolName) => void; part?: boolean; arrival?: ToolArrival;
}) {
  const id = useId();
  const [tip, show] = useState<{ tool: ToolName; top: number; play: number }>();
  const timer = useRef<number | undefined>(undefined);
  const serial = useRef(0);
  const clear = () => { clearTimeout(timer.current); show(undefined); };
  useLayoutEffect(() => () => clearTimeout(timer.current), []);
  const describe = (tool: ToolName, button: HTMLButtonElement) => {
    clear();
    timer.current = window.setTimeout(() => {
      const root = button.closest<HTMLElement>('.tool-rail')!;
      const bounds = root.getBoundingClientRect();
      const pane = root.closest('.project-page')!.getBoundingClientRect();
      const top = Math.max(pane.top - bounds.top, Math.min(button.getBoundingClientRect().top, pane.bottom - 132) - bounds.top);
      show({ tool, top, play: ++serial.current });
    }, duration('--t-feedback'));
  };
  return <div class="tool-rail">
    <div class="tool-tray" role="toolbar" aria-label={part ? 'Part tools' : 'Board tools'} aria-orientation="vertical"
      onKeyDown={e => {
        if (e.key === 'Escape') clear();
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        const keys = [...e.currentTarget.querySelectorAll('button')];
        const index = keys.indexOf(e.target as HTMLButtonElement);
        e.preventDefault(); e.stopPropagation();
        keys[(index + (e.key === 'ArrowUp' ? -1 : 1) + keys.length) % keys.length]?.focus();
      }}>
      {(part ? planTools : boardTools).map(tool => <button key={tool} type="button" data-tool={tool}
        aria-label={toolName(tool)} aria-keyshortcuts={shortcuts[tool]} aria-pressed={value === undefined ? undefined : value === tool}
        aria-describedby={tip?.tool === tool ? id : undefined}
        onPointerEnter={e => { if (e.pointerType !== 'touch') describe(tool, e.currentTarget); }} onPointerLeave={clear}
        onFocus={e => { if (e.currentTarget.matches(':focus-visible')) describe(tool,e.currentTarget); }} onBlur={clear}
        onClick={() => { clear(); choose(tool); }}>
        <Drawing name={tool} play={tip?.tool === tool ? tip.play : 0}/>
        {arrival?.tool === tool && <Arrived key={arrival.id}/>}
      </button>)}
    </div>
    {tip && <div id={id} role="tooltip" class="tool-example" style={{top:tip.top}}>
      <header><strong>{toolName(tip.tool)}</strong><kbd>{shortcuts[tip.tool]}</kbd></header>
      <div class="tool-sample">{examples[tip.tool][0] || <Drawing name={tip.tool}/>}</div>
      <p>{examples[tip.tool][1]}</p>
    </div>}
  </div>;
}
