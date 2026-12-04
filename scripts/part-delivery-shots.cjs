// Exercise delivery through the same revision-only updates that a running window receives.
const { chromium, webkit } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { checkRecordHover, LINE } = require('./record-hover.cjs');
const { serve } = require('./motion-pages.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const codex = {session:'first', agent:'codex'}, claude = {session:'second', agent:'claude'};
const part = 'part/timer', step = 'flow/timer/1';
const sentences = [
  'Keep the tempo when the conductor pauses.',
  'Sound the bell once after the last cue.',
  'Show the remaining time on every stand.',
];
const steps = ['Choose a cue', 'Start the clock', 'Call the next cue', 'Ring the bell'];
const changed = {
  unread:{[step]:[claude], 'decision/1':[codex], 'look/timer':[claude,codex]},
  different:['timer.svg'],
  unplaced:{'ui/src/workspace/flow.css':[claude], 'ui/src/workspace/flow.tsx':[codex]},
};

function example(key, name, text, body, writer) {
  return {agreement:'unagreed', element:{key,name,text,body,pictures:[],
    author:writer ? {kind:'agent',agent:writer} : {kind:'person'}}};
}

// Measure the first rendered text fragment so wrapping cannot move the ring down the paragraph.
async function aligned(row, words) {
  const offset = await row.evaluate((el, selector) => {
    const range = document.createRange();
    const text = el.querySelector(selector);
    range.selectNodeContents(document.createTreeWalker(text, NodeFilter.SHOW_TEXT).nextNode());
    const first = range.getClientRects()[0];
    const circle = el.querySelector('.delivery-ring').getBoundingClientRect();
    return circle.top + circle.height / 2 - first.top - first.height / 2;
  }, words);
  assert.ok(Math.abs(offset) <= 1.5, words+' first line and ring differ by '+offset+' px');
}

async function photograph(browser, server, width, screen, out) {
  let publish, snapshot;
  const page = await visit(browser, server.url, screen === 'package-list' ? 'package' : screen, 'normal', scene => {
    const writers = [null,'codex','claude',null];
    const items = scene.plan.items.filter(i => i.element.body.kind !== 'step');
    steps.forEach((name, i) => items.push(example('flow/timer/'+i, name,
      ['Choose the first cue on the rehearsal sheet.', 'Count down from the time on the cue.',
        'Read the following cue aloud.', 'Ring once when the rehearsal ends.'][i], {kind:'step',part}, writers[i])));
    sentences.forEach((text,i) => items.push(example('decision/'+i,text,text,{kind:'decision',at:part},writers[i])));
    items.push(example('open/cue','Who starts the next cue?','Who starts the next cue?',{kind:'question',at:part},'claude'));
    // Keep each recipient attached to its entry across all of the window’s views.
    items.push(example('look/stand','Stage clock','Keep the clock visible from the stands.',{kind:'look',at:part,tokens:null},'codex'));
    if (screen === 'package-list') {
      const first = items.find(i=>i.element.key==='package/timer');
      items.push({...first,element:{...first.element,key:'package/bell',name:'Build the bell'}});
    }
    const activity = structuredClone(changed);
    activity.unread['look/stand'] = [claude];
    if (scene.plan.challenges?.length) activity.unread['challenge/'+scene.plan.challenges[0].id] = [codex];
    activity.unread['pin/bell'] = [claude];
    activity.unread['pin/clock'] = [codex];
    activity.unread['vision/done-when'] = [codex];
    activity.unread['package/timer'] = [claude];
    activity.unread[part] = [codex];
    const board = [...scene.plan.board, {key:'pin/bell',part,x:0,y:420,
      pin:{agent:null, says:'Use the stage bell.',body:{kind:'note',words:'Use the stage bell.'}}},
      {key:'pin/clock',part,x:0,y:600,pin:{agent:null,says:'Show the rehearsal clock on stage.',body:{kind:'picture',file:'timer.svg'}}}];
    snapshot = {...scene.plan, items, board, activity, record_version:'1'};
    const base = scene.fixtureCall;
    scene.fixtureCall = (name, args) => {
      if (name !== 'plan.read') return base(name, args);
      if (args.since_record !== snapshot.record_version) return snapshot;
      return new Promise(resolve => { publish = resolve; });
    };
  });
  const update = fields => {
    snapshot = {...snapshot, activity:{...snapshot.activity,...fields}, record_version:String(Number(snapshot.record_version)+1)};
    publish?.(snapshot);
  };
  const capture = async (name, node) => {
    await node.scrollIntoViewIfNeeded();
    await node.screenshot({path:path.join(out,browser.browserType().name()+'-'+width+'-'+name+'.png'),animations:'disabled'});
  };
  const section = name => page.getByRole('region',{name,exact:true});
  const count = async (node,n) => assert.equal(await node.locator('.delivery-ring').count(), n);
  try {
    await page.setViewportSize({width,height:820});
    if (screen === 'board') {
      const files = section('No part yet');
      await capture('closed-files',files);
      await files.getByRole('button').click();
      assert.equal(await files.locator('.unplaced-file').count(),2);
      await capture('open-files',files);
      update({unplaced:{}});
      await files.waitFor({state:'detached'});
      await capture('placed',page.locator('.stage-head'));
    } else if (screen === 'part') {
      await require('./part-list.cjs')(page);
      // In the unified List rows form, wide non-picture rows centre sentence, maker and delivery ring on the row;
      // narrow rows (< 700 px container) and wide picture tiles put maker and ring on the quiet metadata line below.
      const rowAligned = async (row, words) => {
        const check = await row.evaluate((el, selector) => {
          const box = el.getBoundingClientRect();
          const text = el.querySelector(selector).getBoundingClientRect();
          const maker = el.querySelector('.entry-maker').getBoundingClientRect();
          const meta = el.querySelector('.entry-day').getBoundingClientRect();
          const circle = el.querySelector('.delivery-ring').getBoundingClientRect();
          const makerMid = maker.top + maker.height / 2, circleMid = circle.top + circle.height / 2;
          const textMid = text.top + text.height / 2;
          const stacked = meta.top >= text.bottom - 1;
          return {
            stacked,
            ok: stacked
              ? circle.top >= text.bottom - 1 && Math.abs(circleMid - makerMid) <= 2 && circle.right <= box.right + 1
              : circle.left >= text.right - 1 && Math.abs(circleMid - makerMid) <= 2 && Math.abs(circleMid - textMid) <= 2 && circle.right <= box.right + 1,
          };
        }, words);
        assert.ok(check.ok, words + (check.stacked ? ' stacked' : '') + ' delivery ring aligns with maker and row');
      };
      const face = page.locator('[data-board-key="pin/clock"]');
      await face.locator('.picture-difference').waitFor();
      await capture('different',face);
      await aligned(page.locator('.part-purpose .plan-line'),'.sentence');
      const flow = section('Steps');
      await count(flow.locator('.section-toggle'),0);
      await flow.locator('.section-toggle').click();
      const nodes = flow.locator('.list-entry-row');
      await nodes.nth(3).waitFor();
      assert.deepEqual(await nodes.locator('.sentence > span:first-child').allTextContents(),steps);
      const offsets = await nodes.evaluateAll(es=>es.map(e=>e.querySelector('.sentence').getBoundingClientRect().left-e.getBoundingClientRect().left));
      assert.ok(Math.max(...offsets)-Math.min(...offsets)<1,'Every step starts on the same sentence column');
      assert.equal(await nodes.locator('.entry-maker .author-mark').count(),4);
      assert.equal(await nodes.locator('.entry-maker [data-writer=you]').count(),2);
      await page.mouse.move(0,0);
      await capture('flow',flow);
      await nodes.nth(1).locator('.plan-line').click();
      const ring = nodes.nth(1).locator('.row-trailing > .entry-end .delivery-ring');
      assert.equal(await ring.getAttribute('aria-label'),'Claude Code has not read this change yet');
      assert.equal(await ring.getAttribute('title'),await ring.getAttribute('aria-label'));
      await count(flow,1);
      assert.doesNotMatch(await flow.innerText(),/has not read/);
      const mark = await ring.boundingBox();
      assert.equal(mark.width,20);
      const outline = await ring.locator('circle').evaluate(el=>getComputedStyle(el).strokeDasharray);
      assert.notEqual(outline,'none','The queued agent has a dashed outline');
      await rowAligned(nodes.nth(1),'.sentence');
      await capture('selected',flow);
      const look = section('Screen drawings');
      // Delivery belongs to the entry that has been sent.
      await count(look.locator('.section-toggle'),0);
      await capture('closed-section',look);
      await look.locator('.section-toggle').click();
      const row = look.locator('[data-element="look/timer"]');
      await row.locator('.plan-line').click();
      await count(row.locator('.row-trailing > .entry-end'),2);
      await rowAligned(row,'.sentence');
      assert.doesNotMatch(await row.innerText(),/has not read/);
      const decisions = page.locator('.part-section[data-tool=decision]');
      await decisions.locator('.section-toggle').click();
      assert.deepEqual(await decisions.locator('.sentence').allTextContents(),sentences);
      assert.equal(await decisions.locator('.plan-line .entry-maker .author-mark').count(),3);
      await count(decisions.locator('.plan-line .row-trailing > .entry-end'),1);
      await rowAligned(decisions.locator('.plan-line:has(.delivery-ring)'),'.sentence');
      await capture('decisions',decisions);
      for (const label of ['Notes','Open points']) {
        const group=section(label);
        await count(group.locator('.section-toggle'),0);
        await group.locator('.section-toggle').click();
        await count(group.locator('.list-entry-line .row-trailing > .entry-end'),1);
        const marked = group.locator('.list-entry-line:has(.delivery-ring)');
        await rowAligned(marked,'.sentence');
      }
      const picturePin = page.locator('[data-board-key="pin/clock"] .list-entry-line');
      await picturePin.waitFor();
      await rowAligned(picturePin,'.sentence');
      await section('Questions').locator('.section-toggle').click();
      const question = page.locator('[data-element="open/cue"]');
      assert.equal(await question.locator('input,textarea,kbd,.row-keys').count(),0);
      assert.deepEqual(await question.locator('.sentence').allTextContents(),['Who starts the next cue?']);
      assert.equal(await question.locator('.entry-maker .author-mark').count(),1);
      await capture('question',question);
      await nodes.nth(1).locator('.plan-line').click();
      if ((await nodes.nth(1).locator('.plan-line').getAttribute('aria-expanded')) !== 'true') {
        await nodes.nth(1).locator('.plan-line').click();
      }
      update({unread:{}});
      await ring.waitFor({state:'detached'});
      assert.equal(await nodes.nth(1).locator('.plan-line').getAttribute('aria-expanded'),'true');
      assert.equal(await page.locator('.delivery-ring').count(),0);
      await capture('received',flow);
      // A restored picture and a delivered entry are separate observations.
      await face.locator('.picture-difference').waitFor();
      update({different:[]});
      await face.locator('.picture-difference').waitFor({state:'detached'});
      await capture('matches',face);

      const longName = 'Advance to the next rehearsal cue when the music reaches the last bar and the lights are ready';
      snapshot = {...snapshot,rev:snapshot.rev+1,items:snapshot.items.map(item => item.element.key === step
        ? {...item,element:{...item.element,name:longName}} : item)};
      update({unread:{[step]:[claude]}});
      const longStep = flow.locator('[data-element="' + step + '"]');
      await longStep.locator('.sentence > span:first-child').filter({hasText:longName}).waitFor();
      const fits = await longStep.evaluate((el,full)=>{
        const name = el.querySelector('.sentence > span:first-child'), sentence = el.querySelector('.sentence');
        const mark = el.querySelector('.delivery-ring').getBoundingClientRect();
        const box = el.querySelector('.list-entry-line').getBoundingClientRect();
        const sentenceBox = sentence.getBoundingClientRect();
        const beside = mark.top < sentenceBox.bottom - 1;
        return name.textContent === full && sentence.scrollWidth <= sentence.clientWidth + 1
          && Math.round(mark.width) === 20 && mark.right <= box.right + 1
          && (!beside || sentenceBox.right <= mark.left + 1);
      },longName);
      assert.ok(fits,'A long step reads whole inside its List row and leaves room for its ring');
    } else {
      // “Craft”: a single line of the Record is a surface whose head is the line; its ring stands at the head's end.
      const target = {vision:'[data-vision="vision/done-when"] .vision-value',package:'.brief-name','package-list':'nav .plan-line .row-trailing','package-return':'.package-result-title',record:'.record-single .record-end'}[screen];
      await page.locator(target).first().waitFor();
      const slots = page.locator(target+' > .entry-end');
      await count(slots, screen === 'record' ? 2 : 1);
      if (screen.startsWith('package')) await count(page.locator('.package-browser'),1);
      const marked = slots.filter({has:page.locator('.delivery-ring')});
      const targetRow = screen === 'record' ? marked.last().locator('..') : marked.first().locator('..');
      const line = screen === 'package-list' ? targetRow.locator('..') : screen === 'record' ? targetRow.locator(LINE) : targetRow;
      const words = {record:'.craft-statement > .record-row',vision:':scope > span:nth-child(2)',package:':scope > span:nth-child(2)',
        'package-list':'strong','package-return':'strong'}[screen];
      await aligned(line,words);
      if (screen === 'record') {
        const mark = targetRow.locator('.delivery-ring');
        const record = line;
        const action = line.locator(words);
        assert.equal(await action.innerText(),'Codex drew the rehearsal sequence');
        const fragments = await action.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const box = el.closest('.craft-said').getBoundingClientRect();
          return [...range.getClientRects()].map(rect => ({...rect.toJSON(), inside: rect.left >= box.left - 1 && rect.right <= box.right + 1}));
        });
        if (width >= 720) assert.ok(fragments.every(f => Math.abs(f.top - fragments[0].top) < 1.5),
          'The record’s coloured word spans share one line');
        assert.ok(fragments.every(f => f.inside),'The sentence stands whole in its head');
        await page.mouse.move(0,0);
        await capture('record-rest',record);
        await checkRecordHover(action);
        const key = targetRow.locator('.take-back');
        const box = await key.boundingBox(), ring = await mark.boundingBox();
        assert.ok(Math.abs(box.y+box.height/2-fragments[0].y-fragments[0].height/2) <= 1.5,
          'Take back floats on the first text line');
        const gap = await targetRow.evaluate(el => parseFloat(getComputedStyle(el).columnGap));
        assert.ok(Math.abs(ring.x - box.x - box.width - gap) <= 1, 'Take back ends one column gap before the ring');
        const style = await key.evaluate(el => {
          const css = getComputedStyle(el);
          return [css.borderTopWidth,css.boxShadow,css.backgroundColor];
        });
        assert.equal(style[0],'0px');
        assert.notEqual(style[1],'none','The floating key has an edge and shadow');
        assert.notEqual(style[2],'rgba(0, 0, 0, 0)');
        await mark.hover();
        assert.equal(await mark.getAttribute('title'),'Codex has not read this change yet');
        assert.ok(await mark.evaluate(el => el.matches(':hover')));
        await aligned(line,words);
      }
      await capture(screen+'-ring',line);
    }
    assert.deepEqual(page.errors,[]);
  } finally {await page.context().close();}
}

async function main() {
  const out = process.argv[2];
  assert.ok(out,'Supply a temporary output directory');
  fs.mkdirSync(out,{recursive:true});
  const server = await serve(path.resolve(__dirname,'../ui/dist'));
  try {
    for(const engine of [chromium,webkit]) {
      const browser = await engine.launch();
      try {
        for (const width of [360,720,1180]) {
          for(const screen of ['part','board','vision','package','package-list','package-return','record']) await photograph(browser,server,width,screen,out);
          console.log(engine.name(),width,'delivery, hand-over, stop outcomes and question passed');
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
