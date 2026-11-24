// Package 2, “The Project surface”. Exercise the built window through the same
// bridge as the other page checks. Package 1 owns the service. This fixture
// reads a temporary copy of the real Markdown, pages it, and waits for edits.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const root = path.join(__dirname, '..');
const sample = require('../core/proto/samples/reply-plan.read.json').ok;

function fixture(folder, project) {
  const read = (file) => fs.readFileSync(path.join(folder, file), 'utf8');
  const purpose = () => ({ key: 'purpose', name: 'Purpose', text: read('purpose.md').split('\n\n')[1].trim(), body: { kind: 'purpose' }, pictures: [] });
  const sections = (file, kind) => read(file).split('\n## ').slice(1).map((section) => {
    const [head, ...text] = section.trim().split('\n\n');
    const [name, key, at] = head.split('\n');
    const body = { kind };
    if (kind === 'question') Object.assign(body, { answers: [], at: at?.slice(4) || 'purpose' });
    return { name, key: key.slice(5), text: text.join('\n\n'), body, pictures: [] };
  });
  let rev = 1, pending = [...sample.proposals], extra = [];
  const helperDrafts = new Map();
  const seals = new Map(), waiters = new Set(), options = new Map(), calls = [];
  const notify = () => { rev++; for (const wake of waiters) wake(); waiters.clear(); };
  const watcher = fs.watch(folder, (_type, file) => {
    if (!['purpose.md', 'parts.md'].includes(file)) return;
    const current = read(file);
    if (contents.get(file) !== current) { contents.set(file, current); notify(); }
  });
  const contents = new Map(['purpose.md', 'parts.md'].map((f) => [f, read(f)]));
  const writeFile = (file, text) => {
    contents.set(file, text);
    fs.writeFileSync(path.join(folder, file), text);
  };
  function apply(edit) {
    if (edit.kind === 'remove') { extra = extra.filter((e) => e.key !== edit.at); return; }
    const e = edit.element;
    if (e.key === 'purpose') writeFile('purpose.md', '# Purpose\n\n' + e.text + '\n');
    else if (e.body.kind === 'part') writeFile('parts.md', read('parts.md') + '\n## ' + e.name + '\nKey: ' + e.key + '\n\n' + e.text + '\n');
    else extra = [...extra.filter((old) => old.key !== e.key), e];
  }
  const handler = async (name, a) => {
    calls.push({ name, a });
    const id = a.project_id;
    if (name === 'settings.project') {
      if (a.set) options.set(id, a.set);
      return options.get(id) || { agents_md: true, plan_in_git: true };
    }
    if (name === 'helper.draft') return calls.filter((c) => c.name === name).length === 2 ?
      { purpose: 'A first draft for Fresh.', parts: [{ name: 'Release', text: 'Publish the result.' }] } : null;
    if (name === 'plan.draft') {
      assert.equal(a.if_rev, rev);
      const elements = [{ ...purpose(), text: a.draft.purpose }, ...a.draft.parts.map((p) =>
        ({ ...p, key: 'part/release', body: { kind: 'part' }, pictures: [] }))];
      helperDrafts.set(id, elements.map((element) => ({ id: randomUUID(), author: { kind: 'helper' }, edit: { kind: 'write', element, after: null } })));
      notify(); return { rev };
    }
    if (name === 'plan.read') {
      if (a.since === rev) await new Promise((ok) => waiters.add(ok));
      if (id !== project) return { project_id: id, rev, items: [], proposals: helperDrafts.get(id) || [], next: null };
      const fromSample = sample.items.map((i) => i.element).filter((e) => !['purpose','part','question'].includes(e.body.kind));
      const elements = [purpose(), ...sections('parts.md','part'), ...sections('open.md','question'), ...fromSample.filter((e) => !extra.some((x) => x.key === e.key)), ...extra];
      const start = Number(a.cursor || 0), end = start + 5;
      return { project_id: id, rev, items: elements.slice(start, end).map((element) => ({ element,
        agreement: seals.has(element.key) ? seals.get(element.key) === JSON.stringify(element) ? 'agreed' : 'changed' : 'unagreed' })),
        proposals: start ? [] : pending, next: end < elements.length ? String(end) : null };
    }
    assert.equal(a.if_rev, rev, 'mutation named the revision on screen');
    if (name === 'plan.amend') {
      const p = pending.find((p) => p.id === a.proposal);
      Object.assign(p.edit.element, { name: a.name, text: a.text });
    } else if (name === 'plan.change') apply(a.edit);
    else if (name === 'plan.propose') {
      const id = randomUUID();
      pending.push({ id, edit: a.edit, author: { kind: 'person' } }); notify(); return id;
    } else if (name === 'plan.take' || name === 'plan.leave') {
      const p = pending.find((p) => p.id === a.proposal);
      assert.ok(p);
      if (name === 'plan.take') { apply(p.edit); seals.set(p.edit.element.key, JSON.stringify(p.edit.element)); }
      pending = pending.filter((other) => other !== p);
    } else if (name === 'plan.agree') seals.set(a.at, JSON.stringify(purpose()));
    else throw new Error('Unexpected fixture call ' + name);
    notify();
    return { rev };
  };
  return { handler, calls, options, close() { watcher.close(); notify(); } };
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tasktap-project-surface-'));
  const folder = path.join(temp, '.tasktap/project');
  fs.cpSync(path.join(root, '.tasktap/project'), folder, { recursive: true });
  const records = scene('busy'), id = records.ids.projects.cuegrid;
  const project = records.projects.find((p) => p.id === id);
  project.name = 'Tasktap'; project.folder = temp;
  records.pick = temp + '/Folder';
  const core = fixture(folder, id);
  const server = await serve(path.join(root, 'ui/dist'));
  const browser = await chromium.launch();
  const openPage = (query = '') => open(browser, { label: 'workspace', records, url: server.url, projectFixture: core.handler, query });
  try {
    const idle = structuredClone(records);
    idle.terminals = idle.terminals.filter((t) => t.project_id !== id);
    idle.layouts = idle.layouts.filter((l) => l.id !== id);
    const resting = await open(browser, { label: 'workspace', records: idle, url: server.url, projectFixture: core.handler });
    await resting.locator(`[data-workspace="${id}"] .name`).click();
    await resting.locator('[data-part="part/core"]').waitFor();
    assert.equal(await resting.locator('.tab').count(), 1);
    assert.equal(await resting.locator('.xterm').count(), 0);
    assert.equal(await resting.locator('[data-element^="open/"]').count(), 5);
    const page = await openPage();
    const output = process.argv.indexOf('--pictures');
    const picture = async (name, surface = page) => {
      if (output < 0) return;
      const dir = process.argv[output + 1];
      fs.mkdirSync(dir, { recursive: true });
      await surface.screenshot({ path: path.join(dir, name + '.png') });
    };
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const pressed = async (key) => page.keyboard.press((await page.evaluate(() => /Mac/.test(navigator.userAgent)) ? 'Meta+' : 'Control+Shift+') + key);
    const group = page.locator(`[data-workspace="${id}"]`);
    const needs = await group.locator('.srow .row[data-s="asks"]').count();
    assert.ok(needs > 0);
    await group.locator('.fold').click();
    assert.equal(await group.locator('.cnt').innerText(), String(needs));
    assert.equal(await group.locator('.srow').count(), 0);
    await group.locator('.fold').click();
    assert.equal(await page.locator('.tree > :last-child .name .lbl').textContent(), 'Scratch');
    assert.equal(await page.locator('.tree > :nth-last-child(2)').textContent(), 'New project');
    await page.locator(`[data-workspace="${id}"] .name`).click();
    const projectTab = page.getByRole('tab', { name: 'Project', exact: true });
    assert.equal(await page.locator('.tab').first().getAttribute('data-id'), 'project');
    await pressed('u');
    await page.getByRole('region', { name: 'Parts', exact: true }).waitFor();
    const purpose = fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8').split('\n\n')[1].trim();
    await page.getByText(purpose, { exact: true }).waitFor();
    assert.equal(await page.locator('[data-part]').count(), 7);
    assert.equal(await page.locator('[data-element^="open/"]').count(), 5);
    await pressed('u');
    await page.waitForFunction(() => document.activeElement?.closest('.xterm'));
    const purposeFile = path.join(folder, 'purpose.md'), originalPurpose = fs.readFileSync(purposeFile, 'utf8');
    fs.writeFileSync(purposeFile, originalPurpose.replace(purpose, 'Purpose changed in an editor.'));
    await page.getByLabel('Plan changed', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.xterm')));
    await pressed('u');
    await page.getByText('Purpose changed in an editor.', { exact: true }).waitFor();
    fs.writeFileSync(purposeFile, originalPurpose);
    await page.getByText(purpose, { exact: true }).waitFor();
    await picture('project', resting);
    await resting.context().close();
    await page.locator('[data-part="part/core"]').click();
    await button('Packages').click();
    await page.getByText('Four workers can start the first wave.', { exact: true }).waitFor();
    await button('‹ Project').click();
    await page.locator('[data-part="part/project-surface"]').click();
    const proposal = page.locator('.plan-proposal');
    assert.equal(await proposal.evaluate((el) => getComputedStyle(el).borderTopStyle), 'dashed');
    assert.match(await proposal.innerText(), /Codex/);
    await proposal.locator('svg').first().waitFor({ state: 'attached' });
    await picture('flow');
    await button('Change proposal', proposal).click();
    await page.getByLabel('Sentence', { exact: true }).fill('Keep the agreed picture on its part.');
    await button('Save').click();
    await proposal.getByText('Keep the agreed picture on its part.').waitFor();
    assert.match(await proposal.innerText(), /Codex/);
    await button('Take', proposal).click();
    await proposal.waitFor({ state: 'detached' });
    await page.locator('[data-element="flow/project-surface/agree"]').getByText('Agreed', { exact: true }).waitFor();
    await page.locator('.plan-picture figcaption').first().waitFor();
    for (const view of ['States', 'Looks', 'Decisions', 'Flow']) await button(view).click();
    await button('‹ Project').click();
    await page.locator('[data-element="purpose"] .plan-line').click();
    await button('Change').click();
    await page.getByLabel('Sentence', { exact: true }).fill('A plan edited in the Project tab.');
    fs.writeFileSync(purposeFile, originalPurpose.replace(purpose, 'A newer sentence from another editor.'));
    await button('Use this revision').waitFor();
    assert.equal(await button('Save').isDisabled(), true);
    assert.equal(await page.getByLabel('Sentence', { exact: true }).inputValue(), 'A plan edited in the Project tab.');
    await button('Use this revision').click();
    await button('Save').click();
    await page.locator('.purpose').getByText('A plan edited in the Project tab.', { exact: true }).waitFor();
    assert.match(fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8'), /edited in the Project tab/);
    await button('Go back').click();
    await page.getByText('A newer sentence from another editor.', { exact: true }).waitFor();
    await button('Try').click();
    await page.getByLabel('Sentence', { exact: true }).fill('A draft for discussion.');
    await button('Propose draft').click();
    await page.locator('.plan-proposal').getByText('A draft for discussion.').waitFor();
    assert.ok(fs.readFileSync(purposeFile, 'utf8').includes('A newer sentence from another editor.'));
    await button('Leave').click();
    for (const [power, label, action] of [['Point','Question or mark','Pin'], ['Decide','Decision','Save']]) {
      await page.locator('[data-element="purpose"] .plan-line').evaluate((el) => { if (el.getAttribute('aria-expanded') === 'false') el.click(); });
      await button(power).click();
      await page.getByLabel(label, { exact: true }).fill(power + ' from the page.');
      await button(action).click();
      await page.getByText(power + ' from the page.', { exact: true }).first().waitFor();
    }

    // Drag Project onto its terminal. An external file write must reach the
    // adjacent pane while the same xterm textarea still has the keyboard.
    const rect = await page.locator('.pane').first().boundingBox(), tab = await projectTab.boundingBox();
    await page.mouse.move(tab.x + 16, tab.y + 12);
    await page.mouse.down(); await page.mouse.move(rect.x + rect.width - 40, rect.y + 150, { steps: 12 }); await page.mouse.up();
    await page.waitForFunction(() => document.querySelectorAll('.pane').length > 1 && !!document.querySelector('.pane .project-page'));
    await page.locator('.xterm-helper-textarea:visible').first().focus();
    const focused = () => page.evaluate(() => document.activeElement === window.__projectKeyboard);
    await page.evaluate(() => { window.__projectKeyboard = document.activeElement; });
    await page.evaluate(() => window.__fake.emit({ do: 'where', front: false, window: 'workspace' }));
    fs.appendFileSync(path.join(folder, 'parts.md'), '\n## Delivery\nKey: part/delivery\n\nDelivery publishes the result.\n');
    await page.locator('[data-part="part/delivery"]').waitFor();
    assert.equal(await page.locator('[data-part="part/delivery"]').evaluate((el) => getComputedStyle(el).animationName), 'plan-shimmer');
    assert.equal(await page.locator('.rail').evaluate((el) => getComputedStyle(el).animationPlayState), 'paused');
    assert.ok(await focused(), 'file change kept the terminal keyboard');
    await projectTab.hover();
    await button('Open Project tab in new window').click();
    assert.ok(await page.evaluate((p) => window.__fake.windows.some((w) => w.do === 'pop' && w.project === p && w.tab === 'project'), id));
    await page.evaluate((p) => window.__fake.emit({ do: 'windows', out: ['plan-' + p] }), id);
    await projectTab.waitFor({ state: 'detached' });
    assert.ok(await focused(), 'pop kept the same terminal keyboard');
    const detached = await openPage('?project=' + id + '&tab=project');
    await detached.locator('[data-part="part/delivery"]').waitFor();
    assert.equal(await detached.locator('.xterm,.side').count(), 0);
    assert.equal(await detached.evaluate(() => window.__fake.calls.includes('terminal.open')), false);
    await detached.context().close();
    await page.evaluate((p) => window.__fake.emit({ do: 'windows', out: [], back: 'plan-' + p }), id);
    await projectTab.waitFor();
    assert.ok(await focused(), 'fold-back kept the same terminal keyboard');
    await page.evaluate(() => window.__ws.open({ kind: 'settings', at: 'projects' }));
    await page.getByRole('switch', { name: 'Keep the plan in git' }).click();
    assert.deepEqual(core.options.get(id), { agents_md: true, plan_in_git: false });
    await page.getByRole('switch', { name: 'Write AGENTS.md' }).click();
    assert.deepEqual(core.options.get(id), { agents_md: false, plan_in_git: false });
    await page.keyboard.press('Escape');
    for (const create of [false,true]) {
      await button('New project').click();
      if (create) {
        await page.getByRole('button', { name: /Create a folder/ }).click();
        await page.getByLabel('Folder name').fill('Fresh');
        await button('Choose a place…').click();
        await button('Create project').click();
      } else await page.getByRole('button', { name: /Open a folder/ }).click();
      await button('Add purpose').waitFor();
      assert.equal(await page.locator('.xterm').count(), 0);
      assert.equal(await page.evaluate(() => window.__ws.records.projects.get(window.__ws.ui.view).name), create ? 'Fresh' : 'Folder');
    }
    await page.locator('.plan-proposal').getByText('A first draft for Fresh.').waitFor();
    assert.equal(core.calls.filter((c) => c.name === 'helper.draft').length, 2);
    assert.equal(core.calls.filter((c) => c.name === 'plan.draft').length, 1);
    assert.deepEqual(page.errors, []);
    console.log('Project surface passed: paged plan, parts, powers, agreement, file edits, keyboard, split, windows, settings and both folder actions.');
  } finally {
    await browser.close(); core.close(); await server.close(); fs.rmSync(temp, { recursive: true, force: true });
  }
}
// The repository's passive native driver gives the built host and core their
// own home. This path checks OS windows and actual folder creation independently
// of the plan-service fixture above.
async function nativeWindows() {
  const { launch } = require('./app-driver.cjs');
  const app = await launch({ exe: path.join(root, 'host/target/debug/tasktap-app'), fixture: true });
  try {
    const ask = (expr) => app.ask('workspace', expr);
    const until = async (expr) => assert.ok(await app.until('workspace', expr, 'true'), expr);
    await ask(`(__ws.command('open-workspace'), true)`);
    await until(`!!document.querySelector('.sheet .sh-f .key')`);
    app.send('click workspace .sheet .sh-f .key');
    await until(`!!document.querySelector('.tab[data-id="project"]')`);
    const project = await ask('__ws.ui.view');
    assert.equal(await ask('__ws.records.projects.get(__ws.ui.view).folder'), fs.realpathSync(app.project));
    assert.equal(await ask('__ws.engines.size'), 0);
    await ask(`(__ws.command('new-terminal'), true)`);
    await until(`!![...__ws.engines.values()][0]?.attached`);
    await ask(`(document.querySelector('.xterm-helper-textarea').focus(), document.querySelector('[aria-label="Open Project tab in new window"]').click(), true)`);
    const label = 'ws-plan-' + project;
    await until(`!document.querySelector('.tab[data-id="project"]')`);
    assert.equal(await app.ask(label, `new URLSearchParams(location.search).get('project')`), project);
    assert.equal(await app.ask(label, `new URLSearchParams(location.search).get('tab')`), 'project');
    assert.equal(await app.ask(label, `document.querySelectorAll('.xterm,.side').length`), 0);
    const first = await ask('__ws.current().id');
    await ask(`(__ws.command('new-terminal'), true)`);
    await until(`__ws.current().id !== '${first}' && !!__ws.engines.get(__ws.current().id)?.attached`);
    const last = await ask('__ws.current().id');
    await app.ask(label, `(__ws.command('project-tab'), true)`);
    const returned = await app.until('workspace', `__ws.current().id === '${last}' && document.activeElement === __ws.engines.get('${last}').term.textarea`, 'true');
    assert.ok(returned, JSON.stringify(await ask(`({expected:'${last}', current:__ws.current(), field:document.activeElement?.className, focused:[...__ws.engines].filter(([,e])=>e.term.textarea===document.activeElement).map(([id])=>id)})`)));
    app.send('eval ' + label + ' __ws.call("host.window",{do:"close"})');
    await until(`!!document.querySelector('.tab[data-id="project"]') && !!document.activeElement.closest('.xterm')`);
    await ask(`(__ws.command('open-workspace'), true)`);
    await until(`!!document.querySelector('.sheet .sh-f .act')`);
    await ask(`([...document.querySelectorAll('.sheet button')].find(b => b.textContent.includes('Create a folder')).click(), true)`);
    await until(`!!document.querySelector('[aria-label="Folder name"]')`);
    await ask(`(() => { const field = document.querySelector('[aria-label="Folder name"]'); field.value = 'Fresh'; field.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('.sheet button.line').click(); return true; })()`);
    await until(`document.querySelector('.sheet button.line')?.textContent.includes('project')`);
    app.send('click workspace .sheet .sh-f .key');
    await until(`__ws.records.projects.get(__ws.ui.view)?.name === 'Fresh' && !!document.querySelector('.tab[data-id="project"]')`);
    assert.ok(fs.statSync(path.join(app.project, 'Fresh')).isDirectory());
    console.log('Native host passed: opened folder, switched to the last terminal from the detached Project window, folded it back with terminal focus, created folder opened on Project.');
  } finally { await app.quit(); }
}
(process.argv.includes('--native') ? nativeWindows() : main()).catch((e) => { console.error(e); process.exitCode = 1; });
