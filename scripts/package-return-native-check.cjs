// Exercise a returned package through Keep with the scripted fixture agent. Other
// worktree entries must never change which files the package review inspects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { launch, DEBUG, root, sleep } = require('./app-driver.cjs');
const { packageWorkerDirectory } = require('./rebuild-loop.cjs');

async function check() {
  const app = await launch({ exe: DEBUG, fixture: true });
  const page = { evaluate: (fn, arg) => app.ask('workspace', fn, arg) };
  const ask = expr => app.ask('workspace', expr);
  const wait = async expr => assert.ok(await app.until('workspace', expr, 'true', 18), expr);
  const core = { rpc: (name, args) => ask('__ws.call(' + JSON.stringify(name) + ',' + JSON.stringify(args) + ')') };
  let finishFilm;
  try {
    const plan = path.join(app.project, '.tasktap/project');
    fs.mkdirSync(path.join(plan, 'packages'), { recursive: true });
    fs.writeFileSync(path.join(plan, 'purpose.md'), '# Purpose\n\nMake a project key.\n');
    fs.writeFileSync(path.join(plan, 'parts.md'), '# Parts\n\n## Key\nKey: part/key\n\nRead the key.\n');
    fs.writeFileSync(path.join(plan, 'packages/key.md'),
      '# Project key\nKey: package/key\nAt: part/key\nState: ready\n\n## Outcome\n\nCreate project-key.svg.\n');
    const git = (...args) => execFileSync('git', ['-C', app.project,
      '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...args]);
    git('add', '.tasktap');
    git('commit', '-qm', 'A ready package');
    await app.prepare();
    await core.rpc('put',{c:'prefs',id:'agent',patch:'codex'});
    await core.rpc('put',{c:'prefs',id:'agent_roles',patch:{draw:'fixture',build:'fixture',challenge:'codex',check:'codex'}});
    const project = await ask("[...__ws.records.projects.values()].find(p=>p.kind==='folder').id");
    await app.ask('workspace', id=>__ws.call('host.show',{surface:'workspace',at:'review:'+id+'/build'}),project);
    const start = "[...document.querySelectorAll('.stage-packages button')].find(b=>!b.disabled && b.textContent.trim()==='Start')";
    await wait('!!(' + start + ')');
    await ask('(' + start + ').click()');
    const run = "(await __ws.call('package.activity'," + JSON.stringify(project) + ")).runs.find(r=>r.package==='package/key')";
    await wait('!!' + run);
    const dispatched = await ask(run);
    assert.equal(dispatched.agent,'fixture');
    const thought = dispatched.thought;
    const worker = '__ws.records.thoughts.get(' + JSON.stringify(thought) + ')';
    await wait('!!__ws.records.sessions.get(' + worker + '?.session_id)?.terminal_id');
    const session = await ask(worker + '.session_id');
    const terminal = await ask('__ws.records.sessions.get(' + JSON.stringify(session) + ').terminal_id');
    await ask('(__ws.focusSession(' + JSON.stringify(session) + '),1)');
    await wait('(__ws.text(' + JSON.stringify(terminal) + ')||"").includes("fixture-agent")');
    const xml = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="3" height="3"/></svg>';
    const usage = {agent:'fixture',plan:'Last session',unit:'tokens',used:180418,limit:null,resets:null,run:{reading:'session',tokens:180418}};
    const steps = ['event:ready', 'event:turn_started', 'usage:'+JSON.stringify(usage), 'write:project-key.svg:' + xml,
      'event:turn_finished:## Built\\nproject-key.svg', 'exit:0'];
    await ask('(__ws.engines.get(' + JSON.stringify(terminal) + ').term.input(' + JSON.stringify(steps.join('\r') + '\r') + ',true),1)');
    await wait(worker + '?.workdir?.changes==="pending"');
    const temp = fs.realpathSync(app.tmp);
    fs.mkdirSync(path.join(temp, 'data/worktrees/unrelated-copy'));
    const dir = await packageWorkerDirectory(core, page, project, temp);
    const kept = path.join(app.project, 'project-key.svg');
    assert.equal(fs.existsSync(kept), false);
    assert.equal(fs.readFileSync(path.join(dir, 'project-key.svg'), 'utf8'), xml);
    await ask("(__ws.command('project-tab'),1)");
    await wait("!!document.querySelector('.stage-line button:nth-child(3)')");
    await ask("document.querySelector('.stage-line button:nth-child(3)').click()");
    await wait("!!document.querySelector('.stage-packages button')");
    await wait("document.querySelector('.stage-packages td[data-column=Used]')?.textContent.trim()==='180k'");
    await wait("document.querySelector('.stage-packages td[data-column=Agent]')?.textContent.includes('Fixture')");
    await ask("document.querySelector('.stage-packages tr .package-name').click()");
    await wait("!!document.querySelector('.package-browser nav button')");
    await ask("document.querySelector('.package-browser nav button').click()");
    const keep = "[...document.querySelectorAll('[aria-label=\"Package result\"] button')].find(b=>b.textContent.trim()==='Keep')";
    await wait('!!(' + keep + ') && !(' + keep + ').disabled');
    if (process.argv.includes('--record')) {
      const { recordWindow } = require('./native-recording.cjs');
      const frames = path.join(app.tmp, 'keep-frames');
      fs.mkdirSync(frames);
      fs.mkdirSync(path.join(app.tmp, 'connection-check'));
      finishFilm = recordWindow(file => app.snapshot('workspace', file), frames, app.tmp, 'keep-result');
      await sleep(600);
    }
    await ask(`(() => {
      document.documentElement.dataset.effects = 'full';
      window.keepSparks = false;
      const watch = new MutationObserver(changes => {
        if (changes.some(change => [...change.addedNodes].some(el => el.className === 'prism-sparks'))) {
          window.keepSparks = true;
          watch.disconnect();
        }
      });
      watch.observe(document.body, {childList:true});
      (${keep}).click();
      return true;
    })()`);
    await wait("document.querySelector('.package-browser nav')?.textContent.includes('Kept') === true");
    await wait('window.keepSparks && !document.querySelector(".prism-sparks")');
    if (finishFilm) {
      await sleep(700);
      const finish = finishFilm;
      finishFilm = undefined;
      await finish(true);
      fs.copyFileSync(path.join(app.tmp, 'keep-result.mp4'), path.join(root,'output/rebuild/motion/prism-keep-result.mp4'));
    }
    assert.equal(fs.readFileSync(kept, 'utf8'), xml);
    await ask("document.querySelector('.path-up').click()");
    await wait("document.querySelector('.path-up')?.textContent.includes('Board') === true");
    await ask("document.querySelector('.path-up').click()");
    const card = `document.querySelector('[data-element="purpose"] .board-card')`;
    await wait('!!' + card);
    await ask(card + '.click()');
    await wait(`!!document.querySelector('[aria-label="Edit Done when"]')`);
    await ask(`document.querySelector('[aria-label="Edit Done when"]').click()`);
    await ask(`(() => {
      const field = document.querySelector('.vision-edit textarea');
      field.value = 'The kept key opens from the project.';
      field.dispatchEvent(new Event('input', {bubbles:true}));
      return true;
    })()`);
    await wait("document.querySelector('.vision-edit button')?.disabled === false");
    await ask("document.querySelector('.vision-edit button').click()");
    await wait(`document.querySelector('[aria-label="Edit Done when"]')?.textContent === 'The kept key opens from the project.'`);
    const read = await core.rpc('plan.read', {project_id:project});
    assert.equal(read.items.find(i => i.element.key === 'vision/done-when').agreement, 'agreed');
    await ask("([...document.querySelectorAll('.project-page button')].find(b=>b.textContent.trim()==='Record').click(),true)");
    await wait("!!document.querySelector('.record-row')");
    await wait("document.querySelector('.project-record')?.textContent.includes('Vision') === true");
    await ask("([...document.querySelectorAll('.project-record button')].find(b=>b.textContent==='Decisions').click(),true)");
    const decisions=await core.rpc('plan.record',{project_id:project,decisions:true});
    assert(decisions.lines.every(l=>l.decision));
    console.log('The native Record view opened its day and Decisions filter.');
    console.log('The board saved its vision line. Build showed the worker and 180k tokens, opened its result and kept its SVG.');
  } finally {
    if (finishFilm) await finishFilm(false);
    await app.quit();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
