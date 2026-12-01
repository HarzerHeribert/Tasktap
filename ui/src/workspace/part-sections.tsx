import { nextFrame, sizeObserver } from '../frame.ts';
import { DeliveryRings } from './delivery.tsx';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { AuthorMark, authorName } from './authored.tsx';
import { toolName } from './plan-tools.ts';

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
    <span class="insert-line"/>{arrow && <svg class="arrow-head" viewBox="0 0 6 8" aria-hidden="true"><path d="m1 1 4 3-4 3"/></svg>}
    <span class="insert-plus" aria-hidden="true">+</span>
  </button>;
}

export function FlowPicture({ page, steps, selected, select, edit, fresh, after, nameField, editingKey, insert }: {
  page: PlanPage; steps: PlanElement[]; selected: string; select: (key: string) => void; edit: (e: PlanElement) => void;
  fresh: (key: string) => boolean; after?: string | null; nameField?: ComponentChildren; editingKey?: string;
  insert: (after: string) => void;
}) {
  const width = useRef<HTMLSpanElement>(null);
  const [columns, setColumns] = useState(1);
  useLayoutEffect(() => {
    const ruler = width.current!, grid = ruler.parentElement!;
    // Turning the arrows changes the grid's height. Only its width determines the tracks.
    const measure = () => setColumns(getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    measure();
    // The columns are drawn from the next frame: a write during the delivery could resize what is observed.
    const measured = nextFrame(measure), observer = sizeObserver(measured);
    observer.observe(ruler);
    return () => (observer.disconnect(), measured.cancel());
  }, []);
  const cells: (PlanElement | null)[] = [...steps];
  if (nameField && !editingKey) cells.splice(after ? steps.findIndex(e => e.key === after) + 1 : 0, 0, null);
  return <div class="flow-picture" data-single={columns === 1 || undefined} role="group" aria-label="Flow steps">
    <span ref={width} class="flow-width" aria-hidden="true"/>
    {cells.map((step, i) => {
      const next = cells[i + 1];
      const field = !step || step.key === editingKey;
      return <div class="flow-cell" data-wrap={columns > 1 && (i + 1) % columns === 0 && i + 1 < cells.length || undefined} key={step?.key ?? 'new'}>
        {field ? nameField : <button type="button" tabIndex={0} class="flow-node" data-step={step.key} title={step.name}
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
          <strong>{step.name}</strong><span class="entry-end"><DeliveryRings page={page} at={step.key}/></span>
        </button>}
        {!field && <InsertPlace arrow end={i === cells.length - 1} label={next ? 'Add a step between ' + step.name + ' and ' + next.name : 'Add a step after ' + step.name} add={() => insert(step.key)}/>}
        {field && <span class="flow-arrow" data-end={i === cells.length - 1 || undefined} aria-hidden="true"><span class="insert-line"/>{next && <svg class="arrow-head" viewBox="0 0 6 8"><path d="m1 1 4 3-4 3"/></svg>}</span>}
      </div>;
    })}
  </div>;
}
