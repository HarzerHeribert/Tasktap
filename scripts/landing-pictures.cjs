// Photograph each state once. Its base and every raised piece share the same pixels.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { story } = require('./site-story.cjs');

const site = path.resolve(__dirname, '../site');
const directory = path.join(site, 'app/planes');
const viewport = { width: 1240, height: 780 };
const sizes = [
  { suffix: '-phone', width: 400, media: '(max-width:520px)' },
  { suffix: '-medium', width: 608, media: '(max-width:1319px)' },
  { suffix: '', width: 896 },
];
const descriptions = {
  board: 'Cuegrid’s project board with the rehearsal timer and cue sheet.',
  part: 'The rehearsal timer drawing and its three steps.',
  terminal: 'Claude Code working on the timer in its own terminal.',
};

async function bounds(page, selector) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error('Missing layer ' + selector);
  return box;
}

function picture(name, box, pane, lift, screenLift) {
  const prefix = 'app/planes/' + name;
  const sources = [];
  for (const { suffix, media } of sizes) {
    const when = media ? ' media="' + media + '"' : '';
    sources.push('        <source' + when + ' type="image/webp" srcset="' + prefix + suffix + '.webp">');
    if (media) sources.push('        <source' + when + ' type="image/png" srcset="' + prefix + suffix + '.png">');
  }
  const percent = (v, total) => (100 * v / total).toFixed(4) + '%';
  const geometry = lift ? 'class="layer" style="--left:' + percent(box.x - pane.x, pane.width) +
    ';--top:' + percent(box.y, pane.height) + ';--width:' + percent(box.width, pane.width) +
    ';--lift:' + lift + ';--screen-lift:' + (screenLift ?? lift) + '"' : 'class="base"';
  return ['      <picture ' + geometry + '>', ...sources,
    '        <img src="' + prefix + '.png" width="' + box.width + '" height="' + box.height + '" alt="' + (descriptions[name] || '') + '">',
    '      </picture>'].join('\n');
}

// Runs in the browser on the untransformed photograph. Sample the adjacent ground before masking.
async function cut({ photo, pane, layers, sizes }) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + photo;
  await image.decode();
  const frame = document.createElement('canvas');
  frame.width = image.width;
  frame.height = image.height;
  const ctx = frame.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const scale = image.width / 1240;
  const files = {};
  function crop(source, name, box) {
    for (const { suffix, width } of sizes) {
      const crop = document.createElement('canvas');
      crop.width = Math.round(box.width * width * 2 / pane.width);
      crop.height = Math.round(box.height * width * 2 / pane.width);
      const ink = crop.getContext('2d');
      ink.imageSmoothingQuality = 'high';
      ink.drawImage(source, box.x * scale, box.y * scale, box.width * scale, box.height * scale,
        0, 0, crop.width, crop.height);
      files[name + suffix] = crop.toDataURL('image/png').split(',')[1];
    }
  }
  for (const { name, box } of layers) {
    crop(image, name, box);
    // The full-width question strip meets the pane edge. Its ground is immediately above it.
    // A flow connector can cross the middle of an edge. Take the most frequent ground colour
    // along the neighbouring row so an arrow never becomes a card-sized patch.
    const pixels = ctx.getImageData(box.x * scale, (box.y - 3) * scale, box.width * scale, 1).data;
    const counts = new Map();
    let ground, most = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const colour = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      const count = (counts.get(colour) || 0) + 1;
      counts.set(colour, count);
      if (count > most) { most = count; ground = colour; }
    }
    ctx.fillStyle = '#' + ground.toString(16).padStart(6, '0');
    ctx.fillRect(box.x * scale, box.y * scale, box.width * scale, box.height * scale);
  }
  crop(frame, pane.name, pane);
  return files;
}

async function photograph(page, name, specs) {
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.face-art img')].map(img => img.decode()));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  const pane = { name, x: Math.round((await bounds(page, '.main')).x), y: 0, height: viewport.height };
  pane.width = viewport.width - pane.x;
  const layers = [];
  for (const [id, selector, lift, screenLift] of specs) {
    const box = await bounds(page, selector);
    if (id === 'picture') {
      // object-fit: contain leaves empty space at the right of the timer's SVG.
      const aspect = await page.locator(selector).evaluate(img => img.naturalWidth / img.naturalHeight);
      box.width = Math.min(box.width, box.height * aspect);
    }
    if (id === 'text') {
      // xterm's screen fills the pane. Only its occupied rows belong on the lifted sheet.
      const text = await page.locator('.xterm-rows:visible > div').evaluateAll(rows => {
        const occupied = rows.filter(row => row.textContent.trim());
        const spans = occupied.flatMap(row => [...row.querySelectorAll('span')]).filter(s => s.textContent.trim());
        if (!spans.length) throw new Error('Empty terminal photograph');
        return { right: Math.max(...spans.map(s => s.getBoundingClientRect().right)),
          bottom: occupied.at(-1).getBoundingClientRect().bottom };
      });
      box.width = Math.max(520, text.right - box.x);
      box.height = Math.max(96, text.bottom - box.y);
    }
    const x = Math.floor(box.x), y = Math.floor(box.y);
    layers.push({ name: name + '-' + id, lift, screenLift,
      box: { x, y, width: Math.ceil(box.x + box.width) - x, height: Math.ceil(box.y + box.height) - y } });
  }
  const photo = (await page.screenshot({ animations: 'disabled', caret: 'hide' })).toString('base64');
  const files = await page.evaluate(cut, { photo, pane, layers, sizes });
  for (const [name, data] of Object.entries(files)) {
    const file = path.join(directory, name);
    fs.writeFileSync(file + '.png', Buffer.from(data, 'base64'));
    execFileSync('cwebp', ['-quiet', '-lossless', '-exact', file + '.png', '-o', file + '.webp']);
  }
  return ['    <div class="plane' + (name === 'board' ? ' on' : '') + '" data-plane="' + name + '">',
    picture(name, pane, pane), ...layers.map(l => picture(l.name, l.box, pane, l.lift, l.screenLift)), '    </div>'].join('\n');
}

async function landingPictures() {
  fs.mkdirSync(directory, { recursive: true });
  const server = await serve(path.join(site, 'app/window'));
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-11-28T09:41:30Z'));
    const terminalId = story('ask').ids.timer.terminal;
    await page.goto(server.url + '/?focus=terminal:' + terminalId);
    await page.locator('.strip.attn').waitFor();
    await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent.includes('Move the lap list'));
    await page.addStyleTag({ content: '.xterm-cursor{visibility:hidden} *{animation:none!important;transition:none!important}' });
    const terminal = await photograph(page, 'terminal', [
      ['text', '.xterm-screen:visible', 70], ['ask', '.strip.attn', 36],
    ]);
    await page.evaluate(() => window.__ws.command('project-tab'));
    const timer = '[data-part="part/timer"]';
    await page.locator(timer + ' .glance-thumb img').waitFor();
    const board = await photograph(page, 'board', [
      // The note is docked under the timer's card: the card is cut first, so the dock's hole takes the board's ground.
      ['vision', '.board-thing.purpose .board-card', 46], ['timer', timer, 96],
      ['note', '[data-board-key="part/timer"] > .board-dock', 28], ['list', '[data-part="part/list"]', 60],
    ]);
    // “Same page”: the part opens as its canvas, its picture a mock board and its steps a flow board.
    await page.locator(timer).dblclick();
    await page.locator('.board-plane [data-board-key^="flow/"] .diagram-node').first().waitFor();
    await page.locator('.board-plane [data-board-key="picture/timer.svg"] .face-art img').waitFor();
    // The picture's surface stands under the flow in the window's width: the canvas is moved up until the picture stands
    // whole above the task field, as a person scrolls to it.
    const pictureBox = await bounds(page, '.board-plane [data-board-key="picture/timer.svg"]'), field = await bounds(page, '.project-composer');
    const port = await bounds(page, '.project-board'), sentence = await bounds(page, '.canvas-caption-sentence');
    // The top of the board that holds the sentence, which cuts what is moved past it.
    const edge = await page.locator('.canvas-caption-sentence').evaluate((s) => s.closest('.project-board').getBoundingClientRect().top);
    let lift = Math.ceil(pictureBox.y + pictureBox.height - (field.y - 24));
    // No line of the part's sentence stands cut under the part's path: the canvas moves no further than the sentence's
    // top while the picture still stands whole above the task field (the camera stops short of moving the sentence out).
    if (lift > 0 && sentence.y - lift < edge && sentence.y + sentence.height - lift > edge && pictureBox.y + pictureBox.height - (sentence.y - edge) <= field.y)
      lift = Math.floor(sentence.y - edge);
    if (lift > 0) {
      await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
      await page.mouse.wheel(0, lift);
      // The canvas rests (its place unchanged for six frames), and the zoom's bar, shown while it moved, goes.
      await page.waitForFunction(() => new Promise((done) => {
        let last = '', still = 0;
        const tick = () => { const now = getComputedStyle(document.querySelector('.board-plane')).transform; still = now === last ? still + 1 : 0; last = now; if (still >= 6) done(true); else requestAnimationFrame(tick); };
        tick();
      }));
      await page.waitForFunction(() => !document.querySelector('.board-zoom[data-shown]'), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    const part = await photograph(page, 'part', [
      ['picture', '.board-plane [data-board-key="picture/timer.svg"] .face-art img', 24, 110],
      ...[64, 112, 64].map((lift, i) => ['step' + i, '.board-plane [data-node="flow/timer/' + i + '"]', lift, 16]),
    ]);
    const pagePath = path.join(site, 'index.html');
    const markup = fs.readFileSync(pagePath, 'utf8');
    const slot = /(<!-- Photographed planes -->\n)[\s\S]*?(    <!-- End photographed planes -->)/;
    if (!slot.test(markup)) throw new Error('Landing page has no photograph slot');
    fs.writeFileSync(pagePath, markup.replace(slot, '$1' + [board, part, terminal].join('\n') + '\n$2'));
    const rules = [...sizes].reverse().map(({ width, media }) => {
      const rule = '.stage{--pane-width:' + width + 'px}';
      return media ? '@media ' + media + '{' + rule + '}' : rule;
    });
    fs.writeFileSync(path.join(directory, 'sizes.css'), rules.join('\n') + '\n');
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

module.exports = { landingPictures };
if (require.main === module) landingPictures().catch(error => { console.error(error); process.exitCode = 1; });
