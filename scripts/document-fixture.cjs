// “Many views”, the Document: the canvas project (part-canvas-fixture.cjs) with what the whole project holds (its
// purpose, two vision lines, a rule on the person's words), a package, rules with and without a ground, an assumption,
// open points and questions, pins, Claude Code working in the Core, and the plan's one reading order as the service
// gives it (`document`, docs/build/document-service.md), here with the Core read second where the plan lists it last.
// The record holds one line per entry an agent wrote, newest first, in runs of one writer, twenty to a page.
const { fixture, now } = require('./craft-scenes.cjs');
const { canvasPlan, TIMER, CORE, CUES, FLOW, P } = require('./part-canvas-fixture.cjs');

const claude = { kind: 'agent', agent: 'claude' }, codex = { kind: 'agent', agent: 'codex' };
const entry = (key, name, text, body, author) => ({ agreement: 'unagreed', element: { key, name, text, body, pictures: [], author } });
/** The parts in the order the document reads them. */
const ORDER = [TIMER, CORE, CUES, 'part/clock', 'part/export'];
const SECTIONS = ['about', 'built', 'looks', 'pinned', 'rules', 'assumed', 'open', 'other'];

/** The reading order the service gives for this plan: the whole project, then each part, section by section; a canvas
 *  by its groups, each board's entries and the pins docked under it; the rest in plan order. */
function documentOf(plan) {
  const elements = new Map(plan.items.map((i) => [i.element.key, i.element]));
  const parts = new Set(ORDER);
  const partOf = (key, seen = new Set()) => {
    if (parts.has(key)) return key;
    if (!key || seen.has(key)) return '';
    seen.add(key);
    const e = elements.get(key);
    if (e) return partOf(e.body.part ?? e.body.at ?? '', seen);
    const item = plan.board.find((i) => i.key === key);
    if (item) return item.scope ?? partOf(item.part ?? '', seen);
    const canvas = plan.canvases.find((c) => c.boards.some((b) => b.key === key || b.drawing?.nodes.some((n) => n.key === key)));
    return canvas?.part ?? '';
  };
  const chapters = new Map([['', SECTIONS.map(() => [])], ...ORDER.map((p) => [p, SECTIONS.map(() => [])])]);
  const put = (part, key, section, board) =>
    chapters.get(part)[SECTIONS.indexOf(section)].push({ key, section, ...(board ? { group: board.group, board: board.key } : {}) });
  const listed = new Set();
  for (const c of plan.canvases) {
    const groups = [...new Set([...c.groups, ...c.boards.map((b) => b.group)])];
    for (const g of groups) for (const b of c.boards.filter((x) => x.group === g)) {
      for (const key of b.drawing ? b.drawing.nodes.filter((n) => n.role === 'entry').map((n) => n.key) : [b.key]) { listed.add(key); put(c.part, key, 'looks', b); }
      for (const i of plan.board.filter((x) => x.scope === c.part && x.part === b.key && x.pin && x.pin.body.kind !== 'line')) { listed.add(i.key); put(c.part, i.key, 'looks', b); }
    }
  }
  const questions = [];
  for (const { element: e } of plan.items) {
    const part = partOf(e.key), kind = e.body.kind;
    if (kind === 'group' || listed.has(e.key)) continue;
    if (kind === 'question') { questions.push([part, e.key]); continue; }
    const section = { purpose: 'about', vision: 'about', part: 'about', package: 'built', decision: 'rules', assumption: 'assumed', other: 'other' }[kind] ?? 'looks';
    put(part, e.key, section);
  }
  for (const i of plan.board) if (i.pin && i.pin.body.kind !== 'line' && !listed.has(i.key) && !i.title) put(partOf(i.key), i.key, 'pinned');
  for (const p of plan.challenges) if (p.resolution.state === 'open') put(p.part, 'challenge/' + p.id, 'open');
  for (const [part, key] of questions) put(part, key, 'open');
  return [...chapters].map(([part, sections]) => ({ ...(part ? { part } : {}), entries: sections.flat() })).filter((c) => c.part || c.entries.length);
}

/** One line per entry an agent wrote, newest first. */
function recordOf(plan) {
  const tools = { decision: 'Decision', assumption: 'Assumption', part: 'Part', state: 'States', component: 'Architecture', proof: 'Proof', step: 'Flow', package: 'Package', vision: 'Vision' };
  const lines = [];
  for (const { element: e } of plan.items) {
    if (e.author?.kind !== 'agent' || !tools[e.body.kind]) continue;
    const n = lines.length;
    lines.push({ id: 'record-doc-' + n, when: now - 60000 * (n + 1), who: e.author.agent, session: 's-' + e.author.agent, action: 'wrote', thing: e.text,
      tool: tools[e.body.kind], place: e.key, decision: e.body.kind === 'decision', replaces: null,
      blocks: [{ at: e.key, file: 'decided.md', previous: null, previous_after: null, written_digest: '0'.repeat(64) }] });
  }
  return lines;
}

function documentPlan(plan, records, folder) {
  canvasPlan(plan, records, folder);
  plan.items.splice(1, 0,
    entry('vision/for-whom', 'For whom', 'A stage manager who calls a rehearsal from the prompt desk.', { kind: 'vision' }, claude),
    entry('vision/done-when', 'Done when', 'Every cue of a run-through lands on time without a call from the desk.', { kind: 'vision' }, codex),
    entry('decided/one-clock', 'One clock', 'Every view of the rehearsal reads one clock.', { kind: 'decision', at: null, ground: { kind: 'said', words: 'there has to be one clock for the whole rehearsal' } }, claude),
  );
  plan.working = { [CORE]: [{ session: 's-claude', terminal: null, agent: 'claude' }] };
  plan.record_version = '1';
  plan.document = documentOf(plan);
  return plan;
}

/** The scene with its calls: `ctl.wake(plan)` delivers the next revision to the window's waiting read, the way an
 *  agent's write reaches it; `ctl.seen` keeps what the window marked as seen. */
function documentScene() {
  const scene = fixture('normal', 'board');
  documentPlan(scene.plan, scene.records, scene.project.folder);
  const lines = recordOf(scene.plan);
  const ctl = { seen: [], waiting: undefined, wake(next) { const go = this.waiting; this.waiting = undefined; go?.(next); } };
  const base = scene.fixtureCall;
  const call = (name, args = {}) => {
    if (name === 'plan.read' && args.since != null && !args.cursor)
      return new Promise((done) => { ctl.waiting = (next) => done({ ...next, rev: args.since + 1, record_version: String(args.since + 1) }); });
    if (name === 'plan.record') {
      const from = args.before ? lines.findIndex((l) => l.id === args.before) + 1 : 0;
      const page = (args.decisions ? lines.filter((l) => l.decision) : lines).slice(from, from + 20);
      return { lines: page, next: from + 20 >= lines.length ? null : page.at(-1).id };
    }
    if (name === 'plan.seen') ctl.seen.push(...args.writes.map((w) => w.at));
    return base(name, args);
  };
  return { ...scene, fixtureCall: call, ctl, lines, documentOf };
}

module.exports = { documentScene, documentOf, TIMER, CORE, CUES, FLOW, P };
