#!/usr/bin/env node
// “Same page”, readable at every zoom: photographs of a real plan's canvases. A copy of the plan at `--plan <project
// root>` is served by a real service (`--core <tasktap>`, else the fixture core) on a throwaway data folder, and the
// built window (`ui/dist`) shows it in Chromium and WebKit at device scale 2, 1440 by 900: the project board at 100 %,
// 80 %, 72 %, 68 %, 60 %, 45 %, 30 % and 20 % (--board-only stops there), plus its List, Rules and Record and each part’s canvas,
// with an entry opened from a badge, into `--out <folder>`. It fails when two things on the project board lie over each
// other or words in a card are cut.
// --pictures-only photographs the Project surface chapter and its part strip through the picture panel.
//   node scripts/same-page-look.cjs --plan ~/projects/tapped-review --core "/Applications/Tasktap Review.app/Contents/MacOS/tasktap" --out output/same-page/look/after
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { temporaryFolder } = require('./test-folder.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const plan = arg('--plan'), core = arg('--core'), out = path.resolve(arg('--out', 'output/same-page/look'));
const only = arg('--parts', '').split(',').filter(Boolean);
const engines = arg('--engines', 'chromium,webkit').split(',');
const groupState = arg('--group-state');
const ZOOMS = { middle: 0.5, far: 0.2 };
const VIEW = { width: 1440, height: 900 };
if (!plan) throw new Error('Name the project to photograph with --plan <project root>.');

/** The plane stands still for six frames, every picture has loaded and every diagram is drawn. */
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
const zoomOf = (page) => page.evaluate(() => { const plane = document.querySelector('.board-plane'); return plane ? new DOMMatrix(getComputedStyle(plane).transform).a : 0; });
/** Zooms about the port's middle the way a pinch on the trackpad does (a wheel with the control key). */
async function zoomTo(page, z) {
  const now = await zoomOf(page);
  await page.evaluate(([deltaY]) => {
    const port = document.querySelector('.project-board');
    const r = port.getBoundingClientRect();
    port.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, cancelable: true, bubbles: true }));
  }, [-Math.log(z / now) / 0.009]);
  await settle(page);
  await page.waitForTimeout(250);
  await settle(page);
}

async function pictureVisit(page, name, project) {
  const part = 'part/project-surface';
  const capture = async label => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: path.join(out, label + '-' + name + '.png') });
  };
  const visit = async (container, prefix) => {
    const key = container.locator('.open-plan-picture').first();
    await key.waitFor();
    await key.scrollIntoViewIfNeeded();
    await page.mouse.move(2, 2);
    await capture(prefix + '-rest');
    await key.hover();
    await capture(prefix + '-hover');
    const before = await key.evaluate(e => ({ scroll: e.closest('.project-page').scrollTop, label: e.getAttribute('aria-label') }));
    await key.click();
    const panel = page.getByRole('tabpanel', { name: 'Picture', exact: true });
    const pixels = panel.locator('.picture-viewport');
    await pixels.locator('img').evaluate(i => i.decode());
    await capture(prefix + '-fit');
    await pixels.dblclick();
    await panel.locator('[data-zoom="1"]').waitFor();
    await capture(prefix + '-100');
    await pixels.dblclick();
    await panel.locator('[data-zoom="fit"]').waitFor();
    if (prefix === 'document') {
      // Inspect a detail beyond original size, drag it, then read the next picture with the keyboard.
      const centre = await pixels.boundingBox();
      const x = centre.x + centre.width / 2, y = centre.y + centre.height / 2;
      if (name === 'webkit') {
        for (const [type, scale] of [['gesturestart', 1], ['gesturechange', 2.5], ['gestureend', 2.5]])
          await pixels.evaluate((el, fields) => {
            const event = new Event(fields.type, { bubbles: true, cancelable: true });
            el.dispatchEvent(Object.assign(event, { scale: fields.scale, clientX: fields.x, clientY: fields.y }));
          }, { type, scale, x, y });
      } else {
        await pixels.dispatchEvent('wheel', { metaKey: true, deltaY: -110, clientX: x, clientY: y, cancelable: true });
      }
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 96, y + 32, { steps: 4 });
      await page.mouse.up();
      console.log(name, 'detail scale and placement', await pixels.evaluate(e => [e.dataset.zoom, e.firstElementChild.style.transform]));
      await capture('document-detail');
      await page.keyboard.press('ArrowRight');
      await panel.locator('.picture-viewport img').evaluate(i => i.decode());
      await capture('document-next');
      await page.keyboard.press('ArrowLeft');
    }
    // Keep the focus ring left by Escape in this photograph.
    await page.mouse.move(2, 2);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    await capture(prefix + '-escape');
    console.log(name, prefix, before, await key.evaluate(e => ({ scroll: e.closest('.project-page').scrollTop, focused: document.activeElement === e })));
  };
  const nav = page.getByRole('navigation', { name: 'Plan view' });
  await nav.getByRole('button', { name: 'Document', exact: true }).click();
  const chapter = page.locator('.doc-chapter[data-chapter="' + part + '"]');
  await chapter.locator('.open-plan-picture').first().waitFor({ state: 'attached' });
  await page.locator('.doc-outline-row[data-chapter="' + part + '"]').click();
  await page.waitForTimeout(300);
  await visit(chapter, 'document');
  await page.evaluate(([project, key]) => __board.showOnBoard(project, key), [project, part]);
  const card = page.locator('.board-plane > [data-board-key="' + part + '"] .board-card');
  await card.first().dblclick();
  await require('./part-list.cjs')(page);
  await visit(page.locator('.part-faces'), 'part');
}

/** Core's List at rest and while writing. Keep the caret and the scroll position across the three editing frames. */
async function listGroups(tab, name, phase) {
  const shot = async label => {
    await tab.mouse.move(2, 2);
    await tab.evaluate(() => document.fonts.ready);
    await tab.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
    await tab.screenshot({path: path.join(out, phase + '-' + label + '-' + name + '.png'), caret:'initial'});
  };
  await tab.locator('nav[aria-label="Plan view"] button', {hasText:'List'}).click();
  const core = tab.locator('[data-outline=part][data-key="part/core"]');
  await core.press('ArrowRight');
  const outline = tab.locator('[data-outline-content="part/core"]');
  const group = (root, label) => root.getByRole('region', {name:label, exact:true});
  await group(outline, 'Questions').locator('.section-toggle').click();
  await group(outline, 'Questions').scrollIntoViewIfNeeded();
  await shot('project-list');
  if (phase === 'after') {
    // Capture each other kind that the plan actually contains, once, in its part's outline.
    const seen = new Set(['Questions', 'Notes']);
    for (const part of await tab.locator('[data-outline=part][data-filled]').all()) {
      if (await part.getAttribute('aria-expanded') !== 'true') await part.press('ArrowRight');
      const body = tab.locator('[data-outline-content="' + await part.getAttribute('data-key') + '"]');
      for (const section of await body.locator('.part-section').all()) {
        const label = await section.getAttribute('aria-label');
        if (seen.has(label)) continue;
        seen.add(label);
        const toggle = section.locator('.section-toggle');
        await toggle.click();
        await section.evaluate(el => el.scrollIntoView({block:'start'}));
        await shot('list-' + label.toLowerCase().replaceAll(' ', '-'));
        await toggle.click();
      }
      await part.press('ArrowLeft');
    }
  }
  await core.press('Enter');
  await require('./part-list.cjs')(tab);
  const questions = group(tab, 'Questions'), notes = group(tab, 'Notes');
  await questions.locator('.section-toggle').click();
  await notes.locator('.section-toggle').click();
  const frame = () => questions.evaluate(el => el.scrollIntoView({block:'start'}));
  await frame();
  await shot('core');
  await questions.locator('.plan-line').nth(1).click();
  await tab.keyboard.press('n');
  const field = questions.getByRole('textbox', {name:'Question', exact:true});
  await field.waitFor();
  await shot('empty');
  await field.fill('Which steps need a second reading?');
  await shot('with-text');
  await field.press('Enter');
  await field.waitFor({state:'detached'});
  await shot('kept');
}

async function photograph(runEngines) {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'spl-'));
  const root = path.join(temp, 'tapped');
  fs.mkdirSync(root, { recursive: true });
  fs.cpSync(path.join(plan, '.tasktap'), path.join(root, '.tasktap'), { recursive: true });
  for (const f of ['AGENTS.md', 'CLAUDE.md']) if (fs.existsSync(path.join(plan, f))) fs.copyFileSync(path.join(plan, f), path.join(root, f));
  const records = scene('beside'), project = records.ids.projects.cuegrid;
  const service = await planService(temp, undefined, process.env, core ? path.resolve(core) : undefined);
  try {
    await service.rpc('project.add', { id: project, folder: root });
    const pages = [await service.rpc('plan.read', { project_id: project })];
    while (pages.at(-1).next) pages.push(await service.rpc('plan.read', { project_id: project, cursor: pages.at(-1).next }));
    const parts = pages.flatMap((p) => p.items).filter((i) => i.element.body.kind === 'part').map((i) => ({ key: i.element.key, name: i.element.name }))
      .filter((p) => !only.length || only.includes(p.key.slice(5)));
    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.pictureFiles = true;
    delete shown.projectPlan;
    fs.mkdirSync(out, { recursive: true });
    const server = await serve(path.resolve(__dirname, '../ui/dist'));
    try {
      for (const name of runEngines) {
        const browser = await { chromium, webkit }[name].launch();
        try {
          const conn = await service.connect();
          const call = (n, a) => {
            if (n !== 'fixture.file') return conn(n, a);
            if (!a.path.startsWith(root + path.sep) || !fs.existsSync(a.path)) return null;
            const bytes = fs.readFileSync(a.path);
            return { kind: { pdf: 'pdf', html: 'html', svg: 'svg', gif: 'gif', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', png: 'png' }[path.extname(a.path).slice(1).toLowerCase()] ?? 'text',
              b64: bytes.toString('base64'), stamp: require('node:crypto').createHash('sha256').update(bytes).digest('hex') };
          };
          const tab = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: 2, projectFixture: call, query: '?project=' + project + '&tab=project',
            init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(project) + ')' });
          tab.setDefaultTimeout(20000);
          await tab.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
          await tab.locator('.project-board').waitFor();
          await settle(tab);
          if (groupState) {
            await listGroups(tab, name, groupState);
            continue;
          }
          const shot = async (label) => {
            // The pointer's lamp and a focus ring left by Escape are not the canvas: the pointer rests in the corner and
            // the keyboard's focus goes back to the page.
            await tab.mouse.move(2, 2);
            await tab.evaluate(() => document.activeElement?.blur?.());
            await settle(tab);
            await tab.waitForTimeout(300);
            const file = path.join(out, label + '-' + name + '.png');
            await tab.screenshot({ path: file });
            console.log(file + ' at ' + (await zoomOf(tab)).toFixed(2));
          };
          if (process.argv.includes('--pictures-only')) { await pictureVisit(tab, name, project); continue; }
          await shot('top-opened');
          // “Craft”: the cards hold their whole sentences and the purpose its whole lines; on the plan's own layout no
          // two things on the project board lie over each other, and no words in a card are cut.
          const laid = await tab.evaluate(() => {
            const all = [...document.querySelectorAll('.board-plane > [data-board-key]')].filter((e) => e.offsetWidth).map((e) => ({ k: e.dataset.boardKey, r: e.getBoundingClientRect(), e }));
            const over = [];
            for (const a of all) for (const b of all) if (a.k < b.k && a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) over.push(a.k + ' over ' + b.k);
            const cut = all.flatMap(({ k, e }) => [...e.querySelectorAll('.glance-says, .glance-rest > *, .craft-statement, .vision-value')]
              .filter((w) => w.scrollWidth > w.clientWidth + 1 || w.scrollHeight > w.clientHeight + 1).map((w) => k + ': ' + w.textContent.slice(0, 40)));
            return { over, cut, n: all.length };
          });
          if (laid.over.length || laid.cut.length) throw new Error('On the project board ' + JSON.stringify(laid));
          console.log(name + ': ' + laid.n + ' things on the project board, none over another, no words cut');
          for (const [label, z] of [['100', 1], ['80', 0.8], ['72', 0.72], ['68', 0.68], ['60', 0.6], ['45', 0.45], ['far30', 0.3], ['far', ZOOMS.far]]) {
            await zoomTo(tab, z);
            await shot('top-' + label);
          }
          if (process.argv.includes('--board-only')) continue;
          // The project's other views: the List, the Rules and the Record.
          for (const view of ['List', 'Rules', 'Record']) {
            await tab.locator('nav[aria-label="Plan view"] button', { hasText: view }).first().click();
            await tab.waitForTimeout(700);
            await shot('top-' + view.toLowerCase());
            const back = tab.locator('nav[aria-label="Plan view"] button', { hasText: 'Board' });
            if (await back.count()) await back.first().click();
            else await tab.locator('.path-heading .path-up').first().click();
            await tab.locator('.board-worktable:not([data-scope])').waitFor();
          }
          await tab.locator('.board-worktable:not([data-scope])').waitFor();
          await settle(tab);
          for (const part of parts) {
            const slug = part.key.slice(5);
            // The part's card is framed on the project board and opened with a double-click, as a person does.
            for (let attempt = 0; ; attempt++) {
              await tab.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, part.key]);
              await tab.waitForTimeout(800);
              await settle(tab);
              try { await tab.locator('.board-plane > [data-board-key="' + part.key + '"] .board-card').first().dblclick({ timeout: 8000 }); break; }
              catch (e) { if (attempt) throw e; await tab.keyboard.press('Escape'); await tab.locator('.project-board').first().click({ position: { x: 4, y: 4 } }).catch(() => {}); }
            }
            await tab.locator('.board-worktable[data-scope="' + part.key + '"]').waitFor({ timeout: 5000 }).catch(() => {});
            await settle(tab);
            if (!(await tab.locator('.board-worktable[data-scope="' + part.key + '"]').count())) { console.log(part.name + ' opens as its List'); await shot(slug + '-list'); await tab.keyboard.press('Escape'); continue; }
            await shot(slug + '-opened');
            // An entry opened from its badge, at 100 %.
            const badge = tab.locator('.canvas-caption .canvas-badge, .canvas-board .canvas-badge').first();
            if (await badge.count()) {
              await badge.click();
              await tab.locator('.canvas-entry').waitFor();
              await shot(slug + '-entry');
              await tab.keyboard.press('Escape');
            }
            for (const [label, z] of [['100', 1], ['middle', ZOOMS.middle], ['far', ZOOMS.far]]) { await zoomTo(tab, z); await shot(slug + '-' + label); }
            for (let i = 0; i < 4 && await tab.locator('.board-worktable[data-scope]').count(); i++) { await tab.locator('.project-board').focus(); await tab.keyboard.press('Escape'); await tab.waitForTimeout(150); }
            await tab.locator('.board-worktable:not([data-scope])').waitFor();
            await settle(tab);
            await tab.locator('.project-board').focus();
            await tab.keyboard.press('f');
            await settle(tab);
          }
        } finally {
          await browser.close();
        }
      }
    } finally {
      await server.close();
    }
  } finally {
    await service.close();
  }
}

async function main() {
  // Keeping a question changes the disposable plan. Each engine starts with the same original entries.
  if (!groupState) return photograph(engines);
  if (!['before', 'after'].includes(groupState)) throw Error('Use --group-state before or after.');
  for (const engine of engines) await photograph([engine]);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });