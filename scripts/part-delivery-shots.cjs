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
      const flow = section('Flow'), nodes = flow.locator('.flow-node');
      const face = page.locator('.part-face').first();
      await face.locator('.picture-difference').waitFor();
      await capture('different',face);
      await aligned(page.locator('.part-purpose .plan-line'),'.sentence');
      await nodes.last().waitFor();
      const offsets = await nodes.evaluateAll(es=>es.map(e=>e.querySelector('strong').getBoundingClientRect().left-e.getBoundingClientRect().left));
      assert.ok(Math.max(...offsets)-Math.min(...offsets)<1,'Every step reserves the same mark column');
      assert.equal(await nodes.locator('.author-mark').count(),4);
      assert.equal(await nodes.locator('[data-writer=you]').count(),2);
      await page.mouse.move(0,0);
      // “Same page”, the drawings: the steps stand in one row at every width, equal cards, each joined to the next by
      // a straight 1.5 px line from a ring port into a filled head; a long flow scrolls sideways, never turns down.
      const geometry = await nodes.evaluateAll(es => es.map((node,i) => {
        const box=node.getBoundingClientRect(), next=es[i+1]?.getBoundingClientRect();
        const join=node.nextElementSibling, head=join.querySelector('.arrow-head');
        const arrow=head.getBoundingClientRect(), style=getComputedStyle(head);
        const shaft=join.querySelector('.insert-line'), line=shaft.getBoundingClientRect();
        const port=getComputedStyle(join,'::before');
        return {top:box.top, width:box.width, height:box.height, row:!next || Math.abs(next.top-box.top)<1,
          straight:Math.abs(line.top+line.height/2-(box.top+box.height/2))<1.5 && Math.abs(line.height-1.5)<0.01 && line.left>=box.right-4,
          head:style.fill!=='none' && Math.round(arrow.width)===8 && Math.round(arrow.height)===7 && (!next || arrow.right<=next.left+0.5),
          port:port.width==='6.5px' && port.boxShadow.includes('1.5px'),
          hidden:Number(style.opacity)===0 || Number(getComputedStyle(join).opacity)===0 || Number(getComputedStyle(head.parentElement).opacity)===0};
      }));
      assert.ok(geometry.every(g=>g.row),'The steps stand in one row at '+width+' px');
      assert.ok(geometry.every(g=>Math.abs(g.width-geometry[0].width)<0.5 && Math.abs(g.height-geometry[0].height)<0.5),'The steps are equal cards');
      for(const [i,g] of geometry.entries()) {
        if (i===steps.length-1) assert.ok(g.hidden,'The last arrow is quiet at rest');
        else assert.ok(!g.hidden && g.straight && g.head && g.port,'Step '+i+' joins the next with a ring port, a straight line and a filled head: '+JSON.stringify(g));
      }
      const lastJoin = flow.locator('button.flow-arrow').last();
      await lastJoin.focus();
      assert.equal(await lastJoin.locator('.insert-plus').evaluate(e => getComputedStyle(e).opacity),'1');
      assert.equal(await lastJoin.locator('.arrow-head').evaluate(e => getComputedStyle(e).opacity),'0');
      await lastJoin.evaluate(e=>e.blur());
      await capture('flow',flow);
      await nodes.nth(1).click();
      const ring = nodes.nth(1).locator(':scope > .entry-end .delivery-ring');
      assert.equal(await ring.getAttribute('aria-label'),'Claude Code has not read this change yet');
      assert.equal(await ring.getAttribute('title'),await ring.getAttribute('aria-label'));
      await count(flow,1);
      assert.doesNotMatch(await flow.innerText(),/has not read/);
      const nameBox = await nodes.nth(1).locator('strong').boundingBox(), mark = await ring.boundingBox();
      assert.equal(mark.width,20);
      const outline = await ring.locator('circle').evaluate(el=>getComputedStyle(el).strokeDasharray);
      assert.notEqual(outline,'none','The queued agent has a dashed outline');
      assert.ok(mark.x >= nameBox.x+nameBox.width-1);
      await aligned(nodes.nth(1),'strong');
      await capture('selected',flow);
      const look = section('Screen drawings');
      // Delivery belongs to the entry that has been sent.
      await count(look.locator('.section-toggle'),0);
      await capture('closed-section',look);
      await look.locator('.section-toggle').click();
      const row = look.locator('[data-element="look/timer"]');
      await row.locator('.plan-line').click();
      await count(row.locator('.row-trailing > .entry-end'),2);
      await aligned(row,'.sentence');
      assert.doesNotMatch(await row.innerText(),/has not read/);
      const decisions = page.locator('.part-section[data-tool=decision]');
      await decisions.locator('.section-toggle').click();
      assert.deepEqual(await decisions.locator('.sentence').allTextContents(),sentences);
      assert.equal(await decisions.locator('.plan-line .author-mark').count(),3);
      await count(decisions.locator('.plan-line .row-trailing > .entry-end'),1);
      await aligned(decisions.locator('.plan-line:has(.delivery-ring)'),'.sentence');
      await capture('decisions',decisions);
      for (const [label,target] of [['Notes','.pin-line'],['Challenges','.challenge-says']]) {
        const group=section(label);
        await count(group.locator('.section-toggle'),0);
        await group.locator('.section-toggle').click();
        await count(group.locator(target+' > .entry-end'),1);
        const marked = group.locator(target+':has(.delivery-ring)');
        const words = label==='Notes' ? '.entry-sentence' :
          await marked.locator('.challenge-kind').isVisible() ? '.challenge-kind' : '.challenge-words';
        await aligned(marked,words);
      }
      const picturePin = page.locator('[data-board-key="pin/clock"] .pin-line');
      await picturePin.waitFor();
      await aligned(picturePin,'.entry-sentence');
      await section('Questions').locator('.section-toggle').click();
      const question = page.locator('[data-element="open/cue"]');
      assert.equal(await question.locator('input,textarea,kbd,.row-keys').count(),0);
      assert.deepEqual(await question.locator('.sentence').allTextContents(),['Who starts the next cue?']);
      assert.equal(await question.locator('.mark-column .author-mark').count(),1);
      await capture('question',question);
      await nodes.nth(1).click();
      update({unread:{}});
      await ring.waitFor({state:'detached'});
      assert.equal(await nodes.nth(1).getAttribute('aria-pressed'),'true');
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
      const longStep = flow.locator('.flow-node:has(strong[data-full="' + longName + '"])');
      await longStep.waitFor();
      // A long step's name stays on one line in a card at its most width, cut after its last whole word that fits the
      // room its ring leaves, then “…” (scripts/name-reveal-check.cjs shows it whole); every step keeps the same card
      // and its height, and the ring keeps its room.
      await page.waitForFunction(n => document.querySelector('strong[data-full="'+n+'"]')?.textContent.endsWith('\u2026'), longName);
      const fits = await flow.evaluate((picture,full)=>{
        const nodes = [...picture.querySelectorAll('.flow-node')], el = nodes.find(n => n.querySelector('strong')?.dataset.full === full);
        const name = el.querySelector('strong'), mark = el.querySelector('.delivery-ring').getBoundingClientRect();
        const box = el.getBoundingClientRect(), most = parseFloat(getComputedStyle(el).maxWidth);
        const lines = Math.round(name.getBoundingClientRect().height/parseFloat(getComputedStyle(name).lineHeight));
        const kept = name.textContent.slice(0, -1);
        return lines === 1 && full.startsWith(kept) && /^[,;:.]?\s/.test(full.slice(kept.length)) && name.scrollWidth <= name.clientWidth
          && box.width <= most + 0.5 && nodes.every(n => Math.abs(n.getBoundingClientRect().width - box.width) < 0.5 && Math.abs(n.getBoundingClientRect().height - box.height) < 0.5)
          && name.getBoundingClientRect().right <= mark.left && mark.right <= box.right;
      },longName);
      assert.ok(fits,'A long step stays on one line cut after a whole word in a card at its most width, equal to the others, and makes room for its ring');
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
