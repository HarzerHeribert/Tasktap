// Photograph the built window and export the native status images for “Terminals first”.
const { temporaryFolder } = require('./test-folder.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { story } = require('./site-story.cjs');
const dist = path.join(root, 'ui/dist');
const out = path.join(root, 'site/app');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/** What the site's part of the app is made from: the app's pages and their dependencies, the stand-in for the host and
 *  the core with its records, the protocol, the fixtures and this recipe. One hash of every file's path and bytes, in
 *  order; tests left out. When it differs from the one in site/app/SOURCE, something here would make other pictures. */
const INPUTS = ['core/tests/fixtures/project-plan', 'scripts/project-surface-check.cjs', 'ui/src', 'ui/public', 'host/src/tray.rs', 'host/icons/tray', 'core/proto/samples', 'ui/workspace.html', 'ui/vite.config.ts', 'ui/package-lock.json', 'site/site.css', 'site/index.html',
  'site/site.js', 'scripts/render-site.cjs', 'scripts/site-story.cjs', 'scripts/craft-scenes.cjs', 'scripts/project-picture-check.cjs', 'scripts/surface-fixtures.cjs', 'scripts/motion-pages.cjs', 'scripts/instrument-fixtures.cjs', 'core/proto/protocol.ts', 'core/tests/fixtures/project-plan'];
function inputs(base = root) {
  // The files git keeps, so a stray local file counts for nothing, read as they are in the working tree.
  const files = execFileSync('git', ['-C', base, 'ls-files', '-z', '--', ...INPUTS], { encoding: 'utf8' }).split('\0').filter((f) => f && !/\.test\.ts$/.test(f));
  const hash = require('node:crypto').createHash('sha256');
  for (const rel of files.sort()) hash.update(rel + '\0').update(fs.readFileSync(path.join(base, rel))).update('\0');
  return hash.digest('hex');
}
/** The hash site/app/SOURCE says the pictures were made from. */
const stamped = (dir = out) => (/^inputs ([0-9a-f]{64})$/m.exec(fs.existsSync(path.join(dir, 'SOURCE')) ? fs.readFileSync(path.join(dir, 'SOURCE'), 'utf8') : '') || [])[1] || null;
function stamp() {
  const commit = execFileSync('git', ['-C', root, 'log', '-1', '--format=%h', '--', 'ui', 'scripts/motion-pages.cjs'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(out, 'SOURCE'), `Made by scripts/render-site.cjs from ui/ at ${commit}.\ninputs ${inputs()}\n`);
  console.log('stamp', stamped());
}

function embed() {
  fs.mkdirSync(out, {recursive:true});
  fs.copyFileSync(path.join(root, 'ui/src/tokens.css'), path.join(out, 'tokens.css'));
  const windowDir = path.join(out,'window');
  fs.mkdirSync(windowDir,{recursive:true});
  const files = fs.readdirSync(path.join(dist,'assets'));
  const assets = path.join(windowDir,'assets');
  fs.mkdirSync(assets,{recursive:true});
  for (const name of fs.readdirSync(assets)) if (!files.includes(name)) fs.unlinkSync(path.join(assets,name));
  for (const name of files) fs.copyFileSync(path.join(dist,'assets',name),path.join(assets,name));
  for (const name of ['aider.png','crush.png','pcm-worklet.js']) fs.copyFileSync(path.join(dist,name),path.join(windowDir,name));
  const waiting = story('ask');
  const rehearsal = require('./craft-scenes.cjs').fixture('normal','board');
  const project = waiting.ids.projects.cuegrid;
  waiting.projectPlan = {...rehearsal.plan,project_id:project};
  waiting.stages = {[project]:rehearsal.fixtureCall('plan.facts',{})};
  waiting.reads = rehearsal.records.reads;
  const setup = require('./motion-pages.cjs').embeddedWindow(waiting);
  fs.writeFileSync(path.join(windowDir,'fixture.js'), setup);
  const html = read('ui/dist/workspace.html').replace('<head>', '<head><meta name="robots" content="noindex"><script src="fixture.js"></script>');
  fs.writeFileSync(path.join(windowDir,'index.html'),html);
  const dir = path.join(out, 'shots');
  fs.mkdirSync(dir, {recursive:true});
  execFileSync('cargo', ['test', '--manifest-path', path.join(root, 'host/Cargo.toml'), 'tray::tests::render_status_pictures'],
    {env:{...process.env, TASKTAP_STATUS_PICTURES:dir}, stdio:'inherit'});
}

const NINE_41 = () => new Date(Date.UTC(2026, 10, 28, 9, 41, 30));
/** The same rehearsal project as the story, with its plan and agreed timer drawing. */
const WINDOWS = [['workspace', 1040, 700], ['workspace-720', 720, 540], ['workspace-390', 390, 580]];
const TRAFFIC = 'body::after{content:"";position:fixed;z-index:99;left:14px;top:13px;width:12px;height:12px;border-radius:50%;background:#ff5f57;box-shadow:20px 0 #febc2e,40px 0 #28c840;pointer-events:none}';

async function shots(only) {
  const { chromium } = require('playwright');
  const { serve, open } = require('./motion-pages.cjs');
  const dir = path.join(out, 'shots');
  fs.mkdirSync(dir, { recursive: true });
  const app = await serve(dist);
  const browser = await chromium.launch({ headless: true });
  const sizes = {};
  // Words and lines are kept exactly; the chrome, which has neither, as near as the eye can tell.
  const save = async (page, name, dpr, opts, soft = false) => {
    const png = path.join(dir, `${name}.png`), webp = path.join(dir, `${name}${dpr > 1 ? `@${dpr}x` : ''}.webp`);
    await page.screenshot({ path: png, ...opts });
    execFileSync('cwebp', ['-quiet', ...(soft ? ['-q', '86', '-sharp_yuv'] : ['-lossless', '-exact', '-q', '100']), '-m', '6', png, '-o', webp]);
    fs.rmSync(png);
    console.log(path.relative(root, webp), fs.statSync(webp).size);
  };
  try {
    // The site shows the working terminal and the destinations the real count opens.
    // Photograph the whole workspace so its tab and the screen edge stay distinct.
    for (const step of ['say','place','work','ask','result']) {
      for (const width of [480,328]) {
        const small = width === 328, name = 'window-'+step+(small ? '-s' : '');
        if (only && !only.includes(name) && !only.includes('story-'+step+(small ? '-s' : ''))) continue;
        for (const dpr of small ? [1,2,3] : [1,2]) {
          const records = story(step);
          const page = await open(browser,{label:'workspace', records, url:app.url, dpr,
            viewport:small ? {width:390,height:340} : {width:464,height:300},fixed:NINE_41()});
          const at = step === 'say' ? 'capture:new-task' : step === 'ask' ? 'terminal:'+records.ids.timer.terminal
            : step === 'result' ? 'report:'+records.ids.timer.thought : records.ids.timer.session;
          await page.evaluate(at => window.__fake.emit({do:'focus',at}), at);
          const visible = step === 'say' ? '#capture-input' : step === 'result' ? '.result-pane' : '.xterm';
          await page.locator(visible).first().waitFor();
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(700);
          if (page.errors.length) throw Error(page.errors.join('\n'));
          await save(page,name,dpr,{});
          await page.context().close();
        }
      }
    }
    for (const [name, w, h] of WINDOWS) {
      if (only && !only.includes(name)) continue;
      for (const dpr of [1, 2]) {
        const {records, id, fixtureCall} = require('./craft-scenes.cjs').fixture('many','board');
        const page = await open(browser, {label:'workspace', records, url:app.url, dpr,
          viewport:{width:w,height:h}, query:'?project='+id+'&tab=project', projectFixture:fixtureCall});
        await page.addStyleTag({content:TRAFFIC});
        await page.locator('[data-part="part/timer"] .face-art').waitFor();
        await page.evaluate(() => document.fonts.ready);
        const header = page.locator('.stage-head');
        await header.scrollIntoViewIfNeeded();
        if (w < 800) {
          // Pan the narrow board to the timer so the drawing stays at reading size.
          await page.locator('.project-board').evaluate(board => {
            const timer = board.querySelector('[data-part="part/timer"]').getBoundingClientRect();
            const view = board.getBoundingClientRect();
            const deltaX = timer.left + timer.width / 2 - (view.left + view.width * 0.58);
            board.dispatchEvent(new WheelEvent('wheel',{deltaX,deltaMode:WheelEvent.DOM_DELTA_PIXEL,cancelable:true}));
          });
          await page.waitForFunction(() => {
            const timer = document.querySelector('[data-part="part/timer"]').getBoundingClientRect();
            return timer.left >= 0 && timer.right <= innerWidth;
          });
        }
        for (const label of ['Vision','Plan','Build','Board','List','Record']) {
          const key = header.getByRole('button',{name:new RegExp('^'+label+'(?:$|\\b)')});
          await key.waitFor();
          const box = await key.boundingBox();
          if (box.x < 0 || box.x + box.width > w + 1 || box.y < 0) throw Error(name+' clips '+label);
        }
        await page.waitForTimeout(600);
        sizes[name] = [w, h];
        await save(page, name, dpr, {});
        if (page.errors.length) throw Error(page.errors.join('\n'));
        await page.context().close();
      }
    }
  } finally {
    await browser.close();
    await app.close();
  }
  // The sizes the site's markup gives each picture, so nothing shifts as they load.
  console.log('sizes', JSON.stringify(sizes));
}

async function main(args) {
  const at = args.indexOf('--only');
  const only = at >= 0 ? args.splice(at, 2)[1].split(',') : null;
  const all = !args.length;
  if (all || args.includes('embed')) embed();
  if (all || args.includes('shots')) await shots(only);
  if ((all || args.includes('shots')) && (!only || only.includes('guide'))) {
    const temp = temporaryFolder(path.join(require('node:os').tmpdir(), 'tasktap-guide-'));
    try {
      execFileSync(process.execPath, [path.join(__dirname,'project-picture-check.cjs'),'--pictures',temp,'--guide'], {stdio:'inherit'});
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  }
  if (all || args.includes('stamp')) stamp();
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => (console.error(e), process.exit(1)));
module.exports = { inputs, stamped, INPUTS };
