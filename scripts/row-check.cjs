// Rule 1. The same row, measured with its real long name and with "A", must
// keep its height. Inspect text fragments too: a fixed-height row can hide a
// second line. Detail prose, which can wrap, is separate from its row header.
const fs = require('node:fs'),
  path = require('node:path');
const { matrix } = require('./state-pictures.cjs');
const { screens, widths } = require('./craft-scenes.cjs');
const known = require('./ui-check-known.json');
function measure() {
  const selectors = [
    '.row',
    '.record-row',
    '.hr:not(.card)',
    '.home-need',
    '.home-project',
    '.home-usage>div',
    '.part-list tr',
    '.challenge-row',
    '.agent-role',
    '.stage-packages tr',
    '.brief-line>span',
    '.fold-h',
    '.plan-line',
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
    '.plan-row>.step-copy>strong',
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
module.exports = { measure };
