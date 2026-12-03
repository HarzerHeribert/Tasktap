// “Two drawings”: who does what, in order, and how a choice was made, drawn from what an agent writes. A Tasktap service
// runs on a throwaway data folder; the person's task launches a fixture Claude Code session, and that session writes
// with the real `tasktap project` command while the built window shows the part's canvas. Who does what arrives as its
// steps are written: one lane per actor with only hairlines between them, each agent by its own mark, steps left to
// right one column per position, a line that turns only where the work passes to another lane, the handover's words
// beside it. A choice says in place of its drawing what is missing until it weighs two options and has taken one; then
// it shows its question, its options in order down one trunk, the one taken ringed with its ground under it in the
// accent and its line active, the others stepped back with their words under them; the rule the plan already held,
// named with --became, counts on it as a badge and opens there with its ground; Escape closes it and leaves the part
// only with the next Escape, also when both arrive before the page draws again.
// Both follow the drawings' one look (one surface, nodes ringed without a border, 1.5 px lines, rounded elbows of 8 to
// 12, heads 8 by 7, words beside lines at 4.5 to 1 or more) and the module's fault reading on the page: no word on a
// node or on another word, no line through a node or a word, nothing outside its drawing, no text cut by its node. They
// build themselves as the agent writes and are still otherwise; in the middle of the zoom they are their silhouettes,
// far their group's block; the small picture of each kind stands on the part's card and in the part's List.
// node scripts/two-drawings-check.cjs [--webkit] [--pictures <dir>]
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');

const name = engine.name();
const at = process.argv.indexOf('--pictures');
const out = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const VIEW = { width: 1440, height: 900 };
const LANES = 'flow/build/how-a-part-gets-built', CHOICE = 'choices/core/when-does-the-core-exit', Q = 'When does the Core exit?';

const uuid7 = () => {
  const hex = Date.now().toString(16).padStart(12, '0') + require('node:crypto').randomUUID().replace(/-/g, '').slice(12);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
async function sessionCall(address, token, sockets) {
  const net = require('node:net'), { once } = require('node:events');
  const socket = net.createConnection(address);
  sockets.push(socket);
  const pending = new Map();
  let rest = Buffer.alloc(0), next = 1;
  const request = (frame) => new Promise((resolve, reject) => {
    pending.set(frame.id ?? 0, { resolve, reject });
    const json = Buffer.from(JSON.stringify(frame)), header = Buffer.alloc(5);
    header.writeUInt32LE(json.length + 1);
    socket.write(Buffer.concat([header, json]));
  });
  socket.on('data', (bytes) => {
    rest = Buffer.concat([rest, bytes]);
    while (rest.length >= 5 && rest.length >= 4 + rest.readUInt32LE()) {
      const end = rest.readUInt32LE() + 4, frame = JSON.parse(rest.toString('utf8', 5, end));
      rest = rest.subarray(end);
      const reply = pending.get(frame.id ?? 0);
      if (!reply) continue;
      pending.delete(frame.id ?? 0);
      if (frame.err || frame.t === 'refuse') reply.reject(new Error(JSON.stringify(frame.err ?? frame)));
      else reply.resolve(frame.t === 'welcome' ? frame : frame.ok);
    }
  });
  await once(socket, 'connect');
  const hello = structuredClone(require('../core/proto/samples/hello.json'));
  Object.assign(hello, { role: 'cli', client: 'two-drawings-check', auth: { token }, abilities: [] });
  await request(hello);
  return (callName, args) => request({ t: 'call', id: next++, name: callName, args });
}

function folder(root) {
  const plan = path.join(root, '.tasktap/project');
  fs.mkdirSync(plan, { recursive: true });
  const part = (n, key, text) => '## ' + n + '\nKey: part/' + key + '\n\n' + text + '\n';
  fs.writeFileSync(path.join(plan, 'parts.md'), '# Parts\n\n' + [part('Build', 'build', 'A part gets built.'), part('Core', 'core', 'The Core runs the agents.')].join('\n'));
  fs.mkdirSync(path.join(root, 'core/src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'core/src/serve.rs'), Array.from({ length: 30 }, (_, i) => '// line ' + (i + 1)).join('\n') + '\n');
}

/** Every `animate()` the page starts: what it moved, from the first frame on. */
const RECORD = `(() => {
  const list = window.__moves = [];
  const original = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    const keys = Array.isArray(frames) ? frames.flatMap((f) => Object.keys(f)) : Object.keys(frames || {});
    const el = this, board = el.closest && el.closest('[data-board-key]');
    list.push({ tag: el.tagName, node: el.dataset && (el.dataset.node || el.dataset.arrivesWith), board: board && board.dataset.boardKey,
      inDraw: !!(el.closest && el.closest('.arrival-draw')), keys: [...new Set(keys)], from: JSON.stringify(Array.isArray(frames) ? frames[0] : null) });
    return original.call(this, frames, options);
  };
})();`;

/** One drawing as the page shows it, in its own units: its surface, lines, ports, nodes, words, lanes and the fault
 *  reading of the module's checks. */
const measure = (page, board) => page.evaluate((key) => {
  const lum = (c) => {
    const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const shadows = (s) => (s === 'none' ? [] : s.split(/,(?![^(]*\))/).map((p) => p.trim()));
  const fig = document.querySelector('.board-plane > [data-board-key="' + key + '"] .canvas-diagram');
  if (!fig) return null;
  const frame = fig.closest('.canvas-board-frame'), fs = getComputedStyle(frame);
  // The drawing's own units: the plane's zoom and the drawing's own fit.
  const inner = fig.querySelector('.diagram-fit') ?? fig;
  const k = inner.getBoundingClientRect().width / (inner === fig ? fig.offsetWidth : inner.offsetWidth), origin = inner.getBoundingClientRect();
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: (r.left - origin.left) / k, y: (r.top - origin.top) / k, w: r.width / k, h: r.height / k }; };
  const textBox = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { x: (b.left - origin.left) / k, y: (b.top - origin.top) / k, w: b.width / k, h: b.height / k }; };
  const lines = [...fig.querySelectorAll('path[data-line]')].map((p) => {
    const d = p.getAttribute('d'), ops = [...d.matchAll(/([MLQC])([^MLQC]*)/g)].map(([, op, a]) => [op, a.trim().split(/[ ,]+/).map(Number)]);
    const radii = [];
    ops.forEach(([op, n], i) => { if (op === 'Q' && ops[i - 1]?.[0] === 'L') radii.push(Math.hypot(n[2] - n[0], n[3] - n[1])); });
    const head = p.nextElementSibling, hp = head.getAttribute('d').match(/-?[\d.]+/g).map(Number);
    const pts = [[hp[0], hp[1]], [hp[2], hp[3]], [hp[4], hp[5]]];
    const samples = [];
    for (let t = 0, len = p.getTotalLength(); t <= len; t += 1.5) { const q = p.getPointAtLength(t); samples.push({ x: q.x, y: q.y }); }
    return { from: p.dataset.from, to: p.dataset.to, width: getComputedStyle(p).strokeWidth, stroke: getComputedStyle(p).stroke, state: p.parentElement.dataset.state ?? '',
      ops: ops.map(([op]) => op).join(''), radii, samples, start: samples[0], tip: { x: pts[1][0], y: pts[1][1] },
      headLong: Math.hypot((pts[0][0] + pts[2][0]) / 2 - pts[1][0], (pts[0][1] + pts[2][1]) / 2 - pts[1][1]), headWide: Math.hypot(pts[0][0] - pts[2][0], pts[0][1] - pts[2][1]) };
  });
  const ports = [...fig.querySelectorAll('circle[data-port]')].map((c) => ({ r: +c.getAttribute('r'), width: getComputedStyle(c).strokeWidth }));
  const nodes = [...fig.querySelectorAll('[data-node]')].map((n) => {
    const s = getComputedStyle(n);
    return { key: n.dataset.node, ...box(n), border: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].join(' '), shadow: s.boxShadow, radius: s.borderTopLeftRadius,
      fill: s.backgroundColor, taken: n.dataset.taken ?? '', question: n.hasAttribute('data-question'), role: n.dataset.role ?? '', glyph: !!n.querySelector('.diagram-taken-glyph'),
      texts: [...n.querySelectorAll('.diagram-text, .diagram-note')].map((t) => ({ text: t.textContent, ...textBox(t), contrast: ratio(getComputedStyle(t).color, s.backgroundColor) })) };
  });
  const words = [...fig.querySelectorAll('.diagram-word, .diagram-caption, .diagram-ground, .diagram-lane')].map((w) => {
    const spans = [...w.querySelectorAll(':scope > span:not(.diagram-lane-mark)')];
    return { kind: w.className, of: w.dataset.of ?? w.dataset.word ?? w.dataset.lane, text: spans.map((s) => s.textContent).join(' '), ...box(w),
      texts: spans.map((s) => textBox(s)), contrast: Math.min(...spans.map((s) => ratio(getComputedStyle(s).color, fs.backgroundColor))) };
  });
  const lanes = [...fig.querySelectorAll('.diagram-lane')].map((l) => ({ name: l.querySelector('.diagram-lane-name').textContent, actor: l.dataset.actor,
    mark: l.querySelector('.amark') ? 'agent' : l.querySelector('[data-app]') ? 'app' : '', ...box(l) }));
  const hairlines = [...fig.querySelectorAll('.diagram-lanes line')].map((l) => ({ y: +l.getAttribute('y1'), x1: +l.getAttribute('x1'), x2: +l.getAttribute('x2'), width: getComputedStyle(l).strokeWidth }));
  const W = inner === fig ? fig.offsetWidth : inner.offsetWidth, H = inner === fig ? fig.offsetHeight : inner.offsetHeight;
  return { board: key, kind: fig.dataset.kind, fit: +(fig.dataset.fit ?? 1), lines, ports, nodes, words, lanes, hairlines, W, H,
    surface: { fill: fs.backgroundColor, shadows: shadows(fs.boxShadow), radius: fs.borderTopLeftRadius } };
}, board);

const overlap = (a, b, pad = 0) => a.x - pad < b.x + b.w && b.x - pad < a.x + a.w && a.y - pad < b.y + b.h && b.y - pad < a.y + a.h
  && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
const inside = (p, b, s = 0) => p.x > b.x + s && p.x < b.x + b.w - s && p.y > b.y + s && p.y < b.y + b.h - s;

/** The drawings' one look and the module's fault reading, on the drawing as the page shows it. */
function lookOf(d) {
  // “Craft”: the one surface, a hairline ring, a faint top light and one soft shadow.
  const ring = d.surface.shadows.filter((s) => /0px 0px 0px 0\.5px/.test(s) && !s.includes('inset')), top = d.surface.shadows.filter((s) => s.includes('inset') && /0px 0\.5px 0px 0px/.test(s));
  assert.ok(ring.length === 1 && top.length === 1 && d.surface.shadows.length === 3, d.board + ': the surface is not one ring, one top light and one shadow: ' + d.surface.shadows);
  assert.equal(d.surface.fill, 'rgb(20, 20, 23)', d.board + ': the surface\'s fill');
  assert.equal(d.surface.radius, '12px', d.board + ': the surface\'s radius');
  for (const l of d.lines) {
    assert.equal(l.width, '1.5px', d.board + ': a line is ' + l.width);
    assert.ok(Math.abs(l.headLong - 8) < 0.2 && Math.abs(l.headWide - 7) < 0.2, d.board + ': the head is ' + l.headLong.toFixed(1) + ' by ' + l.headWide.toFixed(1));
    assert.ok(!l.ops.includes('C'), d.board + ': a line with a curve');
    for (const r of l.radii) assert.ok(r >= 7.99 && r <= 12.01, d.board + ': an elbow of ' + r);
  }
  for (const p of d.ports) assert.ok(p.r === 3.25 && p.width === '1.5px', d.board + ': a port of ' + 2 * p.r + ' px');
  assert.ok(d.ports.length >= 1, d.board + ': no port where a line leaves');
  for (const n of d.nodes) {
    assert.equal(n.border, '0px 0px 0px 0px', d.board + ': ' + n.key + ' has a border');
    assert.match(n.shadow, /0px 0px 0px (0\.75|1|1\.5)px/, d.board + ': ' + n.key + ' has no hairline ring');
    assert.equal(n.radius, '8px', d.board + ': ' + n.key + ' radius');
    // No text cut: every line of a node's words stands inside it with a pixel to spare, and reads at 4.5 to 1.
    for (const t of n.texts) {
      assert.ok(t.x >= n.x + 1 && t.x + t.w <= n.x + n.w - 1 && t.y >= n.y - 0.5 && t.y + t.h <= n.y + n.h + 0.5, d.board + ': "' + t.text + '" is cut by its node');
      assert.ok(t.contrast >= 4.5, d.board + ': "' + t.text + '" reads at ' + t.contrast.toFixed(2));
    }
  }
  // No word on a node or on another word, no line through a node that is not its own or through a word, nothing
  // outside the drawing.
  const texts = d.words.flatMap((w) => w.texts.map((t) => ({ ...t, of: w.kind + ' ' + w.of })));
  for (const w of d.words) assert.ok(w.contrast >= 4.5, d.board + ': "' + w.text + '" reads at ' + w.contrast.toFixed(2));
  for (const t of texts) {
    for (const n of d.nodes) assert.ok(!overlap(t, n, 1), d.board + ': the words of ' + t.of + ' stand on ' + n.key);
    for (const u of texts) if (u !== t && u.of !== t.of) assert.ok(!overlap(t, u, 1), d.board + ': the words of ' + t.of + ' stand on ' + u.of);
    assert.ok(t.x >= -0.5 && t.y >= -0.5 && t.x + t.w <= d.W + 0.5 && t.y + t.h <= d.H + 0.5, d.board + ': the words of ' + t.of + ' stand outside the drawing');
  }
  for (const l of d.lines) {
    for (const n of d.nodes) {
      const own = n.key === l.from || n.key === l.to;
      assert.ok(!l.samples.some((p) => inside(p, n, own ? 1.5 : 0)), d.board + ': the line ' + l.from + '>' + l.to + ' runs through ' + n.key);
    }
    for (const t of texts) assert.ok(!l.samples.some((p) => inside(p, t, 1)), d.board + ': the line ' + l.from + '>' + l.to + ' runs through the words of ' + t.of);
    assert.ok(l.samples.every((p) => p.x >= 0 && p.y >= 0 && p.x <= d.W && p.y <= d.H), d.board + ': a line leaves the drawing');
  }
  for (const n of d.nodes) assert.ok(n.x >= -0.5 && n.y >= -0.5 && n.x + n.w <= d.W + 0.5 && n.y + n.h <= d.H + 0.5, d.board + ': ' + n.key + ' stands outside the drawing');
}

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'two-'));
  const root = path.join(temp, 'app');
  folder(root);
  const records = scene('beside'), project = records.ids.projects.cuegrid;
  const core = await planService(temp);
  const device = core.rpc, sockets = [];
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  // A browser that cannot start must still let the service and the page server go, or the check never ends.
  let browser;
  try {
    browser = await engine.launch();
    await device('project.add', { id: project, folder: root });
    await device('fixture.clock', { now: Date.now() });
    const route = { route: { confidence: 'clear', to: { project }, brief: 'Draw who does what', said: null }, refuse: null, unrecordable: false, pause: false, agent: null };
    await device('fixture.script', route);
    const thought = uuid7();
    await device('thought.capture', { id: thought, text: 'draw how a part gets built and why the core exits when it does', strokes: [], source: 'typed', mode: null, project_id: project, card_id: null, session_id: null, agent: 'claude' });
    const log = await device('fixture.script', route);
    const launched = log.launched.find((l) => l.thought === thought);
    assert.ok(launched, 'the task launched its session');
    const own = await sessionCall(core.address, launched.token, sockets);
    await own('session.event', { id: 'td-1', kind: 'ready' });
    await own('session.event', { id: 'td-2', kind: 'turn_started' });
    const env = { PATH: process.env.PATH, TASKTAP_SOCKET: core.address, TASKTAP_TOKEN: launched.token, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
    const run = (...args) => spawnSync(core.exe, ['project', ...args], { cwd: root, env, encoding: 'utf8' });
    const A = (...args) => {
      const r = run(...args);
      assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
      return r.stdout.trim();
    };
    // Something on each part before the window opens, so that each part opens on a canvas.
    A('component', 'Runner', '--at', 'Build', '--says', 'Runs a package.');
    A('component', 'Socket', '--at', 'Core', '--says', 'The socket every window reaches the Core through.');
    // The rule the choice is the picture behind, already in the plan at the Core.
    const rule = 'decided/the-core-exits-60-seconds-after-nothing-is-left-running';
    A('decide', '--at', 'Core', 'The Core exits 60 seconds after nothing is left running.', '--because', 'core/src/serve.rs:20');

    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.liveFromService = true;
    delete shown.projectPlan;
    const page = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: out ? 2 : 1, projectFixture: await core.connect(),
      query: '?project=' + project + '&tab=project', init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ');' + RECORD });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
    await page.locator('.project-board').waitFor();

    const settle = () => page.evaluate(() => new Promise((done) => {
      let last = '', still = 0, n = 0;
      const tick = () => {
        const plane = document.querySelector('.board-plane');
        const now = plane ? getComputedStyle(plane).transform + '|' + [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top + e.offsetWidth + 'x' + e.offsetHeight).join() : '';
        still = now === last && !document.querySelector('.canvas-diagram-wait') ? still + 1 : 0;
        last = now;
        if (still >= 8 || ++n > 600) done();
        else requestAnimationFrame(tick);
      };
      tick();
    }));
    const until = async (test, what, ms = 8000) => {
      const end = Date.now() + ms;
      for (;;) {
        if (await test()) return;
        if (Date.now() > end) throw new Error('waited in vain for ' + what);
        await page.waitForTimeout(40);
      }
    };
    const moves = (from) => page.evaluate((n) => window.__moves.slice(n), from);
    const mark = () => page.evaluate(() => window.__moves.length);
    const atRest = () => page.evaluate(() => document.getAnimations().filter((a) => {
      const t = a.effect?.target;
      return a.playState === 'running' && t instanceof Element && t.closest('.project-page, .board-worktable');
    }).length);
    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
    const shot = async (label, locator) => {
      if (!out) return;
      await page.mouse.move(2, 2);
      const r = locator ? await locator.boundingBox() : null;
      const clip = r ? { x: Math.max(0, r.x - 24), y: Math.max(0, r.y - 72), width: Math.min(VIEW.width - Math.max(0, r.x - 24), r.width + 48), height: Math.min(VIEW.height - Math.max(0, r.y - 72), r.height + 96) } : undefined;
      await page.screenshot({ path: path.join(out, label + '-' + name + '.png'), clip });
    };
    const zoomOf = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.board-plane')).transform).a);
    const zoomTo = async (z) => {
      const now = await zoomOf();
      await page.evaluate(([deltaY]) => {
        const port = document.querySelector('.project-board'), r = port.getBoundingClientRect();
        port.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, cancelable: true, bubbles: true }));
      }, [-Math.log(z / now) / 0.009]);
      await settle();
      await page.waitForTimeout(300);
      await settle();
    };
    const openPart = async (part) => {
      if (await page.locator('.board-worktable[data-scope]').count()) {
        await page.keyboard.press('Escape');
        await page.locator('.board-worktable:not([data-scope])').waitFor();
      }
      await settle();
      await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, part]);
      await page.waitForTimeout(700);
      await settle();
      await page.locator('.board-plane > [data-board-key="' + part + '"] .board-card').first().dblclick();
      await page.locator('.board-worktable[data-scope="' + part + '"]').waitFor();
      await settle();
      await until(async () => !(await page.locator('.board-plane .live-marks, .board-plane [data-live]').count()), 'the earlier marks ending', 20000);
      await settle();
    };

    // 1. Who does what arrives as the agent writes its steps and the one handover's words.
    await openPart('part/build');
    let n = await mark();
    for (const [s, by, says] of [['States the aim', 'You', 'in the terminal'], ['Puts the plan', 'Claude Code', 'on the board'], ['Raises points', 'Codex', 'on the part'],
      ['Answers', 'You', 'in the terminal'], ['Builds it', 'Codex', 'a package'], ['Shows changes', 'Tasktap', 'on the part']]) {
      A('step', s, '--by', by, '--in', 'How a part gets built', '--at', 'Build', '--says', says);
    }
    A('join', 'Raises points', 'Answers', '--as', 'leads-to', '--says', '4 points');
    await board(LANES).waitFor();
    await until(async () => (await board(LANES).locator('[data-node]').count()) === 6 && (await board(LANES).locator('.diagram-word').count()) === 1, 'the six steps and the handover\'s words');
    await until(async () => (await moves(n)).some((m) => m.board === LANES && m.inDraw), 'a line of who does what drawing itself');
    const arrived = await moves(n);
    assert.ok(arrived.some((m) => m.board === LANES && m.node && m.from.includes('"opacity":0')), 'the steps of who does what do not arrive');
    await page.waitForTimeout(1600);
    await settle();
    // An agent's place breathes while its mark stands, which is a cause; rest is asserted once nobody acts.
    await until(async () => !(await page.locator('[data-live], [data-live-ending]').count()), 'the agent\'s marks ending', 20000);
    assert.equal(await atRest(), 0, 'who does what still moves after it arrived');
    step('who does what builds itself as the agent writes its six steps and the handover\'s words, then rests');

    let d = await measure(page, LANES);
    lookOf(d);
    assert.equal(d.kind, 'lanes');
    assert.deepEqual(d.lanes.map((l) => [l.name, l.actor, l.mark]), [['You', 'person', ''], ['Claude Code', 'agent', 'agent'], ['Codex', 'agent', 'agent'], ['Tasktap', 'app', 'app']]);
    assert.equal(d.hairlines.length, 5, 'not one hairline above, between and under four lanes');
    assert.ok(d.hairlines.every((h) => h.x1 === 0 && Math.abs(h.x2 - d.W) < 1 && h.width === '1px'), 'a hairline does not run the drawing\'s width at 1 px');
    const ys = d.hairlines.map((h) => h.y);
    const laneOf = (node) => ys.findIndex((y, i) => i < ys.length - 1 && node.y >= y && node.y + node.h <= ys[i + 1]);
    const steps = ['states-the-aim', 'puts-the-plan', 'raises-points', 'answers', 'builds-it', 'shows-changes'].map((k) => d.nodes.find((x) => x.key === 'flow/build/' + k));
    assert.deepEqual(steps.map(laneOf), [0, 1, 2, 0, 2, 3], 'a step stands outside its lane');
    assert.ok(steps.every((s, i) => i === 0 || s.x > steps[i - 1].x + steps[i - 1].w), 'the steps do not run left to right one column each');
    assert.equal(d.lines.length, 5, 'a line no one stated, or a stated one missing');
    for (const l of d.lines) {
      const a = d.nodes.find((x) => x.key === l.from), b = d.nodes.find((x) => x.key === l.to);
      assert.ok(Math.abs(l.start.x - (a.x + a.w)) < 0.8 && Math.abs(l.tip.x - b.x) < 0.8, 'a line does not run from a step\'s right side into the next one\'s left');
      assert.equal(l.radii.length, laneOf(a) === laneOf(b) ? 0 : 2, 'a line turns where the work stays, or not where it passes on');
    }
    const handover = d.words.find((w) => w.kind === 'diagram-word');
    assert.equal(handover.text, '4 points');
    const raise = d.lines.find((l) => l.from === 'flow/build/raises-points');
    const vertical = raise.samples.filter((p, i, all) => i && Math.abs(p.x - all[i - 1].x) < 0.01);
    const x = vertical[0].x;
    assert.ok(Math.abs(handover.x - (x + 7)) < 1.5 || Math.abs(handover.x + handover.w - (x - 7)) < 1.5, 'the handover\'s words do not stand beside its turn');
    step('who does what: four lanes (You, Claude Code and Codex by their marks, Tasktap) between five hairlines, six steps left to right in their lanes, five lines that turn only where the work passes on, "4 points" beside its turn, the drawings\' look and no fault');
    await shot('1-who-does-what', board(LANES));

    // 2. What cannot be drawn is refused with a sentence that says what is missing.
    const nobody = run('step', 'Nobody', '--in', 'How a part gets built', '--at', 'Build');
    assert.notEqual(nobody.status, 0);
    assert.equal(nobody.stderr.trim(), 'tasktap: This flow shows who does what: name who takes “Nobody” with --by.');
    step('a step that names no one who takes it is refused: ' + nobody.stderr.trim());

    // 3. The middle of the zoom shows the silhouette, far the group's block.
    const z0 = await zoomOf();
    await zoomTo(0.6);
    const middle = await board(LANES).evaluate((b) => ({
      words: [...b.querySelectorAll('.diagram-lane, .diagram-word, .diagram-text, .diagram-note')].map((e) => getComputedStyle(e).visibility),
      shapes: [...b.querySelectorAll('[data-node], .diagram-lanes line, path[data-line]')].map((e) => getComputedStyle(e).visibility) }));
    assert.ok(middle.words.every((v) => v === 'hidden') && middle.shapes.every((v) => v === 'visible'), 'in the middle who does what is not its silhouette');
    await shot('2-who-does-what-middle', board(LANES));
    await zoomTo(0.3);
    assert.equal(await board(LANES).evaluate((b) => getComputedStyle(b).visibility), 'hidden', 'far, who does what still shows');
    assert.ok(await page.locator('.canvas-group-block[data-group="Who does what"]').count(), 'far, who does what is not its group\'s block');
    await shot('3-who-does-what-far');
    await zoomTo(z0);
    step('in the middle who does what is its silhouette (hairlines, steps, lines), far the block of its group "Who does what"');

    // 4. A choice: its sentence of what is missing, then the drawing as its options arrive and one is taken.
    await openPart('part/core');
    assert.match(A('choice', Q, '--at', 'Core'), /Not drawn yet: “When does the Core exit\?” weighs no option yet/);
    await board(CHOICE).waitFor();
    await until(async () => (await board(CHOICE).locator('.canvas-diagram-refused').textContent().catch(() => '')).includes('weighs no option yet'), 'the choice saying what is missing');
    await shot('4-choice-missing', board(CHOICE));
    A('option', 'When the last window closes', '--of', Q, '--says', 'An agent\'s terminal would end with its window.');
    A('option', 'At once, when nothing runs', '--of', Q, '--says', 'A window opened a moment later starts it again.');
    await until(async () => (await board(CHOICE).locator('.canvas-diagram-refused').textContent().catch(() => '')).includes('has taken none of its options yet'), 'the choice saying none is taken');
    n = await mark();
    const took = A('option', '60 seconds after nothing is left running', '--of', Q, '--became', rule);
    assert.ok(!took.includes('Not drawn yet'), took);
    A('option', 'Never, it starts at login', '--of', Q, '--says', 'A service would run while nothing needs it.');
    await until(async () => (await board(CHOICE).locator('[data-node]').count()) === 5, 'the question and its four options');
    await until(async () => (await moves(n)).some((m) => m.board === CHOICE && m.inDraw), 'a line of the choice drawing itself');
    assert.ok((await moves(n)).some((m) => m.board === CHOICE && m.node && m.from.includes('"opacity":0')), 'the options do not arrive');
    await page.waitForTimeout(1600);
    await settle();
    // An agent's place breathes while its mark stands, which is a cause; rest is asserted once nobody acts.
    await until(async () => !(await page.locator('[data-live], [data-live-ending]').count()), 'the agent\'s marks ending', 20000);
    assert.equal(await atRest(), 0, 'the choice still moves after it arrived');
    step('a choice says what is missing until it weighs two options and has taken one, then builds itself as its options arrive, and rests');

    d = await measure(page, CHOICE);
    lookOf(d);
    const question = d.nodes.find((x) => x.question), options = d.nodes.filter((x) => !x.question);
    assert.equal(question.key, CHOICE);
    assert.deepEqual(options.map((o) => o.texts[0].text), ['When the last window closes', 'At once, when nothing runs', '60 seconds after nothing is left running', 'Never, it starts at login']);
    assert.ok(options.every((o, i) => i === 0 || o.y > options[i - 1].y + options[i - 1].h), 'the options do not stand in the order weighed');
    const taken = options.find((o) => o.taken);
    assert.equal(taken.key, rule, 'the option taken is not keyed as the rule it became');
    assert.equal(taken.taken, 'rule');
    assert.match(taken.shadow, /0px 0px 0px 1\.5px/, 'the option taken is not ringed');
    assert.ok(taken.glyph, 'the option taken shows no glyph of what it became');
    const ground = d.words.find((w) => w.kind === 'diagram-ground');
    assert.equal(ground.text, 'Proven by core/src/serve.rs:20');
    assert.ok(ground.y >= taken.y + taken.h && ground.x >= taken.x, 'the ground does not stand under the option taken');
    const accent = await page.evaluate(() => getComputedStyle(document.querySelector('.diagram-ground')).color);
    assert.equal(d.lines.find((l) => l.to === rule).state, 'active', 'the line into the option taken is not the active one');
    assert.ok(d.lines.filter((l) => l.to !== rule).every((l) => l.state === ''), 'a line into an option not taken is active');
    const captions = d.words.filter((w) => w.kind === 'diagram-caption');
    assert.deepEqual(captions.map((c) => c.of), options.filter((o) => !o.taken).map((o) => o.key), 'an option not taken has no words under it');
    const back = await board(CHOICE).locator('[data-role=option]:not([data-taken]) .diagram-text').first().evaluate((e) => getComputedStyle(e).color);
    const front = await board(CHOICE).locator('[data-taken] .diagram-text').evaluate((e) => getComputedStyle(e).color);
    assert.notEqual(back, front, 'the options not taken do not step back');
    const starts = new Set(d.lines.map((l) => Math.round(l.start.x) + ',' + Math.round(l.start.y)));
    assert.equal(starts.size, 1, 'the options\' lines do not leave the question at one point');
    assert.equal(d.lines.length, 4);
    // The rule hangs on its choice: its badge counts on the choice's board, no longer on the part's caption, and the
    // rule's place on the board is the choice.
    assert.equal(await board(CHOICE).locator('.canvas-badge[data-kind=decision] .canvas-badge-count').textContent(), '1', 'the rule does not count on its choice');
    assert.equal(await page.locator('.board-plane .canvas-caption .canvas-badge[data-kind=decision]').count(), 0, 'the rule still counts on the part');
    await board(CHOICE).locator('.canvas-badge[data-kind=decision]').click();
    await page.locator('.canvas-entry[data-entry="' + rule + '"]').waitFor();
    // “Craft”: the proven rule's head says “Proven”, and the place in the code that proves it stands in its well.
    assert.equal(await page.locator('.canvas-entry[data-entry="' + rule + '"] .craft-facts > :first-child').textContent(), 'Proven');
    assert.equal(await page.locator('.canvas-entry[data-entry="' + rule + '"] .craft-well .canvas-entry-code > .craft-cut').first().textContent(), 'core/src/serve.rs:20');
    // Escape takes one thing at a time: the opened entry first, the part's canvas stays.
    await page.keyboard.press('Escape');
    await page.locator('.canvas-entry').waitFor({ state: 'detached' });
    assert.equal(await page.locator('.board-worktable[data-scope="part/core"]').count(), 1, 'the first Escape did more than close the opened rule');
    step('the choice: its question over four options in order down one trunk, the one taken ringed with its glyph and "Proven by core/src/serve.rs:20" under it in ' + accent + ', its line active, the others stepped back with their words; its rule counts on it; the drawings\' look and no fault');
    await shot('5-choice', board(CHOICE));

    // 5. A second option taken is refused; a ground without --took too.
    const twice = run('option', 'Never, it starts at login', '--of', Q, '--took');
    assert.equal(twice.stderr.trim(), 'tasktap: “When does the Core exit?” took “60 seconds after nothing is left running”: a choice takes one option. Take back its rule or assumption first.');
    step('a second option taken is refused with a sentence');

    // 6. The small picture of each kind: on the part's card and in the part's List.
    // The way out: the rule opened again from its badge, then two Escapes that arrive before the page draws again, as a
    // busy machine delivers them. Each key goes where the person's focus is; between them the page renders (in
    // microtasks), and no frame and no timer runs. The first closes the rule, the second leaves for the project board.
    await until(async () => !(await page.locator('[data-live], [data-live-ending]').count()), 'the refusal\'s marks ending', 20000);
    await board(CHOICE).locator('.canvas-badge[data-kind=decision]').click();
    await page.locator('.canvas-entry[data-entry="' + rule + '"]').waitFor();
    const order = await page.evaluate(async () => {
      const shown = () => ({ entry: !!document.querySelector('.canvas-entry'), scope: document.querySelector('.board-worktable')?.dataset.scope ?? '' });
      const escape = async () => {
        const was = JSON.stringify(shown());
        (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        for (let turn = 0; turn < 50 && JSON.stringify(shown()) === was; turn++) await Promise.resolve();
        return shown();
      };
      return [await escape(), await escape()];
    });
    assert.deepEqual(order, [{ entry: false, scope: 'part/core' }, { entry: false, scope: '' }], 'two Escapes before the page draws again do not close the rule and then leave the part: ' + JSON.stringify(order));
    step('Escape closes the opened rule and keeps the part\'s canvas; the next Escape leaves for the project board, also when both arrive before the page draws again');
    await page.locator('.board-worktable:not([data-scope])').waitFor();
    await settle();
    const thumbs = await page.evaluate(() => [...document.querySelectorAll('.board-plane .kind-thumb')].map((t) => t.dataset.kind));
    assert.ok(thumbs.includes('lanes') && thumbs.includes('choice'), 'the parts\' cards show no small picture of who does what or of a choice: ' + thumbs);
    const glyphs = await page.evaluate(() => Object.fromEntries(['lanes', 'choice'].map((k) => {
      const svg = document.querySelector('.board-plane .kind-thumb[data-kind=' + k + '] svg');
      return [k, svg ? { h: svg.getBoundingClientRect().height, lit: svg.querySelectorAll('.lit').length, frame: svg.querySelectorAll('rect').length } : null];
    })));
    assert.ok(glyphs.lanes?.lit === 1 && glyphs.choice?.lit === 1, 'a small picture without its one lit mark: ' + JSON.stringify(glyphs));
    await shot('6-cards');
    await openPart('part/build');
    await page.locator('.part-view-switch button', { hasText: 'List' }).click();
    await page.locator('.part-group-row[data-board="' + LANES + '"]').waitFor();
    assert.ok(await page.locator('.part-group-row[data-board="' + LANES + '"] .canvas-diagram[data-kind=lanes]').count(), 'the part\'s List shows no picture of who does what');
    await shot('7-list', page.locator('.part-group-row[data-board="' + LANES + '"]'));
    await page.locator('.part-view-switch button', { hasText: 'Canvas' }).click();
    step('the small picture of who does what and of a choice stands on the parts\' cards, each with one lit mark, and who does what in the part\'s List');

    assert.deepEqual(errors, [], 'the page reported an error');
    step('the two drawings check passed.');
  } finally {
    for (const s of sockets) s.destroy();
    await browser?.close();
    await server.close();
    await core.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
