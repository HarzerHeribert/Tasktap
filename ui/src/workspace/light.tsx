// The light on Home combines soft gradients with a band of chrome.
// “Signs” keeps ambient light still. Only a thinking or working agent animates
// the chrome. Reduce Motion and the person's Effects setting take precedence.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { routing } from '../capture.tsx';
import { built, still } from '../motion/engine.ts';
import { Motion, debug, effectsOf, lookOf } from '../motion/motion.tsx';
import { type RGB, lights } from '../motion/palette.ts';
import { type MotionState, motionState } from '../motion/state.ts';
import { openQuestions, pref, records, redraw, ui } from './model.ts';

/** The light's colours: deep and low in saturation at rest, so the black stays black. */
const COPPER: RGB = [0.77, 0.44, 0.24], STEEL: RGB = [0.37, 0.5, 0.75], ASKS: RGB = [0.92, 0.71, 0.46], FAIL: RGB = [0.94, 0.44, 0.43];
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as RGB;
const rgb = (c: RGB) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v))).join(' ')})`;
/** The Composer's lit rim in a palette's two lights, laid out as the token --lit is: the second light at its ends, the
 *  first through its middle, brightest a little before the centre. */
const rim = (a: RGB, b: RGB) =>
  `linear-gradient(90deg,${rgb(b)},${rgb(mix(b, a, 0.5))} 18%,${rgb(mix(a, [1, 1, 1], 0.75))} 40%,${rgb(a)} 62%,${rgb(mix(a, b, 0.5))} 82%,${rgb(b)})`;
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
/** A colour of the palette's hue, its saturation `sat` of the palette's, at the relative luminance `Y`: deep enough that
 *  the dimmest text over it keeps its contrast (tokens.css: --fg3 at 4.5 : 1 needs the ground at or below 0.0064). */
function deep(c: RGB, Y: number, sat = 0.8) {
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const g = c.map((v) => lin(Math.max(0, l + (v - l) * sat)));
  const y = 0.2126 * g[0]! + 0.7152 * g[1]! + 0.0722 * g[2]!;
  return `rgb(${g.map((v) => Math.round(255 * srgb(Math.min(1, (v * Y) / Math.max(1e-6, y))))).join(' ')})`;
}

/** States that last: something goes on for as long as one does, the layer moves for as long, and the glyphs stand at
 *  full strength. */
const ONGOING = new Set<MotionState>(['listening', 'thinking', 'working', 'needs']);
/** The ambient light's one tempo: the seconds a breath takes (tokens.css --t-ambient). The glyphs sway and the chrome
 *  drifts in the same time: a glance of two or three seconds shows it is alive, and it is too slow to pull the eye
 *  from a row being read. */
let tokens: { tempo: number; amount: number } | null = null;
/** Read once: asking for a computed style in the middle of a render makes the page work its styles out there and then. */
const token = () => (tokens ??= ((s) => ({ tempo: parseFloat(s.getPropertyValue('--t-ambient')) || 12, amount: parseFloat(s.getPropertyValue('--ambient')) || 1 }))(getComputedStyle(document.documentElement)));
const tempo = () => token().tempo;
/** The share of the lab's pace the chrome moves at, at that tempo. */
const pace = () => 3.6 / tempo();
/** How far everything ambient travels (tokens.css --ambient): 1 is the owner's "calmer". */
const amount = () => token().amount;

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
/** How many times focus entering the panel has been answered, and whether it is being answered now. */
let greets = 0, greeted = false;
let last: { state: MotionState; at: number } = { state: 'idle', at: 0 };
let settle = 0;
// Out of sight it is still, and moves again when it is seen.
document.addEventListener('visibilitychange', redraw);

/** The level of the effects (motion.tsx effectsOf), as this window's records have the person's choice. */
export { power, type Effects } from '../motion/motion.tsx';
export const effects = () => effectsOf(pref('motion_ambient'));
reduce.addEventListener('change', redraw);


/** What the light shows now: its state, the person's look, the level of the effects, its colours, and whether it
 *  moves: at Full, in the window in use, while something goes on. */
export function useLight() {
  const state = debug.state ?? motionState({
    thoughts: records.thoughts.values(), sessions: records.sessions.values(), questions: openQuestions().length, routing: routing(), voice: ui.voice,
  });
  const now = Date.now();
  if (state !== last.state) {
    last = { state, at: now };
    clearTimeout(settle);
    settle = window.setTimeout(redraw, 2550);
  }
  const look = lookOf(records.prefs);
  const L = lights(look.palette, look.hue);
  // Chromatic is the 1.2 metal's copper and steel; the others their palette's two lights.
  const [a, b] = L.irid ? [STEEL, COPPER] : [L.a, L.b];
  const fx = effects();
  const asks = state === 'needs';
  const c1 = asks ? mix(a, ASKS, 0.6) : a, c2 = asks ? mix(b, ASKS, 0.35) : b, c3 = state === 'failed' ? FAIL : mix(a, b, 0.5);
  const level = asks ? 1.2 : state === 'idle' ? 0.85 : 1;
  // The Composer stands in this light and takes its colour from it, never from a fill of its own: the light gathered
  // behind it is the palette's first light, and its lit rim the palette's two. The default palette is every colour,
  // so it has none there: its two lights together, which is no colour, behind the field, and the token's rim.
  const behind = L.irid ? mix(L.a, L.b, 0.5) : a;
  const active = (debug.active ?? ui.active) && !document.hidden;
  return {
    // Behind an open sheet it is a still picture: the sheet is what is read.
    state, look, level: fx, active, moves: fx === 'full' && active && !ui.sheet && ONGOING.has(state), lift: fx === 'full' && state === 'done' && now - last.at < 2500,
    vars: fx === 'off' ? {} : {
      // The pool at the lower right lies under the most rows' times, the dimmest words: it stays at its default.
      '--c1': deep(c1, 0.0068 * level), '--glow': deep(asks ? mix(behind, ASKS, 0.6) : behind, 0.02 * level), ...(L.irid ? {} : { '--edge': rim(a, b) }), '--c2': deep(c2, 0.0056 * Math.min(level, 1.05), 0.7), '--c3': deep(c3, (state === 'failed' ? 0.008 : 0.005) * level),
      '--spark': String(ONGOING.has(state) ? 1 : 0.8),
    },
  };
}

/** A tile of fine noise laid over the light, made once: on near-black a gradient bands, and the noise dithers it. */
let grain = '';
function noise() {
  if (grain) return grain;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const img = g.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) {
      const v = Math.random() * 64;
      img.data.set([v, v, v, 22], i * 4);
    }
    g.putImageData(img, 0, 0);
    grain = `url(${c.toDataURL()})`;
  } catch {
    grain = 'none';
  }
  return grain;
}

/** Home's light: three pools and the chrome band, behind the column. `load` dims the chrome as the page fills. */
export function Light({ load }: { load: 'quiet' | 'busy' | 'asks' }) {
  const l = useLight();
  useEffect(() => void document.documentElement.style.setProperty('--noise', noise()), []);
  if (l.level === 'off' || ui.sheet) return null;
  if (ui.greet === 'main' && !greeted) greets++;
  greeted = ui.greet === 'main';
  const full = l.moves && (l.state === 'thinking' || l.state === 'working');
  return (
    <div class="light" data-state={l.state} data-moves={String(l.moves)} data-stir={ui.greet === 'main' || l.lift || undefined} data-load={load} style={l.vars} aria-hidden="true">
      <i class="pools"><i class="pool a" /><i class="pool b" /><i class="pool c" /></i>
      <span class="band">
        <Motion look={l.look} state={l.state} active={!ui.sheet} pace={full ? 'calm' : 'still'} rest={!l.active} primary soft pose={1} pulse={full ? amount() : 0}
          every={l.moves && (l.state === 'thinking' || l.state === 'working') ? 1.25 * tempo() : 0} kick={greets} tempo={pace()} clear=".hx" pad={10} feather={30} />
      </span>
    </div>
  );
}
