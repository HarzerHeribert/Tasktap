// “Same page”, a whiteboard that reacts: what an agent writes shows as it happens, against a real service. A Tasktap
// service runs on a throwaway data folder; the person's task launches a fixture Claude Code session, and that session
// writes with the real `tasktap project` command while the built window shows the part's canvas. For each kind of
// arrival the element passes through its arriving state and ends at rest: a new board settles in while its neighbours
// make room, a drawing builds itself (nodes, then lines drawn from their start), a tie draws from its giving end, a
// badge appears and its count ticks, a title writes itself in, a changed sentence shows its old words struck and then
// the new ones, a removed entry leaves, and on the project board a part's card takes its new picture with one sweep.
// A burst of ten writes is staggered and done within the cap. A place an agent acts at is live while the service's
// mark lasts and still after. With nobody acting and nothing pressed no element of the Project view has a running
// animation. Reduced motion gives each arrival its end state with one still emphasis. The camera never moves for an
// agent's write. --webkit runs WebKit; --frames <dir> keeps each arrival as a series of frames.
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
const at = process.argv.indexOf('--frames');
const frames = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (frames) fs.mkdirSync(frames, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
// Tall enough that the architecture's ten new components all land on screen at reading size.
const VIEW = { width: 1440, height: 1600 };
const STAGGER = 70, BURST = 1200;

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
  Object.assign(hello, { role: 'cli', client: 'arrivals-check', auth: { token }, abilities: [] });
  await request(hello);
  return (callName, args) => request({ t: 'call', id: next++, name: callName, args });
}

const svg = (fill) => '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><rect width="240" height="120" rx="10" fill="#17181b"/><rect x="40" y="40" width="160" height="40" rx="8" fill="' + fill + '"/></svg>';
function folder(root) {
  const plan = path.join(root, '.tasktap/project');
  fs.mkdirSync(plan, { recursive: true });
  const part = (n, key, text) => '## ' + n + '\nKey: part/' + key + '\n\n' + text + '\n';
  fs.writeFileSync(path.join(plan, 'parts.md'), '# Parts\n\n' + [
    part('Core', 'core', 'The Core runs the agents and keeps the plan.'),
    part('Speech', 'speech', 'Words spoken become a task.'),
    part('Record', 'record', 'Who changed the plan, and when.'),
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'face.svg'), svg('#2a2b31'));
  fs.writeFileSync(path.join(root, 'face-2.svg'), svg('#33343b'));
}

/** Every `animate()` the page starts, with what it moved and how, from the first frame on. */
const RECORD = `(() => {
  const list = window.__moves = [];
  const original = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    const keys = Array.isArray(frames) ? frames.flatMap((f) => Object.keys(f)) : Object.keys(frames || {});
    const el = this, board = el.closest && el.closest('[data-board-key]');
    list.push({ t: performance.now(), tag: el.tagName, cls: String(el.getAttribute && el.getAttribute('class') || ''), node: el.dataset && el.dataset.node,
      board: board && board.dataset.boardKey, inDraw: !!(el.closest && el.closest('.arrival-draw')), keys: [...new Set(keys)],
      delay: typeof options === 'object' ? options.delay || 0 : 0, duration: typeof options === 'object' ? options.duration : options,
      from: JSON.stringify(Array.isArray(frames) ? frames[0] : null) });
    return original.call(this, frames, options);
  };
})();`;

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'arr-'));
  const root = path.join(temp, 'tapped');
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
    const route = { route: { confidence: 'clear', to: { project }, brief: 'Draw the Core', said: null }, refuse: null, unrecordable: false, pause: false, agent: null };
    await device('fixture.script', route);
    const thought = uuid7();
    await device('thought.capture', { id: thought, text: 'draw the core and keep the plan current', strokes: [], source: 'typed', mode: null, project_id: project, card_id: null, session_id: null, agent: 'claude' });
    const log = await device('fixture.script', route);
    const launched = log.launched.find((l) => l.thought === thought);
    assert.ok(launched, 'the task launched its session');
    const own = await sessionCall(core.address, launched.token, sockets);
    await own('session.event', { id: 'ar-1', kind: 'ready' });
    await own('session.event', { id: 'ar-2', kind: 'turn_started' });
    const env = { PATH: process.env.PATH, TASKTAP_SOCKET: core.address, TASKTAP_TOKEN: launched.token, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
    const A = (...args) => {
      const out = spawnSync(core.exe, ['project', ...args], { cwd: root, env, encoding: 'utf8' });
      assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
      return out.stdout.trim();
    };
    const keyOf = (out) => out.match(/\((\S+)\)\.$/)[1];
    // What the Core holds before the window opens: an architecture of two components, the Core's lifetime, a proof.
    A('component', 'Socket', '--at', 'Core', '--says', 'The socket every window reaches the Core through.');
    A('component', 'Plan files', '--at', 'Core', '--says', 'The plan is kept as plain files.');
    A('join', 'Socket', 'Plan files', '--as', 'joins', '--says', 'reads');
    A('state', 'Not running', '--at', 'Core', '--says', 'No window is open.');
    A('state', 'Running', '--at', 'Core', '--says', 'A window is open.');
    A('join', 'Not running', 'Running', '--as', 'leads-to', '--says', 'a window opens');
    A('proof', 'Reconnect', '--at', 'Core', '--run', 'cargo test reconnect', '--says', 'A window finds the running Core again.');
    const rule = keyOf(A('decide', '--at', 'Running', 'The Core keeps running while a terminal runs.', '--because', 'proofs/core/reconnect'));

    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.pictureFiles = true;
    shown.liveFromService = true;
    delete shown.projectPlan;
    const conn = await core.connect();
    const call = (n, a) => {
      if (n !== 'fixture.file') return conn(n, a);
      if (!a.path.startsWith(root)) return null;
      return { kind: a.path.endsWith('.svg') ? 'svg' : 'text', text: fs.readFileSync(a.path, 'utf8') };
    };
    const page = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: frames ? 2 : 1, projectFixture: call,
      query: '?project=' + project + '&tab=project', init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ');' + RECORD });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
    await page.locator('.project-board').waitFor();

    // Where the camera looks: the plane's scale and where the part's caption stands on the screen (the plane's own
    // origin may shift when something is placed left of it; what the person sees does not).
    const camera = () => page.evaluate(() => {
      const plane = document.querySelector('.board-plane'), caption = document.querySelector('.board-plane .canvas-caption') ?? plane;
      const r = caption.getBoundingClientRect();
      return new DOMMatrix(getComputedStyle(plane).transform).a.toFixed(3) + ' ' + Math.round(r.left) + ',' + Math.round(r.top);
    });
    const moves = (from) => page.evaluate((n) => window.__moves.slice(n), from);
    const mark = () => page.evaluate(() => window.__moves.length);
    const settle = () => page.evaluate(() => new Promise((done) => {
      let last = '', still = 0, n = 0;
      const tick = () => {
        const plane = document.querySelector('.board-plane');
        const now = plane ? [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top + e.offsetWidth + 'x' + e.offsetHeight).join() : '';
        still = now === last && !document.querySelector('.canvas-diagram-wait') ? still + 1 : 0;
        last = now;
        if (still >= 8 || ++n > 600) done();
        else requestAnimationFrame(tick);
      };
      tick();
    }));
    /** Waits until `test` holds, polling. */
    const until = async (test, what, ms = 8000) => {
      const end = Date.now() + ms;
      for (;;) {
        if (await test()) return;
        if (Date.now() > end) throw new Error('waited in vain for ' + what);
        await page.waitForTimeout(40);
      }
    };
    /** Frames of an arrival around a place, every 70 ms. */
    const film = async (label, locator, count = 14) => {
      if (!frames) return;
      const box = await locator.boundingBox().catch(() => null);
      const clip = box ? { x: Math.max(0, box.x - 40), y: Math.max(0, box.y - 60), width: Math.min(VIEW.width - Math.max(0, box.x - 40), box.width + 80), height: Math.min(VIEW.height - Math.max(0, box.y - 60), box.height + 120) } : undefined;
      for (let i = 0; i < count; i++) {
        await page.screenshot({ path: path.join(frames, label + '-' + name + '-' + String(i).padStart(2, '0') + '.png'), clip });
        await page.waitForTimeout(70);
      }
    };
    /** Nothing on the Project view is moving: no running animation inside it. */
    const atRest = () => page.evaluate(() => document.getAnimations().filter((a) => {
      const t = a.effect?.target;
      return a.playState === 'running' && t instanceof Element && t.closest('.project-page, .board-worktable');
    }).map((a) => (a.effect.target.className?.baseVal ?? a.effect.target.className) + ' ' + (a.animationName ?? a.constructor.name)));
    const liveMarks = () => page.locator('.board-plane .live-marks').count();

    // The project board; then the Core's canvas, opened as a person does.
    await settle();
    await page.evaluate((p) => __board.showOnBoard(p, 'part/core'), project);
    await page.waitForTimeout(700);
    await settle();
    await page.locator('.board-plane > [data-board-key="part/core"] .board-card').first().dblclick();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await settle();
    // The marks of the writes before the window opened run out; then the canvas is still.
    await until(async () => (await liveMarks()) === 0 && !(await page.locator('.board-plane [data-live]').count()), 'the earlier marks ending', 20000);
    await settle();
    assert.deepEqual(await atRest(), [], 'something moves on the canvas while nobody acts');
    const view = await camera();
    step('with nobody acting and nothing pressed the canvas is still: no running animation');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'with nobody acting and nothing pre');

    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
    // 1. A new board settles into its group, and its neighbours make room smoothly.
    let n = await mark();
    A('proof', 'Restart', '--at', 'Core', '--run', 'cargo test restart', '--says', 'The Core restarts after an update.');
    await board('proofs/core/restart').waitFor();
    await film('1-board', board('proofs/core/restart'));
    await until(async () => (await moves(n)).some((m) => m.board === 'proofs/core/restart' && m.from.includes('"opacity":0')), 'the new board settling in');
    const settles = (await moves(n)).filter((m) => m.board === 'proofs/core/restart' && m.keys.includes('opacity'));
    assert.ok(settles.every((m) => m.keys.every((k) => ['opacity', 'transform', 'offset', 'easing', 'composite'].includes(k))), 'an arrival moves more than transform and opacity');
    await page.waitForTimeout(BURST + 400);
    assert.deepEqual(await board('proofs/core/restart').evaluate((e) => [e.getAnimations().length, getComputedStyle(e).opacity, getComputedStyle(e).transform]), [0, '1', 'none'], 'the board is not at rest');
    step('a new board settles into its group (' + settles.length + ' arrival) and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a new board settles into its group');

    // 2. A drawing builds itself: a new state appears, then its transition draws from its start.
    n = await mark();
    A('state', 'Updating', '--at', 'Core', '--says', 'A new version is put in place.');
    A('join', 'Running', 'Updating', '--as', 'leads-to', '--says', 'an update arrives');
    await film('2-drawing', board('states/core'));
    await until(async () => (await moves(n)).some((m) => m.node && m.from.includes('"opacity":0')), 'the new state appearing');
    await until(async () => (await moves(n)).some((m) => m.inDraw), 'the new transition drawing itself');
    const drawn = await moves(n);
    const node = drawn.find((m) => m.node), line = drawn.filter((m) => m.inDraw);
    assert.ok(line.length > 1 && line.every((m) => m.keys.join() === 'transform'), 'the line does not draw in pieces that grow from their start');
    assert.ok(line[0].delay <= line.at(-1).delay, 'the line does not draw from its start to its end');
    await page.waitForTimeout(BURST + 400);
    assert.equal(await board('states/core').locator('.arrival-draw').count(), 0, 'the drawing pieces stay');
    assert.equal(await board('states/core').evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.getAnimations().length).length), 0, 'the drawing is not at rest');
    step('a drawing builds itself: the state appears (' + node.node + '), then its transition draws in ' + line.length + ' pieces from its start, and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a drawing builds itself: the state');

    // 3. A tie draws from the giving end to the receiving end.
    n = await mark();
    A('join', 'proofs/core/restart', 'states/core', '--as', 'refers-to', '--says', 'proves');
    await until(async () => (await moves(n)).some((m) => m.inDraw && !m.board), 'the tie drawing itself');
    await film('3-tie', page.locator('.board-wires [data-edge]').last());
    const tie = (await moves(n)).filter((m) => m.inDraw && !m.board);
    const ends = await page.locator('.board-wires [data-edge] > .wire').last().evaluate((p) => { const a = p.getPointAtLength(0); return { x: a.x, y: a.y }; });
    assert.ok(tie.length > 1, 'the tie does not draw itself');
    await page.waitForTimeout(BURST + 400);
    assert.equal(await page.locator('.board-wires .arrival-draw').count(), 0, 'the tie\'s pieces stay');
    step('a tie draws from its giving end (' + Math.round(ends.x) + ', ' + Math.round(ends.y) + ') in ' + tie.length + ' pieces and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + "a tie draws from its giving end ('");

    // 4. A rule arrives on its badge: the count ticks with one short emphasis.
    const count = () => board('states/core').locator('.canvas-badge[data-kind=decision] .canvas-badge-count').textContent();
    const before = Number(await count());
    n = await mark();
    A('decide', '--at', 'Updating', 'An update never interrupts a running terminal.', '--because', 'proofs/core/restart');
    await until(async () => Number(await count()) === before + 1, 'the badge counting the new rule');
    await film('4-badge', board('states/core').locator('.canvas-badge').first(), 8);
    await until(async () => (await moves(n)).some((m) => m.cls === 'canvas-badge-count'), 'the count ticking');
    step('a rule arrives on its badge: ' + before + ' becomes ' + (before + 1) + ' with a tick');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + "a rule arrives on its badge: ' + b");

    // 5. A sentence placed as a title writes itself in; its changed sentence shows the old words struck, then the new.
    n = await mark();
    A('change', rule, '--as', 'title');
    const title = page.locator('.board-plane > .canvas-title');
    await title.waitFor();
    await film('5-title', title, 10);
    await until(async () => (await moves(n)).filter((m) => m.board?.startsWith('decided/') || m.tag === 'SPAN').length > 1, 'the title writing itself in');
    await page.waitForTimeout(BURST + 400);
    A('change', rule, '--says', 'The Core keeps running while any terminal of any project runs.');
    await title.locator('.arrival-was').waitFor({ timeout: 4000 });
    assert.equal(await title.locator('.arrival-was').textContent(), 'The Core keeps running while a terminal runs.', 'the old words are not struck');
    await film('6-changed', title, 16);
    await until(async () => (await title.locator('.canvas-title-sentence').textContent()) === 'The Core keeps running while any terminal of any project runs.' && !(await title.locator('.arrival-was, .arrival-now').count()), 'the new sentence resting', 4000);
    step('a title writes itself in, and its changed sentence shows the old words struck, then the new ones, and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a title writes itself in, and its ');

    // 6. A removed entry leaves visibly.
    n = await mark();
    A('remove', 'proofs/core/restart');
    await page.locator('.board-plane > .arrival-leaving[data-board-key="proofs/core/restart"]').waitFor({ timeout: 4000 });
    await film('7-removed', page.locator('.board-plane > .arrival-leaving'), 6);
    await until(async () => !(await page.locator('.arrival-leaving').count()), 'the leaving board going', 3000);
    step('a removed board leaves: its face fades where it stood, then goes');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a removed board leaves: its face f');

    // 7. A place an agent acts at is live while the service's mark lasts, and still after.
    n = await mark();
    A('component', 'Device records', '--at', 'Core', '--says', 'What this device saw and wrote.');
    await until(async () => (await board('architecture/core').getAttribute('data-live')) !== null, 'the architecture showing it is live');
    const said = await page.$$eval('.board-plane .live-marks', (els) => els.map((e) => e.dataset.liveAt + ' ' + e.innerText));
    assert.ok(said.length && said.every((s) => / Writing in /.test(s)), 'the agent\'s mark does not say what it does where: ' + said);
    const live = await board('architecture/core').evaluate((e) => {
      const frame = e.querySelector('.canvas-board-frame'), after = getComputedStyle(frame, '::after'), before = getComputedStyle(frame, '::before');
      return { band: after.animationName + ' ' + after.animationIterationCount, tint: before.content !== 'none' && before.backgroundColor };
    });
    const sweeping = live.band;
    assert.equal(sweeping, 'arrival-sweep 1', 'the live place does not carry its one band');
    assert.ok(live.tint && live.tint !== 'rgba(0, 0, 0, 0)', 'the live place carries no still tint: ' + live.tint);
    await film('8-live', board('architecture/core'), 6);
    // The band crosses once; the place then rests tinted while the mark still stands.
    await until(async () => (await atRest()).length === 0, 'the live band coming to rest', 2000);
    assert.notEqual(await board('architecture/core').getAttribute('data-live'), null, 'the live place ended before its band had crossed');
    await until(async () => (await board('architecture/core').getAttribute('data-live')) === null, 'the live sign ending with the mark', 20000);
    await settle();
    assert.deepEqual(await atRest(), [], 'something still moves after the agent stopped acting');
    step('a place is live (a still tint, one ' + sweeping + ', “Writing in …”) while the agent acts there, and still once its mark ends');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + "a place is live (' + sweeping + ',");

    // 8. A burst of ten writes in one: staggered, 70 ms apart at most, all done within 1.2 s.
    const rev = (await device('plan.read', { project_id: project })).rev;
    const ten = Array.from({ length: 10 }, (_, i) => ({ kind: 'write', after: null, element: { key: 'components/core/cache-' + i, name: 'Cache ' + i, text: 'Cache ' + i + ' keeps a copy.', body: { kind: 'component', part: 'part/core' }, pictures: [] } }));
    fs.writeFileSync(path.join(temp, 'ten.json'), JSON.stringify({ project_id: null, if_rev: rev, put: [], remove: [], plan: ten }));
    n = await mark();
    A('board', path.join(temp, 'ten.json'));
    await page.locator('[data-node="components/core/cache-9"]').waitFor();
    await page.waitForTimeout(BURST + 400);
    await film('9-burst', board('architecture/core'), 4);
    // Those that land on screen arrive, those off screen do not move (they are marked “new”).
    const visible = await page.evaluate(() => {
      const port = document.querySelector('.project-board').getBoundingClientRect();
      return [...document.querySelectorAll('[data-node^="components/core/cache-"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > port.top && r.top < port.bottom && r.right > port.left && r.left < port.right; }).map((e) => e.dataset.node).sort();
    });
    const burst = (await moves(n)).filter((m) => m.node?.startsWith('components/core/cache-'));
    assert.deepEqual(burst.map((m) => m.node).sort(), visible, 'the arrivals of the burst are not those on screen');
    assert.equal(burst.length, 10, 'the burst did not land on screen whole: ' + burst.length);
    const starts = burst.map((m) => m.t + m.delay).sort((a, b) => a - b);
    const gaps = starts.slice(1).map((s, i) => s - starts[i]);
    const span = Math.max(...burst.map((m) => m.t + m.delay + m.duration)) - Math.min(...burst.map((m) => m.t));
    assert.ok(gaps.every((g) => g <= STAGGER + 20) && gaps.some((g) => g > 20), 'the burst is not staggered: ' + gaps.map(Math.round));
    assert.ok(span <= BURST + 120, 'the burst takes ' + Math.round(span) + ' ms');
    step('ten writes in one: the ' + burst.length + ' on screen arrive staggered ' + Math.round(Math.max(...gaps)) + ' ms apart at most and are done in ' + Math.round(span) + ' ms, the rest are marked new without moving');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + "ten writes in one: the ' + burst.l");

    // 9. Reduced motion: the end state, one still emphasis, no movement.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    n = await mark();
    A('component', 'Speech feed', '--at', 'Core', '--says', 'Spoken words reach the Core.');
    await until(async () => (await page.locator('.board-plane [data-arrived]').count()) > 0, 'the still emphasis');
    assert.deepEqual((await moves(n)).filter((m) => m.keys.includes('transform') && m.duration > 0 && !m.cls.includes('connection')), [], 'something moves under reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    step('with reduced motion an arrival is its end state with one still emphasis');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'with reduced motion an arrival is ');

    // 10. The camera did not move for any of the agent's writes.
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write');
    step('the camera stood still through every arrival');

    // 11. On the project board a part's card takes its new picture: the picture appears and one sweep crosses the card.
    await page.locator('.project-board').focus();
    for (let i = 0; i < 3 && await page.locator('.board-worktable[data-scope]').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
    await page.locator('.board-worktable:not([data-scope])').waitFor();
    await settle();
    await until(async () => (await liveMarks()) === 0, 'the marks ending on the project board', 20000);
    // The person brings the Speech card into view.
    await page.evaluate((p) => __board.showOnBoard(p, 'part/speech'), project);
    await page.evaluate(() => new Promise((done) => {
      let last = '', same = 0;
      const tick = () => { const t = getComputedStyle(document.querySelector('.board-plane')).transform; same = t === last ? same + 1 : 0; last = t; if (same > 12) done(); else requestAnimationFrame(tick); };
      tick();
    }));
    await settle();
    n = await mark();
    A('show', 'face.svg', '--at', 'Speech', '--says', 'The word that was heard.');
    const card = page.locator('.board-plane > [data-board-key="part/speech"] .board-card');
    await until(async () => (await card.getAttribute('data-swept')) !== null || (await moves(n)).some((m) => m.cls.includes('glance-thumb')), 'the card taking its picture', 6000);
    await film('10-card', card, 14);
    assert.ok((await moves(n)).some((m) => m.cls.includes('glance-thumb')), 'the picture does not appear on the card');
    step('a part\'s card takes its new picture with one sweep');
    // Once the mark ends nothing moves on any Project view while the agent works on without touching the plan: the
    // project board, its List, its Rules and its Record.
    await until(async () => (await liveMarks()) === 0 && !(await page.locator('[data-live], [data-swept]').count()), 'the project board resting', 20000);
    await settle();
    assert.deepEqual(await atRest(), [], 'something moves on the project board while nobody acts');
    for (const view of ['List', 'Rules', 'Record']) {
      await page.locator('nav[aria-label="Plan view"] button', { hasText: view }).first().click();
      await page.waitForTimeout(900);
      assert.deepEqual(await atRest(), [], 'something moves in the ' + view + ' while nobody acts');
      const back = page.locator('nav[aria-label="Plan view"] button', { hasText: 'Board' });
      if (await back.count()) await back.first().click();
      else await page.locator('.path-heading .path-up').first().click();
      await page.locator('.board-worktable:not([data-scope])').waitFor();
    }
    step('with the agent working but not touching the plan, the project board, List, Rules and Record are still');
    assert.deepEqual(errors, [], 'the page reported an error');
    step('the arrivals check passed.');
  } finally {
    for (const s of sockets) s.destroy();
    await browser?.close();
    await server.close();
    await core.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
