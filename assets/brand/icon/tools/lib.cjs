// Geometry helpers for the Align52 icon set.
const f = (v) => (Math.round(v * 1000) / 1000).toString();

// macOS continuous-corner rounded rect (the "squircle"), PaintCode coefficients.
function squircle(x, y, w, h, r) {
  const R = Math.min(r, Math.min(w, h) / 2 / 1.52866483);
  const X0 = x, Y0 = y, X1 = x + w, Y1 = y + h;
  const TL = (a, b) => [X0 + a * R, Y0 + b * R];
  const TR = (a, b) => [X1 - a * R, Y0 + b * R];
  const BR = (a, b) => [X1 - a * R, Y1 - b * R];
  const BL = (a, b) => [X0 + a * R, Y1 - b * R];
  const P = (p) => f(p[0]) + ' ' + f(p[1]);
  let d = 'M' + P(TL(1.52866483, 0));
  d += 'L' + P(TR(1.52866471, 0));
  d += 'C' + P(TR(1.08849323, 0)) + ' ' + P(TR(0.86840689, 0)) + ' ' + P(TR(0.66993427, 0.065496));
  d += 'L' + P(TR(0.63149399, 0.074911));
  d += 'C' + P(TR(0.37282392, 0.16905899)) + ' ' + P(TR(0.16906013, 0.37282401)) + ' ' + P(TR(0.07491176, 0.63149399));
  d += 'C' + P(TR(0, 0.86840701)) + ' ' + P(TR(0, 1.08849299)) + ' ' + P(TR(0, 1.52866483));
  d += 'L' + P(BR(0, 1.52866471));
  d += 'C' + P(BR(0, 1.08849323)) + ' ' + P(BR(0, 0.86840689)) + ' ' + P(BR(0.065496, 0.66993427));
  d += 'L' + P(BR(0.074911, 0.63149399));
  d += 'C' + P(BR(0.16905899, 0.37282392)) + ' ' + P(BR(0.37282401, 0.16906013)) + ' ' + P(BR(0.63149399, 0.07491176));
  d += 'C' + P(BR(0.86840701, 0)) + ' ' + P(BR(1.08849299, 0)) + ' ' + P(BR(1.52866483, 0));
  d += 'L' + P(BL(1.52866471, 0));
  d += 'C' + P(BL(1.08849323, 0)) + ' ' + P(BL(0.86840689, 0)) + ' ' + P(BL(0.66993427, 0.065496));
  d += 'L' + P(BL(0.63149399, 0.074911));
  d += 'C' + P(BL(0.37282392, 0.16905899)) + ' ' + P(BL(0.16906013, 0.37282401)) + ' ' + P(BL(0.07491176, 0.63149399));
  d += 'C' + P(BL(0, 0.86840701)) + ' ' + P(BL(0, 1.08849299)) + ' ' + P(BL(0, 1.52866483));
  d += 'L' + P(TL(0, 1.52866471));
  d += 'C' + P(TL(0, 1.08849323)) + ' ' + P(TL(0, 0.86840689)) + ' ' + P(TL(0.065496, 0.66993427));
  d += 'L' + P(TL(0.074911, 0.63149399));
  d += 'C' + P(TL(0.16905899, 0.37282392)) + ' ' + P(TL(0.37282401, 0.16906013)) + ' ' + P(TL(0.63149399, 0.07491176));
  d += 'C' + P(TL(0.86840701, 0)) + ' ' + P(TL(1.08849299, 0)) + ' ' + P(TL(1.52866483, 0));
  return d + 'Z';
}

// Plain circular rounded rect (Windows 11 plates).
function rrect(x, y, w, h, r) {
  const k = 0.5523 * r;
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}C${f(x + w - r + k)} ${f(y)} ${f(x + w)} ${f(y + r - k)} ${f(x + w)} ${f(y + r)}` +
    `V${f(y + h - r)}C${f(x + w)} ${f(y + h - r + k)} ${f(x + w - r + k)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}` +
    `H${f(x + r)}C${f(x + r - k)} ${f(y + h)} ${f(x)} ${f(y + h - r + k)} ${f(x)} ${f(y + h - r)}` +
    `V${f(y + r)}C${f(x)} ${f(y + r - k)} ${f(x + r - k)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
}

// Closed polygon with optional rounded vertices: pts = [[x, y, r?], ...].
// A rounded vertex becomes a quadratic tangent to both edges (control at the vertex).
// r may be [ra, rb] to round asymmetrically (distance along incoming, outgoing edge).
function rpoly(pts) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const [x, y, r] = pts[i];
    if (!r) { d += (i ? 'L' : 'M') + f(x) + ' ' + f(y); continue; }
    const p = pts[(i - 1 + n) % n], q = pts[(i + 1) % n];
    const ax = p[0] - x, ay = p[1] - y, la = Math.hypot(ax, ay);
    const bx = q[0] - x, by = q[1] - y, lb = Math.hypot(bx, by);
    const [r1, r2] = Array.isArray(r) ? r : [r, r];
    const ra = Math.min(r1, la * 0.5), rb = Math.min(r2, lb * 0.5);
    d += (i ? 'L' : 'M') + f(x + ax / la * ra) + ' ' + f(y + ay / la * ra);
    d += 'Q' + f(x) + ' ' + f(y) + ' ' + f(x + bx / lb * rb) + ' ' + f(y + by / lb * rb);
  }
  return d + 'Z';
}

module.exports = { f, squircle, rrect, rpoly };
