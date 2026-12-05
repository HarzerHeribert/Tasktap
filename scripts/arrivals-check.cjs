// “Same page”, a whiteboard that reacts: what an agent writes shows as it happens, against a real service. A Align52
// service runs on a throwaway data folder; the person's task launches a fixture Claude Code session, and that session
// writes with the real `align52 project` command while the built window shows the part's canvas. For each kind of
// arrival the element passes through its arriving state and ends at rest: a new board settles in while its neighbours
// make room, a drawing builds itself (nodes, then lines drawn from their start), a tie draws from its giving end, a
// badge appears and its count ticks, a title writes itself in, a changed sentence shows its old words struck and then
// the new ones, a removed entry leaves, and on the project board a part's card takes its new picture.
// A burst of ten writes is staggered and done within the cap. A place an agent acts at is live while the service's
// mark lasts (“Craft”: the agent's work sign and its shimmering words at the place, and the light crossing the place's
// surface, every one on the window's one clock; never a ring or a tint) and still after. With nobody acting and nothing pressed no element of the Project view has a running
// animation. Reduced motion gives each arrival its end state with one still emphasis. The camera never moves for an
// agent's write. --webkit runs WebKit; --frames <dir> keeps each arrival as a series of frames.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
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
  const plan = path.join(root, '.align52/project');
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
  const root = path.join(temp, 'align52');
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
    const env = { PATH: process.env.PATH, ALIGN52_SOCKET: core.address, ALIGN52_TOKEN: launched.token, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
    const A = (...args) => {
      const out = spawnSync(core.exe, ['project', ...args], { cwd: root, env, encoding: 'utf8' });
      assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
      return out.stdout.trim();
    };
    const A_async = (...args) => new Promise((resolve, reject) => {
      const child = spawn(core.exe, ['project', ...args], { cwd: root, env });
      let out = '', err = '';
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) reject(new Error(args.join(' ') + ': ' + err));
        else resolve(out.trim());
      });
    });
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
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'align52', folder: root });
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
      query: '?project=' + project + '&tab=project', init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(project) + ');' + RECORD });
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
    /** The person zooms the board with the wheel to `z`, about its middle. */
    const zoomTo = async (z) => {
      const now = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.board-plane')).transform).a);
      await page.evaluate((deltaY) => {
        const port = document.querySelector('.project-board'), b = port.getBoundingClientRect();
        port.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, cancelable: true, bubbles: true }));
      }, -Math.log(z / now) / 0.009);
      await page.waitForTimeout(500);
      await settle();
    };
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
    /** Frames of an arrival around a place (locator or pre-measured box), every 70 ms. */
    const film = async (label, locator, count = 14) => {
      if (!frames) return;
      const box = locator && typeof locator.boundingBox === 'function' ? await locator.boundingBox().catch(() => null) : locator;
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
    /** Every running animation on a Project view, with what it moves and on which clock. */
    const works = () => page.evaluate(() => document.getAnimations().filter((a) => {
      const t = a.effect?.target;
      return a.playState === 'running' && t instanceof Element && t.closest('.project-page, .board-worktable');
    }).map((a) => {
      const t = a.effect.target, pseudo = a.effect.pseudoElement ?? '';
      const kind = t.matches('[data-work=sign]') ? 'sign' : t.matches('[data-work=shimmer]') ? 'crest' : t.matches('.craft-light[data-work=light]') && pseudo === '::before' ? 'light' : 'other';
      return { name: a.animationName ?? a.constructor.name, kind, start: a.startTime, pseudo,
        what: t.closest('.live-marks, .canvas-name-row > .mark-column') ? 'mark' : t.closest('[data-board-key]')?.dataset.boardKey ?? t.closest('td')?.dataset.column ?? t.closest('[data-group]')?.dataset.group ?? t.tagName };
    }));
    /** Exactly the motions of work move (signs, crests, lights), every one on the one clock. */
    const working = async (what) => {
      const list = await works();
      assert.deepEqual(list.filter((b) => b.kind === 'other'), [], what + ': something other than the motions of work moves');
      assert.ok(list.length > 0, what + ': nothing shows that work goes on');
      assert.deepEqual([...new Set(list.map((b) => b.start))], [0], what + ': the motions of work run on different clocks: ' + JSON.stringify(list));
      return list;
    };
    /** The lights of these places stand at the same point of their crossing at every moment (each light as far along
     *  its own surface), and that point changes: read three times a quarter of a crossing apart, every reading equal
     *  across the places, and the readings differ. */
    const inPhase = async (selectors, what) => {
      const read = () => page.evaluate((list) => list.map((s) => {
        const a = document.querySelector(s).getAnimations({ subtree: true }).find((x) => x.animationName === 'craft-cross');
        return a ? a.effect.getComputedTiming().progress.toFixed(3) : 'none';
      }), selectors);
      const quarter = await page.evaluate(() => Number(document.getAnimations().find((a) => a.animationName === 'craft-cross').effect.getComputedTiming().duration) / 4);
      assert.ok(quarter > 600, what + ': a crossing lasts ' + quarter * 4 + ' ms');
      const readings = [];
      for (let i = 0; i < 3; i++) { if (i) await page.waitForTimeout(quarter); readings.push(await read()); }
      for (const now of readings) assert.equal(new Set(now).size, 1, what + ' cross out of step: ' + now);
      assert.ok(new Set(readings.map((r) => r[0])).size > 1, what + ' do not cross: ' + readings.map((r) => r[0]).join(', '));
    };
    /** Frames of several boards at once, every 100 ms. */
    const filmBoth = async (label, keys, count) => {
      if (!frames) return;
      const boxes = (await Promise.all(keys.map((k) => board(k).boundingBox()))).filter(Boolean);
      const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - 40), y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 60);
      const clip = { x, y, width: Math.min(VIEW.width - x, Math.max(...boxes.map((b) => b.x + b.width)) + 40 - x), height: Math.min(VIEW.height - y, Math.max(...boxes.map((b) => b.y + b.height)) + 40 - y) };
      for (let i = 0; i < count; i++) {
        await page.screenshot({ path: path.join(frames, label + '-' + name + '-' + String(i).padStart(2, '0') + '.png'), clip });
        await page.waitForTimeout(100);
      }
    };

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
    await until(async () => (await atRest()).length === 0, 'the canvas still within the fade', 1400);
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
    // The drawing itself (the agent's sign and words of work on the board's name row run while its mark lingers).
    assert.equal(await board('states/core').locator('.canvas-board-frame').evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.getAnimations().length).length), 0, 'the drawing is not at rest');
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
    // Observe the transient struck-old -> arriving-new -> resting sentence transition from before the write is sent.
    const nextSentence = 'The Core keeps running while any terminal of any project runs.';
    const titleBox = frames ? await title.boundingBox() : null;
    await page.evaluate((expected) => {
      const el = document.querySelector('.board-plane > .canvas-title');
      const rec = (window.__titleChange = { was: null, sawNow: false, rested: false });
      const check = () => {
        const wasEl = el.querySelector('.arrival-was');
        if (wasEl && rec.was === null) rec.was = wasEl.textContent;
        if (el.querySelector('.arrival-now')) rec.sawNow = true;
        const sent = el.querySelector('.canvas-title-sentence');
        if (rec.was !== null && sent?.textContent === expected && !el.querySelector('.arrival-was, .arrival-now')) {
          rec.rested = true;
          obs.disconnect();
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(el, { childList: true, subtree: true, characterData: true });
    }, nextSentence);
    if (frames) await Promise.all([A_async('change', rule, '--says', nextSentence), film('6-changed', titleBox, 16)]);
    else A('change', rule, '--says', nextSentence);
    await page.waitForFunction(() => window.__titleChange?.rested === true, null, { timeout: 6000 });
    const titleChange = await page.evaluate(() => window.__titleChange);
    assert.equal(titleChange.was, 'The Core keeps running while a terminal runs.', 'the old words are not struck');
    assert.ok(titleChange.sawNow, 'the new words did not arrive after the old words were struck');
    assert.equal(await title.locator('.canvas-title-sentence').textContent(), nextSentence, 'the new sentence did not rest');
    assert.equal(await title.locator('.arrival-was, .arrival-now').count(), 0, 'the title arrival state lingered');
    step('a title writes itself in, and its changed sentence shows the old words struck, then the new ones, and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a title writes itself in, and its ');

    // 6. A removed entry leaves visibly: install the observer before the removal is sent, because the leaving face
    // lives only for --draw-leave (300 ms) before `leave.finished` removes it.
    n = await mark();
    const leaveBox = frames ? await board('proofs/core/restart').boundingBox() : null;
    await page.evaluate((key) => {
      const plane = document.querySelector('.board-plane');
      const existing = plane.querySelector(':scope > [data-board-key="' + key + '"]');
      const b0 = existing ? existing.getBoundingClientRect() : null;
      const rec = (window.__leaving = {
        key,
        before: b0 ? { left: b0.left, top: b0.top, width: b0.width, height: b0.height } : null,
        appeared: false,
        startAt: null,
        rect: null,
        went: false,
        endAt: null,
      });
      const obs = new MutationObserver((records) => {
        for (const r of records) {
          for (const added of r.addedNodes) {
            if (added instanceof HTMLElement && added.dataset.boardKey === key && added.classList.contains('arrival-leaving')) {
              rec.appeared = true;
              rec.startAt = performance.now();
              const b = added.getBoundingClientRect();
              rec.rect = { left: b.left, top: b.top, width: b.width, height: b.height };
            }
          }
          for (const gone of r.removedNodes) {
            if (gone instanceof HTMLElement && gone.dataset.boardKey === key && gone.classList.contains('arrival-leaving') && rec.appeared) {
              rec.went = true;
              rec.endAt = performance.now();
              obs.disconnect();
            }
          }
        }
      });
      obs.observe(plane, { childList: true });
    }, 'proofs/core/restart');
    if (frames) await Promise.all([A_async('remove', 'proofs/core/restart'), film('7-removed', leaveBox, 6)]);
    else A('remove', 'proofs/core/restart');
    await page.waitForFunction(() => window.__leaving?.went === true, null, { timeout: 6000 });
    const leaving = await page.evaluate(() => window.__leaving);
    const leaveMoves = (await moves(n)).filter((m) => m.board === 'proofs/core/restart' && m.cls.includes('arrival-leaving'));
    assert.ok(leaving.appeared && leaving.went, 'the removed board did not appear as leaving and then go: ' + JSON.stringify(leaving));
    assert.ok(leaving.before && leaving.rect &&
      Math.abs(leaving.rect.left - leaving.before.left) <= 1 &&
      Math.abs(leaving.rect.top - leaving.before.top) <= 1 &&
      Math.abs(leaving.rect.width - leaving.before.width) <= 1 &&
      Math.abs(leaving.rect.height - leaving.before.height) <= 1,
      'the leaving face did not fade where it stood: ' + JSON.stringify(leaving));
    assert.ok(leaving.endAt - leaving.startAt >= 200, 'the leaving face went before its fade duration: ' + JSON.stringify(leaving));
    assert.ok(leaveMoves.some((m) => m.keys.includes('opacity') && m.keys.includes('transform') && m.from.includes('"opacity":1') && m.duration === 300),
      'the leaving face did not run its 300 ms opacity/transform fade: ' + JSON.stringify(leaveMoves));
    assert.equal(await page.locator('.arrival-leaving').count(), 0, 'a leaving face stayed in the plane');
    assert.equal(await board('proofs/core/restart').count(), 0, 'the removed board stayed in the plane');
    step('a removed board leaves: its face fades where it stood, then goes');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'a removed board leaves: its face f');

    // 7. A place an agent acts at is live while the service's mark stands there: two boards at once, each with the
    // agent's work sign and its words over it and its light crossing its surface, all on one clock; when the mark ends
    // the signs, words and lights go and everything is still.
    await until(async () => !(await page.locator('.board-plane [data-live]').count()) && (await atRest()).length === 0, 'the earlier writes\' marks ending', 20000);
    const signal = await sessionCall(core.address, launched.token, sockets), signalling = sockets.at(-1);
    const both = ['architecture/core', 'states/core'];
    // Nothing on the two boards changes its size or its place as the work starts and ends, read on every frame: the board,
    // its surface, its mark, its name and its badges.
    await page.evaluate((keys) => {
      const read = () => keys.map((k) => { const b = document.querySelector('.board-plane > [data-board-key="' + k + '"]');
        return [b, b.querySelector('.canvas-board-frame'), ...b.querySelectorAll('.canvas-name-row > :is(.mark-column, strong, .canvas-badges)')]
          .map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2) / 2).join(','); }).join('|'); }).join('#');
      window.__still = { frames: new Set([read()]), on: true };
      const tick = () => { if (!window.__still.on) return; window.__still.frames.add(read()); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, both);
    await signal('project.signal', { folder: null, agent: null, places: both, word: 'writing', refusal: null });
    await until(async () => (await Promise.all(both.map((k) => board(k).getAttribute('data-live')))).every((v) => v !== null), 'two places showing they are live');
    // “Craft”, a board with its name: the writer's mark is the agent's work sign, and the words of work and their clock
    // stand at the right end of the board's own name row (the name says where), clear of the group's heading.
    const said = await page.$$eval('.board-plane .canvas-name-row > .live-marks', (els) => els.map((e) => e.dataset.liveAt + ' ' + e.innerText.replace(/\s+/g, ' ')));
    assert.ok(said.length === 2 && said.every((s) => / writes \d+:\d\d$/.test(s)), 'the agent\'s words do not say what it does, with its clock, on the board\'s name row: ' + said);
    assert.equal(await page.locator('.board-plane .canvas-name-row > .mark-column .craft-sign[data-sign=working]').count(), 2, 'the board\'s mark is not the agent\'s work sign');
    const rows = await page.$$eval('.board-plane .canvas-name-row:has(> .live-marks)', (els) => els.map((r) => {
      const words = r.querySelector(':scope > .live-marks').getBoundingClientRect(), row = r.getBoundingClientRect(), b = r.closest('[data-board-key]').getBoundingClientRect();
      const label = [...document.querySelectorAll('.board-plane > .canvas-group-label')].map((l) => l.getBoundingClientRect()).find((l) => Math.abs(l.left - b.left) < 1.5 && l.bottom <= row.top + 0.5);
      return { end: Math.abs(words.right - row.right) < 1, inRow: words.top >= row.top - 1 && words.bottom <= row.bottom + 1, clear: !label || label.bottom <= words.top };
    }));
    assert.deepEqual(rows, rows.map(() => ({ end: true, inRow: true, clear: true })), 'the words of work do not stand at the right end of the name row clear of the heading: ' + JSON.stringify(rows));
    const lights = await Promise.all(both.map((k) => board(k).locator(':scope > .board-card > .craft-light').evaluate((l) => { const a = getComputedStyle(l, '::before'); return l.dataset.work + ' ' + a.animationName + ' ' + a.animationIterationCount; })));
    assert.deepEqual(lights, ['light craft-cross infinite', 'light craft-cross infinite'], 'a live place\'s light does not cross it');
    assert.equal(await page.locator('.board-plane [data-live]').evaluateAll((els) => els.filter((e) => getComputedStyle(e, '::before').content !== 'none' && getComputedStyle(e, '::before').animationName !== 'none').length), 0, 'a live place still breathes');
    await film('8-live', page.locator('.board-plane > [data-board-key="architecture/core"], .board-plane > [data-board-key="states/core"]').first(), 2);
    await page.waitForTimeout(1000);
    const pulse = await working('two places an agent acts at');
    for (const k of both) assert.ok(pulse.some((b) => b.what === k && b.kind === 'light'), k + ': its light does not cross it');
    assert.ok(pulse.some((b) => b.what === 'mark' && b.kind === 'sign'), 'the agent\'s own mark does not light its parts in turn');
    assert.ok(pulse.some((b) => b.what === 'mark' && b.kind === 'crest'), 'the agent\'s words do not shimmer');
    await inPhase(both.map((k) => '.board-plane > [data-board-key="' + k + '"] > .board-card > .craft-light'), 'the two boards\' lights');
    await filmBoth('8-live-phase', both, 28);
    await working('the agent acting on');
    // The agent stops: the mark lingers three seconds, then the places rest together, at once.
    signalling.destroy();
    await until(async () => (await Promise.all(both.map((k) => board(k).getAttribute('data-live')))).every((v) => v === null), 'the live sign ending with the mark', 20000);
    await page.waitForTimeout(200);
    const still = await page.evaluate(() => { window.__still.on = false; return [...window.__still.frames]; });
    assert.equal(still.length, 1, 'a board, its surface, mark, name or badges changed size or place as the work started or ended: ' + still.join('\n'));
    await filmBoth('8-live-end', both, 6);
    await until(async () => (await atRest()).length === 0, 'everything still once the mark ended', 600);
    assert.equal(await page.locator('.board-plane .craft-light[data-work], .board-plane .live-marks').count(), 0, 'a light or a mark stays after the mark ended');
    await settle();
    assert.deepEqual(await atRest(), [], 'something still moves after the agent stopped acting');
    step('two places an agent acts at show its work sign and words (“' + said[0].replace(/^\S+ /, '') + '”) and their lights cross them, ' + pulse.length + ' motions on one clock and the lights in step; all still once the mark ends');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: two places live');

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

    // 9. Reduced motion: the end state, one still emphasis (--draw-still: 700 ms, observed from before the write), no movement.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    n = await mark();
    await page.evaluate(() => {
      const plane = document.querySelector('.board-plane');
      const rec = (window.__stillArrived = { count: 0 });
      const check = () => {
        const hit = plane.querySelectorAll('[data-arrived]').length;
        if (hit > 0) rec.count += hit;
      };
      const obs = new MutationObserver(check);
      obs.observe(plane, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-arrived'] });
      window.__stopStillArrived = () => { obs.disconnect(); return rec.count; };
    });
    A('component', 'Speech feed', '--at', 'Core', '--says', 'Spoken words reach the Core.');
    await page.locator('[data-node="components/core/speech-feed"]').waitFor();
    await page.waitForFunction(() => window.__stillArrived?.count > 0, null, { timeout: 6000 });
    const stillEmphasis = await page.evaluate(() => window.__stopStillArrived());
    assert.ok(stillEmphasis > 0, 'reduced motion arrival showed no still emphasis');
    assert.deepEqual((await moves(n)).filter((m) => m.keys.includes('transform') && m.duration > 0 && !m.cls.includes('connection')), [], 'something moves under reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    step('with reduced motion an arrival is its end state with one still emphasis');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: ' + 'with reduced motion an arrival is ');

    // 10. The camera did not move for any of the agent's writes.
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write');
    step('the camera stood still through every arrival');

    // 11. On the project board a part's card takes its new picture: the picture appears inside the foot.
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
    await until(async () => (await moves(n)).some((m) => m.cls.includes('glance-thumb')), 'the card taking its picture', 6000);
    await film('10-card', card, 14);
    assert.ok((await moves(n)).some((m) => m.cls.includes('glance-thumb')), 'the picture does not appear on the card');
    assert.equal(await card.evaluate(e => getComputedStyle(e.querySelector('.craft-light'), '::before').animationName),
      await card.getAttribute('data-live') === null ? 'none' : 'craft-cross', 'a picture arrival starts a light unrelated to work');
    step('a part\'s card takes its new picture without starting a separate light');
    // Once the mark ends nothing moves on any Project view while the agent works on without touching the plan: the
    // project board, its List, its Rules and its Record.
    await until(async () => (await liveMarks()) === 0 && !(await page.locator('[data-live]').count()), 'the project board resting', 20000);
    await until(async () => (await atRest()).length === 0, 'the project board still', 1400);
    await settle();
    assert.deepEqual(await atRest(), [], 'something moves on the project board while nobody acts');
    const readListRows = () => page.locator('tr.outline-row').evaluateAll(rows => Object.fromEntries(rows.map(row => {
      const button = row.querySelector('[data-outline=part]'), facts = row.querySelector('.holds').getBoundingClientRect();
      return [button.dataset.key, { height: row.offsetHeight, left: facts.left }];
    })));
    let restingRows;
    for (const view of ['List', 'Rules', 'Record']) {
      await require('./part-list.cjs').chooseView(page, view);
      await page.waitForTimeout(900);
      if (view === 'List') restingRows = await readListRows();
      assert.deepEqual(await atRest(), [], 'something moves in the ' + view + ' while nobody acts');
      await require('./part-list.cjs').chooseView(page, 'Board');
      await page.locator('.board-worktable:not([data-scope])').waitFor();
    }
    step('with the agent working but not touching the plan, the project board, List, Rules and Record are still');

    // 12. The part an agent acts in is live on the project board (its card's light crosses it, the agent's work sign
    // in its tile and the words of its work with the clock in its head), in the List's table (the work sign and its verb after the part's name, the row keeping its
    // height) and in the Rules (the same after the group's count), and rests when the mark ends; at the far zoom level
    // and with reduced motion nothing moves.
    const there = await sessionCall(core.address, launched.token, sockets), thereSocket = sockets.at(-1);
    await page.evaluate((p) => __board.showOnBoard(p, 'part/core'), project);
    await page.waitForTimeout(900);
    await settle();
    await until(async () => (await atRest()).length === 0, 'the Core card resting after the person\'s travel to it', 8000);
    await there('project.signal', { folder: null, agent: null, places: ['Core'], word: 'writing', refusal: null });
    const coreCard = page.locator('.board-plane > [data-board-key="part/core"] > .board-card');
    await until(async () => (await coreCard.getAttribute('data-live')) !== null, 'the Core card showing it is live');
    await page.waitForTimeout(1000);
    const onCard = await working('the project board');
    for (const kind of ['light', 'sign', 'crest']) assert.ok(onCard.some((b) => b.what === 'part/core' && b.kind === kind), 'the Core card does not show its work by its ' + kind);
    assert.equal(await coreCard.locator('.craft-tile .craft-sign[data-sign=working]').count(), 1, 'the Core card\'s tile is not the agent\'s work sign');
    assert.match(await coreCard.locator('.glance-work').evaluate((e) => e.querySelector('.craft-shimmer').firstChild.textContent + ' ' + e.querySelector('.craft-clock').textContent), / writes \d+:\d\d$/, 'the Core card does not say what the agent does, with its clock');
    assert.equal(await page.locator('.board-plane > .board-live .live-marks[data-live-at="board:part/core"]').count(), 0, 'the words of work stand over the Core card');
    await filmBoth('12-card', ['part/core'], 14);
    await zoomTo(0.12);
    assert.equal(await page.locator('.project-board').getAttribute('data-detail'), 'far');
    assert.notEqual(await coreCard.getAttribute('data-live'), null);
    assert.deepEqual((await works()).filter((b) => b.what === 'part/core' || b.what === 'mark'), [], 'the Core card moves at the far zoom level');
    await zoomTo(1);
    const views = {};
    for (const view of ['List', 'Rules']) {
      await require('./part-list.cjs').chooseView(page, view);
      await page.waitForTimeout(1200);
      // “Craft”: in the List the agent's work sign, its words and the clock stand under the part's name; in the Rules
      // the sign and its verb after the group's count.
      const at = view === 'List' ? page.locator('tr.outline-row[data-live] td[data-column=Part]') : page.locator('.rule-group[data-group="part/core"] > header[data-live]');
      const sign = at.locator(view === 'List' ? '.list-at-work' : '.live-sign');
      assert.equal(await sign.count(), 1, 'the ' + view + ' does not show the agent at work at the Core');
      assert.equal(await sign.locator('.craft-sign[data-sign=working]').count(), 1);
      assert.equal(await sign.locator('.craft-shimmer').textContent(), view === 'List' ? 'Claude Code writes here' : 'writes');
      if (view === 'List') assert.match(await sign.locator('.craft-clock').textContent(), /^\d+:\d\d$/, 'the List shows no clock under the Core');
      const list = await working('the ' + view);
      views[view] = list.length;
      assert.ok(list.some((b) => b.kind === 'sign') && list.some((b) => b.kind === 'crest'), 'the ' + view + ': the sign or the word does not move');
      if (view === 'List') {
        // The work line stands under the name: the Core's row grows by it alone, every other row keeps its height, and
        // the Core's other cells stay on its name's line, in their columns.
        const rows = await readListRows();
        const { 'part/core': active, ...others } = rows;
        const { 'part/core': resting, ...unchanged } = restingRows;
        assert.deepEqual(others, unchanged, 'Working in Core moved another row');
        assert.equal(active.left, resting.left, 'The Holds column moved');
        const geometry = await at.evaluate(cell => ({
          name: cell.querySelector('.outline-name').getBoundingClientRect().top,
          facts: cell.nextElementSibling.getBoundingClientRect().top,
          work: cell.querySelector('.list-at-work').getBoundingClientRect().bottom,
          bottom: cell.parentElement.getBoundingClientRect().bottom,
        }));
        assert.ok(active.height >= resting.height && geometry.work <= geometry.bottom);
        assert.ok(Math.abs(geometry.name - geometry.facts) <= 1, 'The live row facts left the name line');
      }
      await require('./part-list.cjs').chooseView(page, 'Board');
      await page.locator('.board-worktable:not([data-scope])').waitFor();
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    assert.deepEqual(await works(), [], 'a live place moves under reduced motion');
    assert.equal(await coreCard.locator('.craft-tile .craft-sign[data-sign=working]').count(), 1, 'the work sign is gone under reduced motion');
    assert.equal(await page.locator('.board-plane :is(.live-marks, .canvas-name-row > .mark-column, .part-card .craft-tile) .craft-sign').count() > 0, true, 'the work sign is gone under reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    thereSocket.destroy();
    await until(async () => (await coreCard.getAttribute('data-live')) === null, 'the Core card resting with the mark', 20000);
    await until(async () => (await atRest()).length === 0, 'the project board still', 1400);
    step('the part an agent acts in is live on the project board, in the List (' + views.List + ' motions) and in the Rules on one clock, stands still at the far zoom level and under reduced motion, and rests when the mark ends');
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
