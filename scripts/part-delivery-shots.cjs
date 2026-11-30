// Photograph the live plan reader receiving a new delivery state at the same plan revision.
const { chromium, webkit } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { serve } = require('./motion-pages.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function photograph(browser, server, width, screen, out) {
  let publish, nextVersion = 1, snapshot;
  const codex = {session: 'first', agent: 'codex'}, claude = {session: 'second', agent: 'claude'};
  const clean = {unread: {}, different: [], unplaced: {}};
  const changed = {unread: {'flow/timer/0':[codex], 'flow/timer/1':[claude], 'look/timer':[claude,codex]}, different: ['timer.svg'],
    unplaced: {'ui/src/workspace/flow.css':[claude], 'ui/src/workspace/flow.tsx':[codex]}};
  const page = await visit(browser, server.url, screen, 'normal', scene => {
    snapshot = {...scene.plan, activity: changed, record_version:'1'};
    const question = {agreement:'unagreed', element:{key:'open/cue',name:'Who starts the next cue?',text:'Who starts the next cue?',
      author:{kind:'agent',agent:'claude'}, body:{kind:'question',at:'part/timer'}, pictures:[]}};
    snapshot.items = [...snapshot.items,question].map(item => item.element.key === 'flow/timer/1'
      ? {...item, element:{...item.element, name:'Advance to the next rehearsal cue when the music reaches the last bar and the lights are ready'.repeat(2)}} : item);
    const base = scene.fixtureCall;
    scene.fixtureCall = (name, args) => {
      if (name !== 'plan.read') return base(name, args);
      if (args.since_record !== snapshot.record_version) return snapshot;
      return new Promise(resolve => { publish = resolve; });
    };
  });
  try {
    await page.setViewportSize({ width, height:760 });
    const capture = async (name, node) => {
      await node.scrollIntoViewIfNeeded();
      await node.screenshot({path:path.join(out, browser.browserType().name()+'-'+width+'-'+name+'.png'),animations:'disabled'});
    };
    const handOver = () => {snapshot = {...snapshot,activity:clean,record_version:String(++nextVersion)}; publish?.(snapshot);};
    if (screen === 'board') {
      const files = page.locator('.unplaced-files');
      await capture('closed-files', files);
      await files.getByRole('button').click();
      assert.equal(await files.locator('.unplaced-file').count(), 2);
      await capture('open-files', files);
      handOver();
      await files.waitFor({state:'detached'});
      await capture('placed', page.locator('.stage-head'));
    } else {
      const face = page.locator('.part-face').first();
      await face.locator('.picture-difference').waitFor();
      await capture('different', face);
      const row = page.locator('[data-element="look/timer"]');
      await row.locator('.plan-line').click();
      assert.deepEqual(await row.locator('.delivery-text').allTextContents(),
        ['Claude Code has not read this change yet', 'Codex has not read this change yet']);
      assert.equal(await row.getByRole('img', {name:'Codex has not read this change yet'}).count(), 1);
      await capture('row', row);
      const question = page.locator('[data-element="open/cue"]');
      assert.equal(await question.locator('input,textarea,kbd').count(), 0);
      await capture('question', question);
      const flow = page.locator('[data-tool="flow"].part-section');
      await capture('flow', flow.locator('.step-card').first());
      const step = flow.locator('.step-card').nth(1);
      const mark = await step.locator('.delivery-ring').boundingBox();
      const name = await step.locator('strong').boundingBox();
      assert.equal(mark.width, 20);
      assert.ok(mark.x + mark.width <= name.x + name.width + 1, 'A long step name leaves room for its ring');
      await flow.locator('.delivery-heading').click();
      await flow.locator('.delivery-heading .delivery-ring').first().waitFor();
      assert.equal(await flow.locator('.delivery-heading .delivery-ring').count(), 2);
      await capture('closed-section', flow);
      handOver();
      await page.locator('.delivery-ring').first().waitFor({state:'detached'});
      assert.equal(await page.locator('.delivery-text,.picture-difference').count(), 0);
      await capture('received', row);
      await capture('matches', face);
    }
    assert.deepEqual(page.errors, []);
  } finally { await page.context().close(); }
}

async function main() {
  const out = process.argv[2];
  assert.ok(out, 'Supply a temporary output directory');
  fs.mkdirSync(out,{recursive:true});
  const server = await serve(path.resolve(__dirname,'../ui/dist'));
  try {
    for (const engine of [chromium,webkit]) {
      const browser = await engine.launch();
      try {
        for (const width of [360,720,1180]) for (const screen of ['part','board'])
          await photograph(browser,server,width,screen,out);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
}
main().catch(e => {console.error(e);process.exitCode=1;});
