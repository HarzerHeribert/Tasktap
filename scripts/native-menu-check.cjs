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
    const menu=expected.map(command=>items.find(item=>item.name===command.name));
    assert.deepEqual(menu,expected.map(({name,key})=>({name,key})));
    if(output){
      fs.mkdirSync(output,{recursive:true});
      fs.writeFileSync(path.join(output,'native-menu.json'),JSON.stringify(menu,null,2)+'\n');
    }
    console.log(menu.length+' menu commands with matching labels and shortcuts');
    console.log('Display',JSON.stringify(screens().displays),'locked',screens().locked);
    const project=await app.ask('workspace',"[...__ws.records.projects.values()].find(p=>p.kind==='folder').id");
    const tasks=['script:opening-cue.steps','script:closing-cue.steps'];
    for(const task of tasks){
      const id=await app.ask('workspace','__ws.uuid7()');
      fs.writeFileSync(path.join(app.project,task.slice('script:'.length)),'event:ready\nevent:turn_started\nevent:turn_finished:Cue checked\n');
      await app.rpc('thought.capture',{id,project_id:project,agent:'fixture',source:'typed',text:task,strokes:[]});
    }
    app.send('where behind');
    assert(await app.until('notch','Number(document.querySelector(".notch-count")?.textContent)','2',20));
    const snapshot=async name=>{if(output){fs.mkdirSync(output,{recursive:true});await app.snapshot('notch',path.resolve(output,name+'.png'));}};
    await snapshot('native-notch-count');
    await app.ask('workspace',"__ws.call('host.notch',{open:true,height:240})");
    assert(await app.until('notch','document.querySelectorAll(".notch-needs li").length','2'));
    const shown=await app.ask('notch','[...document.querySelectorAll(".notch-needs li")].map(row=>row.textContent)');
    assert.deepEqual(shown.sort(),tasks.sort());
    console.log('Expanded notch',shown);
    await snapshot('native-notch-expanded');
    await app.ask('workspace',"__ws.call('host.notch',{open:false})");
    assert(await app.until('notch','document.querySelectorAll(".notch-needs").length','0'));
  }finally{await app.quit();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
