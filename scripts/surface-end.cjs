// Keep the top-of-page gallery views and a separate frame of what scrolling reveals.
const assert = require('node:assert/strict');
const path = require('node:path');
module.exports = async function captureEnd(page, dir, name, lastRow) {
  const scroller = page.locator('.project-page:visible');
  const previous = await scroller.evaluate(el => {
    const top = el.scrollTop;
    el.scrollTop = el.scrollHeight;
    return top;
  });
  try {
    const row = await lastRow.boundingBox();
    const composer = await page.locator('.project-composer').boundingBox();
    assert.ok(row && composer && row.y >= 0 && row.y + row.height < composer.y - 8,
      name + ' final row is visible above the Composer');
    if (dir) await page.screenshot({path: path.join(dir, name + '-end.png'), scale: 'css', animations: 'disabled'});
  } finally {
    await scroller.evaluate((el, top) => { el.scrollTop = top; }, previous);
  }
};
