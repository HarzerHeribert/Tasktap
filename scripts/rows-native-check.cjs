// Foundry package 24. Read this checkout's portable plan in a disposable
// native window, edit through the ordinary keys and check the saved file.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, DEBUG, root } = require('./app-driver.cjs');

async function check() {
  const app = await launch({ exe: DEBUG, fixture: true });
  const ask = (expr) => app.ask('workspace', expr);
  const wait = async (expr) => assert.ok(await app.until('workspace', expr, 'true'), expr);
  const press = (name) =>
    ask(
      `([...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(name)}).click(), true)`,
    );
  try {
    const plan = path.join(app.project, '.tasktap/project');
    fs.cpSync(path.join(root, '.tasktap/project'), plan, { recursive: true });
    await app.prepare();
    await wait("!!document.querySelector('.home-project .project-stage')?.textContent");
    assert.match(
      await ask("document.querySelector('.home-project').textContent"),
      /Tea card.*(Vision|Plan|Build)/,
    );
    assert.doesNotMatch(
      await ask("document.querySelector('.dashboard').innerText"),
      /Numbers|Matched their picture/,
    );
    await wait("!![...document.querySelectorAll('.home-need')].find(b => b.textContent.includes('Answer'))");
    await wait("!!document.querySelector('.needs .earlier-link')");
    await ask("(document.querySelector('.home-project').click(), true)");
    await wait("!!document.querySelector('.part-card .part-stage')");
    const marks = await ask("document.querySelectorAll('.part-card .part-stage').length");
    assert.equal(marks, 7);
    await press('List');
    await wait("document.querySelectorAll('.part-list tbody .part-stage').length === 7");
    for (const column of ['Part', 'Stage', 'Open', 'Package', 'Changed']) {
      const selector = JSON.stringify('.part-list th[data-column="' + column + '"]');
      await ask(`(document.querySelector(${selector}).querySelector('button').click(),true)`);
      await wait(`!!document.querySelector(${selector}).ariaSort`);
    }
    await ask(
      "([...document.querySelectorAll('.part-list td button')].find(b=>b.textContent==='Core').click(), true)",
    );
    await wait("!!document.querySelector('.part-heading .part-stage')");
    assert.equal(await ask("!!document.querySelector('.project-composer #dest-chip')"), false);
    await wait("!!document.querySelector('.cap>.cap-agent+.task-field,.cap>.cap-agent+textarea')");
    await ask("document.querySelector('.cap>.cap-agent').click()");
    await wait("!!document.querySelector('.agent-options [aria-selected=true] kbd')");
    await ask("document.querySelector('.agent-options [aria-selected=true]').click()");
    await ask("document.querySelector('.part-package').click()");
    await wait('!!document.querySelector(\'[aria-label="Edit Outcome"]\')');
    await ask('document.querySelector(\'[aria-label="Edit Outcome"]\').click()');
    await wait("document.activeElement?.ariaLabel === 'Outcome'");
    for (const label of ['Left out', 'Already settled', 'Reuse'])
      assert.ok(await ask(`!!document.querySelector('.package-editor textarea[aria-label="${label}"]')`));
    assert.equal(
      await ask(
        "[...document.querySelectorAll('.package-editor :is(input,textarea)')].every(e=>parseFloat(getComputedStyle(e).borderLeftWidth)===0 && parseFloat(getComputedStyle(e).borderRightWidth)===0)",
      ),
      true,
    );
    await ask(
      `(()=>{const f=document.activeElement; f.value='The native window saves the brief on its part.'; f.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`,
    );
    await press('Save');
    await wait(
      "document.querySelector('[aria-label=\"Edit Outcome\"]')?.textContent === 'The native window saves the brief on its part.'",
    );
    assert.match(
      fs.readFileSync(path.join(plan, 'packages/the-contract.md'), 'utf8'),
      /The native window saves the brief/,
    );
    await ask("document.querySelector('.path-heading h1 button').click()");
    await wait("!!document.querySelector('.part-list tr:has(time)')");
    console.log(
      'Native window passed Home, seven board and List marks, five sort keys, the part handoff, inline save to disk and the Changed date.',
    );
  } finally {
    await app.quit();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
