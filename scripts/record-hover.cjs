// A Record row's Take back key appears on hover without moving the row or its columns (used by part-view-check and part-delivery-shots).
const assert = require('node:assert/strict');
// Keep the row and every column in exactly the same place when its key appears. “Craft”: a line of a run stands in its
// run's well (.record-line); a single line is a surface whose head is the line (.record-single).
const LINE = 'xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," record-line ") or contains(concat(" ",normalize-space(@class)," ")," record-single ")][1]';
function recordBounds(row) {
  const line = row.closest('.record-line, .record-single');
  return [line, row, ...line.querySelectorAll(':scope > .record-row > *, :scope > .craft-head > *, :scope > .craft-head > .craft-said > *')].map(el => el.getBoundingClientRect().toJSON());
}
async function checkRecordHover(row) {
  const page = row.page();
  await row.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const key = row.locator(LINE).locator('.take-back');
  assert.equal(await key.isVisible(), false);
  const rest = await row.evaluate(recordBounds);
  await row.hover({position:{x:8,y:8}});
  assert.ok(await key.isVisible());
  assert.deepEqual(await row.evaluate(recordBounds), rest, 'Showing Take back moved the Record row or its columns');
}
module.exports = { checkRecordHover, LINE };
