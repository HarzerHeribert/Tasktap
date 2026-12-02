#!/usr/bin/env node
// “Depth by rank”: photographs of a real plan's surfaces and of every rank of key. A copy of the plan at `--plan
// <project root>` is served by a real service (`--core <tasktap>`, else the fixture core) on a throwaway data folder,
// and the built window (`ui/dist`) shows it in Chromium and WebKit at 1440 by 900, device scale 2: the project board,
// a docked row selected with its floating key, the List with a part opened, the Rules with a rule selected, the Record
// with a run opened, the canvases of the named parts with an entry opened from a badge, and the task field with words
// in it. Then, at device scale 4, each rank of key and surface at rest, under the pointer and pressed, cut out with a
// margin, into `--out <folder>/keys/`, and one sheet per engine (`keys-<engine>.png`) that lays them side by side.
// --keys-only leaves out the views and photographs the keys alone.
//   node scripts/depth-shots.cjs --plan ~/projects/tapped-review --out output/same-page/style/b/before
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { temporaryFolder } = require('./test-folder.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const plan = arg('--plan'), core = arg('--core') ?? process.env.TASKTAP_FIXTURE_CORE, out = path.resolve(arg('--out', 'output/same-page/style/b'));
const engines = arg('--engines', 'chromium,webkit').split(',');
const dist = path.resolve(arg('--dist', path.join(__dirname, '../ui/dist')));
const PARTS = arg('--parts', 'core,board,challenges,workspace-window,site').split(',').filter(Boolean);
const VIEW = { width: 1440, height: 900 };
if (!plan) throw new Error('Name the project to photograph with --plan <project root>.');

const settle = (page) => page.evaluate(() => new Promise((done) => {
  let last = '', still = 0, n = 0;
  const tick = () => {
    const plane = document.querySelector('.board-plane');
    const now = plane ? getComputedStyle(plane).transform + '|' + [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top + e.offsetWidth).join() : '';
    const ready = [...document.querySelectorAll('.board-plane img')].every((i) => i.complete) && !document.querySelector('.canvas-diagram-wait');
    still = now === last && ready ? still + 1 : 0;
    last = now;
    if (still >= 6 || ++n > 600) done();
    else requestAnimationFrame(tick);
  };
  tick();
}));

async function windowOf(browser, service, project, root, shown, dpr) {
  const conn = await service.connect();
  const call = (n, a) => {
    if (n !== 'fixture.file') return conn(n, a);
    if (!a.path.startsWith(root + path.sep) || !fs.existsSync(a.path)) return null;
    const bytes = fs.readFileSync(a.path);
    return { kind: { pdf: 'pdf', html: 'html', svg: 'svg', gif: 'gif', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', png: 'png' }[path.extname(a.path).slice(1).toLowerCase()] ?? 'text',
      b64: bytes.toString('base64'), stamp: require('node:crypto').createHash('sha256').update(bytes).digest('hex') };
  };
  const tab = await open(browser, { label: 'workspace', records: shown, url: windowOf.url, viewport: VIEW, dpr, projectFixture: call, query: '?project=' + project + '&tab=project',
    init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ')' });
  tab.setDefaultTimeout(20000);
  await tab.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
  await tab.locator('.project-board').waitFor();
  await settle(tab);
  return tab;
}
const view = async (tab, name) => {
  await tab.locator('nav[aria-label="Plan view"] button', { hasText: name }).first().click();
  await tab.waitForTimeout(700);
};
const toBoard = async (tab) => {
  const back = tab.locator('nav[aria-label="Plan view"] button', { hasText: 'Board' });
  if (await back.count()) await back.first().click();
  else await tab.locator('.path-heading .path-up').first().click();
  await tab.locator('.board-worktable:not([data-scope])').waitFor();
  await settle(tab);
};
async function openPart(tab, project, key) {
  for (let attempt = 0; ; attempt++) {
    await tab.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, key]);
    await tab.waitForTimeout(800);
    await settle(tab);
    try { await tab.locator('.board-plane > [data-board-key="' + key + '"] .board-card').first().dblclick({ timeout: 8000 }); break; }
    catch (e) { if (attempt) throw e; await tab.keyboard.press('Escape'); }
  }
  await tab.locator('.board-worktable[data-scope="' + key + '"]').waitFor({ timeout: 5000 }).catch(() => {});
  await settle(tab);
}
async function leavePart(tab) {
  for (let i = 0; i < 4 && await tab.locator('.board-worktable[data-scope]').count(); i++) { await tab.locator('.project-board').focus(); await tab.keyboard.press('Escape'); await tab.waitForTimeout(150); }
  await tab.locator('.board-worktable:not([data-scope])').waitFor();
  await settle(tab);
}
const typeWords = async (tab) => {
  const field = tab.locator('.project-composer textarea').first();
  if (!(await field.count())) return false;
  await field.click();
  await field.fill('Draw the states of the strip under a terminal.');
  await tab.waitForTimeout(200);
  return true;
};

/** A docked row, else a part's card, selected: the floating key stands at it. */
async function selectOne(tab) {
  const docked = tab.locator('.board-plane .dock-entry').first();
  const card = tab.locator('.board-plane .board-thing:has(.part-card) > .board-card').first();
  const thing = (await docked.count()) ? docked : card;
  if (!(await thing.count())) return false;
  await thing.click();
  await tab.waitForTimeout(500);
  return true;
}
/** The views at device scale 2. */
async function views(tab, name, project) {
  const shot = async (label) => {
    await tab.mouse.move(2, 2);
    await settle(tab);
    await tab.waitForTimeout(300);
    const file = path.join(out, label + '-' + name + '.png');
    await tab.screenshot({ path: file });
    console.log(file);
  };
  await shot('top');
  if (await selectOne(tab)) { await shot('top-selected'); await tab.keyboard.press('Escape'); }
  await view(tab, 'List');
  const part = tab.locator('.outline-button[data-outline=part][data-filled]').first();
  if (await part.count()) { await part.click(); await tab.waitForTimeout(500); }
  await shot('top-list');
  await toBoard(tab);
  await view(tab, 'Rules');
  await shot('top-rules');
  const rule = tab.locator('.rule-row .rule-select').first();
  if (await rule.count()) { await rule.click(); await tab.waitForTimeout(600); await shot('top-rules-selected'); }
  await toBoard(tab);
  await view(tab, 'Record');
  const run = tab.locator('.record-run-head .record-row').first();
  if (await run.count()) { await run.click(); await tab.waitForTimeout(500); }
  await shot('top-record');
  await toBoard(tab);
  for (const slug of PARTS) {
    await openPart(tab, project, 'part/' + slug);
    if (!(await tab.locator('.board-worktable[data-scope="part/' + slug + '"]').count())) { await shot(slug + '-list'); await tab.keyboard.press('Escape'); continue; }
    await shot(slug);
    const badge = tab.locator('.canvas-caption .canvas-badge, .canvas-board .canvas-badge').first();
    if (await badge.count()) { await badge.click(); await tab.locator('.canvas-entry').waitFor(); await tab.waitForTimeout(500); await shot(slug + '-entry'); await tab.keyboard.press('Escape'); }
    await leavePart(tab);
  }
  if (await typeWords(tab)) await shot('task-field');
}

/** Each rank at rest, under the pointer and pressed, at device scale 4, cut out with a margin. */
async function keys(tab, name, project) {
  const dir = path.join(out, 'keys');
  fs.mkdirSync(dir, { recursive: true });
  const made = [];
  const crop = async (rank, label, locator) => {
    const el = locator.first();
    if (!(await el.count()) || !(await el.isVisible())) { console.log('no ' + label); return; }
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const b = await el.boundingBox();
    const pad = 14, clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + 2 * pad, height: b.height + 2 * pad };
    const files = [];
    // A surface is not pressed: a press on a card would drag it.
    for (const state of rank.startsWith('4') ? ['rest', 'hover'] : ['rest', 'hover', 'pressed']) {
      if (state === 'rest') await tab.mouse.move(2, 2);
      else await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      if (state === 'pressed') await tab.mouse.down();
      await tab.waitForTimeout(state === 'rest' ? 250 : 220);
      const file = path.join(dir, `${rank}-${label}-${state}-${name}.png`);
      await tab.screenshot({ path: file, clip });
      if (state === 'pressed') {
        // Let go outside the key, so that the press does not act.
        await tab.mouse.move(2, 2);
        await tab.mouse.up();
      }
      files.push(file);
    }
    made.push({ rank, label, files });
  };
  // A part's card at rest, then selected: the floating key at it and the chip it puts in the task field.
  await crop('4-panel', 'card', tab.locator('.board-plane .board-thing:has(.part-card):not(.selected) > .board-card'));
  if (await selectOne(tab)) {
    await tab.locator('.selection-keys .btn:visible').first().waitFor({ timeout: 4000 }).catch(() => {});
    await crop('2-ordinary', 'floating', tab.locator('.selection-keys .btn:visible'));
    await crop('3-quiet', 'chip', tab.locator('.project-composer :is(.about-chip,.board-task-chip):visible'));
    await tab.keyboard.press('Escape');
  }
  await crop('3-quiet', 'view-switch', tab.locator('nav[aria-label="Plan view"] button:not([aria-pressed=true])'));
  await view(tab, 'Rules');
  const rule = tab.locator('.rule-row .rule-select').first();
  if (await rule.count()) {
    await crop('3-quiet', 'rule-row', tab.locator('.rule-row:not([data-selected]) .rule-select').nth(1));
    await rule.click();
    await tab.waitForTimeout(700);
    await crop('2-ordinary', 'rule-key', tab.locator('.rule-keys .btn').last());
  }
  await toBoard(tab);
  await openPart(tab, project, 'part/' + PARTS[0]);
  const badge = tab.locator('.canvas-caption .canvas-badge, .canvas-board .canvas-badge').first();
  if (await badge.count()) {
    await crop('3-quiet', 'badge', badge);
    await badge.click();
    await tab.locator('.canvas-entry').waitFor();
    await tab.waitForTimeout(500);
    await crop('2-ordinary', 'entry-key', tab.locator('.canvas-entry-keys button').first());
    await crop('4-panel', 'opened-entry', tab.locator('.canvas-entry'));
  }
  await leavePart(tab);
  // The main key of the task field, with words in it.
  if (await typeWords(tab)) await crop('1-main', 'send', tab.locator('.project-composer button.key[type=submit]'));
  made.sort((a, b) => a.rank.localeCompare(b.rank));
  // One sheet: a row per key, rest, hover and pressed side by side.
  const sheet = await tab.context().browser().newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const data = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await sheet.setContent(`<!doctype html><html><body style="margin:0;background:#0a0a0b;color:#a3a4aa;font:28px system-ui;padding:24px;width:max-content">
    ${made.map((m) => `<section style="display:flex;gap:24px;align-items:center;margin-bottom:20px"><div style="width:340px">${m.rank} ${m.label}</div>
      ${m.files.map((f) => `<img src="${data(f)}" style="display:block;outline:1px dashed #33343a">`).join('')}</section>`).join('')}</body></html>`);
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  const size = await sheet.evaluate(() => ({ width: document.body.scrollWidth, height: document.body.scrollHeight }));
  await sheet.setViewportSize(size);
  await sheet.screenshot({ path: path.join(out, 'keys-' + name + '.png') });
  await sheet.close();
  console.log(path.join(out, 'keys-' + name + '.png'));
}

/** A fresh copy of the plan served by a fresh service, so that nothing is seen on this device yet. */
async function served(fn) {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'dps-'));
  const root = path.join(temp, 'tapped');
  fs.mkdirSync(root, { recursive: true });
  fs.cpSync(path.join(plan, '.tasktap'), path.join(root, '.tasktap'), { recursive: true });
  for (const f of ['AGENTS.md', 'CLAUDE.md']) if (fs.existsSync(path.join(plan, f))) fs.copyFileSync(path.join(plan, f), path.join(root, f));
  const records = scene('beside'), project = records.ids.projects.cuegrid;
  const service = await planService(temp, undefined, process.env, core ? path.resolve(core) : undefined);
  try {
    await service.rpc('project.add', { id: project, folder: root });
    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.pictureFiles = true;
    delete shown.projectPlan;
    await fn({ service, project, root, shown });
  } finally {
    await service.close();
  }
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const server = await serve(dist);
  windowOf.url = server.url;
  try {
    for (const name of engines) {
      const browser = await { chromium, webkit }[name].launch();
      try {
        if (!process.argv.includes('--keys-only')) await served(async ({ service, project, root, shown }) => {
          const tab = await windowOf(browser, service, project, root, shown, 2);
          await views(tab, name, project);
          await tab.context().close();
        });
        await served(async ({ service, project, root, shown }) => {
          const big = await windowOf(browser, service, project, root, shown, 4);
          await keys(big, name, project);
          await big.context().close();
        });
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
