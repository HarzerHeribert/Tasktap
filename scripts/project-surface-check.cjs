// Package 2, “The Project surface”. Exercise the built window through the same
// host bridge as the other page checks, backed by the real plan service.
// “Terminals first” (docs/rebuild-plan.md, 2026-11-28): an older plan's proposal becomes plan content when the project
// opens, credited to its agent and new until the person opens its part; nothing on the page is taken, left or agreed
// to; the purpose card has no word keys; an outside agent's decision holds at once, is credited by name and is taken
// back from its Record line; the helper's first draft holds with the Helper mark.
const { temporaryFolder, onFixtureExit } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildFixtureCore } = require('./fixture-core.cjs');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const root = path.join(__dirname, '..');
/** A proposal as an older Tasktap left it in `proposals/` (decision 12 converts it when the project opens). */
const legacy = {
  id: '01930000-0000-7000-8000-0000000000aa', author: { kind: 'agent', agent: 'codex' },
  edit: { kind: 'write', after: 'flow/project-surface/point', element: { key: 'flow/project-surface/arrive', name: 'Arrive',
    text: 'An agent’s entry stands on the board with its mark.', body: { kind: 'step', part: 'part/project-surface' }, pictures: [] } },
};

// Only the shell and its terminal records are simulated. Each page has its own
// device connection, as it would in a separate workspace window.
async function planService(temp, programs, environment = process.env, executable, signedIn = false, deviceKey) {
  const { spawn } = require('node:child_process');
  const { once } = require('node:events');
  const { randomBytes, createHash } = require('node:crypto');
  const net = require('node:net');
  const data = path.join(temp, 'data'), home = path.join(temp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const exe = executable || process.env.TASKTAP_FIXTURE_CORE || buildFixtureCore();
  // “Working in parallel”. A fixture core may discover a reviewer even when
  // the test only launches a builder. Resolve agents from the fixture programs.
  let agentPath = environment.PATH;
  if (!signedIn && !executable && process.platform !== 'win32') {
    const runtimes = path.join(temp, 'runtimes');
    fs.mkdirSync(runtimes, {recursive:true});
    const node = path.join(runtimes, 'node');
    if (!fs.existsSync(node)) fs.symlinkSync(process.execPath,node);
    agentPath = [runtimes,'/usr/bin','/bin','/usr/sbin','/sbin'].join(path.delimiter);
  }
  const child = spawn(exe, ['serve', '--data', data, ...(executable ? [] : ['--idle-ms', '600000'])], {
    env: { ...environment, TMPDIR: temp, TMP: temp, TEMP: temp, PATH: programs ? programs + path.delimiter + agentPath : agentPath, ...(signedIn ? {} : { HOME: home, USERPROFILE: home, CODEX_HOME: path.join(home, '.codex'), CLAUDE_CONFIG_DIR: path.join(home, '.claude') }) },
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

/** Poll until `holds` is true, as the core settles a write the window started. */
async function until(holds, what) {
  for (let i = 0; i < 100; i++) { if (await holds()) return; await new Promise((ok) => setTimeout(ok, 100)); }
  throw new Error('Timed out waiting for ' + what);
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
  fs.writeFileSync(path.join(folder, 'proposals', legacy.id + '.json'), JSON.stringify(legacy));
  await core.rpc('project.add', { id, folder: projectRoot });
  // The proposal is plan content now, credited to Codex, new on this device, and its folder is gone.
  const opened = await core.rpc('plan.read', { project_id: id });
  const arrived = opened.items.find((i) => i.element.key === legacy.edit.element.key);
  assert.ok(arrived, 'the older proposal became plan content');
  assert.deepEqual(arrived.element.author, legacy.author);
  assert.ok(opened.unseen.some((u) => u.at === legacy.edit.element.key), 'the converted entry is new until seen');
  assert.equal(fs.existsSync(path.join(folder, 'proposals')), false, 'the proposals folder went with the conversion');
  assert.match(fs.readFileSync(path.join(folder, 'flow/project-surface.md'), 'utf8'), /By: codex/);
  const planPage = async (state, query = '') => open(browser, {
    label: 'workspace', viewport:{width:1200,height:760}, dpr:1, records: state, url: server.url, projectFixture: await core.connect(), query,
  });
  const server = await serve(path.join(root, 'ui/dist'));
  const provider = require('node:http').createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    if (input.messages) assert.ok(JSON.stringify(input.messages).includes('harbour tide times'));
    const answer = { purpose: 'Show harbour tide times.', vision:{for_whom:'Harbour crews.',done_when:'The clock shows the next tide.',left_out:'Weather forecasts.'}, parts: [{ name: 'Clock', text: 'Show the next high tide.', folders: ['.'] }] };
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
    const facts = await core.rpc('plan.facts', {project_id:id});
    const line = resting.getByRole('group', {name:'The project'});
    await line.getByText(/^\d+ parts?, \d+ drawn$/).waitFor();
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
    assert.equal(await page.locator('.tree > :last-child .name .lbl').textContent(), 'Loose sessions');
    assert.equal(await page.locator('.tree > :nth-last-child(2)').textContent(), 'New project');
    assert.equal(await page.getByRole('button', { name: 'For later', exact: true }).count(), 0);
    await page.locator(`[data-workspace="${id}"] .name`).click();
    const projectTab = page.getByRole('tab', { name: 'Project', exact: true });
    assert.equal(await page.locator('.tab').first().getAttribute('data-id'), 'project');
    await pressed('u');
    await page.getByRole('region', { name: 'Project board', exact: true }).waitFor();
    const purpose = fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8').split('\n\n')[1].trim();
    await page.getByText(purpose, { exact: true }).filter({visible:true}).waitFor();
    assert.equal(await page.locator('[data-part]').count(), 7);
    assert.equal(await page.locator('[data-board-key]').count(), 8);
    await pressed('u');
    await page.waitForFunction(() => document.activeElement?.closest('.xterm'));
    const purposeFile = path.join(folder, 'purpose.md'), originalPurpose = fs.readFileSync(purposeFile, 'utf8');
    fs.writeFileSync(purposeFile, originalPurpose.replace(purpose, 'Purpose changed in an editor.'));
    await page.getByLabel('Plan changed', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.xterm')));
    await pressed('u');
    await page.getByText('Purpose changed in an editor.', { exact: true }).filter({visible:true}).waitFor();
    fs.writeFileSync(purposeFile, originalPurpose);
    await page.getByText(purpose, { exact: true }).filter({visible:true}).waitFor();
    await picture('project', resting);
    await resting.context().close();
    await page.locator('[data-part="part/core"]').dblclick();
    await require('./part-list.cjs')(page);
    await page.locator('section[data-tool=package] .section-toggle').click();
    await page.locator('section[data-tool=package] .plan-line').first().click();
    await page.getByRole('button',{name:'Open package',exact:true}).click();
    await page.locator('.package-browser').getByText(/Four workers can start the first wave/).first().waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.part-worktable .part-purpose').waitFor();
    await page.keyboard.press('Escape');
    // The converted entry stands in the part's flow as an ordinary row with Codex's mark. Opening the part tells the
    // core that this device has seen the entry (lead's decision 1).
    await page.locator('[data-part="part/project-surface"]').evaluate((el) => {
      const port = el.closest('.project-board');
      const r = el.getBoundingClientRect(), v = port.getBoundingClientRect();
      port.dispatchEvent(new WheelEvent('wheel', {
        bubbles: true, cancelable: true, deltaMode: 0,
        deltaX: r.left + r.width / 2 - (v.left + v.width / 2),
        deltaY: r.top + r.height / 2 - (v.top + v.height / 2),
      }));
    });
    await page.locator('[data-part="part/project-surface"]').dblclick();
    await require('./part-list.cjs')(page);
    const steps = page.getByRole('region', {name:'Steps', exact:true});
    await steps.locator('.section-toggle').click();
    const written = steps.locator('[data-element="' + legacy.edit.element.key + '"]');
    await written.locator('.plan-line').click();
    await written.getByText(legacy.edit.element.text).waitFor();
    assert.ok(await written.evaluate((el) => /Codex/.test(el.innerText + ' ' + [...el.querySelectorAll('[aria-label],[title]')].map((n) => n.getAttribute('aria-label') ?? n.title).join(' '))), 'the entry names its agent');
    assert.equal(await page.locator('.plan-proposal, [data-proposal]').count(), 0, 'nothing on the page is a proposal');
    for (const word of ['Take', 'Leave', 'Change proposal', 'Agree', 'Point', 'Decide', 'Try']) assert.equal(await page.locator('.row-keys,.part-heading').getByRole('button',{name:word,exact:true}).count(), 0, word + ' stands on the part');
    await steps.waitFor();
    await picture('flow');
    await require('./surface-inventory.cjs')(page, 'full-written');
    await until(async () => !(await core.rpc('plan.read', { project_id: id })).unseen.some((u) => u.at === legacy.edit.element.key), 'the opened part to be seen');
    await written.locator('.plan-line').press('Escape');
    await written.locator('.row-keys').waitFor({state:'detached'});
    await page.locator('.path-up').click();
    await page.locator('[data-element="purpose"] .board-card').evaluate((el) => {
      const port = el.closest('.project-board');
      const r = el.getBoundingClientRect(), v = port.getBoundingClientRect();
      port.dispatchEvent(new WheelEvent('wheel', {
        bubbles: true, cancelable: true, deltaMode: 0,
        deltaX: r.left + r.width / 2 - (v.left + v.width / 2),
        deltaY: r.top + r.height / 2 - (v.top + v.height / 2),
      }));
    });
    await page.locator('[data-element="purpose"] .board-card').click();
    await button('Edit Purpose').click();
    await page.getByRole('textbox',{name:'Purpose',exact:true}).fill('A plan edited in the Project tab.');
    fs.writeFileSync(purposeFile, originalPurpose.replace(purpose, 'A newer sentence from another editor.'));
    await button('Compare edits').waitFor();
    assert.ok(!(await button('Save').isVisible()) || await button('Save').isDisabled());
    assert.equal(await page.getByRole('textbox',{name:'Purpose',exact:true}).inputValue(), 'A plan edited in the Project tab.');

    await button('Compare edits').click();
    assert.equal(await page.locator('.edit-comparison p').innerText(), 'A newer sentence from another editor.');
    await button('Save').click();
    await page.locator('.purpose').getByText('A plan edited in the Project tab.', { exact: true }).filter({visible:true}).waitFor();
    assert.equal(await page.locator('[data-element=purpose] [data-sign=arrived]').count(), 0, 'saving a local edit clears its previous arrival');
    assert.match(fs.readFileSync(path.join(folder, 'purpose.md'), 'utf8'), /edited in the Project tab/);
    await button('Undo your change to Purpose').click();
    // The earlier words wait unseen under the line while its way back stands, so the line read is the one shown.
    await page.getByText('A newer sentence from another editor.', { exact: true }).filter({ visible: true }).waitFor();
    // One system (lead's decision 9): a selected purpose offers Project details and no word keys.
    await page.locator('[data-element="purpose"] .board-card').click();
    await button('Project details').waitFor();
    for (const word of ['Point', 'Decide', 'Try', 'Agree', 'Change']) assert.equal(await button(word).count(), 0, word + ' stands at the purpose');
    await page.keyboard.press('Escape');

    // Package 28 and lead's decisions 2 and 11. An agent outside a Tasktap terminal writes a decision: the decision
    // holds at once, is credited to the named agent, stands under Record's Rules, and its line takes it back.
    const { execFileSync } = require('node:child_process');
    const outside = { HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home'), PATH: process.env.PATH };
    for (const name of ['TASKTAP_SOCKET', 'TASKTAP_TOKEN', 'CODEX_THREAD_ID', 'CLAUDECODE', 'CURSOR_AGENT', 'GEMINI_CLI', 'OPENCODE']) delete outside[name];
    // “Same page”: an agent's rule stands on a ground; a line of the plan's parts is evidence enough here.
    const said = execFileSync(core.exe, ['project', '--as', 'codex', 'decide', '--at', 'Purpose', 'Decide from an agent.', '--because', '.tasktap/project/parts.md:1'], { cwd: projectRoot, env: outside, encoding: 'utf8' });
    assert.match(said, /^Wrote .+ \(decided\/[^)]+\)\.\n$/);
    const decided = said.match(/\((decided\/[^)]+)\)/)[1];
    assert.match(fs.readFileSync(path.join(folder, 'decided.md'), 'utf8'), /By: codex/);
    await require('./part-list.cjs').chooseView(page, 'Record');
    await page.getByRole('region', {name:'Project record'}).waitFor();
    assert.equal(await page.getByRole('tab', {name:'Project', exact:true}).count(), 1, 'The plan tab stays Project in Record');
    assert.equal(await page.getByRole('tab', {name:'Record', exact:true}).count(), 0, 'No view name appears as a tab');
    await button('Rules').click();
    const recorded = page.locator('.record-row').filter({hasText:'Decide from an agent.'});
    await recorded.waitFor();
    assert.match(await recorded.innerText(), /codex|Codex/);
    if (process.env.TASKTAP_FLAT_LOG) await require('./flat-check.cjs').checkpoint(page,'record-decisions');
    await recorded.focus();
    // The line added the rule, so its key removes the rule; the way back stands under the Record.
    // “Craft” (package V): a single line's key stands in its run's head, beside the line's words, not in their parent.
    await page.locator(':is(.record-line, .record-single)').filter({has: recorded}).getByRole('button', {name:/^Remove this rule/}).click();
    await until(async () => !(await core.rpc('plan.read', { project_id: id })).items.some((i) => i.element.key === decided), 'the decision to be taken back');
    assert.doesNotMatch(fs.readFileSync(path.join(folder, 'decided.md'), 'utf8'), /Decide from an agent\./);
    await page.locator('.view-foot .way-back').getByRole('button', {name:/^Put back the rule/}).waitFor();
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
    execFileSync(core.exe,['project','--as','codex','part','Delivery','--says','Delivery publishes the result.'],{cwd:projectRoot,env:outside});
    await page.locator('[data-part="part/delivery"]').waitFor();
    const arrived = page.locator('[data-part="part/delivery"] .glance-new');
    await arrived.waitFor();
    assert.equal(await arrived.textContent(), '1 new');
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
        // The helper's first draft holds at once with the Helper mark (lead's decision 6 of the contract, plan.write_draft):
        // its purpose, vision lines and part stand on the board, and the first written entry creates the plan folder.
        await page.locator('[data-element=purpose] .board-card').filter({hasText:'Show harbour tide times.'}).waitFor();
        const first = core.calls.find((c) => c.name === 'plan.write_draft');
        assert.ok(first.args.draft.purpose && first.args.draft.parts.length);
        await page.locator('[data-part]').first().waitFor();
        assert.equal(await page.locator('.plan-proposal, [data-proposal]').count(), 0);
        assert.match(fs.readFileSync(path.join(records.pick, '.tasktap/project/purpose.md'), 'utf8'), /By: helper/);
        await core.rpc('own_model.remove', {});
      }
    }
    await page.waitForFunction(() => window.__fake.calls.filter((name) => name === 'helper.draft').length === 1);
    assert.equal(core.calls.filter((c) => c.name === 'plan.write_draft').length, 1);
    assert.deepEqual(page.errors, []);
    console.log('Project surface passed: converted proposal, paged plan, parts, written entries with their agent, seen, take-back from Record, file edits, keyboard, split, windows, settings and both folder actions.');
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
    // A part written from the terminal holds at once: its card stands on the detached board, and the keyboard stays in
    // the terminal.
    await ask(`(__ws.type('tasktap project part Delivery --says "Delivery publishes the result."'), true)`);
    assert.ok(await app.until(label, `!!document.querySelector('[data-part="part/delivery"]')`, 'true'), await ask('__ws.text()'));
    assert.ok(await ask(`document.activeElement === __ws.engines.get('${last}').term.textarea`));
    assert.equal(await app.ask(label, `document.querySelectorAll('.plan-proposal, [data-proposal]').length`), 0);
    assert.match(fs.readFileSync(path.join(folder, 'parts.md'), 'utf8'), /Delivery publishes the result/);
    app.send('eval ' + label + ' __ws.call("host.window",{do:"close"})');
    await until(`!!document.querySelector('.tab[data-id="project"]') && !!document.activeElement.closest('.xterm')`);
    await ask(`(__ws.command('project-tab'), true)`);
    await until(`!!document.querySelector('[data-part="part/delivery"]')`);
    await ask(`document.querySelector('[data-part="part/delivery"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
    await until(`document.querySelector('[data-element="part/delivery"]')?.textContent.includes('Delivery publishes the result.')`);
    await ask(`(__ws.command('open-workspace'), true)`);
    await until(`!document.querySelector('[role=dialog]') && __ws.records.projects.get(__ws.ui.view)?.name === 'Tea card'`);
    console.log('Native host passed: opened folder, switched to the last terminal from the detached Project window, folded it back with terminal focus, a part written from the terminal stood on the board at once, direct picker returned to the project.');
  } finally { await app.quit(); }
}
module.exports = { planService };
if (require.main === module) (process.argv.includes('--native') ? nativeWindows() : main()).catch((e) => { console.error(e); process.exitCode = 1; });
