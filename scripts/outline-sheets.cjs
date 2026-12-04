// Arrange the photographs from outline-check.cjs: one sheet per state, Chromium and WebKit in rows, the three widths
// side by side at three quarters of their size. The window's title bar and the Composer below the page are cropped.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const source = process.argv[2];
if (!source) throw Error('Pass the picture directory from outline-check.cjs.');
const out = process.argv[3] || 'output/board-order';
fs.mkdirSync(out, { recursive: true });
const sheets = [
  ['The List with every part closed and the open points row above the parts', 'closed'],
  ['A part opened in place to its kinds in the part view order', 'part'],
  ['The open points of the project under their parts', 'points'],
  ['A selected point with its evidence and its keys', 'detail'],
  ['The board right after Show on board, the point’s part ringed', 'board'],
  ['The List after coming back, as it was left', 'back'],
];
const widths = [360, 720, 1180], scale = 0.75, top = 36, height = 664, pad = 14;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'align52-outline-sheets-'));
const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' });
const bg = '#121317', fg = '#e6e7eb';
const font = process.env.ALIGN52_SHEET_FONT || (process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : 'DejaVu-Sans');
try {
  for (const [index, [title, state]] of sheets.entries()) {
    const cells = widths.map((w) => Math.round(w * scale)), cell = Math.round(height * scale);
    const sheetWidth = cells.reduce((a, b) => a + b, 0) + pad * (widths.length + 1);
    const sheetHeight = 66 + 2 * (cell + 38) + 8;
    const compose = ['-size', sheetWidth + 'x' + sheetHeight, 'xc:' + bg, '-font', font, '-fill', fg,
      '-pointsize', '22', '-annotate', '+14+30', title, '-pointsize', '15'];
    for (const [row, engine] of ['chromium', 'webkit'].entries()) {
      let x = pad;
      for (const [column, width] of widths.entries()) {
        const y = 66 + row * (cell + 38);
        const input = path.join(source, engine + '-' + width + '-' + state + '.png');
        const tile = path.join(work, 'tile-' + row + '-' + width + '.png');
        magick(input, '-crop', width + 'x' + height + '+0+' + top, '+repage', '-filter', 'Lanczos', '-resize', cells[column] + 'x' + cell, tile);
        compose.push(tile, '-geometry', '+' + x + '+' + y, '-composite', '-annotate', '+' + x + '+' + (y - 8),
          (engine === 'webkit' ? 'WebKit' : 'Chromium') + '   ' + width + ' px');
        x += cells[column] + pad;
      }
    }
    const dest = path.join(out, 'outline-sheet-' + (index + 1) + '.jpg');
    for (const q of [86, 78, 70, 62, 54]) {
      magick(...compose, '-strip', '-quality', String(q), dest);
      if (fs.statSync(dest).size < 400000) break;
    }
    if (fs.statSync(dest).size >= 400000) throw Error('Picture exceeds 400 kB: ' + dest);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
