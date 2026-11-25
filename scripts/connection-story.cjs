// Shared by the real window and the two browser engines.
const assert = require('node:assert/strict');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const parts = [
  ['Tea picker', 'Choose a tea to brew.', 0, 155],
  ['Tea list', 'Keep teas and steep times.', 550, 215],
  ['Steep timer', 'Time the selected tea.', 550, 345],
  ['Green tea card', 'Show the leaves and water temperature.', 0, 550],
  ['Tea card', 'Show one tea and its brewing time.', 550, 550],
];
const pk = (name) => 'part/' + name.toLowerCase().replaceAll(' ', '-');
const note = 'pin/water';
async function setup(rpc, id, click, until) {
  const read = () => rpc('plan.read', { project_id: id });
  await rpc('plan.draft', {
    project_id: id,
    if_rev: (await read()).rev,
    draft: {
      purpose: 'Choose a tea and time its steep.',
      parts: parts.map(([name, text]) => ({ name, text, folders: [] })),
    },
  });
  await until('!!document.querySelector(".project-draft > .key")');
  await click('.project-draft > .key');
  await until('document.querySelectorAll("[data-part]").length===5');
  const page = await read();
  const put = page.board.map((i) => {
    const part = parts.find(([name]) => pk(name) === i.key);
    return { ...i, x: part?.[2] ?? 180, y: part?.[3] ?? 0 };
  });
  put.push({
    key: note,
    x: 0,
    y: 345,
    part: null,
    pin: { says: 'Use fresh water.', agent: null, body: { kind: 'note', words: 'Use fresh water.' } },
  });
  await rpc('plan.board_edit', { project_id: id, if_rev: page.rev, put, remove: [] });
  await until('!!document.querySelector(".board-thing.note")');
  await click('.board-fit');
  return read;
}
const selector = (k) => '[data-board-key="' + k + '"]';
async function story({ ask, until, click, shot = async () => {}, pace = 20 }) {
  const evaluate = (fn, ...args) => ask('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')');
  const center = (sel) =>
    evaluate((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
  const pointer = (type, p) =>
    evaluate(
      (type, p) => {
        document.elementFromPoint(p.x, p.y).dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 85,
            pointerType: 'mouse',
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: p.x,
            clientY: p.y,
          }),
        );
      },
      type,
      p,
    );
  const draw = async (a, b, mid) => {
    await pointer('pointerdown', a);
    for (let i = 1; i <= 14; i++) {
      await pointer('pointermove', { x: a.x + ((b.x - a.x) * i) / 14, y: a.y + ((b.y - a.y) * i) / 14 });
      await sleep(pace);
    }
    await mid?.();
    await pointer('pointerup', b);
  };
  const press = (key) =>
    evaluate((key) => {
      const board = document.querySelector('.project-board');
      board.focus();
      board.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }, key);
  const picker = selector(pk('Tea picker')),
    list = selector(pk('Tea list')),
    timer = selector(pk('Steep timer'));
  await click(picker + ' .board-card');
  await until('document.querySelectorAll(".connection-handle").length===4');
  await sleep(pace * 8);
  await draw(await center(picker + ' .connection-handle.right'), await center(list), async () => {
    await until('!!document.querySelector("[data-connect-target]")');
    await shot('connection-handles-after');
    await sleep(pace * 8);
  });
  await until('!!document.querySelector("[data-edge]")');
  await press('Escape');
  await evaluate(() =>
    document.querySelector('[data-edge]').dispatchEvent(new MouseEvent('click', { bubbles: true })),
  );
  await until('!!document.querySelector(".connection-keys")');
  await click('.connection-keys [title="refers to"]');
  await until('!!document.querySelector(\'[data-kind="refers-to"]\')');
  await evaluate(() => {
    const f = document.querySelector('.connection-keys input');
    f.focus();
    f.value = 'reads';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    f.blur();
  });
  await until(
    'document.querySelector("[data-edge]").getAttribute("aria-label")==="Tea picker refers to Tea list, reads"',
  );
  await shot('connection-selected-after');
  await sleep(pace * 10);
  await click('.connection-keys [title="Turn around"]');
  await until(
    'document.querySelector("[data-edge]").getAttribute("aria-label")==="Tea list refers to Tea picker, reads"',
  );
  await sleep(pace * 10);
  await press('Escape');
  await click('.board-add .surface-chip');
  await evaluate(() =>
    [...document.querySelectorAll('.board-add [role=menuitemradio]')]
      .find((b) => b.textContent === 'Add drawing')
      .click(),
  );
  await until('!!document.querySelector(".inking")');
  await draw(await center(selector(note)), await center(timer));
  await until('document.querySelectorAll("[data-edge]").length===2');
  await sleep(pace * 9);
  await press('Escape');
  const start = await center(list),
    end = await center(timer),
    board = await center('.project-board');
  const z = Number(await ask('document.querySelector(".board-plane").dataset.zoom'));
  const steps = [
    { x: start.x - 220 * z, y: start.y - 82 * z },
    { x: start.x - 330 * z, y: start.y - 130 * z },
    { x: start.x - 215 * z, y: end.y - 35 * z },
    { x: start.x - 18 * z, y: start.y - 35 * z },
  ];
  assert.ok(board.y > 0);
  await pointer('pointerdown', start);
  let previous = start;
  for (const dest of steps) {
    for (let n = 1; n <= 9; n++) {
      await pointer('pointermove', {
        x: previous.x + ((dest.x - previous.x) * n) / 9,
        y: previous.y + ((dest.y - previous.y) * n) / 9,
      });
      await sleep(pace);
    }
    previous = dest;
  }
  await pointer('pointerup', previous);
  await sleep(pace * 12);
  await press('Escape');
}
module.exports = { setup, story, pk, note, parts, selector, sleep };
