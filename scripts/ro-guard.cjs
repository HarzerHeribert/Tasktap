// Names the size observer that resizes what is observed, instead of the browser's "ResizeObserver loop completed
// with undelivered notifications", which appears only when a slow machine delivers at an unlucky moment.
//
// Loaded before any check (NODE_OPTIONS in ci-pages.sh, and by check-browser.cjs). Every Playwright context the check
// opens gets a ResizeObserver that wraps each callback: it measures the layout size of every observed element before
// the callback and again once the callback and the microtasks it queued (a Preact redraw) are done, and compares that
// last measure with the first measure of the next callback of the same delivery. An observed element that changed size
// means code ran during delivery that moved layout. That is the error on a loaded machine, whatever the machine does
// here. The check then fails at its end with the callback's text, every callback of that delivery so far, and the
// element. A callback measures and defers what it writes and what it redraws (ui/src/frame.ts).
const path = require('node:path');

function detector() {
  if (window.__resizeGuard) return;
  window.__resizeGuard = true;
  const Native = window.ResizeObserver;
  const watching = new Set();
  // Elements first observed while a callback is running: the browser skips such an observation when the element is
  // not deeper in the page than the ones just delivered, and reports the same error.
  const added = new Set();
  let delivering = 0;
  // One delivery: the callbacks the browser runs in one rendering update, with nothing but their microtasks between
  // them. It ends at the next animation frame or the next task, whichever comes first. A record names every callback
  // of the delivery so far: what ran before the named one, and whether it came first, after which any microtask that
  // waited for the delivery runs (docs/build/ci-green6.md).
  // The test clock replaces requestAnimationFrame after this script has run; this one and the message stay real.
  const frame = window.requestAnimationFrame.bind(window), ends = new MessageChannel();
  let pass = null, last = null, named = false;
  const end = () => ((pass = null), (last = null), (named = false));
  ends.port1.onmessage = end;
  const label = (t) => {
    const data = [...(t.attributes || [])].filter((a) => a.name.startsWith('data-') || a.name === 'id').map((a) => `${a.name}=${a.value.slice(0, 40)}`);
    const cls = String(t.className && t.className.baseVal !== undefined ? t.className.baseVal : t.className || '').trim().slice(0, 60);
    return `${(t.tagName || t.nodeName).toLowerCase()}${cls ? '.' + cls.replace(/\s+/g, '.') : ''}${data.length ? '[' + data.join(' ') + ']' : ''}`;
  };
  // Layout sizes: untransformed, so a board's camera zoom is not a resize.
  const sizes = () => {
    const all = new Map();
    for (const o of watching) for (const t of o.targets) {
      if (!t.isConnected || all.has(t)) continue;
      const css = getComputedStyle(t);
      all.set(t, [parseFloat(css.width) || 0, parseFloat(css.height) || 0, t.clientWidth, t.clientHeight]);
    }
    return all;
  };
  const changed = (from, to, callback, when, delivered) => {
    let found = 0;
    for (const [t, was] of from) {
      const now = to.get(t);
      if (!now || !now.some((v, i) => Math.abs(v - was[i]) > 0.01)) continue;
      found++;
      named = true;
      window.__resizeGuardFound({ callback, target: label(t), before: was.slice(0, 2), after: now.slice(0, 2), when, delivered, url: location.pathname + location.search });
    }
    return found;
  };
  // The browser's own report comes right after a delivery whose elements moved after the last measure: a redraw
  // deeper than three turns after the delivery's last callback. Name what moved since that measure, and the delivery.
  window.addEventListener('error', (e) => {
    if (!pass || !/ResizeObserver loop/.test(String(e.message))) return;
    if (last && changed(last.after, sizes(), last.text, 'in a later microtask, after the last measure of the delivery', [...pass])) return;
    if (named) return;
    window.__resizeGuardFound({ callback: last ? last.text : '', target: 'no measured element', before: '', after: '', when: 'the browser reported an undelivered notification', delivered: [...pass], url: location.pathname + location.search });
  }, true);
  window.ResizeObserver = class {
    constructor(callback) {
      this.targets = new Set();
      const text = String(callback).replace(/\s+/g, ' ').slice(0, 140);
      let first = true;
      this.native = new Native((entries) => {
        // TASKTAP_RO_SEEN: which observers a check reaches.
        if (first && window.__resizeGuardSeen) { first = false; window.__resizeGuardSeen(text); }
        if (!pass) {
          pass = [];
          frame(end);
          ends.port2.postMessage(0);
        }
        const before = sizes();
        // Between the previous callback's last measure and this first one only the rest of that callback's microtasks
        // ran: a redraw deeper than three turns, which neither window would see otherwise.
        if (last) changed(last.after, before, last.text, 'in a later microtask of that callback', [...pass]);
        pass.push(text.slice(0, 70));
        const delivered = [...pass];
        delivering++;
        const settled = () => {
          if (--delivering === 0) {
            for (const t of added) {
              if (t.isConnected && (t.clientWidth || t.clientHeight || t.getClientRects().length)) {
                named = true;
                window.__resizeGuardFound({ callback: text, target: label(t), before: 'not yet observed', after: 'observed during delivery', delivered, url: location.pathname + location.search });
              }
            }
            added.clear();
          }
          const after = sizes();
          changed(before, after, text, 'during the callback or its first three microtask turns', delivered);
          if (pass) last = { text, after };
        };
        // The microtasks of a redraw queue their own; three turns cover a layout effect that redraws once more.
        queueMicrotask(() => queueMicrotask(() => queueMicrotask(settled)));
        return callback.call(this, entries, this);
      });
    }
    observe(target, options) { if (delivering && !this.targets.has(target)) added.add(target); this.targets.add(target); watching.add(this); return this.native.observe(target, options); }
    unobserve(target) { this.targets.delete(target); return this.native.unobserve(target); }
    disconnect() { this.targets.clear(); watching.delete(this); return this.native.disconnect(); }
  };
}

const found = [];
const seen = new WeakSet();
const reached = process.env.TASKTAP_RO_SEEN;
async function guard(context) {
  if (seen.has(context)) return context;
  seen.add(context);
  await context.exposeBinding('__resizeGuardFound', (_source, record) => {
    found.push(record);
    if (found.length <= 12) console.error('A ResizeObserver callback resized an observed element during delivery:', JSON.stringify(record));
  });
  if (reached) await context.exposeBinding('__resizeGuardSeen', (_source, text) => require('node:fs').appendFileSync(reached, `${path.basename(process.argv[1] || '')}\t${text}\n`));
  await context.addInitScript(detector);
  return context;
}

if (!global.__resizeGuard) {
  global.__resizeGuard = true;
  let playwright;
  try {
    playwright = require(require.resolve('playwright', { paths: [path.join(__dirname, '..')] }));
  } catch {
    return; // A process without the browsers has no pages to guard.
  }
  for (const type of [playwright.chromium, playwright.webkit]) {
    const launch = type.launch.bind(type);
    type.launch = async (...args) => {
      const browser = await launch(...args);
      const newContext = browser.newContext.bind(browser), newPage = browser.newPage.bind(browser);
      browser.newContext = async (...options) => guard(await newContext(...options));
      browser.newPage = async (...options) => {
        const page = await newPage(...options);
        await guard(page.context());
        return page;
      };
      return browser;
    };
  }
  process.on('exit', () => {
    if (!found.length) return;
    console.error(`${found.length} size observer writes resized an observed element; see ui/src/frame.ts and docs/build/ci-green5.md.`);
    process.exitCode = 1;
  });
}
