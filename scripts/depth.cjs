// “Depth by rank” (ui/src/tokens.css): a computed box-shadow read as its layers, and the rank those layers make. The
// page checks hold every key and surface to its rank with this one reading (depth-check.cjs, beside-check.cjs,
// rules-check.cjs).

/** A computed box-shadow as its layers: colour as [r, g, b, a], offsets, blur, spread, inset. */
function layers(shadow) {
  if (!shadow || shadow === 'none') return [];
  const out = [];
  let depth = 0, part = '';
  for (const c of shadow + ',') {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && !depth) { out.push(part.trim()); part = ''; } else part += c;
  }
  return out.map((layer) => {
    const color = layer.match(/rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]+/i)?.[0] ?? '';
    const rgba = color.match(/[\d.]+/g)?.map(Number) ?? [];
    const lengths = layer.replace(color, '').match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { color: rgba.length === 3 ? [...rgba, 1] : rgba, x, y, blur, spread, inset: /\binset\b/.test(layer) };
  });
}
const light = (l) => l.color[0] > 180 && l.color[1] > 180 && l.color[2] > 180;
const isRing = (l) => !l.inset && !l.x && !l.y && !l.blur && l.spread > 0;
const isHighlight = (l) => l.inset && l.y > 0 && !l.blur && light(l);
const isShade = (l) => l.inset && l.y > 0 && l.blur > 0 && !light(l);
/** An outer layer that falls under its box (a shadow), as against a ring or a glow with no offset. */
const isShadow = (l) => !l.inset && (l.blur > 0 || l.y !== 0) && !(l.y === 0 && light(l));
const isHalo = (l) => !l.inset && !l.y && l.blur > 0 && light(l);

/** The rank a set of layers makes, or a sentence of what is off. */
function rank(shadow) {
  const ls = layers(shadow);
  if (!ls.length) return 'flat';
  // A typing field is light: one hairline inside its edge (the house's field), or in the craft manner a faint top
  // light alone over its tint (the task field); never a well.
  if (ls.length === 1 && ls[0].inset && !ls[0].x && !ls[0].y && !ls[0].blur && ls[0].spread <= 1) return 'field';
  if (ls.length === 1 && isHighlight(ls[0]) && !ls[0].x && ls[0].y <= 1 && !ls[0].spread) return 'field';
  const rings = ls.filter(isRing), shadows = ls.filter(isShadow);
  if (ls.length === 6 && rings.length === 1 && ls.some(isHighlight) && ls.some((l) => l.inset && l.y < 0) && shadows.length === 2
    && shadows.some((l) => l.blur <= 1.5) && shadows.some((l) => l.blur >= 6) && ls.some(isHalo)) return 'main';
  if (ls.length === 3 && rings.length === 1 && rings[0].spread <= 0.5 && ls.some(isHighlight) && shadows.length === 1 && shadows[0].blur <= 1.5) return 'key';
  if (rings.length === 1 && ls.some(isShade) && !ls.some(isHighlight) && !shadows.length) return 'pressed';
  if (rings.length === 1 && shadows.length === 1 && shadows[0].blur >= 8 && ls.length <= 3) return 'surface';
  if (rings.length >= 1 && shadows.length <= 1 && ls.every((l) => isRing(l) || isShadow(l) || (l.inset && !l.blur))) return shadows.length ? 'plane' : 'ring';
  return 'unknown: ' + shadow;
}
/** The scale a computed transform applies, 1 for none. */
const scaleOf = (transform) => (!transform || transform === 'none' ? 1 : Number(transform.match(/matrix\(([^,]+)/)?.[1] ?? 1));

module.exports = { layers, rank, scaleOf, isShadow };
