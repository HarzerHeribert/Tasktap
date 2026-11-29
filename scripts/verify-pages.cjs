// Exercises the built site (build/pages) under the repository subpath it is published at. No external service is
// contacted, and the run fails if the pages try to reach one. What it holds the site to:
//   - both pages at six sizes: one headline, the skip link first, no sideways scroll, every picture there and shown
//     at its own size (never scaled; the one picture of Tasktap's window is scaled to its column, never wider), every
//     link and anchor inside the site resolving
//   - the words: nothing of what was true only of 1.2, its update feed not published; downloads only by the release's
//     fixed names; both systems' download and install line, the visitor's system first, each in its order (a Mac's
//     download first, Windows' line first), with Copy, which selects the line where there is no clipboard; the install
//     scripts published as they are in site/, and as .txt to read; and one metal key in view at a time
//   - with scripts off the page still explains the product, every chapter of its story with its still picture; under
//     Reduce Motion nothing is held and nothing moves by itself
//   - every word keeps the app's floor of 4.5 : 1 against what it stands on
//   - what it shows of the app (site/app) is made from the app as it is: the sources scripts/render-site.cjs makes it
//     from hash as they did when it was made (site/app/SOURCE). Stale pictures are a NOTE, so work on the interface
//     goes on; with --fresh they fail the run, as where the site is published or a release made (the workflows).
// usage: node scripts/verify-pages.cjs [--fresh] [--stamp] [--webkit]   (--stamp: that last check alone, with no build or browser)
// TASKTAP_SCREENSHOTS=<dir> keeps pictures of what was checked.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

// TASKTAP_PAGES=<dir> exercises another build, as story-check.cjs does.
const root = path.resolve(process.env.TASKTAP_PAGES || path.join(__dirname, '../build/pages'));
const prefix = '/Tasktap/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
// True of 1.2 and not of this app (docs/rebuild-plan.md, "Repository cutover"): none of it may come back.
const RETIRED = /Python|Notebook|Activity view|Session history|review[- ]first|change the app theme|app themes\b|appcast|Sparkle|notariz|Homebrew|agents are not supported/i;
const SIZES = [[1440, 1000], [1024, 800], [820, 900], [390, 844], [320, 780], [640, 450]];

(async () => {
  // What the site shows of the app is made from the app as it is. Anything else there would make other pictures or
  // other window pictures: never published (--fresh), only noted while the interface is being worked on.
  const args = process.argv.slice(2);
  const { inputs, stamped } = require('./render-site.cjs');
  if (stamped() !== inputs()) {
    const stale = 'the site\'s pictures of the app (site/app) were made from other sources than these: run (cd ui && npm run build) && node scripts/render-site.cjs on a Mac, look at the result, and commit it';
    if (args.includes('--fresh')) (console.error('FAIL: ' + stale), process.exit(1));
    console.log('NOTE: ' + stale);
  } else if (args.includes('--stamp')) console.log('PASS: the site\'s pictures of the app are made from the app as it is');
  if (args.includes('--stamp')) return;
  const engine = require('./check-browser.cjs');
  const server = createServer(async (req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    if (!name.startsWith(prefix)) return void res.writeHead(404).end();
    const file = path.join(root, name.slice(prefix.length), name.endsWith('/') ? 'index.html' : '');
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port, url = origin + prefix;
  const shots = process.env.TASKTAP_SCREENSHOTS;
  if (shots) await fs.mkdir(shots, { recursive: true });
  let browser;
  try {
    browser = await engine.launch({ executablePath: engine.name() === 'chromium' ? process.env.BROWSER_EXECUTABLE : undefined });
    const errors = [], outside = [];
    const watch = (page) => {
      page.setDefaultTimeout(10000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => response.status() >= 400 && errors.push(response.status() + ' ' + response.url()));
      page.on('request', (request) => !request.url().startsWith(origin) && !request.url().startsWith('data:') && outside.push(request.url()));
      return page;
    };
    const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    // ---- both pages, at every size, at rest ----
    const still = await browser.newContext({ reducedMotion: 'reduce' });
    const page = watch(await still.newPage());
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (const suffix of ['', 'docs/']) {
        const name = suffix ? 'guide' : 'home';
        await page.goto(url + suffix);
        assert.equal(await page.locator('h1').count(), 1, `${name} has one headline`);
        await page.keyboard.press('Tab');
        // macOS WebKit uses Option+Tab for links when full keyboard navigation is off.
        if (engine.name() === 'webkit' && await page.evaluate(() => document.activeElement === document.body))
          await page.keyboard.press('Alt+Tab');
        assert.equal(await page.locator(':focus').textContent(), 'Skip to content', `${name}: the skip link is first`);
        assert.ok(await fits(page), `${name} fits ${width}px`);
        // Every picture is there, and is shown at its own size (the browser gives a picture's width in CSS pixels,
        // whatever its density): one picture pixel to one screen pixel.
        // (Every picture: the chapters' stills and Tasktap's window come only as they are scrolled near, so the page
        // is scrolled from end to end first.)
        if (!suffix) (await page.locator('#terminals').scrollIntoViewIfNeeded(), await page.waitForFunction(() => !!document.querySelector('#terminals img')), await page.evaluate(() => scrollTo(0, 0)));
        const pictures = await page.locator('img').evaluateAll((images) => Promise.all(images.map(async (image) => {
          image.loading = 'eager';
          await image.decode();
          return { src: image.currentSrc, natural: image.naturalWidth, shown: image.clientWidth, attr: Number(image.getAttribute('width')), hidden: image.clientWidth === 0 };
        })));
        for (const image of pictures.filter(p => !p.hidden)) {
          assert(image.shown <= image.natural + 1, name+' scaled up '+image.src);
        }
        if (!suffix) assert.equal(await page.locator('.chapter picture img').count(),5);
        // Tasktap's window: inside the screen, never panned.
        if (!suffix) {
          await page.locator('#terminals').scrollIntoViewIfNeeded();
          const w = await page.locator('#terminals img').evaluate(async (image) => {
            await image.decode();
            const slot = image.closest('.slot'), r = slot.getBoundingClientRect();
            return { inside: r.left >= 0 && r.right <= innerWidth + 1, overflow: getComputedStyle(slot).overflowX, larger: image.clientWidth > image.naturalWidth + 1 };
          });
          assert.ok(w.inside && w.overflow === 'clip' && !w.larger, `home at ${width}px shows Tasktap's window inside the screen, unpanned (${JSON.stringify(w)})`);
          await page.evaluate(() => scrollTo(0, 0));
        }
        const refs = await page.locator('a[href]').evaluateAll((links) => links.map((link) => link.href));
        for (const ref of new Set(refs.filter((ref) => ref.startsWith(url)))) {
          const target = new URL(ref), response = await page.request.get(target.href);
          assert.equal(response.status(), 200, target.href);
          if (target.hash) assert.ok((await response.text()).includes('id="' + decodeURIComponent(target.hash.slice(1)) + '"'), target.href + ' has its anchor');
        }
        await page.evaluate(() => (document.activeElement?.blur(), scrollTo(0, 0)));
        if (shots && [1440, 820, 390].includes(width)) await page.screenshot({ path: path.join(shots, `${name}-${width}.png`), fullPage: true });
      }
    }

    // ---- the words ----
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const suffix of ['', 'docs/']) {
      await page.goto(url + suffix);
      const text = await page.locator('body').innerText();
      assert.equal(RETIRED.exec(text), null, `${suffix || 'home'} says nothing that was true only of 1.2`);
      assert.equal(/!/.test(text), false, 'no exclamation marks');
      // A download only by the release's fixed names, which the install lines take too.
      for (const href of await page.locator('a[href*="releases"], a[href$=".zip"], a[href$=".dmg"], a[href$=".exe"]').evaluateAll((all) => all.map((a) => a.href)))
        assert.match(href, /^https:\/\/github\.com\/HarzerHeribert\/Tasktap\/releases\/latest\/download\/Tasktap_(aarch64\.dmg|x64-setup\.exe)$/, `${suffix || 'home'} offers ${href}`);
    }
    await page.goto(url);
    // Both systems, the visitor's first: anywhere but Windows the Mac's download, then its line; on Windows its line
    // first, since SmartScreen stops a browser's download of the installer, which is not code-signed.
    const MAC = 'curl -fsSL https://harzerheribert.github.io/Tasktap/install.sh | sh', WIN = 'irm https://harzerheribert.github.io/Tasktap/install.ps1 | iex';
    const offered = (p) => p.locator('#install :is(a[href*="releases"], pre)').evaluateAll((all) => all.filter((el) => el.getClientRects().length).map((el) => (el.tagName === 'PRE' ? el.textContent : el.href.split('/').pop())));
    assert.deepEqual(await offered(page), ['Tasktap_aarch64.dmg', MAC, WIN, 'Tasktap_x64-setup.exe']);
    assert.match(await page.locator('.top .runs').innerText(), /Windows on x64/, 'the top says Windows is offered too');
    // The first screen's line is the visitor's system's: anywhere but Windows, the Mac's.
    assert.deepEqual(await page.locator('.top pre').evaluateAll((all) => all.filter((el) => el.getClientRects().length).map((el) => el.textContent)), [MAC]);
    assert.match(await page.locator('.foot .license').innerText(), /source-available under Apache License 2\.0 with the Commons Clause/);
    // The scripts the lines run are published as they are in site/, and as a .txt copy a browser shows.
    for (const name of ['install.sh', 'install.ps1']) {
      const mine = await fs.readFile(path.resolve(__dirname, '../site', name));
      for (const served of [name, name + '.txt']) assert.ok((await (await page.request.get(url + served)).body()).equals(mine), `${served} is site/${name}`);
    }
    assert.equal((await page.request.get(url + 'appcast.xml')).status(), 404, '1.2\'s appcast.xml is no longer published');
    // On Windows, the line first; Copy puts it on the clipboard and says so.
    const windows = await browser.newContext({ viewport: { width: 1440, height: 1000 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
    await windows.grantPermissions(engine.name() === 'webkit' ? ['clipboard-read'] : ['clipboard-read', 'clipboard-write'], { origin });
    const win = watch(await windows.newPage());
    await win.goto(url);
    assert.deepEqual(await offered(win), [WIN, 'Tasktap_x64-setup.exe', 'Tasktap_aarch64.dmg', MAC]);
    const copy = win.locator('#install .copy').first();
    await copy.click();
    assert.equal(await win.evaluate(() => navigator.clipboard.readText()), WIN, 'Copy puts the line on the clipboard');
    assert.equal(await copy.textContent(), 'Copied');
    // At the top, Windows' line, and its Copy copies that line.
    await win.locator('#install .copy').last().click();
    assert.equal(await win.evaluate(() => navigator.clipboard.readText()), MAC);
    await win.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
    await win.waitForFunction(() => !document.querySelector('#stage')?.classList.contains('gone'));
    await win.locator('.top .copy').click();
    assert.equal(await win.evaluate(() => navigator.clipboard.readText()), WIN, 'the top\'s Copy on Windows copies the PowerShell line');
    if (shots) await win.locator('#install').screenshot({ path: path.join(shots, 'install-windows-1440.png') });
    await windows.close();
    // Where there is no clipboard, Copy selects the line, and nothing goes wrong.
    const bareClip = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await bareClip.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined }));
    const noClip = watch(await bareClip.newPage());
    await noClip.goto(url);
    await noClip.locator('#install .copy').first().click();
    assert.equal(await noClip.evaluate(() => getSelection().toString()), MAC, 'without a clipboard, Copy selects the line');
    await bareClip.close();
    // One metal key in view: the page's two keys shown (Copy at the top, the Mac's download) are further apart than
    // any window is tall.
    const keys = await page.locator('.key').evaluateAll((all) => all.filter((k) => k.getClientRects().length).map((k) => k.getBoundingClientRect().top + scrollY));
    assert.equal(keys.length, 2);
    assert.ok(keys[1] - keys[0] > 2000, 'the two keys never share a view');
    // The app's floor for words: 4.5 : 1 on what they stand on; in the top, on the light at its brightest.
    for (const suffix of ['', 'docs/']) {
      await page.goto(url + suffix);
      const low = await page.evaluate(() => {
        const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const out = [];
        for (const el of document.querySelectorAll('body *')) {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || el.closest('.sr, .skip, noscript, [hidden]') || !el.getClientRects().length) continue;
          let ground = [10, 10, 11];
          if (el.closest('.key, kbd')) ground = [221, 224, 229];
          else for (let at = el; at; at = at.parentElement) {
            const c = rgb(getComputedStyle(at).backgroundColor);
            if (c.length === 3 || c[3] === 1) { ground = c; break; }
          }
          const ink = rgb(getComputedStyle(el).color), a = lum(ink), b = lum(ground), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} “${el.textContent.trim().slice(0, 30)}” ${ratio.toFixed(2)}`);
        }
        return out;
      });
      assert.deepEqual(low, [], 'every word keeps 4.5 : 1');
    }

    for (const javaScriptEnabled of [true,false]) {
      const fallback = await browser.newContext({javaScriptEnabled,reducedMotion:'reduce'});
      const chapter = await fallback.newPage();
      await chapter.goto(url+'#ask');
      assert.equal(await chapter.locator('.chapter img.status-mark').count(),3);
      assert.equal(await chapter.locator('iframe').count(),0);
      for (const image of await chapter.locator('.chapter picture img').all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(img=>img.decode());
      }
      await fallback.close();
    }
    assert.deepEqual(outside, []);
    assert.deepEqual(errors, []);
    console.log('PASS product and guide in '+engine.name()+' at six widths, including static and reduced-motion chapters');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
