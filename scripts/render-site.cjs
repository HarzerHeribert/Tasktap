// Freeze the demo window, photograph its landing-page planes and refresh the guide.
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
const INPUTS = [
  'ui/src', 'ui/public', 'ui/workspace.html', 'ui/vite.config.ts', 'ui/package-lock.json',
  'core/proto/samples', 'core/proto/protocol.ts', 'core/tests/fixtures/project-plan', 'package-lock.json',
  'scripts/render-site.cjs', 'scripts/landing-pictures.cjs', 'scripts/site-story.cjs', 'scripts/craft-scenes.cjs',
  'scripts/flat-check.cjs', 'scripts/project-surface-check.cjs', 'scripts/project-picture-check.cjs',
  'scripts/surface-fixtures.cjs', 'scripts/motion-pages.cjs', 'scripts/instrument-fixtures.cjs', 'scripts/fixtures/media',
];
function inputs(base = root) {
  // The files git keeps, so a stray local file counts for nothing, read as they are in the working tree.
  const files = execFileSync('git', ['-C', base, 'ls-files', '-z', '--', ...INPUTS], { encoding: 'utf8' }).split('\0').filter((f) => f && !/\.test\.ts$/.test(f));
  const hash = require('node:crypto').createHash('sha256');
  for (const rel of files.sort()) hash.update(rel + '\0').update(fs.readFileSync(path.join(base, rel))).update('\0');
  return hash.digest('hex');
}
// Check the published bytes too. An edit to the frozen demo, a missing image or a moved crop needs a new photograph.
function outputs() {
  const hash = require('node:crypto').createHash('sha256');
  function add(relative) {
    const file = path.join(root, relative);
    if (fs.statSync(file).isDirectory()) {
      for (const child of fs.readdirSync(file).filter(n => n !== '.DS_Store').sort()) add(relative + '/' + child);
    } else hash.update(relative + '\0').update(fs.readFileSync(file)).update('\0');
  }
  for (const rel of ['site/app/window', 'site/app/tokens.css', 'site/app/planes', 'site/assets/product']) add(rel);
  const slot = read('site/index.html').match(/<!-- Photographed planes -->[\s\S]*?<!-- End photographed planes -->/);
  return hash.update(slot?.[0] || '').digest('hex');
}
function fresh() {
  return read('site/app/SOURCE').includes('\ninputs ' + inputs() + '\noutputs ' + outputs() + '\n');
}
function stamp() {
  const commit = execFileSync('git', ['-C', root, 'log', '-1', '--format=%h', '--', 'ui', 'scripts/motion-pages.cjs'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(out, 'SOURCE'), `Made by scripts/render-site.cjs from ui/ at ${commit}.\ninputs ${inputs()}\noutputs ${outputs()}\n`);
  console.log('Stamped the window and photographs.');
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
  waiting.projectPlan = {...rehearsal.plan,project_id:project,canvases:canvasesOf(rehearsal.plan)};
  waiting.stages = {[project]:rehearsal.fixtureCall('plan.facts',{})};
  waiting.reads = rehearsal.records.reads;
  const setup = require('./motion-pages.cjs').embeddedWindow(waiting);
  fs.writeFileSync(path.join(windowDir,'fixture.js'), setup);
  const html = read('ui/dist/workspace.html').replace('<head>', '<head><meta name="robots" content="noindex"><script src="fixture.js"></script>');
  fs.writeFileSync(path.join(windowDir,'index.html'),html);
}

/** Each part's canvas as the service's page carries it (docs/build/same-page.md): the part's steps as its one flow
 *  board, then each picture of the part as a mock, in the default groups Flow and Mocks. */
function canvasesOf(plan) {
  const parts = plan.items.map((i) => i.element).filter((e) => e.body.kind === 'part');
  return parts.flatMap((part) => {
    const steps = plan.items.map((i) => i.element).filter((e) => e.body.kind === 'step' && e.body.part === part.key);
    const slug = part.key.replace(/^part\//, '');
    const boards = [
      ...(steps.length ? [{ key: 'flow/' + slug, kind: 'flow', name: 'Flow', group: 'Flow', drawing: {
        nodes: steps.map((s) => ({ key: s.key, name: s.name, says: s.text, role: 'entry' })),
        edges: steps.slice(1).map((s, i) => ({ from: steps[i].key, to: s.key, kind: 'next', says: '' })) } }] : []),
      ...part.pictures.map((p) => ({ key: 'picture/' + p.file, kind: 'mock', name: p.sentence, group: 'Mocks' })),
    ];
    return boards.length ? [{ part: part.key, groups: [...new Set(boards.map((b) => b.group))], boards }] : [];
  });
}

async function main(args) {
  if (args.some(arg => !['embed', 'shots', 'guide'].includes(arg))) throw new Error('Expected embed, shots or guide');
  const all = !args.length;
  if (all || args.includes('embed')) embed();
  if (all || args.includes('shots')) await require('./landing-pictures.cjs').landingPictures();
  if (all || args.includes('guide')) {
    const temp = temporaryFolder(path.join(require('node:os').tmpdir(), 'tasktap-guide-'));
    try {
      execFileSync(process.execPath, [path.join(__dirname,'project-picture-check.cjs'),'--pictures',temp,'--guide'], {stdio:'inherit'});
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  }
  if (all) stamp();
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => (console.error(e), process.exit(1)));
module.exports = { fresh };
