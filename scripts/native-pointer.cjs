// A real hand for the native checks (native-pointer.swift): pointer moves, presses, drags, scrolls and keys that reach
// the disposable Review window as the system's own events. `hand(app)` maps a page's client point to the screen
// through the window's frame (displays.swift), so a check can name an element and the pointer goes there.
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const { screens, sleep } = require('./app-driver.cjs');

function hand(app, label = 'workspace') {
  const binary = path.join(require('./test-folder.cjs').temporaryFolder(), 'native-pointer');
  execFileSync('swiftc', ['-O', '-o', binary, path.join(__dirname, 'native-pointer.swift')], { stdio: 'ignore' });
  const child = spawn(binary, [String(app.pid)], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  let buffer = '';
  child.stdout.on('data', (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) waiting.shift()?.(buffer.slice(0, i));
  });
  const send = (line) => new Promise((ok) => (waiting.push(ok), child.stdin.write(line + '\n')));
  /** The window's frame on the screen and the page's size in it: the page fills the window below its title bar. */
  const origin = async () => {
    const win = screens(app.pid).windows.filter((w) => w.width > 300 && w.height > 200).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!win) throw new Error('No Review window on the screen');
    const [w, h] = await app.ask(label, '[innerWidth, innerHeight]');
    return { x: win.x + (win.width - w) / 2, y: win.y + (win.height - h) };
  };
  let frame, pressed = false;
  const screen = async (x, y) => {
    if (!pressed || !frame) frame = await origin();
    return [Math.round(frame.x + x), Math.round(frame.y + y)];
  };
  const centre = async (selector) => {
    const r = await app.ask(label, `(()=>{const r=document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();return r&&[r.x+r.width/2,r.y+r.height/2]})()`);
    if (!r) throw new Error('Nothing on the page matches ' + selector);
    return r;
  };
  let here = null;
  return {
    /** Glides the pointer to a client point (or the centre of a selector) in a few steps, as a hand does. */
    async move(target, steps = 6) {
      const [x, y] = typeof target === 'string' ? await centre(target) : target;
      const [sx, sy] = await screen(x, y);
      const from = here ?? [sx - 40, sy];
      for (let i = 1; i <= steps; i++) {
        await send(`move ${from[0] + ((sx - from[0]) * i) / steps} ${from[1] + ((sy - from[1]) * i) / steps}`);
        await sleep(12);
      }
      here = [sx, sy];
    },
    async down() { pressed = true; await send(`down ${here[0]} ${here[1]}`); },
    async up() { pressed = false; await send(`up ${here[0]} ${here[1]}`); },
    async scroll(dy, dx = 0, flags = []) {
      await send('flags ' + flags.join(' '));
      await send(`scroll ${Math.round(dy)} ${Math.round(dx)}`);
      await send('flags');
    },
    async type(words) { await send('text ' + Buffer.from(words).toString('base64')); },
    async key(code, flags = []) {
      await send('flags ' + flags.join(' '));
      await send(`key ${code}`);
      await send('flags');
    },
    /** Takes the pointer off the window, to its left. */
    async away() {
      const o = await origin();
      await send(`move ${o.x - 60} ${o.y + 40}`);
      here = null;
    },
    close() { child.stdin.end(); child.kill(); },
  };
}
module.exports = { hand, sleep };
