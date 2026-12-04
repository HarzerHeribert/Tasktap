// “Frames”. Exercise the Mac web view's own Tab key with a disposable home.
const assert = require('node:assert/strict');
const {launch, DEBUG} = require('./app-driver.cjs');
async function main() {
  const app = await launch({exe:DEBUG, fixture:true, prefs:{setup_hidden:true, agent:'fixture',motion_ambient:'still'}});
  const ask = expression => app.ask('workspace',expression,undefined,6000);
  const wait = async expression => assert(await app.until('workspace',expression,'true',8),expression);
  try {
    await wait('!!window.__ws && __ws.ui.ready');
    await app.prepare();
    await ask("(document.querySelector('.bar .newt').focus(), document.querySelector('.bar .newt').click(), true)");
    await wait("!!document.activeElement.closest('#session-menu')");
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
    await cycle('#session-menu');
    await ask("document.querySelector('.session-project').click()");
    await wait("document.querySelector('#session-menu').getAttribute('aria-label')==='Choose project'");
    await cycle('#session-menu');
    app.send('key workspace Escape');
    await wait("!document.querySelector('#session-menu:popover-open') && document.activeElement.matches('.bar .newt')");
    console.log('Native Tab and Shift Tab reached every session and project choice, and Escape restored the key.');
  } finally {await app.quit();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
