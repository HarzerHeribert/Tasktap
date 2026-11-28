// “Package 30. Prism, the picked hand”, Done when: the real Mac window. Opens this checkout's own window on a
// throwaway data folder and project (app-driver.cjs: passive, the fixture core, a temporary home), reads the tray,
// a tool's example, the stage marks, the stage line and the signs' values out of the running page, plays a tool,
// lets the fixture CLI use a tool, opens a popup, checks the still twin, and has the app take its own pictures
// into output/rebuild/prism/native-*.png. Build first: host/scripts/build-core.sh, FIXTURES=1
// host/scripts/build-core.sh, cargo build --manifest-path host/Cargo.toml (after `npm run build` in ui).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, DEBUG, root, sleep, screens } = require('./app-driver.cjs');

async function check() {
  const out = process.env.TASKTAP_SCREENSHOTS || path.join(root, 'output/rebuild/prism');
  fs.mkdirSync(out, { recursive: true });
  const app = await launch({ exe: DEBUG, fixture: true });
  const ask = (expr) => app.ask('workspace', expr);
  const wait = async (expr) => assert.ok(await app.until('workspace', expr, 'true'), expr);
  const shot = (name) => app.snapshot('workspace', path.join(out, 'native-' + name + '.png'));
  const enter = (tool) =>
    ask(`(document.querySelector('.tool-tray [data-tool=${tool}]').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'})),true)`);
  const leave = (tool) =>
    ask(`(document.querySelector('.tool-tray [data-tool=${tool}]').dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'})),true)`);
  try {
    fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), path.join(app.project, '.tasktap/project'), { recursive: true });
    await app.prepare();
    await wait("!!document.querySelector('[data-workspace] .name')");
    await ask("(document.querySelector('[data-workspace] .name').click(), true)");
    await wait("!!document.querySelector('.part-card .part-stage')");
    // The tray: eleven drawings, each a line and a light, in the tokens' colours.
    const tray = await ask(
      "[...document.querySelectorAll('.tool-tray button')].map(b => [b.dataset.tool, !!b.querySelector('svg.tool-drawing .S'), !!b.querySelector('svg.tool-drawing .L')])",
    );
    assert.deepEqual(
      tray.map((t) => t[0]),
      ['select', 'note', 'pen', 'picture', 'connection', 'flow', 'states', 'look', 'decision', 'package', 'challenge'],
    );
    assert.ok(tray.every((t) => t[1] && t[2]), 'every tool has its line and its light');
    assert.equal(await ask("getComputedStyle(document.querySelector('#prism-g-flow stop')).stopColor"), 'rgb(155, 203, 167)');
    assert.equal(await ask("getComputedStyle(document.querySelector('#prism-g-challenge stop')).stopColor"), 'rgb(167, 120, 154)');
    const tokens = await ask(
      "['--t-menu-in','--t-menu-out','--t-pane-in','--t-card','--t-play','--t-arrived','--t-working'].map(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim())",
    );
    // The built styles write a time as seconds or milliseconds; compare what it is worth.
    assert.deepEqual(
      tokens.map((t) => Math.round(parseFloat(t) * (t.endsWith('ms') ? 1 : 1000))),
      [220, 140, 440, 560, 1200, 1600, 2800],
    );
    // Stage marks have five steps. The toolbar names all three stages and exposes their facts.
    const marks = await ask(
      "[...document.querySelectorAll('.part-card .stage-mark')].map(m => [m.querySelectorAll('rect').length, m.querySelectorAll('rect.holds').length, m.getBoundingClientRect().height])",
    );
    assert.equal(marks.length, 7);
    assert.ok(marks.every((m) => m[0] === 5 && m[2] === 16), 'five steps, 16 px high');
    await wait("document.querySelectorAll('.stage-line button[title]').length === 3");
    assert.equal(await ask("document.querySelector('.stage-head').getBoundingClientRect().height"), 28);
    await sleep(600);
    await shot('board');
    if (process.argv.includes('--toolbar')) {
      const top = await ask("document.querySelector('.stage-head').getBoundingClientRect().bottom");
      for (const [name, selector] of [['List', '.part-list tbody'], ['Vision', '[aria-label="Vision"]'], ['Build', '.stage-line button[aria-current=step]']]) {
        await ask(`([...document.querySelectorAll('.stage-head button')].find(b => b.textContent.startsWith('${name}')).click(), true)`);
        await wait(`!!document.querySelector('${selector}') && document.querySelector('.stage-head button[aria-current=step]').textContent.startsWith('${name === 'List' ? 'Plan' : name}')`);
        assert.equal(await ask("document.querySelector('.stage-head').getBoundingClientRect().bottom"), top);
        await shot(name.toLowerCase());
      }
      console.log('Native Board, List, Vision and Build share a 28 px toolbar at the same position.');
      return;
    }
    // Resting on a tool plays its drawing once inside its own key and shows the compact hint beside the key
    // (y-board, section 2: no large example).
    const effects = await ask("document.documentElement.dataset.effects ?? 'full'");
    await ask("(document.documentElement.dataset.effects = 'full', true)");
    await enter('flow');
    await wait("!!document.querySelector('.tool-rail [role=tooltip].tool-hint') && !document.querySelector('.tool-rail .prism-large')");
    const playing = await ask("document.querySelector('.tool-tray [data-tool=flow]').getAnimations({subtree:true}).length");
    assert.ok(playing > 0, 'the drawing plays in its key: ' + playing);
    await sleep(450);
    await shot('example-playing');
    const display = screens(app.pid);
    const suspended = display.asleep || display.locked;
    if (suspended) {
      // The native animation clock stops on a locked display. Inspect the end
      // frame separately and still require every play to have a finite end.
      console.log('SKIP native elapsed tool playback on sleeping or locked display; seek to its end frame');
      await ask("document.querySelector('.tool-rail').getAnimations({subtree:true}).forEach(a=>a.finish())");
    }
    const live = "document.querySelector('.tool-rail').getAnimations({subtree:true}).filter(a=>a.playState==='running')";
    if (!await app.until('workspace',live+'.length === 0','true'))
      throw Error('Tool animations still running: '+JSON.stringify(await ask(live+".map(a=>[a.animationName,a.currentTime,a.effect.getComputedTiming().endTime])")));
    await shot('example');
    await leave('flow');
    await wait("!document.querySelector('.tool-hint')");
    // The still twin: nothing starts.
    await ask("(document.documentElement.dataset.effects = 'still', true)");
    await enter('decision');
    await wait("!!document.querySelector('.tool-hint')");
    assert.equal(await ask("document.querySelector('.tool-rail').getAnimations({subtree:true}).length"), 0);
    await shot('example-still');
    await leave('decision');
    await ask("(document.documentElement.dataset.effects = 'full', true)");
    if (process.argv.includes('--timings')) {
      console.log(app.seen().said);
      await ask(`(() => {
        window.measurePrism = (name, active) => {
          const times = [];
          let previous, began;
          function frame(now) {
            const on = active();
            if (on && previous !== undefined) times.push(now - previous);
            previous = now;
            if (on) began = true;
            if (began && !on) {
              times.sort((a,b)=>a-b);
              const q = p => Number(times[Math.min(times.length-1, Math.floor(times.length*p))].toFixed(2));
              window[name] = {frames:times.length,median:q(.5),p95:q(.95),max:q(1),over33:times.filter(t=>t>33.4).length};
            } else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        };
        measurePrism('dropFrames', () => [...document.querySelectorAll('.board-card')].some(el=>el.getAnimations().some(a=>a.effect.getTiming().duration===560)));
        return true;
      })()`);
      await sleep(150);
      await ask(`(() => {
        const card = document.querySelector('.board-thing.purpose .board-card');
        const port = card.closest('.project-board'), r = card.getBoundingClientRect(), b=port.getBoundingClientRect();
        const x = Math.max(b.left+6, Math.min(b.right-64,r.left+20)), y=Math.max(b.top+8, Math.min(b.bottom-44,r.top+14));
        for(const [type,el,dx,dy] of [['pointerdown',card,0,0],['pointermove',port,36,20],['pointerup',port,36,20]])
          el.dispatchEvent(new PointerEvent(type,{clientX:x+dx,clientY:y+dy,pointerType:'pen',button:0,buttons:type==='pointerup'?0:1,bubbles:true}));
        return true;
      })()`);
      await wait("!!window.dropFrames");
      console.log('Drop rAF intervals in ms', JSON.stringify(await ask('window.dropFrames')));
      await ask("(measurePrism('sparkFrames',()=>!!document.querySelector('canvas.prism-sparks')),true)");
    }
    // An agent uses a tool: the tool lights once, a label stands at the place, the place takes the split light.
    require('node:child_process').execFileSync(
      path.join(root, 'host/binaries/fixtures/tasktap'),
      ['project', '--as', 'codex', 'step', 'Read the current project', '--at', 'part/core', '--says', 'Read the current project.'],
      { cwd: app.project, env: { HOME: path.join(app.tmp, 'home'), PATH: process.env.PATH } },
    );
    await wait("!!document.querySelector('[data-tool=flow] [data-sign=arrived]')");
    await wait("!!document.querySelector('[data-board-key=\"part/core\"] > .tool-place')");
    const split = await ask(
      "['::before','::after'].map(p => getComputedStyle(document.querySelector('[data-board-key=\"part/core\"]'), p).animationName)",
    );
    assert.deepEqual(split, ['prism-split-left', 'prism-split-right']);
    await sleep(250);
    await shot('agent');
    if (process.argv.includes('--timings')) {
      await wait("!!window.sparkFrames");
      console.log('Travelling light and impact sparks, rAF intervals in ms', JSON.stringify(await ask('window.sparkFrames')));
    }
    // A popup arrives on the spring with the split light, and takes keys from its first frame.
    await ask("(__ws.command('new-task'),true)");
    await wait("!!document.querySelector('.sheet[role=dialog]')");
    const popup = await ask(
      "[document.querySelector('.sheet').getAnimations().map(a => a.effect.getTiming().duration), getComputedStyle(document.querySelector('.sheet'), '::before').animationName, document.activeElement?.closest('.sheet') ? 'inside' : 'outside']",
    );
    assert.ok(popup[0].includes(440), 'the popup arrives in --t-pane-in: ' + popup[0]);
    assert.equal(popup[1], 'prism-split-left');
    assert.equal(popup[2], 'inside', 'the popup has the keyboard while it arrives');
    await sleep(120);
    await shot('popup-arriving');
    await sleep(700);
    await shot('popup');
    await ask("(__ws.dismiss(),true)");
    if (suspended) {
      await wait("!document.querySelector('.sheet[role=dialog]') && (!document.querySelector('.sheet') || document.querySelector('.sheet').inert)");
      console.log('SKIP elapsed popup exit on suspended display; its live dialog and controls closed');
    } else await wait("!document.querySelector('.sheet')");
    // The List with its stage marks.
    await ask("([...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'List').click(), true)");
    await wait("document.querySelectorAll('.part-list tbody .stage-mark').length === 7");
    await sleep(300);
    await shot('list');
    console.log(
      'The Mac window passed: eleven Prism drawings, token colours and times, stage marks and line, one play and its still twin, an agent using a tool with split light, the popup on the spring. Effects were ' +
        effects +
        '. Pictures: ' + out,
    );
  } finally {
    await app.quit();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
