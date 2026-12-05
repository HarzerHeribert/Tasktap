// Glyph builders: master (large sizes) and grid-fitted small A.
const { f, rpoly } = require('./lib.cjs');

// Master faces, glyph units (424 x 464).
const M = {
  left: 'M0 464L103.75 116C124.32 47 156 0 216 0L267 0C249 0 238.89 12.75 233.74 30L137.74 352C116.03 424.83 71 464 0 464Z',
  fold: 'M267 0C280 0 288.26 8.71 293.12 25L311.9 88C319.33 112.92 325 140 325 166C325 246 291.14 292.75 228 318L156 346.8C169.71 300.8 172 265 228 241.6L250.48 232L218.28 124L241 29C245 11 255 0 267 0Z',
  foldExt: 'M217.32 85.1L217.39 75.75L231.86 27.3L234.23 21.04L237.15 15.27L240.28 10.59L243.94 6.47L247.66 3.35L251.83 0.82L255.26 -0.65L257.7 -1.33L262.35 -0.97L267 0L264.61 1.05L262.52 2.38L260.38 3.1L258.3 4.1L256.29 5.38L254.36 6.93L252.16 9.15L250.1 11.76L248.2 14.74L246.49 18.08L244.73 22.42L243.28 27.21L230.07 82.46L226.92 87.87Z',
  right: 'M310.71 84L424 464C356 464 307.69 423.87 286.26 352L274.33 312C316 284 332 238 332 185C332 151 318.99 111.79 310.71 84Z',
  rightExt: 'M264.88 298.43L270.07 291.34L275.13 287.15L279.94 282.76L284.5 278.17L288.8 273.37L292.52 268.78L295.72 264.45L299.04 259.51L301.86 254.85L305.02 249.06L307.92 243.03L310.56 236.76L312.75 230.81L314.89 224.07L316.62 217.68L318.25 210.46L319.51 203.61L320.63 195.89L321.42 188.57L321.98 181.03L322.3 173.27L322.4 165.42L322.24 158.45L321.83 151.44L321.12 143.81L320.14 136.16L318.83 127.93L317.27 119.73L315.35 110.99L311.2 94.93L303.94 70.42L303.87 61.08L346.36 203.58L342.92 198.34L308.98 84.51L312.57 83.97L320.21 109.48L324.76 125.98L328.41 141.27L331.15 155.56L332.25 163.01L333.09 170.43L333.62 177.77L333.8 184.4L333.66 193.5L333.19 202.52L332.38 211.38L331.3 219.45L329.91 227.36L328.2 235.11L326.15 242.67L323.76 250.05L321.02 257.22L318.16 263.66L314.99 269.91L311.49 275.96L307.34 282.29L302.78 288.36L297.82 294.17L292.44 299.7L286.65 304.95L280.42 309.9L274.33 312Z',
  cx: 210.46, cy: 238.48, w: 424, h: 464,
};

// Grid-fitted small A. All numbers are pixels on the target canvas.
// T, B: top and base rows (pixel edges). k: dx per dy of the outer leg lines.
// Lx/Rx: outer foot x at B. tl/tr: horizontal leg widths.
// sh: left shoulder radius. cr: fold's top-right corner radius. ov: left leg overhang past its inner line at T, lr its radius.
// yai: counter top row (on the left leg's inner line). xc: counter's lower-right x at c1.
// c1: crossbar top row. c2: crossbar bottom at the tip. cs: rise of the crossbar's lower edge per px to the right.
// tg: gap between crossbar tip and the left leg (0 = tucked under). bR: bowl rounding.
// insetB: how far the fold's outer edge is inside the right outline, extrapolated to B (0 = on the outline).
// gap: crease gap (knocked out of the right leg around the fold).
// ftL/ftR: foot taper (inner edge swept toward the outer tip at the base), fh: height where the taper starts.
const lineInt = (a, b, c, d) => {
  const x1 = a[0], y1 = a[1], x2 = b[0], y2 = b[1], x3 = c[0], y3 = c[1], x4 = d[0], y4 = d[1];
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
};
function smallA(p) {
  const k = p.k;
  const xLo = (y) => p.Lx + k * (p.B - y);
  const xLi = (y) => p.Lx + p.tl + k * (p.B - y);
  const xRo = (y) => p.Rx - k * (p.B - y);
  const xRi = (y) => p.Rx - p.tr - k * (p.B - y);

  // left leg
  const L = [];
  L.push([p.Lx - (p.flL || 0), p.B]);
  L.push([xLo(p.T), p.T, p.sh]);
  const xs = xLi(p.T) + (p.ov || 0);
  L.push([xs, p.T, p.lr || 0]);
  if (p.ov) { const yy = p.T + (p.ovd || p.ov * 1.5); L.push([xLi(yy), yy]); }
  if (p.ftL) {
    L.push([xLi(p.B - p.fh), p.B - p.fh, p.fhR || 0]);
    L.push([xLi(p.B) - p.ftL, p.B]);
  } else L.push([xLi(p.B), p.B]);
  const left = rpoly(L);

  // right leg, full height (its top is under the fold)
  const R = [];
  R.push([p.Rx + (p.flR || 0), p.B]);
  if (p.ftR) {
    R.push([xRi(p.B) + p.ftR, p.B]);
    R.push([xRi(p.B - p.fh), p.B - p.fh, p.fhR || 0]);
  } else R.push([xRi(p.B), p.B]);
  R.push([xRi(p.T + 1), p.T + 1]);
  R.push([xRo(p.T + 1), p.T + 1]);
  const right = rpoly(R);

  // fold
  const tgx = p.tg > 0 ? p.tg : -0.7;
  const c1t = p.c1t != null ? p.c1t : p.c1;
  const tipT = [xLi(c1t) + tgx, c1t];
  const tipB = [xLi(p.c2) + tgx, p.c2];
  const lowerB = [tipB[0] + 10, tipB[1] - p.cs * 10];
  const oT = [xRo(p.T), p.T];
  const oB = [xRo(p.B) - (p.insetB || 0), p.B];
  const F3 = lineInt(tipB, lowerB, oT, oB);
  const yai = p.yai;
  const Fd = [];
  Fd.push([xLi(p.T) - 0.8, p.T]);
  Fd.push([oT[0], oT[1], p.cr]);
  Fd.push([F3[0], F3[1], p.bR || 0]);
  Fd.push([tipB[0], tipB[1], p.tipR || 0]);
  Fd.push([tipT[0], tipT[1], p.tipR || 0]);
  Fd.push([p.xc, p.c1, p.cnR || 0]);
  Fd.push([xLi(yai) + (p.yaiX || 0), yai, p.aiR || 0]);
  Fd.push([xLi(yai) - 0.8, yai]);
  const fold = rpoly(Fd);
  return { left, fold, right, dbg: { F3, xs, tipT, tipB } };
}

module.exports = { M, smallA };
