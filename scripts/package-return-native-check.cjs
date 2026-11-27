// Exercise a returned package through Keep with the scripted fixture agent. Other
// worktree entries must never change which files the package review inspects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { launch, DEBUG } = require('./app-driver.cjs');
const { packageWorkerDirectory } = require('./rebuild-loop.cjs');

async function check() {
  const app = await launch({ exe: DEBUG, fixture: true });
  const page = { evaluate: (fn, arg) => app.ask('workspace', fn, arg) };
  const ask = expr => app.ask('workspace', expr);
  const wait = async expr => assert.ok(await app.until('workspace', expr, 'true', 18), expr);
  const core = { rpc: (name, args) => ask('__ws.call(' + JSON.stringify(name) + ',' + JSON.stringify(args) + ')') };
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
    const project = await ask("[...__ws.records.projects.values()].find(p=>p.kind==='folder').id");
    const thought = await core.rpc('package.build', {
      project_id: project, package: 'package/key', agent: 'fixture', attempt: await ask('__ws.uuid7()'),
    });
    const worker = '__ws.records.thoughts.get(' + JSON.stringify(thought) + ')';
    await wait('!!__ws.records.sessions.get(' + worker + '?.session_id)?.terminal_id');
    const session = await ask(worker + '.session_id');
    const terminal = await ask('__ws.records.sessions.get(' + JSON.stringify(session) + ').terminal_id');
    await ask('(__ws.focusSession(' + JSON.stringify(session) + '),1)');
    await wait('(__ws.text(' + JSON.stringify(terminal) + ')||"").includes("fixture-agent")');
    const xml = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="3" height="3"/></svg>';
    const steps = ['event:ready', 'event:turn_started', 'write:project-key.svg:' + xml,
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
    await ask("document.querySelector('.stage-packages button').click()");
    await wait("!!document.querySelector('.package-browser nav button')");
    await ask("document.querySelector('.package-browser nav button').click()");
    const keep = "[...document.querySelectorAll('[aria-label=\"Package result\"] button')].find(b=>b.textContent.trim()==='Keep')";
    await wait('!!(' + keep + ') && !(' + keep + ').disabled');
    await ask('(' + keep + ').click()');
    await wait("document.querySelector('.package-browser nav')?.textContent.includes('Kept') === true");
    assert.equal(fs.readFileSync(kept, 'utf8'), xml);
    console.log('The package review used its recorded worktree among siblings and Keep saved the same SVG into the project.');
  } finally {
    await app.quit();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
