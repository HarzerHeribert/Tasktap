// “Board order”, the join: one project that shows the whole design. The rehearsal timer holds five docked pins (three
// rows and the counted row), the cue sheet two pins and open points with their evidence, and a free entry stands joined
// to the timer by a hairline. Six states at 360, 720 and 1180 px in Chromium and WebKit, arranged by state in
// output/board-order/join-sheet-1.jpg to -6.jpg: node scripts/join-sheets.cjs [output/board-order]
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { scene } = require('./entries-check.cjs');

const out = process.argv[2] || 'output/board-order';
const widths = [360, 720, 1180];
const timer = 'part/timer', sheet = 'part/list';
const point = (n) => '0193a4b2-7c00-7000-8000-0000000002' + n;
// The cue sheet's open points, each with its evidence: lines, a file:line reference that must stay whole, an address.
const cuePoints = (run) => [
  { id: point(10), run, part: sheet, at: sheet, kind: 'gap', agent: 'claude', resolution: { state: 'open' },
    words: 'Nothing says which cue a skipped scene resumes from.',
    detail: 'The sheet keeps cues in performance order, but a skipped scene leaves the next cue undefined.\n' +
      '- ui/src/workspace/rehearsal/cue-sheet.tsx:212 advances by index and never reads the scene.\n' +
      '- core/src/rehearsal/cues.rs:88 stores no scene for a cue.\n' +
      'The stage manager reads the cue from the paper sheet today: https://example.test/rehearsals/cue-sheet/paper-copy' },
  { id: point(11), run, part: sheet, at: sheet, kind: 'contradiction', agent: 'codex', resolution: { state: 'open' },
    words: 'The lighting desk sorts cues by number, the sheet by performance order.',
    detail: 'The desk import reads cue numbers in ascending order (lighting-desk/manual/cue-import-format-version-4, section 3). ' +
      'Performance order puts cue 41 before cue 12 in the second act.' },
];

/** The entries scene with the cue sheet's open points added. */
const join = (s) => {
  scene([])(s);
  const run = s.plan.challenges?.[0]?.run ?? point(99);
  s.plan.challenges = [...(s.plan.challenges ?? []), ...cuePoints(run)];
  return s;
};

async function photograph(browser, url, width, label, work) {
  const page = await visit(browser, url, 'board', 'normal', join);
  page.setDefaultTimeout(8000);
  const board = page.locator('.project-board');
  const thing = (key) => page.locator('[data-board-key="' + key + '"]');
  const row = (key) => page.locator('[data-dock-key="' + key + '"]');
  const quiet = () => page.locator('.board-zoom:not([data-shown])').waitFor();
  // Bring a place to the board's upper left at 100 %, as a pan does.
  const frame = async (selector, left = 16, top = 24) => {
    await board.evaluate((port, [selector, left, top]) => {
      const view = port.getBoundingClientRect(), r = port.querySelector(selector).getBoundingClientRect();
      port.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: r.left - view.left - left, deltaY: r.top - view.top - top }));
    }, [selector, left, top]);
    await quiet();
  };
  // The window, and beside it the part of it that shows the state: the things named, with a margin.
  const shoot = async (state, selectors) => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(work, label + '-' + width + '-' + state + '.png');
    await page.screenshot({ path: file, scale: 'css', caret: 'initial' });
    const crop = await page.evaluate((selectors) => {
      const rects = selectors.flatMap((s) => [...document.querySelectorAll(s)].map((n) => n.getBoundingClientRect())).filter((r) => r.width && r.height);
      if (!rects.length) return null;
      const left = Math.max(0, Math.min(...rects.map((r) => r.left)) - 16), top = Math.max(0, Math.min(...rects.map((r) => r.top)) - 16);
      const right = Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + 16), bottom = Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + 16);
      return Math.round(right - left) + 'x' + Math.round(bottom - top) + '+' + Math.round(left) + '+' + Math.round(top);
    }, selectors);
    if (crop) fs.writeFileSync(file.replace(/\.png$/, '.crop'), crop);
  };
  try {
    await page.setViewportSize({ width, height: 820 });
    await row('pin/a-core').waitFor();
    await board.focus();
    await page.evaluate(() => __ws.command('reset'));

    // 1. The board at rest: docks under their cards, the counted row, the free entry; the whole board where it fits.
    assert.equal((await thing(timer).locator('.dock-more').innerText()).trim(), '2 more');
    if (width >= 720) {
      await page.keyboard.press('f');
      await quiet();
      await shoot('rest', ['.board-plane > [data-board-key]']);
    } else {
      await frame('[data-board-key="' + timer + '"]');
      await shoot('rest', ['.project-board']);
    }

    // 2. A docked row selected: its detail opens in place over what lies beneath.
    await board.focus();
    await page.evaluate(() => __ws.command('reset'));
    await frame('[data-board-key="' + timer + '"]');
    await row('pin/a-core').locator('.dock-entry').click();
    await row('pin/a-core').locator('.entry-open .entry-detail').waitFor();
    await shoot('docked', ['[data-board-key="' + timer + '"] > .board-card', '[data-dock-key="pin/a-core"] .entry-open']);

    // The free entry selected: the hairline joins it to its part, its detail opens in place.
    await board.focus();
    await page.keyboard.press('Escape');
    if (width >= 720) {
      await page.keyboard.press('f');
      await quiet();
    } else await frame('[data-board-key="pin/h-checks"]', 8, 160);
    await thing('pin/h-checks').locator('.board-card').click({ position: { x: 4, y: 4 } });
    // A tie straight across has no height, so it is waited for as drawn rather than as a box.
    await page.locator('.board-tie').waitFor({ state: 'attached' });
    await shoot('free', ['[data-board-key="' + timer + '"] > .board-card', '[data-board-key="pin/h-checks"]', '[data-board-key="pin/h-checks"] .entry-open']);

    // 3. The List closed: the open points' row above the parts.
    await board.focus();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'List', exact: true }).click();
    const points = page.locator('[data-outline=points]');
    await points.waitFor();
    assert.equal(await points.getAttribute('aria-expanded'), 'false');
    await shoot('list', ['.part-list table']);

    // 4. "Open points" open, one point selected with its evidence.
    await points.click();
    const first = page.locator('.outline-points [data-element="challenge/' + point(10) + '"]');
    await first.locator('.plan-line').click();
    await first.locator('.entry-detail').waitFor();
    await shoot('points', ['[data-outline=points]', '.outline-points']);

    // 5. Show on board from a docked note in the List: the board frames the timer, selects the note and rings its row.
    const part = page.locator('[data-outline=part][data-key="' + timer + '"]');
    await part.focus();
    await page.keyboard.press('ArrowRight');
    const content = page.locator('[data-outline-content="' + timer + '"]');
    await content.locator('.part-section[aria-label="Notes"] .section-toggle').click();
    const note = content.locator('[data-element="pin/c-waiting"]');
    await note.locator('.plan-line').click();
    await note.locator('.entry-detail').waitFor();
    // The ring stands without fading where motion is reduced, so the picture holds it.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await note.getByRole('button', { name: 'Show on board', exact: true }).click();
    await page.locator('[data-dock-key="pin/c-waiting"][data-ring].selected').waitFor();
    await shoot('shown', ['[data-board-key="' + timer + '"] > .board-card', '[data-dock-key="pin/c-waiting"]', '[data-dock-key="pin/c-waiting"] .entry-open']);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // 6. The part view of the cue sheet with a point selected: its evidence under its sentence.
    await page.getByRole('button', { name: 'List', exact: true }).click();
    const cue = page.locator('[data-outline=part][data-key="' + sheet + '"]');
    await cue.focus();
    await page.keyboard.press('Enter');
    const section = page.locator('.part-section[aria-label="Challenges"]');
    await section.locator('.section-toggle').click();
    const words = section.locator('.challenge-point').filter({ hasText: 'skipped scene' }).locator('.challenge-words');
    await words.click();
    await section.locator('.challenge-says .entry-detail').waitFor();
    await shoot('part', ['.part-section[aria-label="Challenges"]']);
  } finally {
    await page.context().close();
  }
}

const sheets = [
  ['The board at rest: five pins docked under the timer, two under the cue sheet, one free entry', 'rest', 560],
  ['A docked row selected: its detail opens in place under its sentence', 'docked', 560],
  ['A free entry selected: the hairline to its part, its detail in place', 'free', 560],
  ['The List closed: the open points above the parts', 'list', 360],
  ['Open points opened: one point selected with its evidence', 'points', 560],
  ['Right after Show on board: the timer framed, the docked note selected and ringed', 'shown', 560],
  ['The part view of the cue sheet: a selected point with its evidence', 'part', 560],
];

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-join-'));
  const server = await serve(path.join(__dirname, '../ui/dist'));
  try {
    for (const [label, type] of Object.entries({ chromium, webkit })) {
      const browser = await type.launch();
      try {
        for (const width of widths) {
          await photograph(browser, server.url, width, label, work);
          console.log(label, width, 'photographed');
        }
      } finally {
        await browser.close();
      }
    }
    const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
    const font = process.env.TASKTAP_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
    const col = 600, pad = 14;
    for (const [index, [title, state, cell]] of sheets.entries()) {
      const compose = ['-size', col * 3 + pad * 4 + 'x' + (70 + 2 * (cell + 38) + 8), 'xc:#121317', '-font', font, '-fill', '#e6e7eb', '-pointsize', '22', '-annotate', '+14+30', title, '-pointsize', '15'];
      for (const [row, label] of ['chromium', 'webkit'].entries()) {
        for (const [column, width] of widths.entries()) {
          const x = pad + (col + pad) * column, y = 66 + row * (cell + 38);
          const input = path.join(work, label + '-' + width + '-' + state + '.png');
          const bound = input.replace(/\.png$/, '.crop');
          const tile = path.join(work, 'tile-' + state + '-' + label + '-' + width + '.png');
          magick(input, ...(fs.existsSync(bound) ? ['-crop', fs.readFileSync(bound, 'utf8').trim(), '+repage'] : []),
            '-filter', 'Lanczos', '-resize', col + 'x' + cell + '>', '-background', '#0a0a0b', '-gravity', 'center', '-extent', col + 'x' + cell, tile);
          compose.push(tile, '-geometry', '+' + x + '+' + y, '-composite', '-annotate', '+' + x + '+' + (y - 8), (label === 'webkit' ? 'WebKit' : 'Chromium') + '   ' + width + ' px');
        }
      }
      const dest = path.join(out, 'join-sheet-' + (index + 1) + '.jpg');
      for (const q of [88, 80, 72, 64, 56]) {
        magick(...compose, '-strip', '-quality', String(q), dest);
        if (fs.statSync(dest).size < 400000) break;
      }
      console.log(dest);
    }
    if (process.env.TASKTAP_JOIN_KEEP) console.log('Pictures kept in ' + work);
    else fs.rmSync(work, { recursive: true, force: true });
  } finally {
    await server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
