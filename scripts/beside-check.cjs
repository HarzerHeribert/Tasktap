// “Same page”, the terminal and beside (tapped-work/briefs/same-page.md 3.1 and 3.2): the strip under an agent's
// terminal that says what it put into the plan, Open beside, the pairing of a terminal with the Project pane, and the
// task field that addresses the paired terminal, in the built window with two agents of one project
// (instrument-fixtures.cjs scene('beside')). --webkit runs WebKit. A directory argument keeps photographs of every
// state at 1440 by 900, device scale 2: node scripts/beside-check.cjs output/same-page/beside [--webkit].
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve, open, scene } = require('./motion-pages.cjs');
const { putsFrom } = require('./instrument-fixtures.cjs');
const { rank, scaleOf } = require('./depth.cjs');

const out = process.argv.slice(2).find((a) => !a.startsWith('--'));
const name = engine.name();
const sample = (n) => structuredClone(require('../core/proto/samples/reply-' + n + '.json').ok);

/** The plan service in small: a read waits for the next revision, and seen marks take their entries off `unseen`
 *  and `puts`, as the service's `plan.seen` does (core/src/plan/watch.rs `seen`, which wakes the readers). */
function planService(plan) {
  const { writes, ...first } = structuredClone(plan);
  let page = first, unseen = writes;
  const waiting = [];
  const publish = () => {
    page = { ...page, rev: page.rev + 1, unseen: unseen.map(({ at, record, session }) => ({ at, record, session })), puts: putsFrom(unseen) };
    for (const wake of waiting.splice(0)) wake(page);
  };
  const call = async (call, args = {}) => {
    if (call === 'plan.read') return args.since == null || args.since < page.rev ? page : new Promise((wake) => waiting.push(wake));
    if (call === 'plan.seen') {
      const seen = new Set(args.writes.map((w) => w.record + '\n' + w.at));
      unseen = unseen.filter((w) => !seen.has(w.record + '\n' + w.at));
      publish();
      return {};
    }
    if (call === 'plan.record') return { lines: [], next: null };
    if (call === 'plan.start') return { readme: null, sources: 0, folders: [] };
    if (call === 'plan.facts') return undefined;
    if (['plan.write', 'plan.board_write', 'plan.take_back'].includes(call)) return { rev: page.rev, at: Date.now(), record: 'record-' + call };
    if (call === 'plan.mark' || call === 'plan.write_draft') return { rev: page.rev };
    if (call === 'challenge.read') return { running: null, trial: null, reviewer: null, reviewed: null, changed: false };
    if (call === 'settings.project') return { plan_in_git: true, agents_md: true };
    if (call === 'package.activity') return { runs: [], checks: [], messages: [], choose_reviewer: false };
    if (call === 'registry.watch') return args.since == null ? '1' : new Promise(() => {});
    if (call === 'registry.read') return { ...sample('registry.read'), entries: [], no_part_yet: 0 };
    return null;
  };
  return { call, page: () => page };
}

const VIEW = { width: 1440, height: 900 };
async function start(browser, url, { out: planOut = false, own = false } = {}) {
  const records = scene('beside');
  const ids = records.ids, project = ids.projects.cuegrid;
  if (planOut) records.out = ['plan-' + project];
  const service = planService(records.projectPlan);
  // The plan's own window: host/src/workspace.rs `pop` with the tab project.
  const query = own ? '?project=' + project + '&tab=project' : '';
  delete records.projectPlan;
  const page = await open(browser, { label: 'workspace', records, url, viewport: VIEW, dpr: out ? 2 : 1, projectFixture: service.call, query,
    init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ')' });
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
  if (!query) await page.evaluate((p) => __ws.show(p), project);
  return { page, records, project, A: ids.timer, B: ids.cues, zsh: ids.zsh.terminal, dev: ids.devsrv.terminal };
}
let shot = 0;
async function photograph(page, label) {
  if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(out, `${name}-${String(++shot).padStart(2, '0')}-${label}.png`) });
}
const strip = (page, terminal) => page.locator(`[data-puts="${terminal}"]`);
const paneOf = (page, terminal) => page.evaluate(([p, t]) => __ws.L.paneOf(__ws.layout(p), t)?.id, [page.project, terminal]);
const box = (page, pane) => page.locator(`.pane[data-pane="${pane}"]`).boundingBox();

/** The strip's words whole: nothing runs out of its box, the key stands clear at their right inside the pane, and
 *  every word stands on one line (the sentence breaks between words, never in one). */
async function whole(page, terminal, where) {
  const said = await strip(page, terminal).evaluate((el) => {
    const words = el.querySelector('p.put-words'), key = el.querySelector('button.put-key'), pane = el.closest('.pane');
    const w = words.getBoundingClientRect(), k = key.getBoundingClientRect(), p = pane.getBoundingClientRect();
    const broken = [], texts = [], walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
    for (const n of texts) for (const m of n.textContent.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top)));
      if (tops.size > 1) broken.push(m[0]);
    }
    return { text: words.textContent, cut: words.scrollWidth > words.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1,
      clear: w.right <= k.left + 0.5 || w.bottom <= k.top + 0.5, inside: k.right <= p.right + 0.5 && w.left >= p.left - 0.5, broken,
      thumbs: el.querySelectorAll(':scope > .put-thumbs .put-thumb').length, key: key.textContent };
  });
  assert.ok(!said.cut && said.clear && said.inside, where + ': the words stand whole beside the key ' + JSON.stringify(said));
  assert.deepEqual(said.broken, [], where + ': a word broke across lines');
  return said;
}

/** The task field paired with a terminal, whole: the agent's name is never cut, the words keep room to be typed in,
 *  and every chip stands inside the field with each of its words on one line. Returns the chips' names and rows. */
async function fieldWhole(field, where) {
  const said = await field.evaluate((f) => {
    const cap = f.querySelector('.cap').getBoundingClientRect(), name = f.querySelector('.cap-agent .nm');
    const oneLine = (el) => {
      const broken = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) for (const m of n.textContent.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top))).size > 1) broken.push(m[0]);
      }
      return broken;
    };
    const chips = [...f.querySelectorAll('.about-chip')].map((c) => {
      const r = c.getBoundingClientRect(), n = c.querySelector('.about-name');
      return { name: n.textContent, broken: oneLine(n), whole: n.scrollWidth <= n.clientWidth + 1 && c.scrollWidth <= c.clientWidth + 1,
        inside: r.left >= cap.left - 0.5 && r.right <= cap.right + 0.5 && r.top >= cap.top - 0.5 && r.bottom <= cap.bottom + 0.5, top: Math.round(r.top) };
    });
    const waits = f.querySelector('.cap-waits');
    return { name: name.scrollWidth <= name.clientWidth + 1, field: f.querySelector('textarea').getBoundingClientRect().width, chips,
      waits: waits && { broken: oneLine(waits), inside: waits.getBoundingClientRect().right <= cap.right + 0.5 } };
  });
  assert.ok(said.name, where + ': the agent\'s name stands whole');
  assert.ok(said.field >= 120, where + ': the words keep room ' + said.field);
  assert.ok(said.chips.every((c) => c.whole && c.inside && !c.broken.length), where + ': every chip whole inside the field ' + JSON.stringify(said.chips));
  if (said.waits) assert.ok(!said.waits.broken.length && said.waits.inside, where + ': the waiting sentence whole ' + JSON.stringify(said.waits));
  return said.chips;
}

async function check(browser, url) {
  const s = await start(browser, url);
  const { page, project, A, B } = s;
  page.project = project;
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform) || /Mac OS X/.test(navigator.userAgent));
  const chord = mac ? '⇧⌘U' : 'Ctrl+Shift+Y';

  // 3.1: the strip under each agent's terminal, from the service's record, the key with its chord.
  await strip(page, A.terminal).waitFor();
  await strip(page, B.terminal).waitFor();
  const a = await whole(page, A.terminal, 'Claude Code at full width');
  assert.equal(a.text, 'Claude Code put 3 things, set 1 rule and made 1 assumption in Rehearsal timer');
  assert.equal(a.thumbs, 3, 'three thumbnails of the newest entries');
  // “Keys that say their outcome”: the key names what opens and where.
  assert.equal(a.key, 'Open the plan beside' + chord);
  assert.equal(await strip(page, A.terminal).locator('button.put-key').getAttribute('title'), 'Opens Rehearsal timer in the plan beside this terminal');
  // Depth by rank: the strip's key is an ordinary key, its ring, top highlight and contact shadow; pressed it turns over.
  const putKey = strip(page, A.terminal).locator('button.put-key');
  assert.equal(rank(await putKey.evaluate((k) => getComputedStyle(k).boxShadow)), 'key', 'the strip\'s key is an ordinary key');
  const kb = await putKey.boundingBox();
  await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(220);
  const pressed = await putKey.evaluate((k) => { const s = getComputedStyle(k); return { shadow: s.boxShadow, transform: s.transform }; });
  await page.mouse.move(2, 2);
  await page.mouse.up();
  assert.equal(rank(pressed.shadow), 'pressed', 'the strip\'s key pressed ' + pressed.shadow);
  assert.ok(Math.abs(scaleOf(pressed.transform) - 0.97) < 0.005, 'the strip\'s key pressed is scaled ' + pressed.transform);
  const b = await whole(page, B.terminal, 'Codex at full width');
  assert.equal(b.text, 'Codex put 3 things in Cue sheet export and 1 other part');
  assert.equal(await strip(page, s.zsh).count(), 0, 'a shell has no strip');
  await photograph(page, 'strip');

  // Narrow panes: the thumbnails go first, then "and M other parts"; the words are never cut down to 360 px.
  const original = await page.evaluate((p) => structuredClone(__ws.layout(p)), project);
  const deck = await page.locator('.deck').evaluate((d) => d.clientWidth);
  for (const width of [720, 480, 360]) {
    const ratio = (width / (deck - 1)) * 100;
    await page.evaluate(([p, ratio, l, A, B, zsh, dev]) => __ws.setLayout(p, { ...l, tree: { id: 's1', axis: 'y', ratio: 50,
      first: { id: 's2', axis: 'x', ratio, first: { id: 'pa', tabs: [A], active: A }, second: { id: 'pz', tabs: [zsh, dev], active: zsh } },
      second: { id: 's3', axis: 'x', ratio, first: { id: 'pb', tabs: [B], active: B }, second: { id: 'pp', tabs: ['project'], active: 'project' } } } }, false),
    [project, ratio, original, A.terminal, B.terminal, s.zsh, s.dev]);
    await page.waitForFunction((w) => Math.abs(document.querySelector('.pane[data-pane="pa"]').getBoundingClientRect().width - w) < 1.5, width);
    await page.waitForTimeout(150);
    const na = await whole(page, A.terminal, `Claude Code at ${width} px`), nb = await whole(page, B.terminal, `Codex at ${width} px`);
    assert.equal(na.text, a.text, `Claude Code's sentence stays whole at ${width} px`);
    if (width === 360) {
      assert.equal(na.thumbs, 0, 'at 360 px the thumbnails go first');
      assert.equal(nb.thumbs, 0);
      assert.equal(nb.text, 'Codex put 3 things in Cue sheet export', 'then "and M other parts" goes');
      await photograph(page, 'strip-360');
    }
  }
  await page.evaluate(([p, l]) => __ws.setLayout(p, l, false), [project, original]);

  // Only one strip under a pane: a question of its session stands in its place.
  const question = { id: await page.evaluate(() => __ws.uuid7()), rev: 500, thought_id: A.thought, session_id: A.session, turn: 1, source: 'agent',
    prompt: 'Should the paused digits dim to half or stay at full brightness?', detail: null, reply_via: 'core', state: 'open', answer: null, kind: 'confirm' };
  await page.evaluate((q) => __fake.push({ t: 'change', rev: 501, sets: [{ c: 'questions', put: [q] }] }), question);
  await page.locator(`.pane[data-pane="pa"] .strip.attn`).waitFor();
  assert.equal(await strip(page, A.terminal).count(), 0, 'the question strip stands alone under its terminal');
  await page.evaluate((id) => __fake.push({ t: 'change', rev: 502, sets: [{ c: 'questions', del: [id] }] }), question.id);
  await strip(page, A.terminal).waitFor();

  // Open beside from the strip: Project in a pane at the terminal's right, 60 % of its width; the pairing; the part.
  const before = await box(page, 'pa');
  await strip(page, A.terminal).locator('button.put-key').click();
  await page.waitForFunction((p) => !!__ws.besideOf(p), project);
  const paired = await page.evaluate((p) => __ws.besideOf(p), project);
  assert.deepEqual(paired, { terminal: A.terminal, session: A.session }, 'Open beside pairs the terminal with the Project pane');
  const home = await paneOf(page, A.terminal), plan = await paneOf(page, 'project');
  assert.equal(home, 'pa', 'the terminal keeps its pane');
  const [t, p] = [await box(page, home), await box(page, plan)];
  assert.ok(Math.abs(p.x - (t.x + t.width + 1)) < 1.5 && Math.abs(p.y - t.y) < 1, 'Project stands at the terminal\'s right ' + JSON.stringify({ t, p }));
  assert.ok(Math.abs(p.width - (before.width - 1) * 0.6) < 1.5, 'Project takes 60 % of the terminal\'s width ' + JSON.stringify({ before, p }));
  assert.equal(await page.evaluate((p) => __ws.layout(p).selected, project), home, 'the terminal\'s pane stays selected');
  await page.waitForFunction((pane) => document.activeElement?.closest('.pane')?.dataset.pane === pane && document.activeElement.matches('.xterm-helper-textarea'), home);
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', project);
  await page.locator(`.pane[data-pane="${plan}"] .project-page h1`, { hasText: 'Rehearsal timer' }).waitFor();
  // Opening the part saw what Claude Code put there: its strip goes; Codex's stays.
  await strip(page, A.terminal).waitFor({ state: 'detached' });
  assert.equal(await strip(page, B.terminal).count(), 1);
  const field = page.locator(`.pane[data-pane="${plan}"] .project-composer`);
  await field.locator('form[data-beside]').waitFor();
  await photograph(page, 'open-beside');

  // 3.2: the task field addresses the paired terminal: the agent's mark, its name and the terminal's title; the part
  // as the one chip while nothing is selected inside it; the key says where the words go.
  assert.equal(await field.locator('.cap-agent .nm').textContent(), 'Claude Code');
  assert.equal(await field.locator('.cap-agent .tt').textContent(), 'Make the rehearsal timer readable on mobile');
  assert.equal(await field.locator('.cap-agent svg.amark').count(), 1, 'the agent\'s own mark stands in the who-place');
  assert.deepEqual(await field.locator('.about-chip .about-name').allTextContents(), ['Rehearsal timer']);
  await fieldWhole(field, 'one chip');
  const input = field.locator('#capture-input');
  await input.fill('dim the paused digits to half');
  assert.equal(await field.locator('button[type=submit] .capture-action').textContent(), 'Send to terminal');
  await photograph(page, 'paired-one-chip');
  await input.press('Enter');
  await page.waitForFunction(() => window.__fake.sent?.text === 'dim the paused digits to half');
  let sent = await page.evaluate(() => window.__fake.sent);
  assert.equal(sent.session_id, A.session, 'the words go to the paired terminal\'s session');
  assert.deepEqual(sent.about, ['part/timer'], 'about the part, one reference line');
  assert.equal(sent.board_context, undefined, 'nothing of the board\'s selection brief');
  assert.equal(sent.work_at, undefined);

  // Three selected entries: three chips that wrap and are never cut, sent as three references.
  const three = ['states/timer/paused', 'decided/timer-width', 'assumed/timer-font'];
  for (const width of [VIEW.width, 900, 640]) {
    await page.setViewportSize({ width, height: VIEW.height });
    await page.evaluate(([p, keys]) => __ws.selectBoard(p, keys), [project, three]);
    await field.locator('.about-chip').nth(2).waitFor();
    await page.waitForTimeout(100);
    const chips = await fieldWhole(field, `three chips at ${width} px`);
    assert.deepEqual(chips.map((c) => c.name), ['Paused', 'The digits keep one width', 'The font has tabular figures']);
    if (width === VIEW.width) {
      await input.fill('the rule and the assumption both hold for the paused state');
      await photograph(page, 'paired-three-chips');
    } else if (width === 640) assert.ok(new Set(chips.map((c) => c.top)).size > 1, 'at 640 px the chips wrap ' + JSON.stringify(chips));
  }
  await page.setViewportSize(VIEW);
  await input.fill('the rule and the assumption both hold for the paused state');
  await input.press('Enter');
  await page.waitForFunction(() => window.__fake.sent?.text === 'the rule and the assumption both hold for the paused state');
  sent = await page.evaluate(() => window.__fake.sent);
  assert.deepEqual(sent.about, three, 'one reference per selected entry');
  assert.equal(sent.board_context, undefined);
  assert.deepEqual(await field.locator('.about-chip .about-name').allTextContents(), ['Rehearsal timer'], 'sent, the selection empties');

  // While the session waits for an answer to its own question, the field keeps the words, sends nothing and says so.
  await page.evaluate((q) => __fake.push({ t: 'change', rev: 503, sets: [{ c: 'questions', put: [q] }] }), question);
  await field.locator('form[data-waits]').waitFor();
  assert.equal(await field.locator('.cap-waits').textContent(), 'Claude Code waits for an answer in its terminal.');
  assert.equal(await field.locator('button[type=submit]').count(), 0, 'no key sends while the agent waits');
  const captures = () => page.evaluate(() => window.__fake.calls.filter((c) => c === 'thought.capture').length);
  const count = await captures();
  await input.fill('make the paused state amber');
  await input.press('Enter');
  await page.waitForTimeout(300);
  assert.equal(await captures(), count, 'Return sends nothing while the agent waits');
  assert.equal(await input.inputValue(), 'make the paused state amber', 'the words stay in the field');
  await fieldWhole(field, 'while the agent waits');
  await photograph(page, 'waits');
  await page.evaluate((id) => __fake.push({ t: 'change', rev: 504, sets: [{ c: 'questions', del: [id] }] }), question.id);
  await field.locator('form[data-beside]:not([data-waits]) button[type=submit]').waitFor();
  await input.fill('');

  // The key again from the paired terminal, with nothing new to show: the same pane shows the part the agent last
  // wrote to; nothing moves and the keyboard stays in the terminal.
  const arranged = JSON.stringify(await page.evaluate((p) => __ws.layout(p).tree, project));
  await page.evaluate((p) => { __ws.planFor(p).review = undefined; }, project);
  await page.locator(`.pane[data-pane="${home}"] .term:not([hidden]) .xterm-helper-textarea`).focus();
  await page.keyboard.press(mac ? 'Meta+Shift+KeyU' : 'Control+Shift+KeyY');
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', project);
  assert.equal(JSON.stringify(await page.evaluate((p) => __ws.layout(p).tree, project)), arranged, 'a paired Project pane stays where it stands');
  assert.equal(await page.evaluate((p) => __ws.layout(p).selected, project), home);
  assert.equal(await page.evaluate(() => document.activeElement?.closest('.pane')?.dataset.pane), home, 'the keyboard stays in the terminal');

  // The second terminal takes Project over: Project moves to its right, the first terminal fills its row again.
  await strip(page, B.terminal).locator('button.put-key').click();
  await page.waitForFunction(([p, s]) => __ws.besideOf(p)?.session === s, [project, B.session]);
  const second = await paneOf(page, B.terminal), moved = await paneOf(page, 'project');
  const [tb, pb, ta] = [await box(page, second), await box(page, moved), await box(page, home)];
  assert.ok(Math.abs(pb.x - (tb.x + tb.width + 1)) < 1.5 && Math.abs(pb.y - tb.y) < 1, 'Project stands at the second terminal\'s right');
  assert.ok(Math.abs(ta.width - (await page.locator('.deck').evaluate((d) => d.clientWidth))) < 1.5, 'the first terminal fills its row again');
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/export', project);
  const second_field = page.locator(`.pane[data-pane="${moved}"] .project-composer`);
  await second_field.locator('form[data-beside]').waitFor();
  assert.equal(await second_field.locator('.cap-agent .nm').textContent(), 'Codex');
  assert.equal(await second_field.locator('.cap-agent .tt').textContent(), 'Export the cue sheet as PDF');
  await photograph(page, 'takes-over');

  // The pairing ends when Project moves; a shell has no agent session and pairs to nothing.
  await page.evaluate(([p, pane]) => __ws.setLayout(p, __ws.L.move(__ws.layout(p), 'project', pane)), [project, home]);
  assert.equal(await page.evaluate((p) => __ws.besideOf(p), project), undefined, 'moving Project ends the pairing');
  await page.locator('.project-composer form:not([data-beside])').waitFor();
  await page.evaluate(([p, pane, zsh]) => __ws.setLayout(p, __ws.L.open(__ws.layout(p), zsh, pane)), [project, home, s.zsh]);
  await page.evaluate(() => __ws.command('open-beside'));
  await page.waitForFunction(([p, zsh]) => { const l = __ws.layout(p), t = __ws.L.paneOf(l, zsh), r = __ws.L.paneOf(l, 'project'); return t && r && t.id !== r.id; }, [project, s.zsh]);
  assert.equal(await page.evaluate((p) => __ws.besideOf(p), project), undefined, 'a shell pairs to nothing');
  assert.equal(await page.evaluate((p) => __ws.planFor(p).review, project), undefined, 'with nothing written from there, Project opens at the board');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // The plan in its own window: the key brings that window forward at what the agent put there; that window shows it.
  const w = await start(browser, url, { out: true });
  await strip(w.page, w.A.terminal).waitFor();
  const layoutBefore = JSON.stringify(await w.page.evaluate((p) => __ws.layout(p), w.project));
  await strip(w.page, w.A.terminal).locator('button.put-key').click();
  await w.page.waitForFunction(() => window.__fake.windows?.some((x) => x.do === 'front' && x.tab === 'project'));
  const front = await w.page.evaluate(() => window.__fake.windows.find((x) => x.do === 'front'));
  assert.deepEqual({ ...front, at: JSON.parse(front.at.slice('beside:'.length)) },
    { do: 'front', project: w.project, tab: 'project', at: { project: w.project, key: 'assumed/timer-font', part: 'part/timer' }, focus: false },
    'the plan\'s own window comes forward without taking the keyboard from the terminal');
  assert.ok(front.at.startsWith('beside:'));
  assert.equal(JSON.stringify(await w.page.evaluate((p) => __ws.layout(p), w.project)), layoutBefore, 'the terminals\' window keeps its arrangement');
  assert.deepEqual(w.page.errors, []);
  await w.page.context().close();
  const own = await start(browser, url, { own: true });
  await own.page.locator('.project-page').waitFor();
  const at = 'beside:' + JSON.stringify({ ...JSON.parse(front.at.slice('beside:'.length)), project: own.project });
  await own.page.evaluate((at) => __fake.emit({ do: 'focus', at }), at);
  await own.page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', own.project);
  await own.page.locator('.project-page h1', { hasText: 'Rehearsal timer' }).waitFor();
  await photograph(own.page, 'plan-window');
  assert.deepEqual(own.page.errors, []);
  await own.page.context().close();
}

(async () => {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    await check(browser, server.url);
    console.log(name + ' passed the strip under a terminal, Open the plan beside, the pairing and the task field addressed to the paired terminal.');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
