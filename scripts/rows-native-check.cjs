// Foundry package 24. Read this checkout's portable plan in a disposable
// native window, edit through the ordinary keys and check the saved file.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, DEBUG, root } = require('./app-driver.cjs');

async function check() {
  const app = await launch({ exe: DEBUG, fixture: true, fixtureWindowOnly: true, prefs:{motion_ambient:"still"} });
  const ask = (expr) => app.ask('workspace', expr);
  const wait = async (expr) => assert.ok(await app.until('workspace', expr, 'true'), expr);
  const press = (name) =>
    ask(
      `([...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(name)}).click(), true)`,
    );
  try {
    const plan = path.join(app.project, '.tasktap/project');
    fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), plan, { recursive: true });
    await app.prepare();
    await wait("!!document.querySelector('[data-workspace] .name')");
    assert.doesNotMatch(await ask("document.querySelector('.tree').innerText"),/Needs you|Numbers|Matched their picture/i);
    await wait("!![...document.querySelectorAll('.tree button')].find(b=>b.textContent.includes('For later'))");
    await ask("(__ws.command('new-task'),true)");
    await wait("!!document.querySelector('.sheet[role=dialog]')");
    await wait(`(() => {
      const b = document.querySelector('.sheet').getBoundingClientRect();
      return Math.abs(b.x + b.width / 2 - innerWidth / 2) < 1 && Math.abs(b.y - (innerHeight - b.height) / 3) < 8;
    })()`);
    await ask("(__ws.dismiss(),true)");
    await wait("!document.querySelector('.sheet')");
    await ask("(document.querySelector('[data-workspace] .name').click(), true)");
    await wait("!!document.querySelector('.part-card .part-stage')");
    const marks = await ask("document.querySelectorAll('.part-card .part-stage').length");
    assert.equal(marks, 7);
    const insideBoard = (selector) => ask(`(() => {
      const pane = document.querySelector('.project-board').getBoundingClientRect();
      return [...document.querySelectorAll(${JSON.stringify(selector)})].every(el => {
        const box = el.getBoundingClientRect();
        return box.left >= pane.left - 1 && box.right <= pane.right + 1 && box.top >= pane.top - 1 && box.bottom <= pane.bottom + 1;
      });
    })()`);
    assert.ok(await insideBoard('[data-board-key="purpose"]'));
    await ask("document.querySelector('.board-fit').click()");
    assert.ok(await insideBoard('[data-board-key]'));
    const boardKey = async (key) => ask(`(() => {
      const board = document.querySelector('.project-board');
      board.focus();
      board.dispatchEvent(new KeyboardEvent('keydown', {key:${JSON.stringify(key)}, bubbles:true, cancelable:true}));
    })()`);
    const tools = ['select', 'note', 'pen', 'picture', 'connection', 'flow', 'states', 'look', 'decision', 'package', 'challenge'];
    assert.deepEqual(await ask("[...document.querySelectorAll('.tool-tray [data-tool]')].map(b=>b.dataset.tool)"), tools);
    assert.equal(await ask("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Add')"), false);
    for (const [i, tool] of tools.entries()) {
      await boardKey('vnpic123456'[i]);
      await wait(`document.querySelector('.project-board').dataset.activeTool === '${tool}'`);
      assert.ok(await ask(`!!document.querySelector('[data-tool="${tool}"] svg[data-drawing="${tool}"]')`));
    }
    await boardKey('Escape');
    await ask(`(() => {
      window.joinFlowPlays = 0;
      document.addEventListener('animationstart', e => {
        if (e.animationName === 'tool-stroke' && e.target.closest('[data-tool=flow]')) window.joinFlowPlays++;
      });
      document.querySelector('[data-tool=flow]').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
    })()`);
    await wait("!!document.querySelector('[role=tooltip].tool-hint') && document.querySelector('[role=tooltip] strong')?.textContent === 'Flow' && !document.querySelector('[role=tooltip] p')");
    const tipBeside = await ask(`(() => {
      const a = document.querySelector('[data-tool=flow]').getBoundingClientRect();
      const b = document.querySelector('[role=tooltip]').getBoundingClientRect();
      return b.top <= a.y + a.height / 2 && b.bottom >= a.y + a.height / 2;
    })()`);
    assert.ok(tipBeside);
    const still = await ask("matchMedia('(prefers-reduced-motion: reduce)').matches || ['off','still'].includes(document.documentElement.dataset.effects)");
    if (!still) await wait('window.joinFlowPlays === 1');
    assert.equal(await ask('window.joinFlowPlays'), still ? 0 : 1);
    await ask("document.querySelector('[data-tool=flow]').dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}))");
    await ask("document.querySelector('.project-composer textarea').focus()");
    require('node:child_process').execFileSync(path.join(root, 'host/binaries/fixtures/tasktap'), [
      'project', '--as', 'codex', 'step', 'Read the current project', '--at', 'part/core', '--says', 'Read the current project.',
    ], {cwd: app.project, env: {HOME: path.join(app.tmp, 'home'), PATH: process.env.PATH}});
    await wait("!!document.querySelector('[data-tool=flow] [data-sign=arrived]')");
    await wait("/codex/i.test(document.querySelector('[data-board-key=\"part/core\"] .tool-place')?.textContent || '')");
    assert.ok(await ask("document.activeElement.matches('.project-composer textarea')"));
    const facts = await ask("__ws.call('plan.facts',{project_id:__ws.ui.view})");
    assert.equal(await ask("document.querySelector('.stage-line button:nth-child(2) span').textContent"), facts.tested_parts + ' of 7 parts tested');
    for (const name of ['Vision', 'Build', 'Plan']) {
      await ask(`[...document.querySelectorAll('.stage-line button')].find(b=>b.querySelector('b').textContent==='${name}').click()`);
      await wait(`document.querySelector('.stage-line [aria-current=step] b')?.textContent === '${name}'`);
    }
    await press('List');
    await wait("document.querySelectorAll('.part-list tbody .part-stage').length === 7");
    for (const column of ['Part', 'Stage', 'Open', 'Package', 'Changed']) {
      const selector = JSON.stringify('.part-list th[data-column="' + column + '"]');
      await ask(`(document.querySelector(${selector}).querySelector('button').click(),true)`);
      await wait(`!!document.querySelector(${selector}).ariaSort`);
    }
    await ask(
      // A press selects a part's row in the outline; a double press opens its part view.
      "([...document.querySelectorAll('.part-list td button')].find(b=>b.textContent==='Core').closest('tr').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})), true)",
    );
    await wait("!!document.querySelector('.part-heading .part-stage')");
    await ask("document.querySelector('[data-tool=challenge]').click()");
    await wait("[...document.querySelectorAll('.challenge-section button')].some(b => b.textContent === 'Challenge part')");
    assert.equal(await ask("!!document.querySelector('.project-composer #dest-chip')"), false);
    await wait("!!document.querySelector('.cap>.cap-agent+.task-field,.cap>.cap-agent+textarea')");
    await ask("document.querySelector('.cap>.cap-agent').click()");
    await wait("!!document.querySelector('.agent-options [aria-selected=true] kbd')");
    await ask("document.querySelector('.agent-options [aria-selected=true]').click()");
    await ask("document.querySelector('.path-up').click()");
    for (const target of ['.section-toggle','.plan-line','.open-package'])
      await ask("document.querySelector('section[data-tool=package] " + target + "').click()");
    await wait('!!document.querySelector(\'[aria-label="Edit Outcome"]\')');
    await ask('document.querySelector(\'[aria-label="Edit Outcome"]\').click()');
    await wait("document.activeElement?.ariaLabel === 'Outcome'");
    for (const label of ['Left out', 'Already settled', 'Reuse'])
      assert.ok(await ask(`!!document.querySelector('.package-editor textarea[aria-label="${label}"]')`));
    assert.equal(
      await ask(
        "[...document.querySelectorAll('.package-editor :is(input,textarea)')].every(e=>parseFloat(getComputedStyle(e).borderLeftWidth)===0 && parseFloat(getComputedStyle(e).borderRightWidth)===0)",
      ),
      true,
    );
    await ask(
      `(()=>{const f=document.activeElement; f.value='The native window saves the brief on its part.'; f.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`,
    );
    await press('Save');
    await wait(
      "document.querySelector('[aria-label=\"Edit Outcome\"]')?.textContent === 'The native window saves the brief on its part.'",
    );
    assert.match(
      fs.readFileSync(path.join(plan, 'packages/the-contract.md'), 'utf8'),
      /The native window saves the brief/,
    );
    await ask("document.querySelector('.path-heading h1 button').click()");
    await wait("!!document.querySelector('.part-list tr:has(time)')");
    console.log(
      'Native window passed popup placement, fitted board, eleven tool shortcuts, the Flow example, CLI arrival and focus, three stage destinations, seven board and List marks, five sorts, Challenge, agent selection and inline save to disk.',
    );
  } finally {
    await app.quit();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
