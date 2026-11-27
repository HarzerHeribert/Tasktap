// “Package 30. Prism, the picked hand”, point 2. The eleven tools and the board on a 24 grid, by one hand: a 1.5 line
// with round ends, corners of 2, seen from the front. `s` is what is there (line), `l` is what the tool makes (light).
// `{g}` is the drawing's own gradient. The parts a play moves carry `data-p`. Source: docs/design/prism-hand.html.
const plan = 'M17 13.5v5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5';
export const hand = {
  select: {
    white: true,
    s: '<rect data-p="mq" class="t" x="3" y="3" width="13" height="10" rx="1.5" stroke-dasharray="2 2.35" style="transform-origin:0 0"/>',
    l: '<rect data-p="take" x="3" y="3" width="13" height="10" rx="1.5" opacity="0"/><path data-p="ptr" fill="{g}" d="M12.5 10.5l8.5 3.3-3.7 1.5-1.5 3.7z"/>',
  },
  note: {
    white: true,
    s: '<path data-p="sheet" class="t" d="M6.5 3.5h8l5 5v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path data-p="fold" d="M14.5 3.5V7A1.5 1.5 0 0 0 16 8.5h3.5" style="transform-origin:100% 0"/>',
    l: '<path data-p="w1" d="M8 12.5h8"/><path data-p="w2" d="M8 16.5h5"/>',
  },
  pen: {
    white: true,
    s: '<path data-p="pen" class="t" d="M12.5 15.5l1-4L18 7l3 3-4.5 4.5z"/>',
    l: '<path data-p="ink" d="M3 17c2-5 4.5-5 5.5-2s2.5 3 4 .5"/>',
  },
  picture: {
    white: true,
    s: '<rect data-p="fr" class="t" x="3" y="5" width="18" height="14" rx="2"/><g clip-path="url(#prism-cp-pic)"><path data-p="hill" d="M3 15.5L7.5 11l5 5 2.5-2.5 6 4"/></g>',
    l: '<g clip-path="url(#prism-cp-pic)"><circle data-p="sun" cx="15.5" cy="9.5" r="1.9" fill="{g}" stroke="none"/><path data-p="sheen" d="M2 20L8 4" stroke-width="3.5" opacity="0"/></g>',
  },
  connection: {
    white: true,
    s: '<rect data-p="a" class="t" x="2.5" y="4" width="7" height="6" rx="1.5"/><rect data-p="b" class="t" x="14.5" y="14" width="7" height="6" rx="1.5"/>',
    l: '<path data-p="wire" d="M9.5 7c4.5 0 .5 10 5 10"/><circle data-p="pulse" cx="9.5" cy="7" r="1.5" style="fill:var(--lit-white)" stroke="none" opacity="0"/>',
  },
  flow: {
    s: '<rect data-p="b1" class="t" x="2" y="3" width="7" height="5" rx="1.5"/><rect data-p="b2" class="t" x="8.5" y="9.5" width="7" height="5" rx="1.5"/><rect data-p="b3" class="t" x="15" y="16" width="7" height="5" rx="1.5"/>',
    l: '<rect data-p="f1" x="2" y="3" width="7" height="5" rx="1.5" fill="{g}" opacity="0"/><rect data-p="f2" x="8.5" y="9.5" width="7" height="5" rx="1.5" fill="{g}" opacity="0"/><rect data-p="f3" x="15" y="16" width="7" height="5" rx="1.5" fill="{g}" opacity="0"/><path data-p="e1" d="M5 8v2.5A1.5 1.5 0 0 0 6.5 12h2"/><path data-p="e2" d="M11.5 14.5V17a1.5 1.5 0 0 0 1.5 1.5h2"/>',
  },
  states: {
    s: '<circle data-p="ra" cx="5.25" cy="16" r="3"/><circle data-p="rb" class="t" cx="18.75" cy="16" r="3"/><path data-p="t1" d="M5.25 10.25C5.25 3.5 18.75 3.5 18.75 10.25"/><path data-p="t2" d="M16.5 8.2l2.25 2.25L21 8.2"/>',
    l: '<g filter="url(#prism-goo)" stroke="none" fill="{g}"><circle data-p="la" cx="5.25" cy="16" r="3.75"/><circle data-p="lb" cx="18.75" cy="16" r="3.75" style="transform:scale(0)"/><circle data-p="blob" cx="5.25" cy="16" r="2.2" opacity="0"/></g>',
  },
  look: {
    s: '<rect data-p="fr" class="t" x="3" y="4" width="18" height="16" rx="2"/><path data-p="bar" d="M3 8.5h18"/>',
    l: '<rect data-p="blk" x="6" y="11.25" width="5.5" height="6" rx="1.2" fill="{g}" stroke="none"/><path data-p="l1" d="M14 12.5h4"/><path data-p="l2" d="M14 16h2.5"/><g clip-path="url(#prism-cp-look)"><path data-p="scan" d="M3.5 9.5h17" style="stroke:var(--lit-white)" stroke-width="1" opacity="0"/></g>',
  },
  decision: {
    s: '<path data-p="in" d="M2 12h5"/><path data-p="dia" class="t" d="M10 9l3 3-3 3-3-3z"/><path data-p="no" d="M13 12c2.5 0 2.5 6 5 6h3.5" stroke-dasharray=".01 2.55" opacity=".8"/><path data-p="try" d="M13 12c2.5 0 2.5 6 5 6h3.5" opacity="0"/>',
    l: '<path data-p="yes" d="M13 12c2.5 0 2.5-6 5-6h1.5"/><circle data-p="end" cx="20" cy="6" r="1.9" fill="{g}" stroke="none"/><circle data-p="halo" cx="20" cy="6" r="2" stroke-width="1" opacity="0"/>',
  },
  package: {
    s: '<rect data-p="box" class="t" x="4" y="5.5" width="16" height="13.5" rx="2" style="transform-origin:50% 100%"/><path data-p="seam" d="M4 10h16"/>',
    l: '<rect data-p="p1" x=".5" y="-2" width="3.6" height="3.6" rx=".9" fill="{g}" stroke="none" opacity="0"/><rect data-p="p2" x="10.2" y="-4.5" width="3.6" height="3.6" rx=".9" fill="{g}" stroke="none" opacity="0"/><rect data-p="p3" x="19.9" y="-1.5" width="3.6" height="3.6" rx=".9" fill="{g}" stroke="none" opacity="0"/><path data-p="tape" d="M12 5.5v8"/>',
  },
  challenge: {
    s: `<path data-p="g1" d="${plan}" opacity="0" style="stroke:var(--bloom-ice);mix-blend-mode:screen"/><path data-p="g2" d="${plan}" opacity="0" style="stroke:var(--lit-white);mix-blend-mode:screen"/><path data-p="plan" class="t" d="${plan}"/>`,
    l: '<g data-p="probe"><path d="M21 3l-5 5"/><circle data-p="tip" cx="14.6" cy="9.4" r="1.9" fill="{g}" stroke="none"/></g><path data-p="k1" d="M12.1 9.4H9.6" opacity="0" style="transform-origin:100% 50%"/><path data-p="k2" d="M14.6 11.9v2.5" opacity="0" style="transform-origin:50% 0"/><path data-p="k3" d="M12.8 11.2l-1.8 1.8" opacity="0" style="transform-origin:100% 0"/>',
  },
  // The board, for an empty pane: two cards and what joins them.
  board: {
    white: true,
    s: '<rect data-p="a" class="t" x="3" y="5" width="7" height="5" rx="1.5"/><rect data-p="b" class="t" x="14" y="14" width="7" height="5" rx="1.5"/>',
    l: '<path data-p="wire" d="M10 7.5c4 0 0 9 4 9"/>',
  },
} satisfies Record<string, { s: string; l: string; white?: boolean }>;
export type DrawingName = keyof typeof hand;

/** One drawing's two layers as markup. The gradient, the glow and the clips live once in the page (see `defs`). */
export function layers(name: DrawingName) {
  const d: { s: string; l: string; white?: boolean } = hand[name],
    g = `url(#prism-g-${d.white ? 'w' : name})`;
  return {
    s: `<g class="S">${d.s}</g>`,
    l: `<g class="L" stroke="${g}" filter="url(#prism-glow)">${d.l.split('{g}').join(g)}</g>`,
  };
}
const grad = (id: string, a: string, b: string) =>
  `<linearGradient id="prism-g-${id}" gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="20" y2="22"><stop offset="0" style="stop-color:var(${a})"/><stop offset="1" style="stop-color:var(${b})"/></linearGradient>`;
const glow = (id: string, box: string, blur: number, alpha: number) =>
  `<filter id="${id}" filterUnits="userSpaceOnUse" ${box} color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 ${alpha} 0" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
/** What every drawing shares: gradients in the tokens' colours, the glow of what is lit, the two clips and the ramp
 *  of the stage mark. Each tool's gradient runs into the next tool's colour, so the tray reads as one light split. */
export const defs =
  grad('w', '--lit-white', '--bloom-white') +
  grad('flow', '--tool-flow', '--tool-states') +
  grad('states', '--tool-states', '--tool-look') +
  grad('look', '--tool-look', '--tool-decision') +
  grad('decision', '--tool-decision', '--tool-package') +
  grad('package', '--tool-package', '--tool-challenge') +
  grad('challenge', '--tool-challenge', '--lit-mauve') +
  '<linearGradient id="prism-g-stage" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="28" y2="0">' +
  ['flow', 'states', 'look', 'decision', 'package', 'challenge']
    .map((t, i) => `<stop offset="${i / 5}" style="stop-color:var(--tool-${t})"/>`)
    .join('') +
  '</linearGradient>' +
  glow('prism-glow', 'x="-12" y="-12" width="48" height="48"', 1.15, 0.8) +
  glow('prism-glowx', 'x="-30" y="-30" width="360" height="190"', 3, 0.7) +
  '<filter id="prism-goo" filterUnits="userSpaceOnUse" x="-6" y="-6" width="36" height="36" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -8"/></filter>' +
  '<clipPath id="prism-cp-pic"><rect x="3.75" y="5.75" width="16.5" height="12.5" rx="1.3"/></clipPath>' +
  '<clipPath id="prism-cp-look"><rect x="3.75" y="9.25" width="16.5" height="10" rx="1.3"/></clipPath>';
