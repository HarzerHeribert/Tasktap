// Exercise the actual Mac window, including AppKit activation and a shell PTY.
// Only this run's window numbers are captured. No accessibility input is sent.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { launch, screens, DEBUG, RELEASE } = require('./app-driver.cjs');

async function main() {
  const dest = path.resolve(process.argv[2] || 'output/rebuild/surface');
  fs.mkdirSync(dest, { recursive: true });
  const contentOnly = process.argv.includes('--window-content');
  const debugBundle = path.join(path.dirname(DEBUG), '../review.noindex/release/tasktap-app');
  const fixture = process.argv.includes('--debug');
  const exe = fixture ? DEBUG : fs.existsSync(debugBundle) ? debugBundle : RELEASE;
  const app = await launch({ exe, fixture, isolated: true, firstWindow: true, active: !contentOnly });
  const ask = (expr, label = 'workspace') => app.ask(label, expr, undefined, 6000);
  const until = async (expr, label = 'workspace') => assert.ok(await app.until(label, expr, 'true', 8), expr);
  const view = () => screens(app.pid);
  const nativeShot = async (name, win, label = 'workspace') => {
    const image = path.join(app.tmp, name + '.png');
    if (contentOnly) await app.snapshot(label, image);
    else execFileSync('screencapture', ['-x', '-o', '-l', String(win.number), image], { timeout: 6000 });
    execFileSync('magick', [
      image,
      '-resize',
      '1200x760',
      '-background',
      '#101012',
      '-gravity',
      'center',
      '-extent',
      '1200x760',
      path.join(dest, name + '.png'),
    ]);
  };
  try {
    app.send('show');
    await until('!!window.__ws && document.readyState === "complete"');
    const first = view();
    const visible = !first.asleep && !first.locked && first.displays.length > 0;
    const display = first.displays.find((d) => d.main),
      workspace = visible ? first.windows[0] : null;
    console.log(
      JSON.stringify({
        visible,
        locked: first.locked,
        asleep: first.asleep,
        webview: await ask('({width:innerWidth,height:innerHeight})'),
      }),
    );
    if (!visible && !contentOnly) throw Error('An unlocked active display is needed for on-screen observations.');
    if (!contentOnly) {
      console.log(JSON.stringify({ display, workspace, active: first.active }));
      assert.ok(Math.abs(workspace.width - Math.min(1920, 0.9 * display.width)) <= 2);
      assert.ok(Math.abs(workspace.height - Math.min(1200, 0.86 * display.height)) <= 2);
    }
    await nativeShot('native-first-window', workspace);
    const dir = app.project;
    fs.rmSync(path.join(dir,'README'),{force:true});
    await ask("(__ws.command('open-workspace'),true)");
    await until('!!document.querySelector(".purpose-entry")');
    const id = await ask('__ws.ui.view');
    assert.equal(fs.existsSync(path.join(dir,'.tasktap')),false);
    await nativeShot('native-start-empty', workspace);
    await ask("(__ws.command('new-terminal'),true)");
    await until('[...__ws.engines.values()].some(e=>e.attached)' + (contentOnly ? '' : ' && !!document.activeElement?.closest(".xterm")'));
    const term = await ask('__ws.current().id');
    await ask('(__ws.type("pwd"),true)');
    await until('__ws.text().includes("/Tea card")');
    await ask("(document.querySelector('.bar [title=Draw]').click(),true)");
    await until('!!document.querySelector(".scratch-pad") && !!document.querySelector(".xterm")');
    assert.ok(
      await ask(
        'document.querySelector(".scratch-pad").closest("[data-pane]") !== document.querySelector(".xterm").closest("[data-pane]")',
      ),
    );
    await until('!!document.querySelector(".scratch-bar [data-pen=text]")');
    await ask("(document.querySelector('.scratch-bar [data-pen=text]').click(),true)");
    await until("document.querySelector('.scratch-bar [data-pen=text]')?.getAttribute('aria-pressed') === 'true'");
    await ask("(document.querySelector('.scratch-ink').focus(), document.querySelector('.scratch-ink').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})), true)");
    await until("!!document.querySelector('.label-editor')");
    await ask(
      "(() => { const f=document.querySelector('.label-editor'); f.value='Choose a harbour'; f.dispatchEvent(new Event('input',{bubbles:true})); return true; })()",
    );
    await ask(
      "(document.querySelector('.label-editor').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})),true)",
    );
    await until("document.querySelector('.scratch-ink')?.textContent.includes('Choose a harbour')");
    await nativeShot('native-draw-pane', workspace);
    await ask(`__ws.call('host.window', {do:'pop', project:${JSON.stringify(id)}, tab:'draw', w:900, h:680})`);
    const detached = 'ws-draw-' + id;
    await until(
      "document.querySelector('.scratch-ink')?.textContent.includes('Choose a harbour') " + (contentOnly ? '' : ' && document.hasFocus()'),
      detached,
    );
    const out = view();
    if (!contentOnly) {
      assert.equal(out.windows.length, 2);
      assert.equal(out.active, true);
      assert.notEqual(out.windows[0].number, workspace.number);
      console.log(JSON.stringify({ popped: out.windows, active: out.active }));
    }
    await nativeShot('native-pad-popped-out', out.windows[0], detached);
    app.send('eval ' + detached + " __ws.call('host.window',{do:'close'})");
    await until(
      `__ws.engines.get('${term}')?.attached && !!document.querySelector('.scratch-pad')` + (contentOnly ? '' : ` && document.hasFocus() && document.activeElement === __ws.engines.get('${term}')?.term.textarea`),
    );
    if (!contentOnly) assert.equal(view().windows.length, 1);
    await ask('(__ws.type("echo $((29 + 34))"),true)');
    await until('__ws.text().split("\\n").some(line => line.trim() === "63")');
    const code=path.join(app.tmp,'Harbour clock');
    fs.mkdirSync(path.join(code,'src'),{recursive:true});
    fs.writeFileSync(path.join(code,'src','clock.js'),'export const tick = () => Date.now()');
    const second=await ask("__ws.call('project.add',{id:__ws.uuid7(),folder:"+JSON.stringify(code)+"})");
    await ask("(__ws.show("+JSON.stringify(second)+"),__ws.command('project-tab'),true)");
    await until("document.querySelector('.folder-evidence')?.textContent.includes('1 source file') === true");
    assert.equal(fs.existsSync(path.join(code,'.tasktap')),false);
    console.log(contentOnly ? 'Native folder starts, split, detached contents, fold-back and shell input passed. On-screen window size and activation were skipped.' : 'Native folder starts, split, window order, activation, fold-back and shell input passed.');
  } finally {
    await app.quit();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
