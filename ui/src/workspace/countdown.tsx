import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cancelEnding, countdowns, finishEnding, label, layout, projectName, ui } from './model.ts';
import { createPortal } from 'preact/compat';
import { Failed } from '../signs/index.tsx';
import { paneOf } from './layout.ts';

/** A pending close follows its pane through tab moves and splits. A project
 * or session with no visible pane has its row directly under the window bar. */
export function EndingRows({ pane, width }: { pane?: string; width?: number }) {
  const rows = [...countdowns].filter(([id, {request, phase}]) => {
    // Package 31 closes an idle terminal without a countdown. Its refusal still belongs here.
    const idle = request.kind === 'close-workspace' ? request.busy.every(t => t.runs.state === 'idle') : request.runs?.state === 'idle';
    if (idle && phase === 'sending') return false;
    const tree = layout(request.project);
    const place = request.kind !== 'close-workspace' && request.project === ui.view ? paneOf(tree, id)?.id : undefined;
    const visible = tree.focus && place !== tree.selected ? undefined : place;
    return pane === visible;
  });
  const contents = rows.map(([id, pending]) => <EndingRow key={id} id={id} deadline={pending.deadline} />);
  if (!pane) return <div class="ending-rows window-endings">{contents}</div>;
  if (!rows.length) return null;
  // “Ending running work”. A split can be dragged narrower than a single labelled key.
  // Keep the ordinary one-line countdown at the window bar when its controls cannot fit.
  const bar = width !== undefined && width < 180 && document.querySelector('.window-endings');
  return bar ? createPortal(contents, bar) : <div class="ending-rows">{contents}</div>;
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
  const endButton = useRef<HTMLButtonElement>(null);
  const sentFromButton = useRef(false);
  useLayoutEffect(() => {
    // “Before ending a running session”. Replacing the sending row with its
    // refusal can blur the button in WebKit. Keep the retry under the keyboard
    // unless the person moved focus elsewhere while the call was outstanding.
    if (pending?.phase !== 'failed' || !sentFromButton.current) return;
    sentFromButton.current = false;
    if (document.activeElement === document.body) endButton.current?.focus({preventScroll:true});
  }, [pending?.phase]);
  if (!pending) return null;
  const request = pending.request;
  const project = request.kind === 'close-workspace';
  const name = project ? projectName(request.project) : label(id);
  const what = (request.kind === 'stop' ? 'Stop ' : 'Close ') + name;
  const details = project ? request.busy.map(t => [label(t.id), ...t.runs.what].join(' — ')).join(', ') : request.runs?.what.join(', ');
  const description = details ? what + ' — ' + details : what;
  const failed = pending.phase === 'failed', sending = pending.phase === 'sending';
  const verb = request.kind === 'stop' ? 'Stop' : 'Close';
  return <div class="ending-row" data-ending={id} role="group" data-description={description} aria-label={description}>
    {failed ? <Failed as="span"><span>{what} failed. {pending.reason}</span></Failed> :
      <span class="ending-what" tabIndex={0} aria-label={description}>{what}{sending ? '…' : ''}</span>}
    {pending.phase === 'countdown' && <><span class="ending-time" role="timer">in {seconds} s</span>
      {details && <span class="ending-program">{details}</span>}</>}
    {!sending && <button key="undo" type="button" class="btn" onClick={() => cancelEnding(id, true)}>{failed ? 'Dismiss' : 'Undo'}</button>}
    <button key="end" ref={endButton} type="button" class={sending ? 'btn danger is-off' : 'btn danger'} aria-disabled={sending}
      onClick={e => { e.currentTarget.focus(); if (!sending) { sentFromButton.current = true; void finishEnding(request); } }}>{verb}{failed ? ' again' : sending ? '…' : ' now'}</button>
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
    const sibling = [...countdowns.keys()].find(key => paneOf(layout(ui.view),key)?.id === pane.getAttribute('data-pane'));
    return sibling ??
      (countdowns.has(ui.view) ? ui.view : undefined);
  }
  // A native project menu can return focus to the window instead of a tab.
  if ((target === document.body || target?.closest('.bar')) && countdowns.get(ui.view)?.request.kind === 'close-workspace') return ui.view;
  return undefined;
}
