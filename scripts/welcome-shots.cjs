// “The workspace” and “Signs”. Record the three current Welcome pages, the
// measured speech download and the way back through Settings. Use fixture
// records and a disposable browser, including for the folder picker.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { projects } = require('./projects-fixtures.cjs');

const out = path.resolve(process.argv[2] || 'welcome');
fs.mkdirSync(out, { recursive: true });
const failures = [];
const expect = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));
const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`) });
const ready = (page) => page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 15000 });
const speech = (r, model = 'none') => ((r.speech = { supported: true, model, have: model === 'ready' ? 1.6e9 : model === 'fetching' ? 6e8 : 0, of: 1.6e9, error: null }), r);
const state = (page) => page.evaluate(() => ({
  welcome: !!document.querySelector('.welcome .wc'), home: !!document.querySelector('.home.dashboard'), title: document.querySelector('.wc h1')?.firstChild?.textContent ?? '',
  finish: [...document.querySelectorAll('.finish')].map((b) => b.textContent), focus: document.activeElement?.id ?? '', marks: document.querySelectorAll('.wc-m li[data-on]').length,
  rings: document.querySelectorAll('.wc .ring-o, .sheet .ring-o').length, dots: (document.querySelector('.welcome, .finish')?.innerText ?? '').includes('·'),
}));
const settle = (page, ms = 700) => page.waitForTimeout(ms);

async function main() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await chromium.launch({ headless: true });
  try {
    // ——— A first start: the welcome by itself, in place of Home ———
    let page = await open(browser, { label: 'workspace', records: speech(projects('first-agents')), url: server.url, dpr: 2 });
    await ready(page);
    await settle(page, 1500);
    let s = await state(page);
    expect(s.welcome && !s.home && s.title === 'Open a project', 'a first start opens the project step');
    expect(await page.getByRole('button', {name:'Open a folder…'}).isVisible(), 'the folder key is present');
    await shot(page, '1-projects');
    // Return opens the folder picker. Cancelling leaves the choice on this step.
    await page.locator('.wc').focus();
    await page.keyboard.press('Enter');
    await settle(page, 400);
    expect((await state(page)).title === 'Open a project' && await page.evaluate(()=>__fake.picked.length===1), 'Return opens the picker and cancellation keeps the project step');
    await page.locator('.wc-skip').click();
    await page.getByRole('heading',{name:'Your agents'}).waitFor();
    s = await state(page);
    expect(s.title === 'Your agents' && s.marks === 1, 'Skip opens the agents step');
    await shot(page, '2-agents');
    expect(await page.getByRole('radiogroup', { name: 'New tasks start with' }).count() === 1, 'step 2 has the chooser "New tasks start with"');
    await page.locator('#wc-go').click();
    await settle(page, 400);
    s = await state(page);
    expect(s.title === 'Talk instead of typing' && s.marks === 1, 'Continue opens the Voice step');
    await shot(page, '4-voice');
    expect(await page.locator('.wc-d dd').first().textContent() !== '' && /Not downloaded|Ready|Downloading/.test(await page.locator('.wc-d').innerText()), 'step 4 shows the key and the state of speech recognition as data');
    // An empty Home gives the keyboard to its folder key. Settings can reopen Welcome.
    await page.locator('.wc').focus();
    await page.keyboard.press('Escape');
    await settle(page, 500);
    s = await state(page);
    expect(!s.welcome && s.home && await page.locator('.empty-home .key').evaluate(b=>b===document.activeElement), 'Escape leaves Welcome with Open a folder focused');
    expect(s.finish.length === 0, 'Home has no setup invitation');
    await shot(page,'6-home');
    await page.evaluate(()=>__ws.open({kind:'settings',at:'about'}));
    await page.getByRole('button',{name:'Show again'}).click();
    await settle(page, 400);
    s = await state(page);
    expect(s.welcome && s.title !== '', `Settings reopens the welcome ("${s.title}")`);
    await page.context().close();

    // ——— A later start: no welcome by itself ———
    page = await open(browser, { label: 'workspace', records: speech(scene('normal')), url: server.url, dpr: 2 });
    await ready(page);
    await settle(page, 1200);
    s = await state(page);
    expect(!s.welcome && s.home, 'a later start shows Home, not the welcome');
    await page.context().close();

    // ——— A person from Tasktap 2.0.0 with projects added by hand (no look), no task kept, Setup never put away ———
    const earlier = { ...scene('normal'), thoughts: [], sessions: [], terminals: [], results: [], questions: [], looks: [], prefs: [] };
    page = await open(browser, { label: 'workspace', records: speech(earlier), url: server.url, dpr: 2 });
    await ready(page);
    await settle(page, 1200);
    s = await state(page);
    expect(!s.welcome && s.home, 'a person from 2.0.0 with projects of their own and nothing else has Home, not the welcome');
    await page.context().close();

    // ——— Speech downloading, as data ———
    page = await open(browser, { label: 'workspace', records: speech(projects('first-agents'), 'fetching'), url: server.url, dpr: 2 });
    await ready(page);
    await settle(page, 1000);
    await page.evaluate(() => { window.__ws.show('home'); });
    await page.evaluate(() => document.querySelector('.wc-skip').click());
    await page.evaluate(() => document.querySelector('.wc-skip').click());
    await settle(page, 500);
    await page.locator('.wc-d progress').waitFor({ timeout: 15000 });
    expect(await page.getByRole('button', {name:'Stop',exact:true}).isVisible(), 'the transfer can be stopped');
    expect(/Downloading/.test(await page.locator('.wc-d').innerText()) && await page.locator('.wc-d progress').count() === 1, 'speech downloading is shown as a state and a progress, not a sentence');
    await shot(page, '4-voice-downloading');
    await page.context().close();

    // ——— Settings › Agents with the agents' own marks ———
    const r = scene('busy'), base = r.agents[0];
    for (const [id, name] of [['agy', 'Antigravity'], ['opencode', 'OpenCode'], ['copilot', 'Copilot'], ['cursor', 'Cursor'], ['gemini', 'Gemini CLI'], ['aider', 'Aider'], ['goose', 'Goose'], ['droid', 'Droid']]) r.agents.push({ ...base, id, name, program: id, version: '1.0.0', identity: null, rev: 6 });
    page = await open(browser, { label: 'workspace', records: r, url: server.url, dpr: 2 });
    await ready(page);
    await page.evaluate(() => ((window.__ws.ui.sheet = { kind: 'settings', at: 'agents' }), window.__motion.redraw()));
    await settle(page, 900);
    const lettered = await page.evaluate(() => [...document.querySelectorAll('.line.ag')].map((l) => [l.dataset.agent, l.querySelector('.amark text')?.textContent ?? null]).filter(([, t]) => t));
    console.log(`     lettered still: ${JSON.stringify(lettered)}`);
    await page.locator('.sheet').screenshot({ path: path.join(out, '7-agents-marks.png') });
    await page.evaluate(() => ((window.__ws.ui.sheet = { kind: 'settings', at: 'about' }), window.__motion.redraw()));
    await settle(page, 400);
    const about = await page.locator('.set-pane').innerText();
    expect(/Welcome/.test(about) && /Show again/.test(about) && about.includes('Product names and marks belong to their makers.') && !about.includes('·'), 'Settings › About has "Welcome" with "Show again" and the line on product names and marks');
    await page.locator('.set-pane .set:has(> .t:text-is("Welcome")) .btn').click();
    await settle(page, 400);
    s = await state(page);
    expect(s.welcome && !(await page.locator('.sheet').count()), '"Show again" shows the welcome');
    await page.context().close();
  } finally {
    await browser.close();
    await server.close();
  }
  for (const f of failures) console.log('FAIL  ' + f);
  console.log(failures.length ? `FAIL  ${failures.length} checks of the welcome` : `PASS  the welcome, its speech transfer and Settings; pictures in ${out}`);
  process.exitCode = failures.length ? 1 : 0;
}
main().catch((e) => (console.error(e), process.exit(1)));
