// A work sign's wedge geometry: shared by the SVG clip-path form (Turning) and the
// HTML-composited form (TurningSign) so WebKit composites each wedge's opacity on a
// hardware layer instead of repainting SVG clipPaths on the main thread at 60 Hz.
const EVEN = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5];
const TURNS: Record<string, number[]> = {
  claude: [27, 62, 90, 115, 135, 160, 192, 220, 247, 277, 310, 348],
  codex: [15, 75, 135, 195, 255, 315],
  chatgpt: [15, 75, 135, 195, 255, 315],
  cursor: [30, 90, 150, 210, 270, 330],
  droid: [35, 80, 125, 170, 215, 260, 305, 350],
  qwen: [15, 70, 130, 185, 250, 310],
  own: [0, 45, 90, 135, 180, 225, 270, 315],
};

/** The angles a product's mark parts at; eight even wedges for any other. */
export const turnOf = (product: string) => TURNS[product] ?? EVEN;

/** The wedge between two angles, from the centre of a 24 unit box out past its corners. */
export function wedgePath(from: number, to: number) {
  const r = 17, at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return (12 + r * Math.sin(a)).toFixed(2) + ' ' + (12 - r * Math.cos(a)).toFixed(2);
  };
  const span = (to - from + 360) % 360 || 360;
  return 'M12 12L' + at(from) + 'A' + r + ' ' + r + ' 0 ' + (span > 180 ? 1 : 0) + ' 1 ' + at(to) + 'Z';
}

/** The same wedge as a CSS polygon() in box percentages (radius 100% clears every corner). */
export function wedgePolygon(from: number, to: number) {
  const pt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(50 + 100 * Math.sin(a)).toFixed(1)}% ${(50 - 100 * Math.cos(a)).toFixed(1)}%`;
  };
  const span = (to - from + 360) % 360 || 360;
  const steps = Math.max(1, Math.ceil(span / 90));
  const rim: string[] = [];
  for (let i = 0; i <= steps; i++) rim.push(pt((from + (span * i) / steps) % 360));
  return `polygon(50% 50%, ${rim.join(', ')})`;
}
