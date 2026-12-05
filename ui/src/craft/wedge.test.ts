import test from 'node:test';
import assert from 'node:assert/strict';
import { turnOf, wedgePath, wedgePolygon } from './wedge.ts';

test('wedgePolygon covers the full 360 degree circle cleanly for every agent turn table', () => {
  for (const product of ['claude', 'codex', 'cursor', 'droid', 'qwen', 'own', 'other']) {
    const bounds = turnOf(product);
    assert.ok(bounds.length >= 6, product);
    let total = 0;
    for (let k = 0; k < bounds.length; k++) {
      const from = bounds[k]!, to = bounds[(k + 1) % bounds.length]!;
      total += (to - from + 360) % 360;
      const poly = wedgePolygon(from, to);
      assert.ok(/^polygon\(50% 50%,(?: -?\d+\.\d+% -?\d+\.\d+%,){1,} -?\d+\.\d+% -?\d+\.\d+%\)$/.test(poly), poly);
      assert.ok(/^M12 12L/.test(wedgePath(from, to)));
    }
    assert.equal(total, 360, product);
  }
});

test('wedgePolygon inserts intermediate rim vertices for wide wedges (> 90 deg)', () => {
  const wide = wedgePolygon(0, 180);
  // Center + 3 rim points (0, 90, 180) = 4 vertices.
  assert.equal(wide.split(',').length, 4, wide);
});
