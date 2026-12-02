// “A place that breathes while work goes on”. While the service reports an agent acting at a place, the place carries
// `data-live` and breathes (arrivals.css): its tint and ring rise and fall slowly. Every breath runs on one clock, the
// document timeline's own origin, so that any number of live places and the agents' marks at them rise and fall as
// one. Only what is on screen breathes: a live place outside the viewport rests at its still tint. When the mark ends,
// the place's tint fades from where its breath stood to nothing, and the view is still.
//
// How a caller marks a place as live: the service's live mark (`project.signal`, sent by every `tasktap project`
// command for the place it acts at, standing while the command's connection is open and three seconds after) reaches
// the window through `LivePlaces` (live-work.tsx); a view renders `data-live` on the place it draws for that key.
import { duration } from '../motion/timing.ts';

const BREATH = 'live-breathe';

type Stop = { offset: number; value: number };
let curve: Stop[] = [];
let period = 0;
let installed = false;

/** Where every breath stands now: the curve of `live-breathe` at the document timeline's current time. */
function breathNow(): number {
  const now = Number(document.timeline.currentTime ?? 0);
  if (!period || curve.length < 2) return 1;
  const at = (now % period) / period;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!, b = curve[i]!;
    if (at <= b.offset) return a.value + ((b.value - a.value) * (at - a.offset)) / Math.max(1e-6, b.offset - a.offset);
  }
  return curve.at(-1)!.value;
}

function learn(animation: Animation) {
  if (curve.length) return;
  const effect = animation.effect as KeyframeEffect | null;
  if (!effect) return;
  period = Number(effect.getComputedTiming().duration) || 0;
  curve = effect.getKeyframes()
    .map((k) => ({ offset: Number(k.computedOffset), value: parseFloat(String(k.opacity)) }))
    .filter((s) => Number.isFinite(s.value))
    .sort((a, b) => a.offset - b.offset);
}

const ending = new WeakMap<Element, MutationObserver>();

function watch(el: Element, away: IntersectionObserver) {
  away.observe(el);
  if (ending.has(el)) return;
  const was = new MutationObserver(() => {
    if (el.hasAttribute('data-live')) return;
    was.disconnect();
    ending.delete(el);
    away.unobserve(el);
    // The tint fades from where it stood: the breath's value, or the still tint where the place was not breathing.
    const still = el.hasAttribute('data-live-away') || !!el.closest('.project-board[data-detail=far]');
    el.removeAttribute('data-live-away');
    if (!el.isConnected) return;
    const html = el as HTMLElement;
    html.style.setProperty('--live-from', String(still ? 1 : breathNow()));
    el.setAttribute('data-live-ending', '');
    const done = () => {
      if (el.hasAttribute('data-live')) return;
      el.removeAttribute('data-live-ending');
      html.style.removeProperty('--live-from');
    };
    el.addEventListener('animationend', function rest(e) {
      if ((e as AnimationEvent).animationName !== 'live-rest') return;
      el.removeEventListener('animationend', rest);
      done();
    });
    // A fade that cannot run (reduced motion, a hidden pane) ends the tint at once.
    window.setTimeout(done, (duration('--live-rest') || 0) + 120);
  });
  was.observe(el, { attributes: true, attributeFilter: ['data-live'] });
  ending.set(el, was);
}

/** Installs the one clock, the on-screen gate and the fade at the end, once per window. */
export function installBreathing() {
  if (installed || typeof document === 'undefined' || typeof IntersectionObserver === 'undefined') return;
  installed = true;
  const away = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.toggleAttribute('data-live-away', !e.isIntersecting);
  });
  document.addEventListener('animationstart', (event) => {
    if (event.animationName !== BREATH) return;
    const el = event.target as Element;
    el.removeAttribute('data-live-ending');
    for (const a of document.getAnimations()) {
      if (!('animationName' in a) || (a as CSSAnimation).animationName !== BREATH) continue;
      learn(a);
      // One clock: every breath starts at the timeline's origin, so all of them stand at the same phase.
      if (a.startTime !== 0) a.startTime = 0;
    }
    watch(el, away);
  }, true);
}
