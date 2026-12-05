// “Routing”: exercise the shared Composer with both browser engines.
const assert = require('node:assert/strict');
const path = require('node:path');
const { finishMotion } = require('./certain.cjs');
const checkEngines = require('./check-engines.cjs');
const { serve, open, projectComposer: showComposer } = require('./motion-pages.cjs');

async function check(engine, url) {
  const browser = await engine.launch();
  try {
    const {records, plan} = require('./craft-scenes.cjs').fixture('many','board');
    records.projectPlan = plan;
    const project = records.projects.find(p => p.kind === 'folder' && p.open);
    const session = records.sessions.find(s => s.state === 'working');
    records.registry = [{code:{kind:'file',path:'clock.rs'},ownership:{kind:'with_part',at:'part/tide-clock',last_session:session.id,agreed_hash:null}}];
    records.hints = { [project.name]: {confidence:'clear', to:{project:project.id}, brief:'', said:null} };
    const page = await open(browser, {label:'workspace', records, url});
    await showComposer(page, project.id);
    const input = page.locator('.project-composer textarea:visible');
    await input.focus();
    const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.userAgent));
    assert.equal(await input.getAttribute('writingsuggestions'), mac ? 'false' : null);
    const send = async text => { await input.fill(text); await input.press('Enter'); };
    await input.press('Meta+k');
    const places = page.locator('.places-list:visible');
    await places.waitFor();
    assert.equal(await places.locator('[data-to=later]').count(), 0);
    assert.equal(await places.getByText('For later', { exact: true }).count(), 0);
    await places.locator(`[data-to="${project.id}"]`).click();
    await places.waitFor({ state: 'detached' });
    await send('Draw the clock');
    await page.waitForFunction(() => window.__fake.sent?.text === 'Draw the clock');
    assert.equal(await page.evaluate(() => window.__fake.sent.project_id), project.id);
    await showComposer(page, project.id);
    await send(project.name);
    await page.waitForFunction(id => window.__fake.shown?.at === 'project:' + id && window.__ws.ui.view === id, project.id);
    assert.equal(await page.evaluate(() => window.__fake.calls.filter(c => c === 'thought.capture').length), 1);
    assert.equal(await page.locator('.cap-ask,.cap-hold,.cap-weight,.weight-list').count(), 0);
    await showComposer(page, project.id);
    await input.press('Meta+j');
    const agentsMenu = page.locator('.agent-list:visible');
    await agentsMenu.waitFor();
    assert.equal(await agentsMenu.locator('.cap-weight').count(), 0);
    await page.keyboard.press('Escape');
    await agentsMenu.waitFor({ state: 'detached' });
    await input.press('Meta+l');
    assert.equal(await page.locator('.weight-list').count(), 0);
    await input.fill('Update the tide clock');
    await page.locator('.capture button').filter({hasText:/^Send to /}).click();
    await page.waitForFunction(id => window.__fake.sent?.session_id === id, session.id);
    assert.deepEqual(page.errors, []);
    console.log(engine.name() + ' passed place list, project switching and direct capture.');
    const refused = await open(browser, {label:'workspace', records:{...records,refuse:'The project closed.'}, url});
    await showComposer(refused, project.id);
    const retry = refused.locator('#capture-input');
    await retry.fill('Keep my words');
    await retry.press('Enter');
    await refused.waitForFunction(() => document.querySelector('#capture-input').value === 'Keep my words' && window.__fake.sent);
    assert.deepEqual(refused.errors, []);
    await projectComposer(browser, url, engine.name());
  } finally { await browser.close(); }
}
// Section 4 of the owner's first try (2026-11-28): in the project pane the Composer reads as one field, a place to
// type. Measured at three widths: a ground above the pane's, a hairline edge, the field radius, a height a status
// line does not have, readable placeholder words, the text cursor over the whole field, a press on its empty part and
// the "/" key both put the caret in, the key cap at rest, the marking line on focus, and the white Start key once
// the field holds words.
async function projectComposer(browser, url, name) {
  const { visit } = require('./state-pictures.cjs');
  const page = await visit(browser, url, 'board', 'many');
  for (const width of [1180, 720, 360]) {
    await page.setViewportSize({ width, height: 760 });
    const corner = async () => {
      const port = await page.locator('.project-board').boundingBox();
      await page.mouse.click(port.x + port.width - 12, port.y + 12);
    };
    await corner();
    await page.evaluate(() => document.activeElement?.blur());
    const rest = await page.evaluate(() => {
      const pane = document.querySelector('.project-composer'), cap = pane.querySelector('.cap'), field = cap.querySelector('textarea');
      const s = getComputedStyle(cap), r = cap.getBoundingClientRect(), status = document.querySelector('.rail')?.getBoundingClientRect();
      const lum = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#0a0a0b'; x.fillRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r2, g, b] = x.getImageData(0, 0, 1, 1).data; return 0.2126 * r2 + 0.7152 * g + 0.0722 * b; };
      const key = cap.querySelector('.cap-shortcut');
      return {
        ground: lum(s.backgroundColor) > lum(getComputedStyle(pane).backgroundColor) || lum(s.backgroundColor) > lum(getComputedStyle(document.body).backgroundColor),
        tint: lum(s.backgroundColor),
        // “Craft”: a faint tint and a top light, no ring and no border round it.
        light: /0px 0\.5px 0px( 0px)? inset|inset 0px 0\.5px 0px/.test(s.boxShadow), ring: /0px 0px 0px [\d.]+px/.test(s.boxShadow) || parseFloat(s.borderTopWidth) > 0,
        fieldGap: (() => {
          const agent=cap.querySelector(':scope > .cap-agent');
          if (!agent) return true;
          const a=agent.getBoundingClientRect(), f=field.getBoundingClientRect();
          return f.top>=a.bottom || Math.abs(f.left-a.right-parseFloat(s.columnGap))<=1;
        })(),
        radius: parseFloat(s.borderTopLeftRadius),
        height: r.height, status: status?.height ?? 0,
        placeholder: lum(getComputedStyle(field, '::placeholder').color),
        cursor: [cap, field].map((el) => getComputedStyle(el).cursor),
        key: key && key.getClientRects().length && key.textContent,
        start: !!cap.querySelector('button[type=submit]:not(:disabled)'),
        mark: getComputedStyle(cap, '::after').display,
        inside: [...cap.querySelectorAll('.cap-agent, .board-task-chip, .mic')].every((el) => { const b = el.getBoundingClientRect(); return b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5; }),
        flat: [...cap.querySelectorAll('.cap-agent, .board-task-chip, .mic')].every((el) => { const t = getComputedStyle(el); return parseFloat(t.borderTopWidth) === 0 && !t.boxShadow.includes('px 0px 0px 1px'); }),
      };
    });
    const where = name + ' at ' + width + ': ';
    assert.ok(rest.ground && rest.light && !rest.ring, where + 'the task field is a faint tint above the pane with a top light, no frame round it ' + JSON.stringify(rest));
    assert.equal(rest.radius, 12, where + 'the task field has a surface\'s radius');
    assert.ok(rest.height >= 40 && rest.height > rest.status + 8, where + 'the Composer is taller than a status line ' + JSON.stringify(rest));
    assert.ok(rest.placeholder > 150, where + 'the placeholder is in the tone of readable text');
    assert.deepEqual(rest.cursor, ['text', 'text'], where + 'the text cursor stands over the whole field');
    assert.equal(rest.key, '/', where + 'the key cap of the Composer\'s shortcut stands in the field at rest');
    assert.ok(!rest.start && rest.mark === 'none', where + 'at rest no Start and no marking line');
    assert.ok(rest.fieldGap, where + 'the agent and the inline field share the ordinary grid gap');
    assert.ok(rest.inside && rest.flat, where + 'agent, selection and microphone stand flat inside the one field');
    // A press on the field's empty part puts the caret in.
    const cap = await page.locator('.project-composer .cap').boundingBox();
    const keys = await page.locator('.project-composer .task-actions').boundingBox();
    await page.mouse.click(Math.max(cap.x + 8, keys.x - 6), keys.y + keys.height / 2);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'capture-input', where + 'a press inside the field puts the caret in');
    await page.evaluate(() => document.activeElement?.blur());
    await corner();
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'capture-input', where + '"/" puts the caret into the Composer');
    await finishMotion(page.locator('.project-composer .cap'));
    const focused = await page.evaluate(() => {
      const cap = document.querySelector('.project-composer .cap'), s = getComputedStyle(cap);
      const lum = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#0a0a0b'; x.fillRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r2, g, b] = x.getImageData(0, 0, 1, 1).data; return 0.2126 * r2 + 0.7152 * g + 0.0722 * b; };
      return { mark: getComputedStyle(cap, '::after').display, tint: lum(s.backgroundColor), ring: /0px 0px 0px [\d.]+px/.test(s.boxShadow), key: !!cap.querySelector('.cap-shortcut') && getComputedStyle(cap.querySelector('.cap-shortcut')).visibility !== 'hidden' };
    });
    assert.ok(focused.mark === 'none' && !focused.ring && focused.tint > rest.tint && !focused.key, where + 'on focus the tint lightens, no line or ring comes, and the key cap leaves ' + JSON.stringify(focused));
    await page.keyboard.type('Show the cue sheet');
    const start = page.locator('.project-composer button[type=submit]');
    assert.ok(await start.isVisible(), where + 'Start stands once the field holds words');
    const box = await start.boundingBox();
    assert.ok(box.x + box.width >= cap.x + cap.width - 16, where + 'Start stands at the field\'s right end');
    await page.keyboard.press('Meta+A');
    await page.keyboard.press('Backspace');
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
  console.log(name + ' passed the project Composer\'s field look and its "/" key at 1180, 720 and 360 px.');
}
(async () => {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const failures = [];
  try { for (const engine of checkEngines()) {
    try { await check(engine,server.url); } catch (error) { failures.push(error); }
  } }
  finally { await server.close(); }
  if (failures.length) throw new AggregateError(failures,'Composer checks failed');
})().catch(e => { console.error(e); process.exitCode = 1; });