import { duration } from '../motion/timing.ts';
// Opening and folding the notch. The page decides; the host moves the panel and the keyboard.
import { cap, invite, rollsHere } from '../capture.tsx';
import { end } from '../speech/record.ts';
import { call, fail, page, redraw, ui, type View } from './model.ts';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** The end of a fold's animation: its own timer, so a hover or a question's timer cannot cancel
 *  it and leave the folded notch's rows in place. */
let retract = 0;

/** The notch's Composer was shown since the page started. */
let shown = false;
export function reveal(mode: 'hover' | 'pinned', view: View, focus = '') {
  const opening = ui.mode === 'closed';
  clearTimeout(ui.timer);
  clearTimeout(retract);
  ui.mode = ui.mode === 'pinned' ? 'pinned' : mode;
  ui.view = view;
  ui.retracting = false;
  page.focus = focus;
  page.error = '';
  void call('host.notch', { open: true, height: ui.height }).catch(fail);
  redraw();
  // The Composer opening again shows the next line (the first time, the first): once drawn and given the keyboard,
  // rolled in where it rolls.
  if (opening && (view === 'home' || ui.capturing)) (shown ? queueMicrotask(() => invite.next(rollsHere())) : (shown = true));
}

export function fold() {
  // Already folding or folded: what it still has to do is cancel a reveal on its way, such as
  // the pointer's, so an action taken as the notch folds never leaves it opening again.
  if (ui.mode === 'closed') return void clearTimeout(ui.timer);
  clearTimeout(ui.timer);
  Object.assign(ui, { mode: 'closed', retracting: true, capturing: false, auto: false, touched: false });
  // A recording does not go on in a notch that is put away: it ends as letting go ends it.
  end();
  cap.choosing = false;
  page.error = '';
  // The next opening starts with a fresh Composer receipt.
  cap.sent = null;
  void call('host.notch', { open: false }).catch(fail);
  redraw();
  clearTimeout(retract);
  retract = window.setTimeout(() => {
    ui.retracting = false;
    ui.seen.clear();
    redraw();
  }, reduceMotion.matches ? 0 : duration('--t-notch-fold'));
}

/** The workspace, showing a session's terminal; the notch folds. */
export function peek(session: string) {
  void call('host.show', { surface: 'workspace', at: session }).then(fold, fail);
}
