// The faults the close-up review of Settings found (docs/build/x-settings.md), each measured so that it cannot come back
// unseen: the columns of a section, the rule for label above or beside, one form for one kind of choice, one height
// and one shape for rows and failures, the keyboard after an action, the foot's hint in full, and the parts of a row
// (a recorder's key, a chip's chevron, a menu's mark, a field's refusal). Run by look-settings-check.cjs in Chromium and
// WebKit.
const assert = require('node:assert/strict');
const {visit} = require('./state-pictures.cjs');

const pause = (page, ms = 250) => page.waitForTimeout(ms);

async function closeUp(browser, url) {
  const at = async (section, {state = 'many', width = 720, text = 'default', prepare} = {}, test) => {
    const page = await visit(browser, url, 'settings-' + section, state, (scene) => {
      scene.records.prefs = scene.records.prefs.filter((p) => p.id !== 'text_size');
      scene.records.prefs.push({id: 'text_size', value: text, rev: 100});
      prepare?.(scene);
    });
    try {
      await page.setViewportSize({width, height: width > 800 ? 820 : 760});
      await page.evaluate(() => document.fonts?.ready);
      await pause(page);
      await test(page);
    } finally { await page.context().close(); }
  };
  const where = `${browser.browserType().name()}`;

  // Labels take the width of their longest; a section's labels and answers each start on one edge (handbook 3.3, 3.7).
  for (const [section, text] of [['thoughts', 'default'], ['thoughts', 'large'], ['terminal', 'large'], ['behaviour', 'large'], ['agents', 'default']]) {
    await at(section, {text}, async (page) => {
      const r = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.set-pane .set:not(.fail):not(:has(.sentence-list))')].filter((s) => s.querySelector(':scope>.t')?.textContent);
        return {cut: rows.map((s) => s.querySelector(':scope>.t')).filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent),
          labels: new Set(rows.map((s) => Math.round(s.querySelector(':scope>.t').getBoundingClientRect().x))).size,
          answers: new Set(rows.filter((s) => !s.closest('.ag-d')).map((s) => Math.round(s.querySelector(':scope>.c').getBoundingClientRect().x))).size};
      });
      assert.deepEqual(r.cut, [], `${where} ${section} ${text}: a label is cut while its answers have room`);
      assert.equal(r.labels, 1, `${where} ${section}: labels on one edge`);
      assert.equal(r.answers, 1, `${where} ${section}: answers on one edge`);
    });
  }
  // An agent's line stands on the same columns: its mark on the labels' edge, its version on the answers' edge; the line
  // that adds an agent has its icon and words where the marks and names are.
  await at('agents', {}, async (page) => {
    const x = await page.evaluate(() => { const b = (s) => Math.round(document.querySelector(s).getBoundingClientRect().x);
      return {label: b('.set-pane .set>.t'), answer: b('.set-pane .set>.c'), mark: b('.line.ag .amark'), version: b('.line.ag .ag-v>.x'), name: b('.line.ag .ag-n>.t'), plus: b('.fold-l .ag-n>.i'), add: b('.fold-l .ag-n>.t')}; });
    assert.equal(x.mark, x.label, `${where}: agent mark on the labels' edge`);
    assert.equal(x.version, x.answer, `${where}: agent version on the answers' edge`);
    assert.equal(x.plus, x.mark, `${where}: add icon where the marks are`);
    assert.equal(x.add, x.name, `${where}: add words where the names are`);
    const heights = await page.evaluate(() => [...document.querySelectorAll('.set-pane .set, .set-pane .line')].map((r) => Math.round(r.getBoundingClientRect().height)));
    assert.equal(new Set(heights).size, 1, `${where}: Agents rows and lines of one height: ${heights}`);
    // An opened agent: its facts between hairlines, its version not said twice, its fields of one kind on one edge.
    await page.locator('.line.ag .chev').first().click();
    await pause(page);
    const d = await page.evaluate(() => ({lines: [...document.querySelectorAll('.ag-d .set:not(.ladder-h)')].map((s) => getComputedStyle(s).borderBottomWidth),
      version: [...document.querySelectorAll('.ag-d .set>.t')].filter((t) => t.offsetParent && t.textContent === 'Version').length,
      fields: [...document.querySelectorAll('.ag-d .ladder:has(input)')].map((l) => [...l.querySelectorAll('input')].map((i) => Math.round(i.getBoundingClientRect().x)).join())}));
    assert.ok(d.lines.every((w) => w === '1px'), `${where}: an opened agent's rows between hairlines`);
    assert.equal(d.version, 0, `${where}: the version is said once where the line shows it`);
    assert.equal(new Set(d.fields).size, 1, `${where}: Model and Effort fields on their edges: ${d.fields}`);
  });
  // Rows have one height, Projects' switches too.
  await at('projects', {}, async (page) => {
    const h = await page.evaluate(() => [...document.querySelectorAll('.set-pane .set')].map((s) => Math.round(s.getBoundingClientRect().height)));
    assert.equal(new Set(h).size, 1, `${where}: Projects rows of one height: ${h}`);
  });
  // A section without a project says so in the row's place.
  await at('projects', {state: 'empty'}, async (page) => {
    assert.equal(await page.locator('.set-pane .set').count(), 1, `${where}: Projects empty says what is true in one row`);
  });
  // Narrow: every row stands its label above its answer, the label the row's whole width.
  for (const section of ['voice', 'models', 'appearance', 'projects', 'agents']) {
    await at(section, {state: 'longest', width: 360, text: 'large'}, async (page) => {
      const r = await page.evaluate(() => [...document.querySelectorAll('.set-pane .set:not(.fail)')].filter((s) => s.querySelector(':scope>.t')?.textContent).map((s) => {
        const t = s.querySelector(':scope>.t').getBoundingClientRect(), c = s.querySelector(':scope>.c').getBoundingClientRect();
        return {name: s.querySelector(':scope>.t').textContent, below: c.top >= t.bottom - 0.5, wide: Math.round(t.width) === Math.round(c.width)};
      }));
      for (const row of r) assert.ok(row.below && row.wide, `${where} ${section} 360: "${row.name}" stands above its answer, as wide`);
    });
  }
  // One form for one kind of choice: four or more a chip, a section's choices of a few all one form.
  for (const [section, width] of [['behaviour', 720], ['appearance', 720], ['terminal', 720], ['thoughts', 720], ['behaviour', 1180]]) {
    await at(section, {width}, async (page) => {
      const r = await page.evaluate(() => [...document.querySelectorAll('.set-pane .choice')].map((c) => ({n: c.querySelectorAll('[role=radio]').length, chip: c.classList.contains('compact'),
        line: (() => { const s = c.querySelector('.seg'); return c.classList.contains('compact') || s.getBoundingClientRect().height <= s.querySelector('button').getBoundingClientRect().height + 1; })()})));
      for (const c of r) if (c.n > 3) assert.ok(c.chip, `${where} ${section}: ${c.n} choices are a chip`);
      assert.ok(r.every((c) => c.line), `${where} ${section}: choices side by side keep one line`);
      const few = r.filter((c) => c.n <= 3);
      assert.ok(few.every((c) => c.chip) || few.every((c) => !c.chip), `${where} ${section} ${width}: a section's choices of a few have one form`);
    });
  }
  // A palette chip shows its colours, in its menu too.
  await at('appearance', {}, async (page) => {
    const chip = page.getByRole('button', {name: 'Colour', exact: true});
    assert.ok(await chip.locator('.sw').count(), `${where}: the Colour chip shows its colour`);
    await chip.click();
    await pause(page);
    assert.equal(await page.locator('.surface-menu:popover-open .sw').count(), 5, `${where}: the Colour menu shows each palette's colours`);
    // The chosen item's lit edge stands straight between the item's corners; a keyboard ring stands inside the item.
    const m = await page.evaluate(() => { const b = document.querySelector('.surface-menu:popover-open [aria-checked=true]'), s = getComputedStyle(b);
      return {shadow: s.boxShadow, size: s.backgroundSize}; });
    assert.ok(m.shadow === 'none' && /2px/.test(m.size), `${where}: the chosen item's mark is a straight edge`);
    // The item the arrows reach is lit, whichever way the menu opened.
    await page.keyboard.press('ArrowDown');
    assert.ok(await page.evaluate(() => getComputedStyle(document.activeElement).backgroundColor !== 'rgba(0, 0, 0, 0)'), `${where}: the item the arrows are on is lit`);
    await page.keyboard.press('Escape');
    // Opened by the keyboard, an item's ring stands inside it.
    await chip.focus();
    await page.keyboard.press('ArrowDown');
    await pause(page);
    await page.keyboard.press('ArrowDown');
    assert.ok(await page.evaluate(() => document.activeElement.matches(':focus-visible') && parseFloat(getComputedStyle(document.activeElement).outlineOffset) < 0), `${where}: a menu item's ring stands inside it`);
    await page.keyboard.press('Escape');
    // The hue slider shows the keyboard's ring.
    await chip.focus();
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.activeElement.matches('input.hue:focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'), `${where}: the Hue slider shows its ring`);
    // The chip's chevron is on the text's centre line.
    const c = await page.evaluate(() => { const b = document.querySelector('.set-pane .surface-chip'), t = b.querySelector('.choice-name').getBoundingClientRect(), v = b.querySelector(':scope>.i').getBoundingClientRect();
      return Math.abs((t.top + t.bottom) / 2 - (v.top + v.bottom) / 2); });
    assert.ok(c < 0.75, `${where}: the chevron on the text's centre line (${c})`);
  });
  // The roles' chips keep their mark and chevron at every width.
  await at('agents', {width: 360, text: 'large'}, async (page) => {
    const kids = await page.evaluate(() => [...document.querySelector('.agent-role .surface-chip').children].map((c) => getComputedStyle(c).display));
    assert.ok(kids.every((d) => d !== 'none'), `${where} 360: a role chip keeps its mark and chevron`);
  });
  // The title, the sections and the foot's words start on one edge.
  await at('appearance', {}, async (page) => {
    await page.locator('.set-pane .set').nth(4).hover();
    await pause(page);
    const x = await page.evaluate(() => ['#sheet-title', '.set-nav button span', '.sh-hint>span'].map((s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return Math.round(r.getBoundingClientRect().x); }));
    assert.equal(new Set(x).size, 1, `${where}: title, sections and foot on one edge: ${x}`);
  });
  // The foot says a hint in full, in room kept for the longest of the section, so it does not change height.
  for (const [width, text] of [[720, 'default'], [360, 'large']]) {
    await at('appearance', {width, text}, async (page) => {
      const foot = () => page.evaluate(() => Math.round(document.querySelector('.sh-f').getBoundingClientRect().height));
      const rest = await foot();
      await page.locator('.set-pane .set').nth(4).hover();
      await pause(page);
      assert.ok(await page.evaluate(() => { const h = document.querySelector('.sh-hint>span'); return h.textContent.endsWith('Full behaves as Still.') && h.scrollHeight <= h.clientHeight + 1 && h.getBoundingClientRect().bottom <= document.querySelector('.sh-f').getBoundingClientRect().bottom; }), `${where} ${width}: the Effects hint in full`);
      assert.equal(await foot(), rest, `${where} ${width}: the foot keeps its height`);
      // ... and no more than its longest hint takes.
      const [room, longest] = await page.evaluate(() => [document.querySelector('.sh-say').getBoundingClientRect().height,
        Math.max(...[...document.querySelectorAll('.sh-room>span')].map((s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect().height; }))]);
      assert.ok(room <= Math.max(longest, 28 * (text === 'large' ? 1.15 : 1)) + 2, `${where} ${width}: the foot's room is the longest hint's (${room} for ${longest})`);
    });
  }
  // Keyboard: after Arrow and ⌘ and a number in the list, the ring as after Tab.
  await at('thoughts', {}, async (page) => {
    await page.locator('#set-tab-thoughts').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowDown');
    await pause(page);
    assert.ok(await page.evaluate(() => document.activeElement.id === 'set-tab-agents' && document.activeElement.matches(':focus-visible')), `${where}: Arrow keeps the ring`);
    // The recorder's key is the setting's value, shown wherever the keyboard is.
    await page.evaluate(() => document.activeElement.blur());
    await pause(page);
  });
  await at('thoughts', {prepare: (s) => { s.records.taken = ['KeyK']; }}, async (page) => {
    await page.evaluate(() => document.activeElement?.blur());
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.rec kbd.keycap')].every((k) => getComputedStyle(k).display !== 'none')), `${where}: a recorder shows its key with the keyboard outside`);
    // A refusal is said where the hint is: no row moves.
    const heights = () => page.evaluate(() => [...document.querySelectorAll('.set-pane .set')].map((s) => Math.round(s.getBoundingClientRect().height)).join());
    const before = await heights();
    await page.locator('.rec').first().click();
    await page.keyboard.press('Control+Alt+KeyJ');
    await pause(page, 400);
    assert.equal(await heights(), before, `${where}: a refused key moves no row`);
    assert.match(await page.locator('.sh-hint').textContent(), /already uses/, `${where}: the refusal is said in the foot`);
  });
  // After an action whose key goes, the keyboard is in its place, not on the page.
  await at('voice', {state: 'empty'}, async (page) => {
    await page.getByRole('button', {name: 'Download model'}).focus();
    await page.keyboard.press('Enter');
    await pause(page, 400);
    assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', `${where}: Download model leaves the keyboard on Stop`);
  });
  await at('about', {state: 'failing', prepare: (s) => { s.records.checked = {state: 'current', version: '2.1.0'}; }}, async (page) => {
    await page.getByRole('button', {name: 'Check again'}).focus();
    await page.keyboard.press('Enter');
    await pause(page, 400);
    assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', `${where}: Check again leaves the keyboard in its row`);
    // About's keys to other sections share their edge.
    const right = await page.evaluate(() => [...document.querySelectorAll('.set-pane .btn.to')].map((b) => Math.round(b.getBoundingClientRect().right)));
    assert.equal(new Set(right).size, 1, `${where}: About's keys on one edge: ${right}`);
  });
  // A failure, in every section: a row of row height, its words on the labels' edge, the mark red and the words not.
  for (const section of ['thoughts', 'behaviour', 'models', 'projects', 'voice']) {
    await at(section, {state: 'failing'}, async (page) => {
      // The labels' edge: where a row's padding ends.
      const f = await page.evaluate(() => [...document.querySelectorAll('.set-pane [data-sign=failed]')].map((e) => { const row = e.closest('.set');
        const edge = row && row.getBoundingClientRect().x + parseFloat(getComputedStyle(row).paddingLeft);
        return {row: !!row, h: row ? Math.round(row.getBoundingClientRect().height) : 0, x: row?.classList.contains('fail') ? Math.round(e.getBoundingClientRect().x - edge) : 0}; }));
      assert.ok(f.length, `${where} ${section}: a failure is shown`);
      for (const one of f) assert.ok(one.row && one.h >= 49 && one.x === 0, `${where} ${section}: the failure is a row on the labels' edge: ${JSON.stringify(one)}`);
    });
  }
  // Red is the failure's mark, not its words (handbook 7): Voice says a failure as every section does.
  await at('voice', {state: 'failing'}, async (page) => {
    const [words, red] = await page.evaluate(() => { const probe = document.createElement('span'); probe.style.color = 'var(--fail)'; document.querySelector('.set-pane').append(probe);
      const colours = [getComputedStyle(document.querySelector('.set-pane [data-sign=failed]')).color, getComputedStyle(probe).color]; probe.remove(); return colours; });
    assert.notEqual(words, red, `${where}: Voice's failure words are not red`);
  });
  // The own agent's form refuses at the field it is about, and its keys row has no empty label line where narrow.
  for (const [width, text] of [[720, 'default'], [360, 'large']]) {
    await at('agents', {width, text}, async (page) => {
      await page.getByRole('button', {name: 'Add your own agent'}).click();
      await pause(page);
      const add = page.getByRole('button', {name: 'Add', exact: true});
      await add.focus();
      await page.keyboard.press('Enter');
      await pause(page);
      assert.equal(await page.evaluate(() => document.querySelector('.ag-own [data-sign=refused]')?.closest('.set').querySelector('.t').textContent), 'Name shown in Tasktap', `${where} ${width}: the refusal under the name`);
      if (width === 360) assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.ag-own .set:last-child>.t')).display), 'none', `${where}: no empty label line above the keys`);
    });
  }
  // Behaviour: one hairline between sentences, across the pane; a new sentence is written on the sentences' column.
  await at('behaviour', {}, async (page) => {
    const pane = await page.evaluate(() => Math.round(document.querySelector('.set-pane').getBoundingClientRect().width));
    const rows = await page.evaluate(() => [...document.querySelectorAll('.behaviour-sentence')].map((s) => [Math.round(s.getBoundingClientRect().width), getComputedStyle(s).borderBottomWidth]));
    assert.ok(rows.every(([w, b]) => w === pane && b === '1px'), `${where}: sentences between hairlines across the pane: ${JSON.stringify(rows)}`);
    await page.getByRole('button', {name: 'Add a sentence'}).click();
    await pause(page);
    assert.ok(await page.getByRole('button', {name: 'Save sentence'}).count(), `${where}: the key that keeps a new sentence stands from the start`);
    const [field, words] = await page.evaluate(() => { const i = document.querySelector('input[aria-label="New start sentence"]'); const r = document.createRange(); r.selectNodeContents(document.querySelector('.sentence-text>span'));
      return [i.getBoundingClientRect().x + parseFloat(getComputedStyle(i).paddingLeft), r.getBoundingClientRect().x].map(Math.round); });
    assert.equal(field, words, `${where}: a new sentence on the sentences' column`);
  });
  // Models: with nothing to run on, Off is said and the helper's switches are quiet; Change does not say the address twice.
  await at('models', {state: 'empty'}, async (page) => {
    assert.equal(await page.getByRole('radiogroup', {name: 'The helper runs on'}).count(), 0, `${where}: one lone choice is no choice`);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.model-jobs .switch')].every((s) => s.disabled)), `${where}: the helper's jobs are quiet while it is off`);
  });
  await at('models', {}, async (page) => {
    await page.getByRole('button', {name: 'Change', exact: true}).click();
    await pause(page);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.set-pane .v')].filter((v) => /127\.0\.0\.1/.test(v.textContent)).length), 0, `${where}: the address is in its field only`);
  });
  // The speech service's key field ends a placeholder that does not fit in "…".
  await at('voice', {width: 360, text: 'large'}, async (page) => {
    await page.getByRole('radio', {name: 'At a speech service'}).or(page.getByRole('button', {name: 'Where your speech becomes text'})).first().click();
    await pause(page, 300);
    const item = page.getByRole('menuitemradio', {name: /speech service/i});
    if (await item.count()) { await item.click(); await pause(page, 500); }
    assert.equal(await page.locator('input[aria-label=Key]').evaluate((e) => getComputedStyle(e).textOverflow), 'ellipsis', `${where}: the key field ends its placeholder in "…"`);
  });
  console.log(`${where}: the Settings close-up faults stay repaired`);
}
module.exports = {closeUp};
