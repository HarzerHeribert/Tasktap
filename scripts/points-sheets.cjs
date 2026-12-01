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
            assert.equal(await page.locator('.challenge-evidence').count(), 0, 'evidence stays hidden until the row is selected');
            await row.screenshot({ path: path.join(work, `${name}-${width}-rest.png`) });
            await words.click();
            const evidence = page.locator('.challenge-evidence');
            await evidence.waitFor();
            const box = await evidence.boundingBox();
            assert.ok(box.width <= 440.5 && box.height <= 320.5, `evidence is ${box.width} x ${box.height}`);
            const sentence = await words.boundingBox();
            assert.ok(box.y >= sentence.y + sentence.height - 1, 'evidence stands under the sentence');
            assert.ok(Math.abs(box.x - sentence.x) <= 1.5, `evidence starts ${box.x - sentence.x} px from the sentence`);
            const scrolls = await evidence.evaluate((el) => el.scrollHeight > el.clientHeight);
            assert.ok(scrolls, 'long evidence scrolls inside its block');
            const broken = await page.evaluate(() => ['clock-service.ts:130', 'bell-listener-with-a-long-name.tsx:42']
              .map((path) => {
                const word = [...document.querySelectorAll('.challenge-evidence .evidence-whole')].find((el) => el.textContent.includes(path));
                return word.getClientRects().length;
              }));
            assert.deepEqual(broken, [1, 1], 'a path never breaks in the middle');
            await row.screenshot({ path: path.join(work, `${name}-${width}-selected.png`) });
          } finally { await page.context().close(); }
        }
      } finally { await browser.close(); }
    }
    const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
    const font = process.env.TASKTAP_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
    const col = 440, pad = 14, cell = 400;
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
