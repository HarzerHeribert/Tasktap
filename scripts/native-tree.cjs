// The same hand-drawn test input as project-picture-check, placed in the native pad.
// The check keeps the actual reply even when its interpretation fails.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

module.exports = async ({app,ask,until,click,type,win,dest}) => {
  await click('.project-composer .cap-draw');
  await until('!!document.querySelector(".scratch-ink")',8,'Pad');
  const byText = (text,scope='document') => ask(`[...${scope}.querySelectorAll('button')].find(b=>b.offsetWidth && b.textContent.trim()===${JSON.stringify(text)}).click()`);
  if (await ask('!!document.querySelector(".new-sketch")')) await click('.new-sketch');
  await click('.scratch-head [aria-label="Part"]');
  await click('.surface-menu:popover-open button:nth-child(2)');
  // Synthetic pointer events have no native capture ID. Deliver their moves and
  // release to the original SVG, just as native pointer capture does.
  const stroke = async (name,points) => {
    await click('[aria-label="Draw in '+name+'"]');
    await ask(`(() => {const el=document.querySelector('.scratch-ink');const old=el.setPointerCapture;
      el.setPointerCapture=()=>{};try{const pts=${JSON.stringify(points)};
      for(const [i,xy] of pts.entries()){const p=new DOMPoint(...xy).matrixTransform(el.getScreenCTM());
      el.dispatchEvent(new PointerEvent(i?'pointermove':'pointerdown',{bubbles:true,clientX:p.x,clientY:p.y,button:0,buttons:1,pointerId:7}));}
      el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7}));}finally{el.setPointerCapture=old;}return true;})()`);
  };
  const label = async (value,x,y) => {
    await ask(`(() => {const el=document.querySelector('.scratch-ink'),p=new DOMPoint(${x},${y}).matrixTransform(el.getScreenCTM());
      el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:p.x,clientY:p.y}));return true;})()`);
    await type('.label-editor',value);
    await ask("document.querySelector('.label-editor').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
  };
  await stroke('violet',[[321,41],[405,98],[322,151],[239,97],[321,41]]);
  await stroke('violet',[[307,85],[313,77],[330,76],[336,84],[332,94],[321,101],[321,111]]);
  await stroke('violet',[[320,121],[321,122]]);
  await stroke('green',[[267,126],[227,161],[181,199],[138,233],[144,213],[138,233],[161,230]]);
  await label('All clear',107,166);
  await stroke('green',[[83,251],[205,249],[208,307],[81,310],[83,251]]);
  await stroke('green',[[115,277],[135,293],[174,261]]);
  await stroke('pink',[[375,124],[409,153],[451,186],[501,231],[479,226],[501,231],[497,210]]);
  await label('Has marks',464,165);
  await stroke('pink',[[438,250],[562,252],[560,307],[436,305],[438,250]]);
  await stroke('pink',[[533,288],[532,272],[479,270],[493,260],[479,270],[492,281]]);
  await type('[aria-label="Name the violet colour"]','Review');
  await type('[aria-label="Name the green colour"]','Ready to build');
  await type('[aria-label="Name the pink colour"]','Needs another drawing');
  await type('[aria-label="What the sketch shows"]','A review branches to build or draw again.');
  await byText('Ask for a draw-back');
  await until("!!document.querySelector('.scratch-answer img')",150,'Signed-in draw-back');
  const evidence = path.join(dest,'first-run-check');
  fs.mkdirSync(evidence,{recursive:true});
  const img = path.join(evidence,'draw-tree-window.png');
  execFileSync('screencapture',['-x','-o','-l',String(win.number),img]);
  const file = await ask("document.querySelector('.scratch-answer figure').dataset.picture");
  const scratch = path.join(app.project,'.tasktap/project/scratch');
  const inputs = fs.readdirSync(scratch,{recursive:true})
    .filter(file => /^scratch-.*\.svg$/.test(path.basename(file)))
    .map(file => path.join(scratch,file))
    .sort((a,b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  fs.copyFileSync(inputs[0],path.join(evidence,'input.svg'));
  fs.copyFileSync(path.join(app.project,file),path.join(evidence,'draw-back.svg'));
  await renderTree(dest);
  console.log('Signed-in draw-back',file);
};

// Render the unchanged reply at phone-readable scale. All resource requests
// outside the two served documents are refused in the isolated browser.
async function renderTree(dest) {
  const { chromium, webkit } = require('playwright');
  const { checkTreeDrawing } = require('./check-tree-drawing.cjs');
  const evidence = path.join(dest,'first-run-check');
  const scratch = fs.readFileSync(path.join(evidence,'input.svg'),'utf8');
  const answer = fs.readFileSync(path.join(evidence,'draw-back.svg'),'utf8');
  for (const [subdir,engine] of [['',chromium],['webkit',webkit]]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({javaScriptEnabled:false,viewport:{width:1200,height:760}});
      const origin = 'http://drawing.invalid';
      await page.route('**/*',route => {
        const url = route.request().url();
        if (url === origin+'/tree.svg') return route.fulfill({contentType:'image/svg+xml',body:answer,
          headers:{'Content-Security-Policy':"default-src 'none'"}});
        if (url === origin+'/draw') return route.fulfill({contentType:'text/html',
          body:'<style>*{box-sizing:border-box}body{margin:0;background:#121216;display:grid;place-items:center;height:100vh}img{width:95vw;height:95vh;object-fit:contain}</style><img src="/tree.svg" alt="Signed-in draw-back">'});
        return route.abort();
      });
      await page.goto(origin+'/draw');
      await page.locator('img').evaluate(img => img.decode());
      const out = path.join(dest,'surface',subdir);
      fs.mkdirSync(out,{recursive:true});
      await page.screenshot({path:path.join(out,'draw-tree-signed-in-after.png')});
      if (engine === chromium) console.log('Draw-back geometry',await checkTreeDrawing(browser,scratch,answer));
    } finally {await browser.close();}
  }
}
module.exports.renderTree = renderTree;
