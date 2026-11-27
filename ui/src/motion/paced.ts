// “Signs”: pace breathing marks and skeletons while their work lasts.
import { pace } from './pace.ts';

/** The loops, by their keyframes' names. */
const LOOPS = new Set(['working', 'loading', 'loading-spin']);

type Held = { el: Element; pseudo: string | null; name: string; time: number };
const held = new Map<CSSAnimation, Held>();
let raf = 0, last = 0;

/** Takes the loops the compositor would run. */
function take() {
  for (const a of document.getAnimations()) {
    if (!(a instanceof CSSAnimation) || held.has(a) || !LOOPS.has(a.animationName)) continue;
    const effect = a.effect as KeyframeEffect | null, el = effect?.target;
    if (!effect || !el) continue;
    const time = Number(a.currentTime ?? 0);
    a.pause();
    a.currentTime = time;
    held.set(a, { el, pseudo: effect.pseudoElement, name: a.animationName, time });
  }
}

/** Whether CSS has it running (window.css holds the light's loops while it rests). */
function runs(h: Held) {
  const s = getComputedStyle(h.el, h.pseudo), names = s.animationName.split(', '), states = s.animationPlayState.split(', ');
  return (states[Math.max(0, names.indexOf(h.name)) % states.length] ?? 'running') === 'running';
}

function frame(at: number) {
  raf = 0;
  if (!pace.take(at)) return void (raf = requestAnimationFrame(frame));
  const dt = last ? at - last : 0;
  last = at;
  // Every loop's state is read before any is moved: the page's styles worked out once, not once for each.
  const live = [...held].filter(([a, h]) => {
    const gone = a.playState === 'idle' || !h.el.isConnected;
    if (gone) held.delete(a);
    return !gone && runs(h);
  });
  for (const [a, h] of live) {
    // Its own clock, moved on by the time that passed, as the compositor's would be.
    const end = Number(a.effect?.getComputedTiming().endTime);
    h.time = Math.min(end, h.time + dt);
    a.currentTime = h.time;
    if (h.time >= end) held.delete(a);
  }
  if (live.length) raf = requestAnimationFrame(frame);
  else last = 0;
}

/** A loop may have begun, or begun to run again: it is taken, and moved from the next frame the pace allows. */
export function wake() {
  take();
  if (raf || !held.size) return;
  raf = requestAnimationFrame(frame);
}

// Taken before the frame it would first be drawn in: the compositor never runs it.
document.addEventListener('animationstart', (e) => LOOPS.has(e.animationName) && wake(), true);
