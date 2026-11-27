// The weights (docs: a ladder of Light, Standard and Heavy for each agent), as pictures and as checks, from ui/dist in
// headless Chromium on the fixture records the other picture scripts use, dark, at 2x, no host: Settings › Agents with an
// opened row, its ladder empty and filled; the Composer without the weight control (an empty ladder) and with it, in the
// agent control's form and size, and with its list open; the session's sheet with its "Model" line. And what holds:
// - an agent Tasktap knows no way to give a model has no ladder in its row; the ladder's lines are Light, Standard and
//   Heavy, each a Model and an Effort field (Effort only where Tasktap can pass one), every empty field's placeholder the agent's own, and
//   Claude Code's three aliases offered as suggestions (a datalist), no other agent's any name; the foot says the line's sentence while a field has the keyboard, and
//   says the person's own start command wins where that names a model; a field typed in and left is `put prefs
//   agent_weights`, an empty line gone;
// - the agent menu has a weight only while the chosen agent has a line filled, never in the notch; it leaves the
//   task field at its original width; ⌘L opens its list; a weight chosen goes
//   with that task alone (`thought.capture {weight}`) and the control says Standard again once it is sent;
// - the session's sheet has the line "Model" only where a model or an effort was set, and no "·" anywhere in it.
// usage: node scripts/weights-shots.cjs <outdir>   (ui/dist must be built; exit status 1 on a failure)
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');

const out = path.resolve(process.argv[2] || 'weights');
fs.mkdirSync(out, { recursive: true });
const failures = [];
const expect = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));

const LADDER = [
  { agent: 'claude', weight: 'light', model: 'haiku', effort: 'low' },
  { agent: 'claude', weight: 'heavy', model: 'opus', effort: 'high' },
];
const pref = (id, value) => ({ id, rev: 9, value });

/** The scene with Claude Code and Codex that give a model and an effort, and OpenCode that Tasktap knows no way to give one. */
function records(prefs = []) {
  const r = scene('busy');
  const base = r.agents[0];
  r.agents = [
    { ...base, passes: { effort: true, model_named: false, effort_named: false } },
    { ...base, id: 'codex', name: 'Codex', program: 'codex', version: '0.9.2', identity: null, rev: 6 },
    { ...base, id: 'opencode', name: 'OpenCode', program: 'opencode', version: '1.4.0', identity: null, passes: null, rev: 6 },
  ];
  r.prefs = [...(r.prefs || []).filter((p) => !prefs.some((q) => q.id === p.id)), pref('route_by', null), ...prefs];
  return r;
}

async function ready(page) {
  await page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
}
async function settings(page) {
  await ready(page);
  await page.evaluate(() => ((window.__ws.ui.sheet = { kind: 'settings', at: 'agents' }), window.__motion.redraw()));
  await page.waitForSelector('.set-pane .line.ag');
  await page.waitForTimeout(400);
}
const sheet = (page, name) => page.locator('.sheet').screenshot({ path: path.join(out, `${name}.png`) });
const near = (page, sel, name, pad = 20) => page.locator(sel).first().boundingBox().then((b) => page.screenshot({
  path: path.join(out, `${name}.png`), clip: { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + 2 * pad, height: b.height + 2 * pad } }));
const prefOf = (page, id) => page.evaluate((i) => JSON.stringify((window.__fake.records.prefs || []).find((p) => p.id === i)?.value ?? null), id);
const ladderRows = (page, agent) => page.locator(`.set-pane .line.ag[data-agent=${agent}] + .ag-d .set:has(> .t:text-is("Light")), .set-pane .line.ag[data-agent=${agent}] + .ag-d .set:has(> .t:text-is("Standard")), .set-pane .line.ag[data-agent=${agent}] + .ag-d .set:has(> .t:text-is("Heavy"))`);
/** What a person reads, and what a screen reader is told, in the parts matching `sel`: no "·", no ring. */
const plain = (page, sel) => page.evaluate((s) => {
  const roots = [...document.querySelectorAll(s)];
  const said = roots.flatMap((r) => [r, ...r.querySelectorAll('[aria-label], [title], [placeholder]')]).map((e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('placeholder')].join(' '));
  return { dots: `${roots.map((r) => r.innerText).join(' ')} ${said.join(' ')}`.includes('·'), rings: roots.reduce((n, r) => n + r.querySelectorAll('.ring-o').length, 0) };
}, sel);
const hint = (page) => page.locator('.sh-hint').textContent();

async function agentsPane(browser, url) {
  let page = await open(browser, { label: 'workspace', records: records(), url, dpr: 2 });
  await settings(page);
  await page.locator('.line.ag[data-agent=claude] .chev').click();
  await page.locator('.line.ag[data-agent=opencode] .chev').click();
  await page.waitForTimeout(200);
  expect(await ladderRows(page, 'claude').count() === 3, 'Claude Code: its opened row has the three lines of its ladder');
  const names = await ladderRows(page, 'claude').locator('> .t').allTextContents();
  expect(names.join() === 'Light,Standard,Heavy', `the lines are Light, Standard, Heavy (${names})`);
  const fields = await ladderRows(page, 'claude').first().locator('.fld').evaluateAll((els) => els.map((e) => [e.querySelector('span').textContent, e.querySelector('input').placeholder]));
  expect(JSON.stringify(fields) === JSON.stringify([['Model', "Claude Code's own"], ['Effort', "Claude Code's own"]]), `Light has a Model and an Effort field, both saying Claude Code's own (${JSON.stringify(fields)})`);
  const alias = await page.evaluate(() => [...document.querySelectorAll('.ag-d datalist')].map((d) => [d.id, [...d.options].map((o) => o.value).join()]));
  expect(JSON.stringify(alias) === JSON.stringify([['claude-models', 'haiku,sonnet,opus']]), `Claude Code's three aliases are suggestions of its Model fields, no other agent has any (${JSON.stringify(alias)})`);
  expect(await ladderRows(page, 'claude').locator('.fld input[list=claude-models]').count() === 3, 'each of its Model fields offers them');
  expect(await ladderRows(page, 'opencode').count() === 0, 'OpenCode, which Tasktap knows no way to give a model, has no ladder');
  const at = await plain(page, '.set-pane');
  expect(!at.dots && at.rings === 0, `no "·", no ring in the opened rows (${JSON.stringify(at)})`);
  expect(await hint(page) === '', 'the foot is empty at rest');
  await sheet(page, 'agent-row-ladder-empty');
  await ladderRows(page, 'claude').first().locator('input').first().focus();
  await page.waitForTimeout(150);
  expect(await hint(page) === 'The model and the effort Claude Code starts a light task with; leave a field empty for Claude Code\'s own.', `the foot says what a line is while its field has the keyboard ("${await hint(page)}")`);
  // Typed and left: kept; emptied: gone.
  const field = (w, n) => ladderRows(page, 'claude').nth(w).locator('input').nth(n);
  for (const [w, n, text] of [[0, 0, 'haiku'], [0, 1, 'low'], [2, 0, 'opus'], [2, 1, 'high']]) {
    await field(w, n).fill(text);
    await page.keyboard.press('Tab');
  }
  const kept = JSON.parse(await prefOf(page, 'agent_weights'));
  expect(JSON.stringify(kept.map((l) => [l.agent, l.weight, l.model, l.effort])) === JSON.stringify([['claude', 'light', 'haiku', 'low'], ['claude', 'heavy', 'opus', 'high']]), `the ladder is kept as typed (${JSON.stringify(kept)})`);
  await page.mouse.move(2, 2);
  await page.locator('.sheet').click({ position: { x: 4, y: 4 } });
  await page.waitForTimeout(200);
  await sheet(page, 'agent-row-ladder-filled');
  await field(2, 0).fill('');
  await field(2, 1).fill('');
  await page.keyboard.press('Tab');
  expect((JSON.parse(await prefOf(page, 'agent_weights')) || []).length === 1, 'a line with both fields empty is gone');
  await page.context().close();
  // The person's own start command names a model: the foot says it wins.
  const r = records([pref('agent_commands', [{ agent: 'claude', command: 'claude --model opus' }])]);
  r.agents[0].passes.model_named = true;
  page = await open(browser, { label: 'workspace', records: r, url, dpr: 2 });
  await settings(page);
  await page.locator('.line.ag[data-agent=claude] .chev').click();
  await ladderRows(page, 'claude').nth(1).locator('input').first().focus();
  await page.waitForTimeout(150);
  expect(await hint(page) === 'The command that starts Claude Code names a model, so Claude Code runs on that at every weight.', `the foot says the command's model wins ("${await hint(page)}")`);
  await page.context().close();
}

// Foundry changes 13 and 14. The ladder lives in the agent menu; the selected
// weight is sent once and opening the next task restores Standard.
async function composer(browser, url) {
  const widths = [];
  for (const useLadder of [false, true]) {
    const r = records(useLadder ? [pref('agent_weights', LADDER)] : []);
    const project = r.projects.find(p => p.kind === 'folder' && p.open);
    const page = await open(browser, {label:'workspace', records:r, url, dpr:2,
      init:'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project.id) + ')'});
    await ready(page);
    const launch = page.locator('.bar .newt');
    await launch.click();
    const field = page.getByRole('dialog').locator('#capture-input');
    const agent = page.locator('.sheet .cap>.cap-agent');
    await field.fill('tidy the export menu');
    widths.push(await field.evaluate(el => el.clientWidth));
    expect(await agent.locator('kbd').count() === 0 && await page.locator('.cap-weight').count() === 0,
      'the resting Composer shows the product mark and name without a shortcut or weight');
    await near(page,'.sheet .capture','composer-' + (useLadder ? 'with' : 'without'));
    await agent.click();
    const weight = page.locator('.agent-list .cap-weight');
    expect(await weight.count() === +useLadder, 'a task weight exists in the agent menu only with a configured ladder');
    if (useLadder) {
      expect(await weight.locator('.nm').innerText() === 'Standard', 'the first task starts at Standard');
      await weight.click();
      const list = page.getByRole('listbox',{name:'Weight of this task'});
      expect((await list.getByRole('option').allInnerTexts()).map(t=>t.replace(/\s+/g,' ').trim()).join('|')
        === "Light haiku, low effort|Standard Claude Code's own|Heavy opus, high effort", 'all three configured weight rows are readable');
      await near(page,'.sheet .capture','composer-list');
      await list.getByRole('option',{name:/Heavy/}).click();
      await field.press('Meta+j');
      expect(await weight.getAttribute('data-weight') === 'heavy', 'the agent menu remembers the chosen task weight');
      await near(page,'.sheet .capture','composer-heavy');
      await page.keyboard.press('Escape');
      await field.press('Enter');
      await page.waitForFunction(()=>__fake.sent?.text==='tidy the export menu');
      expect(await page.evaluate(()=>__fake.sent.weight) === 'heavy','the captured task carries Heavy');
      await page.getByRole('dialog').waitFor({state:'detached'});
      await launch.click();
      await field.fill('and the file menu');
      await field.press('Meta+l');
      expect((await page.locator('.weight-list [aria-selected=true]').innerText()).includes('Standard'), 'the next task starts at Standard');
      await page.keyboard.press('Escape');
      await field.press('Enter');
      await page.waitForFunction(()=>__fake.sent?.text==='and the file menu');
      expect(await page.evaluate(()=>__fake.sent.weight) === undefined,'the next task has no weight override');
    }
    await page.context().close();
  }
  expect(Math.abs(widths[0] - widths[1]) < 1, 'configuring a weight takes no width from the handoff');
  const notch = await open(browser, {label:'notch', records:records([pref('agent_weights', LADDER)]), url, dpr:2});
  await notch.evaluate(()=>__fake.emit({do:'capture'}));
  await notch.waitForFunction(() => __fake.shown?.at === 'capture:new-task');
  expect(await notch.locator('.capture,.cap-weight').count() === 0, 'the notch opens New task in the workspace');
  await notch.context().close();
}

async function session(browser, url) {
  const r = records();
  const s = r.sessions[0];
  Object.assign(s, { model: 'haiku', effort: 'low', weight: 'light' });
  const plainOne = r.sessions[1];
  let page = await open(browser, { label: 'workspace', records: r, url, dpr: 2 });
  await ready(page);
  await page.evaluate((id) => ((window.__ws.ui.sheet = { kind: 'session', id }), window.__motion.redraw()), s.id);
  await page.waitForSelector('.sx .line');
  await page.waitForTimeout(400);
  const lines = await page.locator('.sx .list .line').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  expect(lines.some((l) => l === 'Model Light, haiku, low effort'), `the session's sheet has the line "Model" with the weight, the model and the effort (${JSON.stringify(lines)})`);
  expect(!(await page.locator('.sheet').innerText()).includes('·'), 'no "·" in the session\'s sheet');
  await sheet(page, 'session-model');
  await page.context().close();
  page = await open(browser, { label: 'workspace', records: r, url, dpr: 2 });
  await ready(page);
  await page.evaluate((id) => ((window.__ws.ui.sheet = { kind: 'session', id }), window.__motion.redraw()), plainOne.id);
  await page.waitForSelector('.sx .line');
  expect(await page.locator('.sx .list .line:has(.t:text-is("Model"))').count() === 0, 'a session started with no model or effort has no "Model" line');
  await page.context().close();
}

async function main() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await chromium.launch({ headless: true });
  try {
    await agentsPane(browser, server.url);
    await composer(browser, server.url);
    await session(browser, server.url);
  } finally {
    await browser.close();
    await server.close();
  }
  if (failures.length) (console.log(`\n${failures.length} FAILED`), process.exit(1));
  console.log('\nall ok');
}
main().catch((e) => (console.error(e), process.exit(1)));
