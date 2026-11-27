// “Package 30. Prism, the picked hand”, points 5 and 6. A scene holds what one play started, so the next press can
// stop all of it. Every motion runs from somewhere to the thing's resting state: a stopped motion is simply at rest,
// and with motion reduced nothing starts, which is the still twin. Times and curves are the tokens' (rule 10).
import { motionAllowed, token } from '../motion/timing.ts';

export type Part = Element | null | undefined;
/** When a motion starts and how long it runs, in the beats of its scene; `flash` shows nothing before it starts. */
export interface Step {
  at?: number;
  ms?: number;
  curve?: string;
  flash?: boolean;
  pseudo?: string;
}
let read: Record<'out' | 'leave' | 'glide' | 'spring' | 'soft' | 'even' | 'breathe', string> | undefined;
export const curve = () =>
  (read ??= {
    out: token('--ease'),
    leave: token('--ease-fold'),
    glide: token('--ease-glide'),
    spring: token('--spring-drop'),
    soft: token('--spring'),
    even: token('--ease-linear'),
    breathe: token('--ease-breathe'),
  });

export class Scene {
  private runs: { cancel(): void }[] = [];
  private timers: number[] = [];
  /** `k` scales the scene's beats to its token; `t0` starts it later, for things that arrive one after another. */
  k: number;
  t0: number;
  constructor(k = 1, t0 = 0) {
    this.k = k;
    this.t0 = t0;
  }
  stop() {
    for (const r of this.runs) r.cancel();
    this.timers.forEach(clearTimeout);
    this.runs.length = this.timers.length = 0;
  }
  sub(k: number, t0: number): Scene {
    const s = Object.create(this) as Scene;
    s.k = k;
    s.t0 = t0;
    return s;
  }
  a(el: Part, frames: Keyframe[], step: Step = {}) {
    if (!el || !motionAllowed()) return null;
    const run = el.animate(frames, {
      duration: (step.ms ?? 300) * this.k,
      delay: (step.at ?? 0) * this.k + this.t0,
      easing: step.curve ?? curve().out,
      fill: step.flash ? 'none' : 'backwards',
      ...(step.pseudo ? { pseudoElement: step.pseudo } : {}),
    });
    this.runs.push(run);
    return run;
  }
  /** A line draws itself from its start. */
  draw(el: Part, at: number, ms: number, c?: string) {
    if (!el || !motionAllowed()) return null;
    const L = (el as SVGGeometryElement).getTotalLength() + 0.5;
    return this.a(
      el,
      [
        { strokeDasharray: `0 ${L}`, opacity: 0 },
        { strokeDasharray: `${L * 0.04} ${L}`, opacity: 1, offset: 0.04 },
        { strokeDasharray: `${L} 0`, opacity: 1 },
      ],
      { at, ms, curve: c },
    );
  }
  /** A thing lands on the spring. */
  pop(el: Part, at: number, ms = 520) {
    return this.a(
      el,
      [{ transform: 'scale(0)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1 }],
      { at, ms, curve: curve().spring },
    );
  }
  /** Something that happens at a beat, such as sparks. Skipped with motion reduced. */
  at(t: number, fn: () => void) {
    if (motionAllowed()) this.timers.push(window.setTimeout(fn, t * this.k + this.t0));
  }
  /** One call per frame for `ms`, with how far along it is. */
  frame(ms: number, fn: (p: number) => void) {
    if (!motionAllowed()) return;
    const from = performance.now() + this.t0,
      span = ms * this.k;
    let id = 0,
      dead = false;
    const step = (now: number) => {
      if (dead) return;
      const p = Math.min(1, Math.max(0, (now - from) / span));
      fn(p);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    this.runs.push({
      cancel() {
        dead = true;
        cancelAnimationFrame(id);
      },
    });
  }
}
/** The places along a path, as moves from its start or to its end. */
export function along(path: SVGGeometryElement, from: 'start' | 'end', n = 14): Keyframe[] {
  const L = path.getTotalLength(),
    o = path.getPointAtLength(from === 'end' ? L : 0);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = path.getPointAtLength((L * i) / n);
    return { transform: `translate(${(p.x - o.x).toFixed(2)}px,${(p.y - o.y).toFixed(2)}px)` };
  });
}
