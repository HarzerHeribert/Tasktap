import { useEffect, useState } from 'preact/hooks';
import { cancelEnding, countdowns, finishEnding, label, layout, projectName, ui } from './model.ts';
import { paneOf } from './layout.ts';

/** A pending close follows its pane through tab moves and splits. A project
 * or session with no visible pane has its row directly under the window bar. */
export function EndingRows({ pane }: { pane?: string }) {
  const rows = [...countdowns].filter(([id, {request}]) => {
    const tree = layout(request.project);
    const place = request.kind !== 'close-workspace' && request.project === ui.view ? paneOf(tree, id)?.id : undefined;
    const visible = tree.focus && place !== tree.selected ? undefined : place;
    return pane === visible;
  });
  return rows.length ? <div class="ending-rows">{rows.map(([id, pending]) =>
    <EndingRow key={id} id={id} deadline={pending.deadline} />)}</div> : null;
}

function EndingRow({ id, deadline }: { id: string; deadline: number }) {
  const left = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const [seconds, show] = useState(left);
  useEffect(() => {
    // Align the next change to the deadline even if the pane was just moved.
    let timer: number;
    const tick = () => {
      const remaining = left();
      show(remaining);
      if (remaining) timer = window.setTimeout(tick, deadline - Date.now() - (remaining - 1) * 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [deadline]);
  const pending = countdowns.get(id);
  if (!pending) return null;
  const request = pending.request;
  const project = request.kind === 'close-workspace';
  const name = project ? projectName(request.project) : label(id);
  const what = (request.kind === 'stop' ? 'Stop ' : 'Close ') + name;
  const details = project ? request.busy.map(t => [label(t.id), ...t.runs.what].join(' — ')).join(', ') : request.runs?.what.join(', ');
  const description = details ? what + ' — ' + details : what;
  return <div class="ending-row" data-ending={id} role="group" data-description={description} aria-label={description}>
    <span class="ending-what" tabIndex={0} aria-label={description}>{what}</span>
    <span class="ending-time" role="timer">in {seconds} s</span>
    {details && <span class="ending-program">{details}</span>}
    <button type="button" class="btn" onClick={() => cancelEnding(id, true)}>Undo</button>
    <button type="button" class="btn danger" onClick={() => finishEnding(request)}>{request.kind === 'stop' ? 'Stop now' : 'Close now'}</button>
  </div>;
}

/** The row itself, the focused sidebar target, or the focused pane owns Esc.
 * A pane can have several closing tabs. Its active tab gets first refusal. */
export function endingAt(target: Element | null) {
  const exact = target?.closest<HTMLElement>('[data-ending],.srow,.tab')?.dataset;
  const id = exact?.ending ?? exact?.id;
  if (id && countdowns.has(id)) return id;
  const project = target?.closest<HTMLElement>('section.ws')?.dataset.workspace;
  if (project && countdowns.has(project)) return project;
  const pane = target?.closest('.pane');
  if (pane) {
    const active = pane.querySelector<HTMLElement>('.tabw.on .tab')?.dataset.id;
    if (active && countdowns.has(active)) return active;
    return pane.querySelector<HTMLElement>('[data-ending]')?.dataset.ending ??
      (countdowns.has(ui.view) ? ui.view : undefined);
  }
  // A native project menu can return focus to the window instead of a tab.
  if ((target === document.body || target?.closest('.bar')) && countdowns.get(ui.view)?.request.kind === 'close-workspace') return ui.view;
  return undefined;
}
