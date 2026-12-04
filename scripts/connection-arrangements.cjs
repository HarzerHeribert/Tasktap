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
const teaArrangement = ['Tea card dependencies', teaPlaces, teaPairs, teaKeys, teaWords, teaKinds];
scenarios.push(teaArrangement);
const recorded = require('../output/rebuild/connection-check/agent-take-8.json');
const joins = recorded.commands.flatMap((command) => [
  ...command.matchAll(/align52 project join (part\/[\w-]+) (part\/[\w-]+) --as ([\w-]+) --says (\w+)/g),
]);
require('node:assert/strict').equal(joins.length, recorded.joined);
const agentBoard = [
  'Recorded Tea card',
  teaPlaces,
  [[1, 0], [6, 2], ...joins.map(([, a, b]) => [teaKeys.indexOf(a), teaKeys.indexOf(b)])],
  teaKeys,
  ['reads', '', ...joins.map((m) => m[4])],
  ['refers-to', 'joins', ...joins.map((m) => m[3])],
  'agent',
];
const keysBoard = ['Tea card with keys', teaPlaces, teaPairs, teaKeys, teaLabels, teaKinds, 'keys'];
const nineBoard = [
  'Nine verbs',
  teaPlaces,
  [0, 6, 3].flatMap((a) => [1, 2, 4].map((b) => [a, b])),
  teaKeys,
  ['reads', 'starts', 'opens', 'updates', 'sets', 'uses', 'shows', 'times', 'names'],
  Array(9).fill('leads-to'),
  'nine',
];
scenarios.push(agentBoard, keysBoard, nineBoard, [
  'Wide barrier',
  [
    [120, 0],
    [120, 185],
    [42, 91],
  ],
  [[0, 1]],
  // A free pin keeps its position against the barrier. A second part would be laid out clear of it.
  ['part/tea-picker', 'pin/water', 'purpose'],
]);

// Read the painted path independently of the router: “Same page”, the drawings: a tie is orthogonal, its elbows
// rounded at a constant screen radius where space permits, its words beside it and never on it.
function measure(lines) {
  const boxes = new Map(
    [...document.querySelectorAll('[data-board-key]')].map((el) => [
      el.dataset.boardKey,
      { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight },
    ]),
  );
  const errors = [],
    strokes = [];
  const contains = (a, b) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;
  const inside = (p, b) =>
    p.x > b.x + 0.5 && p.y > b.y + 0.5 && p.x < b.x + b.w - 0.5 && p.y < b.y + b.h - 0.5;
  const normal = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
  const sub = (b, a) => [b[0] - a[0], b[1] - a[1]];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const plane = document.querySelector('.board-plane'),
    origin = plane.getBoundingClientRect(),
    z = +plane.dataset.zoom;
  const world = (r) => ({
    x: (r.left - origin.left) / z,
    y: (r.top - origin.top) / z,
    w: r.width / z,
    h: r.height / z,
  });
  const captions = [...document.querySelectorAll('[data-caption]')].map((el) => {
    // A caption paints only its words, beside its wire: no point of its own wire lies under them, and nothing cuts it.
    const label = world(el.querySelector('g').getBoundingClientRect()),
      wire = el.closest('[data-edge]').querySelector(':scope > .wire');
    const length = wire.getTotalLength();
    for (let t = 0; t <= length; t += 1) {
      const p = wire.getPointAtLength(t);
      if (p.x > label.x + 0.5 && p.x < label.x + label.w - 0.5 && p.y > label.y + 0.5 && p.y < label.y + label.h - 0.5) {
        errors.push([el.dataset.caption, 'caption on its wire']);
        break;
      }
    }
    if (wire.getAttribute('mask') || el.querySelector('rect')) errors.push([el.dataset.caption, 'caption cut']);
    return { key: el.dataset.caption, box: label };
  });
  const words = [];
  for (const card of document.querySelectorAll('.board-card')) {
    const range = document.createRange(),
      walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (getComputedStyle(walk.currentNode.parentElement).visibility !== 'visible') continue;
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects())
        words.push({ x: (r.x - origin.x) / z, y: (r.y - origin.y) / z, w: r.width / z, h: r.height / z });
    }
  }
  for (const {
    key,
    pin: {
      body: { from, to },
      says,
    },
  } of lines) {
    const wire = document.querySelector('[data-edge="' + key + '"] > .wire'),
      length = wire.getTotalLength();
    const a = boxes.get(from),
      b = boxes.get(to),
      nested = contains(a, b) || contains(b, a);
    // A tie with a head ends at the head's tip; its line stops a little short of it, under the head.
    const tipAt = (wire.parentElement.querySelector(':scope > g[transform]')?.getAttribute('transform') ?? '').match(/translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/);
    const headed = !!wire.parentElement.querySelector('.connection-head');
    const ends = [wire.getPointAtLength(0), headed && tipAt ? { x: +tipAt[1], y: +tipAt[2] } : wire.getPointAtLength(length)];
    const sides = ends.map((p, i) => {
      const box = i ? b : a,
        dest = i ? a : b;
      const sides = ['top', 'right', 'bottom', 'left'];
      const gaps = [p.y - box.y, box.x + box.w - p.x, box.y + box.h - p.y, p.x - box.x].map(Math.abs);
      const side = sides[gaps.indexOf(Math.min(...gaps))],
        n = normal[side];
      const along = n[0] ? p.y - box.y : p.x - box.x,
        span = n[0] ? box.h : box.w;
      if (Math.min(...gaps) > 0.5 || Math.min(along, span - along) < Math.min(8, span / 4) - 0.01)
        errors.push([key, 'end', side]);
      const dx = dest.x + dest.w / 2 - box.x - box.w / 2,
        dy = dest.y + dest.h / 2 - box.y - box.h / 2;
      const xGap = Math.abs(dx) - (box.w + dest.w) / 2,
        yGap = Math.abs(dy) - (box.h + dest.h) / 2;
      if (
        !nested &&
        (dot(n, [dx, dy]) <= 0 || (xGap < 0 && yGap >= 0 && n[0]) || (yGap < 0 && xGap >= 0 && n[1]))
      )
        errors.push([key, 'facing', side]);
      return side;
    });
    const interiorEnd = nested ? (contains(a, b) ? 0 : 1) : -1;
    if (nested && sides[0] !== sides[1]) errors.push([key, 'contained ports']);
    for (const i of [0, 1]) {
      const near = wire.getPointAtLength(i ? length - Math.min(0.5, length / 2) : Math.min(0.5, length / 2));
      const n = normal[sides[i]],
        delta = [near.x - ends[i].x, near.y - ends[i].y];
      if (dot(n, delta) * (i === interiorEnd ? -1 : 1) < -0.01)
        errors.push([key, 'backwards tangent', sides[i]]);
    }
    // Finding 1 of the close-up: a caption stays in sight of its line. The straight way from the
    // caption's centre to the nearest point of its wire crosses no card.
    const caption = captions.find((c) => c.key === key);
    if (caption) {
      // Nor does it lie on its own arrowhead, which its cut does not reach.
      const headShape = wire.parentElement.querySelector('.connection-head');
      if (headShape) {
        const h = world(headShape.getBoundingClientRect()), l = caption.box;
        if (h.x < l.x + l.w && l.x < h.x + h.w && h.y < l.y + l.h && l.y < h.y + h.h) errors.push([key, 'caption on its arrowhead']);
      }
      const c = { x: caption.box.x + caption.box.w / 2, y: caption.box.y + caption.box.h / 2 };
      let p = ends[0];
      for (let t = 0; t <= length; t += 2) {
        const q = wire.getPointAtLength(t);
        if (Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(p.x - c.x, p.y - c.y)) p = q;
      }
      for (const [k, box] of boxes) {
        let lo = 0,
          hi = 1;
        for (const [o, d, min, max] of [
          [c.x, p.x - c.x, box.x + 1, box.x + box.w - 1],
          [c.y, p.y - c.y, box.y + 1, box.y + box.h - 1],
        ]) {
          if (!d) {
            if (o < min || o > max) hi = -1;
            continue;
          }
          const t1 = (min - o) / d,
            t2 = (max - o) / d;
          lo = Math.max(lo, Math.min(t1, t2));
          hi = Math.min(hi, Math.max(t1, t2));
        }
        if (lo < hi) errors.push([key, 'caption behind card', k]);
      }
    }
    // Orthogonal: its length is close to the way along the axes between its ends, plus the two short stubs (18 units
    // each) that leave and enter its cards at a right angle, plus the way round each card that stands between its ends
    // (its narrower side and 16 units of room each way).
    const chord = Math.abs(ends[0].x - ends[1].x) + Math.abs(ends[0].y - ends[1].y);
    const ratio = length / chord;
    let round = 0;
    for (const [k, box] of boxes) {
      if (k === from || k === to || contains(box, a) || contains(box, b)) continue;
      let hit = false;
      for (let t = 0; t <= 1 && !hit; t += 0.01) hit = inside({ x: ends[0].x + (ends[1].x - ends[0].x) * t, y: ends[0].y + (ends[1].y - ends[0].y) * t }, box);
      if (hit) round += Math.min(box.w, box.h) + 32;
    }
    if (!(length <= 1.6 * chord + 36 + round)) errors.push([key, 'length', ratio]);
    // The route follows the axes through tangent elbows, including short jogs.
    let last;
    const ops = [...wire.getAttribute('d').matchAll(/([MLQC])([^MLQC]*)/g)].map(([, op, args]) => {
      const numbers = args.trim().split(/[ ,]+/).map(Number);
      return [op, Array.from({ length: numbers.length / 2 }, (_, i) => numbers.slice(i * 2, i * 2 + 2))];
    });
    ops.forEach(([op, pts]) => {
      if (op === 'C') errors.push([key, 'curve']);
      if (op === 'L' && last && Math.abs(pts[0][0] - last[0]) > 0.02 && Math.abs(pts[0][1] - last[1]) > 0.02) errors.push([key, 'oblique run']);
      if (op === 'Q') {
        const r = Math.hypot(...sub(pts[1], pts[0]));
        if (Math.abs(r - Math.hypot(...sub(pts[0], last))) > 0.05) errors.push([key, 'elbow not round']);
      }
      last = pts.at(-1);
    });
    const behind = +getComputedStyle(wire.closest('svg')).zIndex < 0;
    const covered = new Set();
    for (let t = 1; t < length; t += 2) {
      const p = wire.getPointAtLength(t);
      const foreign = captions.find((c) => c.key !== key && inside(p, c.box));
      if (foreign) {
        errors.push([key, 'crosses caption', foreign.key]);
        break;
      }
      for (const [k, box] of boxes)
        if (inside(p, box)) {
          if (k !== from && k !== to && behind) covered.add(k);
          else if (!(nested && contains(box, box === a ? b : a))) {
            errors.push([key, 'card', k]);
            break;
          }
        }
      if (!behind && words.some((w) => inside(p, w))) {
        errors.push([key, 'words']);
        break;
      }
      if (errors.at(-1)?.[0] === key && errors.at(-1)?.[1] === 'card') break;
    }
    strokes.push({
      from,
      to,
      says,
      sides,
      ratio: +ratio.toFixed(5),
      round: round > 0,
      under: [...covered],
      d: wire.getAttribute('d'),
    });
  }
  return { strokes, errors };
}
function arrangement(original, scenario, n) {
  const { parts, pk } = require('./connection-story.cjs');
  const [name, places, pairs, keys = parts.map(([name]) => pk(name)), words = [], kinds = [], picture] =
    scenario;
  const put = original.map((i, j) => {
    const [x, y] = places[keys.indexOf(i.key)] ?? [4000 + j * 370, 2000];
    return { ...i, x, y };
  });
  const wires = pairs.map(([a, b], i) => ({
    key: 'pin/case-' + n + '-' + i,
    x: 0,
    y: 0,
    part: null,
    pin: {
      says: words[i] ?? '',
      agent: (picture === 'agent' ? i >= 2 : keys === teaKeys && picture !== 'nine' && i < 5)
        ? 'claude'
        : null,
      body: {
        kind: 'line',
        from: keys[a],
        to: keys[b],
        relation: kinds[i] ?? (i % 2 ? 'refers-to' : 'leads-to'),
      },
    },
  }));
  return { name, places, keys, put, wires, picture };
}
module.exports = { measure, scenarios, arrangement, teaArrangement, teaWords, teaLabels, teaKinds };

function assertSpacing(before, withNeighbours) {
  const assert = require('node:assert/strict');
  // A neighbour that shares a side moves the shared end along that side (and the tie may take a jog round to it); the
  // tie keeps its sides. An
  // end nobody shares stays where it was, or moves along its side onto the other end's line so the tie stays straight
  // across.
  for (const [i, old] of before.entries()) {
    const next = withNeighbours[i];
    assert.deepEqual(old.sides, next.sides, 'adding changed sides');
    const coords = (s) => s.d.match(/-?[\d.]+/g).map(Number);
    const p = coords(old),
      q = coords(next);
    for (const [k, n, j] of [[0, 0, 0], [p.length - 2, q.length - 2, 1]]) {
      const key = j ? old.to : old.from,
        side = old.sides[j];
      const shared = withNeighbours
        .slice(before.length)
        .some((s) => (s.from === key && s.sides[0] === side) || (s.to === key && s.sides[1] === side));
      const axis = ['top', 'bottom'].includes(side) ? 1 : 0;
      const along = 1 - axis;
      // An end nobody shares moves only to keep its tie straight across, or back from there to its own port: never
      // further than the jog a tie straightens (40 units).
      if (!shared) assert.ok(Math.abs(q[n + along] - p[k + along]) <= 40.01, 'unshared end moved ' + (q[n + along] - p[k + along]));
      assert.ok(Math.abs(q[n + axis] - p[k + axis]) < (j ? 3.5 : 0.025), 'end moved off its side');
    }
  }
}
// Use the same camera and saved edits in each browser and in Align52 Review.
async function checkArrangements({ original, edit, ask, picture, stage = 'after', save }) {
  const assert = require('node:assert/strict');
  const invoke = (fn, arg) =>
    ask('(' + fn.toString().replace(/^\s*\/\/.*$/gm, '') + ')(' + JSON.stringify(arg) + ')');
  const read = (wires) => invoke(measure, wires);
  const results = {};
  let previous = [];
  for (const [n, scenario] of scenarios.entries()) {
    const { name, keys, places, put, wires, picture: slug } = arrangement(original, scenario, n);
    await edit([...put, ...wires], previous);
    previous = wires.map((w) => w.key);
    // Fit may now show the title-only face, where captions are deliberately absent.
    // Read every arrangement with its captions and expanded card bounds at the same zoom.
    await ask(`(() => {
      const board = document.querySelector('.project-board');
      const zoom = Number(board.querySelector('.board-plane').dataset.zoom);
      board.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, metaKey: true, deltaY: Math.log(zoom) / 0.009 }));
      return Promise.all(board.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
    })()`);
    const report = await read(wires);
    results[name] = report;
    if (stage === 'after') {
      assert.deepEqual(report.errors, [], name + ' ' + JSON.stringify(report.errors));
      if (name === 'One obstacle' || name === 'Staggered obstacles') {
        assert.deepEqual(report.strokes[0].under, []);
        assert.ok(report.strokes[0].ratio > 1, 'a short clear way around the obstacle');
      } else {
        for (const s of report.strokes)
          // Two elbows at most; four where a card stands between its ends or the two cards overlap, so it goes round.
          assert.ok((s.d.match(/Q/g)?.length ?? 0) <= (name === 'Overlapping' || s.round ? 4 : 2), name + ' takes two elbows at most: ' + s.d);
      }
      if (name === 'Wide barrier') assert.deepEqual(report.strokes[0].under, ['purpose']);
    }
    if (name === 'One obstacle' && stage === 'after') {
      const first = wires[0];
      const neighbour = {
        ...first,
        key: 'pin/neighbour',
        pin: { ...first.pin, body: { ...first.pin.body, to: keys[2] } },
      };
      await edit([neighbour], []);
      const withNeighbour = await read([first, neighbour]);
      assert.deepEqual(withNeighbour.errors, []);
      assertSpacing(report.strokes, withNeighbour.strokes);
      await edit([], [neighbour.key]);
    }
    if (slug === 'agent') {
      await edit(
        [],
        wires.slice(2).map((w) => w.key),
      );
      const hand = (await read(wires.slice(0, 2))).strokes;
      await edit(wires.slice(2), []);
      const added = (await read(wires)).strokes;
      await edit(
        [{ ...wires[2], pin: { ...wires[2].pin, body: { ...wires[2].pin.body, relation: 'joins' } } }],
        [],
      );
      const retyped = (await read(wires)).strokes;
      await edit(
        [],
        wires.slice(2).map((w) => w.key),
      );
      const removed = (await read(wires.slice(0, 2))).strokes;
      report.hand = {
        before: hand.map((s) => s.d),
        withFive: added.slice(0, 2).map((s) => s.d),
        afterRemoval: removed.map((s) => s.d),
      };
      if (stage === 'after') {
        // A tie's kind decides only its head, and whether its line stops short under one: its way stays.
        const way = (d) => d.replace(/ L[-\d.]+ [-\d.]+$/, '');
        assert.deepEqual(
          added.map((s) => way(s.d)),
          retyped.map((s) => way(s.d)),
          'retyping moved a stroke',
        );
        assert.deepEqual(removed, hand, 'removal did not restore the hand strokes');
        assertSpacing(hand, added);
      }
      await edit(wires.slice(2), []);
    }
    await picture?.({ name, n, slug, keys: keys.slice(0, places.length), wires });
  }
  await save(results);
  await edit(original, previous);
}
module.exports.checkArrangements = checkArrangements;
module.exports.assertSpacing = assertSpacing;
async function nativeArrangements({ ask, rpc, id, read, until, stage = 'after', save }) {
  const original = (await read()).board;
  const edit = async (put, remove = []) => {
    await rpc('plan.board_write', { project_id: id, if_rev: (await read()).rev, put, remove });
    const wanted = put.map((i) => [
      i.key,
      i.pin?.body.kind === 'line' ? i.pin.body.relation : null,
      i.x,
      i.y,
    ]);
    const gone = remove.filter((k) => !put.some((i) => i.key === k));
    await until(
      '(' +
        ((want, gone) =>
          want.every(([k, kind, x, y]) => {
            if (kind) return document.querySelector('[data-edge="' + k + '"]')?.dataset.kind === kind;
            const el = document.querySelector('[data-board-key="' + k + '"]');
            return el?.offsetLeft === x && el.offsetTop === y;
          }) && gone.every((k) => !document.querySelector('[data-edge="' + k + '"]'))).toString() +
        ')(' +
        JSON.stringify(wanted) +
        ',' +
        JSON.stringify(gone) +
        ')',
    );
  };
  await checkArrangements({ original, edit, ask, stage, save });
  console.log(scenarios.length + ' real WKWebView arrangements measured.');
}
module.exports.nativeArrangements = nativeArrangements;
