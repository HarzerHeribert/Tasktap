// “Frames”. Exercise the Mac web view's own Tab key with a disposable home.
const assert = require('node:assert/strict');
const {launch, DEBUG} = require('./app-driver.cjs');
async function main() {
  const app = await launch({exe:DEBUG, fixture:true, prefs:{setup_hidden:true, agent:'fixture',motion_ambient:'still'}});
  const ask = expression => app.ask('workspace',expression,undefined,6000);
  const wait = async expression => assert(await app.until('workspace',expression,'true',8),expression);
  try {
    await wait('!!window.__ws && __ws.ui.ready');
    await app.rpc('agents.detect',{agents:['fixture'],unchecked:false});
    await ask("document.querySelector('.bar .newt').click()");
    await wait("document.activeElement.id==='capture-input'");
    await ask("((f)=>{f.value='Check the rehearsal timer';f.dispatchEvent(new Event('input',{bubbles:true}));})(document.activeElement)");
    await wait("!!document.querySelector('.task-actions .key:enabled')");
    async function cycle(root) {
      const keys = await ask(`(()=>{const rows=[...document.querySelector('${root}').querySelectorAll('button:enabled,input,textarea')].filter(el=>el.offsetWidth && getComputedStyle(el).visibility==='visible');rows.forEach((el,i)=>el.dataset.testStop=i);return rows.length;})()`);
      assert(keys > 0);
      for (const direction of [1,-1]) for (let i=0;i<keys;i++) {
        const at=Number(await ask('document.activeElement.dataset.testStop'));
        const next=(at+direction+keys)%keys;
        app.send('tabkey workspace'+(direction===-1?' back':''));
        await wait(`document.activeElement.dataset.testStop==='${next}' && !!document.activeElement.closest('${root}')`);
      }
    }
    await cycle('.sheet');
    await ask("document.querySelector('.sheet .cap-agent').click()");
    await wait("!!document.activeElement.closest('.agent-list')");
    await cycle('.agent-list');
    app.send('key workspace Escape');
    await wait("document.activeElement.matches('.cap>.cap-agent')");
    app.send('key workspace Escape');
    await wait("!__ws.ui.sheet && document.activeElement.matches('.bar .newt')");
    console.log('Native Tab and Shift Tab visited every New task and agent picker control. Both Escapes restored their openers.');
  } finally {await app.quit();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
