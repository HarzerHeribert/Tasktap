// Capture Needs you and Earlier from the built workspace. Open a result with both
// the pointer and the keyboard, then check its text, actions and searchable history.
// Usage: node scripts/results-card-shots.cjs <picture folder>
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, open, workspaceReady } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');

const out = path.resolve(process.argv[2] || 'results-card');
fs.mkdirSync(out, { recursive: true });
const VIEW = { width: 1180, height: 900 };
const LONG_PROJECT = 'fieldnotes-offline-sync-backend-service';
const LONG_TASK = 'Add offline sync for drafts so that a note written on the train is saved on the phone, kept in order and sent to the server as soon as the connection is back, without ever writing a draft twice, and make the sync loop say in the status line how many drafts are still waiting, and which of them the server refused, so that the person can tell whether leaving the train was safe. '.repeat(3).trim();
const ANSWER = [
  '**Test Witness** passes: drafts now save locally and sync when the connection returns, in the order they were written.',
  '',
  'What changed:',
  '- a `DraftStore` keeps every unsent draft on the device',
  '- the sync loop sends *one draft at a time* and stops at the first refusal',
  '- `npm test -- sync` runs the 41 new tests',
  '',
  'Not done yet: conflicts between two phones that edited the same draft while both were offline, which need a decision about whose words win.',
].join('\n');

/** The records of a picture: which of the finished results are new, and how the first is worded. */
function records({ fresh = ['sync'], long = true } = {}) {
  const r = scene('busy');
  const by = (text) => r.thoughts.find((t) => t.text === text);
  const names = { sync: 'Add offline sync for drafts', rate: 'Rate-limit the import endpoint', beat: 'Rename Cue to Beat in the API', fonts: 'Subset the fonts for the print view', vite: 'Upgrade to Vite 7' };
  for (const k of Object.keys(names)) by(names[k]).read = !fresh.includes(k);
  const sync = by(names.sync);
  if (long) {
    sync.text = sync.brief = LONG_TASK;
    r.results.find((x) => x.thought_id === sync.id).summary = ANSWER;
    r.projects.find((p) => p.name === 'fieldnotes').name = LONG_PROJECT;
  }
  const vite = by(names.vite);
  vite.reason = 'exited';
  r.results.push({ id: vite.id.replace(/^.{8}/, '01a30000'), rev: 12, thought_id: vite.id, session_id: vite.session_id, turn: 1, kind: 'failure', summary: 'The build stopped at plugin "vite-tsconfig-paths", which does not support Vite 7 yet.' });
  // The three older results are the ones with a change count, to show the foot's changes.
  const rate = by(names.rate);
  rate.workdir = { path: '/Users/example/w', branch: 'tasktap/rate', destination: 'main', base: 'a', left_out: false, changes: 'kept', files: 3, insertions: 62, deletions: 9 };
  return { r, ids: { sync: sync.id, rate: rate.id, vite: vite.id } };
}

async function main() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await chromium.launch();
  const {r, ids} = records();
  const start = async () => {
    const page = await open(browser, {label: 'workspace', records: r, url: server.url, dpr: 2, viewport: VIEW});
    page.setDefaultTimeout(15000);
    await workspaceReady(page);
    return page;
  };
  const shot = (element, name) => element.screenshot({path: path.join(out, name + '.png'), animations: 'disabled'});
  try {
    for (const keyboard of [false, true]) {
      const page = await start();
      const needs = page.getByRole('region', {name: 'Needs you'});
      const row = needs.locator(`button[data-thought="${ids.sync}"]`);
      assert.match(await row.innerText(), /Result/);
      if (keyboard) await row.press('Enter');
      else await row.click();
      const card = needs.locator(`.card[data-thought="${ids.sync}"]`);
      await card.waitFor();
      assert.equal(await needs.locator('.card').count(), 1);
      assert.equal(await card.locator('.cd-p').innerText(), LONG_PROJECT);
      assert.equal(await card.getByRole('img', {name: 'Claude Code'}).count(), 1);
      const title = await card.locator('.cd-t .cl').evaluate(el => ({
        text: el.textContent.trim(), height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight)
      }));
      assert.ok(title.height <= 3 * title.line + 1, JSON.stringify(title));
      const prefix = title.text.replace(/…$/, '').trim();
      assert.ok(prefix === LONG_TASK || (title.text.endsWith('…') && LONG_TASK.startsWith(prefix) && /\s/.test(LONG_TASK[prefix.length])), title.text);
      const answer = await card.locator('.cd-a').innerText();
      assert.match(answer, /Test Witness/);
      assert.doesNotMatch(answer, /\*\*|Placed by|Brief by/);
      assert.ok(await card.locator('.cd-a .w.b').count() > 0);
      assert.deepEqual(await card.getByRole('button').allTextContents(), ['Open', 'Follow up']);
      if (keyboard) await card.press('Enter');
      else {
        await shot(needs, 'result-open');
        await card.locator('.cd-t').click();
      }
      await page.waitForFunction(() => window.__fake.calls.includes('thought.read') && window.__ws.ui.view !== 'home');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
    const page = await start();
    await page.getByRole('button', {name: 'Earlier', exact: true}).first().click();
    const search = page.getByRole('searchbox', {name: 'Find a task'});
    await search.fill('offline');
    const row = page.locator(`.hr.task[data-thought="${ids.sync}"]`);
    await row.waitFor();
    await row.scrollIntoViewIfNeeded();
    await row.hover();
    const peek = page.locator('.cd-peek');
    await peek.waitFor();
    assert.match(await peek.innerText(), /offline sync/);
    const [a, b] = await Promise.all([row.boundingBox(), peek.boundingBox()]);
    assert.ok(b.y + b.height <= a.y + 1 || b.y >= a.y + a.height - 1);
    assert.equal(await peek.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    await shot(page.locator('.room'), 'earlier-result');
    await search.fill('No such fixture result');
    await page.getByText(/Nothing matches/).waitFor();
    assert.deepEqual(page.errors, []);
    await page.context().close();
    console.log('Passed Needs you result cards, keyboard and pointer opening, and history search.');
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
