// Before-and-after sheets of the owner's first try of the board (y-board), at most eight, each under 300 kB:
// output/rebuild/y-board-sheet-N.jpg. "Before" is the window as main had it (14666fea), built into a folder of its own:
//   git archive 14666fea ui core/proto/protocol.ts | tar -x -C <dir> && ln -s $PWD/ui/node_modules <dir>/ui/ \
//     && (cd <dir>/ui && npx vite build)
// and named with BEFORE_DIST=<dir>/ui/dist. Film frames come from scripts/y-board-films.cjs
// (output/rebuild/y-board-frames/), and the read-back text from the same run.
// usage: BEFORE_DIST=<dir>/ui/dist node scripts/y-board-sheets.cjs
const { temporaryFolder } = require('./test-folder.cjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { webkit } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { serve } = require('./motion-pages.cjs');
const root = path.resolve(__dirname, '..');
const frames = path.join(root, 'output/rebuild/y-board-frames');
const work = temporaryFolder(path.join(os.tmpdir(), 'y-board-sheets-'));
const before = process.env.BEFORE_DIST;
if (!before || !fs.existsSync(before)) throw Error('Name the before build with BEFORE_DIST (see the head of this file).');

async function shoot(browser, dist, name, { screen = 'board', state = 'many', width = 1180, height = 760, act, clip } = {}) {
  const server = await serve(dist);
  try {
    const page = await visit(browser, server.url, screen, state, () => {}, undefined);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    if (act) await act(page);
    await page.waitForTimeout(350);
    const file = path.join(work, name + '.png');
    const box = clip ? await clip(page) : undefined;
    await page.screenshot({ path: file, clip: box, animations: 'disabled', caret: 'hide' });
    await page.context().close();
    return file;
  } finally {
    await server.close();
  }
}
const both = async (browser, name, options) => [await shoot(browser, before, name + '-before', options), await shoot(browser, path.join(root, 'ui/dist'), name + '-after', options)];
const frame = (film, n) => {
  const dir = path.join(frames, film);
  const all = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  const pick = n < 0 ? all.at(n) : all[Math.min(n, all.length - 1)];
  return pick ? path.join(dir, pick) : null;
};

/** One sheet: a heading and figures with captions, laid out in columns, photographed as a JPEG under 300 kB. */
async function sheet(browser, n, title, figures, columns = 2) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#0a0a0b;color:#f2f2f3;font:14px/1.4 -apple-system,system-ui,sans-serif;width:${1400 - 48}px}
    h1{font-size:20px;margin:0 0 16px;font-weight:600}
    .grid{display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:16px 16px}
    figure{margin:0}figure img{width:100%;display:block;border:1px solid #33343a}
    figcaption{margin-top:6px;color:#a3a4aa}figcaption b{color:#f2f2f3;font-weight:600}
    pre{margin:0;padding:12px;border:1px solid #33343a;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;color:#c4c5cb}
  </style><h1>${esc(title)}</h1><div class="grid">${figures
    .filter((f) => f.img || f.text)
    // A WebKit film draws the page at nine tenths of its frame: the frame is cut to the page.
    .map((f) => `<figure style="${f.span ? 'grid-column:1/-1' : ''}">${f.img ? (/-webkit\//.test(f.img) ? `<div style="aspect-ratio:576/342;overflow:hidden;border:1px solid #33343a"><img style="width:111.12%;border:0" src="file://${f.img}"></div>` : `<img src="file://${f.img}">`) : `<pre>${esc(f.text)}</pre>`}<figcaption>${f.caption}</figcaption></figure>`)
    .join('')}</div>`;
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const file = path.join(work, 'sheet-' + n + '.html');
  fs.writeFileSync(file, html);
  await page.goto('file://' + file);
  await page.waitForTimeout(300);
  const out = path.join(root, 'output/rebuild/y-board-sheet-' + n + '.jpg');
  for (const quality of [72, 60, 50, 40, 32]) {
    await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality });
    if (fs.statSync(out).size < 300_000) break;
  }
  await page.close();
  console.log(path.relative(root, out), Math.round(fs.statSync(out).size / 1000) + ' kB');
}

(async () => {
  const browser = await webkit.launch();
  try {
    const selectPurpose = async (page) => page.locator('[data-board-key=purpose] .board-card').press('Space');
    // 1. No standing row under the board; the selection's keys at the selection.
    const [b1180, a1180] = await both(browser, 'board-1180', { act: selectPurpose });
    const [b360, a360] = await both(browser, 'board-360', { width: 360, act: selectPurpose });
    await sheet(browser, 1, 'Section 1. No standing row under the board: the selection\'s keys stand at the selection', [
      { img: b1180, caption: '<b>Before</b>: a row under the board with New part … Project details and Fit F, at every moment.' },
      { img: a1180, caption: '<b>After</b>: the board takes the room; the purpose\'s keys float above the purpose card. Open part is a double-click or Return.' },
      { img: b360, caption: '<b>Before</b>, 360 px: the row scrolls sideways under the board.' },
      { img: a360, caption: '<b>After</b>, 360 px: the keys at the card, the board to the Composer.' },
    ], 4);
    // 2. The zoom control and Undo, situational.
    const zoomed = async (page) => {
      const r = await page.locator('.project-board').boundingBox();
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.keyboard.down('Meta'); await page.mouse.wheel(0, 30); await page.keyboard.up('Meta');
    };
    const rest = await shoot(browser, path.join(root, 'ui/dist'), 'zoom-rest', {});
    const zoom = await shoot(browser, path.join(root, 'ui/dist'), 'zoom-shown', { act: zoomed });
    await sheet(browser, 2, 'Section 1. Controls that come with their situation', [
      { img: rest, caption: '<b>At rest</b>: no zoom control and no row; F fits at any time.' },
      { img: zoom, caption: '<b>While zooming</b> (Command-scroll, pinch, ⌘= ⌘-, or a pan): the zoom bar, the percentage and Fit F in the lower right. It leaves 1.5 s after the gesture.' },
      { img: frame('y-board-zoom-webkit', 3), caption: 'WebKit film, zooming with the real wheel.' },
      { img: frame('y-board-zoom-webkit', 7), caption: 'Same film 1.5 s later: the control has left.' },
      { img: frame('y-board-shapes-webkit', -1), caption: 'After an edit: <b>Undo ⌘Z</b> stands at the lower left for five seconds; a selected shape shows its colours and weights at the selection.' },
      { img: frame('y-board-zoom-native', 2), caption: 'Native window, real Command-scroll: the same control.' },
    ], 2);
    // 3. The tool rail: hover moves nothing; a compact hint.
    const hoverPen = async (page) => { await page.locator('.tool-tray [data-tool=pen]').hover(); await page.waitForTimeout(700); };
    const [hb, ha] = await both(browser, 'rail', { act: hoverPen });
    await sheet(browser, 3, 'Section 2. Resting on a tool: the drawing plays in its key, a compact hint, the board stays put', [
      { img: hb, caption: '<b>Before</b>: a large example opens beside the rail and the board shrinks by its width and fits again: every card jumps (native, real pointer: the board went from 984 to 660 px wide, the purpose card from x 371 to 636).' },
      { img: ha, caption: '<b>After</b>: the hint gives the name, the key cap and one line of what Pen makes; the cards keep their place to the pixel (native, WebKit and Chromium checks).' },
      { img: frame('y-board-rail-native', 3), caption: 'Native window, the system\'s own pointer resting on Pen.' },
      { img: frame('y-board-rail-webkit', 8), caption: 'WebKit film along the rail: the next tool\'s hint follows at once.' },
    ], 2);
    // 4. The drawing bar.
    const pen = async (page) => { await page.locator('.project-board').focus(); await page.keyboard.press('p'); await page.waitForTimeout(300); };
    const [pb, pa] = await both(browser, 'pen', { act: pen, clip: async (p) => { const r = await p.locator('.project-board').boundingBox(); return { x: r.x, y: r.y, width: 720, height: 220 }; } });
    const colour = await shoot(browser, path.join(root, 'ui/dist'), 'pen-colour', { act: async (p) => { await pen(p); await p.locator('.board-ink-tools [aria-label="Add colour"]').click(); }, clip: async (p) => { const r = await p.locator('.project-board').boundingBox(); return { x: r.x, y: r.y, width: 720, height: 220 }; } });
    const [db, da] = await both(browser, 'pad', { screen: 'pad', width: 720 });
    await sheet(browser, 4, 'Section 3. One drawing bar for the Pen and the Draw pane: shapes, weights, colours as colours', [
      { img: pb, caption: '<b>Before</b>: the Pen\'s bar, a menu of four colour words and Done drawing.' },
      { img: pa, caption: '<b>After</b>: free line, straight line, arrow, box, ellipse, diamond, text; three weights; 24 px colour keys; Add colour; Done drawing esc. One flat ground.' },
      { img: colour, caption: 'Add colour opens the app\'s own colour field: a hue bar like Settings › Appearance and a hex field.', span: true },
      { img: db, caption: '<b>Before</b>, the Draw pane: its own palette at the header\'s right end, Undo stroke, Add text.' },
      { img: da, caption: '<b>After</b>: the same bar at the paper\'s top left; a decision drawn with shapes.' },
    ], 2);
    // 5. Shapes on the board, read back.
    const read = fs.existsSync(path.join(frames, 'y-board-shapes-read.txt')) ? fs.readFileSync(path.join(frames, 'y-board-shapes-read.txt'), 'utf8') : '';
    const lines = read.split('\n').filter((l) => /^pin\//.test(l)).map((l) => l.replace(/ \(\.tasktap[^)]*\)$/, '').replace(/^pin\/[0-9a-f-]{8}[0-9a-f-]*/, (k) => k.slice(0, 12) + '…')).join('\n');
    await sheet(browser, 5, 'Section 3. Shapes are things of their own and read back in words', [
      { img: frame('y-board-shapes-webkit', 12), caption: 'WebKit film: the box "Home" takes the words typed right after drawing it; the drawing bar at the board\'s top left.' },
      { img: frame('y-board-shapes-webkit', -1), caption: 'The decision: an arrow from the diamond to the box became a connection; the box is selected, recoloured and resized by its corner.' },
      { img: frame('y-board-shapes-native', -1), caption: 'Native window: the same shapes drawn with the system\'s own pointer.' },
      { text: '$ tasktap project read\n…\n' + lines, caption: 'What an agent reads: sentences, never points.' },
    ], 2);
    // 6. The Composer.
    const clipComposer = async (p) => { const r = await p.locator('.project-composer').boundingBox(); return { x: 0, y: r.y - 24, width: Math.min(1180, p.viewportSize().width), height: r.height + 48 }; };
    const comp = [];
    for (const width of [1180, 720, 360]) comp.push(...(await both(browser, 'composer-' + width, { width, clip: clipComposer })));
    const typed = await shoot(browser, path.join(root, 'ui/dist'), 'composer-typed', { act: async (p) => { const r = await p.locator('.project-board').boundingBox(); await p.mouse.click(r.x + r.width - 12, r.y + 12); await p.keyboard.press('/'); await p.keyboard.type('Remember the last account'); }, clip: clipComposer });
    await sheet(browser, 6, 'Section 4. The Composer looks like a place to type', [
      { img: comp[0], caption: '<b>Before</b>, 1180 px: a line like the status line under it.' },
      { img: comp[1], caption: '<b>After</b>: one field, a ground above the pane, a hairline edge, its key cap / at rest.' },
      { img: comp[2], caption: '<b>Before</b>, 720 px.' },
      { img: comp[3], caption: '<b>After</b>, 720 px.' },
      { img: comp[4], caption: '<b>Before</b>, 360 px.' },
      { img: comp[5], caption: '<b>After</b>, 360 px: the field on its own line, in the new look.' },
      { img: typed, caption: 'After "/" and a few words: the marking line under the field and the white key ↵ Start at its right end.', span: true },
    ], 2);
    // 7. The title bar's path panel and failures.
    const hoverPath = async (p) => { await p.locator('.project-label').hover(); await p.waitForTimeout(250); };
    const [tb, ta] = await both(browser, 'path', { width: 720, act: hoverPath, clip: async () => ({ x: 0, y: 0, width: 720, height: 110 }) });
    await sheet(browser, 7, 'Section 5. The folder path stays in the title bar; failures stand where they happened', [
      { img: tb, caption: '<b>Before</b>: the full path\'s panel lies over Vision, Plan and Build.' },
      { img: ta, caption: '<b>After</b>: the full path stands in the bar\'s own band, over the short path it completes.' },
      { img: frame('y-board-refusal-webkit', -1), caption: 'A refused move: the card goes back and the reason stands under the card, without "Error:" (board-hands check, board folder read-only).' },
    ], 2);
    // 8. The native window.
    await sheet(browser, 8, 'The native window, with the system\'s own pointer events', [
      { img: frame('y-board-rail-native', 3), caption: 'Rail: Pen\'s hint under the real pointer.' },
      { img: frame('y-board-zoom-native', 2), caption: 'Zoom: a real Command-scroll brings the zoom control.' },
      { img: frame('y-board-shapes-native', -1), caption: 'A decision drawn by real drags: diamond, box, ellipse, a connection, a line, an arrow, a free line; Undo at the lower left.' },
      { img: frame('y-board-composer-native', -1), caption: 'Composer after a real press inside the field, with words and ↵ Start.' },
    ], 2);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
