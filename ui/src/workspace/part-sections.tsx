import { DeliveryRings } from './delivery.tsx';
import '../draw/draw.css';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { AuthorMark, authorName } from './authored.tsx';
import { toolName } from './plan-tools.ts';
import { installReveal } from './name-reveal.ts';
import { fontOf, roomBeside, wholeWords } from './name-cut.ts';

installReveal();

/** “A name shown whole”: a step's name on its one line in the List, cut after its last whole word that fits the card
 *  at its most width; the whole name shows while the step is pointed at or has the keyboard (name-reveal.ts). */
function StepName({ name }: { name: string }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, show] = useState(name);
  useLayoutEffect(() => {
    const el = ref.current, card = el?.parentElement;
    if (!el || !card) return;
    let frame = 0;
    const fit = () => {
      // The room the name has when the card stands at its most width: what the card's padding, its gaps and the
      // pieces beside the name leave of it.
      show(wholeWords(name, roomBeside(el, card, parseFloat(getComputedStyle(card).maxWidth)), fontOf(getComputedStyle(el))));
    };
    fit();
    // A delivery ring that comes or goes beside the name changes its room: the cut follows on the next frame.
    const beside = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    for (const c of card.children) if (c !== el) beside.observe(c);
    return () => { beside.disconnect(); cancelAnimationFrame(frame); };
  }, [name]);
  // A screen reader reads the whole name wherever the eye reads it cut.
  return <strong ref={ref} data-name data-full={name} aria-label={shown === name ? undefined : name}>{shown}</strong>;
}

export function Section({ tool, name = toolName(tool), count, open = true, toggle, writers = [], delivery, children }: {
  tool: ToolName; name?: string; count?: number; open?: boolean; toggle?: () => void;
  delivery?: ComponentChildren; writers?: PlanAuthor[]; children?: ComponentChildren;
}) {
  const heading = <>
    <Drawing name={tool}/>
    <span>{name} {!!count && <span class="section-count">{count}</span>}</span>
    <span class="section-end">
      {!open && [...new Map(writers.map(a => [authorName(a), a])).values()].map(a => <AuthorMark key={authorName(a)} author={a} fresh/>)}
      {!open && delivery}
      {toggle && <svg viewBox="0 0 16 16" class="section-chevron" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>}
    </span>
  </>;
  return <section class="part-section" aria-label={name} data-tool={tool}>
    <h2 class="part-tool-heading">{toggle ? <button type="button" class="section-toggle" tabIndex={0} aria-expanded={open} onClick={toggle}>{heading}</button> : heading}</h2>
    {open && children}
  </section>;
}

/** The insertion button stays in tab order at the join, including the arrow after the final step. */
export function InsertPlace({ label, add, arrow, end }: { label: string; add: () => void; arrow?: boolean; end?: boolean }) {
  return <button type="button" tabIndex={0} class={arrow ? 'flow-arrow' : 'row-insert'} data-end={end || undefined}
    aria-label={label} title={label} onClick={add}>
    <span class="insert-line"/>{arrow && <svg class="arrow-head" viewBox="0 0 8 7" aria-hidden="true"><path d="M0 0 8 3.5 0 7z"/></svg>}
    <span class="insert-plus" aria-hidden="true">+</span>
  </button>;
}

/** “Same page”, the drawings: a flow is one row, left to right, of equal cards; a long flow scrolls sideways in its
 *  section and never turns down to a second row. */
export function FlowPicture({ page, steps, selected, select, edit, fresh, after, nameField, editingKey, insert }: {
  page: PlanPage; steps: PlanElement[]; selected: string; select: (key: string) => void; edit: (e: PlanElement) => void;
  fresh: (key: string) => boolean; after?: string | null; nameField?: ComponentChildren; editingKey?: string;
  insert: (after: string) => void;
}) {
  const cells: (PlanElement | null)[] = [...steps];
  if (nameField && !editingKey) cells.splice(after ? steps.findIndex(e => e.key === after) + 1 : 0, 0, null);
  return <div class="flow-picture" role="group" aria-label="Flow steps"><div class="flow-steps">
    {cells.map((step, i) => {
      const next = cells[i + 1];
      const field = !step || step.key === editingKey;
      return <div class="flow-cell" key={step?.key ?? 'new'}>
        {field ? nameField : <button type="button" tabIndex={0} class="flow-node" data-step={step.key} data-reveal="down"
          aria-pressed={selected === step.key} onClick={() => select(selected === step.key ? '' : step.key)}
          onDblClick={() => edit(step)} onKeyDown={event => {
            const direction = ['ArrowRight','ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 0;
            if (direction) {
              event.preventDefault();
              const nodes = [...event.currentTarget.closest('.flow-picture')!.querySelectorAll<HTMLButtonElement>('.flow-node')];
              const target = nodes[Math.max(0, Math.min(nodes.length - 1, nodes.indexOf(event.currentTarget) + direction))]!;
              select(target.dataset.step!); target.focus();
            }
          }}>
          <span class="mark-column"><AuthorMark author={step.author} fresh={fresh(step.key)}/></span>
          <StepName name={step.name}/><span class="entry-end"><DeliveryRings page={page} at={step.key}/></span>
        </button>}
        {!field && <InsertPlace arrow end={i === cells.length - 1} label={next ? 'Add a step between ' + step.name + ' and ' + next.name : 'Add a step after ' + step.name} add={() => insert(step.key)}/>}
        {field && <span class="flow-arrow" data-end={i === cells.length - 1 || undefined} aria-hidden="true"><span class="insert-line"/>{next && <svg class="arrow-head" viewBox="0 0 8 7"><path d="M0 0 8 3.5 0 7z"/></svg>}</span>}
      </div>;
    })}
  </div></div>;
}
