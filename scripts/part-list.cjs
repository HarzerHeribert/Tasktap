// “Same page”, 3.3: a part with boards opens as its canvas, a part nothing is drawn for as its List. A check that
// reads or edits the part view turns the part to its List once the part has opened.
async function chooseView(page, name, { keyboard = false } = {}) {
  const step = page.locator('.project-path .path-picker > button.path-step');
  await step.waitFor();
  if ((await step.getAttribute('aria-label')) === 'View: ' + name) return;
  if (keyboard) {
    await step.focus();
    await page.keyboard.press('ArrowDown');
    const menu = page.locator('.path-menu:popover-open');
    await menu.waitFor();
    const first = name[0].toLowerCase();
    for (let i = 0; i < 8 && (await page.evaluate(() => document.activeElement?.textContent?.trim())) !== name; i++) {
      await page.keyboard.press(first);
    }
    await page.keyboard.press('Enter');
  } else {
    await step.click();
    await page.locator('.path-menu:popover-open').getByRole('menuitemradio', { name, exact: true }).click();
  }
}

async function partList(page) {
  await chooseView(page, 'List');
  await page.locator('.project-path .path-picker > button.path-step[aria-label="View: List"]').waitFor();
}
partList.chooseView = chooseView;
module.exports = partList;
