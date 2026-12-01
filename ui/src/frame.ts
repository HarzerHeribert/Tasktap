import { options } from 'preact';

/** One run of `work` in the next animation frame, however often it is asked for before then.
 *
 *  A size observer's callback measures, and whatever it writes that can move layout waits for the frame. A write made
 *  during the delivery can resize an element the browser observes, and the browser answers that with the page error
 *  "ResizeObserver loop completed with undelivered notifications". The first frame after the callback delivers the
 *  new size the ordinary way. `cancel` drops a pending run (a cleanup). */
export function nextFrame(work: () => void) {
  let frame = 0;
  const run = () => ((frame = 0), work());
  const ask = () => void (frame ||= requestAnimationFrame(run));
  ask.cancel = () => (cancelAnimationFrame(frame), (frame = 0));
  return ask;
}

/* A delivery: the browser runs the callbacks of every size observer that has news, one after another, each followed
 * by its microtasks, and measures again before it paints. Code that runs then and redraws can resize an observed
 * element after its notification was taken, and the browser reports the same page error. That code need not be a
 * callback: an event a callback sends, or the rest of an `await` that resumes in a callback's microtasks
 * (docs/build/ci-green6.md). So the page marks a delivery from its first callback until the next task, and every
 * Preact redraw asked for meanwhile runs in that task, once, after the browser has measured. */
let delivering = false;
const waiting = new Set<() => void>();
const ended = new MessageChannel();
ended.port1.onmessage = () => {
  delivering = false;
  const all = [...waiting];
  waiting.clear();
  for (const run of all) {
    try {
      run();
    } catch (error) {
      // One failed redraw stays a page error and does not hold back the others.
      queueMicrotask(() => {
        throw error;
      });
    }
  }
};
// A test process ends without waiting for this port.
(ended.port1 as { unref?: () => void }).unref?.();

/** A ResizeObserver that marks the delivery its callback runs in. The page creates no other kind. */
export function sizeObserver(callback: ResizeObserverCallback) {
  return new ResizeObserver((entries, observer) => {
    if (!delivering) {
      delivering = true;
      ended.port2.postMessage(null);
    }
    callback(entries, observer);
  });
}

/** `work` at once, or once after the delivery when asked during one, however often it is asked. */
export function afterDelivery(work: () => void) {
  const run = () => work();
  return () => (delivering ? void waiting.add(run) : run());
}

const render = options.debounceRendering;
options.debounceRendering = (redraw) => (delivering ? void waiting.add(redraw) : (render ?? queueMicrotask)(redraw));
