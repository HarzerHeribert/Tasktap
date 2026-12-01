// “Same page”, 3.3: two parts that open as canvases, on the outline's project (outline-fixture.cjs). The rehearsal
// timer has every board kind in three groups: two mocks and a text in Faces, a named flow in Flow, the states, the
// architecture and a proof in Inside; a tie between the hall's text and the flow and one between the flow and the proof; a
// text file docked under the flow; decisions, points and an assumption counted on boards and on the caption; and a
// decision placed as a title. The Core is a pure backend, as in the third target picture: its architecture with a
// protocol file docked under it, its lifetime and a proof that runs. The stage clock's states are too many to draw.
// The cue sheet shows pictures as they are (“Readable at every zoom”): a screenshot taken at double density, a drawing
// wider than the cap, a phone's long page, under sentences of one and two lines; seventeen rules on its caption; and
// a tie with words between its two drawings.
const zlib = require('node:zlib');
const { outlinePlan, outlinePoint } = require('./outline-fixture.cjs');

const codex = { kind: 'agent', agent: 'codex' }, claude = { kind: 'agent', agent: 'claude' }, you = { kind: 'person' };
const P = (n) => 'pin/0193a4b2-7c00-7000-8000-000000000' + n;
const TIMER = 'part/timer', CORE = 'part/core', CUES = 'part/cues', FLOW = 'flow/timer/from-the-cue-to-the-bell';
const entry = (key, name, text, body, author, pictures = []) => ({ agreement: 'unagreed', element: { key, name, text, body, pictures, author } });
const scoped = (key, scope, group, author, says, body, part = null) =>
  ({ key, x: 0, y: 0, part, scope, ...(group ? { group } : {}), pin: { agent: author.kind === 'agent' ? author.agent : null, author, says, body } });
const node = (key, name, role = 'entry', says = '') => ({ key, name, says, role });
const edge = (from, to, kind, says = '') => ({ from, to, kind, says });

const face = (digits, tone, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 190"><rect width="300" height="190" fill="#141416"/>` +
  `<text x="22" y="40" font-family="system-ui" font-size="13" fill="#8b8d94">Scene 2</text>` +
  `<text x="20" y="128" font-family="ui-monospace,monospace" font-size="62" fill="${tone}">${digits}</text>${extra}</svg>`;
/** A PNG of w by h pixels at `dpi`, drawn as a dark screen with rows of lighter bars, so that a picture shows. */
function png(w, h, dpi) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(8 + data.length + 4);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), 8 + data.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const phys = Buffer.alloc(9), ppm = Math.round(dpi / 0.0254);
  phys.writeUInt32BE(ppm, 0); phys.writeUInt32BE(ppm, 4); phys[8] = 1;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + 3 * w), bar = y % 48 >= 16 && y % 48 < 28;
    for (let x = 0; x < w; x++) {
      const side = x < w / 5, v = side ? 22 : bar && x % 400 < 300 ? 70 : 14;
      row[1 + 3 * x] = v; row[2 + 3 * x] = v; row[3 + 3 * x] = v + 3;
    }
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('pHYs', phys), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
const wide = '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1125" viewBox="0 0 1800 1125"><rect width="1800" height="1125" fill="#141416"/>' +
  Array.from({ length: 12 }, (_, n) => `<rect x="360" y="${80 + n * 80}" width="1300" height="44" rx="6" fill="#1d1e22"/><text x="390" y="${110 + n * 80}" font-family="system-ui" font-size="24" fill="#e6e6e8">Cue ${n + 1}</text>`).join('') +
  '<rect width="300" height="1125" fill="#101012"/></svg>';
const protocol = ['# Core protocol', '', 'The window and the menu bar icon reach the Core over a local socket.', ...Array.from({ length: 45 }, (_, i) => `Line ${i + 4}: one call and its answer.`)].join('\n');

/** The outline's plan, with the timer's inside and the Core added. */
function canvasPlan(plan, records, folder) {
  outlinePlan(plan);
  // The timer's states as the service writes them; the outline's older ones go.
  plan.items = plan.items.filter((i) => !i.element.key.startsWith('state/timer/'));
  for (const i of plan.items) if (i.element.body.kind === 'step' && i.element.body.part === TIMER) i.element.body.flow = 'From the cue to the bell';
  plan.items.push(
    entry('states/timer/running', 'Running', 'The digits count down.', { kind: 'state', part: TIMER, ties: [{ to: 'states/timer/paused', relation: 'leads-to', says: 'pause' }, { to: 'states/timer/over', relation: 'leads-to', says: 'zero passes' }] }, claude),
    entry('states/timer/paused', 'Paused', 'The digits hold and dim.', { kind: 'state', part: TIMER, ties: [{ to: 'states/timer/running', relation: 'leads-to', says: 'resume' }] }, claude),
    entry('states/timer/over', 'Over time', 'After zero the time counts up.', { kind: 'state', part: TIMER }, codex),
    entry('components/timer/face', 'Face', 'Draws the digits.', { kind: 'component', part: TIMER }, codex),
    entry('components/timer/clock-link', 'Clock link', 'Reads the stage clock.', { kind: 'component', part: TIMER, ties: [{ to: 'components/timer/face', relation: 'joins', says: 'feeds' }] }, codex),
    entry('proofs/timer/digits', 'Digits keep their width', 'Every time from 00:00 to 99:59 takes the same width.', { kind: 'proof', part: TIMER, run: 'npm test -- timer-digits' }, claude),
    entry('decided/timer/warn-tone', 'Warning tone', 'The last minute shows in the warning tone.',
      { kind: 'decision', at: 'flow/timer/warn', ground: { kind: 'said', words: 'make the last minute stand out in the warning colour.' } }, claude),
    entry('assumed/the-hall-is-quiet', 'The hall is quiet', 'The hall is quiet enough to hear the bell after zero.', { kind: 'assumption', at: 'states/timer/over' }, codex),
    entry('part/core', 'Core', 'The Core runs the agents and keeps the plan.', { kind: 'part' }, claude),
    entry('components/core/window', 'Workspace window', 'The window the person works in.', { kind: 'component', part: CORE, ties: [{ to: CORE, relation: 'joins', says: 'local' }] }, claude),
    entry('components/core/menu', 'Menu bar icon', 'The mark in the menu bar.', { kind: 'component', part: CORE, ties: [{ to: CORE, relation: 'joins', says: 'local' }] }, claude),
    entry('components/core/terminals', "Agents' terminals", 'The terminals agents run in.', { kind: 'component', part: CORE }, claude),
    entry('components/core/plan', 'Plan files', 'The plan in the project folder.', { kind: 'component', part: CORE }, claude),
    entry('components/core/records', 'Device records', 'What this device keeps.', { kind: 'component', part: CORE }, claude),
    entry('states/core/off', 'Not running', 'No Core runs.', { kind: 'state', part: CORE }, codex),
    entry('states/core/running', 'Running', 'A window or a task holds the Core.', { kind: 'state', part: CORE }, codex),
    entry('states/core/waiting', 'Waiting 60 s', 'Nothing holds the Core.', { kind: 'state', part: CORE }, codex),
    entry('proofs/core/reconnect', 'A window finds the running Core again', 'A window that opens again finds the Core that runs.', { kind: 'proof', part: CORE, run: 'cargo test reconnect' }, codex),
  );
  plan.board.push(
    { key: CORE, x: 1280, y: 240, part: null, pin: null },
    scoped(P('201'), TIMER, 'Faces', claude, 'Counting down', { kind: 'picture', file: 'face-count.svg' }),
    scoped(P('202'), TIMER, 'Faces', codex, 'Over time', { kind: 'picture', file: 'face-over.svg' }),
    scoped(P('203'), TIMER, 'Faces', claude, 'Hall measurements', { kind: 'note', file: 'hall.md', words: 'Row 20 hears the bell at 52 dB.\nThe orchestra peaks at 61 dB.\nThe last minute needs a cue the cast can see.' }),
    scoped(P('204'), TIMER, null, claude, 'How the digits keep their width',
      { kind: 'note', file: 'timer-digits.md', words: 'The digits use tabular figures so 1 and 8 take the same width.\nThe colon stands in its own box.\nsrc/timer/face.tsx:44 sets the font feature.' }, FLOW),
    scoped(P('205'), TIMER, null, claude, 'sets the cues', { kind: 'line', from: P('203'), to: FLOW, relation: 'leads-to' }),
    scoped(P('206'), TIMER, null, codex, 'checked by', { kind: 'line', from: FLOW, to: 'proofs/timer/digits', relation: 'joins' }),
    { key: 'decided/timer/bell', x: 0, y: 0, part: null, scope: TIMER, title: true, pin: null },
    scoped(P('301'), CORE, null, codex, 'The Core protocol', { kind: 'note', file: 'core-protocol.md', words: protocol }, 'architecture/core'),
  );
  plan.challenges.push(
    { id: outlinePoint(6), run: outlinePoint(9), part: TIMER, at: P('201'), kind: 'gap', agent: 'codex', resolution: { state: 'open' },
      words: 'Nothing says how the face reads from the back row.', detail: 'The digits are 62 px on the mock; the hall is 24 m deep.' },
  );
  plan.unseen.push({ at: P('202'), record: 'record-canvas-1' }, { at: 'states/timer/over', record: 'record-canvas-2' }, { at: 'decided/timer/warn-tone', record: 'record-canvas-3' });
  const steps = plan.items.filter((i) => i.element.body.kind === 'step' && i.element.body.part === TIMER).map((i) => i.element);
  plan.canvases = [
    { part: TIMER, groups: ['Faces', 'Flow', 'Inside'], boards: [
      { key: FLOW, kind: 'flow', name: 'From the cue to the bell', group: 'Flow', drawing: {
        nodes: steps.map((s) => node(s.key, s.name, 'entry', s.text)),
        edges: steps.slice(1).map((s, n) => edge(steps[n].key, s.key, 'next')) } },
      { key: 'states/timer', kind: 'states', name: 'States', group: 'Inside', drawing: {
        nodes: [node('states/timer/running', 'Running'), node('states/timer/paused', 'Paused'), node('states/timer/over', 'Over time')],
        edges: [edge('states/timer/running', 'states/timer/paused', 'leads-to', 'pause'), edge('states/timer/running', 'states/timer/over', 'leads-to', 'zero passes'),
          edge('states/timer/paused', 'states/timer/running', 'leads-to', 'resume')] } },
      { key: 'architecture/timer', kind: 'architecture', name: 'Architecture', group: 'Inside', drawing: {
        nodes: [node(TIMER, 'Rehearsal timer', 'subject'), node('components/timer/face', 'Face'), node('components/timer/clock-link', 'Clock link'), node('part/clock', 'Stage clock', 'neighbour')],
        edges: [edge('components/timer/clock-link', 'components/timer/face', 'joins', 'feeds'), edge(TIMER, 'part/clock', 'joins', 'reads the time')] } },
      { key: 'proofs/timer/digits', kind: 'proof', name: 'Digits keep their width', group: 'Inside' },
      { key: P('201'), kind: 'mock', name: 'Counting down', group: 'Faces' },
      { key: P('202'), kind: 'mock', name: 'Over time', group: 'Faces' },
      { key: P('203'), kind: 'text', name: 'Hall measurements', group: 'Faces' },
    ] },
    { part: CORE, groups: ['Architecture', 'States', 'Proofs'], boards: [
      { key: 'states/core', kind: 'states', name: 'How long the Core runs', group: 'States', drawing: {
        nodes: [node('states/core/off', 'Not running'), node('states/core/running', 'Running'), node('states/core/waiting', 'Waiting 60 s')],
        edges: [edge('states/core/off', 'states/core/running', 'leads-to', 'a window opens'), edge('states/core/running', 'states/core/waiting', 'leads-to', 'nothing left'),
          edge('states/core/waiting', 'states/core/running', 'leads-to', 'something starts'), edge('states/core/waiting', 'states/core/off', 'leads-to', '60 s pass')] } },
      { key: 'architecture/core', kind: 'architecture', name: 'What talks to the Core', group: 'Architecture', drawing: {
        nodes: [node(CORE, 'Core', 'subject'), node('components/core/window', 'Workspace window'), node('components/core/menu', 'Menu bar icon'),
          node('components/core/terminals', "Agents' terminals"), node('components/core/plan', 'Plan files'), node('components/core/records', 'Device records')],
        edges: [edge('components/core/window', CORE, 'joins', 'local'), edge('components/core/menu', CORE, 'joins', 'local'), edge(CORE, 'components/core/terminals', 'joins', 'runs'),
          edge(CORE, 'components/core/plan', 'joins', 'reads, writes'), edge(CORE, 'components/core/records', 'joins', 'keeps')] } },
      { key: 'proofs/core/reconnect', kind: 'proof', name: 'A window finds the running Core again', group: 'Proofs' },
    ] },
    // A diagram too large to read: the window refuses it in one sentence.
    { part: 'part/clock', groups: [], boards: [
      { key: 'states/clock', kind: 'states', name: 'States', group: 'States', drawing: {
        nodes: Array.from({ length: 26 }, (_, n) => node('states/clock/s' + n, 'State ' + (n + 1))),
        edges: Array.from({ length: 25 }, (_, n) => edge('states/clock/s' + n, 'states/clock/s' + (n + 1), 'leads-to', 'tick')) } },
    ] },
  ];
  // The cue sheet: its screens and two drawings with a tie, and seventeen rules on its caption.
  plan.items.push(
    entry('flow/cues/load', 'Load the sheet', 'The desk loads the cues of the scene.', { kind: 'step', part: CUES }, claude),
    entry('states/cues/ready', 'Ready', 'The next cue waits.', { kind: 'state', part: CUES, ties: [{ to: 'states/cues/running', relation: 'leads-to', says: 'go' }] }, claude),
    entry('states/cues/running', 'Running', 'A cue runs.', { kind: 'state', part: CUES, ties: [{ to: 'states/cues/ready', relation: 'leads-to', says: 'done' }] }, claude),
    ...Array.from({ length: 16 }, (_, n) => entry('decided/cues/rule-' + (n + 1), 'Rule ' + (n + 1), 'Cue rule number ' + (n + 1) + ' holds for every scene.', { kind: 'decision', at: CUES, ground: { kind: 'because', evidence: 'docs/cues.md:' + (n + 1) } }, claude)),
  );
  plan.board.push(
    scoped(P('401'), CUES, 'Screens', claude, 'The cue sheet at desktop width, taken at double density.', { kind: 'picture', file: 'cues-window.png' }),
    scoped(P('402'), CUES, 'Screens', codex, 'The cue sheet at desktop width, with the scene list at the left, the cues of the scene in performance order and the lighting desk\'s numbers beside each cue.', { kind: 'picture', file: 'cues-wide.svg' }),
    scoped(P('403'), CUES, 'Screens', claude, 'The cue sheet on a phone, the whole page.', { kind: 'picture', file: 'cues-phone.png' }),
    scoped(P('404'), CUES, null, claude, 'advances', { kind: 'line', from: 'states/cues', to: 'flow/cues', relation: 'leads-to' }),
    { key: P('405'), x: 0, y: 0, part: null, pin: { agent: 'claude', author: claude, says: 'reads the time', body: { kind: 'line', from: 'part/cues', to: 'part/clock', relation: 'leads-to' } } },
  );
  plan.canvases.push({ part: CUES, groups: ['Screens', 'Inside'], boards: [
    { key: 'flow/cues', kind: 'flow', name: 'Flow', group: 'Inside', drawing: { nodes: [node('flow/cues/next', 'Next cue'), node('flow/cues/load', 'Load the sheet')], edges: [edge('flow/cues/next', 'flow/cues/load', 'next')] } },
    { key: 'states/cues', kind: 'states', name: 'States', group: 'Inside', drawing: {
      nodes: [node('states/cues/ready', 'Ready'), node('states/cues/running', 'Running')],
      edges: [edge('states/cues/ready', 'states/cues/running', 'leads-to', 'go'), edge('states/cues/running', 'states/cues/ready', 'leads-to', 'done')] } },
    { key: P('401'), kind: 'mock', name: 'The cue sheet at desktop width, taken at double density.', group: 'Screens' },
    { key: P('402'), kind: 'mock', name: 'The cue sheet at desktop width, with the scene list at the left, the cues of the scene in performance order and the lighting desk\'s numbers beside each cue.', group: 'Screens' },
    { key: P('403'), kind: 'mock', name: 'The cue sheet on a phone, the whole page.', group: 'Screens' },
  ] });
  records.reads[folder + '/cues-window.png'] = { kind: 'png', b64: png(1800, 1100, 144).toString('base64') };
  records.reads[folder + '/cues-wide.svg'] = { kind: 'svg', text: wide };
  records.reads[folder + '/cues-phone.png'] = { kind: 'png', b64: png(390, 1300, 72).toString('base64') };
  records.reads[folder + '/face-count.svg'] = { kind: 'svg', text: face('04:12', '#f2f2f3') };
  records.reads[folder + '/face-over.svg'] = { kind: 'svg', text: face('+00:37', '#eab676') };
  return plan;
}

module.exports = { canvasPlan, TIMER, CORE, CUES, FLOW, P };
