// “The surface in the app's own hand”: the pictures use a disposable Git project,
// an isolated fixture worker and the built pages on a real device connection.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('playwright');
const { planService } = require('./project-surface-check.cjs');
const { serve, open, scene } = require('./motion-pages.cjs');
const { connectPage } = require('./rebuild-loop.cjs');

const captureEnd = require('./surface-end.cjs');
const root = path.resolve(__dirname, '..');
const id = '01930000-0000-7000-8000-000000000011';
const size = { width: 1200, height: 760 };
const dest = process.argv[2];
const currentBuild = !process.env.TASKTAP_SURFACE_DIST;
assert.ok(dest, 'Choose a folder for the screen pictures');

function worker() {
  if (process.argv.at(-1).startsWith('print:')) return console.log(process.argv.at(-1).slice(6));
  const cli = process.argv[process.argv.indexOf('--hook') + 1];
  const send = (args, data) => require('node:child_process').execFileSync(cli, args, { input: JSON.stringify(data) });
  const prompt = process.argv[process.argv.indexOf('--instructions') + 1];
  if (prompt.includes('tasktap project read --at part/project-surface')) {
    const fs = require('node:fs');
    const part = require('node:child_process').execFileSync(cli, ['project','read','--at','part/project-surface'], {encoding:'utf8'});
    const code = fs.readFileSync('.tasktap/project/code.json','utf8');
    fs.writeFileSync('drawing-request.txt',[prompt,part,code].join('\n'));
    fs.writeFileSync('project-face.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150" data-kind="Screen" data-view="Looks"><rect x="2" y="2" width="296" height="146" rx="9" fill="#19191c" stroke="#53535c" stroke-width="2"/><g font-family="system-ui" fill="#f1f1f4"><text x="18" y="30" font-size="17">Project</text><text x="18" y="59" font-size="12" fill="#bcbcc5">Purpose</text><path d="M18 69h225" stroke="#aaa1c7" stroke-width="4"/><rect x="18" y="88" width="123" height="40" rx="5" fill="#29282e"/><rect x="152" y="88" width="128" height="40" rx="5" fill="#29282e"/><text x="29" y="113" font-size="15">Parts</text><text x="164" y="113" font-size="15">Decisions</text></g></svg>');
    require('node:child_process').execFileSync(cli, ['project','show','project-face.svg','--at','part/project-surface','--says','Purpose leads into parts and decisions.']);
    process.stdin.resume();
    return;
  }
  const event = (kind, more = {}) => send(['hook', 'fixture'], { id: kind, kind, ...more });
  event('ready');
  event('turn_started');
  require('node:fs').writeFileSync('contract.txt', 'Each project has its plan.\n');
  send(['package', 'report'], {
    built: ['The contract names the plan files and their calls.'],
    learned: ['The terminal and the plan share one project.'],
    turned: [{ text: 'The drawing stays beside its terminal.' }],
    open: [],
    matches_picture: true,
  });
  event('turn_finished', { answer: 'The contract names the plan files and their calls.' });
}
async function main() {
  const temp = fs.realpathSync(temporaryFolder(path.join(os.tmpdir(), 'tasktap-surface-')));
  const folder = path.join(temp, 'Tea card'),
    programs = path.join(temp, 'bin');
  const plan = path.join(folder, '.tasktap/project');
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(temp, 'gitconfig') };
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Surface Check\n email = check@example.invalid\n');
  fs.mkdirSync(programs);
  // The automatic result check uses one of the supported reviewer adapters.
  // Its fixture reads the complete worker brief and returns no findings.
  fs.writeFileSync(path.join(programs,'claude'), `#!/bin/sh\ncat >/dev/null\nprintf '%s\\n' '{"answer":[]}'\n`, {mode:0o755});
  fs.writeFileSync(path.join(programs, 'fixture-agent'), '#!' + process.execPath + '\n(' + worker.toString() + ')();', {
    mode: 0o755,
  });
  fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), plan, { recursive: true });
  for (const f of [
    'ui/src/tokens.css',
    'site/app/shots/story-place.webp',
    'site/app/shots/story-result.webp',
    'site/app/shots/chrome-mark.webp',
  ]) {
    fs.mkdirSync(path.dirname(path.join(folder, f)), { recursive: true });
    fs.copyFileSync(path.join(root, f), path.join(folder, f));
  }
  const pkg = path.join(plan, 'packages/the-contract.md');
  fs.writeFileSync(
    pkg,
    fs
      .readFileSync(pkg, 'utf8')
      .replace('State: draft', 'State: ready')
      .replace('At: part/core', 'At: part/project-surface'),
  );
  fs.writeFileSync(path.join(folder, 'surface.ts'), 'export const panel = "tab";\n');
  const git = (...args) => execFileSync('git', args, { cwd: folder, env, stdio: 'pipe' });
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'Open the project');
  fs.mkdirSync(dest, { recursive: true });
  const core = await planService(temp, programs, env),
    server = await serve(process.env.TASKTAP_SURFACE_DIST || path.join(root, 'ui/dist'));
  const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
  let page;
  const shot = async (name, subject = page) => {
    await subject.locator('.project-page [aria-label="Reading picture"]:visible').first().waitFor({state: 'hidden'});
    await subject.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    });
    await require('./surface-inventory.cjs')(subject,name);
    await subject.screenshot({ path: path.join(dest, name + '.png'), scale: 'css', animations: 'disabled' });
    console.log(name);
  };
  try {
    await core.rpc('put',{c:'prefs',id:'agent_roles',patch:{draw:'fixture',build:'fixture',challenge:'fixture-probed',check:'claude'}});
    await core.rpc('agents.detect', {agents: ['fixture'], unchecked: false});
    await core.rpc('project.add', { id, folder });
    const read = () => core.rpc('plan.read', { project_id: id });
    const part = 'part/project-surface';
    for (const [key, name, text, body] of [
      ['states/project-surface/waiting', 'Waiting', 'The session has a drawing to review.', { kind: 'state', part }],
      ['states/project-surface/agreed', 'Agreed', 'The agent marked the agreement reached in its terminal.', { kind: 'state', part }],
      [
        'look/drawing',
        'Drawing colours',
        'Each named colour keeps its meaning through the draw-back.',
        { kind: 'look', at: part, tokens: null },
      ],
      [
        'decided/keyboard',
        'The terminal keeps the keyboard',
        'A posted drawing leaves the terminal ready for the next command.',
        { kind: 'decision', at: part },
      ],
    ])
      await core.rpc('plan.write', {
        project_id: id,
        if_rev: (await read()).rev,
        edit: { kind: 'write', after: null, element: { key, name, text, body, pictures: [] } },
      });
    await core.rpc('registry.map', { project_id: id, code: { kind: 'file', path: 'surface.ts' }, at: part });
    for (const [key, labels, sentence] of [
      ['core',['Plan','Service','Window'],'The service reads the plan and updates the window.'],
      ['speech',['Capture','Transcribe','Send'],'A recording becomes words for the agent.'],
    ]) {
      const file = '.tasktap/project/scratch/'+key+'-flow.svg';
      const nodes = labels.map((label,i) => '<rect x="'+(6+96*i)+'" y="28" width="76" height="39" rx="6" fill="#222126" stroke="#91889e"/><text x="'+
        (44+96*i)+'" y="52" text-anchor="middle" font-family="system-ui" font-size="13" fill="#eee">'+label+'</text>').join('');
      fs.writeFileSync(path.join(folder,file),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 282 96">'+nodes+
        '<path d="M83 48h16l-5-4m5 4-5 4m85-4h16l-5-4m5 4-5 4" fill="none" stroke="#eab676" stroke-width="2"/></svg>');
      const page=await read();
      const at='part/'+key;
      const rev=await core.rpc('plan.write',{project_id:id,if_rev:page.rev,edit:{kind:'picture',at,picture:{file,sentence,view:'flow'}}});
      await core.rpc('plan.mark',{agreed:true,project_id:id,at,if_rev:rev.rev});
    }
    await core.rpc('thought.capture', {
      id: '01930000-0000-7000-8000-000000000114',
      source: 'typed',
      text: 'Compare the two drawings.',
      strokes: [],
      mode: 'note',
    });
    page = await browser.newPage({ viewport: size });
    page.setDefaultTimeout(12000);
    await connectPage(page, core, server.url);
    const btn = (name, within = page) => within.getByRole('button', { name, exact: true });
    await page.locator('[data-workspace="' + id + '"] .name').click();
    await page.locator('[data-part="' + part + '"]').waitFor();
    const scroller = page.locator('.project-page');
    const card = page.locator('.board-thing.part').filter({has:page.locator('[data-part="'+part+'"]')});
    if (currentBuild) {
      await card.locator('.face-art').first().waitFor();
      await card.locator('.board-card').waitFor();
      await page.locator('[data-part="'+part+'"]').dblclick();
      assert.equal(await scroller.locator('.face-empty').count(), 0);
      assert.equal(fs.existsSync(path.join(folder,'drawing-request.txt')),false);
      await page.evaluate(()=>{__speech.cap.agent='fixture';__speech.cap.current=null;});
      await page.locator('.bar [aria-label="Draw"]').click();
      await btn('Part').click();
      await page.getByRole('menuitemradio',{name:'Project surface',exact:true}).click();
      await btn('Ask for a drawing').click();
      await page.locator('.tab').getByText('Draw Project surface',{exact:true}).waitFor();
      await page.locator('.tab[data-id=draw]').click();
      const pad = page.getByRole('tabpanel',{name:'Draw',exact:true});
      await pad.locator('.picture-panel figure.rendered').waitFor();
      await page.locator('.side .srow').getByText('Draw Project surface', {exact:true}).waitFor();
      await page.locator('.tab').getByText('Draw Project surface', {exact:true}).waitFor();
      const prompt = fs.readFileSync(path.join(folder,'drawing-request.txt'),'utf8');
      for (const term of ['tasktap project read --at part/project-surface','Draw back','Waiting','The terminal keeps the keyboard','surface.ts'])
        assert.ok(prompt.includes(term),term);
      await btn('Close Draw').click();
      await page.locator('.tab[data-id="project"]').click();
      const up = scroller.locator('.path-heading h1 button').first();
      if (await up.count()) await up.click();
      else if (await btn('esc Board',scroller).count()) await btn('esc Board',scroller).click();
    }
    const element = (await read()).items.find((i) => i.element.key === part).element;
    element.pictures = [...element.pictures,
      {
        file: '.tasktap/project/scratch/agreement.svg',
        sentence: 'The agent draws, the person points and the worker checks the result.',
      },
    ];
    await core.rpc('plan.write', {
      project_id: id,
      if_rev: (await read()).rev,
      edit: { kind: 'write', after: null, element },
    });
    await core.rpc('plan.mark', { agreed:true, project_id: id, if_rev: (await read()).rev, at: part });
    if (currentBuild) {
      await card.locator('.part-face[data-view="looks"] img').evaluate(i=>i.decode());
      assert.equal(await card.locator('.part-face').count(),1);
      const cover=await card.locator('figure').getAttribute('data-picture');
      await card.locator('.board-card').click();
      await btn('Next picture',page.locator('.selection-keys')).click();
      assert.notEqual(await card.locator('figure').getAttribute('data-picture'),cover);
      // Returning to the primary face does not create another board pin or file.
      for(let i=0;i<12 && await card.locator('figure').getAttribute('data-picture')!==cover;i++)await btn('Next picture',page.locator('.selection-keys')).click();
      assert.equal(await card.locator('figure').getAttribute('data-picture'),cover);
      await card.locator('.part-face img').evaluate(i=>i.decode());
      await scroller.evaluate(el => el.scrollTo(0,0));
      await page.locator('.tab[data-id="project"]').click();
      await page.evaluate(()=>__ws.command('focus'));
      await page.waitForFunction(()=>!document.querySelector('.project-page .changing'));
      await page.locator('.project-board').focus();
      await page.keyboard.press('Escape');
      await page.locator('.board-fit').dispatchEvent('click');
      await shot('project-faces-after');
      await shot('board-full-after');
    }
    if (!currentBuild) { await captureEnd(page, dest, 'project', scroller.locator('button:visible').last()); await shot('project'); }
    // The narrow-pane checkpoint can move the picture as the board refits.
    // Return opens the focused card at every width.
    const partCard = page.locator('[data-part="' + part + '"]');
    await partCard.press('Enter');
    if (currentBuild) {
      await scroller.locator('.part-worktable').waitFor();
      await scroller.locator('.part-face[data-view="flow"] img').evaluate(i=>i.decode());
      assert.equal(await scroller.locator('.part-face').count(),2);
      await shot('part-face-after');
      if (process.argv.includes('--faces')) return;
      await page.evaluate(()=>__ws.command('focus'));
    }
    for (const name of ['Flow', 'States', 'Screen drawings', 'Decisions', 'Packages']) {
      if (currentBuild) {
        const section = {Flow:'Flow', States:'States', 'Screen drawings':'Screen drawings', Decisions:'Decision', Packages:'Package'}[name];
        await scroller.getByRole('region', {name:section,exact:true}).scrollIntoViewIfNeeded();
      } else await btn(name).click();
      if (name === 'Flow') {
        const art = currentBuild ? scroller.locator('.part-face[data-view=flow]') : scroller.locator('figure[data-picture=".tasktap/project/scratch/agreement.svg"]');
        await art.locator('img').waitFor();
        assert.equal(await art.count(), 1);
        const step = scroller.locator('.step-card').first();
        assert.equal(await step.locator('button .step-copy > span').count(), 1);
      }
      if (name === 'Screen drawings') await scroller.locator('figure img').first().evaluate(image => image.decode());
      await shot('part-' + name.toLowerCase());
      if (name === 'Flow') await captureEnd(page, dest, 'part-flow', scroller.locator('button:visible').last());
    }
    if (currentBuild) await scroller.locator('.part-package').first().click();
    await page.getByRole('button', {name:'Build',exact:true}).last().waitFor();
    await shot('package');
    const editOutcome = btn('Edit Outcome');
    const inline = await editOutcome.count();
    if (inline) await editOutcome.click();
    else {
      // Archived builds used the Change key on the brief.
      await page.locator('.package-detail .plan-line').first().click();
      await btn('Change', page.locator('.package-detail')).click();
    }
    const editor = scroller.locator(inline ? '.package-editor' : '.plan-editor');
    await editor.waitFor();
    await shot('package-editor');
    await captureEnd(page, dest, 'package-editor', editor.locator('.plan-actions'));
    await btn('Cancel').click();
    if (currentBuild) await page.locator('.path-heading h1 button').nth(1).click();
    else await btn('Decisions', page.locator('.plan-views')).click();
    await btn('Show code').click();
    await btn('surface.ts').click();
    await page.locator('.registry-source pre').waitFor();
    await shot('registry');
    fs.writeFileSync(path.join(folder, 'surface.ts'), 'export const panel = "split";\n');
    await core.rpc('own_model.set', { address: 'http://127.0.0.1:1/v1', model: 'fixture', key: null });
    const reviewKey = currentBuild ? btn('Review') : page.getByRole('button',{name:/^(Review|Reconcile)$/});
    await reviewKey.waitFor();
    await reviewKey.scrollIntoViewIfNeeded();
    if ((await reviewKey.getAttribute('aria-haspopup')) === 'menu') {
      await reviewKey.click();
      await shot('reconcile');
      await page.keyboard.press('Escape');
    } else await shot('reconcile');
    await core.rpc('package.launch', {
      project_id: id,
      package: 'package/the-contract',
      attempt: '01930000-0000-7000-8000-000000000113',
    });
    await page.waitForFunction(async project=>{
      const activity=await __ws.call('package.activity',project);
      return activity.runs.some(r=>r.package==='package/the-contract' && r.state==='kept') && activity.checks.some(c=>c.at==='package/the-contract' && c.readers===2);
    },id);
    await page.evaluate(id=>__ws.call('host.show',{surface:'workspace',at:'review:'+id+'/build'}),id);
    await page.locator('.package-name').filter({hasText:'The contract'}).click();
    // The last reviewer can take the foreground between opening the package
    // and its first paint. Return to the same project tab after that arrival.
    await page.waitForFunction(()=>{
      const panel=document.querySelector('section[aria-label="Package result"]');
      if (panel?.offsetWidth && panel.querySelector('.package-picture img')?.naturalWidth) return true;
      const tab=document.querySelector('.tab[data-id=project]');
      if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
      return false;
    });
    await page.locator('.package-compare').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.locator('.package-picture img').waitFor();
    await shot('package-result');
    for (const at of ['behaviour', 'models', 'projects']) {
      await page.evaluate((at) => __ws.open({ kind: 'settings', at }), at);
      await page.locator(at === 'behaviour' ? '.set-pane textarea' : '.set-pane .set').first().waitFor();
      await page.waitForTimeout(240);
      await shot('settings-' + at);
      await page.keyboard.press('Escape');
    }
    await page.locator('.row.saved').click();
    const find = page.getByRole('searchbox',{name:'Find finished tasks'});
    await find.waitFor();
    await shot('for-later');
    if (!process.env.TASKTAP_SURFACE_DIST) {
      await find.fill('The contract');
      await page.locator('.saved-row[data-thought]').filter({hasText:/contract/i}).first().click();
      const result = page.getByRole('tabpanel', { name: 'Result', exact: true });
      await result.getByRole('region', { name: 'Package result' }).waitFor();
      await result.locator('.package-picture img').evaluate(img => img.decode());
      await shot('result');
      await result.getByRole('button', { name: 'Changes', exact: true }).click();
      await result.locator('.files').waitFor();
      assert.equal(await page.getByRole('dialog').count(), 0);
    }
    // The notch's native geometry and pointer events come from its host.
    const records = scene('busy');
    records.projects = [...records.projects, ...(await page.evaluate(() => [...__ws.records.projects.values()]))];
    const notch = await open(browser, {
      label: 'notch',
      records,
      url: server.url,
      viewport: size,
      dpr: 1,
      projectFixture: await core.connect(),
    });
    await notch.evaluate(() => {
      __fake.emit({
        do: 'geometry',
        width: 185,
        height: 32,
        cutout: true,
        compact: false,
        surfaceWidth: 432,
        surfaceOffset: 0,
        span: 560,
        pixel: 1,
        corner: 10,
        offset: 0,
        available: 700,
        collapsed: false,
      });
    });
    const count = notch.getByRole('button', {name:/Open waiting terminal/});
    await count.waitFor();
    await shot('notch-prompt', notch);
  } catch (e) {
    if (page) console.error((await page.locator('body').innerText()).slice(-2500));
    throw e;
  } finally {
    await browser.close();
    await core.close();
    await server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
