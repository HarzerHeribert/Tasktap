// Human input shared by the browser check and the WKWebView recording.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function boardStory(ask, until, part, native, capture, state) {
  const evalPage = (fn, ...args) => ask('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')');
  const readBox = async (selector) =>
    evalPage((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw Error('Nothing on the board matches ' + sel);
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, selector);
  const pointer = async (type, x, y, shift = false) =>
    evalPage(
      (type, x, y, shift) => {
        const el = document.elementFromPoint(x, y);
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 88,
            pointerType: 'mouse',
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            bubbles: true,
            clientX: x,
            clientY: y,
            shiftKey: shift,
          }),
        );
      },
      type,
      x,
      y,
      shift,
    );
  const click = (sel) => evalPage((sel) => document.querySelector(sel).click(), sel);
  const p = '[data-part="' + part + '"]',
    start = await readBox(p);
  await pointer('pointerdown', start.x, start.y);
  await pointer('pointermove', start.x - 24, start.y + 25);
  await pointer('pointerup', start.x - 24, start.y + 25);
  await pause(550);
  const card = await readBox(p);
  assert.ok(Math.abs(start.x - card.x) > 3, 'Part moved');
  const port = await evalPage(() => {
    const r = document.querySelector('.project-board').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const picture = await evalPage(
    (part, port) => {
      const r = document.querySelector(part).getBoundingClientRect(),
        z = +document.querySelector('.board-plane').dataset.zoom;
      const width = 216 * z,
        height = 148 * z,
        margin = 12;
      const occupied = [...document.querySelectorAll('.board-card')].map((n) => n.getBoundingClientRect());
      let best = null,
        score = Infinity;
      for (let y = port.y + 48; y + height < port.y + port.h - margin; y += 12)
        for (let x = port.x + margin; x + width < port.x + port.w - margin; x += 12) {
          if (
            occupied.some(
              (o) =>
                x < o.right + margin &&
                x + width > o.left - margin &&
                y < o.bottom + margin &&
                y + height > o.top - margin,
            )
          )
            continue;
          const distance = Math.hypot(x + width / 2 - r.right, y + height / 2 - r.top);
          if (distance < score) {
            score = distance;
            best = { x, y };
          }
        }
      return best ?? { x: r.right + margin, y: r.top };
    },
    p,
    port,
  );
  await pointer('pointermove', picture.x, picture.y);
  await evalPage(
    (source) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([source], 'Sencha tin.svg', { type: 'image/svg+xml' }));
      const paste = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(paste, 'clipboardData', { value: transfer });
      document.querySelector('.project-board').dispatchEvent(paste);
    },
    fs.readFileSync(path.join(__dirname, 'fixtures/tea-tin.svg'), 'utf8'),
  );
  await until('!!document.querySelector(".board-thing.picture img")', 10, 'Pasted tea tin');
  await pause(600);
  await pointer('pointerdown', card.x, card.y);
  await pointer('pointerup', card.x, card.y);
  await click('[data-tool=note]');
  await pointer('pointerdown',card.x,card.y);
  await pointer('pointerup',card.x,card.y);
  await until('!!document.querySelector(".board-writing")', 6, 'Note');
  await evalPage(() => {
    const n = document.querySelector('.board-writing');
    n.value = 'Keep the steep time visible beside the tea name.';
    n.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await pause(650);
  await evalPage(() =>
    document
      .querySelector('.board-writing')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
  );
  // The saved note belongs to its part until the person moves it onto the project board.
  const link = p + ' .count-link[data-kind=note]';
  await until('document.querySelector(' + JSON.stringify(link) + ')?.innerText.includes("1")', 6, 'Saved note');
  await click(link);
  const entry = '.board-worktable[data-scope] .canvas-board.selected';
  await until('document.querySelector(' + JSON.stringify(entry) + ')?.textContent.includes("Keep the steep time visible beside the tea name.")', 6, 'Selected note');
  await evalPage(() => [...document.querySelectorAll('.selection-keys button')].find(b => b.textContent === 'Move to project board').click());
  await until('!document.querySelector(' + JSON.stringify(entry) + ')', 6, 'Moved note');
  await click('.path-heading .path-up');
  const free = '.board-thing.note .board-card';
  await until('!!document.querySelector(' + JSON.stringify(free) + ')', 6, 'Free note');
  await click('.board-fit');
  await pause(450);
  // Fit includes the cards. Leave some empty paper below them for the free note and pen stroke.
  await evalPage(() => {
    const board = document.querySelector('.project-board'), view = board.getBoundingClientRect();
    board.dispatchEvent(new WheelEvent('wheel', { bubbles:true, cancelable:true, metaKey:true,
      clientX:view.left + view.width / 2, clientY:view.top + view.height / 2, deltaY:45 }));
  });
  await pause(450);
  const row = await readBox(free);
  // The nearest empty place at least 40 px under the card's lower edge with room for the free note.
  const below = await evalPage((part, entry) => {
    const card = document.querySelector(part).getBoundingClientRect(),
      grab = document.querySelector(entry).getBoundingClientRect(),
      view = document.querySelector('.project-board').getBoundingClientRect(),
      z = +document.querySelector('.board-plane').dataset.zoom,
      width = grab.width, height = grab.height, margin = 12;
    const occupied = [...document.querySelectorAll('.board-thing, .tool-tray, .board-zoom[data-shown], .board-foot > *')].map((n) => n.getBoundingClientRect());
    let best = null, score = Infinity;
    for (let y = card.bottom + 40 * z; y + height < view.bottom - margin; y += 8)
      for (let x = view.left + margin; x + width < view.right - margin; x += 8) {
        if (occupied.some((o) => x < o.right + margin && x + width > o.left - margin && y < o.bottom + margin && y + height > o.top - margin)) continue;
        const distance = Math.hypot(x - card.left, y - card.bottom);
        if (distance < score) (score = distance), (best = { x, y });
      }
    if (!best) throw Error('No empty place under ' + part);
    return { x: best.x + grab.width / 2, y: best.y + grab.height / 2 };
  }, p, free);
  await pointer('pointerdown', row.x, row.y);
  await pointer('pointermove', row.x + (below.x - row.x) / 2, row.y + (below.y - row.y) / 2);
  await pointer('pointermove', below.x, below.y);
  await pointer('pointerup', below.x, below.y);
  await until('!document.querySelector(' + JSON.stringify(link) + ')', 6, 'The note left its part');
  await pause(450);
  const from = await readBox('.board-thing.note'),
    to = await readBox(p);
  if (native) {
    await pointer('pointerdown', from.x, from.y);
    await pointer('pointerup', from.x, from.y);
    await until('document.querySelectorAll(".connection-handle").length===4', 5, 'Connection handles');
    await state?.('board-selected-handles');
    const count = await ask('document.querySelectorAll("[data-edge]").length');
    const handle = await readBox('.board-thing.note .connection-handle.top');
    await pointer('pointerdown', handle.x, handle.y);
    await pointer('pointermove', (handle.x + to.x) / 2, (handle.y + to.y) / 2);
    await pointer('pointermove', to.x, to.y);
    await until('!!document.querySelector("[data-connect-target]")', 5, 'Drag reached part');
    await state?.('board-dragging-connection');
    await pointer('pointerup', to.x, to.y);
    await until('document.querySelectorAll("[data-edge]").length==='+(count+1)+' && !!document.querySelector(".connection-keys")', 6, 'Note connected to its part');
    await state?.('board-selected-connection');
    await evalPage(() => document.querySelector('.project-board').dispatchEvent(
      new KeyboardEvent('keydown', {key:'Escape',bubbles:true})));
  } else {
    await click('[data-tool=pen]');
    const gap = await evalPage((part) => {
      const card = document.querySelector(part).getBoundingClientRect();
      const note = document.querySelector('.board-thing.note').getBoundingClientRect();
      return {x:note.left + 20, top:card.bottom, bottom:note.top};
    }, p);
    const a = {x:gap.x+22,y:gap.bottom-3}, b = {x:gap.x+4,y:gap.top+3};
    await pointer('pointerdown', a.x, a.y);
    for (const [dx, dy] of [
      [0.2, 0.24],
      [0.35, 0.5],
      [0.65, 0.75],
      [1, 1],
    ])
      await pointer('pointermove', a.x + (b.x - a.x) * dx, a.y + (b.y - a.y) * dy);
    await pointer('pointermove', b.x, b.y + 6);
    await pointer('pointermove', b.x, b.y);
    await pointer('pointermove', b.x + 8, b.y + 2);
    await pointer('pointerup', b.x + 8, b.y + 2);
    await click('.board-ink-tools .btn');
    await until('!!document.querySelector(".board-sketch path")', 8, 'Arrow strokes');
  }
  const zoom = () => ask('Number(document.querySelector(".board-plane").dataset.zoom)');
  const before = await zoom();
  if (native) {
    await evalPage(
      (p, scale) => {
        const el = document.querySelector('.project-board');
        for (const [name, value] of [
          ['gesturestart', 1],
          ['gesturechange', scale],
          ['gestureend', scale],
        ]) {
          const e = document.createEvent('Event');
          e.initEvent(name, true, true);
          Object.assign(e, { clientX: p.x, clientY: p.y, scale: value });
          el.dispatchEvent(e);
        }
      },
      to,
      0.72,
    );
  } else
    await evalPage(
      (p) =>
        document
          .querySelector('.project-board')
          .dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              clientX: p.x,
              clientY: p.y,
              metaKey: true,
              deltaY: 36,
            }),
          ),
      to,
    );
  const out = await zoom();
  assert.ok(out < before);
  await pause(650);
  await evalPage(
    (p) =>
      document
        .querySelector('.project-board')
        .dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: p.x,
            clientY: p.y,
            metaKey: true,
            deltaY: -38,
          }),
        ),
    to,
  );
  assert.ok((await zoom()) > out);
  await pause(650);
  await click('.board-fit');
  await capture?.();
  await evalPage(()=>document.querySelector('.project-board').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  for (const [i, sel] of [p, '.board-thing.note', '.board-thing.picture'].entries()) {
    const box = await evalPage((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      for(const dy of [0.25,0.5,0.75]) for(const dx of [0.25,0.6,0.85]){
        const x=r.left+r.width*dx,y=r.top+r.height*dy;
        if(document.elementFromPoint(x,y)?.closest(sel)) return {x,y};
      }
      throw Error('No exposed point on '+sel);
    }, sel);
    await pointer('pointerdown', box.x, box.y, i > 0);
    await pointer('pointerup', box.x, box.y, i > 0);
  }
  await until(
    'document.querySelector(".board-task-chip")?.textContent.includes("2 pins")',
    5,
    'Board selection',
  );
  await pause(650);
}
module.exports = { boardStory };
