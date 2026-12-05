// “Proofs”, in the approved manner (“Craft”, docs/build/craft-foundation.md): a proof runs as its own process and its
// outcome is known, against a real service. A Align52 service runs on a throwaway data folder with a plan whose Core
// holds three proofs an outside agent wrote; the built window shows the Core's canvas. Writing the proofs ran nothing.
// A proof's board is one surface: the tile with its verdict, the claim, the facts of its last run and the one key, and
// the command in the well with the mark of the agent that wrote it, cut at the letter and whole under the pointer.
// Before any run it says “Not run yet”. While the pointer is on the key, the exact command it runs is marked; the press
// asks the service to run it, the board turns live (its light crosses it, nine dots in its tile) and says “Running
// since 4:13 PM 0:00” with its clock, the key now shows its terminal; the outcome ends the work light: “Passed 9:05 AM 2 s”, “Failed, exit 1 9:06 AM 1 s”, “Stopped 4:14 PM” for a run whose terminal the person
// stopped, “Not run since its command changed”. Every frame from the press to the rest is measured: no board of the
// canvas and no proof's surface changes its size or its place. The Record shows each run as a line with its outcome
// (a stopped run “Stopped”, never “Ended by a signal”) that opens to its facts.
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
const { finishMotion, nextFrames, observeTravel, recordTiming, waitAtRest, waitPlaneSettled, waitState } = require('./certain.cjs');

const name = engine.name();
const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? path.resolve(process.argv[i + 1]) : ''; };
const plan = arg('--plan'), pictures = arg('--pictures');
if (pictures) fs.mkdirSync(pictures, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const VIEW = { width: 1440, height: 900 };
// Short commands of the check's own: one that takes long enough to be seen running, one that fails.
const PASSES = 'sleep 1.5; exit 0', FAILS = 'sleep 0.5; exit 1', STOPS = 'sleep 30; exit 0';


function folder(root) {
  if (plan) {
    fs.cpSync(path.join(plan, '.align52'), path.join(root, '.align52'), { recursive: true });
    return;
  }
  const dir = path.join(root, '.align52/project');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'parts.md'), '# Parts\n\n## Core\nKey: part/core\n\nThe Core runs the agents and keeps the plan.\n');
}

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'prf-'));
  const root = path.join(temp, 'align52');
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
    // An outside agent writes the proofs, as Codex does outside Align52.
    const env = { PATH: process.env.PATH, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
    const A = (...args) => {
      const out = spawnSync(core.exe, ['project', '--as', 'codex', ...args], { cwd: root, env, encoding: 'utf8' });
      assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
      return out.stdout.trim();
    };
    A('proof', 'Plan reads', '--at', 'Core', '--run', PASSES, '--says', 'The plan reads back as it was written.');
    A('proof', 'Lock holds', '--at', 'Core', '--run', FAILS, '--says', 'A second service waits for the first one\'s lock.');
    A('proof', 'Soak holds', '--at', 'Core', '--run', STOPS, '--says', 'The service runs half a minute without a fault.');
    const quick = 'proofs/core/plan-reads', breaks = 'proofs/core/lock-holds', long = 'proofs/core/soak-holds';
    const item = async (key) => (await device('plan.read', { project_id: project })).items.find((i) => i.element.key === key);
    assert.equal((await item(quick)).last_run, undefined, 'writing a proof ran it');

    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'align52', folder: root });
    shown.liveFromService = true;
    delete shown.projectPlan;
    const conn = await core.connect();
    const proves = [], terminals = new Map();
    const call = (n, a) => {
      if (n === 'fixture.file') return null;
      const answer = conn(n, a);
      if (n === 'plan.prove') {
        proves.push(a);
        Promise.resolve(answer).then((t) => terminals.set(a.proof, t), () => {});
      }
      return answer;
    };
    const page = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: pictures ? 2 : 1, projectFixture: call,
      query: '?project=' + project + '&tab=project', init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(project) + ');' });
    page.setDefaultTimeout(0);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 0 });
    await page.locator('.project-board').waitFor();
    const settle = () => waitPlaneSettled(page);
    const show = async (k, label) => {
      await observeTravel(page, () => page.evaluate(([p, key]) => __board.showOnBoard(p, key), [project, k]),
        { check: 'proof', engine: name, movement: label });
      await settle();
    };
    const shoot = async (label, locator) => {
      if (!pictures) return;
      const box = locator && await locator.boundingBox().catch(() => null);
      const clip = box ? { x: Math.max(0, box.x - 48), y: Math.max(0, box.y - 48), width: Math.min(VIEW.width - Math.max(0, box.x - 48), box.width + 96), height: Math.min(VIEW.height - Math.max(0, box.y - 48), box.height + 96) } : undefined;
      await page.screenshot({ path: path.join(pictures, label + '-' + name + '.png'), clip });
    };

    // The Core's canvas, opened as a person does, with the proof's board in view.
    await settle();
    await show('part/core', 'show Core on project board');
    await page.locator('.board-plane > [data-board-key="part/core"] .board-card').first().dblclick();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await settle();
    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
    await show(quick, 'show passing proof');
    const face = board(quick).locator('.canvas-board-frame[data-kind=proof]');
    await face.waitFor();
    if (plan) {
      await shoot('0-core-canvas');
      // The project's own proofs, which the check never runs: their boards as they stand.
      for (const own of (await device('plan.read', { project_id: project })).items.filter((i) => i.element.body.kind === 'proof' && i.element.body.part === 'part/core' && ![quick, breaks, long].includes(i.element.key))) {
        await show(own.element.key, 'show own proof ' + own.element.key);
        await shoot('0-own-' + own.element.key.split('/').pop(), board(own.element.key).locator('.canvas-board-frame'));
      }
      await show(quick, 'return to passing proof');
    }
    const facts = (f) => f.locator('.craft-facts').evaluate((e) => e.innerText.replace(/\s+/g, ' ').trim());
    const state = (f) => f.getAttribute('data-run').catch(() => null);
    const verdict = (f) => f.locator('.craft-tile').evaluate((t) => t.querySelector('[data-verdict]')?.dataset.verdict ?? (t.querySelector('.craft-dots') ? 'dots' : ''));
    const said = (f) => f.locator('.craft-key > span:not([data-sizer])').textContent();
    const light = (key) => board(key).locator(':scope > .board-card > .craft-light');
    // One surface: the head (tile, claim, facts, key) over the well with the command and its writer's mark.
    assert.deepEqual(await face.evaluate((f) => [...f.children].map((c) => c.className)), ['craft-head', 'craft-well']);
    assert.equal(await face.evaluate((f) => f.classList.contains('craft-surface')), true);
    assert.equal(await face.locator('.craft-statement').textContent(), 'The plan reads back as it was written.');
    assert.equal(await face.locator('.craft-well .author-mark').getAttribute('aria-label'), 'Command written by Codex');
    assert.equal(await face.locator('.craft-well .craft-cut').textContent(), PASSES);
    // Before any run: “Not run yet”, an open verdict, and the key that runs it.
    assert.deepEqual([await state(face), await facts(face), await verdict(face), await said(face)], ['none', 'Not run yet', 'open', 'Run in a terminal']);
    await shoot('1-none', face);
    // While the pointer is on the key the exact command it runs is marked, and the key says it.
    const key = face.locator('.craft-key', { hasText: 'Run in a terminal' });
    assert.equal(await key.getAttribute('title'), 'Runs ' + PASSES + ' in a new terminal beside the plan');
    await key.hover();
    await face.locator('.craft-cut[data-marked]').waitFor();
    assert.equal(await face.locator('.craft-cut[data-marked]').textContent(), PASSES);
    await shoot('2-preview', face);
    step('before any run the proof says “Not run yet”; the key says the exact command before the press, and the command it runs is marked while the pointer is on it');

    // Observe board and proof geometry across every state change via ResizeObserver + MutationObserver + explicit snapshots.
    const sample = () => page.evaluate(() => {
      const read = () => {
        const plane = document.querySelector('.board-plane');
        const boards = [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.dataset.boardKey + ' ' + e.style.left + ',' + e.style.top + ' ' + e.offsetWidth + 'x' + e.offsetHeight);
        const proofs = [...plane.querySelectorAll('.canvas-board-frame[data-kind=proof]')].map((e) => [e, ...e.querySelectorAll('.craft-head, .craft-tile, .craft-said, .craft-key, .craft-well')]
          .map((x) => x.offsetLeft + ',' + x.offsetTop + ' ' + x.offsetWidth + 'x' + x.offsetHeight).join(' '));
        return boards.join('|') + '#' + proofs.join('|');
      };
      const seen = [read()];
      const take = () => seen.push(read());
      const plane = document.querySelector('.board-plane');
      const ro = new ResizeObserver(take);
      for (const el of plane.querySelectorAll(':scope > [data-board-key], .canvas-board-frame[data-kind=proof], .craft-head, .craft-tile, .craft-said, .craft-key, .craft-well')) ro.observe(el);
      const mo = new MutationObserver(take);
      mo.observe(plane, { childList: true, subtree: true, attributes: true, characterData: true });
      window.__proofWatch = { take, stop: () => { take(); ro.disconnect(); mo.disconnect(); return seen; } };
    });
    const frames = () => page.evaluate(() => window.__proofWatch.stop());

    await sample();
    await key.click();
    await waitState(page, '.board-plane > [data-board-key="' + quick + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'running');
    assert.match(await facts(face), /^Running since \S.* \d+:\d\d$/);
    assert.equal(await verdict(face), 'dots', 'a running proof shows no nine dots');
    assert.equal(await face.locator('.craft-facts .craft-shimmer').textContent(), 'Running');
    assert.equal(await said(face), 'Show its terminal');
    assert.equal(await key.getAttribute('title'), 'Shows the terminal ' + PASSES + ' runs in', 'while it runs the key goes to its terminal');
    assert.notEqual(await board(quick).getAttribute('data-live'), null, 'a running proof\'s board is not live');
    assert.equal(await light(quick).getAttribute('data-work'), 'light', 'no light crosses a running proof');
    // The picture of the running proof is taken with the pointer away from the key, as a person who pressed and looks.
    if (pictures) { await page.mouse.move(4, 4); await finishMotion(page); }
    await shoot('3-running', face);
    step('the press runs the proof: its board is live, its light crosses it, and it says ' + JSON.stringify(await facts(face)));
    await waitState(page, '.board-plane > [data-board-key="' + quick + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'passed');
    assert.match(await facts(face), /^Passed \S.* \d+ s$/);
    assert.equal(await verdict(face), 'passed');
    assert.equal(await said(face), 'Run in a terminal');
    await waitState(page, '.board-plane > [data-board-key="' + quick + '"]', 'data-live', null);
    await waitAtRest(page);
    assert.equal(await board(quick).getAttribute('data-live'), null, 'the board stays live after its run');
    assert.equal(await light(quick).getAttribute('data-work'), null, 'the light goes on crossing after the run');
    assert.equal(await light(quick).evaluate(e => getComputedStyle(e, '::before').animationName), 'none', 'the light moves after the outcome arrives');
    assert.equal(await face.evaluate((f) => f.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length), 0, 'the outcome is not still');
    const seen = await frames();
    assert.ok(seen.length >= 2, 'too few geometry samples measured: ' + seen.length);
    const kinds = [...new Set(seen)];
    assert.equal(kinds.length, 1, 'a board or a proof\'s surface changed its size or place while the run came and went:\n' + kinds.join('\n'));
    await shoot('4-passed', face);
    step('the outcome ends the work light: ' + JSON.stringify(await facts(face)) + '; ' + seen.length + ' frames, no board changed size or place');
    // The service ran the command its entry held, by the person's press, and nothing else.
    assert.deepEqual(proves.map((a) => [a.proof, a.seen]), [[quick, PASSES]]);
    const ran = (await item(quick)).last_run;
    assert.deepEqual([ran.who, ran.action, ran.proof.outcome, ran.proof.command], ['you', 'ran', 'passed', PASSES]);

    // A failing proof says its status in its tint.
    const failing = board(breaks).locator('.canvas-board-frame[data-kind=proof]');
    await show(breaks, 'show failing proof');
    await sample();
    await failing.locator('.craft-key').click();
    await waitState(page, '.board-plane > [data-board-key="' + breaks + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'failed');
    assert.match(await facts(failing), /^Failed, exit 1 \S.* \d+ s$/);
    assert.equal(await verdict(failing), 'failed');
    await waitState(page, '.board-plane > [data-board-key="' + breaks + '"]', 'data-live', null);
    await waitAtRest(page);
    assert.equal([...new Set(await frames())].length, 1, 'a board changed its size or place while the failing run came and went');
    const tint = (f) => f.locator('.craft-facts [data-tint]').first().evaluate((e) => getComputedStyle(e).color);
    assert.notEqual(await tint(failing), await tint(face), 'failed and passed share a tint');
    await shoot('5-failed', failing);
    step('a failing proof says ' + JSON.stringify(await facts(failing)));

    // A run the person stops: its terminal is stopped while it runs, and the proof says “Stopped” with its time.
    const stopping = board(long).locator('.canvas-board-frame[data-kind=proof]');
    await show(long, 'show stopped proof');
    await sample();
    await stopping.locator('.craft-key').click();
    await waitState(page, '.board-plane > [data-board-key="' + long + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'running');
    while (!terminals.has(long)) await nextFrames(page, 1);
    const clockTick = await page.evaluate((key) => new Promise((resolve) => {
      const el = document.querySelector('.board-plane > [data-board-key="' + key + '"] .craft-clock');
      const t0 = performance.now();
      const check = () => {
        const text = (el?.textContent || '').trim();
        if (/^0:0[1-9]$/.test(text)) { obs.disconnect(); resolve({ text, measuredMs: performance.now() - t0 }); return true; }
        return false;
      };
      const obs = new MutationObserver(check);
      if (!check()) obs.observe(el, { childList: true, characterData: true, subtree: true });
    }), long);
    assert.match(clockTick.text, /^0:0[1-9]$/, 'the running clock does not count: ' + clockTick.text);
    recordTiming({ check: 'proof', engine: name, movement: 'running clock advances to 0:01', states: [{ state: '0:00', t: 0 }, { state: clockTick.text, t: clockTick.measuredMs }], measuredMs: clockTick.measuredMs, declaredMs: 1000, formula: '1s clock tick' });
    await device('terminal.stop', { id: terminals.get(long) });
    await waitState(page, '.board-plane > [data-board-key="' + long + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'stopped');
    assert.match(await facts(stopping), /^Stopped \S.*(AM|PM|\d)$/);
    assert.equal(await verdict(stopping), 'stopped');
    await waitState(page, '.board-plane > [data-board-key="' + long + '"]', 'data-live', null);
    await waitAtRest(page);
    assert.equal([...new Set(await frames())].length, 1, 'a board changed its size or place while the stopped run came and went');
    await shoot('6-stopped', stopping);
    step('a run whose terminal the person stopped says ' + JSON.stringify(await facts(stopping)));

    // Its command changes: the outcome belonged to the command that ran, and nothing runs.
    const element = (await item(breaks)).element;
    await show(breaks, 'show proof before command change');
    await sample();
    await device('plan.write', { project_id: project, if_rev: null, edit: { kind: 'write', element: { ...element, body: { ...element.body, run: 'exit 0' } }, after: null } });
    await waitState(page, '.board-plane > [data-board-key="' + breaks + '"] .canvas-board-frame[data-kind=proof]', 'data-run', 'changed');
    assert.equal(await facts(failing), 'Not run since its command changed');
    assert.equal(await verdict(failing), 'open');
    await waitAtRest(page);
    const changedFrames = [...new Set(await frames())];
    assert.equal(changedFrames.length, 1, 'a board changed its size or place when the command changed:\n' + changedFrames.join('\n'));
    assert.equal((await item(breaks)).last_run.proof.command, FAILS, 'a write ran the proof');
    await shoot('7-changed', failing);
    step('a changed command says ' + JSON.stringify(await facts(failing)) + ', and nothing ran');

    // The Record: each run is a line with its outcome, which opens to its facts.
    await page.locator('.path-heading .path-up').first().click();
    await page.locator('.board-worktable:not([data-scope])').waitFor();
    await require('./part-list.cjs').chooseView(page, 'Record');
    // “Craft”: each run of a proof is a surface of its own, as the proof on the canvas: who ran what in its head, how it
    // ended with its day, time and how long it took, the verdict in its tile, the command in the well with the mark of
    // who ran it, and the one key, which runs it again.
    const run = (thing) => page.locator('.record-proof-run').filter({ has: page.locator('.craft-statement', { hasText: 'ran “' + thing + '”' }) }).first();
    await run('Plan reads').waitFor();
    const runSaid = async (thing) => (await run(thing).locator('.craft-facts').innerText()).replace(/\s+/g, ' ').trim();
    assert.match(await runSaid('Plan reads'), /^Passed (Today|[A-Z][a-z]{2} \d{1,2}) \d{1,2}:\d\d\s?[AP]M \d+ (s|min)/);
    assert.match(await runSaid('Lock holds'), /^Failed, exit 1 (Today|[A-Z][a-z]{2} \d{1,2}) \d{1,2}:\d\d\s?[AP]M/);
    assert.match(await runSaid('Soak holds'), /^Stopped (Today|[A-Z][a-z]{2} \d{1,2}) \d{1,2}:\d\d\s?[AP]M$/, 'the Record does not say a stopped run stopped');
    assert.deepEqual(await Promise.all(['Plan reads', 'Lock holds', 'Soak holds'].map((t) => run(t).locator(':scope > .craft-head > .craft-tile [data-writer]').getAttribute('data-writer'))),
      ['you', 'you', 'you']);
    assert.deepEqual(await Promise.all(['Plan reads', 'Lock holds'].map((t) => run(t).locator('.craft-facts [data-tint]').first().getAttribute('data-tint'))), ['passed', 'failed']);
    assert.equal(await run('Plan reads').locator('.craft-statement').innerText(), 'You ran “Plan reads”');
    assert.equal(await run('Plan reads').locator(':scope > .craft-well .craft-cut').textContent(), PASSES);
    assert.equal(await run('Plan reads').locator(':scope > .craft-well > .craft-who [data-writer=you]').count(), 1, 'the command does not carry the mark of who ran it');
    assert.equal(await run('Plan reads').locator(':scope > .craft-head .craft-key > span:not([data-sizer])').textContent(), 'Run again');
    assert.equal(await page.locator('.record-run-head, .record-facts, .record-proof-run .record-lines').count(), 0, 'a run of a proof is folded into rows');
    const pairs = await Promise.all(['Plan reads', 'Lock holds', 'Soak holds'].map(async (t) => [t, await runSaid(t)]));
    await shoot('8-record', page.locator('.project-record'));
    step('the Record shows each run of a proof as the proof: ' + pairs.map((p) => p.join(' ')).join('; '));
    assert.deepEqual(errors, [], 'the page reported an error');
    step('the proof check passed.');
  } finally {
    await browser?.close();
    await server.close();
    await core.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
