// Arrange the pictures of scripts/entries-check.cjs (--pictures <dir>) by state, engine and width:
// node scripts/entries-sheets.cjs <dir> [output/board-order]. Each picture is cut to the part that shows its state (the
// .crop beside it) and fitted into its tile without enlarging it.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const source = process.argv[2];
if (!source) throw Error('Pass the picture directory from entries-check.cjs.');
const out = process.argv[3] || 'output/board-order';
fs.mkdirSync(out, { recursive: true });
const sheets = [
  ['Docked rows under their cards, the counted row and a free entry', 'rest', 560],
  ['A long pin selected: its detail opens in place over the rows beneath', 'long', 640],
  ['A file pin selected, and a picture pin that keeps its picture', 'file', 420],
  ['A free entry selected: the hairline to its part, its detail in place', 'free', 420],
  ['The part view: the selected note shows its detail under its sentence', 'part', 560],
];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'entries-sheets-'));
const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
const bg = '#121317', fg = '#e6e7eb', ink = '#0a0a0b';
const col = 600, pad = 14;
const font = process.env.TASKTAP_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
try {
  for (const [index, [title, state, cell]] of sheets.entries()) {
    const width = col * 3 + pad * 4, height = 70 + 2 * (cell + 38) + 8;
    const compose = ['-size', width + 'x' + height, 'xc:' + bg, '-font', font, '-fill', fg, '-pointsize', '22', '-annotate', '+14+30', title, '-pointsize', '15'];
    for (const [row, engine] of ['chromium', 'webkit'].entries()) {
      for (const [column, size] of [360, 720, 1180].entries()) {
        const x = pad + (col + pad) * column, y = 66 + row * (cell + 38);
        const input = path.join(source, engine + '-' + size + '-' + state + '.png');
        if (!fs.existsSync(input)) throw Error('Missing picture: ' + input);
        const bound = input.replace(/\.png$/, '.crop');
        const tile = path.join(work, state + '-' + engine + '-' + size + '.png');
        magick(input, ...(fs.existsSync(bound) ? ['-crop', fs.readFileSync(bound, 'utf8').trim(), '+repage'] : []),
          '-filter', 'Lanczos', '-resize', col + 'x' + cell + '>', '-background', ink, '-gravity', 'center', '-extent', col + 'x' + cell, tile);
        compose.push(tile, '-geometry', '+' + x + '+' + y, '-composite', '-annotate', '+' + x + '+' + (y - 8),
          (engine === 'webkit' ? 'WebKit' : 'Chromium') + '   ' + size + ' px');
      }
    }
    const dest = path.join(out, 'entries-sheet-' + (index + 1) + '.jpg');
    for (const q of [88, 80, 72, 64, 56]) {
      magick(...compose, '-strip', '-quality', String(q), dest);
      if (fs.statSync(dest).size < 400000) break;
    }
    if (fs.statSync(dest).size >= 400000) throw Error('Picture exceeds 400 kB: ' + dest);
    console.log(dest);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
