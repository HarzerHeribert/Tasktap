// Exercise the real WKWebView and its detached Project window with a temporary home.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { captureSource, contentOnly } = require('./native-recording.cjs');
const { launch, root, DEBUG } = require('./app-driver.cjs');
const { boardStory } = require('./board-story.cjs');

async function main() {
  const exe = process.argv.includes('--debug') ? DEBUG : path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');
  const app = await launch({
    exe,
    isolated: true,
    fixture: process.argv.includes('--debug'),
    width: 1280,
    height: 800,
    active: !contentOnly,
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
    const file = path.resolve(process.argv[2] || 'output/rebuild/surface/native-board.png');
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
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
