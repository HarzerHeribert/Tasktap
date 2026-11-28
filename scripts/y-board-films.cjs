// The owner's first try of the board (y-board, 2026-11-28), filmed. In WebKit against a disposable core and project
// (the real `tasktap project` command reads the result back), and in the native debug window with the system's own
// pointer events (native-pointer.swift): the hover along the tool rail, the zoom control appearing and leaving, each
// shape drawn with the drawing bar and read back with `tasktap project read`, picking and adding a colour, and the
// Composer at rest, after its "/" key and with words. Films go to output/rebuild/motion/y-board-*.webm and frames
// taken out of each film to output/rebuild/y-board-frames/ (to look at, not committed).
// usage: node scripts/y-board-films.cjs [--webkit-only | --native-only | --join]
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { webkit } = require('playwright');
const { planService } = require('./project-surface-check.cjs');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const root = path.resolve(__dirname, '..');
const motion = path.join(root, 'output/rebuild/motion');
const joined = process.argv.includes('--join');
const series = joined ? 'y-join' : 'y-board';
const frames = path.join(root, 'output/rebuild', series + '-frames');
const size = { width: 1280, height: 760 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(motion, { recursive: true });
fs.mkdirSync(frames, { recursive: true });

/** Take a still every half second for the film's contact sheet. */
function split(film) {
  const name = path.basename(film, '.webm');
  const dir = path.join(frames, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', film, '-vf', 'fps=2,scale=640:-2', path.join(dir, '%03d.jpg')]);
  return dir;
}

/** The plan as the board shows it: a purpose and two parts, so shapes and connections have neighbours. */
async function project(core, id, folder) {
  await core.rpc('project.add', { id, folder });
  for (const [key, name, text] of [
    ['purpose', 'Purpose', 'Sign in once and land on the home screen.'],
    ['part/sign-in', 'Sign in', 'Ask for the account and remember it.'],
    ['part/home', 'Home screen', 'Show what changed since the last visit.'],
  ]) {
    const { rev } = await core.rpc('plan.read', { project_id: id });
    await core.rpc('plan.change', { project_id: id, if_rev: rev, edit: { kind: 'write', after: null, element: { key, name, text, pictures: [], body: { kind: key === 'purpose' ? 'purpose' : 'part' } } } });
  }
}

async function webkitFilms() {
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'tasktap-y-board-'));
  const folder = path.join(tmp, 'Sign in');
  fs.mkdirSync(folder);
  const core = await planService(tmp);
  const server = await serve(path.join(root, 'ui/dist'));
  const browser = await webkit.launch();
  const records = scene('busy'),
    id = records.ids.projects.cuegrid;
  Object.assign(records.projects.find((p) => p.id === id), { name: 'Sign in', folder });
  const cli = (...args) => execFileSync(core.exe, ['project', ...args], { cwd: folder, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: path.join(tmp, 'home') } });
  const film = async (name, act) => {
    const rpc = await core.connect();
    const page = await open(browser, { label: 'workspace', records, url: server.url, dpr: 1, viewport: size, query: '?project=' + id + '&tab=project', projectFixture: (n, a) => rpc(n, a), video: { dir: tmp, size } });
    page.setDefaultTimeout(8000);
    await page.waitForFunction(() => window.__ws?.ui.ready);
    await page.locator('[data-board-key="part/home"]').waitFor();
    await page.waitForTimeout(500);
    try {
      await act(page);
    } finally {
      const video = page.video();
      await page.context().close();
      const file = path.join(motion, 'y-board-' + name + '-webkit.webm');
      await video.saveAs(file);
      await video.delete();
      console.log('filmed', path.relative(root, file), '->', path.relative(root, split(file)));
    }
  };
  try {
    await project(core, id, folder);
    const port = async (page) => page.locator('.project-board').boundingBox();
    await film('rail', async (page) => {
      for (const key of await page.locator('.tool-tray button').all()) {
        await key.hover();
        await page.waitForTimeout(650);
      }
      await page.mouse.move(size.width - 40, size.height / 2, { steps: 8 });
      await page.waitForTimeout(600);
    });
    await film('zoom', async (page) => {
      const b = await port(page);
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (const dy of [30, 30, -20, -20, -20]) {
        await page.keyboard.down('Meta');
        await page.mouse.wheel(0, dy);
        await page.keyboard.up('Meta');
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(2200);
      for (let i = 0; i < 8; i++) (await page.mouse.wheel(18, 6), await page.waitForTimeout(40));
      await page.waitForTimeout(300);
      const fit = await page.locator('.board-zoom .board-fit').boundingBox();
      await page.mouse.move(fit.x + fit.width / 2, fit.y + fit.height / 2, { steps: 10 });
      await page.waitForTimeout(1600);
      const bar = await page.locator('.board-zoom .zoom-bar').boundingBox();
      await page.mouse.move(bar.x + bar.width * 0.6, bar.y + bar.height / 2, { steps: 6 });
      await page.mouse.down();
      await page.mouse.move(bar.x + bar.width * 0.3, bar.y + bar.height / 2, { steps: 10 });
      await page.mouse.up();
      await page.mouse.move(b.x + 80, b.y + 80, { steps: 10 });
      await page.locator('.project-board').focus();
      await page.waitForTimeout(2000);
      await page.keyboard.press('f');
      await page.waitForTimeout(800);
    });
    await film('shapes', async (page) => {
      const b = await port(page);
      const at = (fx, fy) => ({ x: b.x + b.width * fx, y: b.y + b.height * fy });
      const pick = async (name) => (await page.locator('.board-ink-tools [aria-label="' + name + '"]').click(), await page.waitForTimeout(250));
      const drag = async (a, z, shift = false) => {
        await page.mouse.move(a.x, a.y, { steps: 4 });
        if (shift) await page.keyboard.down('Shift');
        await page.mouse.down();
        await page.mouse.move(z.x, z.y, { steps: 14 });
        await page.mouse.up();
        if (shift) await page.keyboard.up('Shift');
        await page.waitForTimeout(400);
      };
      // The cards move up out of the way: the decision is drawn on empty board under them.
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      for (let i = 0; i < 10; i++) (await page.mouse.wheel(0, 40), await page.waitForTimeout(30));
      await page.waitForTimeout(1900);
      await page.locator('.project-board').focus();
      await page.keyboard.press('p');
      await page.waitForTimeout(300);
      await pick('Diamond');
      await drag(at(0.12, 0.62), at(0.27, 0.86));
      await page.keyboard.type('Signed in?', { delay: 40 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      await pick('Box');
      await drag(at(0.42, 0.68), at(0.56, 0.82));
      await page.keyboard.type('Home', { delay: 40 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      await pick('Ellipse');
      await drag(at(0.42, 0.88), at(0.54, 0.98));
      await page.keyboard.type('Guest', { delay: 40 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      // A free arrow from the diamond to the box: drawn between two things it becomes a connection.
      await pick('Arrow');
      await drag(at(0.25, 0.74), at(0.43, 0.75));
      await pick('Straight line');
      await drag(at(0.66, 0.62), at(0.82, 0.62), true);
      await pick('Arrow');
      await drag(at(0.66, 0.72), at(0.82, 0.84));
      await pick('Text');
      await page.mouse.click(at(0.66, 0.92).x, at(0.66, 0.92).y);
      await page.keyboard.type('Leaves after sign out', { delay: 30 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      await pick('Bold line');
      await pick('Free line');
      await drag(at(0.86, 0.6), at(0.95, 0.9));
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
      // Select the box, recolour it and drag its corner.
      await page.locator('.board-thing.shape-box .board-card').click();
      await page.waitForTimeout(400);
      await page.locator('.selection-keys button.ink').nth(2).click();
      await page.waitForTimeout(400);
      const grip = await page.locator('.board-thing.shape-box .shape-grip[data-grip=se]').boundingBox();
      await drag({ x: grip.x + 5, y: grip.y + 5 }, { x: grip.x + 45, y: grip.y + 22 });
      await page.waitForTimeout(900);
    });
    const read = cli('read');
    fs.writeFileSync(path.join(frames, 'y-board-shapes-read.txt'), read);
    console.log(read.split('\n').filter((l) => /diamond|box|ellipse|arrow|line|words/.test(l)).join('\n'));
    assert.match(read, /a diamond "Signed in\?" with an arrow to the box "Home"/, 'tasktap project read tells the diamond and its arrow');
    await film('colour', async (page) => {
      const b = await port(page);
      await page.locator('.project-board').focus();
      await page.keyboard.press('p');
      await page.waitForTimeout(400);
      for (const n of ['Draw in green', 'Draw in pink', 'Draw in blue']) (await page.locator('.board-ink-tools [aria-label="' + n + '"]').click(), await page.waitForTimeout(350));
      await page.locator('.board-ink-tools [aria-label="Add colour"]').click();
      await page.waitForTimeout(400);
      const hue = await page.locator('.colour-field .hue').boundingBox();
      await page.mouse.move(hue.x + hue.width * 0.55, hue.y + hue.height / 2);
      await page.mouse.down();
      await page.mouse.move(hue.x + hue.width * 0.1, hue.y + hue.height / 2, { steps: 18 });
      await page.mouse.up();
      await page.waitForTimeout(400);
      await page.locator('.colour-field button', { hasText: 'Add colour' }).click();
      await page.waitForTimeout(400);
      await page.locator('.board-ink-tools [aria-label="Box"]').click();
      await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.66);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * 0.86, b.y + b.height * 0.8, { steps: 12 });
      await page.mouse.up();
      await page.keyboard.type('Settings', { delay: 40 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
    });
    await film('composer', async (page) => {
      await page.waitForTimeout(800);
      const b = await port(page);
      await page.mouse.click(b.x + b.width - 20, b.y + 20);
      await page.waitForTimeout(500);
      await page.keyboard.press('/');
      await page.waitForTimeout(900);
      await page.keyboard.type('Remember the last account on this Mac', { delay: 45 });
      await page.waitForTimeout(1200);
    });
    // A move the core refuses (its board folder read-only for the moment): the card goes back and says why.
    await film('refusal', async (page) => {
      const boardDir = path.join(folder, '.tasktap/project/board');
      const card = await page.locator('[data-board-key="part/home"] .board-card').boundingBox();
      const drag = async () => {
        await page.mouse.move(card.x + 40, card.y + 20, { steps: 6 });
        await page.mouse.down();
        await page.mouse.move(card.x + 160, card.y + 90, { steps: 16 });
        await page.mouse.up();
      };
      fs.chmodSync(boardDir, 0o555);
      try {
        await drag();
        await page.locator('.board-refusal').waitFor();
        await page.waitForTimeout(1800);
      } finally {
        fs.chmodSync(boardDir, 0o755);
      }
      await drag();
      await page.locator('.board-refusal').waitFor({ state: 'detached' });
      await page.waitForTimeout(1200);
    });
  } finally {
    await browser.close();
    await server.close();
    await core.close();
  }
}

/** The native debug window, a real hand: the same scenes, filmed from the window itself. */
async function nativeFilms() {
  const { launch, DEBUG, screens } = require('./app-driver.cjs');
  const { hand } = require('./native-pointer.cjs');
  const { railHover } = require('./native-rail-hover.cjs');
  const joinScenes = joined && require('./y-join-scenes.cjs');
  const app = await launch({ exe: DEBUG, isolated: true, fixture: true, ...(joined ? joinScenes.fixture : {}), width: 1280, height: 800, display: Number(process.env.DISPLAY_HZ || 0), active: true, front: true, prefs: { setup_hidden: true, ...(joined ? joinScenes.prefs : {}) } });
  const ask = (e) => app.ask('workspace', e, undefined, 8000);
  const until = async (e, s, label) => assert.ok(await app.until('workspace', e, 'true', s), label);
  const h = hand(app);
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'tasktap-y-board-native-'));
  // Keep the elapsed time of each capture. A slow screenshot must not make a
  // real drag or the time a hint stays on screen play back faster.
  const run = require('node:util').promisify(require('node:child_process').execFile);
  let discard;
  const record = (name) => {
    const win = screens(app.pid).windows.filter(w => w.width > 600).sort((a,b) => b.width-a.width)[0];
    const dir = temporaryFolder(path.join(tmp,name+'-'));
    const takes = [];
    let recording = true;
    const capture = (async () => {
      while (recording) {
        const file = String(takes.length).padStart(5,'0')+'.jpg';
        takes.push({file,time:Date.now()});
        // The motion film follows the workspace bounds. Separate native photos
        // include attached system windows when examining the agent chevron.
        await run('screencapture',['-x','-o',...(joined ? ['-a'] : []),'-t','jpg','-l',String(win.number),path.join(dir,file)]);
        await sleep(40);
      }
    })();
    capture.catch(() => {});
    discard = async () => { recording = false; await capture; };
    return async () => {
      await discard();
      discard = undefined;
      const after = Date.now();
      const list = takes.map(({file,time},i) =>
        `file '${file}'\nduration ${((takes[i+1]?.time ?? after)-time)/1000}`);
      list.push("file '"+takes.at(-1).file+"'");
      fs.writeFileSync(path.join(dir,'frames.txt'),list.join('\n')+'\n');
      const film = series+'-'+name+'-native.webm';
      await run('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',path.join(dir,'frames.txt'),
        '-vf',"scale='min(1280,iw)':-2",'-fps_mode','vfr','-c:v','libvpx-vp9','-b:v','0','-crf','38','-deadline','realtime',path.join(dir,film)]);
      const file = path.join(motion,film);
      fs.copyFileSync(path.join(dir,film),file);
      console.log('filmed',path.relative(root,file),'->',path.relative(root,split(file)));
    };
  };
  try {
    app.send('show');
    await until('!!window.__ws && __ws.ui.ready', 10, 'Review window');
    const pid = await ask('__ws.uuid7()');
    const rpc = (n, a) => ask('__ws.call(' + JSON.stringify(n) + ',' + JSON.stringify(a) + ')');
    await rpc('project.add', { id: pid, folder: app.project });
    const page = await rpc('plan.read', { project_id: pid });
    await rpc('plan.draft', { project_id: pid, if_rev: page.rev, draft: { purpose: 'Sign in once and land on the home screen.', parts: [
      { name: joined ? 'Core' : 'Sign in', text: 'Ask for the account and remember it.', folders: [] }, { name: 'Home screen', text: 'Show what changed.', folders: [] } ] } });
    await until('!!document.querySelector(\'[data-workspace="' + pid + '"] .name\')', 8, 'Open project');
    await ask('document.querySelector(\'[data-workspace="' + pid + '"] .name\').click()');
    await until('!!document.querySelector(".project-draft > .key")', 8, 'Draft');
    await ask('document.querySelector(".project-draft > .key").click()');
    await until('document.querySelectorAll("[data-part]").length===2', 8, 'Board');
    await sleep(800);
    const context = {app, ask, until, h, frames, record, project: pid};
    if (joined && process.argv.includes('--composer-only')) { await joinScenes.composer(context); return; }
    const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
    if (joined && (!only || only === 'moves')) await joinScenes.moves(context);
    if (only === 'moves') return;
    let stop;
    if (!only || only === 'rail') {
      stop = record('rail');
      const hovered = await railHover(app, h);
      await stop();
      console.log('native rail', JSON.stringify(hovered));
    }
    if (only === 'rail') return;
    if (!only || only === 'zoom') {
      stop = record('zoom');
      await h.move('.project-board');
      for (const dy of [-6, -6, -6, 6, 6]) (await h.scroll(dy, 0, ['cmd']), await sleep(120));
      await until('!!document.querySelector(".board-zoom[data-shown]")', 3, 'A real Command-scroll shows the zoom control');
      await sleep(2400);
      await until('!document.querySelector(".board-zoom[data-shown]")', 3, 'The zoom control leaves after the gesture');
      for (let i = 0; i < 6; i++) (await h.scroll(-12, -20), await sleep(40));
      await until('!!document.querySelector(".board-zoom[data-shown]")', 3, 'A real two-finger pan shows the zoom control');
      await h.move('.board-zoom .board-fit');
      await sleep(2200);
      await until('!!document.querySelector(".board-zoom[data-shown]")', 2, 'The pointer on the control keeps it');
      await h.down(); await h.up();
      await h.move('.project-board');
      await sleep(2400);
      await stop();
    }
    if (only === 'zoom') return;
    stop = record('shapes');
    // A real two-finger scroll moves the cards up, so the decision is drawn on empty board.
    await h.move('.project-board');
    for (let i = 0; i < 12; i++) (await h.scroll(-30, 0), await sleep(30));
    await sleep(1900);
    await ask("(document.querySelector('.project-board').focus(), document.querySelector('.tool-tray [data-tool=pen]').click(), true)");
    await until('!!document.querySelector(".board-ink-tools .drawing-bar")', 3, 'Pen shows the drawing bar');
    const board = await ask("(()=>{const r=document.querySelector('.project-board').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()");
    const at = (fx, fy) => [board[0] + board[2] * fx, board[1] + board[3] * fy];
    const draw = async (name, a, z, words) => {
      await h.move('.board-ink-tools [aria-label="' + name + '"]');
      await h.down(); await h.up();
      await sleep(250);
      await h.move(a);
      await h.down();
      await h.move(z, 14);
      await h.up();
      await sleep(500);
      if (joined && words) {
        await h.type(words);
        await h.key(36);
        await sleep(500);
      } else if (words) {
        // The words go in as typed text would (the field's input), then Return keeps them.
        await ask(`(()=>{const f=document.querySelector('.shape-writing');f.value=${JSON.stringify(words)};f.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
        await sleep(300);
        await ask(`(document.querySelector('.shape-writing').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})),true)`);
        await sleep(500);
      }
    };
    await draw('Diamond', at(0.12, 0.62), at(0.27, 0.86), 'Signed in?');
    await draw('Box', at(0.42, 0.68), at(0.56, 0.82), 'Home');
    await draw('Ellipse', at(0.42, 0.88), at(0.54, 0.98), 'Guest');
    await draw('Arrow', at(0.25, 0.74), at(0.43, 0.75));
    await draw('Straight line', at(0.66, 0.62), at(0.82, 0.66));
    await draw('Arrow', at(0.66, 0.72), at(0.82, 0.84));
    await draw('Free line', at(0.86, 0.6), at(0.95, 0.9));
    await ask("(document.querySelector('.board-ink-tools .bar-done').click(), true)");
    await sleep(1000);
    await stop();
    const read = execFileSync(path.join(root, 'host/binaries/fixtures/tasktap'), ['project', 'read'], { cwd: app.project, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: path.join(path.dirname(app.project), 'home') } });
    fs.writeFileSync(path.join(frames, series + '-shapes-read-native.txt'), read);
    assert.match(read, /a diamond "Signed in\?" with an arrow to the box "Home"/, 'the native board\'s shapes read back in words');
    if (joined) {
      // Read the words in the same project through its shell, on camera.
      fs.symlinkSync(path.join(root,'host/binaries/fixtures/tasktap'),path.join(app.tmp,'agents/tasktap'));
      const end = record('read');
      await ask("(__ws.command('new-terminal'),true)");
      await until("!!__ws.engines.get(__ws.current()?.id)?.attached",5,'Project terminal');
      await ask("__ws.type('tasktap project read | grep -i diamond')");
      assert.ok(await app.until('workspace',"__ws.text().includes('Signed in?')",'true',10),'Shell read: '+await ask('__ws.text()'));
      await app.snapshot('workspace',path.join(frames,'cli-read.png'));
      await sleep(1000); await end();
      if (only === 'drawing') return;
      await ask("document.querySelector('.tab[data-id=project]')?.click()");
      if (!await ask("!!document.querySelector('.project-board')")) {
        await ask('document.querySelector(\'[data-workspace="' + pid + '"] .name\').click()');
      }
      await until("!!document.querySelector('.project-board')",5,'Return to the board');
      await joinScenes.composer(context);
      return;
    }
    stop = record('composer');
    await h.move('.project-composer .cap');
    await sleep(800);
    const cap = await ask("(()=>{const r=document.querySelector('.project-composer .task-actions').getBoundingClientRect();return [r.x-10,r.y+r.height/2]})()");
    await h.move(cap);
    await h.down(); await h.up();
    await until("document.activeElement?.id==='capture-input'", 2, 'A real press inside the Composer puts the caret in');
    await ask(`(()=>{const f=document.activeElement;f.value='Remember the last account on this Mac';f.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
    await sleep(1200);
    await stop();
  } finally {
    await discard?.();
    h.close();
    await app.quit();
  }
}

(async () => {
  if (!joined && !process.argv.includes('--native-only')) await webkitFilms();
  if (!process.argv.includes('--webkit-only')) await nativeFilms();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
