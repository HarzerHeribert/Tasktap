// “The workspace”. Only the disposable app can receive these keys. AppKit draws
// the writing button outside WebKit, so inspect AX and photograph the native window.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { launch, screens, sleep, DEBUG, root } = require('./app-driver.cjs');
const { hand } = require('./native-pointer.cjs');
const { temporaryFolder, onFixtureExit } = require('./test-folder.cjs');

// AppKit uses the bundle identity when deciding whether a text client is eligible.
// Launch this binary directly. Unregister only this disposable bundle on exit.
function fixtureBundle(binary) {
  const bundle = path.join(temporaryFolder(), 'fixture.noindex', 'Orb Check.app');
  const contents = path.join(bundle, 'Contents');
  const exe = path.join(contents, 'MacOS', 'tasktap-app');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.copyFileSync(binary, exe);
  fs.writeFileSync(path.join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>org.tasktap.fixture.orb</string>
<key>CFBundleName</key><string>Tasktap Orb Check</string>
<key>CFBundleExecutable</key><string>tasktap-app</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>`);
  onFixtureExit(() => spawnSync(
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister',
    ['-u', bundle], { stdio: 'ignore' }));
  return exe;
}

async function main() {
  const before = process.argv.includes('--before');
  const exe = fixtureBundle(before ? path.join(path.dirname(DEBUG), 'tasktap-orb-baseline') : DEBUG);
  const captures = process.argv.indexOf('--captures');
  const smokeDir = process.env.SHOTS && path.join(process.env.SHOTS, 'writing-tools');
  const output = path.resolve(captures >= 0 ? process.argv[captures + 1] : smokeDir || temporaryFolder());
  const display = screens();
  assert.ok(display.displays.length && !display.locked && !display.asleep, 'Native check requires an awake, unlocked display');
  fs.mkdirSync(output, { recursive: true });
  const inspector = path.join(temporaryFolder(), 'orb-accessibility');
  execFileSync('swiftc', [path.join(__dirname, 'fixtures/orb-accessibility.swift'), '-o', inspector]);
  const agents = require('./y-join-scenes.cjs');
  const app = await launch({ exe, ...agents.fixture, fixture: true, active: true, front: true, prefs: { setup_hidden: true, ...agents.prefs } });
  let keys;
  const observations = [];
  try {
    keys = hand(app);
    const ask = expr => app.ask('workspace', expr, undefined, 6000);
    const until = async expr => assert.ok(await app.until('workspace', expr, 'true'), expr);
    const click = async sel => {
      await until('!!document.querySelector(' + JSON.stringify(sel) + ')');
      await ask('document.querySelector(' + JSON.stringify(sel) + ').click()');
    };
    const native = (...args) => execFileSync(inspector, [String(app.pid), exe, ...args], { encoding: 'utf8' });
    const focusByClick = async selector => {
      await until('!!document.querySelector(' + JSON.stringify(selector) + ')');
      app.send('front');
      await keys.move(selector);
      const win = screens(app.pid).windows[0];
      assert.ok(win && win.covered === 0, 'The workspace must be visible before clicking');
      await keys.down();
      await keys.up();
    };
    const inspect = () => {
      // A redraw can invalidate a WebKit accessibility element during traversal.
      // Start a fresh walk. An incomplete tree never counts as an empty result.
      for (let attempt = 1; ; attempt++) {
        try { return JSON.parse(native()); }
        catch (error) { if (error.status !== 8 || attempt === 3) throw error; }
      }
    };
    const policy = async label => {
      app.send('writing-tools ' + label);
      for (let i = 0; i < 30 && !app.events.some(e => e.event === 'writing-tools' && e.label === label); i++) await sleep(100);
      const state = app.events.find(e => e.event === 'writing-tools' && e.label === label)?.state;
      assert.deepEqual(state, { behavior: -1, allows: false, ownGate: true }, label + ' native writing policy');
      console.log(label, state);
    };
    const sample = async (name, selector, empty = false) => {
      const field = 'document.querySelector(' + JSON.stringify(selector) + ')';
      await until('!!' + field);
      const focus = async () => {
        // AppKit may still be handing the keyboard back from a system panel.
        // Raise only our workspace and require the real caret before typing or timing a rest.
        if (!await ask('document.hasFocus()')) app.send('show');
        await ask(`${field}.focus()`);
        await until(`document.hasFocus() && document.activeElement===${field}`);
      };
      await focus();
      await app.ask('workspace', sel => {
        const input = document.querySelector(sel);
        delete input.dataset.orbTyped;
        input.addEventListener('input', event => {
          if (event.isTrusted) input.dataset.orbTyped = 'yes';
        }, { once: true });
        return true;
      }, selector);
      await until(`document.hasFocus() && document.activeElement===${field}`);
      if (!before) assert.equal(await ask(`${field}.getAttribute('writingsuggestions')`), 'false', name);
      inspect(); // WebKit publishes its accessibility tree on first use.
      await sleep(600);
      await keys.type('paper'); // Targeted native events, independent of the keyboard layout.
      if (empty) { await keys.key(0, ['cmd']); await keys.key(51); }
      if (name === 'composer') await keys.move('.project-composer .cap-agent');
      if (empty) {
        const edge = await ask(`(()=>{const r=${field}.getBoundingClientRect();return [r.left-12,r.top+r.height/2]})()`);
        await keys.move(edge);
      }
      await until(name === 'terminal' ? "__ws.text().includes('paper')" : `${field}?.dataset.orbTyped==='yes'`);
      const matches = new Set();
      let rest = Date.now(), interruptions = 0;
      let ax;
      do {
        await sleep(450);
        ax = inspect();
        for (const match of ax.matches) matches.add(match);
        if (!ax.active) {
          assert.ok(++interruptions <= 2, name + ' could not keep keyboard focus for five seconds');
          await focus();
          rest = Date.now();
        }
      } while (Date.now() - rest < 5000);
      ax.matches = [...new Set([...matches, ...ax.matches])];
      const caret = await ask(`({ page:document.hasFocus(), field:document.activeElement===${field}, target:document.activeElement?.outerHTML.slice(0,180) })`);
      assert.ok(caret.field && (caret.page || ax.matches.length), name + ' lost the caret ' + JSON.stringify({caret, ax}));
      assert.ok(ax.active && ax.elements > 1 && ['AXTextArea', 'AXTextField'].includes(ax.role), name + ' needs the active fixture and an AX tree: ' + JSON.stringify(ax));
      let state = screens(app.pid);
      // AppKit can transfer focus between the AX walk and the window snapshot.
      // Bring the fixture back and observe a full rest again before taking its picture.
      if (!state.active || !state.windows.length) {
        app.send('front');
        await focus();
        const until = Date.now() + 5000;
        do {
          await sleep(450);
          const sample = inspect();
          assert.ok(sample.active, name + ' lost focus while retaking the window sample');
          for (const match of sample.matches) matches.add(match);
        } while (Date.now() < until);
        ax.matches = [...matches];
        state = screens(app.pid);
      }
      const win = state.windows[0];
      assert.ok(state.active && !state.locked && !state.asleep && win, name + ' needs a visible window');
      execFileSync('screencapture', ['-x', '-o', '-l', String(win.number), path.join(output, name + '.png')]);
      observations.push({ name, ...ax });
      console.log(name, ax.role, ax.elements, JSON.stringify(ax.matches));
    };

    app.send('show');
    await until('!!window.__ws && __ws.ui.ready');
    fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), path.join(app.project, '.tasktap/project'), { recursive: true });
    const project = await ask('__ws.uuid7()');
    await app.rpc('project.add', { id: project, folder: app.project });
    await app.rpc('put', { c: 'prefs', id: 'agent_commands', patch: [
      { agent: 'claude', command: path.join(app.tmp, 'agents/claude') },
      { agent: 'fixture', command: path.join(app.tmp, 'agents/fixture-agent') }
    ] });
    const detected = await app.rpc('agents.detect', { agents: ['fixture','claude'], unchecked: false });
    assert.ok(detected.agents.every(a => a.installed), 'The disposable agents are available');
    await click('[data-workspace="' + project + '"] .name');
    await click('[data-board-key="part/core"] .board-card');
    await click('.project-composer .cap-agent');
    await click('.agent-list [data-agent=claude]');
    await sleep(1500);
    if (!before) { await policy('workspace'); }
    await focusByClick('.project-composer textarea');
    await sample('composer', '.project-composer textarea');
    await sample('composer-empty', '.project-composer textarea', true);
    await ask("__ws.command('new-task')");
    await until("!!document.activeElement?.closest('#session-menu') && !document.querySelector('#session-menu textarea,#session-menu input')");
    await keys.key(53);
    await ask("__ws.open({kind:'settings',at:'behaviour'})");
    await sample('settings', '.settings textarea');
    // This extra check needs a Mac whose current settings enable spelling.
    if (process.argv.includes('--spelling')) {
      await ask("document.querySelector('.settings textarea').select()");
      const word = 'qzxteazzzypx';
      await keys.type('The ' + word + ' trial. ');
      await until(`document.activeElement?.value?.includes('${word}')`);
      const marked = () => JSON.parse(native('spelling')).includes(word);
      for (let i = 0; i < 20 && !marked(); i++) await sleep(200);
      assert.ok(marked(), 'The native spelling service marked the word in Settings');
      console.log('WebKit marked the misspelling', word);
    }
    await ask("__ws.command('close-tab')");
    await click('[data-tool=note]');
    await ask(`(()=>{const board=document.querySelector('.project-board'),r=board.getBoundingClientRect();
      for(const type of ['pointerdown','pointerup'])board.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:1,clientX:r.right-100,clientY:r.top+100}));return true})()`);
    await sample('board', '.board-writing');
    await keys.key(36);
    await click('.bar [title=Draw]');
    await sample('draw', '[aria-label="What the sketch shows"]');
    // The same Reply sheet as a waiting question, without spending an agent turn.
    await app.ask('workspace', () => {
      const id = __ws.uuid7();
      __ws.records.questions.set(id, { id, rev: 1, state: 'open', kind: 'text',
        source: 'agent', prompt: 'Keep the drawing?', reply_via: 'hook' });
      __ws.open({ kind: 'reply', question: id });
    });
    await sample('reply', '.sheet .reply input');
    await ask("__ws.command('close-tab')");
    await ask("__ws.command('new-terminal')");
    await sample('terminal', '.pane.focus .xterm-helper-textarea');
    await ask("__ws.command('find')");
    await sample('find', '#find-text');
    await keys.key(53);
    await until("!document.querySelector('#find-text')");
    await ask("__ws.show('later')");
    await ask("__ws.command('find')");
    await focusByClick('#find-thought');
    await sample('earlier', '#find-thought');
    await ask("__ws.show('later')");
    await require('./app-driver.cjs').openProjectComposer(app);
    await ask("document.querySelector('.project-composer textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true}))");
    await sample('projects', '#cap-find');
    await ask("__ws.command('close-tab')");
    if (!before) {
      const field = '.project-composer textarea';
      await ask('__ws.show(' + JSON.stringify(project) + ')');
      await click('.tab[data-id=project]');
      await until("!!document.querySelector('.project-composer textarea')");
      app.send('show');
      await focusByClick(field);
      await app.ask('workspace', selector => {
        const input = document.querySelector(selector);
        input.setSelectionRange(input.value.length, input.value.length);
        window.composition = [];
        for (const type of ['compositionstart', 'compositionend']) {
          document.addEventListener(type, event => {
            if (event.isTrusted && event.target.matches(selector)) window.composition.push([event.type, event.data]);
          }, { once: true });
        }
      }, field);
      await until(`document.hasFocus() && document.activeElement.matches('${field}')`);
      const [dead, modifier, letter, expected] = native('accent').trim().split(' ');
      await keys.key(Number(dead), modifier === '8' ? ['alt'] : modifier === '2' ? ['shift'] : []);
      await keys.key(Number(letter));
      await until(`document.querySelector('${field}').value.endsWith(${JSON.stringify(expected)})`);
      const composition = await ask('window.composition');
      assert.deepEqual(composition.map(([type]) => type), ['compositionstart', 'compositionend']);
      assert.equal(composition[1][1], expected, 'The input method committed the composed letter');
      console.log('Composed', expected);
      const prior = JSON.parse(native('emoji'));
      await keys.key(49, ['cmd', 'ctrl']);
      let panels = [];
      for (let i = 0; i < 15 && !panels.length; i++) {
        await sleep(150);
        panels = JSON.parse(native('emoji')).filter(id => !prior.includes(id));
      }
      assert.ok(panels.length, 'A system emoji picker opened from the Composer');
      await keys.key(53);
      await ask(`document.querySelector('${field}').focus()`);
      console.log('Emoji picker opened');
    }
    if (!before) {
      for (const [tab, prefix] of [['project', 'plan'], ['draw', 'draw']]) {
        await ask(`__ws.call('host.window',{do:'pop',project:${JSON.stringify(project)},tab:'${tab}'})`);
        await policy('ws-' + prefix + '-' + project);
      }
    }
    const matches = observations.filter(r => r.matches.length).map(r => r.name);
    if (before) assert.ok(observations.some(r => r.matches.some(m => m.includes('Siri Waveform Orb'))), 'The unchanged fixture did not reproduce the orb');
    else assert.deepEqual(matches, [], 'Writing Tools appeared in these fields');
    console.log(before ? 'Baseline reproduced the orb in ' + matches.join(', ') : `PASS  ${observations.length} native field samples stayed clear after typing and five seconds of rest.`);
  } finally {
    fs.writeFileSync(path.join(output, 'observations.json'), JSON.stringify(observations, null, 2) + '\n');
    keys?.close();
    await app.quit();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
