// “Proofs”: a proof runs as its own process and its outcome is known, against a real service. A Tasktap service runs
// on a throwaway data folder with a plan whose Core holds two proofs an outside agent wrote; the built window shows the
// Core's canvas. Writing the proofs ran nothing. While the pointer is on a proof's key, the exact command it runs is
// marked; the press asks the service to run it, the board turns live and says “Running since …”, and the outcome
// arrives in the same row as a still word with its time (“Passed 14:02”, “Failed, exit 1, 14:02”). Every frame from the
// press to the rest is measured: no board of the canvas changes its size or its place, and the fact's row keeps its
// height. The Record shows each run as a line with its outcome that opens to its facts.
//   --webkit runs WebKit; --plan <project root> runs on a copy of that project's plan (its Core part) instead of the
//   synthetic one; --pictures <dir> photographs each state at device scale 2.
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
const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? path.resolve(process.argv[i + 1]) : ''; };
const plan = arg('--plan'), pictures = arg('--pictures');
if (pictures) fs.mkdirSync(pictures, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const VIEW = { width: 1440, height: 900 };
// Short commands of the check's own: one that takes long enough to be seen running, one that fails.
const PASSES = 'sleep 1.5; exit 0', FAILS = 'sleep 0.5; exit 1';

/** Every `animate()` the page starts, with what it moved. */
const RECORD = `(() => {
  const list = window.__moves = [];
  const original = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    const keys = Array.isArray(frames) ? frames.flatMap((f) => Object.keys(f)) : Object.keys(frames || {});
    list.push({ cls: String(this.getAttribute && this.getAttribute('class') || ''), keys: [...new Set(keys)] });
    return original.call(this, frames, options);
  };
})();`;

function folder(root) {
  if (plan) {
    fs.cpSync(path.join(plan, '.tasktap'), path.join(root, '.tasktap'), { recursive: true });
    return;
  }
  const dir = path.join(root, '.tasktap/project');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'parts.md'), '# Parts\n\n## Core\nKey: part/core\n\nThe Core runs the agents and keeps the plan.\n');
}

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'prf-'));
  const root = path.join(temp, 'tapped');
  folder(root);
  const records = scene('beside'), project = records.ids.projects.cuegrid;
  // The service's terminals run `sh` in a home of the check's own, never the person's shell with their files.
  const core = await planService(temp, undefined, { ...process.env, SHELL: '/bin/sh' });
  const device = core.rpc;
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    await device('project.add', { id: project, folder: root });
    // An outside agent writes the proofs, as Codex does outside Tasktap.
    const env = { PATH: process.env.PATH, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
    const A = (...args) => {
      const out = spawnSync(core.exe, ['project', '--as', 'codex', ...args], { cwd: root, env, encoding: 'utf8' });
      assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
      return out.stdout.trim();
    };
    A('proof', 'Plan reads', '--at', 'Core', '--run', PASSES, '--says', 'The plan reads back as it was written.');
    A('proof', 'Lock holds', '--at', 'Core', '--run', FAILS, '--says', 'A second service waits for the first one\'s lock.');
    const quick = 'proofs/core/plan-reads', breaks = 'proofs/core/lock-holds';
    const item = async (key) => (await device('plan.read', { project_id: project })).items.find((i) => i.element.key === key);
    assert.equal((await item(quick)).last_run, undefined, 'writing a proof ran it');

    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.liveFromService = true;
    delete shown.projectPlan;
    const conn = await core.connect();
    const proves = [];
    const call = (n, a) => {
      if (n === 'plan.prove') proves.push(a);
      if (n === 'fixture.file') return null;
      return conn(n, a);
    };
    const page = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: pictures ? 2 : 1, projectFixture: call,
      query: '?project=' + project + '&tab=project', init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ');' + RECORD });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
    await page.locator('.project-board').waitFor();
    const until = async (test, what, ms = 15000) => {
      const end = Date.now() + ms;
      for (;;) {
        if (await test()) return;
        if (Date.now() > end) throw new Error('waited in vain for ' + what);
        await page.waitForTimeout(30);
      }
    };
    const settle = () => page.evaluate(() => new Promise((done) => {
      let last = '', still = 0, n = 0;
      const tick = () => {
        const plane = document.querySelector('.board-plane');
        const now = plane ? [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top + e.offsetWidth + 'x' + e.offsetHeight).join() + getComputedStyle(plane).transform : '';
        still = now === last ? still + 1 : 0;
        last = now;
        if (still >= 10 || ++n > 900) done();
        else requestAnimationFrame(tick);
      };
      tick();
    }));
    const shoot = async (label, locator) => {
      if (!pictures) return;
      const box = locator && await locator.boundingBox().catch(() => null);
      const clip = box ? { x: Math.max(0, box.x - 48), y: Math.max(0, box.y - 48), width: Math.min(VIEW.width - Math.max(0, box.x - 48), box.width + 96), height: Math.min(VIEW.height - Math.max(0, box.y - 48), box.height + 96) } : undefined;
      await page.screenshot({ path: path.join(pictures, label + '-' + name + '.png'), clip });
    };

    // The Core's canvas, opened as a person does, with the proof's board in view.
    await settle();
    await page.evaluate((p) => __board.showOnBoard(p, 'part/core'), project);
    await page.waitForTimeout(700);
    await settle();
    await page.locator('.board-plane > [data-board-key="part/core"] .board-card').first().dblclick();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await settle();
    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
    await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, quick]);
    await page.waitForTimeout(700);
    await settle();
    const face = board(quick).locator('.canvas-board-frame[data-kind=proof]');
    await face.waitFor();
    if (plan) {
      await shoot('0-core-canvas');
      // The project's own proofs, which the check never runs: their boards as they stand.
      for (const own of (await device('plan.read', { project_id: project })).items.filter((i) => i.element.body.kind === 'proof' && i.element.body.part === 'part/core' && ![quick, breaks].includes(i.element.key))) {
        await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, own.element.key]);
        await page.waitForTimeout(700);
        await settle();
        await shoot('0-own-' + own.element.key.split('/').pop(), board(own.element.key).locator('.canvas-board-frame'));
      }
      await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, quick]);
      await page.waitForTimeout(700);
      await settle();
    }
    // The command names the agent that wrote it; before any run the fact's row stands empty.
    assert.equal(await face.locator('.canvas-proof-run .author-mark').getAttribute('aria-label'), 'Command written by Codex');
    assert.equal((await face.locator('.canvas-proof-fact').textContent()).trim(), '');
    const factHeight = await face.locator('.canvas-proof-fact').evaluate((e) => e.offsetHeight);
    assert.ok(factHeight >= 16, 'the fact\'s row takes no height before the first run');
    await shoot('1-before', face);
    // While the pointer is on the key the exact command it runs is marked, and the key says it.
    const key = face.locator('.canvas-key', { hasText: 'Run in a terminal' });
    assert.equal(await key.getAttribute('title'), 'Runs ' + PASSES + ' in a new terminal beside the plan');
    await key.hover();
    await until(async () => (await face.locator('code[data-runs]').count()) === 1, 'the command marked as what runs');
    assert.equal(await face.locator('code[data-runs]').textContent(), PASSES);
    await shoot('2-preview', face);
    step('the key says the exact command before the press, and the command it runs is marked while the pointer is on it');

    // Every frame from the press until the outcome rests: the boards' sizes and places, and the fact's height.
    const sample = () => page.evaluate(() => {
      window.__frames = [];
      const tick = () => {
        if (!window.__frames) return;
        const plane = document.querySelector('.board-plane');
        const boards = [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.dataset.boardKey + ' ' + e.style.left + ',' + e.style.top + ' ' + e.offsetWidth + 'x' + e.offsetHeight);
        const facts = [...plane.querySelectorAll('.canvas-proof-fact')].map((e) => e.offsetWidth + 'x' + e.offsetHeight);
        window.__frames.push(boards.join('|') + '#' + facts.join('|'));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const frames = () => page.evaluate(() => { const f = window.__frames; window.__frames = undefined; return f; });
    const word = (f) => f.locator('.canvas-proof-word');
    const moved = () => page.evaluate(() => window.__moves.length);

    await sample();
    let n = await moved();
    await key.click();
    await until(async () => (await word(face).getAttribute('data-state').catch(() => null)) === 'running', 'the run saying it runs');
    assert.match(await word(face).textContent(), /^Running since \S/);
    assert.equal(await key.getAttribute('title'), 'Shows the terminal ' + PASSES + ' runs in', 'while it runs the key goes to its terminal');
    assert.notEqual(await board(quick).getAttribute('data-live'), null, 'a running proof\'s board is not live');
    if (pictures) await page.waitForTimeout(400);
    await shoot('3-running', face);
    step('the press runs the proof: its board is live and says ' + JSON.stringify(await word(face).textContent()));
    await until(async () => (await word(face).getAttribute('data-state').catch(() => null)) === 'passed', 'the outcome arriving', 20000);
    assert.match(await word(face).textContent(), /^Passed \S/);
    await page.waitForTimeout(900);
    assert.equal(await board(quick).getAttribute('data-live'), null, 'the board stays live after its run');
    const arrived = (await page.evaluate((from) => window.__moves.slice(from), n)).filter((m) => m.cls.includes('canvas-proof-word'));
    assert.ok(arrived.length >= 2, 'the outcome did not arrive as an arrival: ' + JSON.stringify(arrived));
    assert.ok(arrived.every((m) => m.keys.every((k) => ['opacity', 'transform', 'offset', 'easing', 'composite'].includes(k))), 'the arrival moves more than transform and opacity');
    assert.deepEqual(await word(face).evaluate((e) => e.getAnimations().length), 0, 'the outcome is not still');
    const seen = await frames();
    assert.ok(seen.length > 30, 'too few frames measured: ' + seen.length);
    const kinds = [...new Set(seen)];
    assert.equal(kinds.length, 1, 'a board or the fact\'s row changed its size or place while the run came and went:\n' + kinds.join('\n'));
    assert.match(kinds[0], new RegExp('x' + factHeight + '(\\||$)'));
    await shoot('4-passed', face);
    step('the outcome arrives as one still word with its time, ' + JSON.stringify(await word(face).textContent()) + '; ' + seen.length + ' frames, no board changed size or place');
    // The service ran the command its entry held, by the person's press, and nothing else.
    assert.deepEqual(proves.map((a) => [a.proof, a.seen]), [[quick, PASSES]]);
    const ran = (await item(quick)).last_run;
    assert.deepEqual([ran.who, ran.action, ran.proof.outcome, ran.proof.command], ['you', 'ran', 'passed', PASSES]);

    // A failing proof says its status.
    const failing = board(breaks).locator('.canvas-board-frame[data-kind=proof]');
    await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, breaks]);
    await page.waitForTimeout(700);
    await settle();
    await sample();
    await failing.locator('.canvas-key').click();
    await until(async () => (await word(failing).getAttribute('data-state').catch(() => null)) === 'failed', 'the failure arriving', 20000);
    assert.match(await word(failing).textContent(), /^Failed, exit 1, \S/);
    await page.waitForTimeout(900);
    assert.equal([...new Set(await frames())].length, 1, 'a board changed its size or place while the failing run came and went');
    const tint = await word(failing).evaluate((e) => getComputedStyle(e).color);
    assert.notEqual(tint, await word(face).evaluate((e) => getComputedStyle(e).color), 'failed and passed share a tint');
    await shoot('5-failed', failing);
    step('a failing proof says ' + JSON.stringify(await word(failing).textContent()));
    // Its command changes: the outcome belonged to the command that ran, and nothing runs.
    const element = (await item(breaks)).element;
    await sample();
    await device('plan.write', { project_id: project, if_rev: null, edit: { kind: 'write', element: { ...element, body: { ...element.body, run: 'exit 0' } }, after: null } });
    await until(async () => (await word(failing).getAttribute('data-state').catch(() => null)) === 'changed', 'the changed command said');
    assert.equal(await word(failing).textContent(), 'Not run since its command changed');
    await page.waitForTimeout(600);
    assert.equal([...new Set(await frames())].length, 1, 'a board changed its size or place when the command changed');
    assert.equal((await item(breaks)).last_run.proof.command, FAILS, 'a write ran the proof');
    await shoot('6-changed', failing);
    step('a changed command says ' + JSON.stringify(await word(failing).textContent()) + ', and nothing ran');

    // The Record: each run is a line with its outcome, which opens to its facts.
    await page.locator('.path-heading .path-up').first().click();
    await page.locator('.board-worktable:not([data-scope])').waitFor();
    await page.locator('nav[aria-label="Plan view"] button', { hasText: 'Record' }).click();
    // Two runs in a row by one writer stand as one row that says how many; opened, it shows each run's line.
    const head = page.locator('.record-run-head .record-row', { hasText: 'ran 2 proofs' }).first();
    await head.waitFor();
    await head.click();
    const line = (thing) => page.locator('.record-run-lines .record-line').filter({ has: page.locator('.record-action', { hasText: 'ran “' + thing + '”' }) }).first();
    await line('Plan reads').waitFor();
    assert.equal((await line('Plan reads').locator('.record-tool').textContent()).trim(), 'Passed');
    assert.equal((await line('Lock holds').locator('.record-tool').textContent()).trim(), 'Failed, exit 1');
    const row = line('Plan reads').locator('.record-row');
    assert.equal(await row.getAttribute('aria-expanded'), 'false');
    await row.click();
    const facts = line('Plan reads').locator('.record-facts');
    await facts.waitFor();
    await page.waitForTimeout(900);
    const pairs = await facts.evaluate((dl) => [...dl.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent]));
    const fact = Object.fromEntries(pairs);
    assert.deepEqual(Object.keys(fact), ['Command', 'Outcome', 'Started', 'Ended', 'Took', 'Asked by', 'Terminal']);
    assert.equal(await line('Plan reads').locator('.record-facts-keys .btn').textContent(), 'Show on board');
    assert.equal(await page.locator('.record-more').count(), 0, 'a run of two lines offers more of them');
    assert.equal(fact.Command, PASSES);
    assert.equal(fact.Outcome, 'Passed');
    assert.equal(fact['Asked by'], 'You');
    await shoot('7-record', page.locator('.project-record'));
    step('the Record shows each run as a line with its outcome that opens to its facts: ' + pairs.map((p) => p.join(' ')).join('; '));
    assert.deepEqual(errors, [], 'the page reported an error');
    step('the proof check passed.');
  } finally {
    await browser?.close();
    await server.close();
    await core.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
