// “Same page”, 3.4: a project for the Rules view and the grouped Record. Eight rules of every kind (the person's own, the
// person's words short and long with typos, a proof, a record line, a file and line, two without a ground, one for the
// whole project), four assumptions, and a record with runs of 3, 9 and 10 lines whose second page holds the line that
// grounds a rule. The calls of the project are answered from this plan and every write is kept in `calls`.
const { fixture, now } = require('./craft-scenes.cjs');
const { outlinePlan } = require('./outline-fixture.cjs');

const you = { kind: 'person' }, claude = { kind: 'agent', agent: 'claude' }, codex = { kind: 'agent', agent: 'codex' };
const rule = (key, name, text, at, author, ground) => ({ agreement: 'unagreed',
  element: { key, name, text, pictures: [], author, body: { kind: 'decision', at, ...(ground ? { ground } : {}) } } });
const assumption = (key, name, text, at, author) => ({ agreement: 'unagreed',
  element: { key, name, text, pictures: [], author, body: { kind: 'assumption', at } } });

/** What the person typed, typos and all: five sentences, the middle three quoted as one. */
const LONG = 'Canvas or project trakcer is never ment to replace working and chatting in the terminal. an agent can ask me in the terminal in plain wrods. thats okay. my worry is giving it a tool to offload questions to user agents might start outsourcing their chain of thought to user so i dont even know if i want actions like agreeing or seen in there.';
const SHORT = 'those plans are agent agnostic so many agents can collaborate on this.';

const RULES = {
  own: 'decided/canvas-beside', long: 'decided/agent-asks', short: 'decided/plans-shared', proof: 'decided/bundle-edge',
  line: 'decided/pause-keeps', code: 'decided/stage-time', noneCues: 'decided/cue-order', noneClock: 'decided/clock-hours',
};

function rulesPlan(plan) {
  outlinePlan(plan);
  plan.items = plan.items.filter(i => i.element.body.kind !== 'decision');
  plan.items.push(
    { agreement: 'unagreed', element: { key: 'proof/timer/bundle', name: 'Bundle size', text: 'The notarised bundle was rejected at 9 MB.', pictures: [], author: codex,
      body: { kind: 'proof', part: 'part/timer', run: 'npm run bundle' } } },
    rule(RULES.own, 'Canvas beside', 'The canvas never replaces working and chatting in the terminal.', null, you),
    rule(RULES.long, 'Agent asks', 'An agent asks in its terminal, in plain words, and only what only the person can answer.', null, claude,
      { kind: 'said', words: LONG, thought: '0193a4b2-7c00-7000-8000-0000000000aa', when: now - 86400000 }),
    rule(RULES.short, 'Plans shared', 'A plan belongs to the project, and any agent can continue it.', 'part/cues', codex,
      { kind: 'said', words: SHORT }),
    rule(RULES.proof, 'Bundle edge', 'The notarised bundle stays under 9 MB.', 'part/timer', claude, { kind: 'because', evidence: 'proof/timer/bundle' }),
    rule(RULES.line, 'Pause keeps', 'Pause keeps the remaining time when the window closes.', 'part/timer', codex, { kind: 'because', evidence: 'record-rule' }),
    rule(RULES.code, 'Stage time', 'The timer reads the stage clock and never keeps its own time.', 'part/timer', claude, { kind: 'because', evidence: 'src/stage/clock.rs:88' }),
    rule(RULES.noneCues, 'Cue order', 'Cues stay in performance order, never in number order.', 'part/cues', claude),
    rule(RULES.noneClock, 'Clock hours', 'The clock shows 24 hours.', 'part/clock', codex),
    assumption('assumed/bell', 'Bell', 'The bell is assumed to carry over the orchestra.', 'flow/timer/count', claude),
    assumption('assumed/seconds', 'Seconds', 'The timer counts in whole seconds.', 'part/timer', codex),
    assumption('assumed/cues', 'Cues', 'A skipped cue keeps its number.', 'part/cues', claude),
    assumption('assumed/export', 'Export', 'The lighting desk reads comma separated values.', 'part/export', codex),
  );
  plan.unseen = [{ at: 'assumed/bell', record: 'record-run-0' }];
  plan.record_version = '1';
  return plan;
}

/** Newest first: 3 moves by the person, 9 changed details by Claude Code, one drawing, 10 raised points by Codex (the page
 *  ends inside them), then the line that grounds a rule and two older lines. */
function recordLines() {
  const line = (i, who, session, action, thing, tool, place, ago, extra = {}) => ({ id: 'record-' + i, when: now - ago, who, ...(session ? { session } : {}),
    action, thing, tool, place, decision: tool === 'Decision', replaces: null,
    blocks: [{ at: place, file: 'parts.md', previous: '## ' + thing, previous_after: null, written_digest: '0'.repeat(64) }], ...extra });
  const lines = [];
  for (let i = 0; i < 3; i++) lines.push(line(lines.length, 'you', undefined, 'moved', 'a note ' + (i + 1), 'Board', 'pin/' + i, 60000 * (i + 1)));
  for (let i = 0; i < 9; i++) lines.push(line(lines.length, 'claude', 's-claude', 'changed the detail of', 'Point ' + (i + 1), 'Challenge', 'challenge/' + i, 600000 + 60000 * i));
  lines.push(line(lines.length, 'codex', 's-codex', 'drew', 'the rehearsal sequence', 'Flow', 'part/timer', 1800000));
  for (let i = 0; i < 10; i++) lines.push(line(lines.length, 'codex', 's-codex', 'raised', 'Gap ' + (i + 1), 'Challenge', 'challenge/g' + i, 2400000 + 60000 * i));
  lines.push(line(lines.length, 'codex', 's-codex', 'decided', 'Pause keeps the remaining time when the window closes.', 'Decision', RULES.line, 3600000 * 2));
  lines[lines.length - 1].id = 'record-rule';
  // The rule was new: taking its write back removes it.
  lines[lines.length - 1].blocks[0].previous = null;
  lines.push(line(lines.length, 'you', undefined, 'changed', 'Cue sheet', 'Part', 'part/cues', 86400000));
  lines.push(line(lines.length, 'claude', 's-claude', 'added', 'the first rehearsal cue', 'Board', 'part/timer', 90000000));
  // Claude Code changed the bundle's rule from 10 MB to 9 MB: taking that write back brings the earlier sentence back.
  lines.push(line(lines.length, 'claude', 's-claude', 'decided', 'The notarised bundle stays under 9 MB.', 'Decision', RULES.proof, 90060000, {
    blocks: [{ at: RULES.proof, file: 'decided.md', previous: '## Bundle edge\nKey: decided/bundle-edge\nBy: claude\nAt: part/timer\nBecause: proof/timer/bundle\n\nThe notarised bundle stays under 10 MB.\n',
      previous_after: null, written_digest: '0'.repeat(64) }] }));
  lines[lines.length - 1].id = 'record-bundle';
  return lines;
}
const PAGE = 20;

/** The scene: `plan`, the fixture's calls, the records, and `calls`, every call the window made after the first read. */
function rulesScene() {
  const scene = fixture('normal', 'board');
  rulesPlan(scene.plan);
  const lines = recordLines();
  const calls = [];
  const answer = (name, args = {}) => {
    if (name === 'plan.record') {
      const from = args.before ? lines.findIndex(l => l.id === args.before) + 1 : 0;
      const page = lines.slice(from, from + PAGE);
      const rows = args.decisions ? lines.filter(l => l.decision) : page;
      return { lines: rows, next: args.decisions || from + PAGE >= lines.length ? null : page.at(-1).id };
    }
    if (['plan.write', 'plan.take_back', 'plan.board_write', 'plan.seen'].includes(name)) calls.push({ name, args });
    return scene.fixtureCall(name, args);
  };
  return { ...scene, fixtureCall: answer, calls, lines, RULES, LONG, SHORT };
}

module.exports = { rulesScene, RULES, LONG, SHORT };
