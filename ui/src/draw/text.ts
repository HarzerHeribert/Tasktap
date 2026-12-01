// Text is measured in the page, with the face the page will draw it in, and never cut: a name
// too long for one line wraps into balanced lines, and a word longer than the line widens it.
import type { Font, Measure } from './model.ts';

export const FAMILY = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
/** The five kinds of text of a diagram, set in the app's type roles (ui/src/tokens.css): a node in the small role,
 *  the subject in the title role, a flow's step in the label role, a line's words and a box's name in the small role. These are the roles at the
 *  usual text size; `setFonts` takes them as the page computes them. */
export const FONTS = {
  node: { size: 12, weight: 400, lh: 16 },
  subject: { size: 13, weight: 600, lh: 18 },
  step: { size: 13, weight: 500, lh: 18 },
  word: { size: 11, weight: 400, lh: 14 },
  group: { size: 11, weight: 400, lh: 14 },
} satisfies Record<string, Font>;
export type Fonts = typeof FONTS;
/** Takes the roles as the page computes them at its text size. */
export function setFonts(fonts: Fonts) {
  for (const k of Object.keys(FONTS) as (keyof Fonts)[]) Object.assign(FONTS[k], fonts[k]);
}
export const fontCss = (f: Font, family: string = FAMILY): string => `${f.weight} ${f.size}px ${family}`;

/** A measuring function for this page: canvas text metrics in the given font family. */
export function canvasMeasure(family: string = FAMILY, doc: Document = document): Measure {
  const ctx = doc.createElement('canvas').getContext('2d');
  if (!ctx) throw new Error('The page has no canvas to measure text with.');
  const widths = new Map<string, number>();
  const measure = (text: string, f: Font): number => {
    const key = f.weight + '/' + f.size + '/' + text;
    let w = widths.get(key);
    if (w === undefined) {
      ctx.font = fontCss(f, family);
      w = ctx.measureText(text).width;
      widths.set(key, w);
    }
    return w;
  };
  const metrics = (f: Font): { asc: number; desc: number } => {
    ctx.font = fontCss(f, family);
    const m = ctx.measureText('Hg');
    const asc = m.fontBoundingBoxAscent ?? f.size * 0.93;
    const desc = m.fontBoundingBoxDescent ?? f.size * 0.24;
    return { asc, desc };
  };
  return Object.assign(measure, { metrics });
}

const greedy = (words: string[], limit: number, width: (s: string) => number): string[] => {
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (!cur || width(next) <= limit) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
};

/** Lines for `text` no wider than `limit` unless one word is wider; balanced like text-wrap: balance. */
export function wrap(text: string, f: Font, limit: number, measure: Measure): { lines: string[]; width: number } {
  const width = (s: string): number => measure(s, f);
  const full = width(text);
  if (full <= limit) return { lines: [text], width: full };
  const words = text.split(/\s+/).filter(Boolean);
  const lines = greedy(words, limit, width);
  // The narrowest limit that keeps the same number of lines evens them out.
  let hi = limit;
  const longest = Math.max(...words.map(width));
  let lo = Math.max(longest, full / lines.length) - 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (greedy(words, mid, width).length <= lines.length) hi = mid; else lo = mid;
  }
  const best = greedy(words, hi, width);
  return { lines: best, width: Math.max(...best.map(width)) };
}
