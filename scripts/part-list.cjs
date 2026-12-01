// “Same page”, 3.3: a part with boards opens as its canvas, a part nothing is drawn for as its List. A check that
// reads or edits the part view turns the part to its List once the part has opened.
module.exports = async function partList(page) {
  const pressed = page.locator('.part-view-switch [aria-pressed=true]');
  await pressed.waitFor();
  if ((await pressed.textContent()) === 'Canvas') await page.locator('.part-view-switch button', { hasText: 'List' }).click();
  await page.locator('.part-view-switch [aria-pressed=true]', { hasText: 'List' }).waitFor();
};
