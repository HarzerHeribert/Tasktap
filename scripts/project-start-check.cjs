// First visits through the built Workspace and a real core. Only folder selection,
// a fixture agent, and (unless --ollama-repo is given) the model are supplied.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { planService } = require('./project-surface-check.cjs');
const { connectPage } = require('./rebuild-loop.cjs');
const { serve } = require('./motion-pages.cjs');

const option = (name) => process.argv.includes(name) && process.argv[process.argv.indexOf(name) + 1];
const dest = option('--pictures');
function snapshot(root) {
  return fs
    .readdirSync(root, { recursive: true })
    .sort()
    .map((name) => {
      const file = path.join(root, name);
      return [
        name,
        fs.statSync(file).isFile() ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : '/',
      ];
    });
}
function worker() {
  const { execFileSync } = require('node:child_process');
  const prompt = process.argv.at(-1);
  if (prompt.startsWith('print:')) return console.log(prompt.slice(6));
  const cli = process.argv[process.argv.indexOf('--hook') + 1];
  execFileSync(cli, ['hook', 'fixture'], {
    input: JSON.stringify({ id: process.pid + '-start', kind: 'turn_started' }),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const finish = (answer) =>
    execFileSync(cli, ['hook', 'fixture'], {
      input: JSON.stringify({ id: process.pid + '-finish', kind: 'turn_finished', answer }),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  if (prompt.includes('Decline this draft')) return finish('I declined to draft parts.');
  const propose = (...args) => execFileSync(cli, ['project', 'propose', ...args], { stdio: 'pipe' });
  if (prompt.includes('Propose one purpose')) propose('purpose', '--says', 'Track the next tide at each harbour.');
  propose(
    'part',
    'Harbour list',
    '--says',
    'Choose which harbours to follow.' + (prompt.includes('source folders') ? '\nRead from ports/' : ''),
  );
  propose(
    'part',
    'Tide clock',
    '--says',
    'Show when the water turns.' + (prompt.includes('source folders') ? '\nRead from clock/' : ''),
  );
  finish('Proposed both parts.');
}
async function main() {
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasktap-first-')));
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'fixture-agent'), '#!' + process.execPath + '\n(' + worker.toString() + ')();', {
    mode: 0o755,
  });
  const core = await planService(temp, bin);
  const rpc = core.rpc;
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await require('./check-browser.cjs').launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  page.setDefaultTimeout(14000);
  const calls = [];
  let refuse = false;
  const provider = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    // The three empty protocol-validation probes carry no model or input.
    if (Object.keys(JSON.parse(body || '{}')).length) calls.push(body);
    res.setHeader('Content-Type', 'application/json');
    if (refuse) {
      res.writeHead(403);
      res.end('{"error":{"message":"Draft refused."}}');
      return;
    }
    const answer = {
      purpose: 'Track the next tide at each harbour.',
      parts: [
        { name: 'Harbour list', text: 'Choose which harbours to follow.', folders: ['ports'] },
        { name: 'Tide clock', text: 'Show when the water turns.', folders: ['clock'] },
      ],
    };
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer }) } }] }));
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  const click = (name, within = page) => within.getByRole('button', { name, exact: true }).click();
  const open = async (folder) => {
    await page.evaluate((folder) => (window.testFolder = folder), folder);
    await click('New project');
    await click('Open a folder…');
    await page.waitForFunction((folder) => window.__ws.records.projects.get(__ws.ui.view)?.folder === folder, folder);
    return page.evaluate(() => __ws.ui.view);
  };
  const shot = async (name) => {
    if (!dest) return;
    fs.mkdirSync(dest, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector('.project-page .changing'));
    await page.screenshot({ path: path.join(dest, name + '.png'), animations: 'disabled', scale: 'css' });
  };
  const taskName = async name => {
    for (const scope of ['.side .srow', '.tab']) {
      const label = page.locator(scope).getByText(name, {exact:true}).first();
      await label.waitFor();
      assert.ok(await label.evaluate(el => el.scrollWidth <= el.clientWidth), name + ' fits ' + scope);
    }
  };
  const homeBounds = async selector => {
    const row = await page.locator(selector).boundingBox();
    assert.deepEqual([row.x, row.y, row.width], [302, 60, 820]);
  };
  const folder = (name) => {
    const dir = path.join(temp, name);
    fs.mkdirSync(dir);
    return dir;
  };
  const codeFolder = (name) => {
    const dir = folder(name);
    for (const name of ['clock', 'ports']) {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, 'index.js'), 'export const name = ' + JSON.stringify(name) + ';');
    }
    fs.writeFileSync(path.join(dir, 'README.md'), '# Harbour clock\nTrack changing tides at nearby harbours.');
    return dir;
  };
  try {
    await rpc('put', { c: 'prefs', id: 'setup_hidden', patch: true });
    await rpc('put', { c: 'prefs', id: 'agent', patch: 'fixture' });
    await rpc('agents.detect', { agents: ['fixture'], unchecked: false });
    const live = option('--ollama-repo');
    const model = live ? 'qwen3-coder:30b' : 'fixture';
    const address = live ? 'http://127.0.0.1:11434/v1' : 'http://127.0.0.1:' + provider.address().port + '/v1';
    const enable = () => rpc('own_model.set', { address, model, key: null });
    await connectPage(page, core, server.url);
    await page.getByRole('button', { name: 'Open your first project' }).waitFor();
    if (live) {
      const dir = folder(path.basename(live));
      const archive = execFileSync('git', ['-C', live, 'archive', '--format=tar', 'HEAD']);
      execFileSync('tar', ['-x', '-C', dir], { input: archive });
      const before = snapshot(dir);
      await enable();
      const id = await open(dir);
      await page.locator('.plan-parts .plan-proposal').first().waitFor({ timeout: 120000 });
      const plan = await rpc('plan.read', { project_id: id });
      assert.deepEqual(snapshot(dir), before);
      console.log(
        JSON.stringify(
          {
            repository: path.basename(live),
            commit: execFileSync('git', ['-C', live, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
            model,
            facts: await rpc('plan.start', { id }),
            proposals: plan.proposals.map((p) => p.edit.element.text),
          },
          null,
          2,
        ),
      );
      await shot('start-code-helper-after');
      return;
    }

    await homeBounds('.home-first');
    await shot('home-first-after');
    await enable();
    const empty = folder('Harbour clock'),
      untouched = snapshot(empty);
    const id = await open(empty);
    const field = page.getByLabel('What is this project for?');
    await field.waitFor();
    assert.deepEqual(snapshot(empty), untouched);
    await shot('start-empty-after');
    await page.evaluate(() => __ws.show('home'));
    await page.locator('.home-project').filter({ hasText: 'Harbour clock' }).waitFor();
    await homeBounds('.hsec[aria-label=Projects]');
    await shot('home-one-empty-project-after');
    await page.locator('.home-project').click();
    await field.fill('Show the next tide for my favourite harbours.');
    await click('Set purpose and draft parts');
    const proposals = page.locator('.plan-parts .plan-proposal');
    await proposals.nth(1).waitFor();
    assert.equal(calls.length, 0);
    assert.deepEqual(
      (await rpc('plan.read', { project_id: id })).proposals.map((p) => p.author.agent),
      ['fixture', 'fixture'],
    );
    await taskName('Draft the parts');
    await shot('start-empty-purpose-after');
    const code = codeFolder('Harbour stations'),
      before = snapshot(code);
    await rpc('own_model.remove', {});
    await open(code);
    await page.getByText('2 source files', { exact: true }).waitFor();
    const draft = page.getByRole('button', { name: 'Draft with Fixture agent' });
    await draft.waitFor();
    await shot('start-code-no-helper-after');
    assert.deepEqual(snapshot(code), before);
    await draft.click();
    await proposals.nth(1).waitFor();
    assert.deepEqual(snapshot(code), before);
    assert.equal(calls.length, 0);

    await taskName('Draft from folder');
    await click('Take', proposals.filter({hasText:'Tide clock'}));
    await page.locator('[data-part="part/tide-clock"]').click();
    await click('Flow');
    await page.getByRole('button', {name:'Add step'}).waitFor();
    await shot('part-first-flow-after');

    const helper = codeFolder('Tide atlas'),
      original = snapshot(helper);
    await enable();
    const planned = await open(helper);
    await proposals.nth(1).waitFor();
    assert.deepEqual(snapshot(helper), original);
    assert.equal(calls.filter((body) => body.includes('Read the README and layout')).length, 1);
    assert.equal(calls.length, 1);
    for (const name of ['clock', 'ports']) await proposals.getByText(new RegExp('Read from ' + name + '/')).waitFor();
    await shot('start-code-helper-after');
    const first = page.locator('[aria-label="Purpose"] .plan-proposal');
    await click('Change proposal', first);
    await page.getByLabel('Sentence').fill('Read the tide before leaving the harbour.');
    await click('Save');
    await first.getByText('Read the tide before leaving the harbour.').waitFor();
    assert.deepEqual(snapshot(helper), original);
    await click('Take', first);
    await page.locator('[data-element="purpose"]').waitFor();
    assert.ok(fs.existsSync(path.join(helper, '.tasktap/project/purpose.md')));
    while (await proposals.count()) {
      const proposal = proposals.first(),
        key = await proposal.getAttribute('data-proposal');
      await click('Take', proposal);
      await page.locator('[data-proposal="' + key + '"]').waitFor({ state: 'detached' });
    }
    const part = page.locator('[data-part="part/tide-clock"]');
    await part.waitFor();
    await shot('start-code-taken-after');
    const registry = page.getByRole('region', { name: 'No part yet' });
    await registry.getByText('Map 2 source files to parts').waitFor();
    await click('Map code', registry);
    await registry.getByText('clock/index.js', { exact: true }).waitFor();
    await registry.scrollIntoViewIfNeeded();
    await shot('registry-unmapped-after');
    await click('Open Look');
    await page.getByRole('button', { name: 'Add look' }).waitFor();
    await shot('look-first-after');
    await click('‹ Project');
    await part.click();
    for (const [view, action] of [
      ['Flow', 'Add step'],
      ['States', 'Add state'],
      ['Looks', 'Add look'],
      ['Decisions', 'Add decision'],
      ['Packages', 'Add package'],
    ]) {
      await click(view);
      await page.getByRole('button', { name: action }).waitFor();
      if (view !== 'Flow') await shot('part-first-' + view.toLowerCase() + '-after');
      await click(action);
      await page.getByLabel('Name', { exact: true }).waitFor();
      await click('Cancel');
    }
    assert.equal((await rpc('plan.read', { project_id: planned })).items.length, 3);
    refuse = true;
    const failed = codeFolder('Refused draft');
    await open(failed);
    await page.getByRole('alert').filter({ hasText: 'Could not draft' }).waitFor();
    await draft.waitFor();
    await field.waitFor();
    assert.equal(fs.existsSync(path.join(failed, '.tasktap')), false);
    await field.fill('Decline this draft and let me write the parts.');
    await click('Set purpose and draft parts');
    await page.getByRole('alert').filter({ hasText: 'without proposing parts' }).waitFor();
    await page.getByRole('button', { name: 'Add part' }).waitFor();
    // The first drawing is itself a user entry. Opening the pad is read-only.
    const sketch = folder('Harbour sketch');
    await open(sketch);
    await click('Draw', page.locator('.purpose-entry'));
    const paper = page.getByLabel('Scratch pad');
    await paper.waitFor();
    assert.deepEqual(snapshot(sketch), []);
    const box = await paper.boundingBox();
    await page.mouse.move(box.x + 35, box.y + 48);
    await page.mouse.down();
    await page.mouse.move(box.x + 96, box.y + 70, { steps: 5 });
    await page.mouse.up();
    await page.getByLabel('What the sketch shows').fill('Choose a harbour and see its next tide.');
    await click('Draft project from sketch');
    await page.getByRole('tab', { name: 'Project', exact: true }).click();
    await proposals.nth(1).waitFor();
    await taskName('Draft from sketch');
    const imported = folder('Cloned plan');
    fs.cpSync(path.join(helper, '.tasktap'), path.join(imported, '.tasktap'), { recursive: true });
    const saved = snapshot(imported);
    await open(imported);
    await part.waitFor();
    assert.deepEqual(snapshot(imported), saved);
    const shellFolder = folder('Shell before plan');
    await open(shellFolder);
    await field.waitFor();
    await page.evaluate(() => __ws.command('new-terminal'));
    await page.waitForFunction(
      () => document.activeElement?.closest('.xterm') && [...__ws.engines.values()].some((e) => e.attached),
    );
    const terminal = page.locator('.xterm-helper-textarea:visible').first();
    await terminal.pressSequentially('echo $((29 + 34))');
    await terminal.press('Enter');
    await page.waitForFunction(() =>
      __ws
        .text()
        .split(/\r?\n/)
        .some((line) => line.trim() === '63'),
    );
    assert.deepEqual(snapshot(shellFolder), []);
    refuse = false;
    const partial = codeFolder('Empty plan directory');
    fs.mkdirSync(path.join(partial, '.tasktap/project'), { recursive: true });
    const partialBefore = snapshot(partial);
    const partialId = await open(partial);
    await proposals.nth(1).waitFor();
    assert.deepEqual(snapshot(partial), partialBefore);
    const beforeRestart = await rpc('plan.read', { project_id: partialId });
    await core.close();
    const reopened = await planService(temp, bin, process.env, core.exe, false, core.hello.auth.key);
    try {
      assert.deepEqual((await reopened.rpc('plan.read', { project_id: partialId })).proposals, beforeRestart.proposals);
      assert.deepEqual(snapshot(partial), partialBefore);
    } finally {
      await reopened.close();
    }
    console.log(
      'Verified both Homes, all three folder starts, deferred writes, chip agent, helper refusal, five part views, Look and unmapped code.',
    );
  } catch (error) {
    console.error((await page.locator('body').innerText()).slice(-3600));
    throw error;
  } finally {
    await browser.close();
    await core.close();
    provider.close();
    await server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
