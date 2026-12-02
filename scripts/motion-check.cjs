// Rules 10 and 11, with Prism's values (plan, “Package 30”, point 7). Check every authored keyframe and
// transition, then exercise the components with the OS and in-app motion controls. Styles move transform and
// opacity only. A drawing's play may also let a line draw itself (stroke-dasharray), and nothing else.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { styles, files, source, finish } = require('./craft-source.cjs');
const { specimen, tools, signs } = require('./craft-motion.cjs');
const movable = new Set(['transform', 'opacity']);
// The one named exception (the owner, 2026-12-02: “Yes, exception only for folding open”): a fold's own height. A
// transition of grid-template-rows on a rule whose every selector ends on the element that marks a fold (the class
// `fold-row`, ui/src/workspace/fold.tsx). Any other use of that property, and any keyframe of it, still fails.
const FOLD = { property: 'grid-template-rows', marks: /\.fold-row(?![\w-])(?:\[[^\]]*\]|:[\w-]+(?:\([^)]*\))?)*$/ };
const foldHeight = (d) => d.parent.selectors?.every((s) => FOLD.marks.test(s.trim()));
// Nothing loops without a cause. Two causes are named, and an endless animation stands only on a rule whose every
// selector ends on the element that carries one: the working sign (`[data-sign=working]`), and a place where an agent
// acts (the owner, 2026-12-02: “As long as work is going on, I find such a subtle pulsing of components good”): the
// element carrying `data-live` itself, or its own ::before or ::after (ui/src/workspace/arrivals.css). A rule that
// reaches anything else, a descendant of a live place included, still fails, and says which two exceptions there are.
const WORKING = /\[data-sign=["']?working["']?\]/;
const LIVE = /\[data-live\](?:\[[^\]]*\]|:[\w-]+(?:\([^)]*\))?)*(?:::(?:before|after))?$/;
const endless = (d) => d.parent.selectors?.every((s) => WORKING.test(s) || LIVE.test(s.trim()));
const LOOPS = ' (the two exceptions: the working sign, [data-sign=working], and a place where an agent acts, the element carrying [data-live] or its own ::before or ::after)';
const unless = (property) => (property === FOLD.property ? ' (the one exception is a fold\'s own height: a transition of ' + FOLD.property + ' on .fold-row)' : '');
function split(value) {
  return value.split(/,(?![^()]*\))/);
}
function inspectCSS(css, file) {
  const problems = [];
  css.walkAtRules(/keyframes$/, (at) =>
    at.walkDecls((d) => {
      if (!movable.has(d.prop)) problems.push(file + ' ' + at.params + ' moves ' + d.prop + unless(d.prop));
    }),
  );
  css.walkDecls((d) => {
    if (d.prop === 'transition' || d.prop === 'transition-property') {
      for (const property of split(d.value).map((v) => v.trim().split(/\s/)[0])) {
        if (!movable.has(property) && property !== 'none' && !(property === FOLD.property && foldHeight(d))) problems.push(file + ' transition ' + property + unless(property));
      }
    }
    if (/^animation/.test(d.prop) && /\binfinite\b/.test(d.value) && !endless(d)) problems.push(file + ' endless ' + d.value + LOOPS);
  });
  return problems;
}
async function main() {
  const issues = [];
  let keyframes = 0;
  for (const [file, css] of styles()) {
    issues.push(...inspectCSS(css, file));
    css.walkAtRules(/keyframes$/, () => keyframes++);
  }
  const base = source('parts.css');
  assert.match(
    base,
    /@media\(prefers-reduced-motion:reduce\)\{\*,::before,::after\{animation:none!important;transition:none!important/,
  );
  for (const file of files.filter((f) => /\.tsx?$/.test(f))) {
    const src = source(file);
    for (const m of src.matchAll(/\.animate\(\s*(\[[\s\S]*?\]|\{[^}]*\})\s*,/g)) {
      if (!src.includes('reduced') && !src.includes('prefers-reduced-motion') && !src.includes('motionAllowed'))
        issues.push(file + ' lacks a still path');
      for (const k of m[1].matchAll(/(?:\{|,)\s*(\w+)\s*:/g)) {
        if (!movable.has(k[1]) && !['offset', 'easing'].includes(k[1])) issues.push(file + ' moves ' + k[1]);
      }
    }
    if (/iterations\s*:\s*Infinity/.test(src)) issues.push(file + ' endless Web Animation');
  }
  const postcss = require('../ui/node_modules/postcss');
  assert.equal(
    inspectCSS(postcss.parse('@keyframes x{to{width:2px}}.wrong{transition:all 1s;animation:x 2s infinite}'), 'test')
      .length,
    3,
  );
  // The fold's exception and nothing wider: its own row's transition passes; the same property anywhere else, in a
  // keyframe, or on what a fold holds fails, and says which exception there is.
  assert.deepEqual(inspectCSS(postcss.parse(':root:not([data-effects=still],[data-effects=off]) .fold-row{transition:grid-template-rows 1s}.fold-row[data-open]{transition:grid-template-rows 1s}'), 'test'), []);
  const wider = inspectCSS(postcss.parse('.wrong{transition:grid-template-rows 1s}.fold-row .x{transition:grid-template-rows 1s}.fold-row,.wrong{transition:grid-template-rows 1s}.fold{transition:grid-template-rows 1s}.fold-rows{transition:grid-template-rows 1s}@keyframes y{to{grid-template-rows:1fr}}'), 'test');
  assert.equal(wider.length, 6, wider.join('\n'));
  assert.ok(wider.every((p) => p.includes('the one exception is a fold')), wider.join('\n'));
  // The two exceptions and nothing wider: the working sign and a live place's own element or pseudo-element loop; an
  // endless animation anywhere else (a descendant of a live place, a look-alike attribute, a rule that also reaches
  // another element) fails and names both exceptions.
  assert.deepEqual(inspectCSS(postcss.parse('[data-sign=working]{animation:w 1s infinite}.board-card[data-live]::before{animation:b 1s infinite}:root .x :is(.a,.b)[data-live]:not([data-live-away])::before{animation:b 1s infinite}.live-glyph[data-live]{animation:b 1s infinite}'), 'test'), []);
  const loops = inspectCSS(postcss.parse('.wrong{animation:b 1s infinite}[data-live] .x{animation:b 1s infinite}[data-live] ::before{animation:b 1s infinite}[data-lively]{animation:b 1s infinite}.a[data-live],.wrong{animation:b 1s infinite}.a[data-live-ending]::before{animation:b 1s infinite}'), 'test');
  assert.equal(loops.length, 6, loops.join('\n'));
  assert.ok(loops.every((p) => p.includes('[data-sign=working]') && p.includes('[data-live]')), loops.join('\n'));
  finish('Motion properties', issues, keyframes + ' keyframes');
  const example = await specimen(),
    browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(example.url);
    await page.waitForFunction(() => window.craft);
    const show = (name) => page.evaluate((n) => window.craft(n), name);
    const names = () => page.evaluate(() => document.getAnimations().map((a) => a.animationName));
    // Measure the loading delay in page time, even while other browser lanes are busy.
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2025-01-01T01:00:00Z'));
    await show('loading');
    await page.clock.runFor(950);
    assert.equal(await page.getByRole('status').count(), 0);
    await show('');
    await page.clock.runFor(200);
    assert.equal(await page.getByRole('status').count(), 0);
    await show('transfer');
    await page.clock.runFor(1050);
    assert(await page.getByRole('status').isVisible());
    await page.clock.runFor(9100);
    assert(await page.getByRole('progressbar').isVisible());
    assert.equal(await page.getByRole('status').count(), 0);
    await page.getByRole('button', { name: 'Stop' }).dispatchEvent('click');
    assert.equal(await page.locator('main').getAttribute('data-stopped'), 'true');
    await show('same-arrival');
    await page.clock.runFor(32);
    assert((await names()).includes('arrived'));
    await show('');
    await show('same-arrival');
    await page.clock.runFor(32);
    assert.deepEqual(await names(), [], 'reopening the same revision keeps only its mark');
    for (const still of ['full', 'os', 'app']) {
      await page.emulateMedia({ reducedMotion: still === 'os' ? 'reduce' : 'no-preference' });
      await page.evaluate((s) => (document.documentElement.dataset.effects = s === 'app' ? 'still' : 'full'), still);
      for (const name of [...signs, ...tools, 'needs-you', 'failed', 'board']) {
        await show(name);
        await page.clock.runFor(name.startsWith('loading') ? 1120 : 32);
        const animations = await names();
        const animated = signs.includes(name) || tools.includes(name);
        if (still === 'full' && animated)
          assert(animations.includes(tools.includes(name) ? 'tool-stroke' : name), name + ' ' + animations);
        else assert.deepEqual(animations, [], name + ' ' + still);
        if (still === 'full' && tools.includes(name)) {
          // The play itself: more than the one style animation, and only the properties a play may move.
          const moved = await page.evaluate(() => [
            document.getAnimations().length,
            ...new Set(document.getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap((f) => Object.keys(f)))),
          ]);
          assert(moved[0] > 1, name + ' plays what its tool makes');
          const may = ['transform', 'opacity', 'strokeDasharray', 'strokeDashoffset', 'offset', 'computedOffset', 'easing', 'composite'];
          assert.deepEqual(moved.slice(1).filter((k) => !may.includes(k)), [], name + ' moves only what a play may move');
        }
        if (name.startsWith('loading')) assert(await page.getByRole('status').isVisible());
        if (name === 'arrived') {
          await page.clock.runFor(1700);
          assert(await page.getByRole('img', { name: 'Changed' }).isVisible());
        }
        if (name === 'done') assert(await page.getByRole('button', { name: 'Kept' }).isVisible());
      }
    }
    console.log(
      'Loading delay, cancellation, one-shot signs, eleven tools, five independent steps and both still modes passed.',
    );
  } finally {
    await browser.close();
    await example.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
