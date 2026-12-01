// Photographs of a point's evidence: the sentence alone when the row rests, the evidence under it while the row is
// selected, with the answer field and the keys; and a settled point, its state at the row's end. Three widths in both
// engines, arranged on one sheet in output/board-order.
//
// Faults of 1 December 2026 (the real project's part view): the challenger's line started 10 px left of the marks and
// sentences under it; a lone muted "Open" stood under every open point; the answer field was a dark box with the
// system's resize grip and the hint "Your answer", its keys outlined. Now every row of the section has its mark in one
// column and its words in one; an open point has no state word and a settled one has its state at the row's end; the
// selected point's field is the house's light typing field (hint "Answer", it grows with its words, no grip) and its keys
// are the borderless tinted keys of every selected entry. The field and keys show for the selected point only.
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');

const out = process.argv[2] || 'output/board-order';
const widths = [360, 720, 1180];
/** A white tint of about `alpha` (engines round a colour's alpha to their own steps). */
const tint = (colour, alpha) => { const m = /^rgba\(255, 255, 255, ([\d.]+)\)$/.exec(colour); return !!m && Math.abs(Number(m[1]) - alpha) < 0.004; };
/** Where the first letter of an element's words stands. */
const textStart = (el) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.textContent.trim()) break;
  const range = document.createRange();
  range.selectNodeContents(walker.currentNode);
  return range.getClientRects()[0].left;
};
async function main() {
  fs.mkdirSync(out, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-points-'));
  const server = await serve(path.join(__dirname, '../ui/dist'));
  try {
    for (const [name, type] of Object.entries({ chromium, webkit })) {
      const browser = await type.launch();
      try {
        for (const width of widths) {
          const page = await visit(browser, server.url, 'challenge', 'many');
          try {
            await page.setViewportSize({ width, height: 900 });
            const section = page.locator('.challenge-section');
            await section.waitFor();
            const row = section.locator('.challenge-point').first();
            const words = row.locator('.challenge-words');
            assert.equal(await page.locator('.challenge-says .entry-detail').count(), 0, 'evidence stays hidden until the row is selected');
            assert.equal(await section.locator('textarea, .row-keys').count(), 0, 'the field and the keys show for the selected point only');
            assert.equal(await section.getByText('Open', { exact: true }).count(), 0, 'an open point carries no state word');
            assert.deepEqual(await section.locator('.challenge-point').evaluateAll((ps) => ps.map((p) => [p.dataset.state, p.querySelector('.challenge-says > .entry-end .challenge-state')?.textContent ?? '', !!p.querySelector('.challenge-reply')])),
              [['open', '', false], ['open', '', false], ['answered', 'Answered', true], ['answered', 'Answered', true]], 'a settled point has its state at the row\'s end and its answer under it');
            const settledRow = section.locator('.challenge-point[data-state=answered]').first();
            const end = await settledRow.evaluate((p) => p.querySelector('.challenge-says').getBoundingClientRect().right - p.querySelector('.challenge-state').getBoundingClientRect().right);
            assert.ok(end >= 0 && end <= 12, 'the state stands at the row\'s end: ' + end + ' px from it');
            // One column for marks and one for words in every row of the section: the challenger's line, each point, each answer.
            const columns = await section.evaluate((s) => {
              const textStart = (el) => {
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                while (walker.nextNode()) if (walker.currentNode.textContent.trim()) break;
                const range = document.createRange();
                range.selectNodeContents(walker.currentNode);
                return range.getClientRects()[0].left;
              };
              const mid = (e) => { const r = e.getBoundingClientRect(); return (r.left + r.right) / 2; };
              return {
                marks: [s.querySelector('.challenge-who > .mark-column'), ...s.querySelectorAll('.challenge-says > .thread-who, .challenge-reply > .thread-who')].map(mid),
                words: [s.querySelector('.challenge-who > :last-child'), ...s.querySelectorAll('.challenge-words, .challenge-result')].map(textStart),
              };
            });
            for (const [label, xs] of Object.entries(columns))
              assert.ok(xs.length >= 5 && Math.max(...xs) - Math.min(...xs) < 0.6, label + ' stand in one column: ' + xs.join(', '));
            await row.screenshot({ path: path.join(work, `${name}-${width}-rest.png`) });
            await settledRow.screenshot({ path: path.join(work, `${name}-${width}-settled.png`) });
            await words.click();
            const evidence = page.locator('.challenge-says .entry-detail');
            await evidence.waitFor();
            const box = await evidence.boundingBox();
            assert.ok(box.width <= 440.5 && box.height <= 320.5, `evidence is ${box.width} x ${box.height}`);
            const sentence = await words.boundingBox();
            assert.ok(box.y >= sentence.y + sentence.height - 1, 'evidence stands under the sentence');
            assert.ok(Math.abs(box.x - sentence.x) <= 1.5, `evidence starts ${box.x - sentence.x} px from the sentence`);
            const scrolls = await evidence.evaluate((el) => el.scrollHeight > el.clientHeight);
            assert.ok(scrolls, 'long evidence scrolls inside its block');
            const lines = (el, token) => {
              // The token's letters may stand in several text nodes (a path breaks only after its slashes); count the lines they stand on.
              const texts = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node);
              const at = texts.map((n) => n.textContent).join('').indexOf(token);
              if (at < 0) return { lines: 0, room: true };
              const locate = (offset) => {
                let pos = 0;
                for (const n of texts) {
                  if (offset <= pos + n.length) return [n, offset - pos];
                  pos += n.length;
                }
              };
              const range = document.createRange();
              range.setStart(...locate(at)); range.setEnd(...locate(at + token.length));
              const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top).sort((a, b) => a - b);
              // A path or address longer than its whole line may break (after a slash or a dash); one that fits must not.
              const ruler = document.createElement('span');
              ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
              ruler.textContent = range.startContainer.parentElement.closest('.entry-token')?.textContent ?? token;
              const holder = range.startContainer.parentElement;
              holder.append(ruler);
              const width = ruler.getBoundingClientRect().width;
              ruler.remove();
              const line = holder.closest('.entry-item > :last-child, .entry-text, .entry-words') ?? el;
              return { lines: tops.filter((top, i) => i === 0 || top - tops[i - 1] > 4).length, room: width <= line.getBoundingClientRect().width };
            };
            const broken = await Promise.all(['clock-service.ts:130', 'bell-listener-with-a-long-name.tsx:42']
              .map((token) => evidence.evaluate(lines, token)));
            assert.deepEqual(broken.map((b) => b.lines === 1 || (b.lines > 1 && !b.room)), [true, true], 'a path that fits its line never breaks: ' + JSON.stringify(broken));
            // The answer field: the house's light typing field, its words where the sentence's start, growing with them.
            assert.equal(await section.locator('textarea').count(), 1, 'only the selected point has a field');
            const field = row.locator('textarea.challenge-answer');
            assert.deepEqual([await field.getAttribute('placeholder'), await field.getAttribute('aria-label')], ['Answer', 'Answer']);
            const look = await field.evaluate((t) => { const s = getComputedStyle(t); return { fill: s.backgroundColor, edge: s.boxShadow, radius: s.borderTopLeftRadius, resize: s.resize, border: s.borderTopStyle }; });
            assert.ok(tint(look.fill, 0.045), 'the field is lightly tinted: ' + look.fill);
            assert.ok(/inset/.test(look.edge) && tint(/rgba\([^)]*\)/.exec(look.edge)?.[0] ?? '', 0.06), 'the field has the light edge: ' + look.edge);
            assert.deepEqual([look.radius, look.resize, look.border], ['6px', 'none', 'none'], 'the field is rounded, has no grip and no dark border');
            const sentenceStart = await words.evaluate(textStart);
            const typed = await field.evaluate((t) => t.getBoundingClientRect().left + parseFloat(getComputedStyle(t).paddingLeft) + parseFloat(getComputedStyle(t).borderLeftWidth));
            assert.ok(Math.abs(typed - sentenceStart) < 0.6, 'the field\'s words start where the sentence does: ' + typed + ' and ' + sentenceStart);
            const empty = (await field.boundingBox()).height;
            await field.fill('The bell rings from the clock service.\nThe window only shows it.\nNothing else listens.');
            assert.ok((await field.boundingBox()).height > empty + 30, 'the field grows with its words');
            await field.fill('');
            // Its keys: borderless and tinted like every selected entry's, starting at the sentence's column.
            const keys = row.locator('.row-keys .btn');
            assert.deepEqual(await keys.allTextContents(), ['Save answer', 'Set aside', 'Test assumption', 'Draw answer']);
            for (const key of await keys.all()) {
              const k = await key.evaluate((b) => { const s = getComputedStyle(b); return [s.borderTopStyle === 'none' || s.borderTopWidth === '0px', s.backgroundColor, s.boxShadow]; });
              assert.ok(k[0] && tint(k[1], 0.05) && k[2] === 'none', 'a key is borderless and tinted: ' + k.join(' '));
            }
            assert.ok(Math.abs((await keys.first().boundingBox()).x - sentenceStart) < 0.6, 'the keys start at the sentence\'s column');
            // Setting the point aside asks for a reason in the same field.
            await row.getByRole('button', { name: 'Set aside', exact: true }).click();
            assert.deepEqual([await field.getAttribute('placeholder'), await field.getAttribute('aria-label')], ['Reason', 'Reason']);
            await row.getByRole('button', { name: 'Answer instead', exact: true }).click();
            await page.mouse.move(0, 0);
            await row.screenshot({ path: path.join(work, `${name}-${width}-selected.png`) });
          } finally { await page.context().close(); }
        }
      } finally { await browser.close(); }
    }
    const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
    const font = process.env.TASKTAP_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
    const col = 500, pad = 14, cell = 480;
    const states = { rest: 'Row at rest', selected: 'Row selected', settled: 'Answered row' };
    const compose = ['-size', `${col * 3 + pad * 4}x${70 + 6 * (cell + 38) + 8}`, 'xc:#121317', '-font', font, '-fill', '#e6e7eb', '-pointsize', '22', '-annotate', '+14+30', 'A point with its evidence', '-pointsize', '15'];
    let row = 0;
    for (const name of ['chromium', 'webkit']) for (const state of Object.keys(states)) {
      widths.forEach((width, column) => {
        const x = pad + (col + pad) * column, y = 66 + row * (cell + 38);
        const tile = path.join(work, `tile-${row}-${width}.png`);
        const shot = path.join(work, `${name}-${width}-${state}.png`);
        // An answered row wider than its tile shows its start and, beside it, its end with the state.
        const wide = state === 'settled' && Number(execFileSync('magick', ['identify', '-format', '%w', shot])) > col;
        if (wide) magick('(', shot, '-gravity', 'northwest', '-crop', `${col - 190}x+0+0`, '+repage', ')', '(', shot, '-gravity', 'northeast', '-crop', '180x+0+0', '+repage', ')',
          '-background', '#121317', '-splice', '10x0', '+append', '-background', '#0a0a0b', '-gravity', 'northwest', '-extent', `${col}x${cell}`, tile);
        else magick(shot, '-background', '#0a0a0b', '-gravity', 'northwest', '-extent', `${col}x${cell}`, tile);
        compose.push(tile, '-geometry', `+${x}+${y}`, '-composite', '-annotate', `+${x}+${y - 8}`, `${name === 'webkit' ? 'WebKit' : 'Chromium'}   ${width} px    ${states[state]}`);
      });
      row++;
    }
    const dest = path.join(out, 'points-sheet-1.jpg');
    magick(...compose, '-strip', '-quality', '82', dest);
    console.log('wrote ' + dest);
  } finally { await server.close(); fs.rmSync(work, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
