// “Tools” (the owner, 2026-11-28: "these move my canvas even if hovered"). A real pointer rests on each of the eleven
// tools in the native window, and every card's place on screen, the board's own frame and its camera must stay the
// same to the pixel; the hint beside the key must show, so the hover truly arrived.
const assert = require('node:assert/strict');
const { sleep } = require('./app-driver.cjs');

const places = `(()=>{const b=document.querySelector('.project-board').getBoundingClientRect(),p=document.querySelector('.board-plane');
  return {board:[b.x,b.y,b.width,b.height].map(Math.round),camera:p.style.transform,
    cards:[...document.querySelectorAll('[data-board-key]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.boardKey,Math.round(r.x*100)/100,Math.round(r.y*100)/100,Math.round(r.width*100)/100]})}})()`;
async function railHover(app, hand, label = 'workspace', { expectHint = true } = {}) {
  const ask = (expr) => app.ask(label, expr, undefined, 6000);
  await hand.away();
  await sleep(300);
  const before = await ask(places);
  assert.ok(before.cards.length >= 3, 'cards on the board');
  const tools = await ask("[...document.querySelectorAll('.tool-tray [data-tool]')].map(b=>b.dataset.tool)");
  assert.equal(tools.length, 11, 'eleven tools in the rail');
  const moved = [];
  let hinted = 0, missed = '';
  for (const tool of tools) {
    await hand.move(`.tool-tray [data-tool=${tool}]`);
    await sleep(520);
    const now = await ask(places);
    const hint = await ask(`document.querySelector('[role=tooltip]')?.textContent ?? ''`);
    if (hint) hinted++;
    else if (!missed) missed = await ask(`(()=>{const b=document.querySelector('.tool-tray [data-tool=${tool}]');return JSON.stringify({hover:b.matches(':hover'),hovered:document.querySelectorAll(':hover').length,front:document.hasFocus(),vis:document.visibilityState})})()`);
    if (JSON.stringify(now) !== JSON.stringify(before)) moved.push({ tool, board: now.board, camera: now.camera, first: now.cards[0] });
  }
  await hand.away();
  await sleep(400);
  const after = await ask(places);
  assert.deepEqual(moved, [], 'hovering a tool moved the board: ' + JSON.stringify({ before: { board: before.board, camera: before.camera, first: before.cards[0] }, moved }));
  assert.deepEqual(after, before, 'the board came back to another place after the pointer left the rail');
  if (expectHint) assert.equal(hinted, tools.length, 'each real hover shows the tool hint ' + missed);
  return { tools: tools.length, hinted, cards: before.cards.length };
}
module.exports = { railHover, places };
