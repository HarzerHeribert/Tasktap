// Capture every entry of the rule 8 inventory against the built UI. A screen
// whose item has gone uses the application's actual empty or parent view.
const fs = require('node:fs'),
  path = require('node:path');
const assert = require('node:assert/strict');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { states, widths, screens, comparison, projectViews, now, fixture } = require('./craft-scenes.cjs');

const root = path.resolve(__dirname, '..');
async function visit(browser, url, screen, state, prepare, video) {
  const scene = fixture(state, screen);
  prepare?.(scene);
  const { records, ids, fixtureCall, id, project, result } = scene;
  const view = {
    record: 'record',
    part: 'part/timer',
    challenge: 'part/timer',
    'project-details': 'details',
    package: 'package/timer',
    'package-edit': state === 'empty' ? 'part/timer' : 'package/timer',
    'package-return': state === 'empty' ? 'part/timer' : 'package/timer',
    picture: 'picture/timer.svg',
    look: 'look',
    registry: 'registry',
    build: 'build',
    vision: 'vision',
  }[screen];
  const query = projectViews.includes(screen)
    ? '?project=' +
      id +
      '&tab=' +
      (screen === 'pad' ? 'draw' : 'project') +
      (view ? '&focus=review:' + id + '/' + view : '')
    : '';
  const notch = screen.startsWith('notch');
  if (notch && state === 'longest')
    records.prefs.push({id:'speech_by',value:{server:'https://service.test',model:'fixture'},rev:2});
  const page = await open(browser, {
    label: notch ? 'notch' : 'workspace',
    records,
    url,
    query,
    projectFixture: fixtureCall,
    video,
    dpr: 1,
    fixed: new Date(now),
    viewport: { width: 1280, height: 760 },
    init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(id) + ')',
  });
  page.setDefaultTimeout(12000);
  try {
    if (notch) {
      await page.evaluate(() =>
        __fake.emit({
          do: 'geometry',
          width: 185,
          height: 32,
          cutout: true,
          compact: false,
          surfaceWidth: 432,
          surfaceOffset: 0,
          span: 560,
          pixel: 2,
          corner: 10,
          available: 700,
          collapsed: false,
        }),
      );
      if (state === 'longest') {
        await page.evaluate(() => { __speech.talk.source = 'tone'; __fake.emit({do:'capture-down'}); });
        await page.locator('.notch-voice').waitFor();
      }
      await page.waitForTimeout(100);
    } else if (!query) {
      await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
      if (screen === 'later') await page.evaluate(() => __ws.show('later'));
      else if (screen === 'startup') await page.locator('.deck,.empty-window,.welcome').first().waitFor();
      else if (screen === 'terminal' || screen === 'preview' || screen === 'find') {
        await page.evaluate((id) => __ws.show(id), id);
        if (screen === 'find') {
          await page.evaluate(id => __ws.focusSession(id), ids.id);
          await page.locator('.xterm:visible').first().waitFor();
          await page.evaluate(id => __ws.open({kind:'find',id}), ids.id);
          if (state !== 'empty') await page.locator('.terminal-find input')
            .fill(state === 'failing' ? 'Missing cue' : state === 'longest' ? 'Rehearsal cue sheet for the first violins' : 'timer');
        }
        if (screen === 'preview') {
          const target = project.folder + '/cues.md';
          await page.evaluate(
            ({ target, id, terminal, state }) => {
              __fake.records.reads[target] =
                state === 'failing'
                  ? { err: { code: 'failed', message: 'The cue sheet could not be read.' } }
                  : {
                      kind: 'text',
                      text:
                        state === 'empty'
                          ? ''
                          : state === 'one'
                            ? 'Opening cue'
                            : Array.from(
                                { length: state === 'many' ? 200 : 4 },
                                (_, i) =>
                                  'Cue ' +
                                  (i + 1) +
                                  '   ' +
                                  (state === 'longest'
                                    ? 'Wait for the conductor to bring in the first violins. '.repeat(5)
                                    : 'Strings enter'),
                              ).join('\n'),
                    };
              const p = {
                id: 'cue-preview',
                project_id: id,
                terminal_id: terminal,
                rev: 2,
                title: 'cues.md',
                target,
                kind: 'file',
              };
              __fake.push({ t: 'change', rev: 120, sets: [{ c: 'previews', put: [p] }] });
              const tree = { id: 'preview', tabs: [p.id], active: p.id };
              __fake.push({
                t: 'change',
                rev: 121,
                sets: [
                  {
                    c: 'layouts',
                    put: [{ id, rev: 121, tree: { tree, selected: 'preview', background: [], sizes: {} } }],
                  },
                ],
              });
            },
            { target, id, terminal: ids.id, state },
          );
        }
      } else if (screen === 'result') await page.evaluate((t) => __ws.open({ kind: 'review', thought: t, report:true }), result.id);
      else if (screen.startsWith('welcome-')) {
        await page.evaluate(() => __ws.open({ kind: 'settings', at: 'about' }));
        await page.getByRole('button', { name: 'Show again' }).click();
        for (const step of ['projects', 'agents', 'voice']) {
          if (screen === 'welcome-' + step) break;
          await page.locator('.wc-skip').click();
        }
      } else if (screen === 'capture') {
        await page.evaluate(() => __ws.command('new-task'));
        await page.locator('#capture-input').waitFor();
      } else if (screen === 'agent-menu') {
        await page.evaluate(() => __ws.open({kind:'capture'}));
        if (state !== 'empty') await page.locator('.cap>.cap-agent').click();
      } else {
        const sheet = screen.startsWith('settings-')
          ? { kind: 'settings', at: screen.substring(9) }
          : {
              ...ids,
              kind: screen,
              id: screen === 'session' ? ids.session : ids.id,
              runs: { state: state === 'empty' ? 'unknown' : 'running', what: state === 'empty' ? [] : ['tail -f rehearsal.log'], session: ids.session },
              busy: records.terminals.filter(t => t.project_id === id && t.state === 'running').map(t => ({
                id: t.id, runs: {state:'running', what:[state === 'longest' ? 'tail -f ' + 'rehearsal-'.repeat(6) + t.id + '.log' : t.title], session:null}
              })),
              keep: false,
            };
        await page.evaluate((s) => __ws.open(s), sheet);
        await page.locator('.sheet').waitFor();
      }
    } else if (screen === 'list' && state !== 'empty') {
      await page.getByRole('button',{name:'List',exact:true}).click();
      await page.locator('.part-list').waitFor();
    } else if (screen === 'package-edit') {
      if (state === 'empty') {
        await page.getByRole('toolbar',{name:'Part tools'}).getByRole('button',{name:'Package',exact:true}).click();
      } else {
        await page.getByRole('button',{name:'Edit Outcome',exact:true}).click();
      }
      await page.locator('.package-editor').waitFor();
      if (state === 'failing') {
        await page.getByRole('button',{name:'Save',exact:true}).click();
        await page.getByText(/The package changed before/).waitFor();
      }
    } else if (screen === 'vision' && state === 'failing') {
      await page.getByRole('button',{name:'Edit Done when'}).click();
      await page.getByRole('textbox',{name:'Done when'}).fill('The interval bell rings on the final cue.');
      await page.getByRole('button',{name:'Save',exact:true}).click();
      await page.getByRole('alert').filter({hasText:'The finish changed'}).waitFor();
    } else if (screen === 'editor' && state !== 'failing') {
      await page.locator('[data-element="purpose"] .board-card').click();
      await page.getByRole('button', { name: 'Edit Purpose', exact: true }).click();
    }
    if (screen === 'capture' && ['one','many','longest'].includes(state)) {
      const field = page.locator('.sheet .capture textarea');
      if (state === 'longest') await field.fill('Check the remaining rehearsal time after the conductor changes the running order.');
      await field.evaluate((el,{id,state}) => {
        const data = new DataTransfer();
        data.setData('application/x-tasktap-board-reference',JSON.stringify({project:id, keys:state==='many' ? ['part/timer','part/list'] : ['part/timer']}));
        el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));
      },{id,state});
    }
    if (state === 'failing' && screen === 'capture') {
      const input = page.locator('#capture-input');
      await input.fill('Update the rehearsal timer');
      await input.press('Enter');
      await page.locator('[role=alert]').first().waitFor();
    }
    if (screen.startsWith('settings-')) await page.getByRole('tabpanel').filter({ visible: true }).first().waitFor();
    if (screen === 'board' && state === 'failing') {
      const board = page.locator('.project-board');
      await board.waitFor();
      await board.evaluate(el => {
        const rect = el.getBoundingClientRect(), data = new DataTransfer();
        data.items.add(new File(['cue'], 'Cue sheet.zip'));
        el.dispatchEvent(new DragEvent('drop', {bubbles:true,cancelable:true,dataTransfer:data,
          clientX:rect.left + rect.width / 2, clientY:rect.top + rect.height * .66}));
      });
      await board.locator('[data-sign=refused]').waitFor();
    }
    if (screen === 'registry') await page.getByRole('heading', { name: 'Code registry' }).waitFor();
    if (screen === 'preview') {
      await page.locator('.tab[data-id="cue-preview"]').click();
      await page.locator('[data-preview="cue-preview"]:visible').first().waitFor();
    }
    // Rule 8 photographs the loaded picture. Its read and decode can finish after the result's caption appears.
    if (['result','package-return','package','picture'].includes(screen) && ['one','many','longest'].includes(state)) {
      const scope=['result','package-return'].includes(screen) ? page.getByRole('region',{name:'Package result'}) : page;
      const picture=scope.locator('figure[data-picture="timer.svg"] img').first();
      await picture.waitFor();
      await page.waitForFunction(img=>img.complete && img.naturalWidth>0,await picture.elementHandle());
    }
    if (['result','package-return'].includes(screen) && state==='failing')
      await page.getByRole('button',{name:'Read result again'}).waitFor();
    if (screen === 'challenge') {
      await page.getByRole('toolbar', {name:'Part tools'}).getByRole('button',{name:'Challenge'}).click();
      await page.getByRole('region',{name:'Challenges'}).waitFor();
    }
    if (screen === 'record') {
      await page.getByRole('region',{name:'Project record'}).waitFor();
      if (state === 'failing') await page.getByText(/The project record could not be read/).waitFor();
      else if (state !== 'empty') await page.locator('.record-row').first().waitFor();
    }
    if (screen === 'project-details') await page.getByRole('heading',{name:'Project details'}).waitFor();
    if (screen === 'pad') await page.locator('.scratch-pad').waitFor();
    await page.evaluate(() => document.fonts.ready);
    return page;
  } catch (error) {
    const errors = page.errors.join(' | ');
    await page.context().close();
    throw Error(screen + ' ' + state + ': ' + error.message + ' ' + errors);
  }
}

async function matrix({ dist, out, selected = screens, variants = states, sizes = widths, inspect, textSize }) {
  const server = await serve(path.resolve(dist)),
    browsers = require('./matrix-browser.cjs')(engine);
  try {
    // Each batch uses separate contexts. Every screen has a fresh copy of the
    // records, including the settings and the keyboard focus.
    for (const state of variants) {
      for (let i = 0; i < selected.length; i += 3) {
        const browser = await browsers.batch();
        const results = await Promise.allSettled(
          selected.slice(i, i + 3).map(async (screen) => {
            const page = await visit(browser, server.url, screen, state, textSize && (scene => {
              scene.records.prefs = scene.records.prefs.filter(p => p.id !== 'text_size');
              scene.records.prefs.push({id:'text_size', value:textSize, rev:100});
            }));
            try {
              for (const width of sizes) {
                await page.setViewportSize({ width, height: 760 });
                if (screen.startsWith('notch'))
                  await page.evaluate(
                    (w) =>
                      __fake.emit({
                        do: 'geometry',
                        width: 185,
                        height: 32,
                        cutout: true,
                        compact: false,
                        surfaceWidth: Math.min(w - 16, 432),
                        surfaceOffset: 0,
                        span: Math.min(w, 560),
                        pixel: 2,
                        corner: 10,
                        available: 700,
                        collapsed: false,
                      }),
                    width,
                  );
                await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                // Rule 1. A failure reason can be longer than the normal value.
                // Check its actual bounds at the narrowest width.
                if (width === 360 && state === 'failing' && screen === 'welcome-voice') {
                  assert(
                    await page.locator('.wc-d [data-sign=failed]').evaluate((e) => {
                      const b = e.getBoundingClientRect();
                      return b.left >= 0 && b.right <= innerWidth;
                    }),
                    'Voice failure must fit its page',
                  );
                }
                // A resized Composer fits its draft after the resize observer runs. Photograph its final height.
                if (['capture','agent-menu'].includes(screen)) {
                  await page.waitForFunction(()=>{
                    const field=document.querySelector('#capture-input');
                    return !field || field.clientHeight+1>=Math.min(field.scrollHeight,parseFloat(getComputedStyle(field).maxHeight));
                  });
                }
                if (screen === 'editor' && state !== 'failing') {
                  const field = page.locator('.vision-edit textarea');
                  assert(await field.evaluate(el => {const r=el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth+1;}),'The open board editor stays in view after resizing');
                }
                if (textSize) assert.equal(await page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--ts'))),
                  {small:.92,default:1,large:1.15}[textSize], screen+' rendered text size');
                if (inspect) await inspect(page, { screen, state, width });
                if (out) {
                  const dir = path.join(out, screen);
                  fs.mkdirSync(dir, { recursive: true });
                  await page.screenshot({
                    path: path.join(dir, state + '-' + width + '.png'),
                    animations: 'disabled',
                    caret: 'hide',
                  });
                }
              }
              assert.deepEqual(page.errors, [], screen + ' ' + state);
            } finally {
              await page.context().close();
            }
          }),
        );
        const failed = results.filter((r) => r.status === 'rejected');
        if (failed.length) throw Error(failed.map((r) => r.reason.stack).join('\n'));
      }
      console.log(state + ' — ' + selected.length + ' screens at ' + sizes.join(', '));
    }
  } finally {
    await browsers.close();
    await server.close();
  }
}
module.exports = { matrix, visit };
if (require.main === module) {
  const before = process.argv.includes('--compare');
  matrix({
    dist: process.env.TASKTAP_SURFACE_DIST || path.join(root, 'ui/dist'),
    out: process.env.TASKTAP_STATE_OUT || path.join(root, 'output/rebuild/states'),
    selected: process.env.TASKTAP_SCREENS?.split(',') || (before ? comparison : screens),
    textSize: process.env.TEXT || 'default',
    variants: before ? ['many'] : states,
    sizes: before ? [1280] : widths,
  }).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
