// “Same page”, the service groundwork. Starts a real Tasktap service on a throwaway data folder, as the project
// surface check does, runs every new verb of `tasktap project` once as an agent in a Tasktap terminal and once as
// the person through the window's calls, and asserts what `read` and the plan page return: scoped board items,
// each part's canvas with its drawn boards, rules with their grounds, assumptions, and what each live session put
// where. Prints one line per step and exits 1 on the first difference.
const { temporaryFolder, onFixtureExit } = require('./test-folder.cjs');
const { buildFixtureCore } = require('./fixture-core.cjs');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { randomBytes, createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

/** A v7-shaped id the core accepts, ordered by time. */
const uuid7 = () => {
  const hex = Date.now().toString(16).padStart(12, '0') + randomUUID().replace(/-/g, '').slice(12);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

async function service(temp) {
  const exe = process.env.TASKTAP_FIXTURE_CORE || buildFixtureCore();
  const data = path.join(temp, 'data'), home = path.join(temp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const child = spawn(exe, ['serve', '--data', data, '--idle-ms', '600000'], {
    env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp, HOME: home, USERPROFILE: home },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const forget = onFixtureExit(() => child.kill());
  child.once('exit', forget);
  const ready = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
  assert.equal(String(ready[0]).trim(), 'ready');
  const address = process.platform === 'win32'
    ? '\\\\.\\pipe\\tasktap-' + createHash('sha256').update(path.toNamespacedPath(fs.realpathSync.native(data))).digest('hex').slice(0, 32)
    : path.join(data, 'core.sock');
  const sockets = [];
  async function connect(auth) {
    const socket = net.createConnection(address);
    sockets.push(socket);
    const pending = new Map();
    let rest = Buffer.alloc(0), next = 1;
    const request = (frame) => new Promise((resolve, reject) => {
      pending.set(frame.id ?? 0, { resolve, reject });
      const json = Buffer.from(JSON.stringify(frame)), header = Buffer.alloc(5);
      header.writeUInt32LE(json.length + 1);
      socket.write(Buffer.concat([header, json]));
    });
    socket.on('data', (bytes) => {
      rest = Buffer.concat([rest, bytes]);
      while (rest.length >= 5 && rest.length >= 4 + rest.readUInt32LE()) {
        const end = rest.readUInt32LE() + 4, frame = JSON.parse(rest.toString('utf8', 5, end));
        rest = rest.subarray(end);
        const reply = pending.get(frame.id ?? 0);
        if (!reply) continue;
        pending.delete(frame.id ?? 0);
        if (frame.err || frame.t === 'refuse') reply.reject(new Error(JSON.stringify(frame.err ?? frame)));
        else reply.resolve(frame.t === 'welcome' ? frame : frame.ok);
      }
    });
    socket.on('close', () => { for (const reply of pending.values()) reply.reject(new Error('The service connection closed.')); });
    await once(socket, 'connect');
    const hello = structuredClone(require('../core/proto/samples/hello.json'));
    if (auth) Object.assign(hello, { role: 'cli', client: 'same-page-service', auth, abilities: [] });
    else hello.auth.key = randomBytes(32).toString('hex');
    await request(hello);
    return (name, args) => request({ t: 'call', id: next++, name, args });
  }
  async function close() {
    for (const socket of sockets) socket.destroy();
    if (child.exitCode !== null || child.signalCode !== null) return;
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  }
  return { exe, data, address, connect, close };
}

function step(words) {
  console.log('ok  ' + words);
}

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'sp-'));
  const root = path.join(temp, 'app'), plan = path.join(root, '.tasktap/project');
  fs.mkdirSync(plan, { recursive: true });
  fs.writeFileSync(path.join(plan, 'parts.md'), '# Parts\n\n## Clock\nKey: part/clock\n\nShows the hours.\n\n## Alarm\nKey: part/alarm\n\nRings in the morning.\n');
  fs.writeFileSync(path.join(plan, 'decided.md'), '# Decided\n\n## Ring twice\nKey: decided/ring-twice\nBy: codex\nAt: part/alarm\n\nRing twice.\n');
  fs.writeFileSync(path.join(root, 'dial.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
  const core = await service(temp);
  try {
    const device = await core.connect();
    const project = uuid7();
    await device('project.add', { id: project, folder: root });
    await device('fixture.clock', { now: Date.now() });
    await device('fixture.script', { route: { confidence: 'clear', to: { project }, brief: 'Draw the clock', said: null }, refuse: null, unrecordable: false, pause: false, agent: null });
    // The person types a task; the fixture launches its session, which becomes ready and works.
    const task = uuid7();
    await device('thought.capture', { id: task, text: 'pls keep the alarm as quiet as it can be at night. it wakes the whole house', strokes: [], source: 'typed', mode: null, project_id: project, card_id: null, session_id: null });
    const log = await device('fixture.script', { route: { confidence: 'clear', to: { project }, brief: 'Draw the clock', said: null }, refuse: null, unrecordable: false, pause: false, agent: null });
    const launched = log.launched.find((l) => l.thought === task);
    assert.ok(launched, 'the task launched its session');
    const agent = await core.connect({ token: launched.token });
    await agent('session.event', { id: 'same-page-1', kind: 'ready' });
    await agent('session.event', { id: 'same-page-2', kind: 'turn_started' });
    step('a session works on the task');

    const env = { ...process.env, TASKTAP_SOCKET: core.address, TASKTAP_TOKEN: launched.token, TASKTAP_DATA: core.data, HOME: path.join(temp, 'home') };
    const run = (...args) => spawnSync(core.exe, ['project', ...args], { cwd: root, env, encoding: 'utf8' });
    const ok = (...args) => {
      const out = run(...args);
      assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
      return out.stdout;
    };
    const refused = (...args) => {
      const out = run(...args);
      assert.notEqual(out.status, 0, args.join(' ') + ' was not refused: ' + out.stdout);
      return out.stderr.trim().replace(/^tasktap: /, '');
    };

    // Every new verb once, as an agent in its Tasktap terminal.
    assert.equal(ok('component', 'Dial', '--at', 'Clock', '--says', 'Shows the hours.', '--in', 'Face'), 'Wrote Dial (components/clock/dial).\n');
    ok('component', 'Hand', '--at', 'Clock');
    assert.equal(ok('join', 'Dial', 'Hand', '--as', 'joins', '--says', 'moves'), 'components/clock/dial\n');
    ok('state', 'Still', '--at', 'Clock', '--says', 'It stands.');
    ok('state', 'Ticking', '--at', 'Clock', '--says', 'It ticks.', '--in', 'Running');
    ok('join', 'Still', 'Ticking', '--as', 'leads-to', '--says', 'wound');
    assert.equal(refused('join', 'Still', 'Ticking', '--as', 'joins', '--says', 'wound'), 'A transition between states and a branch between steps lead to: use --as leads-to.');
    ok('step', 'Wind', '--at', 'Clock', '--says', 'Wind it.');
    ok('step', 'Ring', '--at', 'Clock', '--says', 'It rings.', '--in', 'Errors');
    ok('step', 'Snooze', '--after', 'Ring', '--says', 'Five more minutes.');
    assert.equal(ok('proof', 'Ticks', '--at', 'Clock', '--run', 'cargo test ticks', '--says', 'The clock ticks once a second.', '--in', 'Checks'), 'Wrote Ticks (proofs/clock/ticks).\n');
    assert.equal(ok('group', 'Later', '--at', 'Clock'), 'Wrote Later (groups/clock/later).\n');
    assert.equal(ok('assume', '--at', 'Dial', 'The dial is round.'), 'Wrote The dial is round. (assumed/the-dial-is-round).\n');
    assert.match(ok('show', 'dial.svg', '--at', 'Dial', '--says', 'The round dial.', '--in', 'Faces'), /^Placed \.tasktap\/project\/scratch\/[0-9a-f]+\/dial\.svg on components\/clock\/dial\.\n$/);
    const docked = ok('pin', '--text', 'Oil the hand every year.', '--at', 'flow/clock', '--says', 'Care').trim();
    const free = ok('pin', '--text', 'Ask a clockmaker.', '--at', 'Clock', '--says', 'Help', '--in', 'Notes').trim();
    assert.equal(ok('change', 'assumed/the-dial-is-round', '--as', 'title'), 'Placed assumed/the-dial-is-round as a title.\n');
    assert.equal(ok('join', 'flow/clock', 'states/clock', '--as', 'joins', '--says', 'moves').trim().slice(0, 4), 'pin/');
    assert.equal(refused('join', 'flow/clock', 'Alarm', '--as', 'joins', '--says', 'rings'), 'A tie stays on one canvas: flow/clock is on the canvas of Clock and part/alarm is on the project board.');
    step('component, proof, group, assume, show and pin --in, pin at a board, join between entries and boards, change --as title');

    assert.equal(ok('decide', '--at', 'Alarm', 'The alarm stays quiet at night.', '--said', 'keep the alarm as quiet as it can be at night'), 'Wrote The alarm stays quiet at night. (decided/the-alarm-stays-quiet-at-night).\n');
    assert.equal(refused('decide', '--at', 'Alarm', 'The alarm is loud.', '--said', 'the alarm must always be loud at night'), 'These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume).');
    assert.equal(refused('decide', '--at', 'Alarm', 'Wake the house slowly.'), 'A rule needs a ground: the person\'s words (--said) or a proof (--because). Without one, write an assumption (assume).');
    assert.equal(refused('decide', 'The app stays under 8 MB.'), 'A rule needs a ground: the person\'s words (--said) or a proof (--because). Without one, write an assumption (assume). State what the project is after rather than a number, unless the number is a measured edge.');
    assert.equal(refused('decide', '--at', 'Clock', 'It ticks.', '--because', 'nowhere.rs:4'), 'The ground nowhere.rs:4 does not resolve. Name a proof\'s key, a record id or a path:line of the project.');
    ok('decide', 'The clock ticks once a second.', '--because', 'proofs/clock/ticks');
    step('decide on the person\'s words and on a proof, and its four refusals');

    // As the person, through the window's own calls.
    let page = await device('plan.read', { project_id: project });
    const person = await device('plan.write', { project_id: project, if_rev: page.rev, edit: { kind: 'write', after: null, element: {
      key: 'decided/ring-softly', name: 'Ring softly', text: 'Ring softly.', body: { kind: 'decision', at: 'part/alarm' }, pictures: [] } } });
    assert.ok(person.record);
    page = await device('plan.read', { project_id: project });
    await device('plan.write', { project_id: project, if_rev: page.rev, edit: { kind: 'write', after: null, element: {
      key: 'components/clock/bell', name: 'Bell', text: 'Rings.', body: { kind: 'component', part: 'part/clock', group: 'Face', ties: [{ to: 'components/clock/dial', relation: 'refers-to', says: 'shows' }] }, pictures: [] } } });
    page = await device('plan.read', { project_id: project });
    await device('plan.board_write', { project_id: project, if_rev: page.rev, remove: [], put: [
      { key: 'states/clock', x: 640, y: 80, part: null, by_person: true, scope: 'part/clock', group: 'Moments', pin: null },
      { key: 'decided/ring-softly', x: 0, y: 0, part: null, scope: 'part/alarm', title: true, pin: null },
    ] });
    page = await device('plan.read', { project_id: project });
    const refusedWrite = await device('plan.board_write', { project_id: project, if_rev: page.rev, remove: [], put: [
      { key: 'states/clock', x: 0, y: 0, part: null, scope: 'part/alarm', pin: null },
    ] }).then(() => '', (e) => JSON.parse(e.message).message);
    assert.equal(refusedWrite, 'Only a board or an entry of Alarm stands on its canvas.');
    step('the person writes a rule without a ground, a component with a tie, and moves and titles boards inside parts');

    // What read prints.
    const read = ok('read');
    const rules = read.indexOf('# Rules\n'), loose = read.indexOf('# Rules without a ground: they bind no one'), assumed = read.indexOf('# Assumptions: an agent\'s own choices, binding no one');
    assert.ok(rules >= 0 && rules < loose && loose < assumed, read);
    assert.ok(read.slice(rules, loose).includes('Said: pls keep the alarm as quiet as it can be at night.'), read);
    assert.ok(read.slice(rules, loose).includes('Because: proofs/clock/ticks'), read);
    assert.ok(read.slice(rules, loose).includes('## Ring softly'), read);
    assert.ok(read.slice(loose, assumed).includes('## Ring twice'), read);
    assert.ok(read.slice(assumed).includes('The dial is round.'), read);
    const errors = ok('read', '--at', 'flow/clock/errors');
    assert.ok(errors.includes('"Ring" is followed by "Snooze"'), errors);
    const clock = ok('read', '--at', 'Clock');
    assert.ok(clock.includes('Board Errors (flow/clock/errors) in group Flow') && clock.includes('Oil the hand every year.'), clock);
    // The agent's newest record line names its session and terminal; the person's names none.
    const lines = ok('record').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const agentLine = lines.find((l) => l.who !== 'you'), personLine = lines.find((l) => l.who === 'you');
    assert.equal(agentLine.session, launched.session);
    assert.equal(typeof agentLine.terminal, 'string');
    assert.deepEqual([personLine.session, personLine.terminal], [undefined, undefined]);
    step('read prints rules with their grounds, rules without one and assumptions apart, and boards in words');

    // What the page returns.
    page = await device('plan.read', { project_id: project });
    assert.equal(page.next, null);
    const item = (key) => page.board.find((i) => i.key === key);
    assert.deepEqual([item(docked).scope, item(docked).part, item(free).group], ['part/clock', 'flow/clock', 'Notes']);
    assert.deepEqual([item('states/clock').scope, item('states/clock').group, item('states/clock').x], ['part/clock', 'Moments', 640]);
    assert.deepEqual([item('decided/ring-softly').scope, item('decided/ring-softly').title], ['part/alarm', true]);
    assert.deepEqual([item('assumed/the-dial-is-round').scope, item('assumed/the-dial-is-round').title], ['part/clock', true]);
    const canvas = page.canvases.find((c) => c.part === 'part/clock');
    assert.deepEqual(canvas.groups, ['Later', 'Flow', 'Moments', 'Architecture', 'Checks', 'Faces', 'Notes']);
    assert.deepEqual(canvas.boards.map((b) => [b.key.replace(/scratch\/[0-9a-f]+/, 'scratch/…'), b.kind, b.group]), [
      ['flow/clock', 'flow', 'Flow'], ['flow/clock/errors', 'flow', 'Flow'], ['states/clock', 'states', 'Moments'],
      ['architecture/clock', 'architecture', 'Architecture'], ['proofs/clock/ticks', 'proof', 'Checks'],
      ['picture/.tasktap/project/scratch/…/dial.svg', 'mock', 'Faces'], [free, 'text', 'Notes'],
    ]);
    const drawing = (key) => canvas.boards.find((b) => b.key === key).drawing;
    assert.deepEqual(drawing('flow/clock/errors').edges, [{ from: 'flow/clock/ring', to: 'flow/clock/snooze', kind: 'next', says: '' }]);
    assert.deepEqual(drawing('states/clock').edges, [{ from: 'states/clock/still', to: 'states/clock/ticking', kind: 'leads-to', says: 'wound' }]);
    const architecture = drawing('architecture/clock');
    assert.deepEqual(architecture.nodes.map((n) => [n.key, n.role]), [['part/clock', 'subject'], ['components/clock/dial', 'entry'], ['components/clock/hand', 'entry'], ['components/clock/bell', 'entry']]);
    assert.deepEqual(architecture.edges.map((e) => [e.from, e.to, e.kind]), [['components/clock/dial', 'components/clock/hand', 'joins'], ['components/clock/bell', 'components/clock/dial', 'refers-to']]);
    const quiet = page.items.find((i) => i.element.key === 'decided/the-alarm-stays-quiet-at-night').element.body;
    assert.deepEqual([quiet.ground.kind, quiet.ground.words, quiet.ground.thought], ['said', 'pls keep the alarm as quiet as it can be at night.', task]);
    step('the page carries scoped items, each part\'s canvas with drawn boards, and rules with their grounds');

    const mark = page.unseen.find((w) => w.at === 'components/clock/dial');
    assert.equal(mark.session, launched.session);
    const [puts] = page.puts;
    assert.equal(puts.session, launched.session);
    const clockPuts = puts.parts.find((p) => p.part === 'part/clock'), alarmPuts = puts.parts.find((p) => p.part === 'part/alarm');
    assert.ok(clockPuts.things >= 10 && clockPuts.assumptions === 1 && clockPuts.keys.length === 3, JSON.stringify(clockPuts));
    assert.equal(alarmPuts.rules, 1);
    assert.equal(puts.parts.find((p) => p.part === null).rules, 1);
    // The agent's latest write was the whole project's rule; the working session stands at the part of its last
    // write in a part once it writes there again.
    ok('step', 'Set', '--at', 'Clock', '--says', 'Set the hour.');
    page = await device('plan.read', { project_id: project });
    assert.deepEqual(page.working['part/clock'].map((a) => a.session), [launched.session]);
    // Seen on this device by any way, an entry leaves the count.
    await device('plan.seen', { project_id: project, writes: page.unseen.filter((w) => w.at.startsWith('decided/')) });
    page = await device('plan.read', { project_id: project });
    assert.equal(page.puts[0].parts.find((p) => p.part === 'part/alarm'), undefined);
    step('the page says what the session put in each part, and where it works now');
    console.log('Same page service groundwork passed.');
  } finally {
    await core.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
