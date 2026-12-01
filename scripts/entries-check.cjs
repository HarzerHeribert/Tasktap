// “Board order”, package Entries (D1, D2): an entry on the board is one sentence and stays with its part. A part with
// five docked pins (three rows and the counted row), a part with two (a file and a picture), one free entry joined to
// its part, and the real findings of the comment scan as long detail. Run with --webkit for the other engine and with
// --pictures <dir> to keep each state as a picture (scripts/entries-sheets.cjs arranges them).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { visit } = require('./state-pictures.cjs');
const { serve } = require('./motion-pages.cjs');

const pictures = process.argv.includes('--pictures') ? process.argv[process.argv.indexOf('--pictures') + 1] : null;
const timer = 'part/timer', list = 'part/list';
const note = (key, part, agent, says, words, extra = {}) =>
  ({ key, part, x: 0, y: 0, ...extra, pin: { says, agent, body: { kind: 'note', words: words ?? says } } });
const picture = (key, part, agent, says, file) => ({ key, part, x: 0, y: 0, pin: { says, agent, body: { kind: 'picture', file } } });
// Copied from the comment scan of 1 December 2026 (docs/backlog/comment-scan-2026-12-01.md in the main checkout).
const core = `**1. Cursor support was written from reading Cursor's code and has never run a real signed-in turn.**
- \`core/src/agents/cursor.rs:2\`: "NOT yet run signed in … no payload here was recorded from a turn."
- \`core/src/agents/cursor.rs:205\`: the trust dialog's words are "read from its code, not seen".
- \`core/tests/cursor.rs:9\`: the tests use "made-up values".
- \`core/tests/agents.rs:327\`: the Codex interrupt input is "as Codex 0.169 describes its input (not recorded)".
- To do: run each with a real signed-in session, record what the tool really sends, replace the made-up values. Needs a signed-in Cursor on this Mac.

**2. Ten agents are switched off on Windows only because none of them was ever run there.**
- Copilot (\`core/src/agents/copilot.rs:183\`), OpenCode (\`opencode.rs:153\`), Pi (\`pi.rs:194\`), Qwen Code, Goose, Crush and Droid (\`dialect.rs:501\`), Cursor (\`cursor.rs:110\`), Antigravity (\`antigravity.rs:228\`), Aider (\`core/tests/plain.rs:96\`).
- Each says: "Not there yet: nothing of it has been run on Windows."
- To do: run each on the Windows machine with a real model behind it and switch on what works. The owner offered a proxy on this Mac to Google Vertex, used sparingly.

**3. Windows work is postponed in words in three places.**
- \`core/src/sys.rs:137\`: restoring a terminal's state and interrupting it do nothing on Windows; it "waits for the Windows phase".
- \`host/scripts/smoke.ps1:22\`: the Windows end-to-end check leaves out speech, splits, sheets, Settings and pictures: "not here yet".
- \`host/src/main.rs:7\`: "Windows shows no frame yet". Possibly out of date; other code handles previews on Windows.
- \`core/tests/terminals.rs:579\` passes silently when \`conpty.dll\` is missing. The memory limits in \`terminals.rs:2116\` and \`streams.rs:25\` are never checked on Windows.
- To do: build what is missing, or delete the comment where the work is already done.

**4. Some comments wait for something that has long happened, and one announces assertions that are not there.**
- \`scripts/words-check.cjs:34\` announces "Assertions that hold once the named package … is joined". No assertions follow.
- \`core/tests/questions.rs:283\`: "Isolation arrives in Phase 3; until then …".
- \`core/proto/tests/project/wire.rs:130\`: "while package 1 builds the reader".
- \`scripts/z-shell-native.cjs:2\`: "until A's launcher does so".
- To do: write the missing assertions, switch each test to the real path, delete the comment.`;
const windows = `- Copilot (\`core/src/agents/copilot.rs:183\`), OpenCode (\`opencode.rs:153\`), Pi (\`pi.rs:194\`), Qwen Code, Goose, Crush and Droid (\`dialect.rs:501\`), Cursor (\`cursor.rs:110\`), Antigravity (\`antigravity.rs:228\`), Aider (\`core/tests/plain.rs:96\`).
- Each says: "Not there yet: nothing of it has been run on Windows."
- To do: run each on the Windows machine with a real model behind it and switch on what works.`;
const waiting = `- scripts/words-check.cjs:34 announces "Assertions that hold once the named package … is joined". No assertions follow.
- core/tests/questions.rs:283: "Isolation arrives in Phase 3; until then …".
- core/proto/tests/project/wire.rs:130: "while package 1 builds the reader".
- scripts/z-shell-native.cjs:2: "until A's launcher does so".
- To do: write the missing assertions, switch each test to the real path, delete the comment.`;
const limits = `- \`ui/src/workspace/preview.tsx:36\`: a size cap that is "enough for any report".
- \`ui/vite.config.ts:10\`: "one file is fine in an app".
- To do: measure each once and write the number down, or drop the claim.`;
const forgiving = `- \`scripts/same-look.cjs:259\` takes a failed picture once more; at \`:271\` two builds count as the same "when any of the four pairs is".
- \`scripts/subpixel-check.cjs:134\` passes over shapes a software renderer does not draw.
- \`host/scripts/smoke.sh:1315\` waits ten seconds for a server and carries on either way.
- To do: for each, make the cause go away or make the check fail.`;
const file = '.tasktap/project/board/files/7c1e94b2/comment-scan-2026-12-01.md';

function scene(writes) {
  return (s) => {
    const { plan } = s;
    plan.board = plan.board.filter((i) => !i.pin);
    plan.board.find((i) => i.key === list).y = 540;
    plan.board.push(
      note('pin/a-core', timer, 'codex', 'Four kinds of comments in the core excuse work that was not done.', core),
      note('pin/b-windows', timer, 'claude', 'Ten agents are switched off on Windows because none was ever run there.', windows),
      note('pin/c-waiting', timer, 'codex', 'Some comments wait for something that has long happened.', waiting),
      note('pin/d-limits', timer, 'claude', 'A few limits are defended without a measurement.', limits),
      note('pin/e-link', timer, null, 'https://example.org/cues'),
      picture('pin/f-scan', list, 'claude', 'The comment scan of 1 December lists every finding.', file),
      picture('pin/g-stand', list, 'codex', 'The stand shows the cue and the remaining time.', 'timer.svg'),
      note('pin/h-checks', timer, 'claude', 'Several checks forgive their own failures.', forgiving, { x: 800, y: 24, by_person: true }),
    );
    plan.unseen = [...plan.unseen, { at: 'pin/b-windows', record: 'record-new-windows' }, { at: 'pin/d-limits', record: 'record-new-limits' }];
    const base = s.fixtureCall;
    s.fixtureCall = (name, args) => {
      if (name === 'plan.board_write') writes.push(args);
      return base(name, args);
    };
  };
}

// A path, code or address (with the punctuation that touches it) that spans two lines although its line had room for
// all of it: a token broken in its middle.
const whole = (locator) => locator.evaluate((el) => [...el.querySelectorAll('.entry-token')].flatMap((t) => {
  const unit = t.closest('.entry-glued') ?? t;
  const line = unit.parentElement.closest('.entry-text, .entry-item > :last-child, .entry-sentence, .entry-words');
  if (unit.getBoundingClientRect().height <= parseFloat(getComputedStyle(unit).lineHeight) + 1) return [];
  const ruler = unit.cloneNode(true);
  ruler.style.cssText = 'position:absolute;visibility:hidden;display:inline-block;width:max-content;max-width:none';
  for (const part of [ruler, ...ruler.querySelectorAll('*')]) Object.assign(part.style, { whiteSpace: 'nowrap', overflowWrap: 'normal' });
  unit.parentElement.append(ruler);
  const width = ruler.getBoundingClientRect().width;
  ruler.remove();
  return width < line.getBoundingClientRect().width - 1 ? [t.textContent] : [];
}));
const rect = (locator) => locator.evaluate((el) => el.getBoundingClientRect().toJSON());
// The left edge of the first rendered letter, so that a wrapped sentence measures where it starts.
const start = (locator) => locator.evaluate((el) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.textContent.trim()) break;
  const range = document.createRange();
  range.selectNodeContents(walker.currentNode);
  const r = range.getClientRects()[0];
  return { x: r.left, y: r.top };
});

async function check(browser, url, width) {
  const writes = [];
  const page = await visit(browser, url, 'board', 'normal', scene(writes));
  const name = (state) => path.join(pictures, engine.name() + '-' + width + '-' + state + '.png');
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
  // A picture of the board, and beside it the part of the picture that shows the state: the things named, with a margin.
  const shoot = async (state, selectors = []) => {
    if (!pictures) return;
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await board.screenshot({ path: name(state), animations: 'disabled' });
    const crop = await board.evaluate((port, selectors) => {
      const view = port.getBoundingClientRect();
      const rects = selectors.flatMap((s) => [...port.querySelectorAll(s)].map((n) => n.getBoundingClientRect()));
      if (!rects.length) return null;
      const left = Math.max(0, Math.min(...rects.map((r) => r.left)) - view.left - 16);
      const top = Math.max(0, Math.min(...rects.map((r) => r.top)) - view.top - 16);
      const right = Math.min(view.width, Math.max(...rects.map((r) => r.right)) - view.left + 16);
      const bottom = Math.min(view.height, Math.max(...rects.map((r) => r.bottom)) - view.top + 16);
      return Math.round(right - left) + 'x' + Math.round(bottom - top) + '+' + Math.round(left) + '+' + Math.round(top);
    }, selectors);
    if (crop) fs.writeFileSync(name(state).replace(/\.png$/, '.crop'), crop);
  };
  try {
    await page.setViewportSize({ width, height: 820 });
    await thing(timer).waitFor();
    await row('pin/a-core').waitFor();
    await board.focus();
    await page.evaluate(() => __ws.command('reset'));
    assert.equal(await page.locator('.board-plane').getAttribute('data-zoom'), '1');

    // D2: three rows and the counted row under the timer, two rows under the cue sheet, the card's own words unchanged.
    const dock = thing(timer).locator('.board-dock');
    assert.deepEqual(await dock.locator('.dock-row').evaluateAll((rs) => rs.map((r) => r.dataset.dockKey)), ['pin/a-core', 'pin/b-windows', 'pin/c-waiting']);
    assert.equal((await dock.locator('.dock-more').innerText()).trim(), '2 more');
    assert.equal(await thing(list).locator('.dock-row').count(), 2);
    assert.equal(await thing(list).locator('.dock-more').count(), 0);
    assert.doesNotMatch(await thing(timer).locator('.board-card').innerText(), /Cursor|Windows|more/);
    assert.match(await thing(timer).locator('.board-card').innerText(), /2 challenges/);
    // The writer's mark of a new entry folded into the counted row stands at its end, lit.
    assert.equal(await dock.locator('.dock-more .author-mark[data-new]').count(), 1);
    for (const part of [timer, list]) {
      const card = await rect(thing(part).locator('.board-card'));
      const rows = thing(part).locator('.dock-row, .dock-more');
      for (const r of await rows.all()) {
        const box = await rect(r);
        assert.ok(Math.abs(box.left - card.left) < 0.6 && Math.abs(box.width - card.width) < 0.6, 'A docked row has the card\'s width');
      }
      // Marks in one column and sentences in another: every sentence starts at the same place.
      const starts = await Promise.all((await thing(part).locator('.dock-row .entry-sentence, .dock-more .entry-sentence').all()).map(start));
      assert.ok(Math.max(...starts.map((s) => s.x)) - Math.min(...starts.map((s) => s.x)) < 0.6, part + ' sentences start together');
      // At most two lines of a sentence on the board.
      for (const s of await thing(part).locator('.dock-row .entry-sentence').all())
        assert.ok((await s.evaluate((el) => el.getBoundingClientRect().height)) <= 37, 'Two lines at most');
    }
    // The free entry follows its words up to 280 px and stands where the person put it.
    const free = thing('pin/h-checks');
    assert.ok((await rect(free)).width <= 280.5);
    assert.equal(await page.locator('.board-tie').count(), 0, 'No hairline while neither end is selected');
    // The whole board at rest where it fits at a readable size, the timer and its dock where the window is narrow.
    if (width >= 720) {
      await board.focus();
      await page.keyboard.press('f');
      await quiet();
      await shoot('rest', ['[data-board-key]']);
    } else {
      await frame('[data-board-key="' + timer + '"]');
      await shoot('rest', ['[data-board-key="' + timer + '"]']);
    }
    await board.focus();
    await page.evaluate(() => __ws.command('reset'));
    await frame('[data-board-key="' + timer + '"]');

    // D1: selecting a long entry opens its detail in place. Nothing moves, and the board neither scrolls nor jumps.
    const before = await page.evaluate(() => ({
      plane: getComputedStyle(document.querySelector('.board-plane')).transform,
      scroll: [document.querySelector('.project-board').scrollLeft, document.querySelector('.project-board').scrollTop],
      things: [...document.querySelectorAll('[data-board-key], [data-dock-key]')].map((n) => [n.dataset.boardKey ?? n.dataset.dockKey, n.getBoundingClientRect().toJSON()]),
    }));
    const long = row('pin/a-core');
    const rest = await start(long.locator('.dock-entry .entry-sentence'));
    await long.locator('.dock-entry').click();
    const opened = long.locator('.entry-open');
    await opened.waitFor();
    const after = await page.evaluate(() => ({
      plane: getComputedStyle(document.querySelector('.board-plane')).transform,
      scroll: [document.querySelector('.project-board').scrollLeft, document.querySelector('.project-board').scrollTop],
      things: [...document.querySelectorAll('[data-board-key], [data-dock-key]')].map((n) => [n.dataset.boardKey ?? n.dataset.dockKey, n.getBoundingClientRect().toJSON()]),
    }));
    assert.deepEqual(after, before, 'Opening a detail moves nothing on the board');
    const open = await start(opened.locator('.entry-sentence'));
    assert.ok(Math.abs(open.x - rest.x) < 0.6 && Math.abs(open.y - rest.y) < 0.6, 'The opened sentence starts where the row\'s does');
    const detail = opened.locator('.entry-detail');
    await shoot('long', ['[data-board-key="' + timer + '"]', '.entry-open', '[data-board-key="pin/h-checks"]']);
    const size = await detail.evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight, scrolls: el.scrollHeight > el.clientHeight, inner: el.clientWidth }));
    assert.ok(size.w <= 440 && size.h <= 320, 'The detail block is at most 440 by 320: ' + JSON.stringify(size));
    assert.ok(size.scrolls, 'The long detail scrolls inside its block');
    // Paths, file:line references and code stay whole when the line has room for them.
    assert.deepEqual(await whole(detail), [], 'No token breaks in its middle');
    assert.equal(await detail.locator('code.entry-token').filter({ hasText: 'core/src/agents/cursor.rs:205' }).count(), 1);
    assert.match(await detail.innerText(), /delete the comment\.$/);
    assert.equal(await page.locator('.selection-keys').count(), 0, 'A seen entry has no keys to offer');
    // A new entry keeps the key that takes the agent's write back, over the entry.
    await board.focus();
    await page.keyboard.press('Escape');
    await row('pin/b-windows').locator('.dock-entry').click();
    const keys = page.getByRole('group', { name: 'Selection actions' });
    await keys.waitFor();
    assert.ok((await rect(keys)).bottom <= (await rect(row('pin/b-windows').locator('.dock-entry'))).top + 0.5, 'The keys stand over the entry');
    // The counted row opens the part.
    await board.focus();
    await page.keyboard.press('Escape');

    // The file pin: its sentence in the row, its file's name whole as its detail.
    await frame('[data-board-key="' + list + '"]');
    await row('pin/f-scan').locator('.dock-entry').click();
    const fileDetail = row('pin/f-scan').locator('.entry-detail');
    await fileDetail.waitFor();
    assert.equal((await fileDetail.innerText()).trim(), 'comment-scan-2026-12-01.md');
    assert.deepEqual(await whole(fileDetail), [], 'The file name stays whole');
    await row('pin/g-stand').locator('img').evaluate((img) => img.decode());
    await shoot('file', ['[data-board-key="' + list + '"]', '.entry-open']);

    // A free entry and its part are joined by a hairline while either is selected.
    await frame('[data-board-key="' + timer + '"]', width < 600 ? -140 : 16);
    await free.locator('.board-card').click();
    await page.locator('.board-tie').waitFor();
    await free.locator('.entry-open').waitFor();
    await shoot('free', ['[data-board-key="' + timer + '"] > .board-card', '[data-board-key="pin/h-checks"] .entry-open']);
    await thing(timer).locator('.board-card').click({ position: { x: 236, y: 12 } });
    assert.equal(await page.locator('.board-tie').count(), 1);
    await board.focus();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.board-tie').count(), 0);

    // D2: a docked row dragged onto the board becomes a free entry there, placed by the person.
    const drag = async (from, to) => {
      const a = await rect(from), b = to;
      await page.mouse.move(a.left + Math.min(30, a.width / 4), a.top + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 8 });
      await page.mouse.up();
    };
    await frame('[data-board-key="' + timer + '"]');
    const view = await rect(board);
    const card = await rect(thing(timer).locator('.board-card'));
    const drop = { x: Math.min(card.right + 60, view.right - 30), y: Math.min(card.bottom + 200, view.bottom - 30) };
    writes.length = 0;
    await drag(row('pin/c-waiting').locator('.dock-entry'), drop);
    await page.waitForFunction(() => true);
    await assert.doesNotReject(async () => { for (let n = 0; n < 50 && !writes.length; n++) await page.waitForTimeout(40); });
    const freed = writes.at(-1)?.put.find((i) => i.key === 'pin/c-waiting');
    assert.ok(freed && freed.by_person === true && freed.part === timer, 'The dragged row is free and keeps its part: ' + JSON.stringify(freed));
    // Dragged back onto its part, the free entry docks again.
    writes.length = 0;
    await board.focus();
    if (width < 600) for (const step of ['smaller', 'smaller']) await page.evaluate((step) => __ws.command(step), step);
    await frame('[data-board-key="' + timer + '"]', 8);
    const back = await rect(thing(timer).locator('.board-card'));
    await drag(free.locator('.board-card'), { x: back.left + back.width / 2, y: back.top + 20 });
    for (let n = 0; n < 50 && !writes.length; n++) await page.waitForTimeout(40);
    const docked = writes.at(-1)?.put.find((i) => i.key === 'pin/h-checks');
    assert.ok(docked && docked.part === timer && !docked.by_person, 'Dropped on its part, the entry docks: ' + JSON.stringify(docked));

    // Double-click or Return on the counted row opens the part; there the selected note shows its detail under its sentence.
    await board.focus();
    await page.keyboard.press('Escape');
    await page.evaluate(() => __ws.command('reset'));
    await frame('[data-board-key="' + timer + '"] .dock-more', 16, 200);
    if (width === 720) {
      await dock.locator('.dock-more').focus();
      await page.keyboard.press('Enter');
    } else await dock.locator('.dock-more').dblclick();
    const notes = page.getByRole('region', { name: 'Notes', exact: true });
    await notes.waitFor();
    await notes.locator('.section-toggle').click();
    const pinRow = page.locator('.part-pin[data-board-key="pin/a-core"]');
    assert.equal((await pinRow.locator('.pin-line').innerText()).trim(), 'Four kinds of comments in the core excuse work that was not done.');
    assert.equal(await page.locator('.part-pin .entry-detail').count(), 0, 'Detail shows only for the selected row');
    await pinRow.locator('.pin-line').click();
    await pinRow.locator('.entry-detail').waitFor();
    assert.equal(await page.locator('.part-pin .entry-detail').count(), 1);
    const lines = await page.locator('.part-pin .pin-line .entry-sentence').evaluateAll((ss) => ss.map((s) => s.getBoundingClientRect().left));
    assert.ok(Math.max(...lines) - Math.min(...lines) < 0.6, 'Part view sentences start together');
    if (pictures) {
      await page.mouse.move(0, 0);
      await page.locator('.part-section[data-tool="note"]').screenshot({ path: name('part'), animations: 'disabled' });
    }
    // The pin editor holds the sentence and the detail in fields of their own: a changed sentence keeps the detail.
    await pinRow.getByRole('button', { name: 'Change', exact: true }).click();
    const sentenceField = pinRow.getByRole('textbox', { name: 'Sentence', exact: true });
    assert.equal(await sentenceField.inputValue(), 'Four kinds of comments in the core excuse work that was not done.');
    assert.equal(await pinRow.getByRole('textbox', { name: 'Detail', exact: true }).inputValue(), core);
    await sentenceField.fill('Four kinds of comments excuse work that was not done.');
    writes.length = 0;
    await sentenceField.press('Enter');
    for (let n = 0; n < 50 && !writes.length; n++) await page.waitForTimeout(40);
    const changed = writes.at(-1)?.put.find((i) => i.key === 'pin/a-core');
    assert.ok(changed?.pin.says === 'Four kinds of comments excuse work that was not done.' && changed.pin.body.words === core,
      'A changed sentence keeps the detail: ' + JSON.stringify(changed?.pin));
    assert.deepEqual(page.errors, []);
  } catch (e) {
    const failure = path.join(require('node:os').tmpdir(), 'entries-failure-' + engine.name() + '-' + width + '.png');
    await page.screenshot({ path: failure }).catch(() => {});
    console.error('The page at the failure: ' + failure, page.errors);
    throw e;
  } finally {
    await page.context().close();
  }
}

async function main() {
  if (pictures) fs.mkdirSync(pictures, { recursive: true });
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    for (const width of [360, 720, 1180]) {
      await check(browser, server.url, width);
      console.log(engine.name(), width, 'entries on the board passed');
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { scene };
