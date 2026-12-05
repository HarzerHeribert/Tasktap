// Exercise the published files at the site root in Chromium and WebKit. --stamp needs neither a build nor a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createServer } = require('node:http');
const root = path.resolve(process.env.ALIGN52_PAGES || path.join(__dirname, '../build/pages'));
const prefix = '/';
const screens = [[1440, 900], [1280, 800], [390, 844]];
const heroTitle = 'You can see your agent’s plan before the screen exists.';
const stopHeadings = [
  'Your agent’s plan appears on a board beside its terminal while the agent works.',
  'The plan holds what you would otherwise have to imagine: the screen, the steps, the rule and what is still open.',
  'You can change any line of the plan in place, take any change back, and hand a part to your agent with your next message.',
  'Statistics shows what each agent used in a project, day by day, beside your subscription limits.',
  'Align52 works with the terminal agents you already use and installs nothing into them.',
  'What the plan holds',
  'Around the plan',
  'Install',
];
const supportedAgents = [
  'Claude Code', 'Codex', 'Cursor', 'Antigravity', 'Pi', 'OpenCode',
  'Qwen Code', 'Goose', 'Crush', 'Droid', 'Copilot', 'Aider',
];
const small = 'macOS 13 or later on Apple silicon, Windows on x64.';
const release = 'https://github.com/align52/align52/releases/latest/download/';
const mac = ['Mac', release + 'Align52_aarch64.dmg', 'curl -fsSL https://align52.com/install.sh | sh'];
const win = ['Windows', release + 'Align52_x64-setup.exe', 'irm https://align52.com/install.ps1 | iex'];
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.txt': 'text/plain', '.woff2': 'font/woff2' };

async function exercise(check, { launchOptions } = {}) {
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
    const checkEngines = require('./check-engines.cjs');
    const shots = process.env.ALIGN52_SCREENSHOTS;
    if (shots) await fs.mkdir(shots, { recursive: true });
    for (const engine of checkEngines()) {
      const opts = typeof launchOptions === 'function' ? launchOptions(engine) : (launchOptions || {});
      const browser = await engine.launch(opts);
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

function attachGuards(page, url) {
  const errors = [];
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push('console.error: ' + msg.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('request', r => { if (!r.url().startsWith(url)) errors.push('external request: ' + r.url()); });
  return errors;
}

function assertBoxStable(label, before, after) {
  for (const k of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(after[k] - before[k]) < 1, `${label} ${k} shifted: ${before[k]} -> ${after[k]}`);
  }
}

async function checkBrandMorph(page, { expectNoGl = null, expectPlay = null } = {}) {
  const nogl = await page.locator('html').evaluate(el => el.classList.contains('nogl'));
  if (expectNoGl !== null) assert.equal(nogl, expectNoGl, `expected html.nogl=${expectNoGl}`);
  const shouldPlay = expectPlay !== null ? expectPlay : !nogl;
  const heroBefore = await page.locator('#hero').boundingBox();
  const brandBefore = await page.locator('#brand').boundingBox();
  const rest = await page.evaluate(() => {
    const hm = document.querySelector('#brand .brandmark');
    const a = hm?.querySelector('.wm-a');
    const fx = document.getElementById('markfx');
    return {
      play: !!hm?.classList.contains('play'),
      aOp: a ? parseFloat(getComputedStyle(a).opacity) : -1,
      fxOp: fx ? parseFloat(getComputedStyle(fx).opacity) : -1,
    };
  });
  assert.equal(rest.play, false, 'wordmark starts at rest');
  assert.ok(rest.aOp > 0.9 && rest.fxOp < 0.1, `wordmark starts with static A visible: ${JSON.stringify(rest)}`);

  async function observe(label, trigger) {
    // Observe #brand .brandmark, .wm-a, and #markfx from BEFORE the hover/focus so nothing is missed or sampled late.
    await page.evaluate(() => {
      const hm = document.querySelector('#brand .brandmark');
      const a = hm?.querySelector('.wm-a');
      const fx = document.getElementById('markfx');
      const t0 = performance.now();
      const samples = [];
      const record = (why) => {
        samples.push({
          t: Math.round(performance.now() - t0),
          why,
          play: !!hm?.classList.contains('play'),
          aOp: a ? parseFloat(getComputedStyle(a).opacity) : -1,
          fxOp: fx ? parseFloat(getComputedStyle(fx).opacity) : -1,
        });
      };
      let active = true;
      let raf = 0;
      const mo = new MutationObserver(() => record('attr'));
      if (hm) mo.observe(hm, { attributes: true, attributeFilter: ['class'] });
      const tick = () => {
        if (!active) return;
        record('raf');
        raf = requestAnimationFrame(tick);
      };
      record('before');
      raf = requestAnimationFrame(tick);
      window.__brandMorphObs = {
        read: () => { record('read'); return samples.slice(); },
        stop: () => {
          active = false;
          cancelAnimationFrame(raf);
          mo.disconnect();
          record('stop');
          return samples.slice();
        },
      };
    });

    await trigger();

    if (shouldPlay) {
      await page.waitForFunction(
        () => window.__brandMorphObs.read().some(s => s.play && s.aOp < 0.2 && s.fxOp > 0.8),
        null,
        { timeout: 6000, polling: 50 },
      ).catch(async () => {
        const trace = await page.evaluate(() => window.__brandMorphObs.stop());
        assert.fail(`static A hides while #markfx plays on ${label}; trace=${JSON.stringify(trace.slice(-12))}`);
      });
      assertBoxStable(`hero on ${label} morph`, heroBefore, await page.locator('#hero').boundingBox());
      assertBoxStable(`brand on ${label} morph`, brandBefore, await page.locator('#brand').boundingBox());
      await page.waitForFunction(
        () => {
          const list = window.__brandMorphObs.read();
          const last = list[list.length - 1];
          return list.some(s => s.play) && last && !last.play && last.aOp > 0.8 && last.fxOp < 0.2;
        },
        null,
        { timeout: 8000, polling: 50 },
      ).catch(async () => {
        const trace = await page.evaluate(() => window.__brandMorphObs.stop());
        assert.fail(`morph returns to static wordmark after ${label}; trace=${JSON.stringify(trace.slice(-12))}`);
      });
      const samples = await page.evaluate(() => window.__brandMorphObs.stop());
      assert.ok(samples.some(s => s.play), `${label} plays wordmark A morph`);
      assert.ok(samples.some(s => s.play && s.aOp < 0.2 && s.fxOp > 0.8), `static A hides while #markfx plays on ${label}`);
      const last = samples[samples.length - 1];
      assert.ok(!last.play && last.aOp > 0.8 && last.fxOp < 0.2, `morph returns to static wordmark after ${label}: ${JSON.stringify(last)}`);
      assertBoxStable(`hero after ${label} morph`, heroBefore, await page.locator('#hero').boundingBox());
      assertBoxStable(`brand after ${label} morph`, brandBefore, await page.locator('#brand').boundingBox());
    } else {
      await page.waitForTimeout(400);
      assertBoxStable(`hero on static ${label}`, heroBefore, await page.locator('#hero').boundingBox());
      assertBoxStable(`brand on static ${label}`, brandBefore, await page.locator('#brand').boundingBox());
      const samples = await page.evaluate(() => window.__brandMorphObs.stop());
      assert.ok(samples.every(s => !s.play), `static mode (${label}) does not play wordmark A morph: ${JSON.stringify(samples.filter(s => s.play).slice(0, 5))}`);
      assert.ok(samples.every(s => s.aOp > 0.9 && s.fxOp < 0.1), `static mode (${label}) keeps static A visible and #markfx hidden: ${JSON.stringify(samples.slice(-5))}`);
      assertBoxStable(`hero after static ${label}`, heroBefore, await page.locator('#hero').boundingBox());
      assertBoxStable(`brand after static ${label}`, brandBefore, await page.locator('#brand').boundingBox());
    }
  }

  await observe('hover', () => page.locator('#brand').hover());
  await page.mouse.move(10, 10);
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await observe('focus', () => page.locator('#brand').focus());
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  return { nogl, shouldPlay };
}

async function pages(browser, url, save) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = attachGuards(page, url);

  // 1. Responsive layout, hero content, install links, and zero overflow across desktop & phone widths.
  for (const [width, height] of [...screens, [320, 680], [520, 700], [860, 900], [1180, 720]]) {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    assert.equal(await page.evaluate(() => scrollY), 0, width + ' starts at top');
    assert.equal(await page.locator('h1').textContent(), heroTitle);
    assert.equal(await page.locator('#line').textContent(), mac[2]);
    assert.equal(await page.locator('#line-mac').textContent(), mac[2]);
    assert.equal(await page.locator('#line-win').textContent(), win[2]);
    assert.deepEqual(await page.locator('main h2').allTextContents(), stopHeadings);
    assert.deepEqual(await page.locator('.marquee .track').first().locator('li').allTextContents(), supportedAgents);
    assert.equal(await page.locator('#hero .small').first().textContent(), small);
    assert.equal(await page.locator('#install .small').textContent(), small);
    assert.deepEqual(await page.locator('#install .links a').evaluateAll(as => as.map(a => [a.textContent, a.getAttribute('href')])), [
      ['Download for Mac', mac[1]],
      ['Download for Windows', win[1]],
      ['Releases', 'https://github.com/align52/align52/releases'],
      ['Guide', 'docs/'],
    ]);
    assert.deepEqual(await page.locator('footer nav a').evaluateAll(as => as.map(a => [a.textContent, a.getAttribute('href')])), [
      ['Guide', 'docs/'],
      ['GitHub', 'https://github.com/align52/align52'],
      ['Full license', 'https://github.com/align52/align52/blob/main/LICENSE'],
    ]);
    const topCheck = await page.evaluate(() => {
      const top = document.querySelector('.top');
      const brand = document.getElementById('brand');
      const wm = brand?.querySelector('svg.wordmark');
      const links = [...document.querySelectorAll('.top nav a')];
      const br = brand?.getBoundingClientRect();
      const tr = top?.getBoundingClientRect();
      const navRects = links.map(a => {
        const r = a.getBoundingClientRect();
        return { text: a.textContent, x: r.x, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height,
          hit: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === a };
      });
      return {
        label: brand?.getAttribute('aria-label'),
        href: brand?.getAttribute('href'),
        hasImg: !!brand?.querySelector('img'),
        glyphs: wm?.querySelectorAll(':scope > g').length ?? 0,
        hasFilter: !!wm?.querySelector('filter'),
        hasA: !!wm?.querySelector('.wm-a'),
        brandRight: br?.right ?? 0,
        brandW: br?.width ?? 0,
        brandH: br?.height ?? 0,
        topH: tr?.height ?? 0,
        nav: navRects,
      };
    });
    assert.equal(topCheck.label, 'Align52');
    assert.equal(topCheck.href, '#main');
    assert.equal(topCheck.hasImg, false, 'top brand uses vector wordmark, not img');
    assert.equal(topCheck.glyphs, 7, 'wordmark has 7 glyphs (ALIGN52)');
    assert.equal(topCheck.hasFilter, false, 'top-bar wordmark has no blur filters');
    assert.equal(topCheck.hasA, true, 'wordmark A group present for morph');
    assert.deepEqual(topCheck.nav.map(n => n.text), ['Guide', 'GitHub', 'Install']);
    for (const n of topCheck.nav) {
      assert.ok(n.w > 0 && n.h > 0 && n.h < 48, `${width} nav "${n.text}" visible and unwrapped (${n.w}x${n.h})`);
      assert.ok(n.top >= 0 && n.bottom <= topCheck.topH + 1 && n.right <= width + 0.5, `${width} nav "${n.text}" inside top bar`);
      assert.ok(n.hit, `${width} nav "${n.text}" unobstructed`);
    }
    assert.ok(topCheck.brandW > 50 && topCheck.brandRight < topCheck.nav[0].x - 4, `${width} wordmark clear of nav`);
    assert.equal(await page.locator('iframe').count(), 0);
    if (screens.some(s => s[0] === width)) await save(page, 'first-' + width);

    for (const suffix of ['', 'docs/']) {
      if (suffix) {
        await page.goto(url + suffix);
        const guideBar = await page.evaluate(() => {
          const brand = document.querySelector('.bar .brand');
          const wm = brand?.querySelector('svg.wordmark');
          const nav = [...document.querySelectorAll('.bar-nav a')].map(a => {
            const r = a.getBoundingClientRect();
            return { text: a.textContent, x: r.x, right: r.right, h: r.height };
          });
          return { label: brand?.getAttribute('aria-label'), href: brand?.getAttribute('href'),
            glyphs: wm?.querySelectorAll(':scope > g').length ?? 0, brandRight: brand?.getBoundingClientRect().right ?? 0, nav };
        });
        assert.equal(guideBar.label, 'Align52');
        assert.equal(guideBar.href, '../');
        assert.equal(guideBar.glyphs, 7, 'guide top bar uses 7-glyph wordmark');
        assert.deepEqual(guideBar.nav.map(n => n.text), ['Guide', 'GitHub', 'Install']);
        assert.ok(guideBar.brandRight < guideBar.nav[0].x - 4, `${width} guide wordmark clear of nav`);
        for (const n of guideBar.nav) assert.ok(n.h > 0 && n.h < 48 && n.right <= width + 0.5, `${width} guide nav "${n.text}" fits`);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), suffix + ' fits ' + width);
      assert.equal(await page.locator('h1').count(), 1);
    }
  }

  // 2. Copy hygiene, contrast, keyboard focus, internal links, and served install scripts on landing & guide.
  for (const suffix of ['', 'docs/']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url + suffix);
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /Notebook|Activity view|Session history|review[- ]first|Homebrew|Sparkle|Gemini CLI|Copilot CLI|!/i);
    const lowContrast = await page.evaluate((isGuide) => {
      const rgba = css => css.match(/[\d.]+/g).map(Number);
      const luminance = rgb => rgb.slice(0, 3).reduce((sum, channel, i) => {
        const n = channel / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
      }, 0);
      return [...document.body.querySelectorAll('*')].filter(el => {
        if (!el.getClientRects().length || el.closest('.skip,.sr')) return false;
        if (!isGuide && el.closest('.track,.ui')) return false;
        if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
        const style = getComputedStyle(el);
        if (parseFloat(style.opacity) < 0.9 || style.visibility === 'hidden') return false;
        const backgrounds = [];
        for (let node = el; node; node = node.parentElement) backgrounds.unshift(rgba(getComputedStyle(node).backgroundColor));
        const ground = backgrounds.reduce((base, [r, g, b, a = 1]) => [r, g, b].map((value, i) => value * a + base[i] * (1 - a)), [10, 10, 11]);
        const ink = luminance(rgba(style.color));
        const bg = luminance(el.closest('kbd') ? [221, 224, 229] : ground);
        return (Math.max(ink, bg) + .05) / (Math.min(ink, bg) + .05) < 4.5;
      }).map(el => el.textContent.trim().slice(0, 50));
    }, suffix === 'docs/');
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

  for (const name of ['install.sh', 'install.ps1']) {
    const source = await fs.readFile(path.resolve(__dirname, '../site', name));
    for (const served of [name, name + '.txt']) assert.ok((await (await page.request.get(url + served)).body()).equals(source), served);
  }
  assert.equal((await page.request.get(url + 'appcast.xml')).status(), 404);

  // 3. Hero layout stability (no shift across init and top-bar mark hover morph) + scroll-through in both engines.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const heroBefore = await page.locator('#hero').boundingBox();
  await page.waitForLoadState('load');
  await page.waitForTimeout(350);
  const heroAfter = await page.locator('#hero').boundingBox();
  for (const k of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(heroAfter[k] - heroBefore[k]) < 1, `hero ${k} shifted: ${heroBefore[k]} -> ${heroAfter[k]}`);
  }
  const brandMode = await checkBrandMorph(page);
  if (brandMode.nogl) console.log('NOTE ' + browser.browserType().name() + ' ran in .nogl fallback (no WebGL2)');
  for (const sel of ['#plan', '#holds', '#yours', '#stats', '#agents', '#more', '#install', 'footer']) {
    await page.evaluate(s => {
      const r = document.querySelector(s).getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + r.top - 72, behavior: 'instant' });
    }, sel);
    await page.waitForTimeout(sel === '#plan' ? 2400 : 350);
  }
  assert.ok(await page.locator('#top').evaluate(el => el.classList.contains('solid')), 'top bar turns solid below hero');
  assert.ok(await page.locator('.scene').evaluateAll(list => list.every(s => s.classList.contains('on'))), 'all scenes activated on scroll');
  assert.ok(await page.locator('#plan .resolve').evaluateAll(list => list.every(el => {
    const st = getComputedStyle(el);
    return parseFloat(st.opacity) > 0.9 && (st.maskImage === 'none' || st.webkitMaskImage === 'none');
  })), 'resolved elements finish visible and unmasked');
  // Marquee pause toggle works.
  await page.locator('.holdkey').click();
  assert.equal(await page.locator('.track').first().evaluate(el => getComputedStyle(el).animationPlayState), 'paused');
  assert.deepEqual(errors, []);
  await context.close();

  // 4. Platform install line switching and Copy button (clipboard + selection fallback) on Mac and Windows UAs.
  for (const primary of [mac, win]) {
    const copy = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
      userAgent: primary === win ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' : 'Mozilla/5.0 (Macintosh)' });
    const systemClipboard = browser.browserType().name() === 'chromium';
    if (systemClipboard) {
      await copy.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    } else {
      await copy.addInitScript(() => {
        window.copyWrites = [];
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => { window.copyWrites.push(text); },
        } });
      });
    }
    const p = await copy.newPage();
    const copyErrors = attachGuards(p, url);
    await p.goto(url);
    assert.equal(await p.locator('#line').textContent(), primary[2]);
    const heroCopy = p.locator('#hero .copy');
    await heroCopy.click();
    await p.waitForFunction(() => document.querySelector('#hero .copy span').textContent === 'Copied');
    if (systemClipboard) assert.equal(await p.evaluate(() => navigator.clipboard.readText()), primary[2]);
    else assert.deepEqual(await p.evaluate(() => window.copyWrites), [primary[2]]);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await heroCopy.click();
    await p.waitForFunction(() => document.querySelector('#hero .copy span').textContent === 'Selected');
    assert.equal(await p.evaluate(() => getSelection().toString()), primary[2]);
    assert.deepEqual(copyErrors, []);
    await copy.close();
  }

  // 5. Reduced-motion fallback: single viewport hero, still engine, scenes visible, marquee static, footer wordmark visible.
  const rm = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const pRm = await rm.newPage();
  const rmErrors = attachGuards(pRm, url);
  await pRm.goto(url);
  await pRm.waitForTimeout(250);
  assert.ok(await pRm.locator('#passage').evaluate(el => el.getBoundingClientRect().height <= window.innerHeight + 2), 'reduced motion collapses hero passage');
  assert.equal(await pRm.locator('#cue').evaluate(el => getComputedStyle(el).display), 'none');
  assert.equal(await pRm.evaluate(() => window.__a52?.running ?? false), false, 'reduced motion does not run loop');
  assert.ok(await pRm.locator('.scene .rise, .scene .resolve').evaluateAll(list => list.every(el => parseFloat(getComputedStyle(el).opacity) > 0.9)));
  assert.equal(await pRm.locator('.track').first().evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.ok(await pRm.locator('#wm .fc').evaluateAll(list => list.every(el => parseFloat(getComputedStyle(el).opacity) > 0.9)));
  await checkBrandMorph(pRm, { expectPlay: false });
  assert.deepEqual(rmErrors, []);
  await rm.close();

  // 6. No-JavaScript fallback: readable page, still image loads, install lines and downloads present, scenes visible.
  const nojs = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const pNojs = await nojs.newPage();
  const nojsErrors = attachGuards(pNojs, url);
  await pNojs.goto(url);
  assert.ok(await pNojs.locator('html').evaluate(el => el.classList.contains('no-js')));
  assert.equal(await pNojs.locator('#gl').evaluate(el => getComputedStyle(el).display), 'none');
  const nojsBg = await pNojs.locator('#stage').evaluate(el => getComputedStyle(el).backgroundImage);
  assert.match(nojsBg, /hero-still\.webp/);
  const stillResp = await pNojs.request.get(url + 'assets/hero-still.webp');
  assert.equal(stillResp.status(), 200);
  assert.ok((await stillResp.body()).length > 1000);
  assert.equal(await pNojs.locator('h1').textContent(), heroTitle);
  assert.equal(await pNojs.locator('#line-mac').textContent(), mac[2]);
  assert.equal(await pNojs.locator('#line-win').textContent(), win[2]);
  assert.ok(await pNojs.locator('.scene .rise, .scene .resolve').evaluateAll(list => list.every(el => parseFloat(getComputedStyle(el).opacity) > 0.9)));
  assert.ok(await pNojs.locator('#wm .fc').evaluateAll(list => list.every(el => parseFloat(getComputedStyle(el).opacity) > 0.9)));
  assert.deepEqual(nojsErrors, []);
  await nojs.close();

  // 7. WebGL-failure fallback: getContext returns null -> .nogl still hero, readable page, copy keys work, zero errors.
  const nogl = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await nogl.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return get.call(this, type, ...args);
    };
  });
  const pNogl = await nogl.newPage();
  const noglErrors = attachGuards(pNogl, url);
  await pNogl.goto(url);
  await pNogl.waitForTimeout(250);
  assert.ok(await pNogl.locator('html').evaluate(el => el.classList.contains('nogl')));
  assert.equal(await pNogl.locator('#gl').evaluate(el => getComputedStyle(el).display), 'none');
  assert.match(await pNogl.locator('#stage').evaluate(el => getComputedStyle(el).backgroundImage), /hero-still\.webp/);
  assert.ok(await pNogl.locator('#hero .copy').isVisible(), 'copy button still works without WebGL');
  assert.equal(await pNogl.locator('h1').textContent(), heroTitle);
  await checkBrandMorph(pNogl, { expectNoGl: true });
  assert.deepEqual(noglErrors, []);
  await nogl.close();
}

if (require.main === module) (async () => {
  if (!require('./render-site.cjs').fresh()) {
    const message = 'Run the UI build and scripts/render-site.cjs on a Mac to refresh the guide pictures and tokens.';
    if (process.argv.includes('--fresh')) throw new Error(message);
    console.log('NOTE ' + message);
  } else console.log('PASS tokens and guide pictures match the stamp');
  if (!process.argv.includes('--stamp')) await exercise(pages);
})().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { exercise, pages, checkBrandMorph };
