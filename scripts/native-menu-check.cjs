// “Frames”, change 15. Compare the actual native menu with the window's table,
// then inspect the records in a host-requested expansion of the fixture notch.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {launch,DEBUG,screens}=require('./app-driver.cjs');
async function main(){
  const {APP_KEYS}=await import('../core/proto/protocol.ts');
  const output=process.env.TASKTAP_JOIN_PICTURES;
  const app=await launch({exe:DEBUG,fixture:true,prefs:{setup_hidden:true}});
  try{
    await app.prepare();
    const items=JSON.parse(execFileSync('swift',[path.join(__dirname,'fixtures/native-menu.swift'),String(app.pid),DEBUG]));
    const expected=APP_KEYS.filter(c=>c.menu);
    for(const command of expected) assert.deepEqual(items.find(i=>i.name===command.name),{name:command.name,key:command.key});
    console.log(expected.length+' menu commands with matching labels and shortcuts',JSON.stringify(items));
    console.log('Display',JSON.stringify(screens().displays),'locked',screens().locked);
    const project=await app.ask('workspace',"[...__ws.records.projects.values()].find(p=>p.kind==='folder').id");
    for(const words of ['Check the first rehearsal cue','Check the last rehearsal cue']){
      const id=await app.ask('workspace','__ws.uuid7()');
      fs.writeFileSync(path.join(app.project,words+'.steps'),'event:ready\nevent:turn_started\nevent:turn_finished:'+words+'\n');
      await app.rpc('thought.capture',{id,project_id:project,agent:'fixture',source:'typed',text:'script:'+words+'.steps',strokes:[]});
    }
    app.send('where behind');
    assert(await app.until('notch','Number(document.querySelector(".notch-count")?.textContent)','2',20));
    const snapshot=async name=>{if(output){fs.mkdirSync(output,{recursive:true});await app.snapshot('notch',path.resolve(output,name+'.png'));}};
    await snapshot('native-notch-count');
    await app.ask('workspace',"__ws.call('host.notch',{open:true,height:240})");
    assert(await app.until('notch','document.querySelectorAll(".notch-needs li").length','2'));
    console.log('Expanded notch',await app.ask('notch','document.querySelector(".notch-needs").innerText'));
    await snapshot('native-notch-expanded');
    await app.ask('workspace',"__ws.call('host.notch',{open:false})");
    assert(await app.until('notch','document.querySelectorAll(".notch-needs").length','0'));
  }finally{await app.quit();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
