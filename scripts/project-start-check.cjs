// First visits through the built Workspace and a real core. Only folder selection,
// a fixture agent, and (unless --ollama-repo is given) the model are supplied.
const { temporaryFolder } = require('./test-folder.cjs');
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
  const instructions = process.argv[process.argv.indexOf('--instructions') + 1];
  if (prompt.includes('Just do it') || !instructions.includes('tasktap project read')) throw Error('Wrong instruction channel');
  console.log(prompt);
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
  if (instructions.includes('Decline this draft')) return finish('I declined to draft parts.');
  const propose = (...args) => execFileSync(cli, ['project', 'propose', ...args], { stdio: 'pipe' });
  const firstTask = prompt.includes('Write a tide reader') || prompt.includes('Write a reader without a pointer');
  if (prompt === 'Write a tide reader') {
    const fs = require('node:fs'), end = Date.now()+45000;
    while (!fs.existsSync('start-work') && Date.now()<end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50);
  }
  if (firstTask) {
    if (!instructions.includes('missing purpose') || !instructions.includes('part for code')) throw Error('Missing start brief');
    require('node:fs').writeFileSync('reader.js','export const read = value => value.trim();');
  }
  if (firstTask || instructions.includes('Propose one purpose')) propose('purpose', '--says', 'Track the next tide at each harbour.');
  if (instructions.includes('three remaining vision lines')) {
    for (const [field, words] of [['for-whom','Harbour crews.'],['done-when','The next tide is visible.'],['left-out','Weather forecasts.']])
      propose('vision', field, '--says', words);
  }
  propose(
    'part',
    'Harbour list',
    '--says',
    'Choose which harbours to follow.' + (instructions.includes('source folders') ? '\nRead from ports/' : ''),
  );
  propose(
    'part',
    'Tide clock',
    '--says',
    'Show when the water turns.' + (instructions.includes('source folders') ? '\nRead from clock/' : ''),
  );
  if (firstTask && !prompt.includes('without a pointer')) {
    const fs = require('node:fs');
    const wait = name => {const end=Date.now()+45000; while (!fs.existsSync(name) && Date.now()<end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50);};
    const point = (place,says) => execFileSync(cli,['project','point',place,'--says',says],{stdio:'pipe'});
    console.log('Wrote reader.js. Proposed the purpose, Harbour list and Tide clock.');
    wait('point-now');
    point('look','See the colours.');
    wait('point-again');
    point('pad','Sketch the harbour entrance.');
    wait('point-draft');
    point('Tide clock','Check the timing part.');
    wait('places.json');
    const places = JSON.parse(fs.readFileSync('places.json','utf8'));
    for (const [i,place] of places.entries()) {
      point(place,'Destination '+(i+1));
      wait('followed-'+i);
    }
    wait('finish-now');
  }
  finish('Proposed both parts.');
}
async function main() {
  const temp = fs.realpathSync(temporaryFolder(path.join(os.tmpdir(), 'tasktap-first-')));
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'fixture-agent'), '#!' + process.execPath + '\n(' + worker.toString() + ')();', {
    mode: 0o755,
  });
  const core = await planService(temp, bin);
  const rpc = core.rpc;
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await require('./check-browser.cjs').launch();
  const page = await browser.newPage({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1200, height: 760 } });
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
      vision:{for_whom:'Harbour crews.',done_when:'The next tide is visible.',left_out:'Weather forecasts.'},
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
    await page.waitForFunction((folder) => window.__ws.records.projects.get(__ws.ui.view)?.folder === folder, folder);
    return page.evaluate(() => __ws.ui.view);
  };
  const shot = async (name) => {
    if (!dest) return;
    fs.mkdirSync(dest, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector('.project-page .changing'));
    await require('./surface-inventory.cjs')(page,name);
    await page.screenshot({ path: path.join(dest, name + '.png'), animations: 'disabled', scale: 'css' });
  };
  const clockAt = async hour => {
    const now = Date.UTC(2026, 10, 28, hour, 59);
    await rpc('fixture.clock', {now});
  };
  const taskName = async name => {
    for (const scope of ['.side .srow', '.tab']) {
      const label = page.locator(scope).getByText(name, {exact:true}).first();
      await label.waitFor();
      assert.ok(await label.evaluate(el => el.scrollWidth <= el.clientWidth), name + ' fits ' + scope);
    }
  };
  const folder = (name) => {
    const dir = path.join(temp, name, 'Tea card');
    fs.mkdirSync(dir,{recursive:true});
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
    await rpc('put', {c:'prefs',id:'agent_roles',patch:{draw:'fixture',challenge:'codex',build:'codex',check:'claude'}});
    await rpc('agents.detect', { agents: ['fixture'], unchecked: false });
    const live = option('--ollama-repo');
    const model = live ? 'qwen3-coder:30b' : 'fixture';
    const address = live ? 'http://127.0.0.1:11434/v1' : 'http://127.0.0.1:' + provider.address().port + '/v1';
    const enable = () => rpc('own_model.set', { address, model, key: null });
    await connectPage(page, core, server.url);
    await page.waitForFunction(()=>window.__ws?.ui.ready);
    // The z0 core does not tag its generated draft worker yet. Supply A's first-row
    // role only after a draft key is pressed in this disposable window.
    await page.evaluate(()=>{
      const r=__ws.records, previous=r.onchange, existing=new Set(r.terminals.keys());
      let drafting=false;
      document.addEventListener('click',event=>{
        if(event.target.closest('button')?.textContent.trim().startsWith('Draft')) drafting=true;
      },true);
      r.onchange=()=>{
        for(const [id,t] of r.terminals) if(!existing.has(id)){
          if(drafting && t.kind==='agent'){ t.worker='draft'; drafting=false; }
          existing.add(id);
        }
        previous();
      };
    });
    await page.getByRole('button', {name:'Open a folder…',exact:true}).waitFor();
    if (live) {
      const dir = folder(path.basename(live));
      const archive = execFileSync('git', ['-C', live, 'archive', '--format=tar', 'HEAD']);
      execFileSync('tar', ['-x', '-C', dir], { input: archive });
      const before = snapshot(dir);
      await enable();
      const id = await open(dir);
      await page.locator('.project-draft .plan-proposal').first().waitFor({ timeout: 120000 });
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

    assert.equal(await page.locator('.hx h1').count(), 0);
    await page.getByRole('button',{name:'Open a folder…'}).waitFor();
    const folderKey = await page.locator('.empty-window .key').boundingBox();
    const home = await page.locator('.empty-window').boundingBox();
    assert.ok(Math.abs(folderKey.x + folderKey.width/2 - home.x - home.width/2) < 1);
    assert.ok(Math.abs(folderKey.y + folderKey.height/2 - home.y - home.height/2) < 40);
    await shot('empty-window-after');
    await enable();
    const empty = folder('Harbour clock'),
      untouched = snapshot(empty);
    const id = await open(empty);
    const field = page.getByLabel('What is this project for?');
    await field.waitFor();
    await page.locator('.stage-line button[aria-current=step]').filter({hasText:'Vision'}).waitFor();
    assert.deepEqual(snapshot(empty), untouched);
    assert.ok(await page.getByRole('button',{name:'Draft vision and parts'}).isVisible());
    await shot('start-empty-after');
    await field.fill('Show the next tide for my favourite harbours.');
    await require('./surface-inventory.cjs')(page,'start-empty-typed');
    await clockAt(1);
    await click('Draft vision and parts');
    const proposals = page.locator('.project-draft .plan-proposal');
    await page.locator('.tab[data-id=project]').click();
    await proposals.nth(1).waitFor();
    assert.equal(calls.length, 0);
    assert.deepEqual(
      (await rpc('plan.read', { project_id: id })).proposals.map((p) => p.author.agent),
      Array(5).fill('fixture'),
    );
    await taskName('Draft the parts');
    await shot('start-empty-draft-after');
    // “Starting a project”. The proposals arrive before the worker's final
    // status. Keyboard activation needs the enabled key, including after Home.
    const take = page.getByRole('button',{name:'Take draft',exact:true}).and(page.locator(':enabled'));
    await take.waitFor();
    assert.equal(await page.locator('.project-draft .key').count(),1);
    const entries = page.locator('.project-draft .proposal-entry');
    await entries.first().focus();
    await page.keyboard.press('Tab');
    assert.ok(await entries.nth(1).evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Tab');
    assert.ok(await take.evaluate(el=>el===document.activeElement));
    await take.press('Enter');
    await page.locator('[data-part="part/tide-clock"]').waitFor();
    const code = codeFolder('Harbour stations'),
      before = snapshot(code);
    await rpc('own_model.remove', {});
    const codeProject = await open(code);
    await page.getByText('2 source files', { exact: true }).waitFor();
    const draft = page.getByRole('button', { name: 'Draft with Fixture agent' });
    await draft.waitFor();
    await shot('start-code-no-helper-after');
    assert.deepEqual(snapshot(code), before);
    await clockAt(12);
    await draft.click();
    await page.locator('.tab[data-id=project]').click();
    await proposals.nth(1).waitFor();
    assert.deepEqual(snapshot(code), before);
    assert.equal(calls.length, 0);

    // Package 28 keeps the generated run with the draft until the person takes it.
    const history = () => rpc('plan.record', {project_id: codeProject, decisions: false});
    const draftRun = line => line.tool === 'Run' && line.thing === 'Draft from folder';
    assert.equal((await history()).lines.filter(draftRun).length, 1);
    await taskName('Draft from folder');
    // Read the actual rendered time, once the draft worker has finished.
    const time = page.locator('.srow').filter({has:page.getByText('Draft from folder',{exact:true})})
      .locator('.meta').filter({hasText:'12:59 PM'}).first();
    await time.waitFor();
    assert.ok(await time.evaluate(el => el.scrollWidth <= el.clientWidth), 'Two-digit hour fits in full');
    await take.click();
    await page.locator('[data-part="part/tide-clock"]').dblclick();
    const receipts = fs.readdirSync(path.join(code,'.tasktap/project/record'))
      .map(file => JSON.parse(fs.readFileSync(path.join(code,'.tasktap/project/record',file),'utf8')));
    assert.equal(receipts.filter(draftRun).length, 1);
    assert.equal(await page.locator('.part-section').count(),0);
    await shot('part-bare-after');
    await page.getByRole('button',{name:'Flow',exact:true}).press('Enter');
    await page.getByLabel('Name',{exact:true}).fill('Read the tide');
    await page.getByLabel('Sentence').fill('Read the next tide from the clock.');
    await click('Save');
    await page.locator('.step-card').waitFor();
    await shot('part-first-flow-after');

    const helper = codeFolder('Tide atlas'),
      original = snapshot(helper);
    await enable();
    const planned = await open(helper);
    await page.locator('.tab[data-id=project]').click();
    await proposals.nth(1).waitFor();
    assert.deepEqual(snapshot(helper), original);
    assert.equal(calls.filter((body) => body.includes('Read the README and layout')).length, 1);
    assert.equal(calls.length, 1);
    for (const name of ['clock', 'ports']) await proposals.getByText(new RegExp('Read from ' + name + '/')).waitFor();
    await shot('start-code-helper-after');
    await page.getByRole('button', {name:'Edit Purpose',exact:true}).click();
    await page.getByRole('textbox',{name:'Purpose',exact:true}).fill('Read the tide before leaving the harbour.');
    await click('Save');
    await page.getByText('Read the tide before leaving the harbour.',{exact:true}).waitFor();
    assert.deepEqual(snapshot(helper), original);
    assert.equal((await rpc('home.needs',{project_id:planned})).needs.length,1);
    await take.press('Enter');
    await page.locator('[data-element="purpose"]').waitFor();
    assert.ok(fs.existsSync(path.join(helper, '.tasktap/project/purpose.md')));
    const boardVision = page.locator('[data-element="purpose"]');
    await boardVision.locator('.board-card').click();
    const changedVision = [
      ['Purpose','Read harbour tides before sailing.'],
      ['For whom','Harbour pilots.'],
      ['Done when','The pilot can read the next tide on deck.'],
      ['Left out','Weather routing.'],
    ];
    for (const [label, value] of changedVision) {
      await boardVision.getByRole('button',{name:'Edit '+label}).click();
      const input = boardVision.getByRole('textbox',{name:label});
      await input.fill(value);
      await input.press('Enter');
      await boardVision.getByRole('button',{name:'Edit '+label}).filter({hasText:value}).waitFor();
    }
    assert.match(fs.readFileSync(path.join(helper,'.tasktap/project/vision.md'),'utf8'),/Harbour pilots/);
    const read = execFileSync(core.exe,['project','read'],{cwd:helper,encoding:'utf8',
      env:{HOME:path.join(temp,'home'),PATH:process.env.PATH}});
    for (const line of [...changedVision.map(([,value])=>value),'4 of 4 lines taken'])
      assert(read.includes(line),line);
    await page.locator('.stage-line').getByRole('button',{name:/Vision/}).click();
    await page.getByRole('button',{name:'Edit For whom'}).filter({hasText:'Harbour pilots.'}).waitFor();
    await page.getByRole('button',{name:'Edit Left out'}).click();
    await page.getByRole('textbox',{name:'Left out'}).fill('Never saved.');
    await page.getByRole('textbox',{name:'Left out'}).press('Escape');
    await page.getByText('Weather routing.',{exact:true}).waitFor();
    await page.locator('.stage-line').getByRole('button',{name:/Plan/}).click();
    const part = page.locator('[data-part="part/tide-clock"]');
    await part.waitFor();
    await shot('board-code-taken-after');
    await page.locator('[data-element="purpose"] .board-card').click();
    await click('Project details');
    const registry = page.getByRole('region', { name: 'No part yet' });
    await registry.getByRole('heading',{name:'No part yet'}).waitFor();
    await click('Map code', registry);
    await registry.getByText('clock/index.js', { exact: true }).waitFor();
    await registry.scrollIntoViewIfNeeded();
    await shot('registry-unmapped-after');
    await click('esc Board');
    await part.dblclick();
    for (const kind of ['Flow','States','Look','Decision','Package']) {
      assert.equal(await page.locator('.part-section').count(),0);
      await click(kind);
      await page.getByLabel('Name',{exact:true}).waitFor();
      await click('Cancel');
    }
    assert.equal((await rpc('plan.read', { project_id: planned })).items.length, 6);
    refuse = true;
    const failed = codeFolder('Refused draft');
    await open(failed);
    await page.getByRole('alert').filter({ hasText: 'Could not draft' }).waitFor();
    await draft.waitFor();
    await field.waitFor();
    assert.equal(fs.existsSync(path.join(failed, '.tasktap')), false);
    await field.fill('Decline this draft and let me write the parts.');
    await click('Draft vision and parts');
    await page.getByRole('alert').filter({ hasText: 'without proposing parts' }).waitFor();
    await page.locator('[data-element=purpose] .board-card').click();
    await page.getByRole('button',{name:'New part'}).waitFor();
    await page.keyboard.press('Escape');
    // The first drawing is itself a user entry. Opening the pad is read-only.
    const sketch = folder('Harbour sketch');
    await open(sketch);
    await page.locator('.bar [aria-label="Draw"]').click();
    const paper = page.getByLabel('Drawing canvas');
    await paper.waitFor();
    assert.deepEqual(snapshot(sketch), []);
    await require('./surface-inventory.cjs')(page,'pad-empty');
    const box = await paper.boundingBox();
    await page.mouse.move(box.x + 35, box.y + 48);
    await page.mouse.down();
    await page.mouse.move(box.x + 96, box.y + 70, { steps: 5 });
    await page.mouse.up();
    await page.getByLabel('What the sketch shows').fill('Choose a harbour and see its next tide.');
    await click('Draft project from sketch');
    await page.locator('.tab').getByText('Draft from sketch',{exact:true}).waitFor();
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
    // A normal first Composer task fills the plan and can guide the person while it runs.
    const work = folder('Tide reader');
    await rpc('own_model.remove',{});
    const workId = await open(work);
    await page.locator('.newt').click();
    const input = page.locator('.sheet #capture-input');
    await input.fill('Write a tide reader');
    await input.press('Enter');
    const term = page.locator('.term:not([hidden]) .xterm-helper-textarea').first();
    await page.locator('.side .srow button.row').filter({hasText:'Write a tide reader'}).click();
    await term.evaluate(el=>el.focus());
    await page.waitForFunction(() => [...__ws.engines.keys()].some(id => __ws.text(id)?.includes('Write a tide reader')));
    // “The project’s folder”. The first run is in Record, kept on the device until the first plan edit.
    const running = (await rpc('plan.record', {project_id:workId})).lines;
    assert.equal(running.length, 1);
    assert.equal(running[0].action, 'started');
    assert.equal(running[0].thing, 'Write a tide reader');
    assert.deepEqual(snapshot(work), []);
    assert.equal(await page.locator('.project-composer').count(),0);
    await shot('terminal-opens-with-task-after');
    fs.writeFileSync(path.join(work,'start-work'),'');
    fs.writeFileSync(path.join(work,'point-now'),'');
    const pointer = page.locator('.pane .project-pointer');
    await pointer.waitFor();
    assert.equal(await page.locator('.tree .project-pointer').innerText(),await pointer.innerText());
    assert.equal(await page.locator('.project-page:visible').count(),0);
    assert.ok(await term.evaluate(el=>el===document.activeElement));
    await shot('pointer-after');
    await pointer.press('Enter');
    await page.getByRole('heading',{name:'Look',exact:true}).waitFor();
    assert.equal(await page.locator('.pane:has(.project-page) .xterm:visible').count(),0);
    await shot('pointer-followed-after');
    await shot('look-first-after');
    await pointer.waitFor({state:'detached'});
    fs.writeFileSync(path.join(work,'point-again'),'');
    await page.locator('.tree .project-pointer').click();
    await page.locator('.pad-question').getByText('Sketch the harbour entrance.').waitFor();
    await shot('pointer-pad-after');
    fs.writeFileSync(path.join(work,'point-draft'),'');
    await page.locator('.tree .project-pointer').filter({hasText:'Check the timing part.'}).press('Enter');
    await page.locator('.project-draft [data-pointed-entry]').getByText('Tide clock',{exact:true}).waitFor();
    await page.locator('.project-draft [data-proposal]').nth(2).waitFor();
    assert.ok(fs.existsSync(path.join(work,'reader.js')));
    const firstPlan = await rpc('plan.read',{project_id:workId});
    assert.deepEqual(firstPlan.proposals.map(p=>p.author.agent),['fixture','fixture','fixture']);
    assert.equal((await rpc('home.needs',{project_id:workId})).needs.length,1);
    assert.equal(await page.locator('.project-draft .key').count(),1);
    await take.press('Enter');
    await part.waitFor();
    const portableRun = path.join(work, '.tasktap/project/record', running[0].id + '.jsonl');
    assert.deepEqual(JSON.parse(fs.readFileSync(portableRun, 'utf8')), running[0]);
    const projectArgs = {project_id:workId};
    const packageKey = 'package/reader';
    const packageElement = {key:packageKey,name:'Reader package',text:'Return the reader.',pictures:[],
      body:{kind:'package',part:'part/tide-clock',package:{state:'draft',not_handling:[],cleared_first:[],pieces_to_reuse:[],depends_on:[]}}};
    await rpc('plan.change',{...projectArgs,edit:{kind:'write',element:packageElement,after:null}});
    fs.writeFileSync(path.join(work,'dial.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
    const placed = await rpc('picture.place',{...projectArgs,at:'part/tide-clock',file:'dial.svg',cwd:work,sentence:'The tide dial.'});
    if (placed.proposal) await rpc('plan.take',{...projectArgs,proposal:placed.proposal,if_rev:(await rpc('plan.read',projectArgs)).rev});
    const places = [
      ['purpose','[data-element="purpose"]'],['part/tide-clock','[data-board-key="part/tide-clock"].selected'],[placed.picture.file,'figure[data-picture]'],
      [packageKey,'.package-detail'],['registry','.registry'],['settings/models','#set-tab-models[aria-selected=true]'],['result','.result-pane']
    ];
    fs.writeFileSync(path.join(work,'places.json'),JSON.stringify(places.map(([place])=>place)));
    for (const [i,[place,selector]] of places.entries()) {
      const line = page.locator('.tree .project-pointer').filter({hasText:'Destination '+(i+1)});
      await line.press('Enter');
      await page.locator(selector+':visible').first().waitFor();
      if (place.startsWith('settings/')) await page.keyboard.press('Escape');
      await line.waitFor({state:'detached'});
      fs.writeFileSync(path.join(work,'followed-'+i),'');
    }
    fs.writeFileSync(path.join(work,'finish-now'),'');
    const standalone = folder('First ordinary task');
    const standaloneId = await open(standalone);
    await page.locator('.newt').click();
    await input.fill('Write a reader without a pointer');
    await input.press('Enter');
    await page.waitForFunction(id=>[...__ws.records.thoughts.values()].some(t=>t.project_id===id && t.status==='done'),standaloneId);
    const singleRun = await page.evaluate(id=>[...__ws.records.thoughts.values()].filter(t=>t.project_id===id).length,standaloneId);
    assert.equal(singleRun,1);
    assert.ok(fs.existsSync(path.join(standalone,'reader.js')));
    await page.getByRole('tab',{name:'Project',exact:true}).click();
    await page.locator('.project-draft .key').first().waitFor();
    assert.equal(await page.locator('.project-draft .key').count(),1);
    const complete = await rpc('plan.read',{project_id:standaloneId});
    assert.deepEqual(complete.proposals.map(p=>p.edit.element.body.kind).sort(),['part','part','purpose']);
    await enable();
    refuse = false;
    const partial = codeFolder('Empty plan directory');
    fs.mkdirSync(path.join(partial, '.tasktap/project'), { recursive: true });
    const partialBefore = snapshot(partial);
    const partialId = await open(partial);
    await page.locator('.tab[data-id=project]').click();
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
      'Verified the empty window, all three folder starts, deferred writes, chip agent, helper refusal, five plan editors, Look and unmapped code.',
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
module.exports = {worker};
if(require.main===module) main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
