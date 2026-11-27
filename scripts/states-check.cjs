// Rule 8. Verify the PNG signature, IHDR and complete IEND, with exactly the
// expected inventory. Reject a missing width, duplicate file or clipped save.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { states, screens, widths, sheets, settings } = require('./craft-scenes.cjs');
const known = require('./ui-check-known.json');
const dir = path.resolve(process.argv[2] || 'output/rebuild/states');
const unique = (a) => assert.equal(new Set(a).size, a.length);
unique(screens);
unique(known.map((k) => [k.screen, k.width, k.selector].join('/')));
for (const k of known)
  assert(
    screens.includes(k.screen) &&
      widths.includes(k.width) &&
      k.selector &&
      k.reason &&
      Number.isInteger(k.package) &&
      k.package >= 23 &&
      k.package <= 28,
  );
// A sheet or settings pane added to the router must enter the picture inventory.
const model = fs.readFileSync(path.join(__dirname, '../ui/src/workspace/model.ts'), 'utf8');
const sheetType = model.split('export type Sheet =')[1].split('/**')[0];
assert.deepEqual([...sheetType.matchAll(/kind: '(.*?)'/g)].map((m) => m[1]).sort(), [...sheets, 'settings'].sort());
const panes = sheetType.match(/at\?: ([^}]+)/)[1];
assert.deepEqual([...panes.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), [...settings].sort());
const expected = [];
for (const screen of screens)
  for (const state of states)
    for (const width of widths) {
      const file = path.join(dir, screen, state + '-' + width + '.png');
      const png = fs.readFileSync(file);
      assert(
        png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
          png.toString('ascii', 12, 16) === 'IHDR',
        file,
      );
      assert.equal(png.readUInt32BE(16), width, file);
      assert.equal(png.readUInt32BE(20), 760, file);
      assert(png.toString('ascii', png.length - 8, png.length - 4) === 'IEND', file);
      expected.push(path.relative(dir, file));
    }
const actual = fs.readdirSync(dir, { recursive: true }).filter((file) => file.endsWith('.png'));
assert.deepEqual(actual.sort(), expected.sort(), 'The saved PNGs match the current screen inventory.');
console.log(expected.length + ' complete pictures, ' + screens.length + ' screens, five states and three widths.');
