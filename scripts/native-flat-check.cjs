// Audit the packaged WKWebView using the same measurements as Chromium and WebKit.
// Everything the fixture agent reads and writes is in the driver's temporary home.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, root, sleep } = require('./app-driver.cjs');
const { inspect, sheetStates } = require('./flat-check.cjs');
const { boardStory } = require('./board-story.cjs');

async function main() {
  const out = path.resolve(process.argv[2]);
  fs.mkdirSync(out, { recursive: true });
  const app = await launch({
    exe: path.join(root, 'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app'),
    fixture: true,
    width: 1200,
    height: 760,
    prefs: { setup_hidden: true, agent: 'fixture' },
  });
  const ask = (expression) => app.ask('workspace', expression, undefined, 6000);
  const rpc = (name, args) => ask('__ws.call(' + JSON.stringify(name) + ',' + JSON.stringify(args) + ')');
  const until = async (expression, seconds = 10) =>
    assert.ok(await app.until('workspace', expression, 'true', seconds), expression);
  const click = (selector) => ask('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const button = (name) =>
    ask(
      '[...document.querySelectorAll("button")].find(b=>b.offsetWidth && b.textContent.trim()===' +
        JSON.stringify(name) +
        ').click()',
    );
  const audit = '(' + inspect.toString().replace(/^\s*\/\/.*$/gm, '') + ')()';
  const rows = [];
  async function shot(name) {
    await sleep(250);
    const { nested } = await ask(audit);
    rows.push({ name, nested });
    await app.snapshot('workspace', path.join(out, name + '.png'));
    fs.writeFileSync(path.join(out, 'boxes.json'), JSON.stringify(rows, null, 2) + '\n');
    console.log(name, JSON.stringify(nested));
  }
  try {
    await until('!!window.__ws && __ws.ui.ready');
    await rpc('agents.detect', { agents: ['fixture'], unchecked: false });
    await shot('home-first');
    await click('.home-first');
    await until('!!document.querySelector(".sh-f .key")');
    await click('.sh-f .key');
    await until('!!document.querySelector(".purpose-entry textarea")');
    const id = await ask('__ws.ui.view'),
      part = 'part/tea-picker';
    const review = (key) => rpc('host.show', { surface: 'workspace', at: 'review:' + id + '/' + key });
    const title = 'Choose a tea and time its steep.';
    await shot('project-start');
    await ask(
      `(() => {const f=document.querySelector('.purpose-entry textarea');f.focus();f.value=${JSON.stringify(title)};f.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
    await shot('project-start-typed');
    await ask("__ws.show('home')");
    await shot('home-one');
    const rev = (await rpc('plan.read', { project_id: id })).rev;
    await rpc('plan.draft', {
      project_id: id,
      if_rev: rev,
      draft: {
        purpose: title,
        parts: [
          { name: 'Tea picker', text: 'Choose a tea by name.', folders: [] },
          { name: 'Steep timer', text: 'Time the steep.', folders: [] },
        ],
      },
    });
    await ask('__ws.show(' + JSON.stringify(id) + ')');
    await until('!!document.querySelector(".project-draft > .key")');
    await shot('project-draft');
    await ask("__ws.show('home')");
    await shot('home-draft');
    await ask('__ws.show(' + JSON.stringify(id) + ')');
    await click('.project-draft > .key');
    await until('!!document.querySelector("[data-part]")');
    await shot('board');
    await boardStory(ask, until, part, true, undefined, shot);
    await shot('board-pins');
    const bodies = [
      ['flow/tea-picker/choose', { kind: 'step', part }, 'Choose the tea'],
      ['states/tea-picker/ready', { kind: 'state', part }, 'Ready'],
      ['look/tea', { kind: 'look', at: part, tokens: null }, 'Tea colours'],
      ['decided/tea', { kind: 'decision', at: part }, 'Three minutes'],
      [
        'package/tea',
        {
          kind: 'package',
          part,
          package: { state: 'draft', not_handling: [], cleared_first: [], pieces_to_reuse: [], depends_on: [] },
        },
        'Tea card',
      ],
    ];
    for (const [key, body, name] of bodies)
      await rpc('plan.change', {
        project_id: id,
        edit: { kind: 'write', after: null, element: { key, body, name, text: name + '.', pictures: [] } },
      });
    await ask('document.querySelector("[data-part]").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
    await until('!!document.querySelector(".part-section")');
    await shot('part-with-pins');
    for (const view of ['Flow', 'States', 'Look', 'Decision', 'Package']) {
      await ask('document.querySelector(\'.part-section[aria-label="' + view + '"]\').scrollIntoView()');
      await shot('part-' + view.toLowerCase());
    }
    await click('.part-package');
    await shot('package-expanded');
    await click('.package-detail [data-element] button');
    await button('Change');
    await until('!!document.querySelector(".plan-editor textarea")');
    await shot('package-editor');
    await button('Cancel');
    await review('look');
    await until('document.querySelector(".part-heading h1")?.textContent === "Look"');
    await shot('look');
    await review('registry');
    await until('document.querySelector(".part-heading h1")?.textContent === "Code registry"');
    await shot('registry');
    await ask("__ws.command('new-terminal')");
    await until('!!document.querySelector(".xterm-helper-textarea")');
    await shot('terminal');
    const ids = await ask(
      '({project:__ws.ui.view,id:__ws.current().id,session:[...__ws.records.sessions.keys()][0],thought:[...__ws.records.thoughts.keys()][0],question:[...__ws.records.questions.keys()][0]})',
    );
    for (const entry of sheetStates(ids)) {
      const sheet = entry.kind === 'session' ? { ...entry, id: ids.session || ids.id } : entry;
      await ask(
        sheet.kind === 'capture' ? "__ws.command('new-task')" : '__ws.open(' + JSON.stringify(sheet) + ')',
      );
      await until('!!document.querySelector(".sheet")');
      await shot(sheet.kind === 'settings' ? 'settings-' + sheet.at : 'sheet-' + sheet.kind);
      if (sheet.kind === 'open-workspace') {
        await ask(
          '[...document.querySelectorAll(".sheet button")].find(b=>b.textContent.includes("Create a folder")).click()',
        );
        await shot('sheet-create-folder');
      }
      await ask('__ws.dismiss()');
    }
    await ask("__ws.open({kind:'settings',at:'about'})");
    await button('Show again');
    for (const step of ['projects', 'agents', 'voice']) {
      await shot('welcome-' + step);
      await click('.wc-skip');
    }
    await ask('__ws.show(' + JSON.stringify(id) + ')');
    await click('.bar [title=Draw]');
    await until('!!document.querySelector(".scratch-ink")');
    await shot('draw');
    fs.copyFileSync(path.join(__dirname, 'fixtures/tea-tin.svg'), path.join(app.project, 'tin.svg'));
    const fixture = path.join(app.tmp, 'agents/fixture-agent');
    // Replace only the temporary hard link. The packaged fixture binary is shared.
    fs.unlinkSync(fixture);
    fs.writeFileSync(fixture, '#!' + process.execPath + '\n(' + fixtureReply.toString() + ')()', { mode: 0o755 });
    const pad = await rpc('picture.pad', { project_id: id });
    await rpc('picture.pad', {
      project_id: id,
      set: {
        drawing: await ask('__ws.uuid7()'),
        version: pad?.version || 0,
        part,
        caption: 'A tea tin.',
        names: ['Tin'],
        colors: [],
        strokes: [
          {
            color: 0,
            points: [
              [40, 40],
              [80, 40],
              [80, 90],
              [40, 90],
              [40, 40],
            ],
          },
        ],
        labels: [],
      },
    });
    await click('.tabw.on [aria-label="Close Draw"]');
    await click('.bar [title=Draw]');
    await until(
      '[...document.querySelectorAll("button")].some(b=>!b.disabled && b.textContent.trim()==="Ask for a draw-back")',
    );
    await button('Ask for a draw-back');
    await until('!!document.querySelector(".scratch-answer img")', 25);
    await shot('draw-back');
    await rpc('host.window', { do: 'pop', project: id, tab: 'draw', w: 900, h: 680 });
    const detached = 'ws-draw-' + id;
    assert.ok(await app.until(detached, '!!document.querySelector(".scratch-pad")', 'true'));
    await app.snapshot(detached, path.join(out, 'draw-detached.png'));
    const detachedAudit = await app.ask(detached, audit);
    rows.push({ name: 'draw-detached', nested: detachedAudit.nested });
    app.send('eval ' + detached + " __ws.call('host.window',{do:'close'})");
    fs.writeFileSync(path.join(app.project, 'follow-tin'), '');
    await until('!!document.querySelector(".project-pointer")', 20);
    await shot('pointer');
    await click('.project-pointer');
    await until('!!document.querySelector(".board-thing.selected")');
    await shot('pointer-followed');
    await ask("__ws.open({kind:'session',id:[...__ws.records.sessions.keys()].at(-1)})");
    await until('!!document.querySelector(".sheet")');
    await shot('sheet-running-session');
    await ask('__ws.dismiss()');
    await ask("__ws.show('home')");
    await shot('home-tasks');
    await ask("__ws.show('earlier')");
    await until('!!document.querySelector("#find-thought")');
    await shot('home-earlier');
    assert.deepEqual(
      rows.filter((row) => row.nested.length),
      [],
    );
  } catch (error) {
    console.error(
      await ask(
        '({sessions:[...__ws.records.sessions.values()].map(s=>[s.agent,s.state,s.pointer]),thoughts:[...__ws.records.thoughts.values()].map(t=>[t.status,t.text]),terminals:[...__ws.engines.keys()].map(id=>__ws.text(id)?.slice(-1000))})',
      ).catch(String),
    );
    throw error;
  } finally {
    await app.quit();
  }
}
function fixtureReply() {
  const args = process.argv,
    cli = args[args.indexOf('--hook') + 1];
  if (!args.includes('--hook')) return console.log('fixture-agent');
  const project = (...args) =>
    require('node:child_process').execFileSync(cli, ['project', ...args], { encoding: 'utf8' });
  const run = require('node:child_process').execFileSync;
  run(cli, ['hook', 'fixture'], { input: JSON.stringify({ id: 'start', kind: 'turn_started' }) });
  project('show', 'tin.svg', '--at', 'part/tea-picker', '--says', 'A tea tin.');
  const timer = setInterval(() => {
    if (!require('node:fs').existsSync('follow-tin')) return;
    clearInterval(timer);
    const key = project(
      'pin',
      'Steep for three minutes.',
      '--at',
      'part/tea-picker',
      '--says',
      'The steep time.',
    ).trim();
    project('point', key, '--says', 'See the steep time.');
  }, 100);
  process.stdin.resume();
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
