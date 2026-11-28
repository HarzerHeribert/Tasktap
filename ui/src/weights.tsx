// “The 23 changes”, Composer. The agent picker offers a task weight when the
// agent has a configured model or effort. A follow-up keeps its session's weight.
import type { Weight } from '../../core/proto/protocol.ts';
import { usePicker } from './picker.ts';
import { cap } from './capture.tsx';
import { shortcut, spell } from './keys.ts';
import { agentName, page, pref, redraw } from './page.ts';
import { arrows, chosen } from './rings.tsx';
import { I, Key } from './ui.tsx';

/** The weights, in Tasktap's words, lightest first. */
export const WEIGHTS: [Weight, string][] = [['light', 'Light'], ['standard', 'Standard'], ['heavy', 'Heavy']];
const named = (w: Weight) => WEIGHTS.find(([id]) => id === w)![1];

/** The weight control's key, from anywhere in the Composer, beside the agent control's ⌘J. */
export const WEIGHT_KEY = '⌘L';

/** The weight of the task in the field: Standard until one is chosen. */
export const weight = (): Weight => cap.weight ?? 'standard';

/** The agent's lines of the ladder that say something (a model or an effort). */
const lines = (agent: string | undefined) => pref('agent_weights').filter((l) => l.agent === agent && (l.model || l.effort));

/** Whether the Composer has the control: the agent that runs the task has a line filled, and the task is no follow-up. */
export function shows(session?: string): boolean {
  const { a, fixed } = chosen(session);
  return !!a && !fixed && !!a.passes && lines(a.id).length > 0;
}

/** Three bars, as many lit as the weight is heavy: the control's mark, where the agent control has the agent's. */
function Bars({ w }: { w: Weight }) {
  const lit = WEIGHTS.findIndex(([id]) => id === w) + 1;
  return (
    <svg class="wmark" viewBox="0 0 24 24" aria-hidden="true">
      {[6, 11, 16].map((h, i) => <rect class={i < lit ? undefined : 'off'} x={4 + i * 6.5} y={20 - h} width="4" height={h} rx="1.25" />)}
    </svg>
  );
}

/** Opens or closes the list. Open, it has the keyboard on the row of the weight chosen. */
let opener: HTMLElement | null = null;
export function open(on: boolean, source?: HTMLElement) {
  if (on) opener = source ?? document.activeElement as HTMLElement;
  cap.weights = on;
  if (!on) cap.agents = false;
  if (on) cap.choosing = false;
  page.focus = on ? '.weight-list [aria-selected=true]' : '#capture-input';
  redraw();
}

/** The control: the bars, the weight's name, a chevron and its key where there is room (the agent control's rules, parts.css). */
export function WeightControl({ session }: { session?: string }) {
  if (!shows(session)) return null;
  const name = named(weight()), words = `Task weight: ${name}`;
  return (
    <button type="button" class="cap-agent cap-weight" data-weight={weight()} aria-haspopup="listbox" aria-expanded={cap.weights} title={`${words}  ${spell(WEIGHT_KEY)}`} aria-label={`Choose task weight, ${name}`}
      aria-keyshortcuts={shortcut(WEIGHT_KEY)} onClick={e => open(!cap.weights,e.currentTarget)}
      onKeyDown={(e) => (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.preventDefault(), e.stopPropagation(), open(true,e.currentTarget))}>
      <Bars w={weight()} />
      <span class="nm">{name}</span>
      <I n="chev" />
      <Key k={WEIGHT_KEY} />
    </button>
  );
}

/** What the agent's ladder says of one weight, in quiet words: its model and its effort, or that the agent's own is used. */
function says(agent: string, w: Weight): string {
  const line = lines(agent).find((l) => l.weight === w);
  return line ? [line.model, line.effort && `${line.effort} effort`].filter(Boolean).join(', ') : `${agentName(agent)}'s own`;
}

/** The list, in the Composer's foot where the row was, in the family of the agent's list: each weight a row with its bars,
 *  its name and what the ladder gives it, the one chosen selected. Picking one is for this task alone. */
export function WeightList({ session }: { session?: string }) {
  const agent = chosen(session).a?.id ?? '', on = weight();
  const panel = usePicker(menu => menu.closest('.agent-list')?.querySelector('.cap-weight') ?? menu.closest('.cap')?.querySelector('.cap-agent') ?? null, cancel => {
    cap.weights = false;
    page.focus = cancel && opener?.isConnected ? opener : '';
    redraw();
  });
  return (
    <div ref={panel} popover="manual" data-picker class="cap-list weight-list" role="listbox" aria-label="Choose task weight" data-keys onKeyDown={arrows}
      onMouseDown={e => e.preventDefault()}>
      {WEIGHTS.map(([w, name]) => (
        <button type="button" role="option" aria-selected={w === on} data-weight={w} title={`${name}: ${says(agent, w)}`}
          onClick={() => ((cap.weight = w === 'standard' ? undefined : w), open(false))}>
          <Bars w={w} />
          <span>{name}</span>
          <em>{says(agent, w)}</em>
        </button>
      ))}
    </div>
  );
}
