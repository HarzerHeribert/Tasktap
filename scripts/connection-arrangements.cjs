// Sample the painted SVG path itself in board units, including both ends.
function measure(lines) {
  const boxes = new Map(
    [...document.querySelectorAll('[data-board-key]')].map((el) => [
      el.dataset.boardKey,
      { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight },
    ]),
  );
  const errors = [];
  for (const {
    key,
    pin: {
      body: { from, to },
    },
  } of lines) {
    const wire = document.querySelector('[data-edge="' + key + '"] .wire'),
      length = wire.getTotalLength();
    for (const [t, k] of [
      [0, from],
      [length, to],
    ]) {
      const p = wire.getPointAtLength(t),
        b = boxes.get(k);
      const dx = Math.min(Math.abs(p.x - b.x), Math.abs(p.x - b.x - b.w)),
        dy = Math.min(Math.abs(p.y - b.y), Math.abs(p.y - b.y - b.h));
      const inset = Math.min(8, b.w / 4, b.h / 4);
      const onVertical = dx < 0.5 && p.y >= b.y + inset && p.y <= b.y + b.h - inset;
      const onHorizontal = dy < 0.5 && p.x >= b.x + inset && p.x <= b.x + b.w - inset;
      if (!onVertical && !onHorizontal) errors.push([key, 'end', k, p.x, p.y, b]);
    }
    const plane = document.querySelector('.board-plane').getBoundingClientRect(),
      scale = Number(document.querySelector('.board-plane').dataset.zoom);
    const words = [];
    for (const el of document.querySelectorAll('.board-card')) {
      const range = document.createRange(),
        walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        range.selectNodeContents(walk.currentNode);
        for (const r of range.getClientRects())
          words.push({
            x: (r.x - plane.x) / scale,
            y: (r.y - plane.y) / scale,
            w: r.width / scale,
            h: r.height / scale,
          });
      }
    }
    for (let d = 1; d < length; d += 1.5) {
      const p = wire.getPointAtLength(d);
      if (
        words.some(
          (b) => p.x > b.x + 0.5 && p.x < b.x + b.w - 0.5 && p.y > b.y + 0.5 && p.y < b.y + b.h - 0.5,
        )
      ) {
        errors.push([key, 'words', p.x, p.y]);
        break;
      }
      for (const [k, b] of boxes) {
        if (p.x <= b.x + 0.5 || p.x >= b.x + b.w - 0.5 || p.y <= b.y + 0.5 || p.y >= b.y + b.h - 0.5)
          continue;
        // When one endpoint is entirely inside the other, reaching the outside
        // requires traversing the containing card. Its words are still checked above.
        const nested = [from, to].some((id) => {
          const o = boxes.get(id);
          return id !== k && o.x >= b.x && o.y >= b.y && o.x + o.w <= b.x + b.w && o.y + o.h <= b.y + b.h;
        });
        if (!nested) {
          errors.push([key, 'interior', k, p.x, p.y]);
          break;
        }
      }
      if (errors.length) break;
    }
  }
  return errors;
}
const scenarios = [
  [
    'Horizontal',
    [
      [0, 40],
      [440, 40],
    ],
    [[0, 1]],
  ],
  [
    'Vertical',
    [
      [140, 0],
      [140, 180],
    ],
    [[0, 1]],
  ],
  [
    'Diagonal',
    [
      [0, 0],
      [400, 175],
    ],
    [[0, 1]],
  ],
  [
    'Close',
    [
      [0, 45],
      [270, 48],
    ],
    [[0, 1]],
  ],
  [
    'Far',
    [
      [0, 10],
      [850, 180],
    ],
    [[0, 1]],
  ],
  [
    'Overlapping',
    [
      [0, 0],
      [120, 38],
    ],
    [[0, 1]],
  ],
  [
    'Contained',
    [
      [0, 0],
      [55, 16],
    ],
    [[0, 1]],
    ['purpose', 'pin/water'],
  ],
  [
    'Three on a side',
    [
      [0, 100],
      [520, -50],
      [520, 100],
      [520, 250],
    ],
    [
      [0, 1],
      [0, 2],
      [0, 3],
    ],
  ],
  [
    'Parallel',
    [
      [0, 45],
      [470, 50],
    ],
    [
      [0, 1],
      [1, 0],
    ],
  ],
  [
    'One obstacle',
    [
      [0, 45],
      [670, 45],
      [330, 35],
    ],
    [[0, 1]],
  ],
  [
    'Staggered obstacles',
    [
      [0, 60],
      [980, 90],
      [310, 28],
      [620, 96],
    ],
    [[0, 1]],
  ],
  [
    'Above left',
    [
      [430, 175],
      [0, 0],
    ],
    [[0, 1]],
  ],
];
// Package 19's filmed board, after the Tea list was moved and the note joined.
const teaPlaces = [
  [0, 155],
  [532, 180],
  [550, 345],
  [0, 550],
  [550, 550],
  [180, 0],
  [0, 345],
];
const teaKeys = [
  'part/tea-picker',
  'part/tea-list',
  'part/steep-timer',
  'part/green-tea-card',
  'part/tea-card',
  'purpose',
  'pin/water',
];
const teaPairs = [
  [1, 0],
  [0, 4],
  [0, 2],
  [1, 2],
  [3, 4],
  [1, 0],
  [6, 2],
];
const teaWords = [
  'The picker chooses from the kept teas.',
  'The chosen tea is shown on its card.',
  'The chosen tea is timed.',
  'Steep times come from the list.',
  'A green tea card is a tea card.',
  'reads',
  '',
];
const teaLabels = ['reads', 'shows', 'starts', 'reads time', 'inherits', 'reads', ''];
const teaKinds = ['leads-to', 'leads-to', 'leads-to', 'refers-to', 'kind-of', 'refers-to', 'joins'];
const teaArrangement = ['Tea card dependencies', teaPlaces, teaPairs, teaKeys];
scenarios.push(teaArrangement);
async function nativeArrangements({ ask, rpc, id, read, until }) {
  const { parts, pk } = require('./connection-story.cjs');
  const assert = require('node:assert/strict'),
    base = parts.map(([name]) => pk(name));
  const original = (await read()).board;
  let remove = [];
  for (const [n, [name, places, pairs, custom]] of scenarios.entries()) {
    const keys = custom ?? base;
    const put = original.map((i, j) => {
      const p = places[keys.indexOf(i.key)] ?? [4000 + j * 370, 2000];
      return { ...i, x: p[0], y: p[1] };
    });
    const wires = pairs.map(([a, b], i) => ({
      key: 'pin/native-' + n + '-' + i,
      x: 0,
      y: 0,
      part: null,
      pin: {
        says: keys === teaKeys ? teaLabels[i] : '',
        agent: keys === teaKeys && i < 5 ? 'claude' : null,
        body: {
          kind: 'line',
          from: keys[a],
          to: keys[b],
          relation: keys === teaKeys ? teaKinds[i] : 'leads-to',
        },
      },
    }));
    await rpc('plan.board_edit', {
      project_id: id,
      if_rev: (await read()).rev,
      put: [...put, ...wires],
      remove,
    });
    await until('!!document.querySelector(' + JSON.stringify('[data-edge="' + wires[0].key + '"]') + ')');
    const expression =
      '(' + measure.toString().replace(/^\s*\/\/.*$/gm, '') + ')(' + JSON.stringify(wires) + ')';
    assert.deepEqual(await ask(expression), [], name);
    remove = wires.map((i) => i.key);
  }
  console.log(scenarios.length + ' real WKWebView arrangements passed.');
}
module.exports = { measure, scenarios, nativeArrangements, teaArrangement, teaWords, teaLabels, teaKinds };
