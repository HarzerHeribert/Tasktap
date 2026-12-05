// Exercise the project controls in their normal routes. --pictures also keeps each
// interaction at the three review widths and text sizes, using the same fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const checkEngines = require('./check-engines.cjs');
const {visit} = require('./state-pictures.cjs');
const {open, serve} = require('./motion-pages.cjs');
const {chooseText,checkText} = require('./look-project-pictures.cjs');
const {fixture, now} = require('./craft-scenes.cjs');
const { duration, finishMotion, nextFrames, recordTiming, waitPlaneSettled, waitState } = require('./certain.cjs');

const root = path.resolve(__dirname, '..');
const work = path.join(root, 'output/rebuild/look-project-work');
const before = process.argv.includes('--before');
const pictures = before || process.argv.includes('--pictures');
const out = process.env.PROJECT_PICTURES || (before ? path.join(work, 'before') : path.join(root, 'output/rebuild/states'));
const cases = {};
async function capture(page, screen, state, check) {
  const engine = page.context().browser().browserType().name();
  for (const size of ['default', 'small', 'large']) {
    await chooseText(page,size);
    for (const width of [1280,720,360]) {
      await page.setViewportSize({width,height:760});
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      if (check && !before) await check(width);
      await checkText(page,size);
      if (pictures) {
        const folder = path.join(out,screen,'review',engine+'-'+size);
        fs.mkdirSync(folder, {recursive:true});
        await page.screenshot({path:path.join(folder,state+'-'+width+'.jpg'), quality:88, animations:'disabled', caret:'hide'});
        if (process.env.PROJECT_PICTURES && screen==='board' && state==='connection')
          await page.locator('.connection-keys').screenshot({path:path.join(folder,'connection-field-'+width+'.png')});
      }
    }
  }
  await page.setViewportSize({width:1280,height:760});
  await chooseText(page,'default');
}
async function prepared(browser,url,screen,view,setup) {
  const f = fixture('many',screen);
  const override = setup?.(f);
  const page = await open(browser,{label:'workspace',url,records:f.records,dpr:1,
    query:view===null ? '' : '?project='+f.id+'&tab=project'+(view?'&focus=review:'+f.id+'/'+view:''),
    fixed:new Date(now),viewport:{width:1280,height:760},
    projectFixture:(name,args) => override?.(name,args) ?? f.fixtureCall(name,args)});
  page.setDefaultTimeout(7000);
  await page.waitForFunction(() => window.__ws?.ui.ready);
  return page;
}
cases.board = async (browser,url) => {
  const page = await visit(browser,url,'board','many');
  const board = page.locator('.project-board');
  const card = page.locator('[data-board-key=purpose] .board-card');
  await card.press('Space');
  await capture(page,'board','selected',async width => {
    // Section 1 of the owner's first try: no standing row under the board; the selection's keys stand at the
    // selection on the floating ground, inside the board, and never over the selected card.
    const at = await page.evaluate(() => {
      const box = s => document.querySelector(s)?.getBoundingClientRect();
      const keys = box('.selection-keys'), card = box('[data-board-key=purpose] .board-card'), port = box('.project-board');
      const table = box('.board-worktable'), ground = getComputedStyle(document.querySelector('.selection-keys'));
      return {row: !!document.querySelector('.board-command-row,.board-actions'), keys: keys?.toJSON(), card: card.toJSON(), port: port.toJSON(),
        fills: Math.abs(port.bottom - table.bottom) < 0.5, ground: ground.boxShadow !== 'none' && ground.backgroundColor !== getComputedStyle(document.querySelector('.project-board')).backgroundColor,
        targets: [...document.querySelectorAll('.selection-keys button')].map(b => b.getBoundingClientRect().height)};
    });
    assert(!at.row && at.fills, 'No standing row under the board: the board takes its room '+JSON.stringify({width,...at}));
    assert(at.keys && at.ground, 'The purpose\'s keys stand at the selection on the floating ground at '+width);
    const {keys,card,port} = at;
    assert(keys.left >= port.left - 0.5 && keys.right <= port.right + 0.5 && keys.top >= port.top - 0.5 && keys.bottom <= port.bottom + 0.5, 'The keys stay inside the board '+JSON.stringify(at));
    assert(keys.bottom <= card.top + 0.5 || keys.top >= card.bottom - 0.5, 'The keys never cover the selected card '+JSON.stringify(at));
    assert(at.targets.every(h => h >= 24), 'Each key at the selection is a 24 px target');
  });
  await board.press('Escape');
  // Section 2: resting on a tool shows a compact one-line hint (name and shortcut) laid over the board, and the
  // board's cards keep their place on screen to the pixel.
  const places = () => page.evaluate(() => [...document.querySelectorAll('[data-board-key]')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.boardKey, r.x, r.y, r.width]; }).concat([[document.querySelector('.project-board').getBoundingClientRect().toJSON()]]));
  // The board settles before each rest: the text sizes the pictures go through re-measure its cards and fit it again.
  const settled = async () => {
    await waitPlaneSettled(page);
    return places();
  };
  for (const key of await page.locator('.tool-tray button').all()) {
    const tool = await key.getAttribute('data-tool');
    const still = await settled();
    await key.focus();
    await key.hover();
    const hint = page.getByRole('tooltip');
    await hint.waitFor();
    await finishMotion(hint);
    await nextFrames(page, 2);
    assert.deepEqual(await places(), still, 'Resting on '+tool+' moved the board');
    await capture(page,'board','tool-'+tool,async () => {
      // Changing the pane width or type size can move another field under a stationary pointer.
      await key.hover();
      const shown = await hint.evaluate(el => ({name: el.querySelector('strong')?.textContent, key: el.querySelector('kbd')?.textContent,
        text: el.textContent, large: !!el.querySelector('.prism-large,.tool-figure'), events: getComputedStyle(el).pointerEvents}));
      assert.equal(shown.name.toLowerCase(), tool, 'The hint names its tool');
      assert(shown.key && shown.text === shown.name + shown.key && !shown.large && shown.events === 'none', 'The hint shows only its name and key '+JSON.stringify(shown));
    });
    await key.press('ArrowDown');
  }
  await page.context().close();
};
cases.connection = async (browser,url) => {
  const page = await prepared(browser,url,'board','',f => {
    const items = f.plan.board;
    const keys = ['purpose','part/timer','part/list','pin/cue-quote'];
    for (const [i,relation] of ['joins','leads-to','refers-to','kind-of'].entries()) {
      items.push({key:'pin/edge-'+i,x:0,y:0,part:null,pin:{says:'',agent:null,body:{kind:'line',relation,from:keys[i],to:keys[(i+1)%4]}}});
    }
  });
  await page.locator('.board-fit').dispatchEvent('click');
  await page.locator('[data-edge="pin/edge-3"]').press('Enter');
  await capture(page,'board','connection',async width => {
    const group = page.getByRole('group',{name:'Selected connection'});
    assert(await group.getByRole('button',{name:'Delete connection',exact:true}).isVisible());
    const input = group.getByRole('textbox',{name:'Connection label'});
    assert(await input.isVisible());
    assert(await input.evaluate(el=>{
      const ruler=document.createElement('span');
      ruler.style.font=getComputedStyle(el).font; ruler.style.width='15ch';ruler.style.display='inline-block';
      el.parentElement.append(ruler);
      const fits=el.offsetWidth >= ruler.offsetWidth;
      ruler.remove(); return fits;
    }), 'The selected connection has at least fifteen characters of label width');
    assert.equal(await page.locator('.wire-hit').first().evaluate(el => getComputedStyle(el).vectorEffect),'non-scaling-stroke');
    // Close-up findings 2, 4, 5, 6 and 18 of the board, measured at every width and text size.
    const facts = await page.evaluate(() => {
      const box = s => document.querySelector(s)?.getBoundingClientRect();
      const keys = document.querySelector('.connection-keys'), style = getComputedStyle(keys);
      const field = document.querySelector('.project-composer textarea');
      const ruler = document.createElement('span');
      ruler.style.font = getComputedStyle(field).font; ruler.style.whiteSpace = 'pre'; ruler.textContent = field.placeholder;
      document.body.append(ruler);
      const need = ruler.offsetWidth; ruler.remove();
      const pad = parseFloat(getComputedStyle(field).paddingLeft) + parseFloat(getComputedStyle(field).paddingRight);
      // In a narrow pane the field takes its own full line under the agent and action keys (project.css,
      // workspace-composer); then the keys share one line and the field's own words must still fit on one.
      const agentBox = box('.project-composer .cap>.cap-agent'), fieldBox = field.getBoundingClientRect();
      const stacked = !!agentBox && fieldBox.top >= agentBox.bottom - 0.5;
      const row = ['.project-composer .cap>.cap-agent',...(stacked ? [] : ['.project-composer textarea']),'.project-composer .board-task-chip','.project-composer .mic']
        .map(box).filter(Boolean);
      const name = document.querySelector('.project-composer .selection-name');
      return {
        keysGround: style.backgroundColor !== getComputedStyle(document.querySelector('.project-board')).backgroundColor && style.boxShadow !== 'none',
        turnDrawn: !!keys.querySelector('[title="Turn around"] svg path.wire'),
        noRow: !document.querySelector('.board-command-row') && Math.abs(box('.project-board').bottom - box('.board-worktable').bottom) < 0.5,
        fieldFits: field.clientWidth - pad >= need - 0.5,
        oneLine: Math.max(...row.map(r => r.top + r.height / 2)) - Math.min(...row.map(r => r.top + r.height / 2)) < 4,
        inside: [...row,fieldBox].every(r => r.right <= box('.project-composer').right + 0.5),
        chipWhole: name.scrollWidth <= name.clientWidth + 0.5,
      };
    });
    assert(facts.keysGround, 'The selected connection keys float on their own ground');
    assert(facts.turnDrawn, 'Turn around is drawn as the kind keys are');
    assert(facts.noRow, 'No standing row under the board: selecting never resizes the board');
    assert(facts.fieldFits && facts.oneLine && facts.inside, 'The Composer keeps its field on one line beside the selection chip ' + JSON.stringify({width, ...facts}));
    if (width > 720) assert(facts.chipWhole, 'The selection chip shows its whole name where there is room');
  });
  await page.context().close();
};
// Close-up findings 7–10 of the board area: the Draw pane's colours, canvas focus and colour field.
cases.pad = async (browser,url) => {
  const page = await visit(browser,url,'pad','many');
  await capture(page,'pad','controls',async width => {
    const inks = page.locator('button.ink');
    for (const box of await inks.evaluateAll(keys => keys.map(k => k.getBoundingClientRect().toJSON())))
      assert(box.width >= 24 && box.height >= 24, 'A colour is a 24 px target at '+width+': '+JSON.stringify(box));
    const chosen = page.locator('button.ink[aria-pressed=true]');
    await page.keyboard.press('Shift');
    await chosen.focus();
    assert.notEqual(await chosen.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle),'none',
      'The chosen colour shows the focus ring beside its own mark');
    await page.locator('.scratch-bar .drawing-bar button').last().focus();
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement?.matches('svg.scratch-ink') &&
      getComputedStyle(document.querySelector('.scratch-paper')).outlineStyle !== 'none'), 'Tab reaches the canvas and the paper shows it');
    const first = async () => (await inks.first().boundingBox()).x;
    const before = await first();
    await page.getByRole('button',{name:'Add colour',exact:true}).first().click();
    const field = page.getByRole('textbox',{name:'Colour as hex'});
    assert.equal(await first(), before, 'Opening Add colour leaves the colours where they were at '+width);
    assert.match(await field.evaluate(el => getComputedStyle(el).boxShadow),/inset/,'The colour field has a soft inset edge');
    assert(await page.getByRole('slider',{name:'Hue'}).isVisible(), 'Add colour opens the app\'s own hue bar, no system dialog');
    // “The drawing bar”: one flat ground, the shape keys drawn, three weights.
    const bar = await page.locator('.scratch-bar .drawing-bar').evaluate(el => ({
      nested: [...el.querySelectorAll('*')].some(c => c !== el && getComputedStyle(c).borderStyle !== 'none' && parseFloat(getComputedStyle(c).borderTopWidth) > 0 && !c.closest('.colour-field') && !c.matches('input')),
      shapes: el.querySelectorAll('[data-pen] svg').length, weights: el.querySelectorAll('[data-weight] svg').length,
      top: el.getBoundingClientRect().top - document.querySelector('.scratch-paper').getBoundingClientRect().top,
      left: el.getBoundingClientRect().left - document.querySelector('.scratch-paper').getBoundingClientRect().left}));
    assert(!bar.nested && bar.shapes === 7 && bar.weights === 3 && bar.top <= 12 && bar.left <= 12, 'The pad\'s drawing bar: one ground at the canvas\'s top left, seven drawn shapes, three weights '+JSON.stringify(bar));
    await page.keyboard.press('Escape');
  });
  await page.context().close();
};
// Close-up findings 12–15: the picture review and Look share the sub-pages' column, and Look's theme lines up.
cases.column = async (browser,url) => {
  const tokens = fs.readFileSync(path.join(root,'ui/src/tokens.css'),'utf8');
  for (const screen of ['picture','look']) {
    const page = await prepared(browser,url,screen,screen === 'picture' ? 'picture/timer.svg' : 'look',f => {
      if (screen !== 'look') return;
      const folder = Object.keys(f.records.reads)[0].replace(/\/timer\.svg$/,'');
      f.records.reads[folder+'/ui/src/tokens.css'] = {kind:'text',text:tokens};
      f.plan.items.unshift({agreement:'agreed',element:{key:'look/theme',name:'Theme',text:'The project tokens.',body:{kind:'look',at:null,tokens:'ui/src/tokens.css'},pictures:[]}});
    });
    await page.locator('header.path-heading').waitFor();
    await capture(page,screen,'column',async width => {
      const facts = await page.evaluate(() => {
        const heading = document.querySelector('header.path-heading').getBoundingClientRect();
        const art = document.querySelector('.project-page article');
        const figure = document.querySelector('.path-heading + figure.rendered');
        const picture = figure && figure.getBoundingClientRect().left + parseFloat(getComputedStyle(figure).paddingLeft);
        const groups = [...document.querySelectorAll('.expanded .theme-groups > section')].filter(s => !!s.querySelector(':scope > .token-colors')).map(s => {
          const c = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
          return Math.abs(c(s.querySelector('h4')) - c(s.querySelector('.token-colors i')));
        });
        const radii = [...document.querySelectorAll('.radius-specimens span')].map(s => {
          const r = s.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(s);
          const t = range.getBoundingClientRect(), radius = Math.min(r.width / 2, parseFloat(getComputedStyle(s).borderTopLeftRadius) || 0);
          // The words' corners stay inside the rounded frame: the corner circle's centre is radius in from both edges.
          const cx = r.left + radius, cy = r.top + radius;
          return t.left >= r.left && t.right <= r.right && (t.left >= cx || t.top >= cy || Math.hypot(t.left - cx, t.top - cy) <= radius);
        });
        return {pad: getComputedStyle(art).paddingLeft, heading: heading.left, picture: picture ?? undefined, groups, radii,
          rows: new Set([...document.querySelectorAll('.radius-specimens span')].map(s => Math.round(s.getBoundingClientRect().left))).size};
      });
      if (facts.picture !== undefined) assert(Math.abs(facts.picture - facts.heading) < 0.5, 'The picture shares the heading edge '+JSON.stringify(facts));
      assert(facts.groups.every(d => d < 1), 'Each theme group name stands on its swatches\' centre line '+JSON.stringify(facts.groups));
      assert(facts.radii.every(Boolean), 'Each radius sample keeps its label inside its frame');
      if (screen === 'look') assert(facts.groups.length && facts.radii.length, 'Look shows the theme file');
      (cases.column.pads ??= {})[width+screen] = facts.pad;
    });
    const up = page.locator('.path-up');
    const rest = await up.evaluate(el => getComputedStyle(el).backgroundColor);
    await up.hover();
    assert.notEqual(await up.evaluate(el => getComputedStyle(el).backgroundColor), rest, 'The way back lights under the pointer');
    await page.context().close();
  }
  for (const width of [1280,720,360]) assert.equal(cases.column.pads[width+'picture'], cases.column.pads[width+'look'], 'Picture and Look share one column');
};
// Native finding 6: in a short window the eleven tools scroll inside the rail; the last one never moves the page.
cases.tray = async (browser,url) => {
  const page = await visit(browser,url,'board','many');
  await chooseText(page,'large');
  await page.setViewportSize({width:640,height:400});
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await frames();
  await page.locator('.board-worktable .tool-tray button').last().focus();
  await frames();
  const facts = await page.evaluate(() => {
    const tray = document.querySelector('.board-worktable .tool-tray'), rail = tray.parentElement;
    return {page: document.querySelector('.project-page').scrollTop, tray: tray.scrollTop,
      inside: tray.getBoundingClientRect().bottom <= document.querySelector('.project-board').getBoundingClientRect().bottom + 0.5};
  });
  assert.equal(facts.page, 0, 'Focusing the last tool leaves the board page where it was');
  assert(facts.tray > 0 && facts.inside, 'The tools scroll inside a rail that ends with the board '+JSON.stringify(facts));
  await page.context().close();
};
// Section 1: the zoom control appears while the board zooms or pans, lingers about 1.5 s and leaves; hidden it takes
// no pointer events; the pointer on it keeps it; F fits at any time; with motion reduced it comes and goes at once.
cases.zoombar = async (browser,url) => {
  const page = await visit(browser,url,'board','many');
  const eng = page.context().browser().browserType().name();
  const lingerMs = await duration(page, '--t-linger');
  const zoomBar = page.locator('.board-zoom');
  const state = () => zoomBar.evaluate(el => ({shown: el.hasAttribute('data-shown'), events: getComputedStyle(el).pointerEvents,
    inert: el.inert, opacity: Number(getComputedStyle(el).opacity), value: el.querySelector('.zoom-value').textContent,
    transition: getComputedStyle(el).transitionDuration}));
  await waitPlaneSettled(page);
  await finishMotion(zoomBar);
  const at = await state();
  assert(!at.shown && at.events === 'none' && at.inert && at.opacity === 0, 'At rest the zoom control is hidden, inert and takes no pointer '+JSON.stringify(at));
  const port = await page.locator('.project-board').boundingBox();
  await page.mouse.move(port.x + port.width/2, port.y + port.height/2);
  await page.keyboard.down('Meta'); await page.mouse.wheel(0, 40); await page.keyboard.up('Meta');
  await waitState(page, '.board-zoom', 'data-shown', '*');
  await finishMotion(zoomBar);
  const during = await state();
  assert(during.shown && during.events !== 'none' && /^\d+%$/.test(during.value), 'Zooming shows the control with its percentage '+JSON.stringify(during));
  const box = await zoomBar.boundingBox();
  assert(box.x + box.width <= port.x + port.width + 0.5 && box.y + box.height <= port.y + port.height + 0.5 && box.x > port.x + port.width / 2,
    'The zoom control lies over the board\'s lower right corner');
  await capture(page,'board','zoom-control');
  // Observe the real linger timer (shown -> hidden) against --t-linger without any hardcoded sleep window.
  await page.mouse.move(port.x + port.width/2, port.y + port.height/2);
  await page.keyboard.down('Meta'); await page.mouse.wheel(0, -10); await page.keyboard.up('Meta');
  await waitState(page, '.board-zoom', 'data-shown', '*');
  const hideRes = await waitState(page, '.board-zoom', 'data-shown', null);
  assert(hideRes.measuredMs > 0, 'The control stayed after the gesture before leaving');
  recordTiming({ check: 'look-project', engine: eng, movement: 'zoom bar lingers after wheel', states: [{ state: 'shown', t: 0 }, { state: 'hidden', t: hideRes.measuredMs }], measuredMs: hideRes.measuredMs, declaredMs: lingerMs, formula: '--t-linger' });
  // Panning shows it too; drive time via Playwright fake clock to verify pointer and keyboard keep it past --t-linger without wall sleeps.
  await page.clock.install();
  await page.mouse.wheel(30, 0);
  await waitState(page, '.board-zoom', 'data-shown', '*');
  assert((await state()).shown, 'A pan shows the zoom control');
  await zoomBar.locator('.board-fit').hover();
  await page.clock.runFor(lingerMs + 200);
  assert((await state()).shown, 'The pointer on the control keeps it past --t-linger');
  // The bar can be dragged: its value changes the zoom.
  const before = Number(await page.locator('.board-plane').getAttribute('data-zoom'));
  const slider = await zoomBar.locator('.zoom-bar').boundingBox();
  await page.mouse.click(slider.x + slider.width * 0.9, slider.y + slider.height / 2);
  assert.notEqual(Number(await page.locator('.board-plane').getAttribute('data-zoom')), before, 'Dragging the bar zooms the board');
  // The keyboard on the bar keeps the control: it stays until the pointer and the keyboard both leave.
  await zoomBar.locator('.zoom-bar').focus();
  await page.mouse.move(port.x + 40, port.y + 40);
  await page.clock.runFor(lingerMs + 200);
  assert((await state()).shown, 'The keyboard on the bar keeps the control past --t-linger');
  await page.locator('.project-board').focus();
  await page.clock.runFor(lingerMs + 200);
  assert(!(await state()).shown, 'The control leaves after the pointer and the keyboard do');
  // F fits while the control is hidden.
  const scaled = await page.locator('.board-plane').getAttribute('data-zoom');
  await page.locator('.project-board').focus();
  await page.keyboard.press('f');
  assert.notEqual(await page.locator('.board-plane').getAttribute('data-zoom'), scaled, 'F fits while the control is hidden');
  assert(!(await state()).shown, 'Fitting is no gesture: the control stays hidden');
  // The zoom shortcuts (the window's ⌘= ⌘- ⌘0) zoom the board in the focused project pane and bring the control.
  await page.locator('.project-board').focus();
  const fitted = Number(await page.locator('.board-plane').getAttribute('data-zoom'));
  await page.keyboard.press('Meta+Equal');
  assert(Math.abs(Number(await page.locator('.board-plane').getAttribute('data-zoom')) - fitted * Math.SQRT2) < 1e-6 && (await state()).shown, 'Command-plus zooms the board in and shows the control');
  await page.keyboard.press('Meta+Digit0');
  assert.equal(Number(await page.locator('.board-plane').getAttribute('data-zoom')), 1, 'Command-0 returns to 100%');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.mouse.move(port.x + port.width/2, port.y + port.height/2);
  await page.keyboard.down('Meta'); await page.mouse.wheel(0, 20); await page.keyboard.up('Meta');
  const still = await state();
  assert(still.shown && still.opacity === 1 && parseFloat(still.transition) === 0, 'With motion reduced the control appears without a fade '+JSON.stringify(still));
  await page.context().close();
};
cases.zoom = async (browser,url) => {
  const page = await visit(browser,url,'board','many');
  const plane=page.locator('.board-plane');
  const card=page.locator('[data-board-key="part/timer"] .board-card');
  for (const zoom of [0.0000001,.25,.5,.9,1,2,5]) {
    await page.locator('.board-fit').dispatchEvent('click');
    await card.press('Space');
    await card.evaluate((el,z) => {
      const box=el.getBoundingClientRect(), plane=el.closest('[data-zoom]');
      el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true,
        clientX:box.left+box.width/2,clientY:box.top+box.height/2,
        deltaY:-Math.log(z/Number(plane.dataset.zoom))/.009}));
    },zoom);
    assert(Math.abs(Number(await plane.getAttribute('data-zoom'))-zoom) < .000001);
    await capture(page,'board','zoom-'+zoom);
  }
  await page.context().close();
};
cases.conflicts = async (browser,url) => {
  for (const [screen,view] of [['vision','vision'],['editor','part/timer'],['package-edit','package/timer']]) {
    let revision, latest;
    const page = await prepared(browser,url,screen,view,f => {
      latest = f.plan;
      return (name,args) => name==='plan.read' && args.since!=null ? new Promise(resolve => revision = resolve) : undefined;
    });
    const button = name => page.getByRole('button',{name,exact:true});
    const fieldName = screen === 'vision' ? 'Done when' : screen === 'editor' ? 'Description' : 'Outcome';
    const key = screen === 'vision' ? 'vision/done-when' : screen === 'editor' ? 'part/timer' : 'package/timer';
    // “Realignment”, decision 9: the sentence is edited in place by a double-click; the Change key is gone.
    if (screen === 'editor') await page.locator('[data-element="part/timer"] .plan-line').dblclick();
    else await button('Edit '+fieldName).click();
    const field = page.getByRole('textbox',{name:fieldName,exact:true});
    await field.fill('合奏 🎼 begins on the second cue.');
    const current = latest.items.find(i => i.element.key === key).element;
    current.text = 'Every stand waits for the conductor.';
    latest.rev++;
    revision(latest);
    const compare = button(before ? 'Use this revision' : 'Compare edits');
    if (screen!=='package-edit') {
      await compare.waitFor();
      await capture(page,screen,'conflict');
      await compare.click();
      if (!before) {
        await page.locator('.edit-comparison').getByText(current.text,{exact:true}).waitFor();
        assert.equal(await field.inputValue(),'合奏 🎼 begins on the second cue.');
      }
      await capture(page,screen,'comparing');
      await button('Cancel').press('Enter');
      if (!before) await page.waitForFunction(() => document.activeElement !== document.body,null,{timeout:0});
    } else {
      await page.getByText(before ? /Cancel to read the current brief/ : 'The package brief changed.').waitFor();
      await capture(page,screen,'conflict');
      await button(before ? 'Cancel' : 'Read current brief').click();
      await button('Edit Outcome').getByText(current.text).waitFor();
      if (!before) assert(await button('Edit Outcome').evaluate(el => el === document.activeElement));
    }
    await page.context().close();
  }
};
cases.failures = async (browser,url) => {
  const theme = await prepared(browser,url,'look','look',f => {
    f.plan.items.find(i => i.element.key==='look/digits').element.body.tokens = 'styles/茶.css';
  });
  await theme.getByRole('alert').first().waitFor();
  await capture(theme,'look','theme-failure');
  if (!before) {
    await theme.evaluate(() => {
      __fake.records.reads[__fake.records.projects[0].folder+'/styles/茶.css'] = {kind:'text',text:':root{--bg:#222}'};
    });
    await theme.getByRole('button',{name:'Read theme again'}).click();
    await theme.locator('.token-colors i').first().waitFor();
  }
  await theme.context().close();
  let suggestion = 0, source = 0;
  const reg = await prepared(browser,url,'registry','registry',f => {
    f.records.prefs.push({id:'own_model',rev:1,value:{model:'fixture',address:'http://fixture.invalid'}});
    return (name,args) => {
      if (name === 'helper.part') {
        if (!suggestion++) throw Error('Suggestion unavailable.');
        return args.pieces.map(code => ({code,part:'part/timer'}));
      }
      if (name === 'registry.show') {
        if (!source++) throw Error('Source unavailable.');
        return {first_line:1,text:'const cue = 1;'};
      }
    };
  });
  await reg.getByRole('button',{name:'Hide code'}).click();
  await reg.getByRole('button',{name:'Map code'}).click();
  await reg.locator('.registry-path').last().click();
  await reg.getByRole('alert').first().waitFor();
  await reg.getByRole('alert').filter({hasText:'Suggestion unavailable.'}).waitFor();
  await capture(reg,'registry','read-failures');
  if (!before) {
    await reg.getByRole('button',{name:'Read code again'}).click();
    await reg.getByText('const cue = 1;').waitFor();
    await reg.getByRole('button',{name:'Ask for a suggestion'}).click();
    await reg.getByRole('button',{name:'Use Rehearsal timer'}).waitFor();
  }
  await reg.context().close();
};
cases.load = async (browser,url) => {
  const record = await prepared(browser,url,'record','record',() => name => name==='plan.record' ? new Promise(()=>{}) : undefined);
  await record.locator('[data-sign=loading]').first().waitFor();
  await capture(record,'record','loading');
  await record.context().close();
  const list = await prepared(browser,url,'list','',f => {
    for (let n=f.plan.items.filter(i=>i.element.body.kind==='part').length;n<1000;n++)
      f.plan.items.push({agreement:'unagreed', element:{key:'part/musician-'+n,name:'奏者 🎵 '+n,text:'Keep the cue in view.',pictures:[],body:{kind:'part'}}});
  });
  await require('./part-list.cjs').chooseView(list, 'List');
  const parts = list.locator('.part-list tbody tr:has([data-outline=part])');
  await parts.last().scrollIntoViewIfNeeded();
  assert.equal(await parts.count(),1000);
  await capture(list,'list','thousand');
  await parts.last().getByRole('button').press('Enter');
  await list.locator('.path-heading').waitFor();
  await list.context().close();
};
cases.project = async (browser,url) => {
  const card = await visit(browser,url,'board','failing');
  if (!before) {
    const clear = await card.locator('.board-transfer').evaluate(el => {
      const a=el.getBoundingClientRect();
      return [...document.querySelectorAll('[data-board-key]')].every(item => {
        const r=item.getBoundingClientRect(); return a.left>=r.right || a.right<=r.left || a.top>=r.bottom || a.bottom<=r.top;
      });
    });
    assert(clear,'Drop refusal clears the cards around the rejected file');
  }
  await card.context().close();
  const blank = await visit(browser,url,'package-edit','empty');
  if (!before) {
    const draft = blank.locator('.package-editor');
    assert.equal(await draft.getByRole('button', {name:'Keep', exact:true}).count(),0);
  }
  await blank.context().close();
  const part = await visit(browser,url,'part','many');
  if (!before) {
    const heading=part.locator('section[data-tool=challenge] .section-toggle');
    assert.equal(await heading.getAttribute('aria-expanded'),'false');
    assert(Number(await heading.locator('.section-count').innerText()) > 0);
  }
  await part.context().close();
  const look = await visit(browser,url,'look','many');
  if (!before) assert.equal(await look.locator('.look-theme-column').count(),0);
  await look.context().close();
  const settings = await prepared(browser,url,'project-details','details');
  await settings.evaluate(() => __ws.open({kind:'settings',at:'projects'}));
  const toggle=settings.getByRole('switch',{name:/Keep the plan in Git/i});
  await toggle.focus();
  await capture(settings,'project-details','settings',async () => assert.equal(await toggle.getAttribute('aria-label'),'Keep the plan in Git'));
  await settings.context().close();
};
cases.result = async (browser,url) => {
  let thought;
  const setup = f => {
    thought = f.result.id;
    f.result.workdir.insertions = f.result.workdir.deletions = f.result.workdir.files = 1;
    const diff = f.records.diffs[f.result.id];
    diff.text = ['diff --git a/cues b/cues','--- a/cues','+++ b/cues','@@ -1 +1,3002 @@',' cue','---first','+++after',
      ...Array.from({length:3000},(_,i)=>'+cue '+i)].join('\n');
    return (name,args) => name === 'package.read_result' ? {...f.fixtureCall(name,args),picture:null} : undefined;
  };
  const detached = await prepared(browser,url,'package-return','package/timer',setup);
  await detached.getByRole('button',{name:'Result',exact:true}).click();
  const review = detached.getByRole('button',{name:before?'Review the build changes':'Review changes',exact:true});
  await review.focus();
  await capture(detached,'package-return','details');
  await detached.context().close();
  // The detached project opens Changes in the main workspace.
  const page = await prepared(browser,url,'result',null,setup);
  page.setDefaultTimeout(20000);
  await page.evaluate(id=>__ws.open({kind:'review',thought:id}),thought);
  await page.locator('.result-pane > header').getByRole('button',{name:'Changes',exact:true,pressed:true}).waitFor();
  // The Changes tab appears before the streamed diff. Find the notice in the
  // document without walking all 3,000 rendered rows for every review width.
  const cut=await page.waitForFunction(()=>document.querySelector('.code .cut'),null,{polling:50,timeout:0});
  const ending=await cut.evaluate(el=>{
    el.scrollIntoView({block:'end',behavior:'instant'});
    return el.textContent;
  });
  if (!before) assert.match(ending,/Showing 2,998 of 3,002 changed lines on /);
  await capture(page,'result','truncated',async () => {
    const visible=await page.evaluate(()=>{
      const end=document.querySelector('.code .cut');
      if (!end) return false;
      end.scrollIntoView({block:'end',behavior:'instant'});
      const notice=end.getBoundingClientRect(), pane=end.closest('.result-pane').getBoundingClientRect();
      return notice.height>0 && notice.bottom<=pane.bottom+1 && notice.top>=pane.top-1;
    });
    assert(visible,'The diff ending is visible within the review');
  });
  await page.locator('.result-pane > footer').getByRole('button',{name:'Discard',exact:true}).click();
  if (before) {
    await capture(page,'settle','single-counts');
    await page.getByRole('button',{name:/Cancel/}).press('Enter');
  } else {
    await page.getByRole('dialog').getByRole('button',{name:/Discard/}).waitFor();
    await capture(page,'settle','single-counts');
    await page.getByRole('dialog').getByRole('button',{name:/Cancel/}).click();
  }
  await page.context().close();
};
async function main() {
  const server = await serve(before ? path.join(work,'before-dist') : path.join(root,'ui/dist'));
  const failures = [];
  try {
    for (const engine of checkEngines()) {
      const browser = await engine.launch();
      try {
        for (const [name,run] of Object.entries(cases)) {
          if (process.env.REVIEW_CASE && !process.env.REVIEW_CASE.split(',').includes(name)) continue;
          try { await run(browser,server.url); console.log(engine.name(),name,'passed'); }
          catch (err) { failures.push(engine.name()+' '+name+' '+err.stack); console.error(failures.at(-1)); }
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
  if (failures.length) process.exitCode = 1;
}
main().catch(err => {console.error(err);process.exitCode=1;});
