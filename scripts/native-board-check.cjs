// Exercise the real WKWebView and its detached Project window with a temporary home.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { launch, root, screens } = require('./app-driver.cjs');
const { boardStory } = require('./board-story.cjs');

async function main() {
  const exe = path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');
  const app = await launch({
    exe,
    isolated: true,
    width: 1280,
    height: 800,
    active: true,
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
    const window = screens(app.pid).windows.find((w) => w.width >= 1000 && w.height >= 700);
    assert.ok(window);
    const file = path.resolve(process.argv[2] || 'output/rebuild/surface/native-board.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    execFileSync('screencapture', ['-x', '-o', '-l', String(window.number), file]);
    const positions =
      '[...document.querySelectorAll("[data-board-key]")].map(e=>[e.dataset.boardKey,e.offsetLeft,e.offsetTop])';
    const before = await ask(positions);
    assert.equal(before.length, 7);
    await rpc('host.window', { do: 'pop', project, tab: 'project', w: 920, h: 660 });
    const label = 'ws-plan-' + project;
    assert.ok(await app.until(label, 'document.querySelectorAll("[data-board-key]").length', '7', 10));
    assert.deepEqual(await app.ask(label, positions), before);
    console.log('Native zoom out and in, seven persisted positions in a detached Project window.');
  } finally {
    await app.quit();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
