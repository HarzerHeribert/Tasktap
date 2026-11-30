// Rule 1. The same row, measured with its real long name and with "A", must
// keep its height. Inspect text fragments too: a fixed-height row can hide a
// second line. Detail prose, which can wrap, is separate from its row header.
const assert = require('node:assert/strict');
const path = require('node:path');
const { matrix } = require('./state-pictures.cjs');
const { screens, widths } = require('./craft-scenes.cjs');
const known = require('./ui-check-known.json');
// Keep the row and every column in exactly the same place when its key appears.
function recordBounds(row) {
  return [row.parentElement, row, ...row.children].map(el => el.getBoundingClientRect().toJSON());
}
async function checkRecordHover(row) {
  const page = row.page();
  await row.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const key = row.locator('..').locator('.take-back');
  assert.equal(await key.isVisible(), false);
  const rest = await row.evaluate(recordBounds);
  await row.hover({position:{x:8,y:8}});
  assert.ok(await key.isVisible());
  assert.deepEqual(await row.evaluate(recordBounds), rest, 'Showing Take back moved the Record row or its columns');
}
function measure() {
  const selectors = [
    '.row',
    '.record-who',
    '.hr:not(.card)',
    '.saved-row',
    '.agent-usage',
    '.part-list tr',
    '.challenge-row',
    '.agent-role',
    '.stage-packages tr',
    '.brief-line>span',
    '.fold-h',
    '.section-toggle',
    '.registry-columns',
    '.set>.t',
    '.set-nav button',
    '.choices>button',
    'button.line',
    '.tn',
    '.file',
    '.tabs [role=tab]',
    '[role=row]',
    '.unmapped-head',
    '.line.ag',
    '.flow-node',
  ];
  const problems = new Set();
  let count = 0;
  for (const selector of selectors)
    for (const el of document.querySelectorAll(selector)) {
      if (!el.getClientRects().length || el.getBoundingClientRect().height === 0) continue;
      count++;
      const tree = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const names = [];
      let wrapped = false;
      for (let node; (node = tree.nextNode()); ) {
        if (!node.textContent.trim() || node.parentElement.closest('kbd,svg,pre,p,textarea,summary')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = [...range.getClientRects()].filter((r) => r.width && r.height);
        if (!rects.length) continue;
        const style = getComputedStyle(node.parentElement);
        if (style.display === '-webkit-box' && style.webkitLineClamp === '1') continue;
        if (new Set(rects.map((r) => Math.round(r.y))).size > 1) wrapped = true;
        names.push([node, node.textContent]);
      }
      if (!names.length) continue;
      const height = el.getBoundingClientRect().height;
      for (const [node] of names) node.textContent = 'A';
      const short = el.getBoundingClientRect().height;
      for (const [node, value] of names) node.textContent = value;
      const wrongSidebarHeight =
        el.matches('.side .row') && Math.abs(height - parseFloat(getComputedStyle(el).getPropertyValue('--row-h'))) > 1;
      if (wrapped || height - short > 1 || wrongSidebarHeight) problems.add(selector);
    }
  // Record prose can wrap. Every fragment still fits in the action column.
  for (const action of document.querySelectorAll('.record-action')) {
    const range = document.createRange();
    range.selectNodeContents(action);
    const bounds = action.getBoundingClientRect();
    if (getComputedStyle(action).textOverflow === 'ellipsis' || [...range.getClientRects()].some(r => r.left < bounds.left-1 || r.right > bounds.right+1 ||
        r.top < bounds.top-1 || r.bottom > bounds.bottom+1)) problems.add('.record-action');
  }
  const sheet = document.querySelector('.sheet');
  if (sheet) {
    const bounds = sheet.getBoundingClientRect();
    if (bounds.left < 0 || bounds.right > innerWidth + 1) problems.add('.sheet');
  }
  const field = document.querySelector('.sheet.bare textarea');
  const actions = field?.closest('.cap')?.querySelector('.task-actions');
  if (field && actions && actions.getBoundingClientRect().top < field.getBoundingClientRect().bottom - 1)
    problems.add('.task-actions');
  const crumb = document.querySelector('.project-label');
  if (crumb && (crumb.clientWidth < 24 || crumb.tabIndex < 0 || !crumb.getAttribute('aria-label'))) problems.add('.project-label');
  // Rule 1. A hidden terminal path must be readable by focusing the project label.
  if (crumb?.querySelector('.path')) {
    const full = crumb.querySelector('.full-path');
    const label = crumb.getAttribute('aria-label') || '';
    const focused = document.activeElement;
    crumb.focus();
    if (!full?.textContent.trim() || !label.includes(full.textContent.trim()) ||
        !full.getClientRects().length || full.clientWidth < 24) problems.add('.project-label .full-path');
    crumb.blur();
    focused?.focus?.();
  }
  return { count, problems: [...problems] };
}
async function main() {
  let count = 0;
  const found = [];
  await matrix({
    dist: path.resolve(__dirname, '../ui/dist'),
    selected: screens,
    variants: ['longest'],
    sizes: widths,
    inspect: async (page, { screen, width }) => {
      const result = await page.evaluate(measure);
      if (screen === 'record') await checkRecordHover(page.locator('.record-line:has(>.take-back) .record-row').first());
      // A clipped version in the agent row must have a keyboard-operated
      // detail that actually displays the full value (“Twelve rules of craft”).
      for (const row of await page.locator('.line.ag').all()) {
        const version = row.locator(':scope > .ag-v > .x[title]:not(.mono)');
        if (!await version.count()) continue;
        const hidden = await version.evaluate(e => e.textContent.trim() && (e.clientWidth === 0 || e.scrollWidth > e.clientWidth + 1));
        if (!hidden) continue;
        const name = await row.locator(':scope > .ag-n > .t').innerText();
        const full = name + ' ' + (await version.textContent()).trim();
        const trigger = row.locator('button[aria-expanded]');
        if (!await trigger.count() || !await trigger.isVisible() || await trigger.evaluate(e=>e.tabIndex < 0)) {
          result.problems.push('.line.ag version'); continue;
        }
        const open = await trigger.getAttribute('aria-expanded') === 'true';
        if (!open) await trigger.press('Enter');
        const detail = row.locator('xpath=following-sibling::*[1]').getByText(full,{exact:true});
        if (!await detail.isVisible()) result.problems.push('.line.ag version');
        if (!open) await trigger.press('Enter');
      }
      count += result.count;
      for (const selector of result.problems) found.push({ screen, width, selector });
    },
  });
  const id = (x) => [x.screen, x.width, x.selector].join(' ');
  const except = new Set(known.map(id)),
    actual = new Set(found.map(id));
  const issues = [
    ...found.filter((x) => !except.has(id(x))).map(id),
    ...known.filter((x) => !actual.has(id(x))).map((x) => 'Stale known row ' + id(x)),
  ];
  if (issues.length) throw Error(issues.join('\n'));
  console.log(count + ' row measurements passed, ' + known.length + ' named exceptions.');
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { measure, checkRecordHover };
