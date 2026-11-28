// Package 2, “The Project surface”. Exercise the built window through the same
// host bridge as the other page checks, backed by the real plan service.
const { temporaryFolder, onFixtureExit } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const root = path.join(__dirname, '..');
const sample = require('../core/proto/samples/reply-plan.read.json').ok;

// Only the shell and its terminal records are simulated. Each page has its own
// device connection, as it would in a separate workspace window.
async function planService(temp, programs, environment = process.env, executable, signedIn = false, deviceKey) {
  const { spawn, execFileSync } = require('node:child_process');
  const { once } = require('node:events');
  const { randomBytes, createHash } = require('node:crypto');
  const net = require('node:net');
  const data = path.join(temp, 'data'), home = path.join(temp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const manifest = path.join(root, 'core/Cargo.toml');
  const build = !executable && execFileSync('cargo', ['build', '--locked', '--features', 'fixtures', '--manifest-path', manifest,
    '--message-format=json-render-diagnostics'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const exe = executable || build.trim().split('\n').map((line) => JSON.parse(line))
    .find((event) => event.target?.name === 'tasktap' && event.executable)?.executable;
  assert.ok(exe, 'Cargo produced the tasktap binary');
  const child = spawn(exe, ['serve', '--data', data, ...(executable ? [] : ['--idle-ms', '600000'])], {
    env: { ...environment, TMPDIR: temp, TMP: temp, TEMP: temp, ...(programs ? { PATH: programs + path.delimiter + environment.PATH } : {}), ...(signedIn ? {} : { HOME: home, USERPROFILE: home, CODEX_HOME: path.join(home, '.codex'), CLAUDE_CONFIG_DIR: path.join(home, '.claude') }) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const forget = onFixtureExit(() => child.kill());
  child.once('exit', forget);
  const ready = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
  assert.equal(String(ready[0]).trim(), 'ready');
  const address = process.platform === 'win32'
    ? '\\\\.\\pipe\\tasktap-' + createHash('sha256').update(path.toNamespacedPath(fs.realpathSync.native(data))).digest('hex').slice(0, 32)
    : path.join(data, 'core.sock');
  const calls = [], clients = [];
  const hello = structuredClone(require('../core/proto/samples/hello.json'));
  hello.auth.key = deviceKey ?? randomBytes(32).toString('hex');
  async function connect(onChange) {
    const socket = net.createConnection(address);
    clients.push(socket);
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
        if (frame.t === 'change') onChange?.(frame);
        const id = frame.id ?? 0, reply = pending.get(id);
        if (!reply) continue;
        pending.delete(id);
        if (frame.err || frame.t === 'refuse') reply.reject(new Error(JSON.stringify(frame.err ?? frame)));
        else reply.resolve(frame.t === 'welcome' ? frame : frame.ok);
      }
    });
    socket.on('close', () => {
      for (const reply of pending.values()) reply.reject(new Error('Project check connection closed'));
    });
    await once(socket, 'connect');
    const welcome = await request(hello);
    assert.equal(welcome.as, 'device');
    const rpc = (name, args) => {
      calls.push({ name, args });
      return request({ t: 'call', id: next++, name, args });
    };
    rpc.calls = welcome.calls;
    return rpc;
  }
  async function close() {
    for (const socket of clients) socket.destroy();
    if (child.exitCode !== null || child.signalCode !== null) return;
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  }
  try {
    const rpc = await connect();
    return { rpc, connect, calls, exe, address, hello, close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'tasktap-project-surface-'));
  const projectRoot = path.join(temp, 'Tea card');
  const folder = path.join(projectRoot, '.tasktap/project');
  fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), folder, { recursive: true });
  const records = scene('busy'), id = records.ids.projects.cuegrid;
  records.projects.find(p=>p.kind==='scratch').name = 'Loose sessions';
  const project = records.projects.find((p) => p.id === id);
  project.name = 'Tea card'; project.folder = projectRoot;
  records.pick = temp + '/Folder';
  const core = await planService(temp);
  fs.mkdirSync(records.pick);
  fs.writeFileSync(path.join(records.pick, 'README.md'), 'Show harbour tide times and the next high tide.');
  fs.mkdirSync(path.join(folder, 'proposals'), { recursive: true });
  const proposal = sample.proposals[0];
  fs.writeFileSync(path.join(folder, 'proposals', proposal.id + '.json'), JSON.stringify(proposal));
  await core.rpc('project.add', { id, folder: projectRoot });
  const planPage = async (state, query = '') => open(browser, {
    label: 'workspace', viewport:{width:1200,height:760}, dpr:1, records: state, url: server.url, projectFixture: await core.connect(), query,
  });
  const server = await serve(path.join(root, 'ui/dist'));
  const provider = require('node:http').createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    assert.ok(JSON.stringify(input.messages).includes('harbour tide times'));
    const answer = { purpose: 'Show harbour tide times.', vision:{for_whom:'Harbour crews.',done_when:'The clock shows the next tide.',left_out:'Weather forecasts.'}, parts: [{ name: 'Clock', text: 'Show the next high tide.' }] };
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer }) } }] }));
  });
  await new Promise((ok) => provider.listen(0, '127.0.0.1', ok));
  const browser = await engine.launch();
  const openPage = (query = '') => planPage(records, query);
  try {
    const idle = structuredClone(records);
    idle.terminals = idle.terminals.filter((t) => t.project_id !== id);
    idle.layouts = idle.layouts.filter((l) => l.id !== id);
    const resting = await planPage(idle);
    await resting.locator(`[data-workspace="${id}"] .name`).click();
    await resting.locator('[data-part="part/core"]').waitFor();
    const facts = await core.rpc('plan.stages', {project_id:id});
    const line = resting.getByRole('navigation', {name:'Project stages'});
    await line.getByText(facts.vision_lines_taken + ' of 4 lines taken').waitFor();
    await line.getByText(facts.tested_parts + ' of ' + facts.total_parts + (facts.total_parts === 1 ? ' part tested' : ' parts tested')).waitFor();
    await line.getByText(facts.building_packages + ' building, ' + facts.returned_packages + ' returned').waitFor();
    assert.equal(await resting.locator('.tab').count(), 1);
    assert.equal(await resting.locator('.xterm').count(), 0);
    await resting.locator('.bar').getByRole('button', {name:'Draw',exact:true}).click();
    await resting.getByLabel('Drawing canvas').waitFor();
    await resting.locator('.tabw.on').getByRole('button',{name:'Close Draw',exact:true}).click();
    assert.equal(await resting.locator('.project-composer #dest-chip').count(), 0);
    assert.equal(await resting.locator('[data-board-key]').count(), 8);
    const page = await openPage();
    const output = process.argv.indexOf('--pictures');
    const picture = async (name, surface = page) => {
      if (output < 0) return;
      const dir = process.argv[output + 1];
      fs.mkdirSync(dir, { recursive: true });
      await require('./flat-check.cjs').checkpoint(surface,name);
      await surface.screenshot({ path: path.join(dir, name + '.png') });
    };
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const pressed = async (key) => page.keyboard.press((await page.evaluate(() => /Mac/.test(navigator.userAgent)) ? 'Meta+' : 'Control+Shift+') + key);
    const group = page.locator(`[data-workspace="${id}"]`);
    assert.ok(await group.locator('.srow .row[data-s="asks"]').count() > 0);
    await group.locator('.fold').click();
    assert.equal(await group.getByRole('img', {name:'A terminal waits'}).count(), 1);
    assert.equal(await group.locator('.srow').count(), 0);
    await group.locator('.fold').click();
    assert.equal(await page.locator('.tree > :last-child').textContent(), 'For later');
    assert.equal(await page.locator('.tree > :nth-last-child(2) .name .lbl').textContent(), 'Loose sessions');
    assert.equal(await page.locator('.tree > :nth-last-child(3)').textContent(), 'New project');
    await page.locator(`[data-workspace="${id}"] .name`).click();
    const projectTab = page.getByRole('tab', { name: 'Project', exact: true });
    assert.equal(await page.locator('.tab').first().getAttribute('data-id'), 'project');
    await pressed('u');
    await page.getByRole('region', { name: 'Project board', exact: true }).waitFor();
    const purpose = fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8').split('\n\n')[1].trim();
    await page.getByText(purpose, { exact: true }).waitFor();
    assert.equal(await page.locator('[data-part]').count(), 7);
    assert.equal(await page.locator('[data-board-key]').count(), 8);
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
    await page.locator('[data-part="part/core"]').dblclick();
    await page.locator('.part-package').first().click();
    await page.getByText(/Four workers can start the first wave/).first().waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('heading',{name:'Project path'}).getByRole('button',{name:'Core'}).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('[data-part="part/project-surface"]').dblclick();
    const proposal = page.locator('.plan-proposal');
    assert.equal(await proposal.evaluate((el) => getComputedStyle(el).borderTopStyle), 'dashed');
    assert.match(await proposal.innerText(), /Codex/);
    await proposal.locator('svg').first().waitFor({ state: 'attached' });
    await picture('flow');
    await require('./surface-inventory.cjs')(page, 'full-proposal');
    assert.equal(await button('Change proposal', proposal).count(),0);
    await proposal.locator('.proposal-entry').focus();
    await page.keyboard.press('Tab');
    assert.ok(await button('Take',proposal).evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Shift+Tab');
    await proposal.locator('.proposal-entry').press('Enter');
    await button('Change proposal', proposal).click();
    await page.getByLabel('Sentence', { exact: true }).fill('Keep the agreed picture on its part.');
    await button('Save').click();
    await proposal.getByText('Keep the agreed picture on its part.').waitFor();
    assert.equal(await proposal.locator('[data-sign=arrived]').count(), 0, 'amending a proposal is a local change');
    assert.match(await proposal.innerText(), /Codex/);
    await button('Take', proposal).click();
    await proposal.waitFor({ state: 'detached' });
    await page.locator('[data-element="flow/project-surface/agree"]').getByText('Agreed', { exact: true }).waitFor();
    await page.locator('.face-caption').first().waitFor();
    await page.getByRole('heading', {name:'Flow', exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('[data-element="purpose"] .board-card').click();
    await button('Edit Purpose').click();
    await page.getByRole('textbox',{name:'Purpose',exact:true}).fill('A plan edited in the Project tab.');
    fs.writeFileSync(purposeFile, originalPurpose.replace(purpose, 'A newer sentence from another editor.'));
    await button('Compare edits').waitFor();
    assert.ok(!(await button('Save').isVisible()) || await button('Save').isDisabled());
    assert.equal(await page.getByRole('textbox',{name:'Purpose',exact:true}).inputValue(), 'A plan edited in the Project tab.');
    const priorAgreement = (await core.rpc('plan.read',{project_id:id})).items.find(i=>i.element.key==='purpose').agreement;

    await button('Compare edits').click();
    assert.equal(await page.locator('.edit-comparison p').innerText(), 'A newer sentence from another editor.');
    await button('Save').click();
    await page.locator('.purpose').getByText('A plan edited in the Project tab.', { exact: true }).waitFor();
    assert.equal(await page.locator('[data-element=purpose] [data-sign=arrived]').count(), 0, 'saving a local edit clears its previous arrival');
    assert.match(fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8'), /edited in the Project tab/);
    await button('Go back').click();
    await page.getByText('A newer sentence from another editor.', { exact: true }).waitFor();
    assert.equal((await core.rpc('plan.read',{project_id:id})).items.find(i=>i.element.key==='purpose').agreement,priorAgreement);
    await page.locator('[data-element="purpose"] .board-card').press('Enter');
    await button('Try').click();
    await page.getByLabel('Sentence', { exact: true }).fill('A draft for discussion.');
    await button('Propose draft').click();
    await page.locator('[data-element="purpose"] .board-card').click();
    await button('Project details').click();
    await page.locator('.plan-proposal').getByText('A draft for discussion.').waitFor();
    assert.ok(fs.readFileSync(purposeFile, 'utf8').includes('A newer sentence from another editor.'));
    await page.locator('.plan-proposal .proposal-entry').press('Enter');
    await button('Leave').click();
    await page.locator('.plan-proposal').getByText('A draft for discussion.').waitFor({state:'detached'});
    await page.keyboard.press('Escape');
    for (const [power, label, action] of [['Point','Question or mark','Pin'], ['Decide','Decision','Save']]) {
      await page.locator('[data-element="purpose"] .board-card').click();
      await button(power).click();
      await page.getByRole('textbox',{ name:label, exact:true }).fill(power + ' from the page.');
      await button(action).click();
      await page.locator('[data-element="purpose"] .board-card').click();
      await button('Project details').click();
      await page.getByText(power + ' from the page.', { exact: true }).first().waitFor();
      await page.keyboard.press('Escape');
    }

    // Package 28. Follow the decision just written by this window through
    // the real core, its file-backed record and the ordinary Project tab.
    await button('Record').click();
    await page.getByRole('tab', {name:'Record', exact:true}).waitFor();
    await button('Decisions').click();
    const taken = page.locator('.record-row').filter({hasText:'Decide from the page.'});
    await taken.waitFor();
    if (process.env.TASKTAP_FLAT_LOG) await require('./flat-check.cjs').checkpoint(page,'record-decisions');
    await taken.press('Enter');
    await page.locator('[data-element^="decided/"]').filter({hasText:'Decide from the page.'}).waitFor();
    await page.keyboard.press('Escape');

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
    const arrived = page.locator('[data-part="part/delivery"] [data-sign="arrived"]');
    await arrived.waitFor();
    assert.equal(await arrived.evaluate(el => getComputedStyle(el,'::after').animationName),'arrived');
    assert.equal(await page.locator('.rail').evaluate((el) => getComputedStyle(el).animationName), 'none');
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
    await page.getByRole('switch', { name: 'Keep the plan in Git' }).click();
    await page.waitForFunction(() => document.querySelector('.project-settings')?.getAttribute('aria-busy') === 'false');
    assert.deepEqual(await core.rpc('settings.project', { project_id: id }), { agents_md: true, plan_in_git: false });
    await page.getByRole('switch', { name: 'Write AGENTS.md' }).click();
    await page.waitForFunction(() => document.querySelector('.project-settings')?.getAttribute('aria-busy') === 'false');
    assert.deepEqual(await core.rpc('settings.project', { project_id: id }), { agents_md: false, plan_in_git: false });
    await page.keyboard.press('Escape');
    const live = process.env.TASKTAP_TEST_OLLAMA;
    await core.rpc('own_model.set', { address: live ?? 'http://127.0.0.1:' + provider.address().port + '/v1',
      model: process.env.TASKTAP_TEST_MODEL ?? 'fixture', key: null });
    for (const create of [false,true]) {
      if (create) {
        const fresh = path.join(temp, 'Fresh');
        fs.mkdirSync(fresh);
        await page.evaluate(p => { __fake.records.pick = p; }, fresh);
      }
      await button('New project').click();
      assert.equal(await page.getByRole('dialog', {name:'New project'}).count(), 0);
      await page.waitForFunction(name => __ws.records.projects.get(__ws.ui.view)?.name === name, create ? 'Fresh' : 'Folder');
      if (create) await page.getByLabel('What is this project for?').waitFor();
      assert.equal(await page.locator('.xterm').count(), 0);
      assert.equal(await page.evaluate(() => window.__ws.records.projects.get(window.__ws.ui.view).name), create ? 'Fresh' : 'Folder');
      if (!create) {
        await page.locator('.plan-proposal').first().waitFor({ timeout: 75000 });
        const first = core.calls.find((c) => c.name === 'plan.draft');
        assert.ok(first.args.draft.purpose && first.args.draft.parts.length);
        assert.equal(await page.locator('.vision-line[data-proposal]').count(), 4);
        assert.deepEqual(fs.readdirSync(records.pick), ['README.md']);
        assert.equal(fs.existsSync(path.join(records.pick, '.tasktap/project/purpose.md')), false);
        await core.rpc('own_model.remove', {});
      }
    }
    await page.waitForFunction(() => window.__fake.calls.filter((name) => name === 'helper.draft').length === 1);
    assert.equal(core.calls.filter((c) => c.name === 'plan.draft').length, 1);
    assert.deepEqual(page.errors, []);
    console.log('Project surface passed: paged plan, parts, powers, agreement, file edits, keyboard, split, windows, settings and both folder actions.');
  } finally {
    await browser.close(); await core.close(); provider.close(); await server.close(); fs.rmSync(temp, { recursive: true, force: true });
  }
}
// The repository's passive native driver gives the built host and core their
// own home. This path checks OS windows and actual folder creation independently
// of the browser shell above.
async function nativeWindows() {
  const { launch } = require('./app-driver.cjs');
  const app = await launch({ exe: path.join(root, 'host/target/debug/tasktap-app'), fixture: true });
  try {
    const folder = path.join(app.project, '.tasktap/project');
    fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), folder, { recursive: true });
    const ask = (expr) => app.ask('workspace', expr);
    const until = async (expr) => assert.ok(await app.until('workspace', expr, 'true'), expr);
    await ask(`(__ws.command('open-workspace'), true)`);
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
    await ask(`(__ws.type('tasktap project propose part Delivery --says "Delivery publishes the result."'), true)`);
    await app.ask(label, `document.querySelector('[data-element="purpose"] .board-card').click()`);
    await app.ask(label, `[...document.querySelectorAll('.selection-keys button')].find(b => b.textContent.trim() === 'Project details').click()`);
    const proposed = `[...document.querySelectorAll('.plan-proposal')].find(p => p.querySelector('strong')?.textContent === 'Delivery')`;
    assert.ok(await app.until(label, `!!(${proposed})`, 'true'), await ask('__ws.text()'));
    assert.ok(await ask(`document.activeElement === __ws.engines.get('${last}').term.textarea`));
    const press = (scope, name) => app.ask(label, `[...(${scope}).querySelectorAll('button')].find(b => b.textContent === '${name}').click()`);
    await app.ask(label, `(${proposed}).querySelector('.proposal-entry').click()`);
    await press(proposed, 'Change proposal');
    await app.ask(label, `(() => { const f = document.querySelector('.plan-editor textarea'); f.value = 'Delivery ships the reviewed result.'; f.dispatchEvent(new Event('input', {bubbles:true})); })()`);
    await press("document.querySelector('.plan-editor')", 'Save');
    assert.ok(await app.until(label, `(${proposed})?.querySelector('.proposal-sentence')?.textContent`, 'Delivery ships the reviewed result.'));
    await press(proposed, 'Take');
    await app.ask(label, `[...document.querySelectorAll('button')].find(b => b.matches('.path-up'))?.click()`);
    assert.ok(await app.until(label, `!!document.querySelector('[data-part="part/delivery"]')`, 'true'));
    assert.match(fs.readFileSync(path.join(folder, 'parts.md'), 'utf8'), /Delivery ships the reviewed result/);
    app.send('eval ' + label + ' __ws.call("host.window",{do:"close"})');
    await until(`!!document.querySelector('.tab[data-id="project"]') && !!document.activeElement.closest('.xterm')`);
    await ask(`(__ws.command('project-tab'), true)`);
    await until(`!!document.querySelector('[data-part="part/delivery"]')`);
    await ask(`document.querySelector('[data-part="part/delivery"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
    await until(`document.querySelector('[data-element="part/delivery"]')?.textContent.includes('Agreed')`);
    await ask(`(__ws.command('open-workspace'), true)`);
    await until(`!document.querySelector('[role=dialog]') && __ws.records.projects.get(__ws.ui.view)?.name === 'Tea card'`);
    console.log('Native host passed: opened folder, switched to the last terminal from the detached Project window, folded it back with terminal focus, took a reworded terminal proposal and reopened its agreement, direct picker returned to the project.');
  } finally { await app.quit(); }
}
module.exports = { planService };
if (require.main === module) (process.argv.includes('--native') ? nativeWindows() : main()).catch((e) => { console.error(e); process.exitCode = 1; });
