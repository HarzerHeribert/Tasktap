// Capture only this Review window. Its core, project, terminals and frames belong to app.tmp.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto');
const { execFile } = require('node:child_process'),
  run = require('node:util').promisify(execFile);
const assert = require('node:assert/strict');
const { launch, screens, root } = require('./app-driver.cjs');
const { story, setup, sleep } = require('./connection-story.cjs');
const dest = path.join(root, 'output/rebuild'),
  evidence = path.join(dest, 'connection-check');
const signed = process.argv.includes('--signed-in'),
  take = Number(process.argv.find((s) => /^--take=/.test(s))?.slice(7) ?? 1);
const text = 'Show on the board how the parts depend on each other';
function checksums(when) {
  const files = fs
    .readFileSync(path.join(dest, 'first-run-check/package-17-before.sha256'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => l.slice(65));
  const lines = files.map((name) => {
    const file = path.join(os.homedir(), name);
    return (
      (fs.existsSync(file)
        ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
        : 'missing') +
      ' ' +
      name
    );
  });
  fs.writeFileSync(path.join(evidence, 'take-' + take + '-' + when + '.sha256'), lines.join('\n') + '\n');
}
async function recording(window, tmp) {
  let stopping = false;
  const frames = [];
  const capture = (async () => {
    while (!stopping) {
      const file = String(frames.length).padStart(6, '0') + '.jpg',
        t = Date.now();
      await run('screencapture', ['-x', '-o', '-t', 'jpg', '-l', String(window), path.join(tmp, file)]);
      frames.push({ file, t });
      await sleep(50);
    }
  })();
  capture.catch(() => {});
  return async () => {
    stopping = true;
    await capture;
    assert.ok(frames.length);
    const input = path.join(tmp, 'frames.txt');
    fs.writeFileSync(
      input,
      frames
        .map(({ file, t }, i) => `file '${file}'\nduration ${((frames[i + 1]?.t ?? Date.now()) - t) / 1000}`)
        .join('\n') +
        "\nfile '" +
        frames.at(-1).file +
        "'\n",
    );
    const movie = path.join(dest, 'connections.mov'),
      phone = path.join(dest, 'connections.mp4');
    await run('ffmpeg', [
      '-v',
      'error',
      '-y',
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
    ]);
    await run('ffmpeg', ['-v', 'error', '-y', '-i', movie, '-c', 'copy', '-movflags', '+faststart', phone]);
    const rows = Math.max(1, Math.ceil(Math.round((frames.at(-1).t - frames[0].t) / 4000) / 4));
    await run('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      movie,
      '-vf',
      `fps=1/4,scale=320:-2,tile=4x${rows}`,
      '-frames:v',
      '1',
      path.join(evidence, 'contact-sheet.jpg'),
    ]);
  };
}
async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  fs.mkdirSync(path.join(dest, 'surface'), { recursive: true });
  const exe = path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');
  if (signed) checksums('before');
  const app = await launch({
    exe,
    width: 1280,
    height: 800,
    active: true,
    isolated: !signed,
    env: { DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' },
    prefs: {
      setup_hidden: true,
      agent: 'claude',
      agent_weights: ['light', 'standard', 'heavy'].map((weight) => ({
        agent: 'claude',
        model: 'claude-haiku-5-5',
        weight,
        effort: '',
      })),
    },
  });
  let stop,
    commands = [],
    joined = 0;
  const ask = (expr) => app.ask('workspace', expr, undefined, 6000),
    rpc = async (name, args) => {
      const offset = app.events.length;
      app.send('call ' + name + ' ' + JSON.stringify(args));
      for (let n = 0; n < 120; n++) {
        const e = app.events.slice(offset).find((e) => e.event === 'reply' && e.name === name);
        if (e) {
          if (e.outcome?.err || e.refused) throw Error(JSON.stringify(e));
          return e.outcome.ok;
        }
        await sleep(50);
      }
      throw Error('No host reply to ' + name);
    };
  const click = (sel) => ask('document.querySelector(' + JSON.stringify(sel) + ').click()');
  const until = async (expr) => assert.ok(await app.until('workspace', expr, 'true', 12), expr);
  try {
    app.send('show');
    await until('!!window.__ws && __ws.ui.ready');
    const display = screens(app.pid),
      win = display.windows.find((w) => w.width >= 1000 && w.height >= 650);
    assert.ok(!display.asleep && !display.locked && win, 'Review window on an awake display');
    const id = await ask('__ws.uuid7()');
    await rpc('project.add', { id, folder: app.project });
    await until('!!document.querySelector(\'[data-workspace="' + id + '"] .name\')');
    await click('[data-workspace="' + id + '"] .name');
    const read = await setup(rpc, id, click, until);
    if (process.argv.includes('--arrangements')) {
      await require('./connection-arrangements.cjs').nativeArrangements({ ask, rpc, id, read, until });
      return;
    }
    if (signed) await rpc('agents.detect', { agents: ['claude'], unchecked: false });
    stop = await recording(win.number, app.tmp);
    await sleep(900);
    await story({ ask, click, until, pace: 70 });
    console.log('Gestures 1–4 completed');
    if (signed) {
      await ask(
        `(()=>{const f=document.querySelector('.project-composer textarea');f.focus();f.value=${JSON.stringify(text)};f.dispatchEvent(new Event('input',{bubbles:true}));})()`,
      );
      await click('.project-composer button[type=submit]');
      let trusted = false,
        seenRun = false,
        lastTerminal = '',
        lastCount = 0,
        lastJoin = 0;
      const folder = fs.realpathSync(app.project);
      const end = Date.now() + 135000;
      for (;;) {
        const state = await ask(
          `({terminal:[...__ws.engines.keys()].map(id=>({id,text:__ws.text(id)?.slice(-2500)||''})),tasks:[...__ws.records.thoughts.values()].map(t=>t.status)})`,
        );
        const trust = state.terminal.find(
          (t) =>
            t.text.includes('Yes, I trust this folder') &&
            t.text.replace(/\s/g, '').includes(folder.replace(/\s/g, '')),
        );
        if (!trusted && trust) {
          await ask('__ws.engines.get(' + JSON.stringify(trust.id) + ').term.input("\\x1b[A",true)');
          await sleep(300);
          await ask('__ws.engines.get(' + JSON.stringify(trust.id) + ').term.input("\\r",true)');
          trusted = true;
          console.log('Trusted the disposable folder');
        }
        if (state.terminal.some((t) => t.text)) lastTerminal = state.terminal.map((t) => t.text).join('\n');
        const page = await read();
        joined = page.board.filter((i) => i.pin?.agent && i.pin.body.kind === 'line').length;
        if (state.terminal.length) {
          seenRun = true;
          await ask(
            `[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.trim()==='Project')?.click()`,
          );
        }
        if (joined !== lastCount) {
          lastJoin = Date.now();
          lastCount = joined;
        }
        if (
          (joined >= 3 && Date.now() - lastJoin > 8000) ||
          (seenRun && state.tasks.includes('done')) ||
          Date.now() > end ||
          /invalid model|out of extra usage|not logged in/i.test(lastTerminal)
        )
          break;
        await sleep(600);
      }
      const dir = path.join(os.homedir(), '.claude/projects', folder.replace(/[^a-zA-Z0-9]/g, '-'));
      if (fs.existsSync(dir))
        for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl'))) {
          for (const l of fs.readFileSync(path.join(dir, name), 'utf8').trim().split('\n')) {
            const msg = JSON.parse(l);
            for (const c of Array.isArray(msg.message?.content) ? msg.message.content : [])
              if (c.type === 'tool_use' && c.name === 'Bash') commands.push(c.input.command);
          }
        }
      console.log(
        'Agent connections',
        joined,
        'Commands',
        JSON.stringify(commands),
        'Terminal tail',
        lastTerminal.slice(-450),
      );
      fs.writeFileSync(
        path.join(evidence, 'agent-take-' + take + '.json'),
        JSON.stringify({ model: 'claude-haiku-5-5', task: text, trusted, joined, commands }, null, 2) + '\n',
      );
    }
    await click('.board-fit');
    await sleep(1400);
    const screenshot = path.join(app.tmp, 'native.png');
    await run('screencapture', ['-x', '-o', '-l', String(win.number), screenshot]);
    await run('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      screenshot,
      '-vf',
      'scale=1200:760:force_original_aspect_ratio=decrease,pad=1200:760:(ow-iw)/2:(oh-ih)/2',
      path.join(dest, 'surface/native-connections.png'),
    ]);
  } finally {
    try {
      if (stop) await stop();
    } finally {
      await app.quit();
      if (signed) checksums('after');
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
