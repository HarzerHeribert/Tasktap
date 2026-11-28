// “Packages, send-off and results”: use the built window's Project tab and file stream.
// “Terminals first” (lead's decision 7): a clean return is kept automatically, so a result offers no Keep; Discard takes
// the result back. The report's last heading is Open (what the worker left unresolved), and the picture beside it is
// the one the worker was given at dispatch.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const engine = require('./check-browser.cjs');
const { open, serve, scene } = require('./motion-pages.cjs');
const plan = require('../core/proto/samples/reply-plan.read.json').ok;
const returned = require('../core/proto/samples/reply-package.result.json').ok;

async function main() {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    for (const [state, format] of [['ready', 'svg'], ['returned', 'svg'], ['returned', 'html'], ['returned','none'], ['kept','none'], ['discarded','none']]) {
      const records = scene('busy', { changes: true });
      const project = records.ids.projects.cuegrid;
      const folder=records.projects.find(p=>p.id===project);
      folder.name='Tea card';folder.folder='/fixture/Tea card';
      const thought = records.thoughts.find(t => t.workdir);
      const settled = state === 'kept' || state === 'discarded';
      if (settled) thought.workdir.changes = state;
      records.files = { ...records.files, [thought.workdir.path]: thought.workdir.path };
      const pagePlan = structuredClone(plan);
      pagePlan.project_id = project;
      pagePlan.items.find(i => i.element.key === returned.package).element.body.package.state = settled ? state : 'ready';
      pagePlan.items.find(i => i.element.key === 'part/core').element.pictures.push({
        file:'old-scratch.svg', sentence:'The earlier scratch on the part.',
      });
      const picture = '/fixture/package-pictures/saved/clock.' + format;
      records.reads = { [picture]: format === 'html' ? {kind: 'html', text: '<article>Dial given at send-off</article>'} : { kind: 'svg', text: '<svg xmlns="http://www.w3.org/2000/svg" width="27" height="12"/>' } };
      const given = returned.picture ?? returned.agreed;
      const result = { ...returned, picture: given, open: returned.open ?? returned.waits, ...(format === 'none' ? {picture:null,agreed:null,matches_picture:null}:{}), thought_id: thought.id, project_id: project };
      const runs = state === 'ready' ? [] : [{ package: result.package, thought: thought.id, result: result.id, picture_path: format === 'none' ? null : picture, state }];
      const calls = [];
      const page = await open(browser, { label: 'workspace', viewport: { width: 1560, height: 920 }, url: server.url, records, projectFixture: (name, args) => {
        calls.push({ name, args });
        if (name === 'plan.read') return args.since == null ? pagePlan : new Promise(() => {});
        if (name === 'package.activity') return { runs, messages: [], checks: [], choose_reviewer: false };
        if (name === 'package.result' || name === 'package.read_result') return result;
        return null;
      }});
      await page.locator(`[data-workspace="${project}"] .name`).click();
      await page.locator('.tab[data-id="project"]').click();
      await page.locator('[data-part="part/core"]').dblclick();
      await page.locator('.part-package').first().click();
      const detail = page.locator('.package-detail');
      // “Realignment”, row 2.10: the worker gets the part's newest picture, agreed or not, so the package shows it.
      const scratch = page.locator('.package-detail figcaption').filter({hasText:'The earlier scratch on the part.'});
      if (state === 'ready') await scratch.first().waitFor();
      else assert.equal(await scratch.count(), 0);
      const location = await detail.boundingBox();
      assert.ok(location && location.y < 420, 'The selected package is visible directly below its part views');
      const shot = async name => {
        const index = process.argv.indexOf('--pictures');
        if (index < 0) return;
        const dir = process.argv[index + 1];
        fs.mkdirSync(dir, {recursive: true});
        await page.screenshot({path: path.join(dir, name + '.png')});
      };
      if (state === 'ready') {
        for (const field of ['Outcome', 'Left out', 'Already settled', 'Reuse'])
          await detail.getByText(field, { exact: true }).waitFor();
        await shot('package-ready');
        await detail.getByRole('button', { name: 'Build', exact: true }).click();
        await page.waitForTimeout(80);
        const build = calls.find(c => c.name === 'package.launch' || c.name === 'package.build')?.args;
        assert.equal(build?.package, returned.package);
        assert.equal(build.project_id, project);
        assert.ok(build.attempt);
        assert.deepEqual(Object.keys(build).sort(), ['attempt', 'package', 'project_id']);
      } else {
        const report = detail.getByRole('region', { name: 'Package result' });
        if (settled) {
          await report.locator('dl').waitFor();
          assert.equal(await report.getByRole('button',{name:'Result',exact:true}).count(),0);
          assert.equal(await report.getByRole('button',{name:'Review changes'}).count(),0);
          await page.context().close();
          continue;
        }
        if (format === 'none') {
          await report.getByRole('button',{name:'Result',exact:true}).click();
          assert.equal(await report.locator('.package-picture').count(),0);
          await report.getByRole('button',{name:'Review changes'}).click();
          await page.locator('.review').waitFor();
          await page.context().close();
          continue;
        }
        for (const field of ['Built', 'Learned', 'Turned', 'Open']) {
          const heading = report.locator('dt').filter({hasText:field === 'Turned' ? 'Changed from the plan' : field});
          if (result[field.toLowerCase()].length) await heading.waitFor();
          else assert.equal(await heading.count(), 0);
        }
        assert.equal(await report.locator('dt').filter({hasText:'Waits'}).count(), 0, 'No result heading says Waits');
        const visual = format === 'svg' ? report.getByRole('img', { name: result.picture.sentence }) : report.locator('.package-picture iframe');
        await visual.waitFor();
        if (format === 'svg') {
          // WebKit scales an SVG's intrinsic dimensions to its laid-out image. Read the saved drawing itself.
          const size = await visual.evaluate(async image => {
            await image.decode();
            const source = await (await fetch(image.src)).text();
            const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
            return [svg.getAttribute('width'), svg.getAttribute('height')];
          });
          assert.deepEqual(size, ['27', '12']);
        } else {
          assert.equal(await visual.getAttribute('sandbox'), '');
          await report.frameLocator('.package-picture iframe').getByText('Dial given at send-off').waitFor();
        }
        const [text, image] = await Promise.all([report.locator('dl').boundingBox(), visual.boundingBox()]);
        assert.ok(image.x >= text.x + text.width - 1, `The picture the worker was given is beside the result: ${JSON.stringify({text,image})}`);
        await shot('package-result-' + format);
        await report.getByRole('button',{name:'Result',exact:true}).press('Enter');
        assert.ok(await report.getByRole('button', { name: /^(?:Keep|Stop and keep)$/ }).count() === 0, 'A result offers no Keep (package-result.tsx)');
        await report.getByRole('button', { name: 'Open', exact: true }).click();
        await page.waitForFunction(path => window.__fake.opened.some(o => o.target === path && o.reveal), thought.workdir.path);
        await report.getByRole('button', { name: 'Discard', exact: true }).click();
        await page.getByRole('button', { name: 'Discard', exact: true }).last().waitFor();
        if (format === 'svg') {
          // “Realignment”, decision 7: the core keeps a clean result by itself; the window offers no Keep.
          await page.getByRole('button', { name: 'Cancel', exact: true }).click();
          assert.equal(await report.getByRole('button', { name: 'Keep', exact: true }).count(), 0);
          assert.equal(await report.getByRole('button', { name: 'Stop and keep', exact: true }).count(), 0);
          await report.getByRole('button', { name: 'Discard', exact: true }).waitFor();
          assert.ok(!(await page.evaluate(() => window.__fake.calls.includes('thought.settle'))), 'Cancel leaves the result as it is');
        } else {
          await page.getByRole('button', { name: 'Discard', exact: true }).last().click();
          await page.waitForFunction(id => window.__ws.records.thoughts.get(id)?.workdir?.changes === 'discarded', thought.id);
        }
      }
      await page.context().close();
    }
    console.log('Package fields, Build, returned report with Open, the picture given at send-off, no Keep and Discard passed.');
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
