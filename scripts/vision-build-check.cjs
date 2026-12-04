// “Vision and Build”. The real table opens the existing package path and
// starts the selected package. The fixture supplies dated run observations.
const assert = require('node:assert/strict');
const path = require('node:path');
const checkEngines = require('./check-engines.cjs');
const {open, serve} = require('./motion-pages.cjs');
const {fixture} = require('./craft-scenes.cjs');

async function checkConnections() {
  const {buildOrder} = await import('../ui/src/workspace/build-order.ts');
  const {plan} = fixture('many','build');
  const timer = 'package/timer', sheet = 'package/sheet';
  const edge = plan.board.at(-1);
  const order = () => buildOrder(plan).ordered.map(e => e.key);
  assert(order().indexOf(sheet) < order().indexOf(timer));
  plan.board.push({key:'pin/first-cue',part:edge.pin.body.from,x:0,y:0,
    pin:{body:{kind:'note',words:'First cue'},says:'First cue'}});
  edge.pin.body.from = 'pin/first-cue';
  assert(order().indexOf(sheet) < order().indexOf(timer));
  edge.pin.body.relation = 'joins';
  assert(order().indexOf(timer) < order().indexOf(sheet));
  edge.pin.body.relation = 'leads-to';
  plan.board.push({...edge, key:'pin/back', pin:{...edge.pin,
    body:{...edge.pin.body, from:edge.pin.body.to, to:edge.pin.body.from}}});
  const cycle = order();
  assert.equal(cycle.length, 5);
  assert.equal(new Set(cycle).size, 5);
  plan.items.reverse();
  assert.deepEqual(order(), cycle);
}

async function check(browser, url) {
  const {id, records, plan, fixtureCall} = fixture('many','build');
  const byName = name => plan.items.find(i => i.element.name === name).element;
  const sheet = byName('Import the cue sheet');
  sheet.name = 'Write the cue sheet';
  sheet.body.package.state = 'ready';
  const runs = fixtureCall('package.activity').runs.filter(r => r.package !== sheet.key);
  runs.push({package:'package/timer',state:'discarded',thought:'older',used:0,agent:'fixture'});
  runs.find(r => r.package === 'package/timer').used = 0;
  const edge = plan.board.at(-1);
  edge.pin.body.to = 'pin/cue';
  plan.board.push({key:'pin/cue',x:0,y:0,part:null,pin:{body:{kind:'note',words:'Cue'},says:'Cue'}},
    {...edge,key:'pin/order-two',pin:{...edge.pin,body:{...edge.pin.body,from:'pin/cue',to:'part/timer'}}});
  let dispatched;
  const page = await open(browser,{
    label:'workspace',url,records,dpr:1,query:'?project='+id+'&tab=project&focus=review:'+id+'/build',
    projectFixture:(name,args) => {
      if (name === 'package.activity') return {runs,checks:[],messages:[],choose_reviewer:false};
      if (name === 'package.launch') { dispatched = args; return args.attempt; }
      return fixtureCall(name,args);
    },
  });
  try {
    page.setDefaultTimeout(6000);
    const table = page.getByRole('table',{name:'Packages in build order'});
    await table.waitFor();
    const rows = table.locator('tbody tr');
    const row = name => rows.filter({has:page.getByRole('button',{name,exact:true})});
    const timer = row('Build the rehearsal timer');
    assert.equal(await rows.count(), 5);
    assert.equal(await rows.first().locator('.package-name').innerText(), 'Write the cue sheet');
    assert.deepEqual(await table.locator('th').allTextContents(), ['Package','Part','Waits for','Agent','State','Used']);
    await timer.locator('[data-column="Used"]').getByText('0',{exact:true}).waitFor();
    assert.equal(await timer.locator('[data-column="Waits for"]').innerText(), sheet.name);
    assert.equal(await row(sheet.name).locator('[data-column="Used"]').innerText(),'');
    const before = await rows.locator('.package-name').allTextContents();
    assert(before.indexOf('Build the rehearsal timer') < before.indexOf('Keep late cue changes'));
    await row('Sound the interval bell').getByRole('button',{name:'Build',exact:true}).click();
    assert.equal(dispatched.package,'package/bell','board order allows a start with an earlier part unfinished');
    assert.equal(dispatched.project_id, id);
    assert.ok(dispatched.attempt);
    assert.deepEqual(Object.keys(dispatched).sort(), ['attempt', 'package', 'project_id']);
    for (const width of [360,768,1280]) {
      await page.setViewportSize({width,height:760});
      const geometry = await rows.evaluateAll(rows => rows.map(row => {
        const state = row.querySelector('[data-column=State]');
        const used = row.querySelector('[data-column=Used]');
        return {height:row.offsetHeight, key:row.querySelector('button').offsetHeight,
          stateFits:state.scrollWidth<=state.clientWidth,usedFits:used.scrollWidth<=used.clientWidth,
          figures:getComputedStyle(used).fontVariantNumeric};
      }));
      assert(geometry.every(g => g.height === geometry[0].height && g.key >= 24 && g.stateFits && g.usedFits && g.figures.includes('tabular-nums')),JSON.stringify(geometry));
    }
    await require('./flat-check.cjs').checkpoint(page,'build-table');
    await timer.locator('[data-column="Part"]').click();
    await page.getByRole('heading',{name:'Build the rehearsal timer',exact:true}).getByRole('button',{name:'Build the rehearsal timer',exact:true}).waitFor();
    assert.deepEqual(page.errors,[]);
  } finally { await page.context().close(); }
}
(async () => {
  await checkConnections();
  const server = await serve(path.resolve(__dirname,'../ui/dist'));
  try {
    for (const engine of checkEngines()) {
      const browser = await engine.launch();
      try { await check(browser,server.url); console.log(engine.name()+' passed Build order, dispatch, usage, row bounds and navigation.'); }
      finally { await browser.close(); }
    }
  } finally { await server.close(); }
})().catch(e => {console.error(e);process.exitCode=1});
