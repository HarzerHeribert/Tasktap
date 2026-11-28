// “Twelve rules of craft”, rule 8. Open one inventory route for photography.
// Keep the live window interactive. A still or film is written only on request.
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');
const {chromium, webkit} = require('playwright');
const {visit} = require('./state-pictures.cjs');
const {serve} = require('./motion-pages.cjs');
const {screens, states} = require('./craft-scenes.cjs');

async function main() {
  const [screen, state = 'many', ...args] = process.argv.slice(2);
  const option = name => args.includes(name) ? args[args.indexOf(name)+1] : undefined;
  const width = Number(option('--width') || 720), size = option('--text') || 'default';
  if (!screens.includes(screen) || !states.includes(state) || !['small','default','large'].includes(size) || !(width>0))
    throw Error('Use a screen and state from docs/build/close-up-map.md, a positive width and small, default or large text.');
  const still = option('--still'), film = option('--film');
  for (const file of [still,film].filter(Boolean)) fs.mkdirSync(path.dirname(path.resolve(file)),{recursive:true});
  const engine = args.includes('--webkit') ? webkit : chromium;
  const server = await serve(path.resolve(__dirname,'../ui/dist'));
  let browser;
  try {
    browser = await engine.launch({headless:!!still});
    const video = film && {dir:path.dirname(path.resolve(film)),size:{width,height:760}};
    const page = await visit(browser,server.url,screen,state,scene=>{
      scene.records.prefs = scene.records.prefs.filter(p=>p.id!=='text_size');
      scene.records.prefs.push({id:'text_size',value:size,rev:100});
      if (film || args.includes('--motion')) {
        scene.records.prefs = scene.records.prefs.filter(p=>p.id!=='motion_ambient');
        scene.records.prefs.push({id:'motion_ambient',value:'breathing',rev:101});
      }
    }, video);
    await page.setViewportSize({width,height:760});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const recording = page.video();
    console.log(engine.name(),screen,state,width,size);
    if (still) await page.screenshot({path:still,animations:'disabled',caret:'hide'});
    else {
      console.log('Press Return here or close the fixture tab to finish.');
      process.stdin.resume();
      try {
        await Promise.race([new Promise(resolve=>page.once('close',resolve)),once(process.stdin,'data')]);
      } finally {process.stdin.pause();}
    }
    if (!page.isClosed()) await page.context().close();
    if (recording) { await recording.saveAs(film); await recording.delete(); }
  } finally {
    await browser?.close();
    await server.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
