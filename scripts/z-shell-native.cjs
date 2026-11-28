// “The workspace”. The fixture binary on this branch launches an actual agent in
// a PTY. Supply its z0 role on the first received row until A's launcher does so.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {launch,DEBUG,sleep}=require('./app-driver.cjs');
const {temporaryFolder}=require('./test-folder.cjs');
const {recordWindow}=require('./native-recording.cjs');
async function main() {
  const folder=temporaryFolder(), dest=path.resolve(process.argv[2] || folder);
  fs.mkdirSync(path.join(folder,'connection-check'));
  const app=await launch({exe:DEBUG,fixture:true,width:1180,height:760,prefs:{setup_hidden:true,agent:'fixture'}});
  const ask=(src,arg)=>app.ask('workspace',src,arg);
  const check=async src=>assert(await app.until('workspace',src,'true',15),src);
  let finish;
  try {
    await app.prepare();
    const project=await ask('__ws.ui.view');
    fs.writeFileSync(path.join(app.project,'rehearsal.steps'),'event:ready\nevent:turn_started\nevent:turn_finished:Rehearsal cue sheet checked\n');
    await ask("document.querySelector('.bar .newt').click()");
    await check("!!document.querySelector('.sheet #capture-input')");
    await ask("((field)=>{field.value='script:rehearsal.steps';field.dispatchEvent(new Event('input',{bubbles:true}));})(document.querySelector('#capture-input'))");
    await ask("document.querySelector('.sheet [type=submit]').click()");
    await check("!document.querySelector('.sheet') && !!document.querySelector('.pane .xterm')");
    await check("[...__ws.records.thoughts.values()].some(t=>t.text==='script:rehearsal.steps' && t.status==='done')");
    await ask('__ws.newTerminal(__ws.ui.view,{title:"Rehearsal"})');
    await check('!!__ws.engines.get(__ws.current()?.id)?.attached');
    await ask('new Promise(r=>setTimeout(r,500)).then(()=>{setTimeout(()=>location.reload(),100);return true})');
    await sleep(800);
    await check('__ws.ui.ready && __ws.ui.view === '+JSON.stringify(project)+' && !!__ws.engines.get(__ws.current()?.id)?.attached');
    finish=recordWindow(file=>app.snapshot('workspace',file),folder,folder,'zC-shell');
    await sleep(900);
    // Decorate the first terminal change before the window reconciles its layout.
    await ask(`(()=>{const rows=__ws.records, update=rows.onchange, known=new Set(rows.terminals.keys());rows.onchange=()=>{
      for(const [id,t] of rows.terminals) if(!known.has(id)){t.worker='reviewer';t.title='Review rehearsal cues';}
      update();};return true;})()`);
    const task=await ask('__ws.uuid7()'), note=await ask('__ws.uuid7()');
    fs.writeFileSync(path.join(app.project,'review.steps'),'event:ready\nevent:turn_started\nprint:Reading the rehearsal cues\nsleep:1700\nask:Which cue starts the rehearsal?\n');
    await app.rpc('thought.capture',{id:note,text:'Check the interval bell',mode:'note',source:'typed',strokes:[]});
    await app.rpc('thought.capture',{id:task,project_id:project,agent:'fixture',text:'script:review.steps',source:'typed',strokes:[]});
    await check("document.querySelectorAll('.pane:not([hidden])').length>=2");
    await check("!!document.querySelector('.side [aria-label=\"A terminal waits\"]')");
    await sleep(1200);
    await ask("document.querySelector('.row.saved').click()");
    await check("!!document.querySelector('.saved-title')");
    await sleep(900);
    await ask("((f)=>{f.focus();f.value='rehearsal';f.dispatchEvent(new Event('input',{bubbles:true}));})(document.querySelector('#find-thought'))");
    await check("document.querySelector('.saved-row')?.textContent.includes('rehearsal')");
    await sleep(1000);
    const stop=finish;finish=null;await stop(true);
    fs.mkdirSync(dest,{recursive:true});
    if(dest!==folder)fs.copyFileSync(path.join(folder,'zC-shell.mp4'),path.join(dest,'zC-shell.mp4'));
    console.log('Remembered project, worker PTY beside its terminal, waiting mark, saved task and finished-task search passed.');
  } finally {if(finish)await finish(false);await app.quit();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
