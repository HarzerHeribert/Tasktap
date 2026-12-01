// Photographs of a point's evidence: the sentence alone when the row rests, the evidence under it while the row is
// selected. Three widths in both engines, arranged on one sheet in output/board-order.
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
            await row.screenshot({ path: path.join(work, `${name}-${width}-rest.png`) });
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
            await row.screenshot({ path: path.join(work, `${name}-${width}-selected.png`) });
          } finally { await page.context().close(); }
        }
      } finally { await browser.close(); }
    }
    const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
    const font = process.env.TASKTAP_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
    const col = 500, pad = 14, cell = 400;
    const compose = ['-size', `${col * 3 + pad * 4}x${70 + 4 * (cell + 38) + 8}`, 'xc:#121317', '-font', font, '-fill', '#e6e7eb', '-pointsize', '22', '-annotate', '+14+30', 'A point with its evidence', '-pointsize', '15'];
    let row = 0;
    for (const name of ['chromium', 'webkit']) for (const state of ['rest', 'selected']) {
      widths.forEach((width, column) => {
        const x = pad + (col + pad) * column, y = 66 + row * (cell + 38);
        const tile = path.join(work, `tile-${row}-${width}.png`);
        magick(path.join(work, `${name}-${width}-${state}.png`), '-background', '#0a0a0b', '-gravity', 'northwest', '-extent', `${col}x${cell}`, tile);
        compose.push(tile, '-geometry', `+${x}+${y}`, '-composite', '-annotate', `+${x}+${y - 8}`, `${name === 'webkit' ? 'WebKit' : 'Chromium'}   ${width} px    ${state === 'rest' ? 'Row at rest' : 'Row selected'}`);
      });
      row++;
    }
    const dest = path.join(out, 'points-sheet-1.jpg');
    magick(...compose, '-strip', '-quality', '82', dest);
    console.log('wrote ' + dest);
  } finally { await server.close(); fs.rmSync(work, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
