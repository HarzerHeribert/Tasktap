// “Home” and Foundry rules 1, 2 and 6. Measure the controls that compete for
// space with the longest names, as well as their keyboard and pointer targets.
const assert = require('node:assert/strict');
const {visit} = require('./state-pictures.cjs');
const close = (a,b) => Math.abs(a-b) <= 1;
async function inScene(browser,url,route,state,read) {
  const page = await visit(browser,url,route,state);
  try {
    await page.emulateMedia({reducedMotion:'reduce'});
    await read(page);
  } finally { await page.context().close(); }
}
async function eachSize(page,check) {
  for (const [size,scale] of [['small',.92],['default',1],['large',1.15]]) {
    await page.evaluate(value=>__ws.call('put',{c:'prefs',id:'text_size',patch:value}),size);
    await page.waitForFunction(scale=>Number(getComputedStyle(document.documentElement).getPropertyValue('--ts'))===scale,scale);
    for (const width of [360,720,1180]) {
      await page.setViewportSize({width,height:760});
      await page.mouse.move(0,0);
      await check(width,size);
    }
  }
}
module.exports = async function homeLayout(browser,url) {
  await inScene(browser,url,'home','longest',async page=>{
    await eachSize(page,async width=>{
      const g = await page.evaluate(()=>{
        const box = el=>el.getBoundingClientRect(), first = s=>document.querySelector(s);
        const stages=[...document.querySelectorAll('.project-stage')].filter(el=>el.offsetWidth);
        const readings=[...document.querySelectorAll('.home-usage strong')];
        const later=first('.hr.later'), usage=first('.home-usage'), need=first('.home-need'), key=need.lastElementChild;
        const section=first('.needs'), label=need.querySelector('.need-title');
        return {
          aligned:stages.every(el=>Math.abs(box(el).left-box(stages[0]).left)<=1),
          readings:readings.every(el=>Math.abs(box(el).right-box(readings[0]).right)<=1),
          edges:[box(key).right-box(section.querySelector('.earlier-link')).right,box(need.firstElementChild).left-box(section.querySelector('h3 svg')).left],
          gap:box(key).left-box(label.offsetWidth?label:need.querySelector('b')).right,
          separators:[usage,first('.home-projects')].map(list=>[box(list).top-box(list.previousElementSibling).bottom, getComputedStyle(list.firstElementChild).borderTopWidth]),
          later:[box(later).width,box(later.querySelector('button')).width,box(later).height],
          shortNames:[...document.querySelectorAll('.home-need b,.usage-agent')].filter(el=>el.textContent.length<12).every(el=>el.scrollWidth<=el.clientWidth+1),
          secondary:label.offsetWidth
        };
      });
      assert(g.aligned && g.readings && g.edges.every(diff=>close(diff,0)), 'Home headings, project stages, usage readings and row keys share edges');
      assert(g.gap>=7.9 && g.separators.every(([gap,border])=>close(gap,0) && border==='0px'), 'A single header rule and space before row keys');
      assert(close(g.later[0],g.later[1]) && g.later[2]>=24,'The closed saved thought is a row-sized button');
      assert(await page.locator('.later-title time').first().evaluate(time=>{
        const range=document.createRange();range.selectNodeContents(time);
        return time.closest('button').getBoundingClientRect().right-range.getBoundingClientRect().right>=3;
      }),'The saved time ends inside the focus outline');
      if(width===360) assert(g.shortNames && !g.secondary,'Narrow rows give the name priority');
      const later=page.locator('.hr.later').first();
      const toggle=later.locator('.later-title');
      await toggle.press('Enter');
      const action=await later.locator('.hr-a button').first().boundingBox(), rect=await later.boundingBox();
      assert(close(g.later[2],rect.height) && close(action.y+action.height/2,rect.y+rect.height/2),'A saved thought opens on its centre line');
      assert.equal(await later.locator('time').isVisible(),width!==360,'The expanded row keeps its clock while it fits');
      await toggle.press('Enter');
      // Edge controls have no room outside the page or a clipped toolbar slot.
      for(const selector of width===1180 ? ['.rail-r button','.row.home'] : ['.rail-r button','.lead .ib']) {
        const control=page.locator(selector).first();
        await page.keyboard.press('Tab');
        await control.evaluate(el=>el.focus({focusVisible:true}));
        assert(await control.evaluate(el=>{
          const style=getComputedStyle(el), r=el.getBoundingClientRect();
          const extra=parseFloat(style.outlineWidth)+parseFloat(style.outlineOffset);
          let left=0,right=innerWidth,top=0,bottom=innerHeight;
          for(let p=el.parentElement;p;p=p.parentElement){
            const pStyle=getComputedStyle(p),rect=p.getBoundingClientRect();
            if(pStyle.overflowX!=='visible') {left=Math.max(left,rect.left);right=Math.min(right,rect.right);}
            if(pStyle.overflowY!=='visible') {top=Math.max(top,rect.top);bottom=Math.min(bottom,rect.bottom);}
          }
          return el.matches(':focus-visible') && r.left-extra>=left-.5 && r.right+extra<=right+.5 && r.top-extra>=top-.5 && r.bottom+extra<=bottom+.5;
        }),selector+' shows a complete keyboard outline at '+width+' px');
      }
      const home = await page.locator('.col').boundingBox();
      await page.getByRole('button',{name:'Earlier',exact:true}).click();
      const past = await page.locator('.paged .col').boundingBox();
      assert(close(home.x,past.x) && close(home.width,past.width),'Earlier shares both edges with Home');
      if(width===360) {
        const title=await page.locator('.task .hr-t').first().boundingBox();
        assert(title.width>150 && !await page.locator('.task .hr-p').first().isVisible(),'A narrow history row keeps its task title');
      }
      const field=page.locator('#find-thought');
      await field.fill('exp');
      assert(await field.evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el,'::placeholder').color),'A query has its own ink');
      await field.press('Escape');
      assert.equal(await field.inputValue(),'');
      assert(await field.evaluate(el=>el===document.activeElement));
      await field.press('Escape');
      await page.locator('.dashboard').waitFor();
    });
    await page.setViewportSize({width:1180,height:760});
    const right=await page.locator('.side-stage,.row.s .meta').evaluateAll(all=>all.filter(el=>el.offsetWidth).map(el=>el.getBoundingClientRect().right));
    assert(right.length>2 && right.every(x=>close(x,right[0])),'The sidebar has one trailing edge');
    assert(await page.locator('.row.s[data-local] .lbl').first().evaluate(label=>{
      const model=label.querySelector('.model-name'), title=label.querySelector('.session-name');
      return model.getBoundingClientRect().top >= label.getBoundingClientRect().bottom-1 &&
        title.clientWidth>=label.clientWidth-1 && label.title.includes(model.textContent);
    }),'A long local session gets the name column and keeps its full model in the tooltip');
    await page.evaluate(()=>__ws.menu.dry=true);
    for(const [selector,entry] of [['.ws .name','New terminal'],['.srow .row','Open terminal']]){
      await page.locator(selector).first().click({button:'right'});
      assert(await page.evaluate(entry=>__ws.menu.items.some(item=>item.text===entry),entry),'Sidebar context menu contains '+entry);
    }
  });
  await inScene(browser,url,'home','one',async page=>{
    await page.setViewportSize({width:720,height:760});
    assert(await page.locator('.home-usage time').first().evaluate(el=>el.clientWidth>=el.scrollWidth-1),'The reset time fits at 720 px');
  });
  await inScene(browser,url,'home','failing',async page=>{
    const usage=page.getByRole('region',{name:'Usage'});
    const alert=usage.getByRole('alert');
    assert(await alert.getByRole('button',{name:'Read usage again'}).isVisible());
    const retry = alert.getByRole('button',{name:'Read usage again'});
    await page.evaluate(()=>{__fake.records.lateMs=2400;});
    await retry.click();
    assert.equal(await retry.getAttribute('aria-busy'),'true');
    const spinner = usage.getByRole('status',{name:'Reading usage'});
    assert.equal(await spinner.count(),0,'No spinner in the first frame');
    await spinner.waitFor();
    await spinner.waitFor({state:'hidden'});
    assert.equal(await retry.getAttribute('aria-busy'),'false');
    const previous=await page.getByRole('region',{name:'Projects'}).boundingBox(), next=await usage.boundingBox();
    assert(next.y-previous.y-previous.height>=24,'A usage failure has its own section below Projects');
  });
  await inScene(browser,url,'welcome-agents','empty',async page=>{
    assert.equal(await page.locator('.wc-l').count(),0);
  });
  await inScene(browser,url,'welcome-voice','failing',async page=>{
    const row=page.locator('.wc-d dd').last();
    assert.equal(await row.locator('[role=alert]').count(),1);
    assert.equal(await row.getByText('Failed',{exact:true}).count(),0);
    assert.equal(await row.getByRole('button').count(),1);
  });
  await inScene(browser,url,'welcome-projects','many',async page=>{
    await eachSize(page,async()=>{
      const positions=()=>page.locator('.wc h1,#wc-go,.wc-f').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
      const project=await positions();
      for(const step of ['Your agents','Talk instead of typing']) {
        await page.locator('.wc-skip').click();
        await page.getByRole('heading',{name:step}).waitFor();
        assert((await positions()).every((y,i)=>close(y,project[i])),'Welcome keeps its heading, action and footer in place');
      }
      await page.locator('#wc-go').click();
      await page.evaluate(()=>__ws.open({kind:'settings',at:'about'}));
      await page.getByRole('button',{name:'Show again'}).click();
    });
  });
  console.log('passed Home and Earlier columns, row controls, sidebar menus and Welcome positions');
};
