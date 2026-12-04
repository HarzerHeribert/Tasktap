// The four phrases select three real panes. The drawing and the flow lift different pieces of the same pane.
const assert = require('node:assert/strict');
const { exercise } = require('./verify-pages.cjs');
const scenes = [
  ['terminal', 'terminal', 'their own terminals'],
  ['flow', 'part', 'the steps of a feature'],
  ['screen', 'part', 'a screen before the screen exists'],
  ['board', 'board', 'the whole project'],
];

async function selected(page, scene, plane) {
  assert.equal(await page.locator('.say[aria-pressed="true"]').getAttribute('data-show'), scene);
  assert.equal(await page.locator('.stage').getAttribute('data-scene'), scene);
  assert.equal(await page.locator('.plane.on').getAttribute('data-plane'), plane);
  assert.ok(await page.locator('.plane.on').isVisible());
  if (plane === 'part') {
    const depths = await page.locator('.plane.on .layer').evaluateAll(layers => layers.map(layer =>
      new DOMMatrixReadOnly(getComputedStyle(layer).transform).m41));
    assert.ok(scene === 'screen' ? depths[0] > Math.max(...depths.slice(1)) : depths[0] < Math.min(...depths.slice(1)),
      scene + ' lifts the right pieces: ' + depths);
  }
}

// Measure the actual served bitmaps, including the PNG fallback. Every pixel inside a removed card must
// be plain ground, while the corresponding lifted rectangle must contain ink. Trim two pixels of resampling.
async function masks(page) {
  const results = await page.locator('.plane').evaluateAll(async planes => {
    async function raster(el) {
      await el.decode();
      const canvas = document.createElement('canvas');
      canvas.width = el.naturalWidth;
      canvas.height = el.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(el, 0, 0);
      return ctx;
    }
    function colours(ctx, x, y, width, height) {
      const { data } = ctx.getImageData(x + 2, y + 2, width - 4, height - 4);
      return new Set(new Uint32Array(data.buffer)).size;
    }
    const values = [];
    for (const plane of planes) {
      const base = await raster(plane.querySelector('.base img'));
      for (const layer of plane.querySelectorAll('.layer')) {
        const img = layer.querySelector('img');
        const pixels = await raster(img);
        const fraction = name => parseFloat(layer.style.getPropertyValue(name)) / 100;
        const x = Math.round(fraction('--left') * base.canvas.width);
        const y = Math.round(fraction('--top') * base.canvas.height);
        values.push({ name: img.currentSrc, ground: colours(base, x, y, img.naturalWidth, img.naturalHeight),
          rgb: [...base.getImageData(x + 4, y + 4, 1, 1).data].slice(0, 3),
          ink: colours(pixels, 0, 0, img.naturalWidth, img.naturalHeight) });
      }
    }
    return values;
  });
  assert.equal(results.length, 9, 'three board layers, four of the part and two of the terminal');
  for (const { name, ground, ink, rgb } of results) {
    assert.equal(ground, 1, 'a second copy remains underneath ' + name);
    assert.ok(Math.max(...rgb) < 45, 'mask sampled a mark instead of the dark ground ' + name);
    assert.ok(ink > 15, 'empty lifted layer ' + name);
  }
}

async function turns(browser, url, save) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, reducedMotion: 'reduce' });
  await page.goto(url);
  assert.deepEqual(await page.locator('.say').allTextContents(), scenes.map(s => s[2]));
  let flowPixels;
  for (const [scene, plane] of scenes) {
    await page.locator('[data-show="' + scene + '"]').hover();
    await selected(page, scene, plane);
    await page.locator('.plane.on img').evaluateAll(async images => {
      await Promise.all(images.map(img => img.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    if (plane === 'part') {
      const pixels = await page.screenshot({ clip: { x: 820, y: 298, width: 580, height: 340 } });
      if (scene === 'flow') flowPixels = pixels;
      else assert.ok(!pixels.equals(flowPixels), 'the rendered picture and steps must change depth');
    }
    await save(page, 'phrase-' + scene);
  }
  await masks(page);
  await page.locator('.top .key:visible').focus();
  for (const [scene, plane] of scenes) {
    await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
    assert.equal(await page.locator(':focus').getAttribute('data-show'), scene);
    await selected(page, scene, plane);
  }
  // Hold the same scene and compare the rendered pixels, including the light and the brand mark.
  await page.mouse.move(10, 10);
  const still = await page.screenshot();
  await page.mouse.move(1200, 600);
  await page.waitForTimeout(300);
  assert.ok(still.equals(await page.screenshot()), 'reduced motion changed visible pixels');

  // Without WebP support, picture must pick a PNG of the same density at each size.
  await page.locator('source[type="image/webp"]').evaluateAll(nodes => nodes.forEach(n => n.remove()));
  for (const width of [1440, 1180, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForFunction(suffix => [...document.querySelectorAll('.stage img')].every(img =>
      img.complete && img.currentSrc === img.src.replace('.png', suffix)), width === 390 ? '-phone.png' : width === 1180 ? '-medium.png' : '.png');
    await masks(page);
  }

  const touch = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  await touch.goto(url);
  for (const [scene, plane] of scenes) {
    await touch.locator('[data-show="' + scene + '"]').tap();
    await selected(touch, scene, plane);
    const box = await touch.locator('.stage').boundingBox();
    assert.ok(box.y < 800 && box.y + box.height > 0, 'tap brings the selected scene into view');
  }
  await touch.emulateMedia({ reducedMotion: 'no-preference' });
  if (await touch.evaluate(() => CSS.supports('animation-timeline: view()'))) {
    const angle = () => touch.locator('.plane.on').evaluate(el => getComputedStyle(el).transform);
    await touch.evaluate(() => scrollTo(0, 0));
    await touch.waitForTimeout(100);
    const before = await angle();
    await touch.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await touch.waitForFunction(previous => getComputedStyle(document.querySelector('.plane.on')).transform !== previous, before);
  }
  await touch.close();
  await page.close();

  const close = await browser.newPage({ viewport: { width: 1750, height: 990 }, deviceScaleFactor: 2 });
  await close.goto(url);
  const matrix = () => close.locator('.plane.on').evaluate(el => getComputedStyle(el).transform);
  const initial = await matrix();
  await close.waitForFunction(m => getComputedStyle(document.querySelector('.plane.on')).transform !== m, initial);
  await close.mouse.move(1420, 50);
  await close.waitForFunction(() => parseFloat(document.querySelector('.stage').style.getPropertyValue('--ry')) < 15);
  await close.emulateMedia({ reducedMotion: 'reduce' });
  // Frame the photographed window on the page, retaining its real perspective and lifted pieces at 2×.
  const box = await close.locator('.stage').boundingBox();
  const width = await close.locator('.plane.on').evaluate(el => el.offsetWidth);
  await save(close, 'window-2x', { clip: { x: box.x, y: box.y, width: width + 90, height: width * .86 + 50 } });
  await close.close();

  const bare = await browser.newPage();
  await bare.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl' ? null : get.call(this, type, ...args);
    };
  });
  await bare.goto(url);
  assert.ok(await bare.locator('#light').isHidden());
  assert.equal(await bare.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(10, 10, 11)');
  await bare.close();
}
exercise(turns).catch(error => { console.error(error); process.exitCode = 1; });
