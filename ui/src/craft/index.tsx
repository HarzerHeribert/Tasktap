// “Craft”, the shared foundation (docs/build/craft-foundation.md): the surface, the head with its tile, statement,
// facts and one key, the well, fact columns, the cut of a machine string, and the signs of work (the work sign, the
// shimmering word, the running clock, the light across a surface). Every component of the window in the approved
// manner is built from these; nothing parallel to them is built elsewhere.
import type { ButtonHTMLAttributes, ComponentChildren, HTMLAttributes } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Glyph } from '../ui.tsx';
import { count, installWork } from './clock.ts';
import { installReveal } from './cut.ts';
import { Dots } from './sign.tsx';
import '../draw/draw.css';
import './craft.css';

installWork();
installReveal();

export { Dots } from './sign.tsx';
export { clockWords } from './clock.ts';
export { fontOf, roomBeside, wholeWords } from './cut.ts';

type Div = Omit<HTMLAttributes<HTMLDivElement>, 'class'>;

/** One surface per thing. `live` while work goes on there: its light crosses it about every three seconds. The light
 *  is its first child, so `crossOnce` can send it across once when the surface is selected or arrived at. */
export function Surface({ live = false, class: cls, children, ...rest }: Div & { live?: boolean; class?: string; children?: ComponentChildren }) {
  return (
    <div class={'craft-surface' + (cls ? ' ' + cls : '')} {...rest}>
      <Light live={live} />
      {children}
    </div>
  );
}

/** The light across a surface: endless while `live`, else still until `crossOnce` sends it across. It clips itself to
 *  the corners of whatever it stands in (its parent is positioned and rounded). */
export function Light({ live = false }: { live?: boolean }) {
  return <span class="craft-light" data-work={live ? 'light' : undefined} aria-hidden="true" />;
}

/** The single crossing: the light of `host` (a surface, or anything that holds a `Light` as a direct child) crosses it
 *  once, as it is selected or arrived at. Nothing where motion is reduced or still: the selected state shows by itself. */
export function crossOnce(host: Element | null | undefined) {
  const light = host?.querySelector<HTMLElement>(':scope > .craft-light');
  if (!light) return;
  light.removeAttribute('data-cross');
  void light.offsetWidth;
  light.setAttribute('data-cross', '');
}

/** The head row: a tile carrying the state as a glyph, the statement in weight 500, one quiet line of facts under it,
 *  and the one key at the right. */
export function Head({ tile, statement, facts, keys }: {
  tile: ComponentChildren; statement: ComponentChildren; facts?: ComponentChildren; keys?: ComponentChildren;
}) {
  return (
    <div class="craft-head">
      <span class="craft-tile">{tile}</span>
      <div class="craft-said">
        <p class="craft-statement">{statement}</p>
        {facts !== undefined && <p class="craft-facts">{facts}</p>}
      </div>
      {keys}
    </div>
  );
}

export type Tint = 'passed' | 'failed' | 'quiet' | 'active' | 'waits';
/** A word of the facts line in its tint: green for passed, red for failed, quiet for what has not happened, the accent
 *  for what is active, amber only for what waits on the person; no tint is the facts' own quiet tone. */
export function Word({ tint, children }: { tint?: Tint; children: ComponentChildren }) {
  return <span data-tint={tint}>{children}</span>;
}

/** The one key of a head. It names its thing and its outcome; `also` are the labels it takes in other states, so that
 *  its width is its widest label's and nothing beside it moves when its label changes. */
export function Key({ also = [], children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'class'> & { also?: string[]; children: string }) {
  return (
    <button type="button" class="craft-key" {...rest}>
      <span>{children}</span>
      {also.filter((w) => w !== children).map((w) => <span key={w} data-sizer aria-hidden="true">{w}</span>)}
    </button>
  );
}

/** The well: the material itself (a command, code, quoted words, a file) with its writer's mark before it. */
export function Well({ who, children }: { who?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="craft-well">
      {who && <span class="craft-who">{who}</span>}
      {children}
    </div>
  );
}

/** A machine string (a command, a path, a file name), cut on one line at the letter where it does not fit, and shown
 *  whole while the pointer rests on it or the keyboard is on it. `code` sets it in the monospace face. */
export function Cut({ text, code = false, label, marked = false }: { text: string; code?: boolean; label?: string; marked?: boolean }) {
  const Tag = code ? 'code' : 'span';
  return <Tag class="craft-cut" data-reveal data-name data-marked={marked || undefined} tabIndex={0} aria-label={label}>{text}</Tag>;
}

export type Verdicts = 'open' | 'passed' | 'failed' | 'stopped';
const VERDICTS: Record<Verdicts, { tint: Tint; draw: () => ComponentChildren }> = {
  open: { tint: 'quiet', draw: () => <circle cx="8" cy="8" r="4.6" stroke-width="1.4" /> },
  passed: { tint: 'passed', draw: () => <path d="M3.2 8.4l3.1 3.1 6.5-7" stroke-width="1.6" /> },
  failed: { tint: 'failed', draw: () => <path d="M4 4l8 8M12 4l-8 8" stroke-width="1.6" /> },
  stopped: { tint: 'quiet', draw: () => <rect x="4.4" y="4.4" width="7.2" height="7.2" rx="1.6" stroke-width="1.4" /> },
};
/** A verdict as a tile's glyph, in its tint: not yet or no longer (an open ring), passed (a tick), failed (a cross),
 *  stopped by the person (a square). */
export function Verdict({ is }: { is: Verdicts }) {
  const v = VERDICTS[is];
  return <svg class="craft-glyph" viewBox="0 0 16 16" data-tint={v.tint} data-verdict={is} aria-hidden="true">{v.draw()}</svg>;
}

/** Facts in columns: each a small quiet label (with a mark, if one says whose) over its full text. */
export function Columns({ children }: { children: ComponentChildren }) {
  return <div class="craft-columns">{children}</div>;
}
export function Fact({ label, mark, children }: { label: string; mark?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="craft-fact">
      <span class="craft-label">{mark}{label}</span>
      <p>{children}</p>
    </div>
  );
}

/** The work sign: an agent's own mark at work (its parts lit in turn), or the nine-dot grid for a run that is nobody's
 *  (no `agent`). */
export function WorkSign({ agent, size = 16 }: { agent?: string | null; size?: number }) {
  return agent ? <Glyph agent={agent} size={size} working /> : <Dots />;
}

/** The shimmering word: words of work (“Running”, “Claude Code writes in Core”), a crest of light crossing them while
 *  the work goes on. Still, it is the words in their own tone. */
export function Shimmer({ children }: { children: string }) {
  return (
    <span class="craft-shimmer">
      {children}
      <span data-work="shimmer" data-words={children} aria-hidden="true" />
    </span>
  );
}

/** The running clock: the time since `since` (ms since the epoch), “0:42”, counted on the window's one timer while it
 *  is on screen. */
export function Clock({ since }: { since: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => (ref.current ? count(ref.current, since) : undefined), [since]);
  return <span class="craft-clock" data-since={since} ref={ref} />;
}
