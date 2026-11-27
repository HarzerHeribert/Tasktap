// Capture only this Review window. Its core, project, terminals and frames belong to app.tmp.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { execFile } = require('node:child_process'),
  run = require('node:util').promisify(execFile);
const assert = require('node:assert/strict');
const { launch, root, DEBUG } = require('./app-driver.cjs');
const { story, setup, sleep } = require('./connection-story.cjs');
const dest = path.join(root, 'output/rebuild'),
  evidence = path.join(dest, 'connection-check');
const measureOnly = process.argv.includes('--measure-only');
const arrangements = process.argv.includes('--arrangements');
const signed = process.argv.includes('--signed-in'),
  take = Number(process.argv.find((s) => /^--take=/.test(s))?.slice(7) ?? 1);
const text = 'Show on the board how the parts depend on each other';
const checksums = (when) =>
  require('./agent-checksums.cjs')(path.join(evidence, 'take-' + take + '-' + when + '.sha256'));
const { captureSource, recordWindow, contentOnly } = require('./native-recording.cjs');
async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  fs.mkdirSync(path.join(dest, 'surface'), { recursive: true });
  const fixture = !signed && process.argv.includes('--debug');
  const exe = fixture ? DEBUG : path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');
  if (signed) checksums('before');
  const app = await launch({
    exe, fixture,
    width: 1280,
    height: 800,
    active: !arrangements && !measureOnly && !contentOnly,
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
  let complete = false,
    stop,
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
    if (contentOnly) {
      app.send('resize workspace 1280 800');
      await until('innerWidth===1280 && innerHeight===800');
    }
    const id = await ask('__ws.uuid7()');
    await rpc('project.add', { id, folder: app.project });
    await until('!!document.querySelector(\'[data-workspace="' + id + '"] .name\')');
    await click('[data-workspace="' + id + '"] .name');
    const read = await setup(rpc, id, click, until);
    if (arrangements) {
      const stage = process.argv.includes('--before') ? 'before' : 'after';
      await require('./connection-arrangements.cjs').nativeArrangements({
        ask,
        rpc,
        id,
        read,
        until,
        stage,
        save: (rows) =>
          fs.writeFileSync(
            path.join(evidence, 'routes-native-' + stage + '.json'),
            JSON.stringify(rows, null, 2) + '\n',
          ),
      });
      return;
    }
    if (signed) await rpc('agents.detect', { agents: ['claude'], unchecked: false });
    const capture = measureOnly ? undefined : captureSource(app);
    if (capture) stop = recordWindow(capture, app.tmp, dest, 'connections');
    await sleep(900);
    await story({ ask, click, until, pace: 70 });
    console.log('Gestures 1–4 completed');
    const measureBoard = async () => {
      const lines = (await read()).board
        .filter((i) => i.pin?.body.kind === 'line')
        .sort((a, b) => Number(!!a.pin.agent) - Number(!!b.pin.agent) || a.key.localeCompare(b.key));
      return ask(
        '(' +
          require('./connection-arrangements.cjs')
            .measure.toString()
            .replace(/^\s*\/\/.*$/gm, '') +
          ')(' +
          JSON.stringify(lines) +
          ')',
      );
    };
    const hand = signed ? await measureBoard() : undefined;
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
          (joined >= 5 && Date.now() - lastJoin > 8000) ||
          (seenRun && state.tasks.includes('done')) ||
          Date.now() > end ||
          /invalid model|out of extra usage|not logged in/i.test(lastTerminal)
        )
          break;
        await sleep(600);
      }
      const brief = await ask(
        `[...__ws.records.terminals.values()].map(t=>t.argv).find(a=>a.includes('--append-system-prompt'))?.find((_,i,a)=>a[i-1]==='--append-system-prompt')`,
      );
      if (brief) fs.writeFileSync(path.join(evidence, 'take-' + take + '-brief.txt'), brief);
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
    if (signed) {
      const links = (await read()).board.filter((i) => i.pin?.agent && i.pin.body.kind === 'line');
      console.log('Saved words', JSON.stringify(links.map((i) => i.pin.says)));
      assert.ok(links.length >= 5, 'Haiku drew at least five dependencies');
      const final = await measureBoard();
      fs.writeFileSync(
        path.join(evidence, 'routes-take-' + take + '.json'),
        JSON.stringify({ hand, final }, null, 2) + '\n',
      );
      assert.deepEqual(hand.errors, []);
      assert.deepEqual(final.errors, []);
      require('./connection-arrangements.cjs').assertSpacing(hand.strokes, final.strokes);
      const el = '[data-edge="' + links[0].key + '"]';
      await ask(
        'document.querySelector(' +
          JSON.stringify(el) +
          ').dispatchEvent(new MouseEvent("click",{bubbles:true}))',
      );
      await until('!!document.querySelector(".connection-author")');
      await sleep(2600);
      await ask(
        'document.querySelector(".project-board").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))',
      );
    }
    if (measureOnly) return;
    await sleep(1400);
    const screenshot = path.join(app.tmp, 'native.png');
    await capture(screenshot);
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
    complete = true;
  } finally {
    try {
      if (stop) await stop(complete);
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
