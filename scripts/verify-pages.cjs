// Exercise the published files at their GitHub Pages prefix. --stamp needs neither a build nor a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createServer } = require('node:http');
const root = path.resolve(process.env.TASKTAP_PAGES || path.join(__dirname, '../build/pages'));
const prefix = '/Tasktap/';
const screens = [[1440, 860], [1180, 720], [390, 800]];
const words = [
  'Tasktap is a desktop app where your coding agents show you their plans as pictures.',
  'Nothing about the agents changes. Claude Code, Codex and ten others run in their own terminals, on the subscriptions you already pay for. Tasktap puts a board beside the terminals.',
  'On the board an agent draws what it is about to build: the steps of a feature, a screen before the screen exists, the whole project. A wrong plan shows in seconds. You change the drawing, and the agent works from your change. Nothing waits for your approval.',
  'The plan is saved in your project as plain files, so the next session, or a different agent, starts from the plan and not from zero.',
];
const small = 'macOS 13 or later on Apple silicon, Windows on x64. Free with the agent subscriptions you have.';
const release = 'https://github.com/HarzerHeribert/Tasktap/releases/latest/download/';
const mac = ['Mac', release + 'Tasktap_aarch64.dmg', 'curl -fsSL https://harzerheribert.github.io/Tasktap/install.sh | sh'];
const win = ['Windows', release + 'Tasktap_x64-setup.exe', 'irm https://harzerheribert.github.io/Tasktap/install.ps1 | iex'];
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain', '.woff2': 'font/woff2' };

async function exercise(check) {
  const server = createServer(async (req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    if (!name.startsWith(prefix)) return res.writeHead(404).end();
    const file = path.join(root, name.slice(prefix.length), name.endsWith('/') ? 'index.html' : '');
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + prefix;
  try {
    const { chromium, webkit } = require('playwright');
    const shots = process.env.TASKTAP_SCREENSHOTS;
    if (shots) await fs.mkdir(shots, { recursive: true });
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      try {
        const save = async (page, name, options = {}) => {
          if (shots) await page.screenshot({ ...options, path: path.join(shots, engine.name() + '-' + name + '.png') });
        };
        await check(browser, url, save);
        console.log('PASS ' + engine.name() + ' ' + check.name);
      } finally { await browser.close(); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
}

async function controls(page, primary, other) {
  for (const selector of ['.top .key:visible', '#download-main']) {
    const key = page.locator(selector);
    assert.equal(await key.textContent(), 'Download for ' + primary[0]);
    assert.equal(await key.getAttribute('href'), primary[1]);
  }
  assert.equal(await page.locator('#download-other').textContent(), other[0]);
  assert.equal(await page.locator('#download-other').getAttribute('href'), other[1]);
  assert.equal(await page.locator('#line').textContent(), primary[2]);
}

async function pages(browser, url, save) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('request', r => { if (!r.url().startsWith(url)) errors.push(r.url()); });
  for (const [width, height] of [...screens, [320, 680], [520, 700], [521, 700], [820, 900], [980, 720], [981, 720], [1319, 720], [1320, 720]]) {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    const keyInView = () => page.locator('.top .key:visible').evaluate(key => {
      const r = key.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === key;
    });
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.ok(await keyInView(), width + ' first-screen download');
    assert.equal(await page.locator('#line').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    }), 1, width + ' command fits one row');
    assert.ok(await page.locator('#copy').evaluate(el => {
      const a = el.getBoundingClientRect(), b = document.querySelector('#line').getBoundingClientRect();
      return a.left >= b.right && a.top < b.bottom && a.bottom > b.top && a.right <= innerWidth;
    }), width + ' Copy stays beside the line');
    for (const img of await page.locator('.stage img').all()) {
      const size = await img.evaluate(async el => {
        await el.decode();
        return [el.naturalWidth, parseFloat(getComputedStyle(el).width), el.currentSrc];
      });
      assert.ok(Math.abs(size[0] - size[1] * 2) <= 1, width + ' needs 2× ' + size);
      assert.ok(size[2].endsWith(width <= 520 ? '-phone.webp' : '.webp'));
    }
    if (screens.some(s => s[0] === width)) await save(page, 'first-' + width);
    assert.deepEqual(await page.locator('.words > :is(h1,p)').allTextContents(), words);
    assert.equal(await page.locator('.small').textContent(), small);
    await controls(page, mac, win);
    assert.deepEqual(await page.locator('footer a').allTextContents(), ['Guide', 'Source', 'Full license']);
    assert.equal(await page.locator('iframe').count(), 0);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    assert.ok(await keyInView(), 'sticky download after scrolling at ' + width);
    for (const suffix of ['', 'docs/']) {
      if (suffix) await page.goto(url + suffix);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), suffix + ' fits ' + width);
      assert.equal(await page.locator('h1').count(), 1);
    }
  }
  for (const suffix of ['', 'docs/']) {
    await page.goto(url + suffix);
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /Notebook|Activity view|Session history|review[- ]first|Homebrew|Sparkle|!/i);
    const lowContrast = await page.evaluate(() => {
      const rgba = css => css.match(/[\d.]+/g).map(Number);
      const luminance = rgb => rgb.slice(0, 3).reduce((sum, channel, i) => {
        const n = channel / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
      }, 0);
      return [...document.body.querySelectorAll('*')].filter(el => {
        if (!el.getClientRects().length || el.closest('.skip,.sr') || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
        const backgrounds = [];
        for (let node = el; node; node = node.parentElement) backgrounds.unshift(rgba(getComputedStyle(node).backgroundColor));
        const ground = backgrounds.reduce((base, [r, g, b, a = 1]) => [r, g, b].map((value, i) => value * a + base[i] * (1 - a)), [10, 10, 11]);
        const ink = luminance(rgba(getComputedStyle(el).color));
        const bg = luminance(el.closest('kbd') ? [221, 224, 229] : ground);
        return (Math.max(ink, bg) + .05) / (Math.min(ink, bg) + .05) < 4.5;
      }).map(el => el.textContent.trim().slice(0, 50));
    });
    assert.deepEqual(lowContrast, [], 'text contrast on ' + (suffix || 'landing page'));
    await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
    assert.equal(await page.locator(':focus').textContent(), 'Skip to content');
    for (const href of new Set(await page.locator('a[href]').evaluateAll(links => links.map(a => a.href)))) {
      if (!href.startsWith(url)) continue;
      const ref = new URL(href);
      const response = await page.request.get(href);
      assert.equal(response.status(), 200, href);
      if (ref.hash) assert.ok((await response.text()).includes('id="' + ref.hash.slice(1) + '"'), href);
    }
  }
  await page.goto(url);
  assert.equal((await page.locator('body').innerText()).replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim(),
    ['Skip to content Tasktap Guide Download for Mac', ...words, 'Download for Mac Windows', mac[2],
      'Copy', small, 'Guide Source Full license'].join(' '), 'the complete landing page copy');
  for (const name of ['install.sh', 'install.ps1']) {
    const source = await fs.readFile(path.resolve(__dirname, '../site', name));
    for (const served of [name, name + '.txt']) assert.ok((await (await page.request.get(url + served)).body()).equals(source), served);
  }
  assert.equal((await page.request.get(url + 'appcast.xml')).status(), 404);
  assert.deepEqual(errors, []);
  await context.close();

  for (const primary of [mac, win]) {
    const copy = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce',
      userAgent: primary === win ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' : 'Mozilla/5.0 (Macintosh)' });
    const systemClipboard = browser.browserType().name() === 'chromium';
    if (systemClipboard) {
      await copy.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    } else {
      // Linux WebKit cannot read the system clipboard. Capture what the click handler writes.
      await copy.addInitScript(() => {
        window.copyWrites = [];
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => { window.copyWrites.push(text); },
        } });
      });
    }
    const p = await copy.newPage();
    await p.goto(url);
    await controls(p, primary, primary === win ? mac : win);
    await p.locator('#copy').click();
    await p.waitForFunction(() => document.querySelector('#copy').textContent === 'Copied');
    if (systemClipboard) assert.equal(await p.evaluate(() => navigator.clipboard.readText()), primary[2]);
    else assert.deepEqual(await p.evaluate(() => window.copyWrites), [primary[2]]);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await p.locator('#copy').click();
    assert.equal(await p.evaluate(() => getSelection().toString()), primary[2]);
    await copy.close();
  }
  // Even if the deferred interaction script never arrives, the appropriate top key works at first paint.
  const early = await browser.newPage({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', viewport: { width: 390, height: 800 } });
  await early.route('**/site.js', route => route.abort());
  await early.goto(url);
  const top = early.locator('.top .key:visible');
  assert.equal(await top.textContent(), 'Download for Windows');
  assert.equal(await top.getAttribute('href'), win[1]);
  await top.click({ trial: true });
  assert.equal(await early.evaluate(() => scrollY), 0);
  await early.close();
  const off = await browser.newPage({ javaScriptEnabled: false });
  await off.goto(url);
  assert.ok(await off.locator('.plane.on .base img').evaluate(img => img.complete && img.naturalWidth > 0));
  assert.equal(await off.locator('.top .key:visible').getAttribute('href'), mac[1]);
  await off.close();
}

if (require.main === module) (async () => {
  if (!require('./render-site.cjs').fresh()) {
    const message = 'Run the UI build and scripts/render-site.cjs on a Mac to refresh the demo and photographs.';
    if (process.argv.includes('--fresh')) throw new Error(message);
    console.log('NOTE ' + message);
  } else console.log('PASS frozen demo and photographs match the stamp');
  if (!process.argv.includes('--stamp')) await exercise(pages);
})().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { exercise };
