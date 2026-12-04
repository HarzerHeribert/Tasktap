// Check the disposable host's native application menu against the command table.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {launch,DEBUG}=require('./app-driver.cjs');
async function main(){
  const {APP_KEYS}=await import('../core/proto/protocol.ts');
  const output=process.env.ALIGN52_JOIN_PICTURES;
  const app=await launch({exe:DEBUG,fixture:true,fixtureWindowOnly:true,prefs:{setup_hidden:true}});
  try{
    await app.prepare();
    const items=JSON.parse(execFileSync('swift',[path.join(__dirname,'fixtures/native-menu.swift'),String(app.pid),DEBUG]));
    assert(!items.some(item=>item.name==='Back to Home'));
    const expected=APP_KEYS.filter(c=>c.menu);
    const menu=expected.map(command=>items.find(item=>item.name===command.name));
    assert.deepEqual(menu,expected.map(({name,key})=>({name,key})));
    if(output){
      fs.mkdirSync(output,{recursive:true});
      fs.writeFileSync(path.join(output,'native-menu.json'),JSON.stringify(menu,null,2)+'\n');
    }
    console.log(menu.length+' menu commands with matching labels and shortcuts');
  }finally{await app.quit();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
