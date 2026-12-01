// Foundry changes 5–7, 10–11, 13–14 and 20. Exercise real window controls,
// including pagination, independent stage facts and a failed save with a draft.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { open, serve } = require('./motion-pages.cjs');
const { fixture } = require('./craft-scenes.cjs');

async function check(browser, url) {
  const { records, id, plan, fixtureCall } = fixture('longest', 'list');
  const parts = plan.items.filter((i) => i.element.body.kind === 'part');
  const names = [
    'Rehearsal timer with a very long selection for the afternoon performance',
    'Cue sheet',
    'Cue 2',
    'Cue 3',
    'Cue 4',
  ];
  parts.forEach((item, i) => {
    item.element.name = names[i];
  });
  const facts = fixtureCall('plan.facts', {}),
    entries = Object.entries(facts.parts);
  let refuse = true,
    written;
  const page = await open(browser, {
    url,
    label: 'workspace',
    records,
    query: '?project=' + id + '&tab=project',
    dpr: 1,
    projectFixture: (name, args) => {
      if (name === 'plan.facts') {
        const rest = !!args.after;
        return {
          ...facts,
          parts: Object.fromEntries(rest ? entries.slice(1) : entries.slice(0, 1)),
          next: rest ? null : entries[0][0],
        };
      }
      if (name === 'plan.write') {
        if (refuse) throw Error('The brief could not be saved.');
        written = args;
        return { rev: plan.rev + 1 };
      }
      return fixtureCall(name, args);
    },
  });
  try {
    page.setDefaultTimeout(5000);
    await page.waitForFunction(
      () => document.querySelectorAll('.part-card .part-stage svg[aria-label*="yes"]').length === 5,
    );
    await page.getByRole('button', { name: 'List', exact: true }).click();
    // The parts' rows of the outline; the open points row above them and opened rows are not parts.
    const rows = page.locator('.part-list tbody tr:has([data-outline=part])');
    assert.equal(await rows.count(), 5);
    const ordered = () => rows.locator('td:first-child').allTextContents();
    const az = [...names].sort(new Intl.Collator('en', { numeric: true }).compare);
    assert.deepEqual(await ordered(), az);
    const by = async (col) => page.locator('th[data-column="' + col + '"] button').click();
    await by('Part');
    assert.deepEqual(await ordered(), az.toReversed());
    for (const col of ['Open', 'Stage', 'Package']) {
      await by(col);
      assert.equal((await ordered()).at(-1), names[0], col + ' ascending');
      await by(col);
      assert.equal((await ordered())[0], names[0], col + ' descending');
    }
    await by('Changed');
    assert.deepEqual((await ordered()).slice(0, 2), [names[1], names[0]]);
    await by('Changed');
    assert.equal((await ordered()).at(-1), names[1]);
    await page.setViewportSize({ width: 360, height: 760 });
    assert.equal(await page.locator('th[data-column=Changed]').isVisible(), false);
    const sort = page.getByRole('button', { name: /Sort parts/ });
    const direction = async (arrow, word) => {
      assert((await sort.innerText()).includes(arrow));
      assert((await sort.getAttribute('aria-label')).includes(word));
    };
    await direction('↑','ascending');
    await sort.click();
    await page.getByRole('menuitemradio', { name:'Changed', exact:true }).click();
    await direction('↓','descending');
    await sort.click();
    await page.getByRole('menuitemradio', { name: 'Package', exact: true }).click();
    assert.equal((await ordered()).at(-1), names[0]);
    const timer = rows.filter({ hasText: names[0] });
    assert.match(await timer.locator('svg[aria-label]').getAttribute('aria-label'), /tested no, building yes, built no/);
    // A press selects a part's row; a double press opens its part view.
    await timer.locator('[data-column=Open]').dblclick();
    // “Same page”: the part's heading carries no stage mark; it offers its Canvas and its List.
    await page.locator('.part-heading .part-view-switch').waitFor();
    const chip = page.locator('.board-task-chip');
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 760 });
      const geometry = await page.locator('.project-composer').evaluate((el) => {
        const agent = el.querySelector('.cap>.cap-agent'),
          name = agent.querySelector('.nm'),
          field = el.querySelector('textarea');
        const selection = el.querySelector('.selection-name'),
          key = selection.nextElementSibling;
        const agentBox = agent.getBoundingClientRect(), fieldBox = field.getBoundingClientRect();
        return {
          agentWhole: name.scrollWidth <= name.clientWidth + 1,
          // “Window”, project Composer. In a split the agent leads the action row above the prompt.
          first: agentBox.right <= fieldBox.left + 1 || agentBox.bottom <= fieldBox.top + 1,
          selection: selection.scrollWidth > selection.clientWidth,
          key: key.getBoundingClientRect().width,
          end: getComputedStyle(selection).textOverflow,
          current: !!el.querySelector('#dest-chip'),
        };
      });
      assert.ok(
        geometry.agentWhole && geometry.first && geometry.selection && geometry.key > 0 && !geometry.current,
        JSON.stringify({ width, geometry }),
      );
      assert.equal(geometry.end, 'ellipsis');
      assert.ok((await chip.getAttribute('title')).includes(names[0]));
    }
    await page.locator('section[data-tool=package] .section-toggle').click();
    await page.locator('section[data-tool=package] .plan-line').first().click();
    await page.getByRole('button',{name:'Open package',exact:true}).click();
    const outcome = page.getByRole('button', { name: 'Edit Outcome' });
    await outcome.click();
    const draft = page.getByRole('form', { name: 'Edit package' });
    const field = draft.getByRole('textbox', { name: 'Outcome', exact: true });
    assert.ok(await field.evaluate((e) => e === document.activeElement));
    const reuse = draft.getByRole('textbox', { name: 'Reuse', exact: true });
    await reuse.fill('Cue clock');
    await reuse.press('Shift+Enter');
    await reuse.press('End');
    await reuse.press('X');
    await field.fill('Keep the revised cue visible');
    await field.press('Enter');
    await page.getByText(/The brief could not be saved/).waitFor();
    assert.equal(await field.inputValue(), 'Keep the revised cue visible');
    assert.equal(
      await draft
        .locator('input,textarea')
        .evaluateAll((es) =>
          es.every((e) =>
            ['Top', 'Bottom', 'Left', 'Right'].every(
              (s) => parseFloat(getComputedStyle(e)['border' + s + 'Width']) === 0,
            ),
          ),
        ),
      true,
    );
    refuse = false;
    await draft.getByRole('button', { name: 'Save', exact: true }).click();
    await draft.waitFor({ state: 'detached' });
    assert.equal(written.if_rev, plan.rev);
    assert.equal(written.edit.element.text, 'Keep the revised cue visible');
    assert.deepEqual(written.edit.element.body.package.pieces_to_reuse, ['Cue clock', 'X']);
    await outcome.click();
    await field.fill('Discard this draft');
    await field.press('Escape');
    await draft.waitFor({ state: 'detached' });
    assert.doesNotMatch(await outcome.innerText(), /Discard this draft/);
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

async function attention(browser, url, output) {
  const { records, id, fixtureCall } = fixture('one', 'board');
  const question = records.questions.shift();
  records.prefs = records.prefs.filter((p) => p.id !== 'motion_ambient');
  const viewport = { width: 768, height: 480 };
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'rows-motion-'));
  try {
    const page = await open(browser, {
      url,
      label: 'workspace',
      records,
      projectFixture: fixtureCall,
      dpr: 1,
      viewport,
      video: output ? { dir: tmp, size: viewport } : undefined,
    });
    const row = page.locator('[data-workspace="'+id+'"]');
    if (!await row.isVisible()) await page.getByRole('button',{name:'Show sidebar',exact:true}).click();
    await row.locator('.name').waitFor();
    assert.doesNotMatch(await row.innerText(),/needs you/i);
    await page.evaluate(q=>__fake.push({t:'change',rev:550,sets:[{c:'questions',put:[{...q,rev:550}]}]}),question);
    // “No inbox”. A question never turns the project into a request for action.
    assert.doesNotMatch(await row.innerText(),/needs you/i);
    await row.locator('.name').click();
    await page.waitForFunction(id=>__ws.ui.view===id,id);
    await page.context().close();
    if (output) {
      await page.video().saveAs(output);
      await page.video().delete();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
async function main() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  try {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      try {
        await check(browser, server.url);
        const output =
          process.argv.includes('--record') && engine === chromium
            ? path.resolve(__dirname, '../output/rebuild/motion/sidebar-project-arrival.webm')
            : null;
        await attention(browser, server.url, output);
        console.log(
          engine.name() +
            ' passed five sorts in both directions, five-stage marks, handoff at three widths, draft recovery and sidebar arrival.',
        );
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
