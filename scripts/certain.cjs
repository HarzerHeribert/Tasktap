// Deterministic, state-and-token-based measurement helpers for page checks.
// Principle:
//  - No hardcoded timing numbers in checks; read durations/delays/easings from the product's CSS tokens.
//  - Wait for explicit START -> END states by event (MutationObserver / Animation.finished / transitionrun), never fixed windows.
//  - Assert behaviour (state sequence, declared timings, end values, driven-time intermediate values where behaviour requires it).
//  - Record measured vs declared duration and ratio to stdout and ALIGN52_TIMINGS_LOG (JSONL); never fail on the ratio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function parseTimeMs(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return NaN;
  const n = parseFloat(value);
  if (Number.isNaN(n)) return NaN;
  return value.endsWith('ms') ? n : value.endsWith('s') ? n * 1000 : n;
}

/** Read a CSS custom property from :root. */
async function token(page, name) {
  return page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
}

/** Read a CSS duration custom property from :root in milliseconds. */
async function duration(page, name) {
  const raw = await token(page, name);
  const ms = parseTimeMs(raw);
  assert.ok(Number.isFinite(ms), `CSS token ${name} is not a duration: ${JSON.stringify(raw)}`);
  return ms;
}

/** Read several CSS duration custom properties in one round-trip. */
async function durations(page, names) {
  const raw = await page.evaluate((list) => {
    const s = getComputedStyle(document.documentElement);
    const out = {};
    for (const n of list) out[n] = s.getPropertyValue(n).trim();
    return out;
  }, names);
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const ms = parseTimeMs(v);
    assert.ok(Number.isFinite(ms), `CSS token ${k} is not a duration: ${JSON.stringify(v)}`);
    out[k] = ms;
  }
  return out;
}

function runnerLabel() {
  return process.env.RUNNER_NAME || process.env.ImageOS || (process.env.GITHUB_ACTIONS ? 'github-actions' : `local-${process.platform}-${process.arch}`);
}

function timingsPath() {
  if (process.env.ALIGN52_TIMINGS_LOG) return process.env.ALIGN52_TIMINGS_LOG;
  if (process.env.RUNNER_TEMP) return path.join(process.env.RUNNER_TEMP, 'pages', 'timings.jsonl');
  return null;
}

/** Record one observed movement: prints a single line and appends JSONL to ALIGN52_TIMINGS_LOG if configured. Never fails on ratio. */
function recordTiming({ check, engine, movement, states = [], measuredMs, declaredMs, formula = '' }) {
  const measured = Number.isFinite(measuredMs) ? Math.round(measuredMs * 10) / 10 : null;
  const declared = Number.isFinite(declaredMs) ? Math.round(declaredMs * 10) / 10 : null;
  const ratio = measured != null && declared != null && declared > 0 ? Math.round((measured / declared) * 100) / 100 : null;
  const entry = {
    check,
    engine,
    movement,
    states: states.map((s) => ({ state: s.state, t: Math.round(s.t * 10) / 10 })),
    measuredMs: measured,
    declaredMs: declared,
    ratio,
    formula,
    runner: runnerLabel(),
  };
  const stateStr = entry.states.map((s) => `${s.state}@${s.t}`).join('->');
  const ratioStr = ratio != null ? ` ratio=${ratio.toFixed(2)}x` : '';
  const formStr = formula ? ` [${formula}]` : '';
  console.log(`timing [${check}/${engine}] ${movement}: measured=${measured ?? '?'}ms declared=${declared ?? '?'}ms${ratioStr}${formStr}${stateStr ? ' states=' + stateStr : ''}`);
  const file = timingsPath();
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
  }
  return entry;
}

/** Print a summary of the slowest ratios recorded in a JSONL timings file. */
function summarizeTimings(file, topN = 10) {
  if (!file || !fs.existsSync(file)) {
    console.log('timings summary: none recorded');
    return;
  }
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
  const withRatio = rows.filter((r) => typeof r.ratio === 'number' && Number.isFinite(r.ratio));
  withRatio.sort((a, b) => b.ratio - a.ratio);
  console.log(`timings summary: ${rows.length} movements recorded (${withRatio.length} with declared duration); slowest ratios:`);
  for (const r of withRatio.slice(0, topN)) {
    console.log(`  ${r.ratio.toFixed(2)}x  ${r.measuredMs}ms / ${r.declaredMs}ms  [${r.check}/${r.engine}] ${r.movement}${r.formula ? ' (' + r.formula + ')' : ''}`);
  }
}

/** Yield `n` animation frames so layout/paint/Preact effects commit without any wall-clock sleep. */
async function nextFrames(page, n = 2) {
  await page.evaluate((count) => new Promise((done) => {
    const step = (left) => (left <= 0 ? done() : requestAnimationFrame(() => step(left - 1)));
    step(count);
  }), n);
}

/** Finish all running finite CSS animations and transitions on a Page or Locator and yield 2 RAFs for callbacks. */
async function finishMotion(target) {
  const run = (el) => {
    const root = el || document;
    if (el instanceof Element) void getComputedStyle(el).opacity;
    const anims = (root === document ? document.getAnimations() : root.getAnimations({ subtree: true }))
      .filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity);
    for (const a of anims) {
      try { a.finish(); } catch {}
    }
    return Promise.allSettled(anims.map((a) => a.finished))
      .then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  if (typeof target.count !== 'function') {
    await target.evaluate(run);
  } else {
    const count = await target.count();
    if (count > 0) await target.first().evaluate(run);
  }
}

/** Wait for all finite animations inside `locator` to finish naturally via their `finished` promises, asserting none are infinite. */
async function expectStill(locator, what, { check, engine, movement, declaredMs, formula } = {}) {
  const result = await locator.evaluate(async (el) => {
    const t0 = performance.now();
    const anims = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running');
    const infinite = anims.filter((a) => a.effect?.getTiming().iterations === Infinity)
      .map((a) => a.animationName ?? a.transitionProperty ?? a.constructor.name);
    if (infinite.length) return { ok: false, infinite, running: [], measuredMs: 0, count: anims.length };
    if (anims.length) await Promise.allSettled(anims.map((a) => a.finished));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const stillRunning = el.getAnimations({ subtree: true })
      .filter((a) => a.playState === 'running')
      .map((a) => a.animationName ?? a.transitionProperty ?? a.constructor.name);
    return {
      ok: stillRunning.length === 0,
      infinite: [],
      running: stillRunning,
      movingAttr: el.getAttribute('data-moving'),
      measuredMs: performance.now() - t0,
      count: anims.length,
    };
  });
  assert.deepEqual(result.infinite, [], `${what}: infinite animation running (${JSON.stringify(result.infinite)})`);
  assert.deepEqual(result.running, [], `${what}: still moves after all animations finished (${JSON.stringify(result.running)})`);
  if (check && movement) {
    recordTiming({
      check,
      engine,
      movement,
      states: [{ state: 'running', t: 0 }, { state: 'still', t: result.measuredMs }],
      measuredMs: result.measuredMs,
      declaredMs,
      formula,
    });
  }
  return result;
}

/**
 * Observe a Fold (`ui/src/workspace/fold.tsx`) deterministically across its explicit states:
 *  - 'opens': closed -> opening -> open, stepping the grid-template-rows CSSTransition at [0, .2, .4, .6, .8, 1]
 *    to verify monotonic single-movement growth, then letting it finish naturally and asserting finalHeight === h(1).
 *  - 'closes': open -> closing -> closed, stepping the CSSTransition to verify monotonic shrink, then awaiting DOM removal.
 *  - 'at once' / 'gone at once' (reduced motion): verifies zero transitions/animations fire and end state holds immediately.
 * No hardcoded timing windows or timeouts; reads --t-menu-in / --t-menu-out from the page and records measured vs declared.
 */
async function observeFold(page, selector, act, how, what, meta = {}) {
  const tokenName = how === 'opens' ? '--t-menu-in' : how === 'closes' ? '--t-menu-out' : '--t-instant';
  const declaredMs = await duration(page, tokenName);
  const setup = page.evaluate(([sel, mode]) => new Promise((resolve) => {
    const t0 = performance.now();
    const states = [];
    const note = (state) => {
      if (!states.length || states[states.length - 1].state !== state) {
        states.push({ state, t: performance.now() - t0 });
      }
    };
    const heightOf = (el) => (el ? Math.round(el.getBoundingClientRect().height * 10) / 10 : -1);
    const initialEl = document.querySelector(sel);
    note(initialEl ? (initialEl.getAttribute('data-fold-state') || 'open') : 'closed');
    const startH = heightOf(initialEl);

    if (mode === 'at once' || mode === 'gone at once') {
      const unexpected = [];
      const onMotion = (e) => {
        const el = document.querySelector(sel);
        if (el && (e.target === el || el.contains(e.target))) {
          unexpected.push(e.type + ':' + (e.propertyName || e.animationName || ''));
        }
      };
      document.addEventListener('transitionrun', onMotion, true);
      document.addEventListener('animationstart', onMotion, true);
      const checkDone = () => {
        const el = document.querySelector(sel);
        if (mode === 'at once' && el && el.getAttribute('data-fold-state') === 'open') {
          note('open');
          obs.disconnect();
          requestAnimationFrame(() => requestAnimationFrame(() => {
            document.removeEventListener('transitionrun', onMotion, true);
            document.removeEventListener('animationstart', onMotion, true);
            const running = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length;
            resolve({
              states,
              startH,
              finalH: heightOf(el),
              moving: el.getAttribute('data-moving'),
              unexpected,
              running,
              measuredMs: states[states.length - 1].t - states[0].t,
            });
          }));
        } else if (mode === 'gone at once' && !el) {
          note('closed');
          obs.disconnect();
          requestAnimationFrame(() => requestAnimationFrame(() => {
            document.removeEventListener('transitionrun', onMotion, true);
            document.removeEventListener('animationstart', onMotion, true);
            resolve({
              states,
              startH,
              finalH: -1,
              moving: null,
              unexpected,
              running: 0,
              measuredMs: states[states.length - 1].t - states[0].t,
            });
          }));
        }
      };
      const obs = new MutationObserver(checkDone);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fold-state', 'data-moving'] });
      return;
    }

    // Animated open or close: capture the grid-template-rows CSSTransition on transitionrun,
    // drive it synchronously across [0, 0.2, 0.4, 0.6, 0.8, 1] to verify exact intermediate heights,
    // then replay from 0 and await the real product end state (data-fold-state="open" or DOM removal).
    let captured = null;
    let playAt = 0;
    const onRun = (e) => {
      if (e.propertyName !== 'grid-template-rows') return;
      const el = document.querySelector(sel);
      if (!el || e.target !== el || captured) return;
      const tr = el.getAnimations().find((a) => a.transitionProperty === 'grid-template-rows');
      if (!tr) return;
      document.removeEventListener('transitionrun', onRun, true);
      note(mode === 'opens' ? 'opening' : 'closing');
      tr.pause();
      const timing = tr.effect.getTiming();
      const dur = Number(timing.duration);
      const samples = [];
      for (const frac of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
        tr.currentTime = dur * frac;
        samples.push(heightOf(el));
      }
      const style = getComputedStyle(el);
      captured = { dur, samples, easing: style.transitionTimingFunction };
      tr.currentTime = 0;
      playAt = performance.now();
      tr.play();
      checkEnd();
    };
    document.addEventListener('transitionrun', onRun, true);

    const checkEnd = () => {
      const el = document.querySelector(sel);
      if (el) {
        const st = el.getAttribute('data-fold-state');
        if (st && st !== states[states.length - 1]?.state) note(st);
      }
      if (!captured) return;
      if (mode === 'opens' && el && el.getAttribute('data-fold-state') === 'open' && !el.hasAttribute('data-moving')) {
        obs.disconnect();
        const endAt = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          resolve({
            states,
            startH,
            finalH: heightOf(el),
            moving: el.getAttribute('data-moving'),
            foldState: el.getAttribute('data-fold-state'),
            dur: captured.dur,
            samples: captured.samples,
            easing: captured.easing,
            measuredMs: endAt - playAt,
          });
        }));
      } else if (mode === 'closes' && !el) {
        note('closed');
        obs.disconnect();
        const endAt = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          resolve({
            states,
            startH,
            finalH: -1,
            moving: null,
            foldState: null,
            dur: captured.dur,
            samples: captured.samples,
            easing: captured.easing,
            measuredMs: endAt - playAt,
          });
        }));
      }
    };
    const obs = new MutationObserver(checkEnd);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fold-state', 'data-moving'] });
  }), [selector, how]);

  await act();
  const res = await setup;
  const diag = JSON.stringify({ ...res, declaredMs, token: tokenName });

  if (how === 'opens') {
    assert.deepEqual(res.states.map((s) => s.state), ['closed', 'opening', 'open'], `${what}: unexpected fold states ${diag}`);
    assert.equal(res.dur, declaredMs, `${what}: transition duration does not match ${tokenName} ${diag}`);
    assert.ok(res.finalH > 8, `${what}: fold did not open ${diag}`);
    const top = res.samples[res.samples.length - 1];
    assert.equal(res.finalH, top, `${what}: fold changed height after its transition ended (two-step growth) ${diag}`);
    assert.equal(res.moving, null, `${what}: fold still marked data-moving after opening ${diag}`);
    const between = res.samples.slice(1, -1).filter((h) => h > res.samples[0] + 1 && h < top - 1);
    assert.ok(between.length >= 2, `${what}: fold did not pass through intermediate heights ${diag}`);
    for (let i = 1; i < res.samples.length; i++) {
      assert.ok(res.samples[i] >= res.samples[i - 1], `${what}: fold height was not monotonic while opening ${diag}`);
    }
  } else if (how === 'closes') {
    assert.deepEqual(res.states.map((s) => s.state), ['open', 'closing', 'closed'], `${what}: unexpected fold states ${diag}`);
    assert.equal(res.dur, declaredMs, `${what}: close transition duration does not match ${tokenName} ${diag}`);
    assert.equal(res.finalH, -1, `${what}: closed fold stays in the page ${diag}`);
    const between = res.samples.slice(1, -1).filter((h) => h > res.samples[res.samples.length - 1] + 1 && h < res.samples[0] - 1);
    assert.ok(between.length >= 2, `${what}: fold did not shrink through intermediate heights ${diag}`);
    for (let i = 1; i < res.samples.length; i++) {
      assert.ok(res.samples[i] <= res.samples[i - 1], `${what}: fold height was not monotonic while closing ${diag}`);
    }
  } else if (how === 'at once') {
    assert.deepEqual(res.states.map((s) => s.state), ['closed', 'open'], `${what}: reduced-motion fold did not jump to open ${diag}`);
    assert.deepEqual(res.unexpected, [], `${what}: reduced-motion fold ran transitions/animations ${diag}`);
    assert.equal(res.running, 0, `${what}: reduced-motion fold left animations running ${diag}`);
    assert.equal(res.moving, null, `${what}: reduced-motion fold set data-moving ${diag}`);
    assert.ok(res.finalH > 8, `${what}: reduced-motion fold did not open ${diag}`);
  } else {
    assert.deepEqual(res.states.map((s) => s.state), ['open', 'closed'], `${what}: reduced-motion fold did not jump to closed ${diag}`);
    assert.deepEqual(res.unexpected, [], `${what}: reduced-motion fold ran transitions/animations ${diag}`);
    assert.equal(res.finalH, -1, `${what}: reduced-motion fold stayed in the page ${diag}`);
  }

  if (meta.check) {
    recordTiming({
      check: meta.check,
      engine: meta.engine,
      movement: `${what} (${how})`,
      states: res.states,
      measuredMs: res.measuredMs,
      declaredMs,
      formula: tokenName,
    });
  }
  return res;
}

/**
 * Sample an infinite / cyclic CSS animation across multiple elements at exact driven-time fractions
 * to verify phase lock and motion without wall-clock sleeps.
 */
async function driveAnimationPhase(page, selectors, animName, fractions = [0, 0.25, 0.5]) {
  return page.evaluate(async ([list, name, fracs]) => {
    const anims = list.map((s) => {
      const root = document.querySelector(s);
      return root ? root.getAnimations({ subtree: true }).find((a) => a.animationName === name) : null;
    });
    if (anims.some((a) => !a)) return { ok: false, missing: anims.map((a, i) => (a ? null : list[i])).filter(Boolean) };
    const startTimes = anims.map((a) => a.startTime);
    const durations = anims.map((a) => Number(a.effect.getComputedTiming().duration));
    const dur = durations[0];
    const saved = anims.map((a) => ({ playState: a.playState, currentTime: a.currentTime, startTime: a.startTime }));
    const readings = [];
    for (const a of anims) a.pause();
    for (const f of fracs) {
      for (const a of anims) a.currentTime = dur * f;
      readings.push(anims.map((a) => a.effect.getComputedTiming().progress.toFixed(3)));
    }
    anims.forEach((a, i) => {
      if (saved[i].playState === 'running') {
        a.play();
        if (saved[i].startTime !== null) a.startTime = saved[i].startTime;
      } else {
        a.currentTime = saved[i].currentTime;
      }
    });
    await Promise.allSettled(anims.map((a) => a.ready));
    anims.forEach((a, i) => {
      if (saved[i].playState === 'running' && saved[i].startTime !== null) a.startTime = saved[i].startTime;
    });
    return { ok: true, dur, durations, startTimes, readings };
  }, [selectors, animName, fractions]);
}


/** Wait for all finite running animations (optionally inside `rootSelector`) to finish naturally, plus 2 RAFs. */
async function waitFinite(page, rootSelector = null) {
  await page.evaluate(async (sel) => {
    const findFinite = () => document.getAnimations().filter((a) => {
      if (a.playState !== 'running') return false;
      const timing = a.effect?.getTiming?.();
      if (!timing || timing.iterations === Infinity) return false;
      if (!sel) return true;
      const t = a.effect?.target;
      return t instanceof Element && !!t.closest(sel);
    });
    for (;;) {
      const anims = findFinite();
      if (anims.length) {
        await Promise.allSettled(anims.map((a) => a.finished));
        await new Promise((done) => requestAnimationFrame(done));
        continue;
      }
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      if (!findFinite().length) break;
    }
  }, rootSelector);
}

/** Wait until all finite animations inside `rootSelector` have finished (including any started on the next paint frame), then return any still-running animations. */
async function waitAtRest(page, rootSelector = '.project-page, .board-worktable') {
  return page.evaluate(async (sel) => {
    const findFinite = () => document.getAnimations().filter((a) => {
      if (a.playState !== 'running') return false;
      const timing = a.effect?.getTiming?.();
      if (!timing || timing.iterations === Infinity) return false;
      const t = a.effect?.target;
      return t instanceof Element && !!t.closest(sel);
    });
    for (;;) {
      const anims = findFinite();
      if (anims.length) {
        await Promise.allSettled(anims.map((a) => a.finished));
        await new Promise((done) => requestAnimationFrame(done));
        continue;
      }
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      if (!findFinite().length) break;
    }
    return document.getAnimations().filter((a) => {
      const t = a.effect?.target;
      return a.playState === 'running' && t instanceof Element && !!t.closest(sel);
    }).map((a) => (a.effect.target.className?.baseVal ?? a.effect.target.className) + ' ' + (a.animationName ?? a.constructor.name));
  }, rootSelector);
}

/** Wait by MutationObserver until `selector` matches `attr` === `value` (`'*'` = present, `null` = absent or element gone). */
async function waitState(page, selector, attr, value) {
  return page.evaluate(([sel, key, target]) => new Promise((resolve) => {
    const t0 = performance.now();
    const matches = () => {
      const el = document.querySelector(sel);
      if (target === null) return !el || el.getAttribute(key) === null;
      if (!el) return false;
      const cur = el.getAttribute(key);
      return target === '*' ? cur !== null : cur === target;
    };
    if (matches()) return resolve({ measuredMs: 0 });
    const obs = new MutationObserver(() => {
      if (matches()) {
        obs.disconnect();
        resolve({ measuredMs: performance.now() - t0 });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [key] });
  }), [selector, attr, value]);
}

/** Wait by MutationObserver until zero elements match `selector`, then yield 2 RAFs. */
async function waitGone(page, selector) {
  return page.evaluate((sel) => new Promise((resolve) => {
    const t0 = performance.now();
    const done = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve({ measuredMs: performance.now() - t0 })));
    if (document.querySelectorAll(sel).length === 0) return done();
    const obs = new MutationObserver(() => {
      if (document.querySelectorAll(sel).length === 0) {
        obs.disconnect();
        done();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true });
  }), selector);
}

/** Wait until the board plane has loaded all pictures/diagrams, finished travel/arrivals/finite animations, and committed ResizeObserver layout. */
async function waitPlaneSettled(page) {
  await page.evaluate(() => new Promise((resolve) => {
    const ready = () => {
      if (document.querySelector('.canvas-diagram-wait')) return false;
      if (document.querySelector('.project-board[data-travel], .project-board[data-prepare-travel]')) return false;
      if (document.querySelector('.board-plane[data-arrivals-state="arriving"]')) return false;
      const figs = [...document.querySelectorAll('.board-plane figure.face-art')];
      if (figs.some((f) => f.dataset.pictureState === 'loading')) return false;
      const imgs = [...document.querySelectorAll('.board-plane img')];
      if (imgs.some((i) => !i.complete || i.style.visibility === 'hidden')) return false;
      return true;
    };
    const pose = () => {
      const plane = document.querySelector('.board-plane');
      if (!plane) return '';
      return getComputedStyle(plane).transform + '|' + [...plane.querySelectorAll(':scope > [data-board-key]')]
        .map((e) => e.style.left + ',' + e.style.top + ',' + e.offsetWidth + 'x' + e.offsetHeight).join(';');
    };
    const finish = async () => {
      for (;;) {
        const anims = document.getAnimations().filter((a) => {
          if (a.playState !== 'running') return false;
          const timing = a.effect?.getTiming?.();
          if (!timing || timing.iterations === Infinity) return false;
          const t = a.effect?.target;
          return t instanceof Element && !!t.closest('.board-plane');
        });
        if (!anims.length) break;
        await Promise.allSettled(anims.map((a) => a.finished));
        await new Promise((r) => requestAnimationFrame(r));
      }
      if (!ready()) return watch();
      // Confirm ResizeObserver/fit() has committed across 2 paint frames with no further geometry change.
      const before = pose();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!ready() || pose() !== before) return watch();
        resolve();
      }));
    };
    const watch = () => {
      if (ready()) return void finish();
      const obs = new MutationObserver(() => {
        if (ready()) {
          obs.disconnect();
          void finish();
        }
      });
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-travel', 'data-prepare-travel', 'data-arrivals-state', 'data-picture-state', 'data-format', 'style', 'class'] });
      for (const img of document.querySelectorAll('.board-plane img')) {
        if (!img.complete) img.addEventListener('load', () => { if (ready()) { obs.disconnect(); void finish(); } }, { once: true });
      }
    };
    watch();
  }));
}

/**
 * Observe a `showOnBoard` camera travel (`data-travel` on `.project-board`) across `act()`.
 * Waits for `idle -> travelling -> idle` (or reduced-motion `boardview` when `expectGlide` is false).
 * Records timing against `--t-card` when `meta.check` is provided.
 */
async function observeTravel(page, act, meta = {}) {
  const declaredMs = await duration(page, '--t-card');
  const expectGlide = meta.expectGlide !== undefined
    ? meta.expectGlide
    : await page.evaluate(() => !matchMedia('(prefers-reduced-motion: reduce)').matches
        && !['still', 'off'].includes(document.documentElement.dataset.effects || ''));
  const setup = page.evaluate((glide) => new Promise((resolve) => {
    const t0 = performance.now();
    const states = [{ state: 'idle', t: 0 }];
    const note = (s) => {
      if (states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 });
    };
    let sawTravel = false;
    let travelStart = 0;
    let finished = false;
    const done = (travelled) => {
      if (finished) return;
      finished = true;
      obs.disconnect();
      const endAt = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => resolve({
        states,
        travelled,
        measuredMs: travelled ? endAt - travelStart : endAt - t0,
      })));
    };
    const check = () => {
      const port = document.querySelector('.project-board');
      const travelling = !!port?.hasAttribute('data-travel');
      if (travelling && !sawTravel) {
        sawTravel = true;
        travelStart = performance.now();
        note('travelling');
      } else if (!travelling && sawTravel) {
        note('idle');
        done(true);
      }
    };
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-travel'] });
    if (!glide) {
      const onView = () => {
        document.removeEventListener('boardview', onView, true);
        note('jumped');
        done(false);
      };
      document.addEventListener('boardview', onView, true);
    }
  }), expectGlide);
  await act();
  const res = await setup;
  if (meta.check) {
    recordTiming({
      check: meta.check,
      engine: meta.engine,
      movement: meta.movement || 'camera travel',
      states: res.states,
      measuredMs: res.measuredMs,
      declaredMs: res.travelled ? declaredMs : 0,
      formula: res.travelled ? '--t-card' : '--t-instant',
    });
  }
  return res;
}

/**
 * Observe a sheet (`ui/src/workspace/sheets.tsx`) opening (`closed -> opening -> open`)
 * or closing (`open -> closing -> closed`) by its `data-sheet-state` attribute.
 */
async function observeSheet(page, selector, mode, act, meta = {}) {
  const tokenName = mode === 'opens' ? '--t-pane-in' : mode === 'closes' ? '--t-pane-out' : '--t-instant';
  const declaredMs = await duration(page, tokenName);
  const setup = page.evaluate(([sel, m]) => new Promise((resolve) => {
    const t0 = performance.now();
    const states = [];
    const note = (s) => {
      if (!states.length || states[states.length - 1].state !== s) states.push({ state: s, t: performance.now() - t0 });
    };
    const initial = document.querySelector(sel);
    note(initial ? (initial.getAttribute('data-sheet-state') || 'open') : 'closed');
    let phaseStart = t0;
    const check = () => {
      const el = document.querySelector(sel);
      const st = el ? (el.getAttribute('data-sheet-state') || 'open') : 'closed';
      if (st !== states[states.length - 1]?.state) {
        if (st === 'opening' || st === 'closing') phaseStart = performance.now();
        note(st);
      }
      if (m === 'opens' && st === 'open') {
        obs.disconnect();
        const endAt = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - phaseStart })));
      } else if (m === 'closes' && st === 'closed') {
        obs.disconnect();
        const endAt = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve({ states, measuredMs: endAt - phaseStart })));
      }
    };
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sheet-state'] });
  }), [selector, mode]);
  await act();
  const res = await setup;
  if (meta.check) {
    recordTiming({
      check: meta.check,
      engine: meta.engine,
      movement: meta.movement || `sheet ${mode}`,
      states: res.states,
      measuredMs: res.measuredMs,
      declaredMs,
      formula: tokenName,
    });
  }
  return res;
}

if (require.main === module) {
  const idx = process.argv.indexOf('--summary');
  if (idx >= 0) summarizeTimings(process.argv[idx + 1]);
}

module.exports = {
  parseTimeMs,
  token,
  duration,
  durations,
  recordTiming,
  summarizeTimings,
  nextFrames,
  finishMotion,
  expectStill,
  observeFold,
  driveAnimationPhase,
  waitFinite,
  waitAtRest,
  waitState,
  waitGone,
  waitPlaneSettled,
  observeTravel,
  observeSheet,
};
