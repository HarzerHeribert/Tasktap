// “Package 30. Prism, the picked hand”, point 6. Effects that an event starts and that come to rest. Each has its
// still twin: with motion reduced none of them starts. Nothing here runs while the window rests.
import { useLayoutEffect, useRef } from 'preact/hooks';
import { duration, motionAllowed, timing, token } from '../motion/timing.ts';
import { Scene } from './scene.ts';
import { sparks, sparksAt } from './sparks.ts';

/** Only the light layer follows the pointer. The board masks its colour with the camera’s dot grid. */
export function Lamp({ dots = false }: { dots?: boolean } = {}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const lamp = ref.current!,
      host = lamp.parentElement!;
    let frame = 0,
      x = 0,
      y = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !motionAllowed()) return leave();
      const r = host.getBoundingClientRect();
      x = e.clientX - r.left + host.scrollLeft;
      y = e.clientY - r.top + host.scrollTop;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (dots) {
          lamp.style.setProperty('--pointer-x', x + 'px');
          lamp.style.setProperty('--pointer-y', y + 'px');
        } else lamp.style.transform = `translate(${x}px,${y}px)`;
        lamp.dataset.on = 'true';
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete lamp.dataset.on;
    };
    host.addEventListener('pointermove', move, { passive: true });
    host.addEventListener('pointerleave', leave);
    return () => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <i class={dots ? "board-lit-dots" : "prism-lamp"} aria-hidden="true" ref={ref} />;
}

/** The large drawing leans toward the pointer while the pointer rests on its tool. */
export function lean(large: HTMLElement | null | undefined, key: Element, e: PointerEvent) {
  if (!large || !motionAllowed()) return;
  const r = key.getBoundingClientRect();
  large.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 30).toFixed(1) + 'deg');
  large.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 30).toFixed(1) + 'deg');
}

/** An agent's light travels from the tool it used to the place on the board, once. Returns how to stop it. */
export function travel(from: Element, to: Element, challenge?: Element) {
  const a = from.getBoundingClientRect(),
    b = (challenge ?? to).getBoundingClientRect();
  if (!a.width || !b.width) return () => {};
  const scene = new Scene(),
    p0 = [a.right, a.top + a.height / 2] as const,
    p3 = [b.left + (challenge ? b.width / 2 : 8), b.top + b.height / 2] as const,
    p1 = [p0[0] + 90, p0[1]] as const,
    p2 = [p3[0] - 70, p3[1] - 70] as const,
    white = token('--lit-white'),
    ice = token('--lit-ice');
  let n = 0;
  scene.frame(duration('--t-card'), (p) => {
    const t = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
      u = 1 - t,
      at = (i: 0 | 1) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
    sparks(at(0), at(1), { n: 2, speed: 34, g: 0, life: 460, size: 1.3, colour: n++ % 3 ? ice : white });
    if (p === 1) {
      if (challenge) sparksAt(challenge, { n: 12, speed: 150, dir: Math.PI * .75, arc: 1.8, g: 60 });
      else sparks(p3[0], p3[1], { n: 12, speed: 150, g: 40, life: 520 });
    }
  });
  return () => scene.stop();
}

/** A card the hand let go settles on the spring. */
export function settle(board: Element | null, keys: string[]) {
  if (!board || !motionAllowed()) return;
  for (const key of keys)
    board
      .querySelector('[data-board-key="' + CSS.escape(key) + '"] > .board-card')
      ?.animate([{ transform: 'translateY(-8px) scale(1.06) rotate(-2deg)' }, { transform: 'scale(1)' }], timing('--t-card', '--spring-drop'));
}

// A celebration belongs to the press that caused it, at the place of that press: the key that was pressed turned
// into the sign. A sign that is merely shown again, or that a press elsewhere brought on screen, stays quiet.
let pressed = -Infinity,
  spot: [number, number] = [0, 0];
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      pressed = performance.now();
      spot = [e.clientX, e.clientY];
    },
    { capture: true, passive: true },
  );
  window.addEventListener('click', (e) => {
    // Assistive activation and keyboard-generated clicks have no pointer coordinates.
    if (e.detail !== 0 || !(e.target instanceof Element)) return;
    const button = e.target.closest('button');
    if (!button) return;
    const box = button.getBoundingClientRect();
    pressed = performance.now();
    spot = [box.left + box.width / 2, box.top + box.height / 2];
  }, { capture: true, passive: true });
  window.addEventListener(
    'keydown',
    (e) => {
      const b = (e.target as Element | null)?.getBoundingClientRect?.();
      if (!b || (e.key !== 'Enter' && e.key !== ' ')) return;
      pressed = performance.now();
      spot = [b.left + b.width / 2, b.top + b.height / 2];
    },
    { capture: true, passive: true },
  );
}
/** Sparks for something the person just kept, where they kept it. */
export function cheer(el: Element) {
  const b = el.getBoundingClientRect(),
    far = Math.hypot(b.left + b.width / 2 - spot[0], b.top + b.height / 2 - spot[1]);
  if (performance.now() - pressed < duration('--t-card') * 2 && far < 160) sparksAt(el, { n: 22 });
}

/** Capture the Keep key's position before the asynchronous write changes the page. */
export function keepCelebration() {
  const position = spot;
  const recent = performance.now() - pressed < duration('--t-card') * 2;
  return () => {
    if (recent && position === spot) sparks(position[0], position[1], { n: 22 });
  };
}
