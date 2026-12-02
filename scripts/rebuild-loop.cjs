// “The premise”: record the built Workspace talking to the real service. Only
// the native window is substituted. Terminal bytes, agent tools, plan writes,
// drawings, workers and the kept result all travel over the ordinary protocol.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { planService } = require('./project-surface-check.cjs');

const root = path.resolve(__dirname, '..');
const hosted = process.argv.includes('--signed-in');
const usual = hosted && process.argv.includes('--usual');
const out = path.join(root, 'output/rebuild', hosted ? (usual ? 'signed-in/usual' : 'signed-in') : '');
const agent = process.argv[2];
if (require.main === module) assert.ok(['claude', 'codex'].includes(agent), 'Usage: node scripts/rebuild-loop.cjs claude|codex [--signed-in [--usual]]');
const address = process.env.TASKTAP_TEST_OLLAMA || 'http://127.0.0.1:11434/v1';
assert.equal(new URL(address).hostname, '127.0.0.1');
const localModel = process.env.TASKTAP_TEST_MODEL || 'qwen3-coder:30b';
const model = hosted ? (usual ? 'usual' : agent === 'claude' ? 'claude-haiku-5-5' : 'gpt-5.6-luna') : localModel;
const agentTimeout = Number(process.env.TASKTAP_LOOP_TIMEOUT_MS || 720000);
const pause = ms => new Promise(done => setTimeout(done, ms));
const id = '01930000-0000-7000-8000-000000000109';

// “Runs that know the plan”: make the outside edit after the isolated worker's
// first tool call. Both installed clients keep their transcript in the test home.
function workerUsedTool(home, worktrees) {
  const logs = path.join(home, agent === 'claude' ? '.claude/projects' : '.codex/sessions');
  if (!fs.existsSync(logs)) return false;
  for (const name of fs.readdirSync(logs, { recursive: true })) {
    if (!name.endsWith('.jsonl')) continue;
    const content = fs.readFileSync(path.join(logs, name), 'utf8');
    if (!content.includes(worktrees)) continue;
    let worker = false, tool = false;
    for (const line of content.trim().split('\n')) {
      let event;
      try { event = JSON.parse(line); } catch { continue; } // The last record may still be arriving.
      const cwd = event.cwd || (event.type === 'session_meta' && event.payload?.cwd);
      if (typeof cwd === 'string' && cwd.startsWith(worktrees + path.sep)) worker = true;
      if (event.payload?.type === 'function_call' || (Array.isArray(event.message?.content) &&
          event.message.content.some(block => block.type === 'tool_use'))) tool = true;
    }
    if (worker && tool) return true;
  }
  return false;
}

// Expose the byte connection only to the workspace document. A shown picture
// and any frame it contains have no device connection.
async function connectPage(page, core, url, query = '') {
  const address = url + '/workspace.html' + query;
  const socket = net.createConnection(core.address);
  await once(socket, 'connect');
  // A core may end while its page still lives: a check closes the core on purpose, or a check ends. The app's own
  // bridge then drops what the page still sends and starts the page over. Here such a frame is dropped as well; any
  // other fault of the connection still ends the check.
  socket.on('error', error => { if (!['EPIPE', 'ECONNRESET'].includes(error.code)) throw error; });
  await page.exposeBinding('windowWire', ({ frame }, bytes) => {
    assert.equal(frame, page.mainFrame());
    assert.equal(frame.url(), address);
    if (!socket.destroyed) socket.write(Buffer.from(bytes));
  });
  await page.exposeBinding('windowReady', ({ frame }) => {
    assert.equal(frame, page.mainFrame());
    assert.equal(frame.url(), address);
    const payload = Buffer.from(JSON.stringify({ ...core.hello, role: 'page', abilities: [] }));
    const header = Buffer.alloc(5);
    header.writeUInt32LE(payload.length + 1);
    socket.write(Buffer.concat([header, payload]));
  });
  let delivery = Promise.resolve();
  socket.on('data', bytes => {
    delivery = delivery.then(() => page.evaluate(bytes => window.deliver(bytes), Array.from(bytes))).catch(() => socket.destroy());
  });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const callbacks = new Map(), listeners = new Map();
    let serial = 0, channel, index = 0;
    window.deliver = bytes => callbacks.get(channel)({ index: index++, message: new Uint8Array(bytes).buffer });
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: 'workspace' }, currentWebview: { label: 'workspace', windowLabel: 'workspace' } },
      transformCallback(cb) { callbacks.set(++serial, cb); return serial; },
      unregisterCallback(id) { callbacks.delete(id); },
      convertFileSrc(p) { return p; },
      async invoke(cmd, args) {
        if (cmd === 'bridge_open') { channel = args.frames.id; await window.windowReady(); }
        else if (cmd === 'bridge_send') await window.windowWire(Array.from(new Uint8Array(args)));
        else if (cmd === 'bridge_host') {
          const { id, name, args: a } = JSON.parse(args.frame);
          if (name === 'host.show' && a.surface === 'workspace' && a.at) {
            for (const [id,l] of listeners) if(l.event === 'ui')
              callbacks.get(l.handler)?.({event:'ui',id,payload:{do:'focus',at:a.at}});
          }
          const ok = name === 'host.pick' ? window.testFolder : name === 'host.window' && a.do === 'out' ? [] : null;
          return JSON.stringify({ t: 'reply', id, ok });
        } else if (cmd === 'plugin:event|listen') {
          const id = ++serial; listeners.set(id,args); return id;
        } else if (cmd === 'plugin:event|unlisten') listeners.delete(args.eventId);
      },
    };
  });
  page.once('close', () => socket.destroy());
  await page.goto(address);
}

// Both the fresh clone and its isolated worker can have a terminal trust prompt.
async function acceptClaudeFolder(page) {
  const line = page.locator('.xterm-helper-textarea:visible').first();
  await line.focus();
  await pause(400);
  await line.press('ArrowUp');
  await pause(180);
  await line.press('Enter');
}

async function packageWorkerDirectory(core, page, projectId, temp) {
  const {runs} = await core.rpc('package.activity', projectId);
  assert.equal(runs.length, 1, 'One package run was dispatched in this project');
  const dir = await page.evaluate(thought => window.__ws.records.thoughts.get(thought)?.workdir?.path, runs[0].thought);
  assert.ok(dir && path.dirname(fs.realpathSync(dir)) === path.join(temp, 'data/worktrees'),
    'The package has its own working copy under the temporary data folder');
  return dir;
}

async function record() {
  const temporaryRoot = hosted && process.platform === 'darwin' ? '/private/tmp' : os.tmpdir();
  const temp = fs.realpathSync(temporaryFolder(path.join(temporaryRoot, 'tasktap-loop-')));
  const home = path.join(temp, 'home'), project = path.join(temp, 'Tea card');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  fs.mkdirSync(out, { recursive: true });
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: temp, SHELL: '/bin/sh', LANG: 'en_US.UTF-8',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(temp, 'gitconfig'),
    XDG_CONFIG_HOME: path.join(home, 'config'), XDG_DATA_HOME: path.join(home, 'data'), XDG_CACHE_HOME: path.join(home, 'cache'),
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
  };
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Tasktap Check\n email = check@example.invalid\n');
  const git = (...args) => execFileSync('git', args, { env, stdio: 'pipe' });
  let core, server, browser, context, page, finished = false;
  try {
    git('clone', '--no-local', '--quiet', root, project);
    const folder = fs.realpathSync(project);
    if (!hosted) {
      const setup = JSON.stringify({ hasCompletedOnboarding: true, numStartups: 3, theme: 'dark', projects: { [folder]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } } });
      for (const name of ['.claude.json', '.claude/.claude.json']) fs.writeFileSync(path.join(home, name), setup);
      // The temporary user permits just the two selected deliverables and the read/show commands.
      // Claude asks in the working surface about any other tool action.
      fs.writeFileSync(path.join(home, '.claude/settings.json'), JSON.stringify({permissions: {allow: [
        'Read(./**)', 'Read(/' + path.join(temp,'data/package-pictures') + '/**)', 'Write(./draw-back.svg)', 'Write(./project-key.svg)',
        'Edit(./draw-back.svg)', 'Edit(./project-key.svg)', 'Bash(pwd)', 'Bash(tasktap project show *)', 'Bash(tasktap project read*)',
      ]}}));
      // Codex's temporary workspace can call this one authenticated service socket.
      // All other sockets and network destinations keep their sandbox restrictions.
      const socket = path.join(fs.realpathSync(temp), 'data', 'core.sock');
      fs.writeFileSync(path.join(home, '.codex/config.toml'), [
        'default_permissions = "project"', '[features.network_proxy]', 'enabled = true',
        '[permissions.project.filesystem]',
        '":root" = "read"', '":workspace_roots" = "write"', '":tmpdir" = "write"',
        '[permissions.project.network]', 'enabled = true', 'mode = "limited"',
        '[permissions.project.network.unix_sockets]', JSON.stringify(socket) + ' = "allow"',
        '[projects.' + JSON.stringify(folder) + ']', 'trust_level = "trusted"', '',
      ].join('\n'));
    } else {
      env.HOME = os.homedir();
      env.USER = os.userInfo().username;
      env.LOGNAME = env.USER;
      for (const key of ['XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_CACHE_HOME']) delete env[key];
    }
    const binary = process.env.TASKTAP_CORE_EXE || path.join(root, 'host/target/bundles.noindex/release/tasktap');
    assert.ok(fs.existsSync(binary), 'Build the app with host/scripts/build.sh or set TASKTAP_CORE_EXE to a production core');
    core = await planService(temp, undefined, env, binary, hosted);
    await core.rpc('project.add', { id, folder });
    await core.rpc('own_model.set', { address, model: localModel, key: null });
    const role = agent + (hosted ? '' : '/local');
    await core.rpc('put', {c:'prefs',id:'agent_roles',patch:{draw:role,build:role,
      challenge:agent==='claude'?'codex':'claude',check:agent==='claude'?'codex':'claude'}});
    let activeWorker = false;
    if (hosted) {
      const settings = await core.rpc('settings.models', { set: null });
      await core.rpc('settings.models', { set: { ...settings.choices, helper: { kind: 'off' } } });
      if (!usual) {
        const weights = ['light', 'standard', 'heavy'].map(weight => ({
          agent, weight, model, effort: agent === 'codex' ? 'low' : '',
        }));
        await core.rpc('put', { c: 'prefs', id: 'agent_weights', patch: weights });
      }
      const observer = await core.connect(change => {
        for (const set of change.sets) {
          if (set.c !== 'sessions') continue;
          if (set.put?.some(session => session.cwd.startsWith(path.join(temp, 'data/worktrees') + path.sep) &&
              session.activity.length)) activeWorker = true;
        }
      });
      await observer('sub', { collections: ['sessions'] });
    }
    await core.rpc('put', { c: 'projects', id, patch: { isolate: 'never' } });
    server = await serve(path.join(root, 'ui/dist'));
    browser = await chromium.launch();
    const viewport = { width: 1400, height: 900 };
    context = await browser.newContext({ viewport, recordVideo: { dir: temp, size: viewport } });
    page = await context.newPage();
    page.setDefaultTimeout(18000);
    await connectPage(page, core, server.url);
    // Record the app and its pictures without recording the signed-in CLI's account details.
    if (hosted) await page.addStyleTag({content:'.xterm-screen::after{content:"";position:absolute;inset:0;background:var(--bg);z-index:100;pointer-events:none}'});
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const shot = async name => {
      console.log(agent, model, name);
      await page.screenshot({path: path.join(out, agent + '-' + name + '.png')});
    };
    await page.locator('[data-workspace="' + id + '"] .name').click();
    await page.locator('[data-part="part/project-surface"]').waitFor();
    await shot('project');
    await page.locator('.cap-agent').first().click();
    await page.locator('[role=option][data-agent="' + agent + '"]' + (hosted ? ':not([data-model])' : '[data-model]')).click();
    await page.locator('.bar [title=Draw]').click();
    await button('Part').click();
    await page.getByRole('menuitemradio',{name:'Project surface',exact:true}).click();
    const pad = page.getByLabel('Drawing canvas');
    const projectPoint = (x,y) => pad.evaluate((el, xy) => {
      const p = new DOMPoint(...xy).matrixTransform(el.getScreenCTM());
      return {x:p.x, y:p.y};
    }, [x,y]);
    const stroke = async (x, y, w, h) => {
      const start = await projectPoint(x,y);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (const [dx,dy] of [[w,0],[w,h],[0,h],[0,0]]) {
        const point = await projectPoint(x+dx,y+dy);
        await page.mouse.move(point.x, point.y, {steps:6});
      }
      await page.mouse.up();
    };
    await stroke(100,70,165,80);
    await page.getByLabel('Name the violet colour').fill('Purpose');
    await button('Draw in green').click();
    await stroke(310,70,110,80);
    const projectCLI = hosted && agent === 'codex' ? JSON.stringify(binary) : 'tasktap';
    const postDrawing = projectCLI+' project show draw-back.svg --at part/project-surface --says "Two boxes on the Project page"';
    await page.getByLabel('What the sketch shows').fill('The violet box shows Purpose. Leave the green box unnamed. Write draw-back.svg in one file operation, then run this command in the terminal: ' + postDrawing);
    await shot('scratch');
    await button('Ask for a draw-back').click();
    const panel = page.locator('.scratch-answer');
    if (hosted && agent === 'claude') {
      // The installed CLI can ask about the new clone before it reads the sketch.
      await page.locator('.srow .row.s').first().click();
      const until = Date.now() + agentTimeout;
      while (Date.now() < until && !(await panel.locator('.picture-image img').isVisible())) {
        const text = (await page.locator('.xterm-rows').allTextContents()).join(' ').replace(/\s+/g, ' ');
        if (/Yes, I trust this folder/i.test(text)) {
          await acceptClaudeFolder(page);
          break;
        }
        await pause(400);
      }
    }
    const picture = panel.locator('.picture-image img');
    if (!hosted && agent === 'claude') {
      // A request to edit another file can hold the local draw-back before its
      // picture arrives. Decline that write through the normal question API.
      const deadline = Date.now() + agentTimeout;
      while (Date.now() < deadline && !(await picture.isVisible())) {
        const question = await page.evaluate(() => [...window.__ws.records.questions.values()].find(q =>
          q.state === 'open' && q.reply_via === 'core' && /^Claude Code asks to use (Write|Edit): /.test(q.prompt)));
        if (question && path.resolve(folder, question.prompt.split(': ').slice(1).join(': ')) !== path.join(folder, 'draw-back.svg')) {
          await core.rpc('question.answer', { id: question.id, kind: 'text', text: 'Only draw-back.svg belongs to this sketch. Publish it using Bash: ' + postDrawing });
        }
        await pause(400);
      }
      assert.ok(await picture.isVisible(), 'The local agent posted its draw-back');
    } else if (hosted && agent === 'codex') {
      const deadline = Date.now()+agentTimeout;
      let again = false;
      while (Date.now()<deadline && !(await picture.isVisible())) {
        const done=await page.evaluate(()=>[...__ws.records.thoughts.values()].some(t=>t.text.startsWith('Draw back') && t.phase==='done'));
        if(done && !again && fs.existsSync(path.join(folder,'draw-back.svg'))) {
          again=true;
          await page.locator('.srow .row.s').first().click();
          const line=page.locator('.xterm-helper-textarea:visible').first();
          await line.pressSequentially('The drawing exists. Publish it now from this folder using the following executable and arguments. Read its output and report the posted file. '+postDrawing,{delay:4});
          await line.press('Enter');
        }
        await pause(500);
      }
      await picture.waitFor({timeout:1000});
    } else await picture.waitFor({timeout:agentTimeout});
    await panel.waitFor({ timeout: agentTimeout });
    const points = panel.locator('[data-point]');
    try {
      await points.first().waitFor({timeout:10000});
    } catch {
      // Ask the same agent to repair its file when a real drawing has no readable point.
      await page.locator('.srow .row.s').first().click();
      const terminal = page.locator('.xterm-helper-textarea:visible').first();
      await terminal.focus();
      const correction = 'The green question is missing in the drawing. In draw-back.svg, put this exact XML before </svg>, replacing any old metadata: <metadata id="tasktap-points">[{"kind":"Misread","x":58,"y":27,"question":"What does the green box show?","answers":[]}]</metadata>. Then post it again: tasktap project show draw-back.svg --at part/project-surface --says "Two boxes with a question on the green box."';
      await terminal.pressSequentially(correction,{delay:8});
      await pause(600);
      await terminal.press('Enter');
      await points.first().waitFor({timeout:agentTimeout});
    }
    assert.match(await points.first().innerText(), /green|unnamed/i);
    const drawing = path.join(folder, 'draw-back.svg');
    if (fs.existsSync(drawing)) fs.copyFileSync(drawing, path.join(out, agent + '-drawing.svg'));
    await shot('draw-back');
    for (const point of await points.all()) {
      const field = point.locator('input');
      if (await field.count()) {
        await field.fill('The green box shows the parts.');
        await button('Settle point', point).click();
      } else await point.getByRole('button', {name: /part/i}).first().click();
      await point.locator('output').waitFor();
    }
    await panel.getByRole('button', {name: /^Agree in /}).click();
    await panel.getByText('Agreed', { exact: true }).waitFor();
    await shot('agreed');
    assert.ok(!fs.existsSync(path.join(folder,'project-key.svg')), 'The drawing run left the package deliverable to its worker');
    await page.locator('[role=tab][data-id=project]').click();
    await page.locator('[data-part="part/project-surface"]').dblclick();
    await button('Package').click();
    await page.getByLabel('Name', {exact:true}).fill('Project key');
    await page.getByLabel('Outcome', {exact:true}).fill('Use pwd to locate your assigned worktree. Write only the relative path ./project-key.svg in that working directory. Do not write to the original project folder. Write a complete project-key.svg there in one file operation, with a closing </svg>, a violet Purpose box and a green Parts box as agreed. Include the accessible description from the current plan. Return the file name under Built.');
    await page.getByLabel('Left out').fill('Changes to the Workspace window.');
    await page.getByLabel('Already settled').fill('The green box shows the parts.');
    await page.getByLabel('Reuse').fill('The agreed Project surface drawing.');
    await button('Save').click();
    {
      const packages = page.locator('section[data-tool=package]');
      await packages.locator('.section-toggle').click();
      await packages.locator('.plan-line').filter({hasText:'Project key'}).click();
      await packages.locator('.open-package').click();
    }
    await button('Mark ready').click();
    await shot('package');
    await button('Build').click();
    const report = page.getByRole('region', {name:'Package result'});
    // The worker runs in its own terminal. A real worker may ask again for the
    // name of the green box. Answer that specific question in its terminal.
    const worker = page.locator('.srow .row.s').filter({hasText:'Project key'});
    await worker.waitFor({timeout:agentTimeout});
    const until = Date.now() + agentTimeout;
    const decision = '\n## Project key description\nKey: decided/project-key-description\nAt: part/project-surface\n\nGive project-key.svg the accessible description “Purpose and parts of Tasktap”.\n';
    await worker.click();
    let returned = false, edited = false, workerTrusted = false;
    while (Date.now() < until) {
      if (!edited && (hosted ? activeWorker : workerUsedTool(home, path.join(temp, 'data/worktrees')))) {
        fs.appendFileSync(path.join(folder, '.tasktap/project/decided.md'), decision);
        edited = true;
        console.log(agent, 'changed the plan after the worker started using tools');
      }
      const activity = await core.rpc('package.activity', id);
      if (activity.runs.some(r => r.state === 'kept')) {
        returned = true;
        break;
      }
      if (await worker.getAttribute('data-s') === 'asks') {
        await worker.click();
        const question = page.locator('.pane [data-question]:visible').first();
        const prompt = await question.locator('.qp').innerText();
        if (hosted && agent === 'claude' && !workerTrusted && /whether to trust this folder/.test(prompt)) {
          await worker.click();
          await acceptClaudeFolder(page);
          workerTrusted = true;
          continue;
        }
        if (/green box/i.test(prompt) && await question.getByRole('button',{name:/Parts/i}).count()) {
          await question.getByRole('button',{name:/Parts/i}).first().click();
        } else {
          const read = prompt.match(/^Claude Code asks to use Read: (.+)$/);
          if (read && fs.existsSync(read[1]) && path.basename(read[1]) === 'draw-back.svg' &&
              fs.realpathSync(read[1]).startsWith(path.join(temp,'data/package-pictures') + path.sep)) {
            await question.getByRole('button',{name:/Yes/i}).click();
          } else {
            // A local model may guess an absolute checkout path. Give it the
            // actual directory without granting that guessed tool call.
            const dir = await packageWorkerDirectory(core, page, id, temp);
            const field = question.getByRole('textbox',{name:'Reply'});
            await field.fill('Use only your assigned working copy, '+dir+'. Read the project with tasktap project read in your current directory. Write '+path.join(dir,'project-key.svg')+'.');
            await field.press('Enter');
          }
        }
        await worker.click();
      }
      await pause(1500);
    }
    assert.ok(returned,'The selected worker returned a package');
    assert.ok(edited, 'The plan changed between worker actions');
    await page.locator('[role=tab][data-id=project]').click();
    if (await page.locator('[data-part="part/project-surface"]').isVisible())
      await page.locator('[data-part="part/project-surface"]').dblclick();
    if (await page.locator('section[data-tool=package] .section-toggle').count()) {
      const packages = page.locator('section[data-tool=package]');
      await packages.locator('.section-toggle').click();
      await packages.locator('.plan-line').filter({hasText:'Project key'}).click();
      await packages.locator('.open-package').click();
    }
    await report.waitFor();
    await report.locator('.package-picture img').waitFor();
    const returnedDrawing = fs.readFileSync(path.join(folder, 'project-key.svg'), 'utf8');
    const isDrawing = await page.evaluate(source => {
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
      return doc.documentElement.localName === 'svg' && !doc.querySelector('parsererror') &&
        !!doc.querySelector('rect,path,polygon,polyline');
    }, returnedDrawing);
    assert.ok(isDrawing, 'Open the returned file and check that it is a complete kept SVG');
    await report.locator('.package-compare').evaluate(el => el.scrollIntoView({block:'start'}));
    await shot('result');
    await page.waitForFunction(() => [...document.querySelectorAll('.package-browser [aria-pressed=true] .plan-status, .package-result-title .plan-status')].some(el=>el.textContent==='Kept'), null, {timeout:30000});
    const keptFile = path.join(folder,'project-key.svg');
    assert.equal(fs.readFileSync(keptFile,'utf8'), returnedDrawing);
    fs.copyFileSync(keptFile,path.join(out,agent+'-kept.svg'));
    await shot('kept');
    finished = true;
  } catch (error) {
    console.error(error.message);
    if (hosted && fs.existsSync(path.join(project, 'draw-back.svg'))) {
      fs.copyFileSync(path.join(project, 'draw-back.svg'), path.join(out, agent + '-attempt-drawing.svg'));
    }
    if (page) {
      await page.screenshot({path:path.join(out,agent+'-stopped.png')}).catch(() => {});
      if (!hosted) console.error((await page.locator('body').innerText().catch(() => '')).slice(-3500));
    }
    throw error;
  } finally {
    const video = page?.video();
    if (context) await context.close();
    if (video) await video.saveAs(path.join(out,agent+(finished?'-whole-loop':'-attempt')+'.webm'));
    if (browser) await browser.close();
    if (server) await server.close();
    if (core) await core.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
if (require.main === module) record().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { connectPage, packageWorkerDirectory };
