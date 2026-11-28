// “Package 30”. Lay frames of recordings side by side so a person can look at a motion without playing it:
//   node scripts/prism-film-frames.cjs out.jpg clip.webm[:from:to] ...   (seconds; eight frames per clip)
const { temporaryFolder } = require('./test-folder.cjs');
const { execFileSync } = require('node:child_process'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const [out, ...clips] = process.argv.slice(2),
  dir = temporaryFolder(path.join(os.tmpdir(), 'prism-frames-')),
  rows = [];
for (const [i, spec] of clips.entries()) {
  const [file, from, to] = spec.split(':');
  const length = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString()) || 2;
  const a = Number(from ?? 0),
    b = Number(to ?? length),
    row = path.join(dir, i + '.png');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(a), '-t', String(b - a), '-i', file, '-vf', `fps=${(8 / (b - a)).toFixed(3)},scale=${process.env.W || 360}:-1,tile=${process.env.TILE || '8x1'}:padding=4:color=0x400000`, '-frames:v', '1', row]);
  rows.push(row);
}
execFileSync('ffmpeg', ['-v', 'error', '-y', ...rows.flatMap((r) => ['-i', r]), '-filter_complex', rows.map((_, i) => `[${i}:v]`).join('') + `vstack=inputs=${rows.length}`, '-q:v', '3', out].filter((x) => rows.length > 1 || !/vstack/.test(x) && x !== '-filter_complex'));
fs.rmSync(dir, { recursive: true, force: true });
console.log(out);
