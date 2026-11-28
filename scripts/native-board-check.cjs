// Exercise the real WKWebView and its detached Project window with a temporary home.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { captureSource, contentOnly } = require('./native-recording.cjs');
const { launch, root, DEBUG } = require('./app-driver.cjs');
const { boardStory } = require('./board-story.cjs');
const { hand } = require('./native-pointer.cjs');
const { railHover } = require('./native-rail-hover.cjs');
const { sleep } = require('./app-driver.cjs');

async function main() {
  const exe = process.argv.includes('--debug') ? DEBUG : path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');
  const app = await launch({
    exe,
    isolated: true,
    fixture: process.argv.includes('--debug'),
    width: 1280,
    height: 800,
    // The debug window sizes itself on the debug channel only while passive (host main.rs `resize`); it is brought to
    // the front for its pictures instead. The Review bundle can be active.
    active: !contentOnly && !process.argv.includes('--debug'),
    front: !contentOnly,
    prefs: { setup_hidden: true },
  });
  const ask = (expr) => app.ask('workspace', expr, undefined, 6000);
  const until = async (expr, seconds, label) =>
    assert.ok(await app.until('workspace', expr, 'true', seconds), label);
  try {
    app.send('show');
    await until('!!window.__ws && __ws.ui.ready', 10, 'Review window');
    const project = await ask('__ws.uuid7()');
    const rpc = (name, args) => ask('__ws.call(' + JSON.stringify(name) + ',' + JSON.stringify(args) + ')');
    await rpc('project.add', { id: project, folder: app.project });
    const page = await rpc('plan.read', { project_id: project });
    await rpc('plan.draft', {
      project_id: project,
      if_rev: page.rev,
      draft: {
        purpose: 'Help me choose a tea and time its steep.',
        parts: [
          { name: 'Tea picker', text: 'Choose a tea by name and see its brewing time.', folders: [] },
          { name: 'Steep timer', text: 'Time the steep and let me know when the tea is ready.', folders: [] },
          { name: 'Tea list', text: 'Keep the teas and their steep times together.', folders: [] },
        ],
      },
    });
    await until('!!document.querySelector(\'[data-workspace="' + project + '"] .name\')', 8, 'Open project');
    await ask('document.querySelector(\'[data-workspace="' + project + '"] .name\').click()');
    await until('!!document.querySelector(".project-draft > .key")', 8, 'Draft');
    await ask('document.querySelector(".project-draft > .key").click()');
    await until('!!document.querySelector("[data-part]")', 8, 'Board');
    await boardStory(ask, until, 'part/tea-picker', true);
    await ask('document.querySelector(".board-task-chip").click()');
    await ask('document.querySelector(".board-fit").click()');
    await sleep(300);
    const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || 'output/rebuild/surface/native-board.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await captureSource(app)(file);
    // “Tools”. The rail scrolls in a short native window while the board and its stages stay put.
    await rpc('put',{c:'prefs',id:'text_size',patch:'large'});
    app.send('resize workspace 640 400');
    await until('innerHeight<=400 && document.documentElement.dataset.text==="large"',8,'Short window at large text');
    await until('document.querySelector(".pane").clientHeight<=document.querySelector(".deck").clientHeight+1',5,'Pane follows the resized window');
    const rail = await ask(`(()=>{
      const last=document.querySelector('[data-tool=challenge]'), tray=last.closest('.tool-tray');
      const stage=document.querySelector('.stage-line'), before=stage.getBoundingClientRect().top;
      tray.scrollTop=tray.scrollHeight;last.focus();
      const r=last.getBoundingClientRect();
      return {scroll:tray.scrollTop,before,after:stage.getBoundingClientRect().top,
        sizes:[last,tray,tray.parentElement,tray.closest('.board-worktable'),document.querySelector('.project-board'),document.querySelector('.board-page'),document.querySelector('.pane')].map(e=>[e.className,e.clientHeight,e.scrollHeight,e.getBoundingClientRect().y]),
        viewport:[innerWidth,innerHeight],hit:last.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    })()`);
    await app.snapshot('workspace',path.join(path.dirname(file),'native-short-rail.png'));
    assert(rail.scroll>0 && rail.hit && rail.before===rail.after,JSON.stringify(rail));
    console.log('Short board: Challenge receives the hit and the stage row stays at',rail.before);
    const positions =
      '[...document.querySelectorAll("[data-board-key]")].map(e=>[e.dataset.boardKey,e.offsetLeft,e.offsetTop])';
    const before = await ask(positions);
    assert.equal(before.length, 6);
    await rpc('host.window', { do: 'pop', project, tab: 'project', w: 920, h: 660 });
    const label = 'ws-plan-' + project;
    assert.ok(await app.until(label, 'document.querySelectorAll("[data-board-key]").length', '6', 10));
    assert.deepEqual(await app.ask(label, positions), before);
    console.log('Native zoom out and in, six persisted positions in a detached Project window.');
  } finally {
    await app.quit();
  }
  if (!contentOnly) await realHand();
}

/** The owner's first try (y-board, sections 1 and 2), with the system's own pointer events in an active window (a
 *  window of an app in the background gets no hover): resting on each of the eleven tools moves no card by a pixel and
 *  shows its hint, and a real Command-scroll and a real two-finger pan bring the zoom control, which leaves a moment
 *  after the gesture and takes no pointer while hidden. */
async function realHand() {
  const debug = process.argv.includes('--debug');
  const app = await launch({
    exe: debug ? DEBUG : path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app'),
    isolated: true, fixture: debug, width: 1280, height: 800, active: true, front: true, prefs: { setup_hidden: true },
  });
  const ask = (expr) => app.ask('workspace', expr, undefined, 6000);
  const until = async (expr, seconds, label) => assert.ok(await app.until('workspace', expr, 'true', seconds), label);
  const pointer = hand(app);
  try {
    app.send('show');
    await until('!!window.__ws && __ws.ui.ready', 10, 'Review window');
    const project = await ask('__ws.uuid7()');
    const rpc = (name, args) => ask('__ws.call(' + JSON.stringify(name) + ',' + JSON.stringify(args) + ')');
    await rpc('project.add', { id: project, folder: app.project });
    const page = await rpc('plan.read', { project_id: project });
    await rpc('plan.draft', { project_id: project, if_rev: page.rev, draft: { purpose: 'Help me choose a tea and time its steep.', parts: [
      { name: 'Tea picker', text: 'Choose a tea by name.', folders: [] }, { name: 'Steep timer', text: 'Time the steep.', folders: [] }, { name: 'Tea list', text: 'Keep the teas.', folders: [] } ] } });
    await until('!!document.querySelector(\'[data-workspace="' + project + '"] .name\')', 8, 'Open project');
    await ask('document.querySelector(\'[data-workspace="' + project + '"] .name\').click()');
    await until('!!document.querySelector(".project-draft > .key")', 8, 'Draft');
    await ask('document.querySelector(".project-draft > .key").click()');
    await until('document.querySelectorAll("[data-part]").length===3', 8, 'Board');
    await sleep(800);
    const rested = await railHover(app, pointer);
    console.log('Native rail: ' + rested.tools + ' tools rested on with the real pointer, ' + rested.cards + ' cards kept their place, ' + rested.hinted + ' hints shown.');
    await pointer.move('.project-board');
    const hidden = await ask("(()=>{const z=document.querySelector('.board-zoom');return !z.hasAttribute('data-shown') && getComputedStyle(z).pointerEvents==='none' && z.inert})()");
    assert.ok(hidden, 'At rest the zoom control is hidden, inert and takes no pointer');
    for (const dy of [-6, -6, 6]) (await pointer.scroll(dy, 0, ['cmd']), await sleep(100));
    await until('!!document.querySelector(".board-zoom[data-shown]")', 3, 'A real Command-scroll shows the zoom control');
    await sleep(2300);
    await until('!document.querySelector(".board-zoom[data-shown]")', 3, 'The zoom control leaves after the gesture');
    for (let i = 0; i < 4; i++) (await pointer.scroll(-10, -16), await sleep(40));
    await until('!!document.querySelector(".board-zoom[data-shown]")', 3, 'A real two-finger pan shows the zoom control');
    console.log('Native zoom control: shown by a real Command-scroll and a real pan, gone a moment after each.');
    await pointer.away();
  } finally {
    pointer.close();
    await app.quit();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
