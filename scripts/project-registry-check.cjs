// “The code registry”: a built window and real core, with a loopback model in a disposable project.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { planService } = require('./project-surface-check.cjs');

async function main() {
  const root = path.join(__dirname,'..');
  const temp = temporaryFolder(path.join(os.tmpdir(),'align52-registry-'));
  const folder = path.join(temp,'clock-fixture','Tea card');
  fs.cpSync(path.join(root,'core/tests/fixtures/project-plan'),path.join(folder,'.align52/project'),{recursive:true});
  const parts = path.join(folder,'.align52/project/parts.md');
  fs.writeFileSync(parts,fs.readFileSync(parts,'utf8').replace('The Rust service keeps the plan, runs agents and terminals, and serves the windows over a local connection.','The core displays time on a 12-hour clock.'));
  const source = path.join(folder,'clock.rs');
  fs.writeFileSync(source,'pub const HOURS: usize = 12;');
  const piece = {kind:'file',path:'clock.rs'};
  let hints = 0, reviews = 0;
  const provider = http.createServer(async (req,res) => {
    let raw = ''; for await (const data of req) raw += data;
    const input = JSON.parse(raw);
    const text = JSON.stringify(input.messages);
    assert.ok(text.includes('clock.rs'));
    let answer;
    if (text.includes('HOURS')) {
      assert.ok(text.includes('24'));
      answer = 'The core shows a 24-hour clock.';
      reviews++;
    } else {
      answer = [{code:piece,part:'part/core'}];
      hints++;
    }
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({answer})}}]}));
  });
  await new Promise(ok => provider.listen(0,'127.0.0.1',ok));
  const address = 'http://127.0.0.1:' + provider.address().port + '/v1';
  const core = await planService(temp);
  const web = await serve(path.join(root,'ui/dist'));
  const browser = await engine.launch();
  let page;
  try {
    const records = scene('busy'), id = records.ids.projects.cuegrid;
    const p = records.projects.find(p => p.id===id);
    p.name='Tea card'; p.folder=folder;
    records.prefs = [...records.prefs.filter(p => p.id!=='own_model'), {id:'own_model',value:{model:'fixture',address},rev:1}];
    await core.rpc('project.add',{id,folder});
    await core.rpc('own_model.set',{address,model:'fixture',key:null});
    page = await open(browser,{label:'workspace',records,url:web.url,query:'?project='+id+'&tab=project',projectFixture:await core.connect()});
    const button = (name) => page.getByRole('button',{name,exact:true});
    await page.evaluate(() => { window.__ws.menu.dry = true; });
    const checkAgentTask = async (key, title) => {
      await button(key).click();
      // The browser bridge records this capture without starting a CLI.
      await page.getByRole('menuitemradio', {name:'Codex', exact:true}).click();
      await page.waitForFunction(title => window.__fake.sent?.text.split('\n')[0] === title, title);
    };
    const details=async pane=>{await pane.locator('[data-board-key="purpose"] .board-card').click();await pane.getByRole('button',{name:'Project details',exact:true}).click();};
    await details(page);
    await button('Map code').click();
    await checkAgentTask('Map with agent', 'Map code to parts');
    await button('Use Core').click();
    await page.getByRole('region',{name:'No part yet',exact:true}).waitFor({state:'detached'});
    await page.getByRole('heading', {name:'Project details'}).getByRole('button', {name:'Tea card',exact:true}).click();
    await page.locator('[data-part="part/core"]').dblclick();
    await require('./part-list.cjs')(page);
    await button('Show code').click();
    await button('clock.rs').click();
    await page.getByText('pub const HOURS: usize = 12;', {exact:true}).waitFor();
    fs.writeFileSync(source,'pub const HOURS: usize = 24;');
    await page.getByText('pub const HOURS: usize = 24;', {exact:true}).waitFor();
    const live = process.env.ALIGN52_TEST_OLLAMA;
    if (live) await core.rpc('own_model.set',{address:live,model:process.env.ALIGN52_TEST_MODEL,key:null});
    await checkAgentTask('Review', 'Review Core');
    assert.deepEqual(await page.evaluate(()=>window.__fake.sent.work_at),{at:'part/core',word:'reading'});
    await button('Review').click();
    await page.getByRole('menuitemradio',{name:'Helper',exact:true}).click();
    // “What an agent writes holds at once”. The reviewed sentence reaches disk and the open part.
    const wording = live ? /24|twenty.four/i : /The core shows a 24-hour clock/;
    const doc = path.join(folder,'.align52/project/parts.md');
    await page.locator('.project-page').getByText(wording).first().waitFor({timeout:120000});
    assert.match(fs.readFileSync(doc,'utf8'),wording);
    assert.equal(await button('Take').count(),0);
    assert.equal(hints,1);
    assert.equal(reviews,live ? 0 : 1);
    const own = path.join(temp,'repo-fixture','Tea card');
    fs.mkdirSync(path.dirname(own),{recursive:true});
    execFileSync('git',['clone','--quiet','--no-checkout','--local','--no-hardlinks',root,own]);
    execFileSync('git',['-C',own,'checkout','HEAD','--','.',':(exclude).align52']);
    fs.cpSync(path.join(root,'core/tests/fixtures/project-plan'),path.join(own,'.align52/project'),{recursive:true});
    const ownId = '01930000-0000-7000-8000-000000000007';
    const options = await core.rpc('settings.models', {});
    options.choices.helper = {kind:'off'};
    await core.rpc('settings.models',{set:options.choices});
    await core.rpc('project.add',{id:ownId,folder:own,name:'Tea card'});
    const next = scene('busy');
    next.projects.push({...p,id:ownId,name:'Tea card',folder:own});
    const ownPage = await open(browser,{label:'workspace',records:next,url:web.url,query:'?project='+ownId+'&tab=project',projectFixture:await core.connect()});
    const loose = ownPage.getByRole('region',{name:'No part yet',exact:true});
    await details(ownPage);
    await loose.waitFor();
    const count=Number(await loose.locator('header > span').innerText());
    assert.ok(count > 200);
    assert.equal((await core.rpc('registry.read',{project_id:ownId})).no_part_yet,count);
    await ownPage.getByRole('heading', {name:'Project details'}).getByRole('button', {name:'Tea card',exact:true}).click();
    await ownPage.locator('[data-part="part/core"]').dblclick();
    await require('./part-list.cjs')(ownPage);
    await ownPage.locator('section[data-tool=package] .section-toggle').click();
    await ownPage.locator('section[data-tool=package] .plan-line').first().click();
    await ownPage.getByRole('button',{name:'Open package',exact:true}).click();
    await ownPage.getByText('The contract',{exact:true}).first().waitFor();
    assert.ok(!fs.existsSync(path.join(own,'.align52/project/code.json')));
    console.log('Align52 opened with '+count+' unmapped sources. Its Core packages opened with mapping untouched.');
    console.log('Project counted the file, offered its likely part, showed the outside edit, and showed the signed review.');
  } catch (e) {
    console.error(await page?.locator('.project-page').allInnerTexts(),core.calls.slice(-12)); throw e;
  } finally {
    await browser.close(); await core.close(); await web.close(); provider.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
main().catch(e => {console.error(e);process.exitCode=1;});
