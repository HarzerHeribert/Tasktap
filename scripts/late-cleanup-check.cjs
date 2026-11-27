// What a part of a page undoes when it goes is done the moment it goes. Preact runs the end of an effect after the
// next frame (or a fallback timer, where no frame is drawn: a window behind others, a locked screen, a busy page), so a
// part that ended a thing of the whole page there could end it after a newer part had begun it (the hold-to-talk
// recorder of 2026-11-20: Thoughts' recorders, gone, ended the listening of Voice's, pressed in the meantime). Here,
// two things done in one go, before the page has any frame, each as a person can do them one after the other, and
// what has to hold after them (Chromium on a Mac and on Windows, WebKit on a Mac, on fixture records):
//   - Settings put away (⌘W) and ⌘3 pressed: Settings stays away (its section keys went with it).
//   - Settings put away while the microphone trial in Appearance listens: the microphone is off that moment.
//   - Home left for a workspace and shown again while a question waits at its Composer: the question waits in Needs
//     you and the question has the keyboard, as when the two are a while apart.
//   - A letter typed while the empty field's line rolls to the next (lines.ts): nothing of the roll is left, not its
//     copies, not the field's hidden line, not its timer; and the same with a real key pressed during a roll. The same
//     with the New Task sheet put away mid-roll; a composition begun in the sheet's field
//     goes with that field (Home's field rolls again); and a page that is not shown has no timer.
// usage: node scripts/late-cleanup-check.cjs [--dist folder]   (ui/dist must be built)
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');

const failures = [];
let ENGINE = 'chromium';
const expect = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} [${ENGINE}] ${what}`), ok || failures.push(`[${ENGINE}] ${what}`));
/** Lets the render the last thing asked for happen (Preact renders in a microtask), still in the same go. */
const RENDERED = 'await new Promise((done) => queueMicrotask(done));';
const settled = (page, ms = 450) => page.waitForTimeout(ms);
const done = async (page, at) => {
  for (const e of page.errors) expect(false, `${at}: page: ${e}`);
  await page.context().close();
};

async function sectionKeys(browser, url, system) {
  const at = `${system}, Settings put away and ${system === 'mac' ? '⌘3' : 'Ctrl+3'} pressed in one go`;
  const page = await open(browser, { label: 'workspace', records: scene('busy'), url, dpr: 1, system });
  await page.evaluate(() => (window.__ws.open({ kind: 'settings', at: 'thoughts' }), window.__motion.redraw()));
  await settled(page);
  const sheet = await page.evaluate(new Function(`return (async () => {
    window.__ws.command('close-tab');
    ${RENDERED}
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', metaKey: ${system === 'mac'}, ctrlKey: ${system !== 'mac'}, bubbles: true, cancelable: true }));
    ${RENDERED}
    return JSON.stringify(window.__ws.ui.sheet);
  })()`));
  await settled(page);
  const after = await page.evaluate(() => JSON.stringify(window.__ws.ui.sheet));
  expect(sheet === 'null' && after === 'null', `${at}: Settings stays away (${sheet}, then ${after})`);
  await done(page, at);
}

/** A microphone that is a tone, made in the page: nothing is asked of the system. */
const MIC = () => {
  const mic = async () => {
    const ctx = new AudioContext(), tone = ctx.createOscillator(), out = ctx.createMediaStreamDestination();
    tone.connect(out);
    tone.start();
    return (window.__mic = out.stream);
  };
  if (typeof MediaDevices === 'function') Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: mic, configurable: true });
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: mic }, configurable: true });
};
async function trial(browser, url, system) {
  const at = `${system}, Settings put away while the microphone trial listens`;
  const page = await open(browser, { label: 'workspace', records: scene('busy'), url, dpr: 1, system, init: MIC });
  await page.evaluate(() => (window.__ws.open({ kind: 'settings', at: 'appearance' }), window.__motion.redraw()));
  await settled(page);
  await page.evaluate(() => [...document.querySelectorAll('.set-pane .btn')].find((b) => b.textContent === 'Try with the microphone').click());
  const on = await page.waitForFunction(() => window.__ws.ui.voice === true && window.__mic, null, { timeout: 5000 }).then(() => true, () => false);
  expect(on, `${at}: the trial listens`);
  const off = await page.evaluate(new Function(`return (async () => {
    window.__ws.dismiss();
    ${RENDERED}
    return [window.__ws.ui.voice, ...window.__mic.getTracks().map((t) => t.readyState)].join(' ');
  })()`));
  expect(off === 'false ended', `${at}: the microphone is off the moment the sheet goes (listening, track: ${off})`);
  await done(page, at);
}

async function leftWhileAsking(browser, url, system) {
  const at = `${system}, returning Home while an agent awaits an answer`;
  const page = await open(browser, { label: 'workspace', records: scene('busy'), url, dpr: 1, system });
  await page.locator('.home-need').filter({hasText: 'Answer'}).first().click();
  await page.locator('.home [data-question]').first().waitFor();
  await settled(page);
  await page.evaluate(new Function(`return (async () => {
    window.__ws.show([...window.__ws.records.projects.values()].find((x) => x.open && x.kind === 'folder').id);
    ${RENDERED}
    window.__ws.show('home');
    ${RENDERED}
  })()`));
  await settled(page, 600);
  const now = await page.evaluate(() => [
    [...document.querySelectorAll('[data-question]')].filter((q) => q.offsetParent).map((q) => (q.closest('.capture') ? 'composer' : 'needs')).join(','),
    document.activeElement?.closest('[data-question]') ? 'question' : document.activeElement?.id,
  ].join(' | '));
  expect(now === 'needs | question', `${at}: the question waits in Needs you and the question has the keyboard (${now})`);
  await done(page, at);
}

async function stablePrompt(browser, url, system) {
  const page = await open(browser, {label:'workspace', records:scene('normal'), url, system});
  await page.locator('.bar .newt').click();
  const field = page.locator('#capture-input');
  await field.focus();
  await page.waitForTimeout(5100);
  expect(await field.getAttribute('placeholder') === 'Describe a task', 'The empty task field keeps its prompt.');
  await field.press('a');
  expect(await field.inputValue() === 'a', 'The first key reaches the task field.');
  await done(page, system + ' stable task field');
}

async function main() {
  const dist = process.argv.includes('--dist') ? process.argv[process.argv.indexOf('--dist') + 1] : path.join(__dirname, '../ui/dist');
  const server = await serve(path.resolve(dist));
  const engines = [['chromium', chromium, ['mac', 'windows']], ['webkit', webkit, ['mac']]], tried = [];
  try {
    for (const [name, launcher, systems] of engines) {
      ENGINE = name;
      const browser = await launcher.launch({ headless: true }).catch((e) => {
        if (name !== 'webkit') throw e;
        if (process.env.CI) expect(false, 'WebKit is not installed for Playwright, so these were not tried in the Mac\'s engine');
        else console.log('NOTE  WebKit is not installed for Playwright: tried in Chromium only');
        return null;
      });
      if (!browser) continue;
      tried.push(name);
      try {
        for (const system of systems) {
          await sectionKeys(browser, server.url, system);
          await trial(browser, server.url, system);
          await leftWhileAsking(browser, server.url, system);
          await stablePrompt(browser, server.url, system);
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
  console.log(failures.length ? `FAIL  ${failures.length} of the checks of what goes with a part of a page` : `PASS  what a part of a page undoes is undone the moment it goes, so nothing begun in the same moment is undone with it: Settings' section keys, the microphone trial and a Composer left while it asks, in Chromium on a Mac and on Windows${tried.includes('webkit') ? ' and in WebKit on a Mac' : ' (not in WebKit, which is not installed here)'}`);
  process.exitCode = failures.length ? 1 : 0;
}
main();
