// “The surface in the app’s own hand”: keep the previous build, its design board
// and the new build together. Both browser runs must have every full-size frame.
// Usage: node scripts/surface-compare.cjs [output/rebuild/surface]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.argv[2] || 'output/rebuild/surface');
const boards = path.resolve(__dirname, '../docs/rebuild-boards');

const screens = {
  '05-Renders': ['picture-audio', 'picture-before-and-after', 'picture-examples', 'picture-frames', 'picture-gif', 'picture-html',
    'picture-jpeg', 'picture-local', 'picture-pdf', 'picture-png', 'picture-shader', 'picture-sizes-and-themes', 'picture-states',
    'picture-svg', 'picture-text', 'picture-thumbnail', 'picture-video', 'picture-webp'],
  '06-Main': ['home', 'notch-needs'],
  '07-Project': ['project', 'settings-projects'],
  '08-Part': ['part-decisions', 'part-flow', 'part-looks', 'part-states'],
  '09-Look': ['look'],
  '10-Scratch': ['draw', 'picture-agreed', 'picture-points'],
  '11-Work': ['package', 'package-editor', 'part-packages'],
  '12-Back': ['result'],
  '14-True': ['registry', 'reconcile'],
  '15-Behave': ['settings-behaviour'],
  '16-Models': ['settings-models'],
};
const style = 'body{color-scheme:dark;background:#0a0a0b;color:#eee;font:14px system-ui;margin:2vw}a{color:inherit}section{margin:2em 0}h2{font-size:16px}.row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}img{width:100%;display:block}figcaption{margin:6px 0}figure{margin:0}';
for (const webkit of [false, true]) {
  const destination = webkit ? path.join(output, 'webkit') : output;
  fs.mkdirSync(destination, {recursive: true});
  const rows = [];
  for (const [board, names] of Object.entries(screens)) {
    const file = path.join(boards, board + '.png');
    assert.ok(fs.existsSync(file), file);
    for (const name of names) {
      for (const [stage, build] of [['before','baseline'], ['after','current']]) {
        const source = path.join(output, (webkit ? 'webkit-' : '') + build, name + '.png');
        const frame = fs.readFileSync(source);
        assert.deepEqual([frame.readUInt32BE(16), frame.readUInt32BE(20)], [1200, 760], source);
        fs.copyFileSync(source, path.join(destination, name + '-' + stage + '.png'));
      }
      const cards = [['Before', name + '-before.png'], [board, path.relative(destination, file)], ['After', name + '-after.png']];
      const figures = cards.map(([label, url]) => `<figure><a href="${url}"><img src="${url}" loading="lazy" alt="${name}, ${label}"></a><figcaption>${label}</figcaption></figure>`);
      rows.push(`<section id="${name}"><h2>${name}</h2><div class="row">${figures.join('')}</div></section>`);
    }
  }
  const engine = webkit ? 'WebKit' : 'Chromium';
  const other = webkit ? '<a href="../index.html">Chromium</a>' : '<a href="webkit/index.html">WebKit</a>';
  fs.writeFileSync(path.join(destination, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Tasktap surfaces in ${engine}</title><style>${style}</style><h1>Tasktap surfaces in ${engine}</h1><nav>${other}</nav>${rows.join('\n')}`);
  console.log(`${engine}: ${rows.length} before and after pairs at 1200 × 760`);
}
