// Native scenes for “Hands on the board” and the Composer. The two programs the
// picker can reach here are fixtures. Hold Claude's account reply in its own home.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sleep, screens } = require('./app-driver.cjs');
const { PNG } = require('playwright-core/lib/utilsBundle');
const run = require('node:util').promisify(require('node:child_process').execFile);
exports.fixture = {
  fixturePrograms: {
    claude: `#!/bin/sh
case "$1" in
  --version) echo '2.1.0 (Claude Code)';;
  auth) touch "$HOME/checking"; while test -f "$HOME/hold"; do sleep 0.1; done; echo '{"loggedIn":true}';;
  *) exit 1;;
esac
`,
  },
};
exports.prefs = {
  agent: 'fixture',
  agent_weights: [{ agent: 'claude', weight: 'standard', model: 'fixture-model', effort: '' }],
};
const card = '[data-board-key="part/core"] .board-card';
const key = '.project-composer .cap > .cap-agent';
const rect = (selector) =>
  `(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`;

// The DOM cannot see AppKit's attached writing button. Compare the lit pixels
// of the actual window's chevron with the same web view's own painted glyph.
function compareChevron(nativeFile, pageFile, box, viewport) {
  const read = (file) => PNG.sync.read(fs.readFileSync(file));
  const native = read(nativeFile),
    page = read(pageFile);
  const ink = (image, x, y) => {
    const scale = image.width / viewport;
    const offset = 4 * (Math.floor(y * scale) * image.width + Math.floor(x * scale));
    return image.data[offset] > 100;
  };
  let wanted = 0,
    seen = 0,
    shared = 0;
  for (let y = Math.floor(box[1]); y < Math.ceil(box[1] + box[3]); y++) {
    for (let x = Math.floor(box[0]); x < Math.ceil(box[0] + box[2]); x++) {
      const reference = ink(page, x + 0.5, y + 0.5),
        actual = ink(native, x + 0.5, y + 0.5);
      wanted += Number(reference);
      seen += Number(actual);
      shared += Number(reference && actual);
    }
  }
  assert.ok(
    wanted > 0 && shared / wanted >= 0.75 && shared / seen >= 0.75,
    'Native overlay covers the chevron ' + JSON.stringify({ wanted, seen, shared, box })
  );
  return { wanted, seen, shared };
}

exports.moves = async ({ app, ask, until, h, frames, record, project }) => {
  const place = async () =>
    (await app.rpc('plan.read', { project_id: project })).board.find((i) => i.key === 'part/core');
  const move = async () => {
    const [x, y, w, height] = await ask(rect(card));
    const start = [x + w / 2, y + height / 2];
    const hit = await ask(
      `document.elementFromPoint(${start[0]},${start[1]})?.closest('[data-board-key]')?.dataset.boardKey`
    );
    assert.equal(hit, 'part/core', 'Grab the visible Core card at ' + start);
    await h.move(start);
    await h.down();
    await h.move([start[0] - 65, start[1] - 26], 24);
    await sleep(220);
    await h.up();
    await sleep(900);
  };
  const stop = record('drop');
  const first = await place();
  const initial = await ask(rect(card));
  await sleep(500);
  await move();
  const kept = await place();
  const saved = await ask(rect(card));
  assert.ok(kept.x < first.x && kept.y < first.y, 'Dropped card saved');
  assert.ok(
    Math.abs(saved[0] - initial[0] + 65) < 2 && Math.abs(saved[1] - initial[1] + 26) < 2,
    'Core stayed where the pointer released it'
  );
  await stop();
  const board = path.join(app.project, '.tasktap/project/board');
  const mode = fs.statSync(board).mode & 0o777;
  const end = record('refusal');
  fs.chmodSync(board, 0o555);
  try {
    await move();
    await until(
      "document.querySelector('.board-refusal [role=alert]')?.textContent === 'Tasktap could not save the board change. Try again.'",
      5,
      'Card reason'
    );
    assert.deepEqual(await place(), kept);
    const back = await ask(rect(card));
    assert.ok(
      saved.every((v, i) => Math.abs(v - back[i]) < 2),
      'Card returned'
    );
    await app.snapshot('workspace', path.join(frames, 'card-closed.png'));
    await h.move('.board-refusal summary');
    await h.down();
    await h.up();
    await until(
      "document.querySelector('.board-refusal details[open]')?.innerText.includes('os error')",
      4,
      'Details at card'
    );
    await app.snapshot('workspace', path.join(frames, 'card-open.png'));
    await sleep(600);
    await ask('document.querySelector(' + JSON.stringify(card) + ').focus()');
    await h.key(124);
    await until("!!document.querySelector('.board-foot .board-failure')", 4, 'A failed nudge stands at the foot');
    await app.snapshot('workspace', path.join(frames, 'foot-closed.png'));
    await h.move('.board-failure summary');
    await h.down();
    await h.up();
    await until("!!document.querySelector('.board-foot details[open]')", 3, 'Details at the foot');
    await app.snapshot('workspace', path.join(frames, 'foot-open.png'));
  } finally {
    fs.chmodSync(board, mode);
  }
  await end();
  await move();
  await until("!document.querySelector('.board-refusal')", 3, 'Successful move cleared reason');
};

exports.composer = async ({ app, ask, until, h, frames, record }) => {
  // Fit restores the part after the pan used to draw the diamond.
  await ask("document.querySelector('.board-fit').click()");
  await sleep(600);
  await h.move(card);
  await h.down();
  await h.up();
  await until("document.querySelector('.board-task-chip')?.textContent.includes('Core')", 5, 'Core selection');
  const home = path.join(app.tmp, 'home'),
    hold = path.join(home, 'hold');
  await app.rpc('put', {
    c: 'prefs',
    id: 'agent_commands',
    patch: [
      { agent: 'claude', command: path.join(app.tmp, 'agents/claude') },
      { agent: 'fixture', command: path.join(app.tmp, 'agents/fixture-agent') },
    ],
  });
  const detected = await app.rpc('agents.detect', { agents: ['fixture', 'claude'], unchecked: false });
  assert.ok(
    detected.agents.every((a) => a.installed),
    JSON.stringify(detected)
  );
  await until(
    "!!document.querySelector('.project-composer .cap>.cap-agent[data-agent]')",
    5,
    'Installed fixture agent'
  );
  const samples = [];
  // The host's window capture includes the agent menu in WebKit's top layer.
  const win = screens(app.pid).windows.find((w) => w.width >= 1000);
  const photo = (name) =>
    run('screencapture', ['-x', '-o', '-t', 'png', '-l', String(win.number), path.join(frames, name + '.png')]);
  const inspect = `(()=>{const key=document.querySelector('${key}'),icon=key?.lastElementChild,
    r=icon?.getBoundingClientRect(); return {name:key?.innerText,arrow:icon?.querySelector('path')?.getAttribute('d'),
    width:r?.width,box:r && [r.x,r.y,r.width,r.height],viewport:innerWidth,covered:r && !key.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
    chip:document.querySelector('.board-task-chip')?.innerText,ready:!document.querySelector('.cap .mic')?.hasAttribute('data-off'),
    closing:!!document.querySelector('.agent-list[inert]')};})()`;
  const sample = async (name) => {
    const reading = await ask(inspect);
    assert.equal(reading.arrow, 'M6 3.75L10.25 8 6 12.25', name + ' ' + JSON.stringify(reading));
    assert.ok(reading.width > 0 && !reading.covered, name + ' has a visible chevron');
    await photo('composer-' + name);
    if (/^\d+$/.test(name)) {
      const reference = path.join(app.tmp, 'chevron-' + name + '.png');
      await app.snapshot('workspace', reference);
      reading.pixels = compareChevron(
        path.join(frames, 'composer-' + name + '.png'),
        reference,
        reading.box,
        reading.viewport
      );
    }
    samples.push({ state: name, ...reading });
  };
  await sample('installed-fixture');
  fs.rmSync(path.join(home, 'checking'), { force: true });
  fs.writeFileSync(hold, '');
  const pending = app.rpc('agents.detect', { agents: ['claude'], unchecked: false });
  try {
    await h.move(key);
    await h.down();
    await h.up();
    await until("!!document.querySelector('.agent-list [data-agent=claude]')", 5, 'Claude Code choice');
    // Sample the first painted frames of the fold in the web view. A snapshot
    // request through the native channel alone can arrive after a 140 ms exit.
    await ask(
      `(()=>{window.foldFrames=[];let n=0;const read=()=>{window.foldFrames.push(${inspect});if(++n<50)requestAnimationFrame(read)};document.querySelector('.agent-list [data-agent=claude]').addEventListener('click',()=>requestAnimationFrame(read),{once:true});return true})()`
    );
    await h.move('.agent-list [data-agent=claude]');
    await h.down();
    await h.up();
    await until("document.querySelector('.cap > .cap-agent')?.dataset.agent === 'claude'", 5, 'Claude selected');
    assert.ok(fs.existsSync(path.join(home, 'checking')), 'Claude is checking its fixture account');
    await sample('choice');
    const during = await ask('window.foldFrames.filter(f=>f.closing)');
    assert.ok(
      during.length && during.every((f) => f.arrow === 'M6 3.75L10.25 8 6 12.25' && !f.covered),
      'Visible chevron during menu dismissal'
    );
    samples.push({ state: 'closing', frames: during.length });
  } finally {
    fs.rmSync(hold, { force: true });
    await pending;
  }
  await h.move(key);
  await sample('hover');
  await app.rpc('put', { c: 'prefs', id: 'speech_by', patch: { server: 'http://127.0.0.1:1', model: 'fixture' } });
  await until("!!document.querySelector('.cap .mic:not([data-off])')", 4, 'Dictation ready');
  await sample('dictation-ready');
  for (const width of [720, 681, 680, 679, 480, 391, 390, 389, 360]) {
    await ask(
      `(()=>{const e=document.querySelector('.project-composer');e.style.boxSizing='content-box';e.style.width='${width}px';return true})()`
    );
    await sleep(200);
    await sample(String(width));
    await ask("document.querySelector('.cap>.cap-agent').click()");
    await until("!!document.querySelector('.agent-list .cap-weight')", 4, 'Weight key in agent menu');
    const weight = await ask(
      "(()=>{const k=document.querySelector('.agent-list .cap-weight'),r=k.getBoundingClientRect();return {width:r.width,hit:k.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()"
    );
    assert.ok(weight.width > 0 && weight.hit, 'The menu weight key receives the pointer at ' + width);
    samples.push({ state: 'weight-' + width, ...weight });
    await sleep(240);
    await photo('weight-' + width);
    await ask("document.querySelector('.cap>.cap-agent').click()");
    await sleep(200);
  }
  await ask("document.querySelector('.project-composer').style.removeProperty('width')");
  await ask("document.querySelector('.cap>.cap-agent').click()");
  await until("!!document.querySelector('.agent-list [data-agent=fixture]')", 4, 'Fixture available');
  await ask("document.querySelector('.agent-list [data-agent=fixture]').click()");
  await until("document.querySelector('.cap>.cap-agent')?.dataset.agent==='fixture'", 4, 'Task uses fixture');
  fs.writeFileSync(path.join(frames, 'composer-readings.json'), JSON.stringify(samples, null, 2));
  await h.move('.project-board');
  await sleep(250);
  const end = record('composer');
  await ask("document.querySelector('.project-board').focus()");
  await h.type('/');
  await until("document.activeElement?.id === 'capture-input'", 3, 'Slash focuses the Composer');
  await sleep(400);
  await h.type('print:Read Core');
  await until("document.querySelector('#capture-input')?.value.includes('Read Core')", 4, 'Task typed');
  await sleep(700);
  await h.move('.project-composer button[type=submit]');
  await h.down();
  await h.up();
  await until(
    "[...__ws.records.thoughts.values()].some(t=>t.text.includes('Read Core') && t.agent==='fixture')",
    8,
    'Start dispatched to fixture'
  );
  await sleep(500);
  await end();
};
