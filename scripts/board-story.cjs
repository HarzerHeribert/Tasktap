// Human input shared by the browser check and the WKWebView recording.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function boardStory(ask, until, part, native, capture) {
  const evalPage = (fn, ...args) => ask('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')');
  const readBox = async (selector) =>
    evalPage((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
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
  const choose = async (kind) => {
    await click('.board-add .surface-chip');
    await evalPage(
      (kind) =>
        [...document.querySelectorAll('.board-add [role=menuitemradio]')]
          .find((b) => b.textContent === 'Add ' + kind)
          .click(),
      kind,
    );
  };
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
  await choose('note');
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
  await until('!!document.querySelector(".board-thing.note .board-note-words")', 6, 'Saved note');
  await click('.board-fit');
  await pause(450);
  const from = await readBox('.board-thing.note'),
    to = await readBox(p);
  await choose('drawing');
  // Start on the paper so this remains a hand drawing.
  const a = { x: from.x - 32, y: from.y - 21 };
  while (await evalPage(p=>!!document.elementFromPoint(p.x,p.y)?.closest("[data-board-key]"),a)) a.x -= 6;
  const b = { x: to.x - 32, y: to.y + 17 };
  await pointer('pointerdown', a.x, a.y);
  for (const [dx, dy] of [
    [0.2, 0.24],
    [0.35, 0.5],
    [0.65, 0.75],
    [1, 1],
  ])
    await pointer('pointermove', a.x + (b.x - a.x) * dx, a.y + (b.y - a.y) * dy);
  await pointer('pointermove', b.x - 6, b.y + 14);
  await pointer('pointermove', b.x, b.y);
  await pointer('pointermove', b.x + 9, b.y + 12);
  await pointer('pointerup', b.x + 9, b.y + 12);
  await click('.board-ink-tools .btn');
  await until('!!document.querySelector(".board-sketch path")', 8, 'Arrow strokes');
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
