// “Same page”, the whole round against a real service (tapped-work/briefs/same-page.md, section 3). A Tasktap service
// runs on a throwaway data folder, as in same-page-service.cjs and project-surface-check.cjs. The person types a task;
// the service launches two fixture sessions, Claude Code and Codex, and Claude Code's session writes with the real
// `tasktap project` command: a backend part with components and their ties, states with transitions, a proof, a text
// file docked under its architecture, a rule on a file line, a rule on a proof, an assumption and a point; the whole
// project's rules on the person's own typed words; then a part with mocks in named groups, a flow, a tie between two
// boards, a rule on the person's words and an assumption. Codex draws in a third part. Then the built window, beside
// those sessions' terminals: the strip under Claude Code's terminal says where it put things, Open beside opens that
// part as a canvas drawn from the service's own `canvases` at reading size, the paired task field's chip follows the
// canvas's selection and a badge's and a rule's Add to my message, a follow-up reaches the session as the person's words
// and one reference line, each board kind and the badges show, the Rules view shows each ground and its proof travels
// to its board, the cards show facts, the strip and the cards draw the same small pictures, and no stage word stands
// anywhere. --webkit runs WebKit; --pictures <dir> keeps the five situations of the target pictures, 1440 by 900 at
// device scale 2, as target-N-<engine>.png.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');

const name = engine.name();
const at = process.argv.indexOf('--pictures');
const pictures = at > 0 ? process.argv[at + 1] : '';
const VIEW = { width: 1440, height: 900 };
const step = (words) => console.log(name + ': ' + words);

/** What the person typed: the task, and the words the agents' rules quote. */
const TYPED = 'draw the menu bar icon\'s waiting state before you build it. the menu should name the agent that waits and its project. ' +
  'Canvas or project tracker is never meant to replace working and chatting in the terminal. an agent can ask me in the terminal in plain words. thats okay. ' +
  'if its a backend thing it would need a state diagram or architecture stuff.';
const svg = (body) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" rx="10" fill="#17181b"/>' + body + '</svg>';
const MOCKS = {
  'mark-waits.svg': svg('<rect x="40" y="40" width="160" height="40" rx="8" fill="#26272b"/><path d="M146 70l8-20" stroke="#fff" stroke-width="5"/><circle cx="157" cy="49" r="5" fill="#f5a524"/><circle cx="176" cy="60" r="6" fill="none" stroke="#999" stroke-width="2"/>'),
  'mark-idle.svg': svg('<rect x="40" y="40" width="160" height="40" rx="8" fill="#26272b"/><path d="M146 70l8-20" stroke="#fff" stroke-width="5"/><circle cx="176" cy="60" r="6" fill="none" stroke="#999" stroke-width="2"/>'),
  'mark-level.svg': svg('<rect x="40" y="40" width="160" height="40" rx="8" fill="#26272b"/><path d="M134 56v8M140 52v16M146 48v24M152 54v12" stroke="#fff" stroke-width="3"/><circle cx="176" cy="60" r="6" fill="none" stroke="#999" stroke-width="2"/>'),
  'menu.svg': svg('<circle cx="30" cy="26" r="5" fill="#f5a524"/><text x="44" y="31" fill="#fff" font-size="14" font-family="sans-serif">Claude Code</text><path d="M20 50h200M20 96h200" stroke="#333"/><text x="20" y="74" fill="#ddd" font-size="13" font-family="sans-serif">Open Tasktap</text><text x="20" y="114" fill="#ddd" font-size="13" font-family="sans-serif">Quit Tasktap</text>'),
  'board.svg': svg('<rect x="20" y="20" width="90" height="50" rx="6" fill="#26272b"/><rect x="130" y="20" width="90" height="80" rx="6" fill="#26272b"/>'),
  'part.svg': svg('<rect x="20" y="20" width="200" height="24" rx="6" fill="#26272b"/><rect x="20" y="56" width="140" height="12" rx="4" fill="#333"/>'),
  'list.svg': svg('<path d="M20 30h200M20 60h200M20 90h200" stroke="#444" stroke-width="6"/>'),
  'panes.svg': svg('<rect x="16" y="16" width="100" height="88" rx="6" fill="#26272b"/><rect x="124" y="16" width="100" height="88" rx="6" fill="#26272b"/>'),
};
const PROTOCOL = '# The Core protocol\n\n' + Array.from({ length: 46 }, (_, i) => 'Line ' + (i + 1) + ': a frame is a length, a kind and a body.').join('\n') + '\n';
const COPILOT = Array.from({ length: 200 }, (_, i) => i === 182 ? '    // Only Claude Code and Codex were ever run on Windows.' : '// line ' + (i + 1)).join('\n') + '\n';

/** The plan as the project folder holds it before any agent writes: six parts and one rule from before this round. */
function folder(root) {
  const plan = path.join(root, '.tasktap/project');
  fs.mkdirSync(plan, { recursive: true });
  const part = (n, key, text) => '## ' + n + '\nKey: part/' + key + '\n\n' + text + '\n';
  fs.writeFileSync(path.join(plan, 'parts.md'), '# Parts\n\n' + [
    part('Project surface', 'project-surface', 'The plan an agent and the person share.'),
    part('Core', 'core', 'The Core runs the agents and keeps the plan.'),
    part('Menu bar icon', 'menu-bar-icon', 'The mark in the menu bar says when a terminal waits.'),
    part('Workspace window', 'workspace-window', 'The window holds the terminals and the plan.'),
    part('Speech', 'speech', 'Words spoken become a task.'),
    part('Record', 'record', 'Who changed the plan, and when.'),
  ].join('\n'));
  fs.writeFileSync(path.join(plan, 'decided.md'), '# Decided\n\n## Cursor is supported from reading its code\nKey: decided/cursor-from-code\nBy: codex\nAt: part/core\n\nCursor is supported from reading its code, not from a run.\n');
  for (const [file, text] of Object.entries(MOCKS)) fs.writeFileSync(path.join(root, file), text);
  fs.writeFileSync(path.join(root, 'core-protocol.md'), PROTOCOL);
  fs.mkdirSync(path.join(root, 'src/agents'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/agents/copilot.rs'), COPILOT);
}

/** A v7-shaped id the service accepts, ordered by time. */
const uuid7 = () => {
  const hex = Date.now().toString(16).padStart(12, '0') + require('node:crypto').randomUUID().replace(/-/g, '').slice(12);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};


const E = (c, t) => '\x1b[' + c + 'm' + t + '\x1b[0m', bold = (t) => E('1', t), dim = (t) => E('2', t), violet = (t) => E('38;5;147', t);
/** What Claude Code's terminal shows: the task, where it put the plan, its work, and the one thing only the person
 *  can answer. */
const SCREEN_A = [
  dim('>') + ' draw the menu bar icon\'s waiting state before you build it',
  '',
  violet('●') + ' ' + bold('I put the plan for this in Menu bar icon:') + dim(' the three states of the mark,'),
  dim('  the menu a waiting agent opens, and the flow from a question to its terminal.'),
  '',
  violet('●') + dim(' Building the waiting state now.'),
  dim('  host/src/tray.rs  +41 -6'),
  '',
  '  ' + bold('One thing only you can answer:') + dim(' when an agent waits while you record,'),
  dim('  should the mark show your voice level or the amber point?'),
  '',
  dim('>') + ' ',
];
const SCREEN_B = [
  dim('>') + ' split panes on windows',
  '',
  dim('• ') + 'I put the two panes and how they split in Workspace window.',
  '',
  dim('>') + ' ',
];

/** A connection as a session's own command line has it, with the session's token. */
async function sessionCall(address, token, sockets) {
  const net = require('node:net'), { once } = require('node:events');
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
  await once(socket, 'connect');
  const hello = structuredClone(require('../core/proto/samples/hello.json'));
  Object.assign(hello, { role: 'cli', client: 'same-page-check', auth: { token }, abilities: [] });
  await request(hello);
  return (callName, args) => request({ t: 'call', id: next++, name: callName, args });
}

/** "Claude Code put 9 things, set 1 rule and made 1 assumption in Menu bar icon": the strip's words from the page. */
function putSentence(agent, puts, nameOf) {
  const sum = (f) => puts.parts.reduce((n, p) => n + p[f], 0), count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const did = [sum('things') && 'put ' + count(sum('things'), 'thing', 'things'), sum('rules') && 'set ' + count(sum('rules'), 'rule', 'rules'),
    sum('assumptions') && 'made ' + count(sum('assumptions'), 'assumption', 'assumptions')].filter(Boolean);
  const others = puts.parts.length - 1;
  return agent + ' ' + (did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did.at(-1) : did[0]) + ' in ' + nameOf(puts.parts[0].part) +
    (others ? ' and ' + count(others, 'other part', 'other parts') : '');
}

const scale = (page) => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.board-plane')).transform).a);
const rect = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const text = (l) => l.evaluate((e) => e.innerText.replace(/\s+/g, ' ').trim());
const texts = (l) => l.evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
/** The plane stands still for six frames, every picture has loaded and every diagram is drawn. */
const settle = (page) => page.evaluate(() => new Promise((done) => {
  let last = '', still = 0, n = 0;
  const tick = () => {
    const plane = document.querySelector('.board-plane');
    const now = plane ? getComputedStyle(plane).transform + '|' + [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top).join() : '';
    const ready = [...document.querySelectorAll('.board-plane img, .put-strip img, .part-card img')].every((i) => i.complete) && !document.querySelector('.canvas-diagram-wait');
    still = now === last && ready ? still + 1 : 0;
    last = now;
    if (still >= 6 || ++n > 400) done();
    else requestAnimationFrame(tick);
  };
  tick();
}));
async function photograph(page, label) {
  if (!pictures) return;
  fs.mkdirSync(pictures, { recursive: true });
  await settle(page);
  await page.waitForTimeout(300);
  const file = path.join(pictures, label + '-' + name + '.png');
  await page.screenshot({ path: file });
  console.log(file);
}
/** The stage ladder and the Agreed mark are drawn nowhere: no element, no word. */
async function noStages(page, where) {
  const found = await page.evaluate(() => ({
    elements: document.querySelectorAll('.stage-line,.stage-mark,.part-stage,.agreed-mark,.agreed-check,.side-stage,.part-marks').length,
    words: document.body.innerText.split(/\s+/),
  }));
  assert.equal(found.elements, 0, where + ': a stage mark or an Agreed mark is drawn');
  for (const word of ['Sketched', 'Tested', 'Agreed', 'Building', 'Vision']) assert.ok(!found.words.includes(word), where + ': the stage word "' + word + '" stands in the window');
}

main().catch((e) => { console.error(e); process.exitCode = 1; });

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'spc-'));
  const root = path.join(temp, 'tapped');
  folder(root);
  const records = scene('beside'), ids = records.ids, project = ids.projects.cuegrid;
  const core = await planService(temp);
  const device = core.rpc, sockets = [];
  try {
    await device('project.add', { id: project, folder: root });
    await device('fixture.clock', { now: Date.now() });
    const route = (agent) => ({ route: { confidence: 'clear', to: { project }, brief: 'Draw the waiting state', said: null }, refuse: null, unrecordable: false, pause: false, agent });
    // The person types a task; the service launches its session, which becomes ready and works.
    const launch = async (agent, words) => {
      await device('fixture.script', route(null));
      const thought = uuid7();
      await device('thought.capture', { id: thought, text: words, strokes: [], source: 'typed', mode: null, project_id: project, card_id: null, session_id: null, agent });
      const log = await device('fixture.script', route(null));
      const launched = log.launched.find((l) => l.thought === thought);
      assert.ok(launched, agent + '\'s task launched its session');
      const own = await sessionCall(core.address, launched.token, sockets);
      await own('session.event', { id: 'sp-' + agent + '-1', kind: 'ready' });
      await own('session.event', { id: 'sp-' + agent + '-2', kind: 'turn_started' });
      return { thought, agent, ...launched };
    };
    const claude = await launch('claude', TYPED);
    const codex = await launch('codex', 'split panes on windows');
    const cli = (who) => {
      const env = { PATH: process.env.PATH, TASKTAP_SOCKET: core.address, TASKTAP_TOKEN: who.token, HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') };
      return (...args) => {
        const out = spawnSync(core.exe, ['project', ...args], { cwd: root, env, encoding: 'utf8' });
        assert.equal(out.status, 0, args.join(' ') + ': ' + out.stderr);
        return out.stdout.trim();
      };
    };
    const A = cli(claude), B = cli(codex);
    const keyOf = (out) => out.match(/\((\S+)\)\.$/)[1];
    const placed = (out) => 'picture/' + out.match(/^Placed (\S+) on /)[1];

    // Claude Code draws the backend part: components and what talks to what, the Core's lifetime, a proof, a text file
    // docked under the architecture, two rules on evidence, an assumption and a point.
    A('component', 'Socket', '--at', 'Core', '--says', 'The socket every window and command reaches the Core through.');
    A('component', 'Agents\' terminals', '--at', 'Core', '--says', 'The Core runs each agent in a terminal.');
    A('component', 'Plan files', '--at', 'Core', '--says', 'The plan is kept as plain files in the project.');
    A('component', 'Device records', '--at', 'Core', '--says', 'What this device saw and wrote.');
    A('join', 'Socket', 'Agents\' terminals', '--as', 'joins', '--says', 'runs');
    A('join', 'Socket', 'Plan files', '--as', 'joins', '--says', 'reads, writes');
    A('join', 'Socket', 'Device records', '--as', 'joins', '--says', 'keeps');
    A('state', 'Not running', '--at', 'Core', '--says', 'No window has asked for the Core.');
    A('state', 'Running', '--at', 'Core', '--says', 'A window or a terminal holds the Core.');
    const waiting = keyOf(A('state', 'Waiting 60 s', '--at', 'Core', '--says', 'Nothing holds the Core, and it waits a minute.'));
    A('join', 'Not running', 'Running', '--as', 'leads-to', '--says', 'a window opens');
    A('join', 'Running', 'Waiting 60 s', '--as', 'leads-to', '--says', 'nothing left');
    A('join', 'Waiting 60 s', 'Running', '--as', 'leads-to', '--says', 'something starts');
    A('join', 'Waiting 60 s', 'Not running', '--as', 'leads-to', '--says', '60 s pass');
    const proof = keyOf(A('proof', 'Reconnect', '--at', 'Core', '--run', 'cargo test reconnect', '--says', 'A window finds the running Core again.'));
    const protocol = A('pin', '--file', 'core-protocol.md', '--at', 'architecture/core', '--says', 'The Core protocol');
    const onLine = keyOf(A('decide', '--at', 'Core', 'On Windows only Claude Code and Codex start.', '--because', 'src/agents/copilot.rs:183'));
    const onProof = keyOf(A('decide', '--at', 'Core', 'A window that opens again finds the Core that runs.', '--because', proof));
    A('assume', '--at', waiting, 'A minute is long enough for a window to come back.');
    A('challenge', 'unclear', '--at', waiting, '--says', 'Nothing says what a window that comes back after the minute finds.', '--detail', 'The Core stops at 60 s; a window that opens at 61 s starts a new Core.');
    // The whole project's rules, on the person's own typed words.
    const canvasRule = keyOf(A('decide', 'The canvas never replaces working and chatting in the terminal.', '--said', 'Canvas or project tracker is never meant to replace working and chatting in the terminal'));
    A('decide', 'An agent asks in its terminal, in plain words.', '--said', 'an agent can ask me in the terminal in plain words');
    A('decide', 'A backend part gets a state diagram or an architecture drawing.', '--said', 'if its a backend thing it would need a state diagram or architecture stuff');
    // The other parts, and what talks to what on the project board.
    A('show', 'board.svg', '--at', 'Project surface', '--says', 'The board with its parts.');
    A('show', 'part.svg', '--at', 'Project surface', '--says', 'A part opened as its canvas.');
    A('show', 'list.svg', '--at', 'Project surface', '--says', 'The List of the parts.');
    A('step', 'Open the part', '--at', 'Project surface', '--says', 'The person opens a part.');
    A('step', 'Read the boards', '--at', 'Project surface', '--says', 'The boards show what the agent drew.');
    A('step', 'Hold the key', '--at', 'Speech', '--says', 'The person holds the talk key.');
    A('step', 'Words appear', '--at', 'Speech', '--says', 'The spoken words become the task.');
    A('join', 'Project surface', 'Core', '--as', 'joins', '--says', 'reads');
    A('join', 'Project surface', 'Workspace window', '--as', 'joins', '--says', 'holds');
    A('join', 'Speech', 'Workspace window', '--as', 'joins', '--says', 'feeds');
    A('join', 'Workspace window', 'Core', '--as', 'joins', '--says', 'local');
    A('join', 'Menu bar icon', 'Core', '--as', 'joins', '--says', 'local');
    // The person's own rule, written in the window's way.
    let page = await device('plan.read', { project_id: project });
    await device('plan.write', { project_id: project, if_rev: page.rev, edit: { kind: 'write', after: null, element: {
      key: 'decided/plans-belong-to-the-project', name: 'A plan belongs to the project', text: 'A plan belongs to the project, and any agent can continue it.',
      body: { kind: 'decision', at: null }, pictures: [] } } });
    // Seen on this device: the strip then says only what follows.
    page = await device('plan.read', { project_id: project });
    await device('plan.seen', { project_id: project, writes: page.unseen });

    // Claude Code draws the menu bar icon: the waiting mark and the menu as mocks in named groups with the tie between
    // them, a rule on the person's words, an assumption, the flow from a question to its terminal with the two other
    // states of the mark shown before its last step.
    const waits = placed(A('show', 'mark-waits.svg', '--at', 'Menu bar icon', '--in', 'States', '--says', 'A terminal waits'));
    const menu = placed(A('show', 'menu.svg', '--at', 'Menu bar icon', '--in', 'Menu', '--says', 'The menu'));
    A('join', waits, menu, '--as', 'joins', '--says', 'opens');
    A('decide', '--at', 'Menu bar icon', 'The menu names the waiting agent and its project.', '--said', 'the menu should name the agent that waits and its project');
    const amber = keyOf(A('assume', '--at', 'Menu bar icon', 'The amber point stays while the person records.'));
    const flowName = 'From a question to its terminal';
    A('step', 'Agent asks', '--at', 'Menu bar icon', '--in', flowName, '--says', 'An agent asks in its terminal.');
    A('step', 'Mark turns amber', '--at', 'Menu bar icon', '--in', flowName, '--says', 'The mark in the menu bar turns amber.');
    A('step', 'Menu names it', '--at', 'Menu bar icon', '--in', flowName, '--says', 'The menu names the agent and its project.');
    A('show', 'mark-idle.svg', '--at', 'Menu bar icon', '--in', 'States', '--says', 'Nothing waits');
    A('show', 'mark-level.svg', '--at', 'Menu bar icon', '--in', 'States', '--says', 'The input level');
    const newest = keyOf(A('step', 'Terminal opens', '--at', 'Menu bar icon', '--in', flowName, '--says', 'The terminal comes to the front.'));
    // Codex draws where the panes go on Windows.
    B('show', 'panes.svg', '--at', 'Workspace window', '--says', 'Two panes side by side.');
    B('step', 'Split', '--at', 'Workspace window', '--says', 'The pane splits at the pointer.');
    B('step', 'Resize', '--at', 'Workspace window', '--says', 'The divider moves with the pointer.');
    page = await device('plan.read', { project_id: project });
    assert.equal(page.next, null);
    step('a real service holds what two fixture sessions wrote with the project command');

    // The window's records: the beside scene's two agents become the service's two sessions.
    const putsOf = (who) => page.puts.find((p) => p.session === who.session);
    const A_t = putsOf(claude)?.terminal, B_t = putsOf(codex)?.terminal;
    assert.ok(A_t && B_t, 'each session put something there: ' + JSON.stringify(page.puts));
    let json = JSON.stringify(records);
    for (const [from, to] of [[ids.timer.session, claude.session], [ids.timer.terminal, A_t], [ids.timer.thought, claude.thought],
      [ids.cues.session, codex.session], [ids.cues.terminal, B_t], [ids.cues.thought, codex.thought],
      ['Make the rehearsal timer readable on mobile', 'Waiting state of the menu bar icon'], ['Export the cue sheet as PDF', 'Split panes on Windows']]) json = json.split(from).join(to);
    const shown = JSON.parse(json);
    Object.assign(shown.projects.find((p) => p.id === project), { name: 'tapped', folder: root });
    shown.screens[A_t] = SCREEN_A.join('\n');
    shown.screens[B_t] = SCREEN_B.join('\n');
    shown.pictureFiles = true;
    delete shown.projectPlan;
    const nameOf = (key) => key ? page.items.find((i) => i.element.key === key)?.element.name ?? key : 'tapped';
    const ctx = { shown, project, page, root, device, core, claude, codex, A_t, B_t, newest, waits, menu, amber, flowName, proof, protocol, onLine, onProof, canvasRule, waiting,
      words: { A: putSentence('Claude Code', putsOf(claude), nameOf), B: putSentence('Codex', putsOf(codex), nameOf) } };

    const server = await serve(path.resolve(__dirname, '../ui/dist'));
    // A browser that cannot start must still let the page server go, or the check never ends.
    let browser;
    try {
      browser = await engine.launch();
      await terminalAndBeside(browser, server.url, ctx);
      await planAlone(browser, server.url, ctx);
    } finally {
      await browser?.close();
      await server.close();
    }
    console.log(name + ' passed the round against a real service.');
  } finally {
    for (const s of sockets) s.destroy();
    await core.close();
  }
}

/** A page of the built window whose plan calls reach the real service over a device connection of its own; picture
 *  files are read from the project folder. */
async function windowPage(browser, url, ctx, query = '') {
  const conn = await ctx.core.connect();
  const call = (n, a) => {
    if (n !== 'fixture.file') return conn(n, a);
    if (!a.path.startsWith(ctx.root)) return null;
    return { kind: a.path.endsWith('.svg') ? 'svg' : 'text', text: fs.readFileSync(a.path, 'utf8') };
  };
  const page = await open(browser, { label: 'workspace', records: ctx.shown, url, viewport: VIEW, dpr: pictures ? 2 : 1, projectFixture: call, query,
    init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(ctx.project) + ')' });
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
  return page;
}

/** 3.1 and 3.2: the strip under each session's terminal, Open beside, the canvas at reading size beside the
 *  terminal, the paired task field and its chips, and a follow-up the session receives. */
async function terminalAndBeside(browser, url, ctx) {
  const { project, A_t, B_t, claude } = ctx;
  const page = await windowPage(browser, url, ctx);
  try {
    await page.evaluate((p) => __ws.show(p), project);
    const strip = page.locator(`[data-puts="${A_t}"]`);
    await strip.waitFor();
    await settle(page);
    // The strip's written form: shown once the turn ends, held in its place (\`data-sizer\`) while the agent still writes,
    // when the strip says where it writes instead.
    const said = (t) => page.locator(`[data-puts="${t}"]`).evaluate((el) => {
      const written = el.querySelector('.put-form[data-sizer]') ?? el.querySelector('.put-form');
      return { state: el.dataset.state, shown: el.querySelector('.put-form:not([data-sizer]) .put-words').textContent.replace(/\s+/g, ' ').trim(),
        written: written.querySelector('.put-words').textContent.replace(/\s+/g, ' ').trim(), facts: [...written.querySelectorAll('.craft-facts > span')].map((s) => s.textContent) };
    });
    const sa = await said(A_t);
    assert.equal(sa.written, ctx.words.A, 'the strip says what the page says Claude Code put there');
    if (sa.state === 'writing') assert.match(sa.shown, /^Claude Code writes in \S/, 'while Claude Code still writes, the strip says where');
    // Four pictures shown in groups, four steps and the tie between two pictures: nine things, each counted once. The
    // part the pictures were shown on is written by each of those writes too, and is not a tenth (core/src/plan/record.rs).
    assert.match(ctx.words.A, /^Claude Code put 9 things, set 1 rule and made 1 assumption in Menu bar icon$/);
    const sb = await said(B_t);
    assert.equal(sb.written, ctx.words.B);
    assert.match(ctx.words.B, /^Codex put 3 things in Workspace window$/);
    // “Craft”: the agent's own mark in the tile instead of the kinds' pictures, and under the statement when it wrote and
    // its things by kind, the part they were put in not one of them; their counts add up to the statement's.
    const marks = (t) => page.locator(`[data-puts="${t}"] .craft-tile svg.amark`).count();
    const [fa, fb] = [sa.facts, sb.facts];
    const sum = (f) => f.slice(1).reduce((n, k) => n + Number(k.split(' ')[0]), 0);
    assert.match(fa[0], /^\d{1,2}:\d\d\s?[AP]M$/, 'when it wrote: ' + JSON.stringify(fa));
    assert.ok(fa.includes('4 steps') && fa.includes('4 pictures') && sum(fa) === 9, 'Claude Code\'s things by kind: ' + JSON.stringify(fa));
    assert.ok(sum(fb) === 3 && fb.includes('2 steps'), 'Codex\'s things by kind: ' + JSON.stringify(fb));
    assert.deepEqual([await marks(A_t), await marks(B_t), await strip.locator('.put-thumb, .kind-thumb').count()], [1, 1, 0], 'the agent\'s mark in the tile, no pictures of kinds');
    step('the strip under Claude Code\'s terminal says "' + ctx.words.A + '" with ' + fa.join(', ') + '; Codex\'s says "' + ctx.words.B + '" with ' + fb.join(', '));
    await photograph(page, 'target-1');

    // Open beside: Project at the terminal's right, paired; the part opens as its canvas, drawn from the service's
    // canvases, framed on the newest entry at reading size; the keyboard stays in the terminal.
    await strip.locator('button.put-key').click();
    await page.waitForFunction((p) => !!__ws.besideOf(p), project);
    assert.deepEqual(await page.evaluate((p) => __ws.besideOf(p), project), { terminal: A_t, session: claude.session });
    const home = await page.evaluate(([p, t]) => __ws.L.paneOf(__ws.layout(p), t)?.id, [project, A_t]);
    const plan = await page.evaluate((p) => __ws.L.paneOf(__ws.layout(p), 'project')?.id, project);
    const pane = page.locator(`.pane[data-pane="${plan}"]`);
    await pane.locator('.board-worktable[data-scope="part/menu-bar-icon"]').waitFor();
    await settle(page);
    assert.ok(await page.evaluate((h) => document.activeElement?.closest('.pane')?.dataset.pane === h && document.activeElement.matches('.xterm-helper-textarea'), home),
      'the keyboard stays in the terminal');
    const canvas = ctx.page.canvases.find((c) => c.part === 'part/menu-bar-icon');
    const drawn = await pane.locator('.board-plane > [data-board-key]').evaluateAll((els) => els.map((e) => e.dataset.boardKey));
    for (const b of canvas.boards) assert.ok(drawn.includes(b.key), 'the canvas draws the service\'s board ' + b.key + ' (' + b.kind + '): ' + JSON.stringify(drawn));
    assert.deepEqual(await texts(pane.locator('.canvas-group-label')).then((l) => l.map((t) => t.replace(/\s*\d+.*$/, ''))).then((l) => canvas.groups.filter((g) => l.includes(g))), canvas.groups,
      'the canvas names the service\'s groups ' + JSON.stringify(canvas.groups));
    assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), [ctx.newest], 'the newest entry is selected');
    const holder = canvas.boards.find((b) => b.drawing?.nodes.some((n) => n.key === ctx.newest)).key;
    const z = await scale(page), framed = await rect(pane.locator('.board-plane > [data-board-key="' + holder + '"]')), port = await rect(pane.locator('.project-board'));
    assert.ok(framed.x >= port.x - 1 && framed.x + framed.w <= port.x + port.w + 1 && framed.y >= port.y - 1 && framed.y + framed.h <= port.y + port.h + 1, 'the newest entry is in view');
    assert.ok(Math.abs(z - 1) < 1e-3 || (z < 1 && (framed.w / z > port.w - 32 || framed.h / z > port.h - 32)), 'the newest entry is framed at reading size, not fitted to everything: ' + z);
    for (const kind of ['mock', 'flow']) assert.ok(await pane.locator(`.canvas-board-frame[data-kind=${kind}]`).count() > 0, 'a ' + kind + ' board shows');
    assert.ok(await pane.locator('.canvas-board-frame[data-kind=mock] img').count() >= 4, 'the mocks show their pictures');
    // Read every step at the zoom that fits this pane.
    assert.deepEqual(await texts(pane.locator(`.board-plane > [data-board-key^="flow/"] .diagram-node .diagram-lines`)).then((l) => l.map((t) => t.replace(/\s+new$/, ''))),
      ['Agent asks', 'Mark turns amber', 'Menu names it', 'Terminal opens'], 'the flow shows its steps in order');
    step('Open beside pairs Project with the terminal and opens Menu bar icon as a canvas of the service\'s ' + canvas.boards.length + ' boards in ' + canvas.groups.join(', ') + ', at ' + z.toFixed(2) + ' on the newest entry; the keyboard stays in the terminal');

    // The paired task field: the agent and the terminal's title; the chip is what is selected on the canvas, the part
    // while nothing is.
    const field = pane.locator('.project-composer');
    await field.locator('form[data-beside]').waitFor();
    const chips = () => field.locator('.about-chip .about-name').allTextContents();
    assert.equal(await field.locator('.cap-agent .nm').textContent(), 'Claude Code');
    assert.equal(await field.locator('.cap-agent .tt').count(), 0, 'the agent\'s name stands alone, the task in its title');
    assert.match(await field.locator('.cap-agent').getAttribute('title'), / in Waiting state of the menu bar icon$/);
    assert.deepEqual(await chips(), ['Terminal opens'], 'the selected entry is the chip');
    await page.evaluate((p) => __ws.selectBoard(p, []), project);
    await page.waitForFunction(() => [...document.querySelectorAll('.project-composer .about-chip .about-name')].map((e) => e.textContent).join() === 'Menu bar icon');
    // The person selects the waiting mark and types what it should show: the situation of the second target picture.
    const input = field.locator('#capture-input');
    await page.evaluate(([p, k]) => __ws.selectBoard(p, [k]), [project, ctx.waits]);
    await page.waitForFunction(() => [...document.querySelectorAll('.project-composer .about-chip .about-name')].map((e) => e.textContent).join() === 'A terminal waits');
    await input.fill('show the level and keep the amber point beside it');
    assert.equal(await field.locator('button[type=submit] .capture-action').textContent(), 'Send to its terminal');
    await photograph(page, 'target-2');
    // Add to my message from a badge puts its entry in the field. The whole canvas comes into view first (F).
    await pane.locator('.project-board').focus();
    await page.keyboard.press('f');
    await settle(page);
    await pane.locator('.canvas-caption .canvas-badge[data-kind=assumption]').click();
    await pane.locator(`.canvas-entry[data-entry="${ctx.amber}"]`).getByRole('button', { name: 'Add to my message', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.project-composer .about-chip .about-name')].map((e) => e.textContent).join() === 'The amber point stays while the person records.');
    step('the paired field names Claude Code and its terminal; its chip is the selected board, the part with nothing selected, and the entry a badge adds to the person’s message');

    // A follow-up about a selected board: the session receives the person's words and one reference line.
    const thoughts = new Map();
    const observer = await ctx.core.connect((change) => { for (const s of change.sets) if (s.c === 'thoughts') for (const t of s.put ?? []) thoughts.set(t.id, t); });
    await observer('sub', { collections: ['thoughts'] });
    await page.keyboard.press('Escape');
    await page.evaluate(([p, k]) => __ws.selectBoard(p, [k]), [project, ctx.waits]);
    await page.waitForFunction(() => [...document.querySelectorAll('.project-composer .about-chip .about-name')].map((e) => e.textContent).join() === 'A terminal waits');
    assert.equal(await input.inputValue(), 'show the level and keep the amber point beside it', 'the words stay in the field');
    await input.press('Enter');
    await page.waitForFunction(() => window.__fake.sent?.text === 'show the level and keep the amber point beside it');
    const sent = await page.evaluate(() => window.__fake.sent);
    assert.deepEqual([sent.session_id, sent.about, sent.board_context], [claude.session, [ctx.waits], undefined]);
    let delivered;
    for (let i = 0; i < 100 && !delivered; i++) {
      const log = await ctx.device('fixture.script', { route: { confidence: 'clear', to: { project }, brief: 'Draw the waiting state', said: null }, refuse: null, unrecordable: false, pause: false, agent: null });
      if (log.delivered.includes(sent.id) && thoughts.get(sent.id)?.brief) delivered = thoughts.get(sent.id);
      else await new Promise((ok) => setTimeout(ok, 100));
    }
    assert.ok(delivered, 'the follow-up reached the session');
    assert.equal(delivered.brief, 'show the level and keep the amber point beside it\n\nAbout "A terminal waits" in Menu bar icon (tasktap project read --at "' + ctx.waits + '").',
      'the session receives the person\'s words and one reference line');
    step('a follow-up about the selected board reaches Claude Code\'s session as the person\'s words and one reference line');
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

/** 3.3 to 3.5 in the plan's own window: each board kind and the badges on the backend part, the Rules view with each
 *  ground and its proof that travels to its board, the cards' facts and their small pictures, and no stage word. */
async function planAlone(browser, url, ctx) {
  const { project } = ctx;
  const page = await windowPage(browser, url, ctx, '?project=' + project + '&tab=project');
  const card = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
  try {
    await page.locator('.project-board').waitFor();
    await card('part/core').waitFor();
    await settle(page);
    const facts = {
      'part/core': ['Core', '', '2 Diagrams 2 Rules 1 Proof 1 Open point', ''],
      'part/menu-bar-icon': ['Menu bar icon', 'Claude Code is working here', '4 Mockups 1 Flow 1 Rule', '+2'],
      'part/workspace-window': ['Workspace window', '3 new Codex is working here', '1 Mockup 1 Flow', ''],
      'part/project-surface': ['Project surface', '', '3 Mockups 1 Flow', ''],
      'part/speech': ['Speech', '', '1 Flow', ''],
    };
    for (const [key, [title, activity, counts, more]] of Object.entries(facts)) {
      assert.equal(await text(card(key).locator('.glance-name')), title);
      if (key === 'part/workspace-window') {
        const name = card(key).locator('.glance-name');
        const copied = await name.evaluate(el => {
          const range = document.createRange(), selection = getSelection();
          range.selectNodeContents(el);
          selection.removeAllRanges();
          selection.addRange(range);
          const words = selection.toString();
          selection.removeAllRanges();
          return words;
        });
        assert.equal(copied, title, 'Copy preserves the space in the wrapped part name');
        assert.equal(await card(key).getByRole('button', { name:title, exact:true }).count(), 1);
      }
      if (activity) assert.equal(await text(card(key).locator('.glance-line')), activity, title + ' activity');
      else assert.equal(await card(key).locator('.card-near .craft-facts').count(), 0, title + ' has a one-line head');
      assert.equal(await text(card(key).locator('.glance-counts')), counts, title + ' counts');
      assert.equal(await card(key).locator('.glance-more').count() ? await text(card(key).locator('.glance-more')) : '', more, title + ' remaining boards');
      assert.equal(await card(key).locator('.card-near .craft-tile .writer-mark').count(), 1, title + ' writer');
      const says = await card(key).locator('.glance-says').evaluate((e) => ({ text: e.textContent, whole: e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1 }));
      assert.ok(says.text.length > 10 && says.whole, title + ': the part\'s sentence stands whole: ' + says.text);
    }
    assert.equal(await card('part/record').locator('.glance[data-bare]').count(), 1, 'a part nobody drew for is its name and its sentence');
    assert.ok(await page.locator('.board-plane [data-edge]').count() >= 5, 'the arrows between parts stay');
    const thumbs = await page.locator('.part-card .glance-thumb').evaluateAll(els => els.map(e => ({
      kind: e.dataset.kind, width: e.offsetWidth, height: e.offsetHeight, foot: e.closest('.glance-foot')?.offsetWidth,
    })));
    for (const kind of ['flow', 'mock']) assert.ok(thumbs.some(t => t.kind === kind), 'a card shows a ' + kind);
    for (const t of thumbs) assert.ok(t.height === 54 && Math.abs(t.width - t.foot / 4) <= 2, t.kind + ' fills a quarter of its foot');
    await noStages(page, 'the project board');
    step('the cards show the writer, activity, counts in columns, whole sentences and flush picture cells');
    await photograph(page, 'target-5');

    // 3.3 on the backend part: the architecture with the part as its subject, the lifetime's states with their
    // transitions, the proof with Run, the protocol docked under the architecture, and the badges.
    await card('part/core').locator('.board-card').dblclick();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await settle(page);
    const board = (key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
    assert.equal(await board('architecture/core').locator('[data-node="part/core"]').getAttribute('data-role'), 'subject');
    for (const node of ['Socket', 'Agents\' terminals', 'Plan files', 'Device records', 'Workspace window', 'Menu bar icon', 'Project surface'])
      assert.ok((await text(board('architecture/core'))).includes(node), 'the architecture draws ' + node);
    for (const words of ['Not running', 'Running', 'Waiting 60 s', 'a window opens', 'nothing left', 'something starts', '60 s pass'])
      assert.ok((await text(board('states/core'))).includes(words), 'the states draw ' + words);
    // The drawing is one picture named after its board.
    assert.equal(await board('architecture/core').locator('figure.canvas-diagram').evaluate((f) => document.getElementById(f.getAttribute('aria-labelledby'))?.textContent), 'Architecture');
    assert.equal(await board(ctx.proof).locator('code').textContent(), 'cargo test reconnect');
    assert.equal(await board(ctx.proof).locator('.craft-key', { hasText: 'Run in a terminal' }).count(), 1);
    assert.equal(await page.locator('[data-dock-key="' + ctx.protocol + '"]').count(), 1, 'the protocol docks under the architecture');
    const badge = (key, kind) => board(key).locator('.canvas-badge[data-kind=' + kind + ']');
    assert.equal(await text(badge('states/core', 'assumption')), '1');
    assert.equal(await text(badge('states/core', 'point')), '1');
    // A neighbouring part the architecture draws keeps its own entries, and its changes, on its own canvas.
    assert.equal(await board('architecture/core').locator('.canvas-badge').count(), 0, 'Menu bar icon\'s rule and assumption count on Core\'s architecture');
    assert.equal(await board('architecture/core').locator('.canvas-new').count(), 0, 'Codex\'s change to Workspace window makes Core\'s architecture new');
    assert.equal(await text(page.locator('.canvas-caption .canvas-badge[data-kind=decision] .canvas-badge-count')), '3', 'the part\'s rules count on its caption, the one without a ground too');
    await noStages(page, 'the part\'s canvas');
    // Without a terminal beside it, the task field's chip on a canvas is the part while nothing is selected there and
    // the selected board otherwise.
    const chip = page.locator('.board-task-chip .selection-name');
    assert.equal(await chip.textContent(), 'Core');
    await page.evaluate(([p, k]) => __ws.selectBoard(p, [k]), [project, 'states/core']);
    await page.waitForFunction(() => document.querySelector('.board-task-chip .selection-name')?.textContent === 'States');
    await page.evaluate((p) => __ws.selectBoard(p, []), project);
    await page.waitForFunction(() => document.querySelector('.board-task-chip .selection-name')?.textContent === 'Core');
    step('Core opens as its canvas: the architecture with Core as subject, the states with their transitions, the proof with Run in a terminal, the protocol docked, and the badges; the task field\'s chip follows the canvas\'s selection');
    await photograph(page, 'target-3');
    await require('./part-list.cjs')(page);
    await page.locator('.part-worktable').waitFor();
    await noStages(page, 'the part\'s List');

    // 3.4: the Rules view, grouped by what each rule binds, with each ground; Add to my message; a proof travels to its
    // board.
    await page.keyboard.press('Escape');
    await page.locator('.project-board').waitFor();
    await page.locator('nav.plan-view-switch').getByRole('button', { name: 'Rules', exact: true }).click();
    const view = page.getByRole('region', { name: 'Rules', exact: true });
    await view.waitFor();
    const row = (key) => view.locator('.rule-row[data-key="' + key + '"]');
    // “Craft”: one surface per part; a rule without a ground stands last on its part's surface and says so.
    assert.deepEqual(await texts(view.locator('.rule-group > header')), ['Whole project 4', 'Core 3', 'Menu bar icon 1']);
    assert.equal(await text(row('decided/plans-belong-to-the-project').locator('.rule-ground .ground-who')), 'Your rule');
    assert.equal(await text(row(ctx.canvasRule).locator('.ground-who')), 'You said');
    assert.ok((await text(row(ctx.canvasRule).locator('.rule-quote'))).includes('Canvas or project tracker is never meant to replace working and chatting in the terminal.'),
      'the person\'s original typed words stand as the ground');
    assert.equal(await text(row(ctx.onLine).locator('.rule-ground')).then((t) => t.replace(/ new$/, '')), 'Proven src/agents/copilot.rs:183');
    assert.equal(await text(row(ctx.onProof).locator('.ground-who')), 'Proven');
    assert.equal(await row(ctx.onProof).locator('.ground-link').count(), 1, 'a proof is a link to its board');
    assert.equal(await text(view.locator('[data-ground=none] .rule-select')), 'Cursor is supported from reading its code, not from a run.');
    assert.equal(await text(view.locator('[data-ground=none] .rule-ground .ground-who')), 'No ground');
    assert.equal(await view.locator('[data-ground=none]').evaluate((r) => !r.nextElementSibling && r.closest('.rule-group').getAttribute('aria-label')), 'Core', 'A rule without a ground does not stand last on its part');
    await noStages(page, 'the Rules view');
    await photograph(page, 'target-4');
    await row(ctx.onLine).locator('.rule-select').click();
    await row(ctx.onLine).getByRole('button', { name: 'Add to my message', exact: true }).click();
    await page.locator('.board-task-chip').waitFor();
    assert.match(await text(page.locator('.board-task-chip')), /On Windows only Claude Code and Codex start\./, 'Add to my message puts the rule in the task field');
    // “Keys that say their outcome”, against the service: Claude Code's new rule is removed by its key, and the way back
    // puts it back as it was, from the record.
    const ruleNow = async () => (await ctx.device('plan.read', { project_id: project })).items.find((i) => i.element.key === ctx.onLine)?.element;
    const before = await ruleNow();
    const remove = row(ctx.onLine).locator('.rule-take-back');
    await remove.waitFor();
    assert.equal(await text(remove.locator('span')), 'Remove this rule');
    await remove.hover();
    assert.equal(await row(ctx.onLine).getAttribute('data-outcome'), 'leaves');
    await remove.click();
    const back = view.locator('.view-foot .way-back');
    await back.waitFor();
    assert.equal(await text(back.locator('.way-back-said')), 'Rule removed');
    assert.equal(await text(back.locator('.way-back-key span')), 'Put back the rule');
    await page.waitForFunction((k) => !document.querySelector('.rule-row[data-key="' + k + '"]'), ctx.onLine);
    assert.equal(await ruleNow(), undefined, 'the service still holds the removed rule');
    await back.locator('.way-back-key').click();
    await row(ctx.onLine).waitFor();
    assert.deepEqual(await ruleNow(), before, 'Put back the rule did not bring the rule back as it was');
    step('Remove this rule removes Claude Code\'s rule in the service and Put back the rule brings it back as it was');
    await row(ctx.onProof).locator('.ground-link').click();
    await page.locator('.board-worktable[data-scope="part/core"]').waitFor();
    await page.waitForFunction(([p, k]) => __board.selection(p).join() === k, [project, ctx.proof]);
    await settle(page);
    const proofAt = await rect(board(ctx.proof)), port = await rect(page.locator('.project-board'));
    assert.ok(proofAt.x >= port.x - 1 && proofAt.x + proofAt.w <= port.x + port.w + 1 && proofAt.y >= port.y - 1 && proofAt.y + proofAt.h <= port.y + port.h + 1, 'the proof\'s board is in view');
    step('the Rules view groups the rules with each ground, Add to my message puts a rule in the task field, and a proof travels to its board on Core\'s canvas');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('nav.plan-view-switch').getByRole('button', { name: 'List', exact: true }).click();
    await page.locator('.part-list table').waitFor();
    await noStages(page, 'the project\'s List');
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}
