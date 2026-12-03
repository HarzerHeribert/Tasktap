// Foundry 29. Drive the same board, terminal and Composer in both browser
// engines and the isolated Mac host. DataTransfer keeps the test's clip local.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { planService } = require('./project-surface-check.cjs');
const { connectPage } = require('./rebuild-loop.cjs');
const { serve } = require('./motion-pages.cjs');
const { launch, DEBUG, root } = require('./app-driver.cjs');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function plan(folder, source) {
  const dir = path.join(folder, '.tasktap/project');
  fs.mkdirSync(path.join(dir, 'flow'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'purpose.md'), '# Purpose\n\nChoose a tea and time its steep.\n');
  fs.writeFileSync(
    path.join(dir, 'parts.md'),
    source
      ? '# Parts\n\n## Tea picker\nKey: part/tea-picker\n\nChoose a tea by name.\n\n## Timer\nKey: part/timer\n\nRing when the tea is ready.\n'
      : '# Parts\n\n## Kettle\nKey: part/kettle\n\nHeat the water.\n',
  );
  if (source) {
    fs.writeFileSync(
      path.join(dir, 'flow/tea-picker.md'),
      '# Flow\n\n## Find tea\nKey: step/find-tea\nPicture: steep.webm | The first pour.\n\nRead the tea name.\n',
    );
    const recording = Buffer.alloc(260000);
    for (let i = 0; i < recording.length; i++) recording[i] = i % 251;
    fs.writeFileSync(path.join(folder, 'steep.webm'), recording);
  }
}

// This function runs inside the actual window. Keep its helpers independent
// of Playwright so WKWebView receives the same clipboard and drag events.
function controls(tin) {
  const q = (s) => document.querySelector(s);
  const board = () => q('.project-board');
  // A pin docked under its part's card is a row there, with no card of its own.
  const node = (key) => q('[data-board-key="' + key + '"] .board-card') ?? q('[data-dock-key="' + key + '"] > .dock-entry');
  const xy = (el) => {
    const r = el.getBoundingClientRect();
    return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  };
  const empty = () => {
    const r = board().getBoundingClientRect();
    return { clientX: r.x + r.width - 18, clientY: r.y + 18 };
  };
  const pointer = (type, el, pt, extra = {}) =>
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 17,
        button: 0,
        ...pt,
        ...extra,
      }),
    );
  const drag = (type, el, dt, pt) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, ...pt });
    Object.defineProperty(e, 'dataTransfer', { value: dt });
    return el.dispatchEvent(e);
  };
  const clip = (type, dt, el = board()) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: dt });
    return el.dispatchEvent(e);
  };
  const key = (key, el = board(), shiftKey = false) => {
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, metaKey: true, bubbles: true, cancelable: true }));
  };
  const pick = (id, shiftKey = false) => {
    const el = node(id),
      place = xy(el);
    pointer('pointerdown', el, place, { shiftKey });
    pointer('pointerup', el, place, { shiftKey });
  };
  const files = (...names) => {
    const data = new DataTransfer();
    const leaf =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#dedac8"/><path d="M45 65Q52 18 122 15Q114 64 45 65Z" fill="#476345"/><path d="M39 72L103 29" stroke="#83936b" stroke-width="3"/></svg>';
    names.forEach((name) =>
      data.items.add(new File([name === 'Tin.svg' ? tin : leaf], name, { type: 'image/svg+xml' })),
    );
    return data;
  };
  const words = (text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    return data;
  };
  const over = (data, id) => drag('dragover', id ? node(id) : board(), data, id ? xy(node(id)) : empty());
  const drop = (data, id) => drag('drop', id ? node(id) : board(), data, id ? xy(node(id)) : empty());
  function start(id) {
    const el = node(id),
      data = new DataTransfer();
    pointer('pointerdown', el, xy(el));
    drag('dragstart', el, data, xy(el));
    return data;
  }
  const end = (id, dt) => drag('dragend', node(id), dt, xy(node(id)));
  // UI rules 9 and 10: drop a card 48 by 32 pixels away, by pointer or by a native drag, and note its
  // place in every frame from the release on. The check reads the frames once the save has landed.
  const watch = (id, native) => {
    const el = node(id),
      from = el.closest('[data-board-key]').getBoundingClientRect(),
      p = xy(el),
      to = { clientX: p.clientX + 48, clientY: p.clientY + 32 };
    const run = { frames: [], start: [from.x, from.y], done: false };
    window.__drop = run;
    const t0 = performance.now();
    const tick = () => {
      const r = node(id).closest('[data-board-key]').getBoundingClientRect();
      run.frames.push([r.x, r.y]);
      if (performance.now() - t0 < 1400) requestAnimationFrame(tick);
      else run.done = true;
    };
    requestAnimationFrame(tick);
    if (native) {
      const data = start(id);
      drag('dragover', board(), data, to);
      drag('drop', board(), data, to);
      drag('dragend', el, data, to);
    } else {
      pointer('pointerdown', el, p);
      for (let i = 1; i <= 6; i++)
        pointer('pointermove', board(), { clientX: p.clientX + 8 * i, clientY: p.clientY + (32 * i) / 6 });
      pointer('pointerup', board(), to);
    }
    return true;
  };
  window.hand = {
    watch,
    q,
    node,
    board,
    xy,
    empty,
    pointer,
    drag,
    clip,
    key,
    pick,
    files,
    words,
    over,
    drop,
    start,
    end,
  };
  return true;
}

async function story(ask, rpc, folder, other, exe, record, browserPage) {
  const check = async (expr, label = expr) => {
    for (let i = 0; i < 125; i++) {
      if (await ask('Boolean(' + expr + ')')) return;
      await wait(80);
    }
    const reason = await ask("document.querySelector('.board-transfer,.board-feedback')?.textContent");
    throw Error(label + ' (' + reason + ')');
  };
  await check('window.__ws?.ui.ready');
  const first = await ask('__ws.uuid7()'),
    second = await ask('__ws.uuid7()');
  await rpc('project.add', { id: first, folder });
  await rpc('project.add', { id: second, folder: other });
  const show = async (id, part) => {
    await ask('(__ws.show(' + JSON.stringify(id) + '),true)');
    await check('document.querySelector(\'[data-part="' + part + '"]\')');
  };
  await show(first, 'part/tea-picker');
  await ask(
    '(' +
      controls.toString() +
      ')(' +
      JSON.stringify(fs.readFileSync(path.join(root, 'scripts/fixtures/tea-tin.svg'), 'utf8')) +
      ')',
  );
  // UI rules 9 and 10: a dropped card stays at the drop point while the board saves. No frame from
  // the release on shows it back at its start; the last one shows it where it was put, and saved there.
  const placed = async (key) => (await rpc('plan.read', { project_id: first })).board.find((i) => i.key === key);
  const starts = [];
  for (const [key, native] of [['purpose', false], ['part/tea-picker', true]]) {
    const before = await placed(key);
    starts.push(before);
    await ask('hand.watch(' + JSON.stringify(key) + ',' + native + ')');
    await check('window.__drop.done', key + ' drop frames');
    const run = await ask('window.__drop');
    const near = ([x, y], dx, dy) => Math.abs(x - run.start[0] - dx) < 3 && Math.abs(y - run.start[1] - dy) < 3;
    const back = run.frames.findIndex((f) => near(f, 0, 0));
    assert.ok(run.frames.length > 20, key + ' was sampled in ' + run.frames.length + ' frames');
    assert.equal(back, -1, key + ' was back at its start in frame ' + back + ' of ' + run.frames.length);
    assert.ok(near(run.frames.at(-1), 48, 32), key + ' rests at the drop point: ' + run.frames.at(-1));
    const after = await placed(key);
    assert.ok(after.x > before.x && after.y > before.y, key + ' was saved at its new place');
  }
  for (const start of starts.reverse()) {
    await ask("hand.key('z')");
    for (let i = 0; i < 60 && (await placed(start.key)).x !== start.x; i++) await wait(80);
    assert.deepEqual([(await placed(start.key)).x, (await placed(start.key)).y], [start.x, start.y], 'Undo takes ' + start.key + ' back');
  }
  // The installed core used to send this OS diagnosis as the entire failure.
  // Feed that one reply through the browser bridge, then retry on the real core.
  if (browserPage) {
    await browserPage.evaluate(() => {
      const send = window.windowWire;
      window.windowWire = bytes => {
        const view = new DataView(Uint8Array.from(bytes).buffer);
        for (let at = 0; at < bytes.length;) {
          const end = at + 4 + view.getUint32(at, true);
          if (bytes[at + 4] === 0) {
            const call = JSON.parse(new TextDecoder().decode(new Uint8Array(view.buffer, at + 5, end - at - 5)));
            if (call.name === 'plan.board_write') {
              window.windowWire = send;
              const rest = bytes.slice(0, at).concat(bytes.slice(end));
              const data = new TextEncoder().encode(JSON.stringify({ t: 'reply', id: call.id,
                err: {code: 'failed', message: 'Cannot read the plan: Too many open files (os error 24)'} }));
              const reply = new Uint8Array(5 + data.length);
              new DataView(reply.buffer).setUint32(0, data.length + 1, true);
              reply.set(data, 5);
              window.deliver(Array.from(reply));
              if (rest.length) return send(rest);
              return;
            }
          }
          at = end;
        }
        return send(bytes);
      };
    });
    await ask("hand.watch('purpose',false)");
    await check("hand.q('.board-refusal [data-sign=refused]')?.textContent.includes('Tasktap could not save the board change. Try again.')");
    const details = browserPage.locator('.board-refusal details');
    assert.equal(await details.getAttribute('open'), null);
    await details.locator('summary').click();
    assert.match(await details.innerText(), /Too many open files \(os error 24\)/);
    assert.doesNotMatch(await browserPage.locator('.board-refusal [data-sign=refused]').innerText(), /Error:|os error/);
  }
  // y-board, sections 1 and 5: a move the core refuses takes the card back and shows the reason at the card, in
  // plain words without "Error:"; another failed action is one line over the board's lower edge; both leave when
  // the next action works. The board's folder is made read-only for the refusal, so the core truly fails.
  const boardDir = path.join(folder, '.tasktap/project/board');
  const mode = fs.statSync(boardDir).mode & 0o777;
  const held = await placed('part/tea-picker');
  fs.chmodSync(boardDir, 0o555);
  try {
    await ask('hand.watch("part/tea-picker", false)');
    await check('window.__drop.done', 'refused drop frames');
    await check("document.querySelector('[data-board-key=\"part/tea-picker\"] .board-refusal')", 'the reason stands at the refused card');
    const refused = await ask("[document.querySelector('.board-refusal [role=alert]').textContent, document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').dataset.refused]");
    assert.ok(refused[0] === 'Tasktap could not save the board change. Try again.' && refused[1] === 'true', 'A refused move says why at the card, without "Error:": ' + refused);
    const run = await ask('window.__drop');
    assert.ok(Math.abs(run.frames.at(-1)[0] - run.start[0]) < 3 && Math.abs(run.frames.at(-1)[1] - run.start[1]) < 3, 'The refused card went back to its place');
    assert.deepEqual([(await placed('part/tea-picker')).x, (await placed('part/tea-picker')).y], [held.x, held.y], 'Nothing was saved');
    assert.equal(await ask("document.querySelectorAll('.board-command-row,.board-actions').length"), 0, 'No standing row under the board');
    // Another action fails: its reason is one line over the board's lower edge.
    await ask("(document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').focus(), document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})), true)");
    await check("document.querySelector('.board-foot .board-failure')", 'a failed nudge says why over the board');
    const line = await ask("(()=>{const f=document.querySelector('.board-failure'),b=document.querySelector('.project-board').getBoundingClientRect(),r=f.getBoundingClientRect();return [f.querySelector('[role=alert]').textContent,r.bottom<=b.bottom+0.5&&r.bottom>=b.bottom-48,getComputedStyle(f).whiteSpace]})()");
    assert.ok(line[0] === 'Tasktap could not save the board change. Try again.' && line[1] && line[2] === 'nowrap', 'One line over the lower edge, without "Error:": ' + line);
    assert.equal(await ask("!!document.querySelector('.board-refusal')"), false, 'Only the current failure is shown');
    await ask("document.querySelector('.board-failure summary').click()");
    await check("document.querySelector('.board-failure details[open]')?.innerText.includes('os error')", 'The failed save keeps its system diagnosis');
  } finally {
    fs.chmodSync(boardDir, mode);
  }
  await ask('hand.watch("part/tea-picker", false)');
  await check('window.__drop.done', 'drop after the refusal');
  await check("!document.querySelector('.board-refusal') && !document.querySelector('.board-failure')", 'the reasons leave once the next action works');
  await ask("hand.key('z')");
  for (let i = 0; i < 60 && (await placed('part/tea-picker')).x !== held.x; i++) await wait(80);
  assert.deepEqual([(await placed('part/tea-picker')).x, (await placed('part/tea-picker')).y], [held.x, held.y], 'Undo takes the card back after the refusal');
  await ask("hand.pointer('pointermove',hand.board(),hand.empty())");
  await ask("hand.clip('paste',hand.words('Steep for three minutes.'))");
  await check("hand.q('.board-thing.note .entry-sentence')?.textContent === 'Steep for three minutes.'");
  const displacement = await ask(
    "(()=>{const r=hand.q('.board-thing.note').getBoundingClientRect(), p=hand.empty();return Math.hypot(r.x-p.clientX,r.y-p.clientY)})()",
  );
  assert.ok(displacement <= 2, 'The pasted note starts at the pointer');
  await ask("hand.clip('paste',hand.words('https://example.org/tea'))");
  await check("hand.q('.board-thing.note .entry-sentence a')?.href === 'https://example.org/tea'");
  await ask("hand.key('z')");
  await check("!hand.q('.board-thing.note .entry-sentence a')");
  const pins = (n) => "document.querySelectorAll('.board-thing.picture').length === " + n;
  // “Board order”, D2: what is pinned at a part is a row docked under its card; rows without room fold into the count.
  const docked = (part, n) => `(()=>{const d=document.querySelector('[data-board-key="${part}"] > .board-dock'),more=d?.querySelector('.dock-more');
    return (d ? d.querySelectorAll('.dock-row').length : 0) + (more ? parseInt(more.getAttribute('aria-label')) : 0)})() === ${n}`;
  await ask("hand.clip('paste',hand.files('First.svg','Second.svg'))");
  await check(pins(2));
  const positions = await ask(
    "[...document.querySelectorAll('.board-thing.picture')].map(i=>[i.offsetLeft,i.offsetTop])",
  );
  assert.equal(positions[0][1], positions[1][1]);
  assert.equal(Math.abs(positions[0][0] - positions[1][0]), 240);
  await ask("hand.key('z')");
  await check(pins(0));
  await ask("hand.key('z',hand.board(),true)");
  await check(pins(2), 'Redo restores both files together');
  await ask("hand.key('z')");
  await check(pins(0));
  if (browserPage && !process.argv.includes('--webkit')) {
    await browserPage.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    // A sound picture: Chromium's clipboard refuses one whose chunk check fails, which a page still draws.
    await ask(`(() => { const data=new DataTransfer(); const bytes=Uint8Array.from(atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
      data.items.add(new File([bytes],'Tea.png',{type:'image/png'})); hand.clip('paste',data); return true; })()`);
    await check("hand.q('.picture img')?.complete && hand.q('.picture img').naturalWidth === 1");
    const png = browserPage.locator('.board-thing.picture .board-card');
    await png.focus();
    await browserPage.keyboard.press('Meta+c');
    // Read again until the copy is there: `waitForFunction` takes the Promise of an async predicate as true at once.
    for (
      let tries = 0;
      !(await browserPage.evaluate(async () => {
        const entries = await navigator.clipboard.read();
        return entries.some((i) => i.types.includes('image/png') && i.types.includes('text/plain'));
      }));
      tries++
    ) {
      assert.ok(tries < 50, 'The copied picture and its name reach the clipboard within 4 s');
      await wait(80);
    }
    assert.equal(await browserPage.evaluate(() => navigator.clipboard.readText()), 'Tea');
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+v');
    await check(pins(2));
    await ask("hand.key('z')");
    await check(pins(1));
    await ask("hand.key('z')");
    await check(pins(0));
  }
  // The browser itself can refuse a file before a single byte reaches the core.
  await ask(`(() => {
    const file = new File(['file'], 'Leaf.svg', {type:'image/svg+xml'});
    const slice = Blob.prototype.slice;
    Blob.prototype.slice = function (...args) {
      const part = slice.apply(this,args);
      part.arrayBuffer = () => Promise.reject(new DOMException('Device read failed', 'NotReadableError'));
      return part;
    };
    window.restoreFileRead = () => { Blob.prototype.slice = slice; };
    const data = new DataTransfer();
    data.items.add(file);
    hand.drop(data);
    return true;
  })()`);
  try {
    await check("hand.q('.board-transfer [role=alert]')?.textContent === 'Tasktap could not save the board change. Try again.'");
    await ask("hand.q('.board-transfer summary').click()");
    await check("hand.q('.board-transfer details[open]')?.innerText.includes('Device read failed')");
  } finally { await ask("window.restoreFileRead()"); }
  await ask("hand.over(hand.files('Leaf.svg'),'part/tea-picker')");
  await check("hand.q('[data-attach-target]')?.dataset.boardKey === 'part/tea-picker'");
  await record('drag over part');
  await ask("hand.drop(hand.files('Leaf.svg','Tin.svg'),'part/tea-picker')");
  await check(pins(0));
  await check(docked('part/tea-picker', 2));
  await check("!!document.querySelector('[data-board-key=\"part/tea-picker\"] > .board-dock .dock-entry > .face-art img')");
  if (process.argv.includes('--shots')) {
    await ask("hand.pointer('pointermove', hand.board(),{clientX:220,clientY:670})");
    await ask("hand.clip('paste',hand.words('https://example.org/tea'))");
    await check("!!hand.q('.board-thing.note .entry-sentence a')");
    await ask("hand.q('.board-fit').click()");
    await record('board paste and drop');
    await ask("hand.key('z')");
    await check("!hand.q('.board-thing.note .entry-sentence a')");
  }
  await ask("hand.drop(hand.files('Unusable.zip'))");
  await check("hand.q('[data-sign=refused]')?.textContent.includes('Unusable.zip')");
  await record('refused file');
  await ask(`(() => {
    const data = new DataTransfer(), size=96*1024*3, slice=Blob.prototype.slice;
    Blob.prototype.slice=function(start,...args) {
      const piece=slice.call(this,start,...args);
      if(this.size===size && start===96*1024) {
        const read=piece.arrayBuffer.bind(piece);
        piece.arrayBuffer=() => new Promise(resolve => {window.resumeBoardRead=() => resolve(read());});
      }
      return piece;
    };
    window.restoreSlice=()=>{Blob.prototype.slice=slice;window.resumeBoardRead();};
    data.items.add(new File([new Uint8Array(size)],'Steep.mp4'));
    hand.drop(data);
    return !hand.q('.board-transfer progress,[data-sign=loading]');
  })()`).then((quiet) => assert.ok(quiet));
  await check("window.resumeBoardRead && hand.q('.board-transfer [data-sign=loading]')");
  await check(
    "hand.q('.board-transfer progress')?.value === 96*1024 && hand.q('.board-transfer .v')?.textContent.includes('left')",
  );
  await ask("(hand.q('.board-transfer button').click(),window.restoreSlice(),true)");
  await check("!hand.q('.board-transfer')");
  await check(pins(0));
  await check(docked('part/tea-picker', 2));
  const read = async (id) => rpc('plan.read', { project_id: id });
  const originalPartOrder = () =>
    fs.readFileSync(path.join(folder, '.tasktap/project/parts.md'), 'utf8').match(/^Key: .*$/gm);
  const originalOrder = originalPartOrder();
  const before = await read(first);
  const pic = before.board.find((i) => i.pin?.body.kind === 'picture');
  const note = before.board.find((i) => i.pin?.body.words === 'Steep for three minutes.').key;
  const line = {
    key: 'pin/tea-connection',
    x: 0,
    y: 0,
    part: null,
    pin: {
      says: 'shows',
      agent: null,
      body: { kind: 'line', from: 'part/tea-picker', to: pic.key, relation: 'refers-to' },
    },
  };
  const drawing = {
    key: 'pin/tea-sketch',
    x: pic.x + 480,
    y: pic.y,
    part: 'part/tea-picker',
    pin: {
      says: 'Tea leaf',
      agent: null,
      body: {
        kind: 'drawing',
        width: 80,
        pad: {
          drawing: await ask('__ws.uuid7()'),
          part: 'part/tea-picker',
          caption: 'Tea leaf',
          names: [],
          colors: [],
          version: 1,
          strokes: [
            {
              color: 0,
              points: [
                [0, 0],
                [630, 380],
              ],
            },
          ],
          labels: [],
        },
      },
    },
  };
  await rpc('plan.board_write', { project_id: first, if_rev: before.rev, put: [drawing, line], remove: [] });
  await check("hand.node('pin/tea-sketch')");
  await ask("hand.q('.board-fit').click()");
  await ask("hand.pick('part/tea-picker')");
  await ask('hand.pick(' + JSON.stringify(note) + ',true)');
  await record('group');
  await ask("hand.key('d',hand.node('part/tea-picker'))");
  await check("hand.node('part/tea-picker-2')", 'Duplicate the selected part');
  await record('duplicate');
  let page = await read(first);
  function verifyCopy(page, key) {
    assert.ok(
      page.items.some((i) => i.element.body.part === key && i.element.text === 'Read the tea name.'),
    );
    const children = page.board.filter((i) => i.part === key);
    assert.equal(children.filter((i) => i.pin.body.kind === 'picture').length, 2);
    assert.equal(
      children.filter((i) => i.pin.body.kind === 'drawing' && i.pin.body.pad.part === key).length,
      1,
    );
    assert.ok(
      page.board.some((i) => i.pin?.body.from === key && children.some((c) => i.pin.body.to === c.key)),
    );
  }
  verifyCopy(page, 'part/tea-picker-2');
  assert.equal(page.board.filter((i) => i.pin?.body.words === 'Steep for three minutes.').length, 2);
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await ask("hand.key('z',hand.board(),true)");
  await check("hand.node('part/tea-picker-2')");
  verifyCopy(await read(first),'part/tea-picker-2');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await ask("hand.pick('part/tea-picker')");
  await ask('hand.pick(' + JSON.stringify(note) + ',true)');
  await ask("hand.clip('copy',window.plainClip=new DataTransfer())");
  assert.match(await ask("plainClip.getData('text/plain')"), /Choose a tea by name/);
  await check("hand.node('part/tea-picker')");
  const systemClipboard = browserPage && !process.argv.includes('--webkit');
  if (systemClipboard) {
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+x');
  } else await ask("hand.clip('cut',window.boardClip=new DataTransfer())");
  await check("!hand.node('part/tea-picker')");
  assert.match(
    systemClipboard
      ? await browserPage.evaluate(() => navigator.clipboard.readText())
      : await ask("boardClip.getData('text/plain')"),
    /Tea picker[\s\S]*Read the tea name/,
  );
  await record('cut');
  await show(second, 'part/kettle');
  await record('destination');
  if (systemClipboard) {
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+v');
  } else await ask("hand.clip('paste',boardClip)");
  await check("hand.node('part/tea-picker')", 'Paste into the other project');
  page = await read(second);
  verifyCopy(page, 'part/tea-picker');
  assert.ok(page.board.some((i) => i.pin?.body.words === 'Steep for three minutes.' && !i.part));
  const copiedFile = page.items.find((i) => i.element.body.part === 'part/tea-picker').element.pictures[0]
    .file;
  assert.deepEqual(
    fs.readFileSync(path.join(other, copiedFile)),
    fs.readFileSync(path.join(folder, 'steep.webm')),
  );
  for (const i of page.board.filter((i) => i.pin?.body.kind === 'picture')) {
    const original = before.board.find((p) => p.pin?.says === i.pin.says);
    assert.deepEqual(
      fs.readFileSync(path.join(other, i.pin.body.file)),
      fs.readFileSync(path.join(folder, original.pin.body.file)),
    );
  }
  await ask("hand.q('.board-fit').click()");
  await record('paste');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker')");
  await show(first, 'part/timer');
  await ask("hand.key('z')");
  await check("hand.node('part/tea-picker')", 'Undo the cut in the original project');
  verifyCopy(await read(first), 'part/tea-picker');
  assert.deepEqual(originalPartOrder(), originalOrder);
  await ask("hand.key('z',hand.board(),true)");
  await check("!hand.node('part/tea-picker')", 'Redo cuts the same group');
  await ask("hand.key('z')");
  await check("hand.node('part/tea-picker')");
  assert.deepEqual(originalPartOrder(),originalOrder);
  await ask("hand.q('.board-fit').click()");
  await ask(`(() => { const el=hand.node('part/tea-picker'), a=hand.xy(el), b={clientX:a.clientX+55,clientY:a.clientY+28};
    hand.pointer('pointerdown',el,a,{altKey:true}); hand.pointer('pointermove',el,b,{altKey:true}); hand.pointer('pointerup',el,b,{altKey:true}); return true })()`);
  await check("hand.node('part/tea-picker-2')", 'Option-drag');
  await record('Option drag');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await record('speaker');
  const thought = await ask('__ws.uuid7()');
  fs.writeFileSync(
    path.join(folder, 'tea.steps'),
    'event:ready\nevent:turn_started\nprint:Sencha needs cool water.\nevent:turn_finished:Sencha needs cool water.\nwait:\nread:part/tea-picker\nwait:\n',
  );
  await rpc('agents.detect', { agents: ['fixture'], unchecked: false });
  await rpc('thought.capture', {
    id: thought,
    project_id: first,
    agent: 'fixture',
    text: 'script:tea.steps',
    source: 'typed',
    strokes: [],
  });
  await check(
    '[...__ws.records.sessions.values()].some(s=>s.thought_id===' +
      JSON.stringify(thought) +
      ' && s.terminal_id)',
    'Fixture agent started',
  );
  const terminal = await ask(
    '[...__ws.records.sessions.values()].find(s=>s.thought_id===' +
      JSON.stringify(thought) +
      ').terminal_id',
  );
  const layout = await ask(
    '(()=>{const l=__ws.layout(' +
      JSON.stringify(first) +
      ');return __ws.L.split(l,__ws.L.paneOf(l,"project").id,"x",' +
      JSON.stringify(terminal) +
      ')})()',
  );
  await wait(400);
  await rpc('put', { c: 'layouts', id: first, patch: { tree: layout } });
  await check(
    "!!document.querySelector('.xterm') && !!hand.board()",
    'Terminal and project board in separate panes',
  );
  await ask('window.teaTerm=__ws.engines.get(' + JSON.stringify(terminal) + '),true');
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).includes('Sencha needs cool water.')",
  );
  await ask(`(() => { const term=teaTerm.term, b=term.buffer.active, text='Sencha needs cool water.';
    const y=Array.from({length:b.length},(_,i)=>b.getLine(i)?.translateToString(true)).indexOf(text);
    term.select(0,y,text.length); window.answerDrag=new DataTransfer();
    const source=teaTerm.element.querySelector('.term-view');
    hand.drag('dragstart',source,answerDrag,hand.xy(source)); return true; })()`);
  await ask("hand.q('.board-fit').click()");
  await record('terminal selection');
  if (browserPage) {
    const start = await ask(`(()=>{const t=teaTerm.term,p=t.getSelectionPosition().start,
      r=teaTerm.element.querySelector('.xterm-screen').getBoundingClientRect();
      return {x:r.x+(p.x+1.5)*r.width/t.cols,y:r.y+(p.y-t.buffer.active.viewportY+.5)*r.height/t.rows}})()`);
    const end = await ask("hand.xy(hand.node('part/tea-picker'))");
    await browserPage.mouse.move(start.x, start.y);
    await browserPage.mouse.down();
    await browserPage.mouse.move(start.x + 8, start.y, { steps: 4 });
    await browserPage.mouse.move(end.clientX, end.clientY, { steps: 16 });
    await browserPage.mouse.move(end.clientX + 1, end.clientY);
    await check("hand.q('[data-attach-target]')");
    await browserPage.mouse.up();
  } else {
    await ask("hand.over(answerDrag,'part/tea-picker')");
    await record('attachment');
    await check("hand.q('[data-attach-target]')");
    await ask("hand.drop(answerDrag,'part/tea-picker')");
  }
  await check(
    "[...document.querySelectorAll('.dock-row')].some(i=>i.dataset.ownedBy==='part/tea-picker' && i.textContent.includes('Sencha needs cool water.') && i.querySelector('.author-mark'))",
  );
  const quote = (await read(first)).board.find((i) => i.pin?.body.words === 'Sencha needs cool water.');
  assert.ok(quote.pin.agent && quote.pin.placed_by_person);
  for (const at of [quote.key, 'part/tea-picker']) {
    const words = execFileSync(exe, ['project', 'read', '--at', at], {
      cwd: folder,
      env: { HOME: path.dirname(folder), PATH: process.env.PATH },
      encoding: 'utf8',
    });
    assert.ok(
      words.includes(quote.key) &&
        words.includes('Sencha needs cool water.') &&
        words.includes('From ' + quote.pin.agent),
    );
  }
  await record('speaker on the note');
  const sessionId = await ask(
    '[...__ws.records.sessions.values()].find(s=>s.thought_id===' + JSON.stringify(thought) + ').id',
  );
  await ask('(__ws.open({kind:"session",id:' + JSON.stringify(sessionId) + '}),true)');
  await check("hand.q('.tn-r[draggable=true]')");
  const displayed = await ask("hand.q('.tn-r[draggable=true]').textContent");
  await ask(
    "(()=>{const source=hand.q('.tn-r[draggable=true]');window.resultDrag=new DataTransfer();hand.drag('dragstart',source,resultDrag,hand.xy(source));return true})()",
  );
  await check("hand.q('.popup-layer[data-dragging-answer]')");
  await ask('hand.drop(resultDrag)');
  await ask('(__ws.dismiss(),true)');
  await check(
    "[...document.querySelectorAll('.board-thing.note')].some(i=>!i.dataset.ownedBy && i.textContent.includes(" +
      JSON.stringify(displayed) +
      ") && i.querySelector('.author-mark, .craft-facts > .entry-by'))",
  );
  await ask("hand.key('z')");
  await check("[...document.querySelectorAll('.board-thing.note, .dock-row')].filter(i=>i.querySelector('.author-mark, .craft-facts > .entry-by') && (i.textContent.includes('Sencha needs cool water.') || i.textContent.includes("+JSON.stringify(displayed)+"))).length===1");
  await record('reference');
  await ask(
    "(()=>{const f=hand.q('.capture textarea');f.focus();document.execCommand('insertText',false,'Review');return true})()",
  );
  for (const item of ['part/tea-picker', pic.key, quote.key]) {
    await ask("hand.q('.board-fit').click()");
    if (browserPage) {
      await browserPage
        .locator('[data-board-key="' + item + '"] .board-card, [data-dock-key="' + item + '"] > .dock-entry')
        .dragTo(browserPage.locator('.capture textarea'));
    } else {
      await ask('window.reference=hand.start(' + JSON.stringify(item) + '),true');
      await ask("hand.drag('drop',hand.q('.capture'),reference,hand.xy(hand.q('.capture')))");
      await ask('hand.end(' + JSON.stringify(item) + ',reference)');
    }
    await check(
      "hand.q('.capture textarea').value.includes(" +
        JSON.stringify('tasktap project read --at ' + item) +
        ')',
    );
  }
  await check(
    "!hand.q('.capture textarea[data-board-context]') && hand.q('.capture textarea').value.startsWith('Review ')",
  );
  await record('Composer references');
  if (browserPage) {
    await browserPage
      .locator('[data-part="part/tea-picker"]')
      .dragTo(browserPage.locator('.term-view:visible'));
  } else {
    await ask("window.reference=hand.start('part/tea-picker'),true");
    await ask("hand.drag('drop',teaTerm.element,reference,hand.xy(teaTerm.element))");
    await ask("hand.end('part/tea-picker',reference)");
  }
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).join('').includes('tasktap project read --at part/tea-picker')",
  );
  await record('terminal reference');
  // The drop leaves Return to the person. Release the fixture's wait and let
  // the agent read this project's real pins using its own session credentials.
  await ask('(()=>{teaTerm.write(new Uint8Array([13]));return true})()');
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).join('').includes('From fixture')",
  );
  const count = (await read(first)).board.length;
  for (const target of ['.capture textarea', '.xterm-helper-textarea']) {
    assert.ok(
      (await ask(
        "hand.clip('paste',hand.words('Ordinary field text'),hand.q(" + JSON.stringify(target) + '))',
      )) || target.includes('xterm'),
    );
    await ask("hand.clip('copy',new DataTransfer(),hand.q(" + JSON.stringify(target) + '))');
  }
  assert.equal((await read(first)).board.length, count);
  const history=[];
  // The Mac debug channel matches one reply at a time by command name.
  for(const project_id of [first,second]) history.push(...(await rpc('plan.record',{project_id})).lines);
  for (const verb of ['pasted','dropped','cut','duplicated','undid','redid'])
    assert(history.some(line=>line.action===verb),'Record includes '+verb);
  assert(history.some(line=>line.thing.includes('(from fixture)')),'The note records the fixture speaker');
  return { first, second };
}

async function main() {
  const native = process.argv.includes('--native');
  const name = native ? 'mac' : process.argv.includes('--webkit') ? 'webkit' : 'chromium';
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'hands-' + name + '-'));
  const exe = process.env.TASKTAP_TEST_CORE || path.resolve(process.env.CARGO_TARGET_DIR || path.join(root, 'core/target'), 'debug/tasktap');
  const dest = path.join(root, 'output/rebuild/motion');
  let core,
    app,
    server,
    browser,
    page,
    recording = [];
  try {
    let ask,
      rpc,
      folder = path.join(tmp, 'Tea card');
    const other = path.join(tmp, 'Tea shop');
    if (native) {
      app = await launch({
        exe: DEBUG,
        fixture: true,
        prefs: { setup_hidden: true },
        width: 1280,
        height: 800,
      });
      app.send('show');
      folder = app.project;
      ask = (expr) => app.ask('workspace', expr, undefined, 15000);
      rpc = async (name, args) => {
        const from = app.events.length;
        app.send('call ' + name + ' ' + JSON.stringify(args));
        for (let n = 0; n < 150; n++) {
          const event = app.events.slice(from).find((e) => e.event === 'reply' && e.name === name);
          if (event) {
            if (!event.outcome || event.outcome.err) throw Error(JSON.stringify(event));
            return event.outcome.ok;
          }
          await wait(50);
        }
        throw Error('No reply to ' + name);
      };
    } else {
      const bin = path.join(tmp, 'bin');
      fs.mkdirSync(bin);
      fs.symlinkSync(exe, path.join(bin, 'fixture-agent'));
      core = await planService(tmp, bin, process.env, process.env.TASKTAP_TEST_CORE);
      server = await serve(path.join(root, 'ui/dist'));
      browser = await require('./check-browser.cjs').launch();
      page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      page.on('pageerror', (e) => console.error(e));
      await core.rpc('put', { c: 'prefs', id: 'setup_hidden', patch: true });
      await connectPage(page, core, server.url);
      ask = (expr) => page.evaluate(expr);
      rpc = core.rpc;
    }
    plan(folder, true);
    plan(other, false);
    if (native) await wait(350);
    const take = async (label) => {
      if (!process.argv.includes('--record')) return;
      const file = path.join(tmp, String(recording.length).padStart(4, '0') + '.png');
      if (app) await app.snapshot('workspace', file);
      else await page.screenshot({ path: file });
      recording.push({ file, label, time: Date.now() });
    };
    let frame,
      done = false;
    const record = async (label) => {
      if (page && process.argv.includes('--shots') && ['drag over part','refused file','board paste and drop'].includes(label)) {
        const dir=path.join(root,'output/rebuild/join-4');
        fs.mkdirSync(dir,{recursive:true});
        await page.screenshot({path:path.join(dir,label.replaceAll(' ','-')+'.png')});
      }
      if (!process.argv.includes('--record')) return;
      if (!frame)
        frame = (async () => {
          while (!done) {
            await take(label);
            await wait(180);
          }
        })();
      frame.catch(() => {});
      await wait(950);
    };
    try {
      const ids = await story(ask, rpc, folder, other, exe, record, page);
      assert.ok(ids.first !== ids.second);
      await wait(500);
    } finally {
      done = true;
      if (frame) await frame;
    }
    if (recording.length) {
      const list =
        recording
          .map(
            (f, i) =>
              "file '" +
              f.file +
              "'\nduration " +
              Math.max(0.1, ((recording[i + 1]?.time ?? Date.now()) - f.time) / 1000),
          )
          .join('\n') +
        "\nfile '" +
        recording.at(-1).file +
        "'\n";
      const frames = path.join(tmp, 'frames.txt');
      fs.writeFileSync(frames, list);
      fs.mkdirSync(dest, { recursive: true });
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        frames,
        '-vf',
        'scale=1280:-2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        path.join(dest, 'board-hands-' + name + '.mp4'),
      ]);
    }
    console.log(
      name +
        ': text, URLs, file groups, refusal, copy/cut across projects, duplicate, Option-drag, undo, attributed selection, CLI reads and reference drops passed.',
    );
  } finally {
    await browser?.close();
    await server?.close();
    await core?.close();
    await app?.quit();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
