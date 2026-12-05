// “Same page”, a whiteboard that reacts: what an agent writes shows as it happens, against a real service. An Align52
// service runs on a throwaway data folder; the person's task launches a fixture Claude Code session, and that session
// writes with the real `align52 project` command while the built window shows the part's canvas. For each kind of
// arrival the element passes through its arriving state and ends at rest: a new board settles in while its neighbours
// make room, a drawing builds itself (nodes, then lines drawn from their start), a tie draws from its giving end, a
// badge appears and its count ticks, a title writes itself in, a changed sentence shows its old words struck and then
// the new ones, a removed entry leaves, and on the project board a part's card takes its new picture.
// A burst of ten writes is staggered and done within the cap. A place an agent acts at is live while the service's
// mark lasts (“Craft”: the agent's work sign and its shimmering words at the place, and the light crossing the place's
// surface, every one on the window's one clock; never a ring or a tint) and still after. With nobody acting and nothing
// pressed no element of the Project view has a running animation. Reduced motion gives each arrival its end state with
// one still emphasis. The camera never moves for an agent's write.
// --webkit runs WebKit; --frames <dir> keeps each arrival as a series of frames (manual visual inspection only).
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
const {
  durations,
  recordTiming,
  nextFrames,
  driveAnimationPhase,
  waitFinite,
  waitAtRest,
  waitState,
  waitGone,
  waitPlaneSettled,
  observeTravel,
} = require('./certain.cjs');

const name = engine.name();
const at = process.argv.indexOf('--frames');
const frames = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (frames) fs.mkdirSync(frames, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
// Tall enough that the architecture's ten new components all land on screen at reading size.
const VIEW = { width: 1440, height: 1600 };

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
  const listeners = window.__moveListeners = new Set();
  const original = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    const keys = Array.isArray(frames) ? frames.flatMap((f) => Object.keys(f)) : Object.keys(frames || {});
    const el = this, board = el.closest && el.closest('[data-board-key]');
    const entry = { t: performance.now(), tag: el.tagName, cls: String(el.getAttribute && el.getAttribute('class') || ''), node: el.dataset && el.dataset.node,
      board: board && board.dataset.boardKey, inDraw: !!(el.closest && el.closest('.arrival-draw')), keys: [...new Set(keys)],
      delay: typeof options === 'object' ? options.delay || 0 : 0, duration: typeof options === 'object' ? options.duration : options,
      from: JSON.stringify(Array.isArray(frames) ? frames[0] : null) };
    list.push(entry);
    for (const fn of listeners) try { fn(entry); } catch {}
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
    page.setDefaultTimeout(0);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 0 });
    await page.locator('.project-board').waitFor();

    // Read every timing from the product's CSS tokens: zero timing numbers live in this check.
    const T = await durations(page, [
      '--draw-stagger', '--draw-burst', '--draw-settle', '--draw-appear', '--draw-stroke-in',
      '--draw-tick', '--draw-leave', '--draw-still', '--draw-word-in', '--draw-word-step',
      '--draw-word-cap', '--draw-title-strike', '--draw-title-now', '--craft-cross', '--t-card',
    ]);

    const camera = () => page.evaluate(() => {
      const plane = document.querySelector('.board-plane'), caption = document.querySelector('.board-plane .canvas-caption') ?? plane;
      const r = caption.getBoundingClientRect();
      return new DOMMatrix(getComputedStyle(plane).transform).a.toFixed(3) + ' ' + Math.round(r.left) + ',' + Math.round(r.top);
    });
    /** The person zooms the board with the wheel to `z`, about its middle (synchronous transform update). */
    const zoomTo = async (z) => {
      const now = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.board-plane')).transform).a);
      await page.evaluate((deltaY) => {
        const port = document.querySelector('.project-board'), b = port.getBoundingClientRect();
        port.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, cancelable: true, bubbles: true }));
      }, -Math.log(z / now) / 0.009);
      await nextFrames(page, 2);
      await waitPlaneSettled(page);
    };
    const moves = (from) => page.evaluate((n) => window.__moves.slice(n), from);
    const mark = () => page.evaluate(() => window.__moves.length);
    const settle = () => waitPlaneSettled(page);
    /** Manual frame-capture helper (only runs when `--frames <dir>` is explicitly passed; never in CI). */
    const film = async (label, locator, count = 14) => {
      if (!frames) return;
      const box = locator && typeof locator.boundingBox === 'function' ? await locator.boundingBox().catch(() => null) : locator;
      const clip = box ? { x: Math.max(0, box.x - 40), y: Math.max(0, box.y - 60), width: Math.min(VIEW.width - Math.max(0, box.x - 40), box.width + 80), height: Math.min(VIEW.height - Math.max(0, box.y - 60), box.height + 120) } : undefined;
      for (let i = 0; i < count; i++) {
        await page.screenshot({ path: path.join(frames, label + '-' + name + '-' + String(i).padStart(2, '0') + '.png'), clip });
        await page.waitForTimeout(70);
      }
    };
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

    const atRest = () => waitAtRest(page);
    const waitLiveCleared = async () => {
      await waitGone(page, '.board-plane .live-marks, .board-plane [data-live]');
      await waitFinite(page, '.project-page, .board-worktable');
    };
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
    /** Wait for any transient finite animations to finish and craft animations to start and align on clock 0. */
    const waitWorkReady = async () => {
      await waitFinite(page, '.project-page, .board-worktable');
      await page.waitForFunction(() => {
        const anims = document.getAnimations().filter((a) => {
          const t = a.effect?.target;
          return a.playState === 'running' && t instanceof Element && t.closest('.project-page, .board-worktable');
        });
        return anims.length > 0 && anims.every((a) => a.startTime === 0);
      }, null, { timeout: 0 });
    };
    /** Exactly the motions of work move (signs, crests, lights), every one on the one clock. */
    const working = async (what) => {
      const list = await works();
      assert.deepEqual(list.filter((b) => b.kind === 'other'), [], what + ': something other than the motions of work moves: ' + JSON.stringify(list));
      assert.ok(list.length > 0, what + ': nothing shows that work goes on');
      assert.deepEqual([...new Set(list.map((b) => b.start))], [0], what + ': the motions of work run on different clocks: ' + JSON.stringify(list));
      return list;
    };
    /** Driven-time phase check on `craft-cross`: exact declared duration (--craft-cross), shared startTime 0,
     *  identical progress across places at [0, 0.25, 0.5], and changing progress across those points. */
    const inPhase = async (selectors, what) => {
      const res = await driveAnimationPhase(page, selectors, 'craft-cross', [0, 0.25, 0.5]);
      assert.ok(res.ok, what + ': missing craft-cross animation on ' + JSON.stringify(res.missing));
      assert.equal(res.dur, T['--craft-cross'], what + ': crossing duration does not match --craft-cross: ' + res.dur);
      assert.deepEqual([...new Set(res.startTimes)], [0], what + ': lights do not share startTime 0: ' + JSON.stringify(res.startTimes));
      for (const now of res.readings) assert.equal(new Set(now).size, 1, what + ' cross out of step: ' + now);
      assert.ok(new Set(res.readings.map((r) => r[0])).size > 1, what + ' do not cross: ' + res.readings.map((r) => r[0]).join(', '));
    };

    /** Observe an element's `data-arrival-state` (`absent/idle -> arriving -> settled`) across `act()`, by MutationObserver. */
    const observeElementArrival = async (selector, act, { movement, declaredMs, formula }) => {
      const setup = page.evaluate((sel) => new Promise((resolve) => {
        const t0 = performance.now();
        const states = [];
        const note = (s) => { if (!states.length || states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
        const init = document.querySelector(sel);
        note(init ? (init.getAttribute('data-arrival-state') || 'present') : 'absent');
        let sawArriving = false;
        let startAt = 0;
        const check = () => {
          const el = document.querySelector(sel);
          if (!el) return;
          const st = el.getAttribute('data-arrival-state');
          if (st === 'arriving' && !sawArriving) {
            sawArriving = true;
            startAt = performance.now();
            note('arriving');
          } else if (st === 'settled' && sawArriving) {
            note('settled');
            obs.disconnect();
            const endAt = performance.now();
            requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - startAt })));
          }
        };
        const obs = new MutationObserver(check);
        obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-arrival-state'] });
      }), selector);
      await act();
      const res = await setup;
      if (movement) recordTiming({ check: 'arrivals', engine: name, movement, states: res.states, measuredMs: res.measuredMs, declaredMs, formula });
      return res;
    };

    // The project board; then the Core's canvas, opened as a person does.
    await settle();
    await observeTravel(page, () => page.evaluate((p) => __board.showOnBoard(p, 'part/core'), project),
      { check: 'arrivals', engine: name, movement: 'show Core on project board' });
    await settle();
    await page.locator('.board-plane > [data-board-key="part/core"] .board-card').first().dblclick();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await settle();
    // The marks of the writes before the window opened run out; then the canvas is still.
    await waitLiveCleared();
    await settle();
    assert.deepEqual(await atRest(), [], 'something moves on the canvas while nobody acts');
    const view = await camera();
    step('with nobody acting and nothing pressed the canvas is still: no running animation');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: opening');

    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');

    // 1. A new board settles into its group, and its neighbours make room smoothly.
    let n = await mark();
    const boardRes = await observeElementArrival('.board-plane > [data-board-key="proofs/core/restart"]', async () => {
      if (frames) await Promise.all([A_async('proof', 'Restart', '--at', 'Core', '--run', 'cargo test restart', '--says', 'The Core restarts after an update.'), board('proofs/core/restart').waitFor().then(() => film('1-board', board('proofs/core/restart')))]);
      else A('proof', 'Restart', '--at', 'Core', '--run', 'cargo test restart', '--says', 'The Core restarts after an update.');
    }, { movement: 'new board settles in', declaredMs: T['--draw-settle'], formula: '--draw-settle' });
    assert.deepEqual(boardRes.states.map((s) => s.state), ['absent', 'arriving', 'settled'], 'new board state sequence');
    const settles = (await moves(n)).filter((m) => m.board === 'proofs/core/restart' && m.keys.includes('opacity'));
    assert.ok(settles.some((m) => m.from.includes('"opacity":0') && m.duration === T['--draw-settle']), 'new board did not settle with --draw-settle: ' + JSON.stringify(settles));
    assert.ok(settles.every((m) => m.keys.every((k) => ['opacity', 'transform', 'offset', 'easing', 'composite'].includes(k))), 'an arrival moves more than transform and opacity');
    assert.deepEqual(await board('proofs/core/restart').evaluate((e) => [e.getAnimations().length, getComputedStyle(e).opacity, getComputedStyle(e).transform]), [0, '1', 'none'], 'the board is not at rest');
    step('a new board settles into its group (' + settles.length + ' arrival) and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: new board');

    // 2. A drawing builds itself: a new state appears, then its transition draws from its start.
    n = await mark();
    const drawSetup = page.evaluate((fromIdx) => new Promise((resolve) => {
      const t0 = performance.now();
      const states = [{ state: 'absent', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      let sawNode = false, sawLine = false, startAt = 0;
      const check = () => {
        const slice = window.__moves.slice(fromIdx);
        if (!sawNode && slice.some((m) => m.node === 'states/core/updating' && m.from.includes('"opacity":0'))) {
          sawNode = true;
          if (!startAt) startAt = performance.now();
          note('node-arriving');
        }
        if (!sawLine && slice.some((m) => m.inDraw)) {
          sawLine = true;
          if (!startAt) startAt = performance.now();
          note('line-drawing');
        }
        if (sawNode && sawLine) {
          const plane = document.querySelector('.board-plane');
          const stillDraw = document.querySelectorAll('.board-plane > [data-board-key="states/core"] .arrival-draw').length;
          const frame = document.querySelector('.board-plane > [data-board-key="states/core"] .canvas-board-frame');
          const running = frame ? [...frame.querySelectorAll('*')].filter((x) => x.getAnimations().some((a) => a.playState === 'running')).length : 1;
          if (stillDraw === 0 && running === 0 && plane?.dataset.arrivalsState !== 'arriving') {
            note('settled');
            obs.disconnect();
            window.__moveListeners.delete(check);
            const endAt = performance.now();
            requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - startAt })));
          }
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-arrivals-state', 'data-arrival-state'] });
      window.__moveListeners.add(check);
    }), n);
    A('state', 'Updating', '--at', 'Core', '--says', 'A new version is put in place.');
    A('join', 'Running', 'Updating', '--as', 'leads-to', '--says', 'an update arrives');
    if (frames) await film('2-drawing', board('states/core'));
    const drawRes = await drawSetup;
    const drawn = await moves(n);
    const node = drawn.find((m) => m.node === 'states/core/updating'), line = drawn.filter((m) => m.inDraw);
    assert.ok(node && node.duration === T['--draw-appear'], 'the new state did not appear with --draw-appear: ' + JSON.stringify(node));
    assert.ok(line.length > 1 && line.every((m) => m.keys.join() === 'transform'), 'the line does not draw in pieces that grow from their start');
    assert.ok(line[0].delay <= line.at(-1).delay, 'the line does not draw from its start to its end');
    const lineDeclared = Math.max(...line.map((m) => m.delay + m.duration)) - Math.min(...line.map((m) => m.delay));
    assert.ok(Math.abs(lineDeclared - T['--draw-stroke-in']) <= 2, 'line stroke declared duration mismatch: ' + lineDeclared + ' vs ' + T['--draw-stroke-in']);
    assert.equal(await board('states/core').locator('.arrival-draw').count(), 0, 'the drawing pieces stay');
    assert.equal(await board('states/core').locator('.canvas-board-frame').evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.getAnimations().length).length), 0, 'the drawing is not at rest');
    const lineStartOffset = Math.max(0, Math.min(...line.map((m) => m.t + m.delay)) - (node.t + node.delay));
    const drawDeclared = Math.max(T['--draw-appear'], lineStartOffset + T['--draw-stroke-in']);
    recordTiming({ check: 'arrivals', engine: name, movement: 'state + transition draw', states: drawRes.states, measuredMs: drawRes.measuredMs, declaredMs: drawDeclared, formula: 'max(--draw-appear, gap + --draw-stroke-in)' });
    step('a drawing builds itself: the state appears (' + node.node + '), then its transition draws in ' + line.length + ' pieces from its start, and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: drawing');

    // 3. A tie draws from the giving end to the receiving end.
    n = await mark();
    const tieSetup = page.evaluate((fromIdx) => new Promise((resolve) => {
      const t0 = performance.now();
      const states = [{ state: 'absent', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      let sawTie = false, startAt = 0;
      const check = () => {
        const slice = window.__moves.slice(fromIdx);
        if (!sawTie && slice.some((m) => m.inDraw && !m.board)) {
          sawTie = true;
          startAt = performance.now();
          note('drawing');
        }
        if (sawTie) {
          const left = document.querySelectorAll('.board-wires .arrival-draw').length;
          const plane = document.querySelector('.board-plane');
          if (left === 0 && plane?.dataset.arrivalsState !== 'arriving') {
            note('settled');
            obs.disconnect();
            window.__moveListeners.delete(check);
            const endAt = performance.now();
            requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - startAt })));
          }
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-arrivals-state', 'data-arrival-state'] });
      window.__moveListeners.add(check);
    }), n);
    A('join', 'proofs/core/restart', 'states/core', '--as', 'refers-to', '--says', 'proves');
    if (frames) await film('3-tie', page.locator('.board-wires [data-edge]').last());
    const tieRes = await tieSetup;
    const tie = (await moves(n)).filter((m) => m.inDraw && !m.board);
    const ends = await page.locator('.board-wires [data-edge] > .wire').last().evaluate((p) => { const a = p.getPointAtLength(0); return { x: a.x, y: a.y }; });
    assert.ok(tie.length > 1, 'the tie does not draw itself');
    assert.equal(await page.locator('.board-wires .arrival-draw').count(), 0, 'the tie\'s pieces stay');
    recordTiming({ check: 'arrivals', engine: name, movement: 'tie draws itself', states: tieRes.states, measuredMs: tieRes.measuredMs, declaredMs: T['--draw-stroke-in'], formula: '--draw-stroke-in' });
    step('a tie draws from its giving end (' + Math.round(ends.x) + ', ' + Math.round(ends.y) + ') in ' + tie.length + ' pieces and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: tie');

    // 4. A rule arrives on its badge: the count ticks with one short emphasis.
    const countSel = '.board-plane > [data-board-key="states/core"] .canvas-badge[data-kind=decision]';
    const before = Number(await page.locator(countSel + ' .canvas-badge-count').textContent());
    n = await mark();
    const badgeRes = await observeElementArrival(countSel, async () => {
      A('decide', '--at', 'Updating', 'An update never interrupts a running terminal.', '--because', 'proofs/core/restart');
      if (frames) await film('4-badge', board('states/core').locator('.canvas-badge').first(), 8);
    }, { movement: 'badge count ticks', declaredMs: T['--draw-tick'], formula: '--draw-tick' });
    assert.equal(Number(await page.locator(countSel + ' .canvas-badge-count').textContent()), before + 1, 'the badge did not count the new rule');
    const ticks = (await moves(n)).filter((m) => m.cls === 'canvas-badge-count');
    assert.ok(ticks.some((m) => m.duration === T['--draw-tick']), 'the count did not tick with --draw-tick: ' + JSON.stringify(ticks));
    assert.deepEqual(badgeRes.states.slice(-2).map((s) => s.state), ['arriving', 'settled'], 'badge state sequence');
    step('a rule arrives on its badge: ' + before + ' becomes ' + (before + 1) + ' with a tick');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: badge');

    // 5. A sentence placed as a title writes itself in; its changed sentence shows the old words struck, then the new.
    n = await mark();
    const title = page.locator('.board-plane > .canvas-title');
    const titleRes = await observeElementArrival('.board-plane > .canvas-title', async () => {
      A('change', rule, '--as', 'title');
      if (frames) { await title.waitFor(); await film('5-title', title, 10); }
    }, { movement: null });
    const titleMoves = (await moves(n)).filter((m) => m.board?.startsWith('decided/') && m.tag === 'SPAN');
    assert.ok(titleMoves.length > 1, 'the title did not write itself in word by word');
    assert.ok(titleMoves.every((m) => m.duration === T['--draw-word-in']), 'title words did not use --draw-word-in');
    const expectedTitleTotal = Math.min((titleMoves.length - 1) * T['--draw-word-step'], T['--draw-word-cap']) + T['--draw-word-in'];
    recordTiming({ check: 'arrivals', engine: name, movement: 'title writes itself in', states: titleRes.states, measuredMs: titleRes.measuredMs, declaredMs: expectedTitleTotal, formula: `min(${titleMoves.length - 1}*--draw-word-step, --draw-word-cap) + --draw-word-in` });

    // Observe the transient struck-old -> arriving-new -> resting sentence transition from before the write is sent.
    const nextSentence = 'The Core keeps running while any terminal of any project runs.';
    const titleBox = frames ? await title.boundingBox() : null;
    const titleChangeSetup = page.evaluate((expected) => new Promise((resolve) => {
      const el = document.querySelector('.board-plane > .canvas-title');
      const t0 = performance.now();
      const states = [{ state: 'initial', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      let was = null, sawNow = false, startAt = 0;
      const check = () => {
        const wasEl = el.querySelector('[data-title-state="was"], .arrival-was');
        if (wasEl && was === null) { was = wasEl.textContent; startAt = performance.now(); note('was'); }
        if (el.querySelector('[data-title-state="now"], .arrival-now')) { sawNow = true; note('now'); }
        const sent = el.querySelector('.canvas-title-sentence');
        if (was !== null && sent?.textContent === expected && !el.querySelector('.arrival-was, .arrival-now')) {
          note('settled');
          obs.disconnect();
          const endAt = performance.now();
          resolve({ was, sawNow, states, measuredMs: endAt - startAt });
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-title-state'] });
    }), nextSentence);
    if (frames) await Promise.all([A_async('change', rule, '--says', nextSentence), film('6-changed', titleBox, 16)]);
    else A('change', rule, '--says', nextSentence);
    const titleChange = await titleChangeSetup;
    assert.equal(titleChange.was, 'The Core keeps running while a terminal runs.', 'the old words are not struck');
    assert.ok(titleChange.sawNow, 'the new words did not arrive after the old words were struck');
    assert.deepEqual(titleChange.states.map((s) => s.state), ['initial', 'was', 'now', 'settled'], 'title change state sequence');
    assert.equal(await title.locator('.canvas-title-sentence').textContent(), nextSentence, 'the new sentence did not rest');
    assert.equal(await title.locator('.arrival-was, .arrival-now').count(), 0, 'the title arrival state lingered');
    recordTiming({ check: 'arrivals', engine: name, movement: 'changed title strike + now', states: titleChange.states, measuredMs: titleChange.measuredMs, declaredMs: T['--draw-title-strike'] + T['--draw-title-now'], formula: '--draw-title-strike + --draw-title-now' });
    step('a title writes itself in, and its changed sentence shows the old words struck, then the new ones, and rests');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: title');

    // 6. A removed entry leaves visibly: present -> leaving -> gone, duration === --draw-leave.
    n = await mark();
    const leaveBox = frames ? await board('proofs/core/restart').boundingBox() : null;
    const leaveSetup = page.evaluate((key) => new Promise((resolve) => {
      const plane = document.querySelector('.board-plane');
      const existing = plane.querySelector(':scope > [data-board-key="' + key + '"]');
      const b0 = existing ? existing.getBoundingClientRect() : null;
      const t0 = performance.now();
      const states = [{ state: 'present', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      const rec = {
        key,
        before: b0 ? { left: b0.left, top: b0.top, width: b0.width, height: b0.height } : null,
        appeared: false,
        startAt: null,
        rect: null,
        went: false,
        endAt: null,
        leaveState: null,
        states,
      };
      const obs = new MutationObserver((records) => {
        for (const r of records) {
          for (const added of r.addedNodes) {
            if (added instanceof HTMLElement && added.dataset.boardKey === key && added.classList.contains('arrival-leaving')) {
              rec.appeared = true;
              rec.startAt = performance.now();
              rec.leaveState = added.getAttribute('data-arrival-state');
              note('leaving');
              const b = added.getBoundingClientRect();
              rec.rect = { left: b.left, top: b.top, width: b.width, height: b.height };
            }
          }
          for (const gone of r.removedNodes) {
            if (gone instanceof HTMLElement && gone.dataset.boardKey === key && gone.classList.contains('arrival-leaving') && rec.appeared) {
              rec.went = true;
              rec.endAt = performance.now();
              note('gone');
              obs.disconnect();
              resolve(rec);
            }
          }
        }
      });
      obs.observe(plane, { childList: true });
    }), 'proofs/core/restart');
    if (frames) await Promise.all([A_async('remove', 'proofs/core/restart'), film('7-removed', leaveBox, 6)]);
    else A('remove', 'proofs/core/restart');
    const leaving = await leaveSetup;
    const leaveMoves = (await moves(n)).filter((m) => m.board === 'proofs/core/restart' && m.cls.includes('arrival-leaving'));
    assert.ok(leaving.appeared && leaving.went, 'the removed board did not appear as leaving and then go: ' + JSON.stringify(leaving));
    assert.deepEqual(leaving.states.map((s) => s.state), ['present', 'leaving', 'gone'], 'leaving state sequence');
    assert.ok(leaving.before && leaving.rect &&
      Math.abs(leaving.rect.left - leaving.before.left) <= 1 &&
      Math.abs(leaving.rect.top - leaving.before.top) <= 1 &&
      Math.abs(leaving.rect.width - leaving.before.width) <= 1 &&
      Math.abs(leaving.rect.height - leaving.before.height) <= 1,
      'the leaving face did not fade where it stood: ' + JSON.stringify(leaving));
    assert.ok(leaveMoves.some((m) => m.keys.includes('opacity') && m.keys.includes('transform') && m.from.includes('"opacity":1') && m.duration === T['--draw-leave']),
      'the leaving face did not run its --draw-leave opacity/transform fade: ' + JSON.stringify(leaveMoves));
    assert.equal(await page.locator('.arrival-leaving').count(), 0, 'a leaving face stayed in the plane');
    assert.equal(await board('proofs/core/restart').count(), 0, 'the removed board stayed in the plane');
    recordTiming({ check: 'arrivals', engine: name, movement: 'removed board leaves', states: leaving.states, measuredMs: leaving.endAt - leaving.startAt, declaredMs: T['--draw-leave'], formula: '--draw-leave' });
    step('a removed board leaves: its face fades where it stood, then goes');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: removed board');

    // 7. A place an agent acts at is live while the service's mark stands there: two boards at once, each with the
    // agent's work sign and its words over it and its light crossing its surface, all on one clock; when the mark ends
    // the signs, words and lights go and everything is still.
    await waitLiveCleared();
    assert.deepEqual(await atRest(), [], 'earlier marks left animations running');
    const signal = await sessionCall(core.address, launched.token, sockets), signalling = sockets.at(-1);
    const both = ['architecture/core', 'states/core'];
    // Nothing on the two boards changes its size or place as work starts and ends: observed by ResizeObserver +
    // MutationObserver + explicit before/live/rested geometry snapshots (no RAF polling loop).
    await page.evaluate((keys) => {
      const elements = () => keys.flatMap((k) => {
        const b = document.querySelector('.board-plane > [data-board-key="' + k + '"]');
        return [b, b.querySelector('.canvas-board-frame'), ...b.querySelectorAll('.canvas-name-row > :is(.mark-column, strong, .canvas-badges)')];
      });
      const read = () => elements().map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2) / 2).join(',');
      }).join('|');
      const snapshots = new Set([read()]);
      const sample = () => snapshots.add(read());
      const ro = new ResizeObserver(sample);
      for (const el of elements()) ro.observe(el);
      const mo = new MutationObserver(sample);
      for (const k of keys) mo.observe(document.querySelector('.board-plane > [data-board-key="' + k + '"]'), { childList: true, subtree: true, attributes: true });
      window.__stillWatch = {
        sample,
        stop: () => { sample(); ro.disconnect(); mo.disconnect(); return [...snapshots]; },
      };
    }, both);
    await signal('project.signal', { folder: null, agent: null, places: both, word: 'writing', refusal: null });
    for (const k of both) await waitState(page, '.board-plane > [data-board-key="' + k + '"]', 'data-live', '*');
    await page.evaluate(() => window.__stillWatch.sample());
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
    await waitWorkReady();
    const pulse = await working('two places an agent acts at');
    for (const k of both) assert.ok(pulse.some((b) => b.what === k && b.kind === 'light'), k + ': its light does not cross it');
    assert.ok(pulse.some((b) => b.what === 'mark' && b.kind === 'sign'), 'the agent\'s own mark does not light its parts in turn');
    assert.ok(pulse.some((b) => b.what === 'mark' && b.kind === 'crest'), 'the agent\'s words do not shimmer');
    await inPhase(both.map((k) => '.board-plane > [data-board-key="' + k + '"] > .board-card > .craft-light'), 'the two boards\' lights');
    await filmBoth('8-live-phase', both, 28);
    await working('the agent acting on');
    // The agent stops: the mark lingers in the service, then the places rest together, at once.
    const liveEndT0 = Date.now();
    signalling.destroy();
    await waitLiveCleared();
    const liveLingerMs = Date.now() - liveEndT0;
    recordTiming({ check: 'arrivals', engine: name, movement: 'live mark clears after disconnect', states: [{ state: 'live', t: 0 }, { state: 'rested', t: liveLingerMs }], measuredMs: liveLingerMs, declaredMs: null, formula: 'core live-mark linger' });
    await nextFrames(page, 2);
    const still = await page.evaluate(() => window.__stillWatch.stop());
    assert.equal(still.length, 1, 'a board, its surface, mark, name or badges changed size or place as the work started or ended: ' + still.join('\n'));
    await filmBoth('8-live-end', both, 6);
    assert.equal(await page.locator('.board-plane .craft-light[data-work], .board-plane .live-marks').count(), 0, 'a light or a mark stays after the mark ended');
    await settle();
    assert.deepEqual(await atRest(), [], 'something still moves after the agent stopped acting');
    step('two places an agent acts at show its work sign and words (“' + said[0].replace(/^\S+ /, '') + '”) and their lights cross them, ' + pulse.length + ' motions on one clock and the lights in step; all still once the mark ends');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: two places live');

    // 8. A burst of ten writes in one: staggered by --draw-stagger at most, declared total within --draw-burst.
    const rev = (await device('plan.read', { project_id: project })).rev;
    const ten = Array.from({ length: 10 }, (_, i) => ({ kind: 'write', after: null, element: { key: 'components/core/cache-' + i, name: 'Cache ' + i, text: 'Cache ' + i + ' keeps a copy.', body: { kind: 'component', part: 'part/core' }, pictures: [] } }));
    fs.writeFileSync(path.join(temp, 'ten.json'), JSON.stringify({ project_id: null, if_rev: rev, put: [], remove: [], plan: ten }));
    n = await mark();
    const burstSetup = page.evaluate(() => new Promise((resolve) => {
      const t0 = performance.now();
      const states = [{ state: 'absent', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      let sawLast = false, sawArriving = false, startAt = 0;
      const check = () => {
        if (!sawLast && document.querySelector('[data-node="components/core/cache-9"]')) sawLast = true;
        const plane = document.querySelector('.board-plane');
        const st = plane?.dataset.arrivalsState;
        if (sawLast && st === 'arriving' && !sawArriving) { sawArriving = true; startAt = performance.now(); note('arriving'); }
        if (sawLast && sawArriving && st === 'settled') {
          note('settled');
          obs.disconnect();
          const endAt = performance.now();
          requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - startAt })));
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-arrivals-state'] });
    }));
    A('board', path.join(temp, 'ten.json'));
    const burstRes = await burstSetup;
    await film('9-burst', board('architecture/core'), 4);
    const visible = await page.evaluate(() => {
      const port = document.querySelector('.project-board').getBoundingClientRect();
      return [...document.querySelectorAll('[data-node^="components/core/cache-"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > port.top && r.top < port.bottom && r.right > port.left && r.left < port.right; }).map((e) => e.dataset.node).sort();
    });
    const burst = (await moves(n)).filter((m) => m.node?.startsWith('components/core/cache-'));
    assert.deepEqual(burst.map((m) => m.node).sort(), visible, 'the arrivals of the burst are not those on screen');
    assert.equal(burst.length, 10, 'the burst did not land on screen whole: ' + burst.length);
    assert.ok(burst.every((m) => m.duration === T['--draw-appear']), 'burst items did not use --draw-appear');
    const delays = burst.map((m) => m.delay).sort((a, b) => a - b);
    const expectedStep = Math.min(T['--draw-stagger'], Math.max(0, T['--draw-burst'] - T['--draw-appear']) / (burst.length - 1));
    const gaps = delays.slice(1).map((d, i) => d - delays[i]);
    const declaredSpan = Math.max(...burst.map((m) => m.delay + m.duration));
    assert.ok(expectedStep > 0 && gaps.every((g) => g <= T['--draw-stagger'] + 0.5 && Math.abs(g - expectedStep) <= 0.5),
      'the burst is not staggered by min(--draw-stagger, (--draw-burst - --draw-appear)/9): ' + JSON.stringify({ gaps, expectedStep }));
    assert.ok(declaredSpan <= T['--draw-burst'] + 0.5, 'burst declared span exceeds --draw-burst: ' + declaredSpan + ' > ' + T['--draw-burst']);
    recordTiming({ check: 'arrivals', engine: name, movement: 'burst of ten writes', states: burstRes.states, measuredMs: burstRes.measuredMs, declaredMs: declaredSpan, formula: 'min(--draw-stagger * 9, --draw-burst - --draw-appear) + --draw-appear' });
    step('ten writes in one: the ' + burst.length + ' on screen arrive staggered ' + Math.round(Math.max(...gaps)) + ' ms apart and declared done in ' + Math.round(declaredSpan) + ' ms');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: burst');

    // 9. Reduced motion: the end state, one still emphasis (--draw-still), no movement.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await nextFrames(page, 2);
    n = await mark();
    const stillSetup = page.evaluate(() => new Promise((resolve) => {
      const plane = document.querySelector('.board-plane');
      const t0 = performance.now();
      const states = [{ state: 'absent', t: 0 }];
      const note = (s) => { if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 }); };
      let count = 0, startAt = 0;
      const check = () => {
        const el = plane.querySelector('[data-node="components/core/speech-feed"]');
        if (!el) return;
        if (el.hasAttribute('data-arrived')) {
          if (count === 0) { startAt = performance.now(); note('arriving'); }
          count++;
        } else if (count > 0 && el.getAttribute('data-arrival-state') === 'settled') {
          note('settled');
          obs.disconnect();
          resolve({ count, states, measuredMs: performance.now() - startAt });
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(plane, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-arrived', 'data-arrival-state'] });
    }));
    A('component', 'Speech feed', '--at', 'Core', '--says', 'Spoken words reach the Core.');
    const stillRes = await stillSetup;
    assert.ok(stillRes.count > 0, 'reduced motion arrival showed no still emphasis');
    assert.deepEqual(stillRes.states.map((s) => s.state), ['absent', 'arriving', 'settled'], 'reduced-motion state sequence');
    assert.deepEqual((await moves(n)).filter((m) => m.keys.includes('transform') && m.duration > 0 && !m.cls.includes('connection')), [], 'something moves under reduced motion');
    recordTiming({ check: 'arrivals', engine: name, movement: 'reduced-motion still emphasis', states: stillRes.states, measuredMs: stillRes.measuredMs, declaredMs: T['--draw-still'], formula: '--draw-still' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await nextFrames(page, 2);
    step('with reduced motion an arrival is its end state with one still emphasis');
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write: reduced motion');

    // 10. The camera did not move for any of the agent's writes.
    assert.equal(await camera(), view, 'the camera moved for an agent\'s write');
    step('the camera stood still through every arrival');

    // 11. On the project board a part's card takes its new picture: the picture appears inside the foot.
    await page.locator('.project-board').focus();
    for (let i = 0; i < 3 && await page.locator('.board-worktable[data-scope]').count(); i++) {
      await page.keyboard.press('Escape');
      await nextFrames(page, 2);
    }
    await page.locator('.board-worktable:not([data-scope])').waitFor();
    await settle();
    await waitLiveCleared();
    // The person brings the Speech card into view.
    await observeTravel(page, () => page.evaluate((p) => __board.showOnBoard(p, 'part/speech'), project),
      { check: 'arrivals', engine: name, movement: 'show Speech on project board' });
    await settle();
    n = await mark();
    const card = page.locator('.board-plane > [data-board-key="part/speech"] .board-card');
    await observeElementArrival('.board-plane > [data-board-key="part/speech"] .glance-thumb', async () => {
      A('show', 'face.svg', '--at', 'Speech', '--says', 'The word that was heard.');
      if (frames) await film('10-card', card, 14);
    }, { movement: 'card takes its new picture', declaredMs: T['--draw-appear'], formula: '--draw-appear' });
    assert.ok((await moves(n)).some((m) => m.cls.includes('glance-thumb') && m.duration === T['--draw-appear']), 'the picture does not appear on the card with --draw-appear');
    assert.equal(await card.evaluate((e) => getComputedStyle(e.querySelector('.craft-light'), '::before').animationName),
      await card.getAttribute('data-live') === null ? 'none' : 'craft-cross', 'a picture arrival starts a light unrelated to work');
    step('a part\'s card takes its new picture without starting a separate light');
    // Once the mark ends nothing moves on any Project view while the agent works on without touching the plan.
    await waitLiveCleared();
    await settle();
    assert.deepEqual(await atRest(), [], 'something moves on the project board while nobody acts');
    const readListRows = () => page.locator('tr.outline-row').evaluateAll((rows) => Object.fromEntries(rows.map((row) => {
      const button = row.querySelector('[data-outline=part]'), facts = row.querySelector('.holds').getBoundingClientRect();
      return [button.dataset.key, { height: row.offsetHeight, left: facts.left }];
    })));
    let restingRows;
    const viewReady = { List: 'tr.outline-row', Rules: '.rule-group', Record: '.project-record .record-line, .project-record .empty' };
    for (const viewName of ['List', 'Rules', 'Record']) {
      await require('./part-list.cjs').chooseView(page, viewName);
      await page.locator(viewReady[viewName]).first().waitFor();
      const stillRunning = await atRest();
      if (viewName === 'List') restingRows = await readListRows();
      assert.deepEqual(stillRunning, [], 'something moves in the ' + viewName + ' while nobody acts');
      await require('./part-list.cjs').chooseView(page, 'Board');
      await page.locator('.board-worktable:not([data-scope])').waitFor();
    }
    step('with the agent working but not touching the plan, the project board, List, Rules and Record are still');

    // 12. The part an agent acts in is live on the project board, in the List, and in the Rules, and rests when the mark ends.
    const there = await sessionCall(core.address, launched.token, sockets), thereSocket = sockets.at(-1);
    await observeTravel(page, () => page.evaluate((p) => __board.showOnBoard(p, 'part/core'), project),
      { check: 'arrivals', engine: name, movement: 'show Core before live work' });
    await settle();
    assert.deepEqual(await atRest(), [], 'the Core card still moves after the person\'s travel to it');
    await there('project.signal', { folder: null, agent: null, places: ['Core'], word: 'writing', refusal: null });
    const coreCard = page.locator('.board-plane > [data-board-key="part/core"] > .board-card');
    await waitState(page, '.board-plane > [data-board-key="part/core"] > .board-card', 'data-live', '*');
    await waitWorkReady();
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
    for (const viewName of ['List', 'Rules']) {
      await require('./part-list.cjs').chooseView(page, viewName);
      const at = viewName === 'List' ? page.locator('tr.outline-row[data-live] td[data-column=Part]') : page.locator('.rule-group[data-group="part/core"] > header[data-live]');
      const sign = at.locator(viewName === 'List' ? '.list-at-work' : '.live-sign');
      await sign.waitFor();
      await waitWorkReady();
      assert.equal(await sign.count(), 1, 'the ' + viewName + ' does not show the agent at work at the Core');
      assert.equal(await sign.locator('.craft-sign[data-sign=working]').count(), 1);
      assert.equal(await sign.locator('.craft-shimmer').textContent(), viewName === 'List' ? 'Claude Code writes here' : 'writes');
      if (viewName === 'List') assert.match(await sign.locator('.craft-clock').textContent(), /^\d+:\d\d$/, 'the List shows no clock under the Core');
      const list = await working('the ' + viewName);
      views[viewName] = list.length;
      assert.ok(list.some((b) => b.kind === 'sign') && list.some((b) => b.kind === 'crest'), 'the ' + viewName + ': the sign or the word does not move');
      if (viewName === 'List') {
        const rows = await readListRows();
        const { 'part/core': active, ...others } = rows;
        const { 'part/core': resting, ...unchanged } = restingRows;
        assert.deepEqual(others, unchanged, 'Working in Core moved another row');
        assert.equal(active.left, resting.left, 'The Holds column moved');
        const geometry = await at.evaluate((cell) => ({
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
    await nextFrames(page, 2);
    assert.deepEqual(await works(), [], 'a live place moves under reduced motion');
    assert.equal(await coreCard.locator('.craft-tile .craft-sign[data-sign=working]').count(), 1, 'the work sign is gone under reduced motion');
    assert.equal(await page.locator('.board-plane :is(.live-marks, .canvas-name-row > .mark-column, .part-card .craft-tile) .craft-sign').count() > 0, true, 'the work sign is gone under reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await nextFrames(page, 2);
    thereSocket.destroy();
    await waitLiveCleared();
    assert.deepEqual(await atRest(), [], 'the project board still moves after live work ended');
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
