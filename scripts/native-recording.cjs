// Both sources belong to the disposable Review app. The default captures the
// window including AppKit chrome. --window-content captures its own WKWebView.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const run = require('node:util').promisify(require('node:child_process').execFile);
const { screens, sleep } = require('./app-driver.cjs');
const contentOnly = process.argv.includes('--window-content');

function captureSource(app) {
  if (contentOnly) return (file) => app.snapshot('workspace', file);
  const display = screens(app.pid);
  const win = display.windows.find((w) => w.width >= 1000 && w.height >= 650);
  assert.ok(!display.asleep && !display.locked && win, 'Review window on an awake display');
  return (file) => run('screencapture', ['-x', '-o', '-t', 'png', '-l', String(win.number), file]);
}
function recordWindow(capture, tmp, dest, name) {
  let stopping = false;
  const frames = [];
  const writing = (async () => {
    while (!stopping) {
      const file = String(frames.length).padStart(6, '0') + '.png',
        time = Date.now();
      await capture(path.join(tmp, file));
      frames.push({ file, time });
      await sleep(80);
    }
  })();
  writing.catch(() => {});
  return async (complete) => {
    stopping = true;
    await writing;
    if (!complete) return;
    const end = Date.now();
    assert.ok(frames.length);
    const list = frames.map(
      ({ file, time }, i) => `file '${file}'\nduration ${((frames[i + 1]?.time ?? end) - time) / 1000}`,
    );
    list.push("file '" + frames.at(-1).file + "'");
    const input = path.join(tmp, 'frames.txt'),
      movie = path.join(tmp, name + '.mov'),
      phone = path.join(tmp, name + '.mp4');
    fs.writeFileSync(input, list.join('\n') + '\n');
    const encode = (...args) => run('ffmpeg', ['-v', 'error', '-y', ...args]);
    await encode(
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      input,
      '-vf',
      "scale='min(1280,iw)':-2",
      '-fps_mode',
      'vfr',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      movie,
    );
    await encode('-i', movie, '-c', 'copy', '-movflags', '+faststart', phone);
    const seconds = name === 'first-run' ? 5 : 2;
    const rows = Math.max(1, Math.ceil((end - frames[0].time) / 1000 / seconds / 4));
    const sheet = name === 'first-run' ? 'first-run-contact.jpg' : 'contact-sheet.jpg';
    await encode(
      '-i',
      movie,
      '-vf',
      `fps=1/${seconds},scale=320:-2,tile=4x${rows}`,
      '-frames:v',
      '1',
      path.join(tmp, sheet),
    );
    for (const file of [movie, phone]) fs.copyFileSync(file, path.join(dest, path.basename(file)));
    fs.copyFileSync(path.join(tmp, sheet), path.join(dest, 'connection-check', sheet));
  };
}
module.exports = { captureSource, recordWindow, contentOnly };
