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
  const debugBundle = path.join(path.dirname(DEBUG), 'bundle/macos/Tasktap.app/Contents/MacOS/tasktap-app');
  const exe = fs.existsSync(debugBundle) ? debugBundle : RELEASE;
  const app = await launch({ exe, isolated: true, firstWindow: true, active: true });
  const ask = (expr, label = 'workspace') => app.ask(label, expr, undefined, 6000);
  const until = async (expr, label = 'workspace') => assert.ok(await app.until(label, expr, 'true', 8), expr);
  const view = () => screens(app.pid);
  const nativeShot = (name, win) => {
    const image = path.join(app.tmp, name + '.png');
    execFileSync('screencapture', ['-x', '-o', '-l', String(win.number), image], { timeout: 6000 });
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
    if (!visible) throw Error('An unlocked active display is needed for on-screen observations.');
    console.log(JSON.stringify({ display, workspace, active: first.active }));
    assert.ok(Math.abs(workspace.width - Math.min(1920, 0.9 * display.width)) <= 2);
    assert.ok(Math.abs(workspace.height - Math.min(1200, 0.86 * display.height)) <= 2);
    await nativeShot('native-first-window', workspace);
    const dir = path.join(app.project, 'Harbour clock');
    await ask("(__ws.command('open-workspace'),true)");
    await until('!!document.querySelector(".sheet .sh-f .key")');
    await ask(
      "([...document.querySelectorAll('.sheet button')].find(b=>b.textContent.includes('Create a folder')).click(),true)",
    );
    await until(`!!document.querySelector('[aria-label="Folder name"]')`);
    await ask(
      `(() => { const f=document.querySelector('[aria-label="Folder name"]');f.value='Harbour clock';f.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.sheet .line').click();return true; })()`,
    );
    await until("document.querySelector('.sheet .line')?.textContent.includes('project')");
    app.send('click workspace .sheet .sh-f .key');
    await until('!!document.querySelector(".purpose-entry")');
    const id = await ask('__ws.ui.view');
    assert.deepEqual(fs.readdirSync(dir), []);
    await nativeShot('native-start-empty', workspace);
    await ask("(__ws.command('new-terminal'),true)");
    await until('!!document.activeElement?.closest(".xterm") && [...__ws.engines.values()].some(e=>e.attached)');
    const term = await ask('__ws.current().id');
    await ask('(__ws.type("pwd"),true)');
    await until('__ws.text().includes("/Harbour clock")');
    await ask("(document.querySelector('.project-composer .cap-draw').click(),true)");
    await until('!!document.querySelector(".scratch-pad") && !!document.querySelector(".xterm")');
    assert.ok(
      await ask(
        'document.querySelector(".scratch-pad").closest("[data-pane]") !== document.querySelector(".xterm").closest("[data-pane]")',
      ),
    );
    await ask("(document.querySelector('.scratch-text-tools button').click(),true)");
    await until("!!document.querySelector('.label-editor')");
    await ask(
      "(() => { const f=document.querySelector('.label-editor'); f.value='Choose a harbour'; f.dispatchEvent(new Event('input',{bubbles:true})); return true; })()",
    );
    await ask(
      "(document.querySelector('.label-editor').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})),true)",
    );
    await until("document.querySelector('.scratch-ink')?.textContent.includes('Choose a harbour')");
    await nativeShot('native-draw-pane', workspace);
    await ask(`(document.querySelector('.tab[data-id="draw"]').click(), __ws.command('pop-out'), true)`);
    const detached = 'ws-draw-' + id;
    await until(
      "document.querySelector('.scratch-ink')?.textContent.includes('Choose a harbour') && document.hasFocus()",
      detached,
    );
    const out = view();
    assert.equal(out.windows.length, 2);
    assert.equal(out.active, true);
    assert.notEqual(out.windows[0].number, workspace.number);
    console.log(JSON.stringify({ popped: out.windows, active: out.active }));
    await nativeShot('native-pad-popped-out', out.windows[0]);
    await ask("(__ws.command('close-tab'),true)", detached).catch(() => {});
    await until(
      `document.hasFocus() && document.activeElement === __ws.engines.get('${term}')?.term.textarea && !!document.querySelector('.scratch-pad')`,
    );
    assert.equal(view().windows.length, 1);
    await ask('(__ws.type("echo $((29 + 34))"),true)');
    await until('__ws.text().split("\\n").some(line => line.trim() === "63")');
    fs.mkdirSync(path.join(app.project, 'src'));
    fs.writeFileSync(path.join(app.project, 'src', 'clock.js'), 'export const tick = () => Date.now()');
    await ask("(__ws.command('open-workspace'),true)");
    await until('!!document.querySelector(".sheet .sh-f .key")');
    app.send('click workspace .sheet .sh-f .key');
    await until(
      '!!document.querySelector(".folder-evidence") && document.querySelector(".folder-evidence").textContent.includes("1 source file")',
    );
    assert.equal(fs.existsSync(path.join(app.project, '.tasktap')), false);
    console.log('Native folder starts, split, window order, activation, fold-back and shell input passed.');
  } finally {
    await app.quit();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
