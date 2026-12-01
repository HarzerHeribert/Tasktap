// “Terminals first”. Photograph the changed window in both engines, including its narrowest three-tab case.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium,webkit} = require('playwright');
const {serve,open,workspaceReady} = require('./motion-pages.cjs');
const {story} = require('./site-story.cjs');
const {visit} = require('./state-pictures.cjs');
async function check() {
  const server=await serve(path.resolve(__dirname,'../ui/dist'));
  const out=process.env.TASKTAP_STATUS_EVIDENCE;
  if(out) fs.mkdirSync(out,{recursive:true});
  try {
    for(const engine of [chromium,webkit]){
      const browser=await engine.launch();
      const shot=(page,name)=>out && page.screenshot({path:path.join(out,engine.name()+'-'+name+'.png')});
      try{
        const records=story('result'),{session,thought,terminal}=records.ids.timer;
        const page=await open(browser,{label:'workspace',url:server.url,records,dpr:1,viewport:{width:390,height:640}});
        await workspaceReady(page);
        await page.evaluate(({session,thought})=>{
          __ws.focusSession(session);
          __ws.command('project-tab');
          __ws.open({kind:'review',thought,report:true});
        },{session,thought});
        await page.locator('.result-tab .tab').waitFor();
        const tabs=page.locator('.result-tab').locator('..').getByRole('tab');
        assert.equal(await tabs.count(),3,'three tabs must share the 390 px pane');
        const size=await page.locator('.result-tab .tab').evaluate(tab=>{
          const title=[...tab.querySelectorAll('span')].find(e=>e.textContent==='Result');
          const range=document.createRange();range.selectNodeContents(title);
          return {width:title.getBoundingClientRect().width,words:range.getBoundingClientRect().width,
            right:title.getBoundingClientRect().right};
        });
        assert(size.width+1>=size.words && size.right<=390,JSON.stringify(size));
        await shot(page,'390-result');
        await page.evaluate(id=>__fake.emit({do:'focus',at:'terminal:'+id}),terminal);
        await page.waitForFunction(id=>__ws.current()?.id===id && document.activeElement===__ws.engines.get(id)?.term.textarea,terminal);
        await page.close();
        const names=['claude','codex','cursor','copilot','agy','pi','opencode','qwen','goose','crush','droid','aider','gemini','Claude Code','external',null];
        const part=await visit(browser,server.url,'part','many',({plan})=>{
          const first=plan.items.find(i=>i.element.key.startsWith('flow/timer/'));
          assert(first);
          plan.items=plan.items.filter(i=>!i.element.key.startsWith('flow/timer/')).concat(names.map((agent,index)=>{
            const item=structuredClone(first);
            item.element.key='flow/timer/'+(index+1);
            item.element.text='Check the cue with '+(agent || 'the original writer')+'.';
            item.element.author=agent?{kind:'agent',agent}:null;
            return item;
          }));
        });
        const marks=part.locator('.author-mark');
        for(const name of names.filter(n=>n&&n!=='external')){
          const found=await marks.evaluateAll((nodes,name)=>nodes.some(node=>{
            const svg=node.querySelector('svg');
            return svg && (svg.querySelector('path') || svg.querySelector('image')) &&
              (node.title.toLowerCase().includes(name.toLowerCase()) || (name==='agy' && /antigravity/i.test(node.title)) || (name==='qwen' && /qwen/i.test(node.title)));
          }),name);
          assert(found,'Missing product mark for '+name);
        }
        for (const writer of ['external', null]) {
          const key='flow/timer/'+(names.indexOf(writer)+1);
          const step=part.locator('[data-step="'+key+'"]');
          await step.click();
          const detail=part.locator('.part-flow [data-element="'+key+'"] .plan-line');
          // “Depth by rank”, the leftovers: a writer the plan does not know has no mark and no name, never a dot.
          await detail.waitFor();
          for (const row of [step,detail]) {
            assert.equal(await row.locator('.author-mark').count(),0,'a writer nobody knows wears a mark');
            assert.equal(await row.getByRole('img',{name:/Unknown agent/}).count(),0,'a writer nobody knows is named');
          }
        }
        await shot(part,'authors');
        const board=await visit(browser, server.url, 'board','many',({plan})=>{
          plan.board.push({key:'pin/unknown-writer',part:null,x:10,y:10,
            pin:{body:{kind:'note',words:'Keep the rehearsal cue.'},says:'',agent:'external'}});
        });
        const pin=board.locator('[data-board-key="pin/unknown-writer"]').first();
        await pin.locator('.mark-column').first().waitFor({state:'attached'});
        assert.equal(await pin.locator('.author-mark').count(),0,'a note by a writer nobody knows wears a mark');
        assert.ok(!(await pin.innerText()).includes('Unknown agent'),'a note by a writer nobody knows is named');
        await board.context().close();
        await part.context().close();
        const settings=await visit(browser,server.url,'settings-appearance','one');
        assert.deepEqual(await settings.locator('.set-pane .set > .t').allTextContents(),['Text size','Effects']);
        await shot(settings,'appearance');
      } finally {await browser.close();}
    }
  } finally {await server.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
