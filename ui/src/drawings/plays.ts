// “Package 30. Prism, the picked hand”, point 2. Each drawing plays what its tool makes, once. `q` finds a part of
// the drawing by its `data-p`. The beats are written for a play of 1200; the scene scales them to --t-play.
// Lines draw themselves; everything else moves by transform and opacity alone (rule 10).
import { along, curve, type Scene } from '../prism/scene.ts';
import { sparksAt } from '../prism/sparks.ts';
import type { DrawingName } from './hand.ts';

type Find = (part: string) => SVGGeometryElement | null;
const tr = (x: number, y: number, s = 1) => `translate(${x}px,${y}px) scale(${s})`;
const len = (el: SVGGeometryElement) => el.getTotalLength() + 0.5;

export const plays: Record<DrawingName, (q: Find, S: Scene, large: boolean) => void> = {
  // The pointer drags a frame open, presses, and the frame takes.
  select(q, S) {
    const c = curve();
    S.a(q('mq'), [{ transform: 'scale(.04)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'scale(1)', opacity: 1 }], { ms: 520 });
    S.a(
      q('ptr'),
      [
        { transform: tr(-9.5, -7.5), easing: c.out },
        { transform: tr(0, 0), offset: 0.52, easing: c.leave },
        { transform: tr(0, 0, 0.78), offset: 0.62, easing: c.spring },
        { transform: tr(0, 0, 1) },
      ],
      { ms: 1000, curve: c.even },
    );
    S.a(q('take'), [{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 0 }], { at: 560, ms: 640, curve: c.even });
  },
  // The sheet is cut, its corner folds, two lines are written.
  note(q, S) {
    S.draw(q('sheet'), 0, 460);
    S.a(q('fold'), [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { at: 300, ms: 520, curve: curve().spring });
    S.draw(q('w1'), 560, 280);
    S.draw(q('w2'), 780, 240);
  },
  // The nib and its line share one clock.
  pen(q, S) {
    const c = curve(),
      ink = q('ink');
    if (!ink) return;
    S.draw(ink, 160, 720, c.glide);
    S.a(q('pen'), along(ink, 'end'), { at: 160, ms: 720, curve: c.glide });
    S.a(
      q('pen'),
      [{ transform: 'translate(0,0)' }, { transform: 'translate(1.6px,-1.6px)', easing: c.spring }, { transform: 'translate(0,0)' }],
      { at: 880, ms: 420, flash: true, curve: c.even },
    );
  },
  // The frame is drawn, the land rises, the sun comes up, light passes over the glass.
  picture(q, S) {
    const c = curve();
    S.draw(q('fr'), 0, 460);
    S.a(q('hill'), [{ transform: 'translateY(9px)' }, { transform: 'translateY(0)' }], { at: 240, ms: 620, curve: c.soft });
    S.a(q('sun'), [{ transform: 'translateY(11px) scale(.3)' }, { transform: 'translateY(0) scale(1)' }], { at: 440, ms: 700, curve: c.spring });
    S.a(
      q('sheen'),
      [{ transform: 'translateX(-12px)', opacity: 0 }, { opacity: 0.4, offset: 0.4 }, { transform: 'translateX(22px)', opacity: 0 }],
      { at: 780, ms: 520, curve: c.even },
    );
  },
  // A line leaves one part, the other part answers, a signal crosses.
  connection(q, S) {
    const c = curve(),
      w = q('wire');
    if (!w) return;
    S.pop(q('a'), 0, 460);
    S.draw(w, 220, 460, c.glide);
    S.pop(q('b'), 560, 520);
    const k = along(w, 'start');
    k.forEach((f, i) => (f.opacity = i === 0 || i === k.length - 1 ? 0 : 1));
    S.a(q('pulse'), k, { at: 800, ms: 440, curve: c.glide });
  },
  // One step, then the next, then the next.
  flow(q, S) {
    const c = curve();
    [1, 2, 3].forEach((n, i) => {
      const t = i * 290;
      S.pop(q('b' + n), t, 480);
      S.a(q('f' + n), [{ opacity: 0 }, { opacity: 0.95, offset: 0.25 }, { opacity: 0 }], { at: t + 80, ms: 560, curve: c.even });
      if (n < 3) S.draw(q('e' + n), t + 200, 250, c.glide);
    });
  },
  // The light leaves one state, rides the arrow, fills the other, and comes home underneath.
  states(q, S) {
    const c = curve(),
      o = { ms: 1300, curve: c.even };
    S.draw(q('t1'), 0, 300, c.glide);
    S.pop(q('t2'), 220, 360);
    S.a(
      q('la'),
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1)', offset: 0.08, easing: c.breathe },
        { transform: 'scale(0)', offset: 0.24 },
        { transform: 'scale(0)', offset: 0.76, easing: c.spring },
        { transform: 'scale(1)' },
      ],
      o,
    );
    S.a(
      q('lb'),
      [
        { transform: 'scale(0)' },
        { transform: 'scale(0)', offset: 0.36, easing: c.spring },
        { transform: 'scale(1)', offset: 0.54 },
        { transform: 'scale(1)', offset: 0.6, easing: c.breathe },
        { transform: 'scale(0)', offset: 0.72 },
        { transform: 'scale(0)' },
      ],
      o,
    );
    const b = (x: number, y: number, t: number, a = 1) => ({ transform: `translate(${x}px,${y}px)`, opacity: a, offset: t });
    S.a(
      q('blob'),
      [
        b(0, 0, 0, 0), b(0, 0, 0.08), b(0, -5.75, 0.14), b(0.82, -8.33, 0.18), b(2.92, -10, 0.22), b(6.75, -10.8, 0.27),
        b(10.58, -10, 0.32), b(12.68, -8.33, 0.36), b(13.5, -5.75, 0.39), b(13.5, 0, 0.44), b(13.5, 0, 0.46, 0),
        b(13.5, 0, 0.58, 0), b(13.5, 0, 0.6), b(10.5, 4.2, 0.66), b(6.75, 5.4, 0.71), b(3, 4.2, 0.76), b(0, 0, 0.82),
        b(0, 0, 0.86, 0), b(0, 0, 1, 0),
      ],
      o,
    );
  },
  // A frame, its bar, then the screen is laid out under a passing scan.
  look(q, S) {
    S.draw(q('fr'), 0, 440);
    S.draw(q('bar'), 260, 280);
    S.pop(q('blk'), 480, 520);
    S.draw(q('l1'), 660, 220);
    S.draw(q('l2'), 800, 200);
    S.a(
      q('scan'),
      [{ transform: 'translateY(0)', opacity: 0 }, { opacity: 0.9, offset: 0.15 }, { opacity: 0.9, offset: 0.8 }, { transform: 'translateY(9.5px)', opacity: 0 }],
      { at: 340, ms: 760, curve: curve().even },
    );
  },
  // A way reaches the choice, both ways are tried, one is given up, the other is taken.
  decision(q, S) {
    const c = curve(),
      y = q('yes'),
      n = q('try');
    if (!y || !n) return;
    const L = len(y),
      M = len(n),
      o = { at: 340, ms: 900, curve: c.even };
    S.draw(q('in'), 0, 220, c.glide);
    S.a(
      q('dia'),
      [{ transform: 'scale(0) rotate(-90deg)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'scale(1) rotate(0deg)', opacity: 1 }],
      { at: 120, ms: 520, curve: c.spring },
    );
    S.a(
      y,
      [
        { strokeDasharray: `0 ${L}`, opacity: 0, easing: c.out },
        { strokeDasharray: `${L * 0.5} ${L}`, opacity: 1, offset: 0.3 },
        { strokeDasharray: `${L * 0.5} ${L}`, opacity: 1, offset: 0.56, easing: c.out },
        { strokeDasharray: `${L} ${L}`, opacity: 1 },
      ],
      o,
    );
    S.a(
      n,
      [
        { strokeDasharray: `0 ${M}`, opacity: 0, easing: c.out },
        { strokeDasharray: `${M * 0.5} ${M}`, opacity: 1, offset: 0.3 },
        { strokeDasharray: `${M * 0.5} ${M}`, opacity: 1, offset: 0.5, easing: c.leave },
        { strokeDasharray: `0 ${M}`, opacity: 0, offset: 0.8 },
        { strokeDasharray: `0 ${M}`, opacity: 0 },
      ],
      o,
    );
    S.a(q('no'), [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 0.8 }], o);
    S.pop(q('end'), 1080, 520);
    S.a(q('halo'), [{ transform: 'scale(.6)', opacity: 0.9 }, { transform: 'scale(3.4)', opacity: 0 }], { at: 1100, ms: 600, flash: true });
  },
  // Three pieces fall into the box, the box takes the weight, the tape seals.
  package(q, S) {
    const c = curve();
    S.a(q('box'), [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0)' }], { ms: 300 });
    (
      [
        ['p1', 9.7, 12.5],
        ['p2', 0, 15],
        ['p3', -9.7, 12],
      ] as const
    ).forEach(([p, x, y], i) =>
      S.a(
        q(p),
        [
          { opacity: 0, transform: 'translate(0px,0px) rotate(-50deg)' },
          { opacity: 1, offset: 0.2 },
          { opacity: 1, offset: 0.78 },
          { opacity: 0, transform: `translate(${x}px,${y}px) rotate(25deg)` },
        ],
        { at: 140 + i * 150, ms: 460, curve: c.leave },
      ),
    );
    S.a(q('box'), [{ transform: 'scale(1.07,.88)' }, { transform: 'scale(1,1)' }], { at: 820, ms: 520, curve: c.spring, flash: true });
    S.draw(q('seam'), 760, 260);
    S.draw(q('tape'), 940, 300);
  },
  // The probe runs along the plan's edge, finds the corner that was left open, and goes in.
  challenge(q, S, large) {
    const c = curve(),
      ms = 1000,
      at = 260,
      hit = at + ms * 0.8;
    S.draw(q('plan'), 0, 460, c.glide);
    S.a(
      q('probe'),
      [
        { transform: 'translate(-10px,-4.6px)', opacity: 0 },
        { transform: 'translate(-10px,-4.6px)', opacity: 1, offset: 0.1, easing: c.glide },
        { transform: 'translate(-1.5px,-4.6px)', opacity: 1, offset: 0.56, easing: c.out },
        { transform: 'translate(1.4px,-3.4px)', opacity: 1, offset: 0.66, easing: c.leave },
        { transform: 'translate(-1.5px,1.5px)', opacity: 1, offset: 0.8, easing: c.spring },
        { transform: 'translate(0px,0px)', opacity: 1 },
      ],
      { at, ms, curve: c.even },
    );
    ['k1', 'k2', 'k3'].forEach((k, i) =>
      S.a(
        q(k),
        [{ opacity: 0, transform: 'scale(.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.5)' }],
        { at: hit + i * 30, ms: 440, flash: true },
      ),
    );
    const split = (x: number, y: number) => [
      { opacity: 0, transform: 'translate(0,0)' },
      { opacity: 0.95, transform: `translate(${x}px,${y}px)`, offset: 0.2 },
      { opacity: 0, transform: 'translate(0,0)' },
    ];
    S.a(q('g1'), split(-1.6, 0.9), { at: hit, ms: 480, flash: true });
    S.a(q('g2'), split(1.3, -0.9), { at: hit, ms: 480, flash: true });
    S.a(
      q('plan'),
      [{ transform: 'translate(0,0)' }, { transform: 'translate(-.7px,.7px)' }, { transform: 'translate(.4px,-.4px)' }, { transform: 'translate(0,0)' }],
      { at: hit, ms: 300, flash: true, curve: c.even },
    );
    // Sparks where the challenge hits, on the large drawing only: a 24 px key is too small to carry them.
    if (large)
      S.at(hit, () => {
        const tip = q('tip');
        if (tip) sparksAt(tip, { n: 12, speed: 150, dir: Math.PI * 0.75, arc: 1.8, g: 60, life: 520 });
      });
  },
  // The board: one card, the line that joins, the other card.
  board(q, S) {
    S.pop(q('a'), 0, 460);
    S.draw(q('wire'), 220, 460, curve().glide);
    S.pop(q('b'), 560, 520);
  },
};
