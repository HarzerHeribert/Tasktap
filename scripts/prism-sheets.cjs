// “Package 30. Prism, the picked hand”, Done when: contact sheets for the owner, output/rebuild/prism-sheet-<n>.jpg.
// 1: the tray on the board and a tool's example. 2: the board with an arriving card and a popup arriving (frames of
// the recordings). 3: the signs, the List with stage marks and the stage line. 4: the same in the real Mac window,
// where prism-native-check.cjs has left its pictures. Run after `npm run build` in ui and after the recordings.
const { execFileSync } = require('node:child_process'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { chromium } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { specimen } = require('./craft-motion.cjs');
const root = path.resolve(__dirname, '..'),
  motion = path.join(root, 'output/rebuild/motion'),
  native = path.join(root, 'output/rebuild/prism');
const data = (buffer, type = 'png') => `data:image/${type};base64,${buffer.toString('base64')}`;
function frame(clip, at) {
  const file = path.join(os.tmpdir(), 'prism-frame-' + process.pid + '.png');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', path.join(motion, clip), '-frames:v', '1', file]);
  const b = fs.readFileSync(file);
  fs.rmSync(file);
  return data(b);
}
const panel = (title, src, width) => `<figure><figcaption>${title}</figcaption><img src="${src}" ${width ? 'width="' + width + '"' : ''}></figure>`;
async function run() {
  const browser = await chromium.launch(),
    server = await serve(path.join(root, 'ui/dist')),
    example = await specimen(),
    sheets = [];
  try {
    const board = await visit(browser, server.url, 'board', 'many');
    await board.locator('.tool-tray').waitFor();
    await board.waitForTimeout(400);
    const rest = data(await board.screenshot());
    let keys = '';
    for (const key of await board.locator('.tool-tray button').all())
      keys += `<img src="${data(await key.screenshot())}" style="height:102px;image-rendering:pixelated;display:inline-block">`;
    await board.evaluate(() => (document.documentElement.dataset.effects = 'full'));
    await board.locator('.tool-tray [data-tool=decision]').hover();
    await board.getByRole('tooltip').waitFor();
    await board.waitForTimeout(2200);
    const shown = data(await board.screenshot());
    sheets.push(
      panel('The tray at the edge of the board, at rest', rest, 1280) +
        panel('Resting on Decision: its drawing has played, its example and large drawing stand beside the key', shown, 1280) +
        `<figure><figcaption>The eleven drawings at 24 px, three times enlarged</figcaption><div style="display:flex;gap:6px">${keys}</div></figure>`,
    );
    sheets.push(
      panel('An agent pinned a note: its tool lights in the tray, the place takes the split light', frame('tray-agent.webm', 6.32), 1040) +
        panel('The agent’s light travels from the tool to the place, where its label stands', frame('tray-agent.webm', 6.62), 1040) +
        panel('A popup arriving: split light closes on its edge while it settles', frame('popup.webm', 2.02), 1040) +
        panel('The popup at rest', frame('popup.webm', 2.5), 1040),
    );
    const sample = await browser.newPage({ viewport: { width: 520, height: 120 }, deviceScaleFactor: 2 });
    await sample.goto(example.url);
    await sample.waitForFunction(() => window.craft);
    let signs = '';
    for (const [name, says] of [
      ['working', 'An agent is working: its own mark breathes'],
      ['loading', 'A page loads for more than a second'],
      ['arrived', 'Something arrived: the mark that stays'],
      ['needs-you', 'Something needs you: amber, standing still'],
      ['failed', 'A run failed: red, what failed, the next step'],
      ['refused', 'An entry was refused: the reason beside the field'],
      ['done', 'An action worked: the key says what happened'],
    ]) {
      await sample.evaluate((n) => craft(n), name);
      await sample.waitForTimeout(name === 'loading' ? 1200 : 150);
      signs += panel(says, data(await sample.locator('main').screenshot()));
    }
    const list = await visit(browser, server.url, 'list', 'longest');
    await list.locator('.part-list').waitFor();
    await list.waitForTimeout(300);
    sheets.push(
      `<div class="grid">${signs}</div>` +
        panel('The List with its stage marks, under the three-stage line', data(await list.screenshot()), 1280) +
        panel('The stage line and the board’s marks', data(await board.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 330 } })), 1280),
    );
    const own = (name) => path.join(native, 'native-' + name + '.png');
    if (fs.existsSync(own('board')))
      sheets.push(
        ['board', 'example', 'agent', 'popup-arriving', 'list']
          .filter((n) => fs.existsSync(own(n)))
          .map((n) => panel('The real Mac window: ' + n.replace('-', ' '), data(fs.readFileSync(own(n))), 1180))
          .join(''),
      );
    const page = await browser.newPage({ viewport: { width: 1340, height: 800 } });
    for (const [i, html] of sheets.entries()) {
      await page.setContent(
        '<body style="margin:0;background:#0a0a0b;color:#f2f2f3;font:600 15px system-ui"><div id="g" style="display:inline-block;padding:24px;max-width:1300px">' +
          '<style>figure{margin:0 0 28px}figcaption{margin-bottom:8px}img{display:block;max-width:100%}.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}.grid img{zoom:.75}.grid figcaption{font-weight:400;font-size:13px;color:#a3a4aa}</style>' +
          html +
          '</div></body>',
      );
      await page.waitForTimeout(300);
      const file = path.join(root, 'output/rebuild/prism-sheet-' + (i + 1) + '.jpg');
      await page.locator('#g').screenshot({ path: file, type: 'jpeg', quality: 88 });
      console.log(path.relative(root, file));
    }
  } finally {
    await browser.close();
    await server.close();
    await example.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
