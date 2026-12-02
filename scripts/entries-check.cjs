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
const { PNG } = require('playwright-core/lib/utilsBundle');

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

/** A photograph of the page, decoded, with the device pixels per CSS pixel. */
async function photograph(page) {
  const png = PNG.sync.read(await page.screenshot());
  return { png, scale: png.width / page.viewportSize().width };
}
/** Every pixel inside `box` (CSS px) is painted: none is left transparent. */
function painted({ png, scale }, box, label) {
  let n = 0;
  for (let y = Math.max(0, Math.ceil(box.top * scale)); y < Math.min(png.height, Math.floor(box.bottom * scale)); y++)
    for (let x = Math.max(0, Math.ceil(box.left * scale)); x < Math.min(png.width, Math.floor(box.right * scale)); x++)
      if (png.data[(y * png.width + x) * 4 + 3] < 255) n++;
  assert.equal(n, 0, label + ': ' + n + ' pixels of the board are transparent');
}
/** The pixels of `box` that differ from `ground` by more than `tolerance` in a channel, leaving out `skip`. */
function strays({ png, scale }, box, ground, skip, tolerance = 6) {
  let n = 0;
  for (let y = Math.ceil((box.top + 1) * scale); y < Math.floor((box.bottom - 1) * scale); y++)
    for (let x = Math.ceil((box.left + 1) * scale); x < Math.floor((box.right - 1) * scale); x++) {
      if (x >= skip.left * scale && x <= skip.right * scale && y >= skip.top * scale && y <= skip.bottom * scale) continue;
      const at = (y * png.width + x) * 4;
      if (png.data[at + 3] < 255 || [0, 1, 2].some((c) => Math.abs(png.data[at + c] - ground[c]) > tolerance)) n++;
    }
  return n;
}
const pixel = ({ png, scale }, x, y) => { const at = (Math.round(y * scale) * png.width + Math.round(x * scale)) * 4; return [...png.data.subarray(at, at + 3)]; };

// Fault of 1 December 2026, the real project in WebKit: an opaque square stood over the name "Core" on a card framed
// large. WebKit paints an element with a CSS filter inside the board's scaled plane (a lit writer's mark glowed with a
// drop shadow) as a transparent square at the plane's origin, which lay over that card's name. At every zoom a card can
// be framed at, and for every part card: the board is painted everywhere, and with the name's letters and mark taken
// away its place shows the card's own ground and nothing else.
const ZOOMS = [0.5, 1, 1.5, 2.5, 5];
async function namesClear(page, board) {
  await page.mouse.move(0, 0);
  // A filter inside a drawing (an SVG group's own filter) is the drawing's business; a box with a CSS filter is not.
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.board-plane *')].filter((e) => !(e instanceof SVGElement) || e instanceof SVGSVGElement).flatMap((e) =>
    [null, '::before', '::after'].filter((p) => getComputedStyle(e, p).filter !== 'none').map((p) => String(e.className?.baseVal ?? e.className) + (p ?? '')))),
  [], 'Nothing inside the board plane carries a CSS filter');
  await page.addStyleTag({ content: '.project-board[data-name-probe] .board-card[data-part] > .glance > .glance-name { color: transparent !important; } .project-board[data-name-probe] .board-card[data-part] > .glance > .glance-name .author-mark { visibility: hidden !important; }' });
  const wheel = (init) => board.evaluate((port, init) => {
    const v = port.getBoundingClientRect();
    port.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: v.left + v.width / 2, clientY: v.top + v.height / 2, ...init }));
  }, init);
  const frame = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  // The camera's zoom about the board's middle, then the plane's origin or a card's name in the middle.
  const zoom = async (z) => wheel({ ctrlKey: true, deltaY: -Math.log(z / Number(await page.locator('.board-plane').getAttribute('data-zoom'))) / 0.009 });
  const centre = async (selector) => {
    const d = await board.evaluate((port, selector) => {
      // A name's own extent (its mark and letters), not the line it stands on.
      const el = port.querySelector(selector), range = document.createRange();
      range.selectNodeContents(el);
      const v = port.getBoundingClientRect(), r = el.matches('strong') ? range.getBoundingClientRect() : el.getBoundingClientRect();
      return { x: (r.left + r.right) / 2 - (v.left + v.width / 2), y: (r.top + r.bottom) / 2 - (v.top + v.height / 2) };
    }, selector);
    await wheel({ deltaX: d.x, deltaY: d.y });
    await frame();
  };
  // The names in full view: the name's letters and its mark, not under the zoom bar or the tool tray.
  const names = () => board.evaluate((port) => {
    const v = port.getBoundingClientRect(), bar = port.querySelector('.board-zoom[data-shown]')?.getBoundingClientRect();
    const tray = port.parentElement.querySelector('.tool-tray')?.getBoundingClientRect();
    const meets = (a, b) => b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return [...port.querySelectorAll('.board-plane .board-card[data-part] > .glance > .glance-name')].map((strong) => {
      const range = document.createRange();
      range.selectNodeContents(strong);
      const r = range.getBoundingClientRect(), mark = strong.querySelector('.author-mark')?.getBoundingClientRect(), card = strong.closest('.board-card').getBoundingClientRect();
      const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      const pad = 6;
      return { key: strong.closest('.board-card').dataset.part, box, fits: r.width <= v.width - 8 && r.height <= v.height - 8,
        mark: mark ? { left: mark.left - pad, top: mark.top - pad, right: mark.right + pad, bottom: mark.bottom + pad } : { left: 0, top: 0, right: 0, bottom: 0 },
        // The card's own ground just before the name, in the card's padding.
        ground: { x: r.left - 3, y: (r.top + r.bottom) / 2 },
        shown: r.left - 3 >= v.left && r.right <= v.right && r.top >= v.top && r.bottom <= v.bottom && card.left < r.left - 3 && !meets(r, bar) && !meets({ ...r, left: r.left - 3 }, tray) };
    });
  });
  const view = await rect(board);
  const keys = await page.locator('.board-plane .board-card[data-part]').evaluateAll((cs) => cs.map((c) => c.dataset.part));
  const checked = [];
  for (const z of ZOOMS) {
    await zoom(z);
    await page.evaluate(() => document.querySelector('.board-plane').dataset.zoom).then((now) => assert.ok(Math.abs(now - z) < 0.01, 'The camera stands at ' + z));
    await centre('.board-plane');
    painted(await photograph(page), view, 'The plane\'s origin in view at ' + z);
    const seen = new Set();
    for (const key of keys) {
      if (seen.has(key)) continue;
      await centre('.board-card[data-part="' + key + '"] > .glance > .glance-name');
      const before = await photograph(page);
      painted(before, view, key + ' in view at ' + z);
      const here = (await names()).filter((n) => n.shown);
      const own = (await names()).find((n) => n.key === key);
      if (own.fits) assert.ok(here.some((n) => n.key === key), key + '\'s name stands whole in view at ' + z + ': ' + JSON.stringify(own) + ' in ' + JSON.stringify(view));
      await board.evaluate((port) => { port.dataset.nameProbe = ''; });
      await frame();
      const bare = await photograph(page);
      await board.evaluate((port) => { delete port.dataset.nameProbe; });
      for (const n of here) {
        const stray = strays(bare, n.box, pixel(bare, n.ground.x, n.ground.y), n.mark);
        assert.equal(stray, 0, 'Something lies over the name of ' + n.key + ' at ' + z + ': ' + stray + ' pixels');
        seen.add(n.key);
        checked.push(n.key + '@' + z);
      }
    }
  }
  await page.evaluate(() => __ws.command('reset'));
  return checked;
}

// Fault of 1 December 2026: the purpose card cut its lines in the middle of a letter. A line too long for the card ends
// in an ellipsis after its last whole word; selected, or framed by the camera, the card shows every line whole.
async function purposeLines(browser, url, width) {
  const page = await visit(browser, url, 'board', 'longest');
  try {
    await page.setViewportSize({ width, height: 820 });
    const board = page.locator('.project-board');
    const card = page.locator('.board-plane > [data-board-key="purpose"]');
    await card.locator('.card-words').first().waitFor();
    await page.mouse.move(0, 0);
    await board.focus();
    await page.evaluate(() => __ws.command('reset'));
    await page.waitForTimeout(100);
    const lines = () => card.locator('.card-words').evaluateAll((ws) => ws.map((w) => {
      const b = w.getBoundingClientRect(), ruler = document.createElement('span');
      ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:' + getComputedStyle(w).font;
      ruler.textContent = '…';
      document.body.append(ruler);
      const ellipsis = ruler.getBoundingClientRect().width;
      ruler.remove();
      return { cut: w.scrollWidth > w.clientWidth + 1, box: { left: b.left, top: b.top, right: b.right, bottom: b.bottom }, ellipsis,
        line: parseFloat(getComputedStyle(w).lineHeight), words: [...w.children].map((c) => [getComputedStyle(c).display, c.getBoundingClientRect().right]) };
    }));
    const rest = await lines();
    assert.ok(rest.some((l) => l.cut), 'A line of the longest purpose is too long for the card');
    const shot = await photograph(page);
    const cardBox = await rect(card.locator('.board-card'));
    for (const l of rest.filter((l) => l.cut)) {
      assert.ok(l.words.every(([display]) => display === 'inline-block'), 'Each word is one piece the ellipsis hides whole');
      // The ink of the line ends with the ellipsis right after a whole word, never with a letter cut at the card's edge.
      const ground = pixel(shot, cardBox.left + 6, (l.box.top + l.box.bottom) / 2);
      let ink = l.box.left;
      for (let x = l.box.left; x < l.box.right; x += 1 / shot.scale) {
        for (let y = l.box.top + 1; y < l.box.bottom - 1; y += 1 / shot.scale) {
          const p = pixel(shot, x, y);
          if (p.some((c, i) => Math.abs(c - ground[i]) > 40)) { ink = x; break; }
        }
      }
      assert.ok(ink < l.box.right - 1, 'The line\'s ink stops before the card\'s edge: ' + ink + ' of ' + l.box.right);
      const word = l.words.map(([, right]) => right).filter((right) => right + l.ellipsis <= l.box.right + 0.5);
      assert.ok(word.some((right) => ink >= right + l.ellipsis * 0.3 && ink <= right + l.ellipsis + 1.5),
        'The line ends with an ellipsis after a whole word: ink to ' + ink + ', words end at ' + word.join(', '));
    }
    // Selected, the card shows its lines whole.
    const whole = async (label) => {
      const shown = await lines();
      for (const [i, l] of shown.entries()) {
        assert.ok(!l.cut, label + ': line ' + i + ' shows whole');
        if (rest[i].cut) assert.ok(l.box.bottom - l.box.top > l.line * 1.5, label + ': line ' + i + ' wraps');
      }
    };
    const cardRect = await rect(card.locator('.board-card'));
    await page.mouse.click(cardRect.left + 10, cardRect.top + 6);
    await page.waitForFunction(() => document.querySelector('.board-plane > [data-board-key="purpose"]').classList.contains('selected'));
    await whole('Selected');
    await board.focus();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.board-plane > [data-board-key="purpose"]').classList.contains('selected'));
    assert.ok((await lines()).some((l) => l.cut), 'Left again, the lines are cut');
    // Reached with the keyboard from outside the view, the camera frames the card: its lines show whole, in the middle
    // of the board, and the board itself has not scrolled.
    await board.evaluate((port) => port.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 3000 })));
    await board.focus();
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('.board-plane > [data-board-key="purpose"]').hasAttribute('data-framed'));
    // The card grows whole and the camera frames it again: wait until the camera rests.
    await page.evaluate(() => new Promise((done) => {
      let last = '', still = 0;
      const tick = () => {
        const now = getComputedStyle(document.querySelector('.board-plane')).transform;
        still = now === last ? still + 1 : 0;
        last = now;
        if (still >= 4) done(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    await whole('Framed');
    const framed = await board.evaluate((port) => {
      const v = port.getBoundingClientRect(), r = port.querySelector('.board-plane > [data-board-key="purpose"]').getBoundingClientRect();
      return { scroll: [port.scrollLeft, port.scrollTop], inside: r.top >= v.top - 0.5 && r.bottom <= v.bottom + 0.5 };
    });
    assert.deepEqual(framed, { scroll: [0, 0], inside: true }, 'The framed card stands whole in the board, which has not scrolled');
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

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
    // “Same page”, 3.5: the card counts its open points in words in its line of counts.
    assert.match(await thing(timer).locator('.board-card').innerText(), /2 open points/);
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
    // The docked rows' marks are lit (two new entries): nothing lies over a part's name at any zoom.
    assert.ok((await page.locator('.board-plane .author-mark[data-new]').count()) > 0, 'Lit marks stand on the board');
    const names = await namesClear(page, board);
    assert.ok(names.length >= ZOOMS.length, 'Names checked: ' + names.join(' '));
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
    // A tie straight across has no height, so it is waited for as drawn rather than as a box.
    await page.locator('.board-tie').waitFor({ state: 'attached' });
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
    await drag(free.locator('.board-card'), { x: back.left + back.width / 2, y: back.top + back.height / 2 });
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
      await purposeLines(browser, server.url, width);
      console.log(engine.name(), width, 'purpose lines passed');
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
