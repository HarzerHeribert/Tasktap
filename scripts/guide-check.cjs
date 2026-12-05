// Check the directions people follow, including the controls and examples they can actually use, and that every
// document a person or an agent reads says what Align52 does now (docs/rebuild-plan.md, "Terminals first: the surface
// shows, it never asks"): agents work in terminals, the board shows what they write, the person changes anything and
// takes any change back, agents check each other, workers run in panes the person can see, and nothing waits for the
// person. No sentence tells the person to take, leave, agree, answer, keep or confirm as a step that work waits for.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');
const guide = read('site/docs/index.html');
const readme = read('README.md');
const product = read('site/index.html');
const manual = read('docs/project-command.md');
const plan = read('docs/rebuild-plan.md');
const words = html => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function section(id) {
  const match = guide.match(new RegExp('<section id="' + id + '"[^>]*>([\\s\\S]*?)</section>'));
  assert.ok(match, 'Missing guide section ' + id);
  return words(match[1]);
}
/** Everything a person reads about the product: the guide, the product page and the repository overview. */
const told = [['the guide', words(guide)], ['the product page', words(product)], ['the README', readme]];

/** Sentences of the gated build (inventory heading 9). Each would tell the person to take, leave, agree, answer, keep
 * or confirm before work goes on, or name a screen or setting that existed only for that. */
const GATES = [
  [/\bTake draft\b|\b(?:press|choose|Press|Choose)(?: the)? Take\b|\bTake (?:accepts|adds|or Leave)\b|waits for Take|before Take/, 'Take as a step'],
  [/\bLeave (?:removes|it)\b|\bLeave\b(?= the proposal)|\bor Leave\b/, 'Leave'],
  [/\bpropos(?:e|es|ed|al|als)\b/i, 'a proposal'],
  [/\bAgree\b|agreement key|[Aa]greed picture|until you agree|agree on or leave/, 'Agree as a step'],
  [/\bNeeds? you\b|\bneeds? you\b|what needs the person/, 'Needs you'],
  [/Answer opens|Answer in Align52|answer the question on Home|Answer a mark to record|Read answer back/, 'Answer on a plan question'],
  [/\b(?:choose|press|Choose|Press) Keep\b|\bKeep (?:brings|merges|advances|takes|succeeds|names)\b|Stop and keep|Keep or discard|until you choose Keep|changes to keep|\d+ to keep/, 'Keep as a step'],
  [/Show the plan first|Do the task and leave a note|Sending off work|Before ending a running session|Build without asking|Count down 10 s|Ask for confirmation|End at once/, 'an asking choice in Settings'],
  [/\bEarlier\b|Back to Home|\bWaits\b(?! on you)|Mark ready and review any marks/, 'a screen or heading that waited'],
];

test('no sentence tells the person to take, leave, agree, answer, keep or confirm before work goes on', () => {
  for (const [where, text] of told) {
    for (const [pattern, name] of GATES) {
      const found = pattern.exec(text);
      assert.ok(!found, `${where} still says ${name}: …${found && text.slice(Math.max(0, found.index - 60), found.index + 60)}…`);
    }
    // Home is gone. The one "Home" left is the example box in the board's shape reading.
    const home = /\bHome\b/.exec(text.replace(/"Home"/g, '').replace(/“Home”/g, ''));
    assert.ok(!home, `${where} still names Home: …${home && text.slice(Math.max(0, home.index - 60), home.index + 60)}…`);
    // A confirmation stays only for a discard, the person's own action on their own work.
    for (const m of text.matchAll(/confirm\w*/gi)) {
      const around = text.slice(Math.max(0, m.index - 60), m.index + 60);
      assert.match(around, /[Dd]iscard/, `${where} asks for a confirmation that is no discard: …${around}…`);
    }
  }
  assert.doesNotMatch(guide, /<b>(?:Keep|Take|Leave|Agree|Take draft|Propose draft|Change proposal|Point|Decide|Try|Pin)<\/b>/, 'a gate or word key named as a key in the guide');
});

test('the guide says what a person does with Align52 now', () => {
  const how = section('terminals-first');
  for (const name of ['Agents work in terminals', 'The board shows their plan', 'You change anything', 'Take back any change',
    'Agents check each other', 'Workers in plain sight', 'Nothing waits for you']) assert.ok(how.includes(name), name);
  assert.match(how, /unattended mode/);
  assert.match(section('first-package'), /terminal pane beside/);
  assert.match(section('first-package'), /Discard.{1,40}take the kept build back/);
  assert.match(section('workspace'), /Undo with the writer’s name restores the previous wording, and Remove takes away an added entry/);
  assert.match(how, /Remove this rule takes back an entry an agent added, and Undo Codex’s change restores the previous wording/);
  assert.match(section('workspace'), /Amber marks a terminal that waits at its agent’s prompt, and nothing else/);
  assert.match(section('questions'), /<code>align52 project question<\/code>|align52 project question/);
  assert.match(section('questions'), /waits for nobody/);
  assert.match(guide, /<a href="#terminals-first">How work goes<\/a>/);
});

test('the first-run directions use the actual project and role keys', () => {
  const welcome = read('ui/src/workspace/welcome.tsx');
  const first = welcome.match(/<Page title="([^"]+)" primary=\{\{label:"([^"]+)"/);
  assert.ok(section('capture').includes(first[1] + ' ' + first[2]));
  const roles = [...read('ui/src/workspace/agents.tsx').matchAll(/\['(draw|challenge|build|check)',\s*'([^']+)'\]/g)];
  assert.equal(roles.length, 4);
  for (const [, id, name] of roles) {
    const directions = id === 'check' ? section('workspace') : section('first-package');
    assert.ok(directions.includes(name), name);
  }
});

test('package directions distinguish a ready package from an ordinary task', () => {
  assert.match(section('first-package'), /Git repository with (?:at least )?one commit/i);
  assert.match(section('workspace'), /Fresh-eyes check.{1,120}(?:enabled|on)/i);
  assert.match(section('workspace'), /Press Result on the package/);
  assert.match(section('first-package'), /Press Build on the package or in the Build table/);
  assert.match(section('results'), /A copy when busy/);
  assert.match(section('results'), /keeps those changes when the task’s turn ends with the session idle and the merge is clean/);
});

test('Windows directions name the current commands and where Cursor takes a question', () => {
  const directions = section('windows');
  for (const key of ['Ctrl+Shift+J', 'Ctrl+Shift+K', 'Ctrl+Shift+L', 'Ctrl+Shift+M']) assert.ok(directions.includes(key), key);
  assert.doesNotMatch(directions, /Ctrl\+Shift\+G|L and G|other nine|Open workspace/i);
  assert.match(directions, /terminals wait at an agent’s prompt/);
  const cursor = [...guide.matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)]
    .find(([, agents]) => agents.split(', ').includes('Cursor'));
  assert.ok(cursor, 'Missing entry for Cursor');
  assert.match(cursor[2], /answer prompts in the agent’s terminal/i);
});

test('the guide names the selection and result in the places where a person reads them', () => {
  assert.doesNotMatch(section('models'), /model beneath the session name/);
  assert.match(section('models'), /same line|beside the session name/);
  assert.doesNotMatch(section('missing'), /Earlier|For later/);
  assert.doesNotMatch(guide, /A link in a terminal is one|How it works<|Open It Instead/);
});

test('an instruction to edit a plan entry says how the edit is saved', () => {
  assert.match(section('workspace'), /Double-click the part’s sentence, or select the sentence and press Return, to edit the sentence in place; Return saves and Escape cancels/);
  assert.match(section('workspace'), /one rail holds Select, Note, Pen, Picture, Connection, Flow, States, Look, Decision, Package and Challenge/);
  assert.doesNotMatch(section('workspace'), /Choose (?:Point|Change|Decide|Try)\b/);
});

test('the plan command example includes the program, command and argument value', () => {
  assert.match(guide, /<code>align52 project read --at "Clock"<\/code>/);
});

test('About names the update key for each platform', () => {
  const update = read('ui/src/workspace/update.tsx').match(/mac \? '([^']+)' : '([^']+)'/g);
  assert.ok(update?.includes("mac ? 'Install and restart' : 'Install'"));
  assert.match(section('settings'), /Install and restart on Mac or Install on Windows/);
});

test('the repository overview describes the running interface and the verification workflow', () => {
  for (const name of ['Board', 'List', 'Document', 'Rules', 'Record', 'Statistics', 'Prism', 'terminal', 'Take back', 'New session']) assert.ok(readme.includes(name), name);
  assert.doesNotMatch(readme, /holds no durable data|every push except|only Python left|For later|Settings › Models|Test assumption|Screen drawings/);
  const workflow = read('.github/workflows/verify-and-publish.yml');
  for (const branch of ['main', 'rebuild*']) {
    assert.ok(workflow.includes(branch) && readme.includes('`' + branch + '`'), branch);
  }
});

test('challengers read their frozen part and enabled rules, and the drawing agent answers', () => {
  assert.match(section('agents'), /challenger reads a frozen copy of the selected part and the enabled Behaviour rules/i);
  assert.doesNotMatch(section('agents'), /(?:each|every|all) project runs?.{0,60}purpose/i);
  assert.match(section('windows'), /built-in agents are Claude Code and Codex/);
  assert.match(section('first-package'), /The agent that drew the part answers each point/);
  assert.match(section('agents'), /own unattended mode/);
});

test('the guide follows the rehearsal task from its terminal to the changed files', () => {
  assert.match(section('questions'), /Choosing a prompt puts the keyboard in that terminal/);
  assert.match(section('terminals-first'), /The Result tab shows the files that changed/);
  assert.match(words(product), /You can see your agent’s plan before the screen exists\./);
  assert.match(words(product), /plan appears on a board beside its terminal/);
  assert.doesNotMatch(words(product) + words(guide), /·/);
});

test('the window, guide and overview use the same names for plan work', () => {
  for (const name of ['Test assumption', 'Screen drawings', 'Already settled', 'Left out', 'Reuse']) {
    assert.ok(words(guide).includes(name), name);
  }
  // “Same page”: the window draws no stage ladder; a part opens as a canvas of boards, Open the plan beside brings the
  // plan next to the terminal, and the Rules view lists the rules with their grounds. “Keys that say their outcome”: the
  // guide names the keys as the window does.
  for (const name of ['a canvas of boards', 'Open the plan beside', 'No ground', 'Add to my message', 'Close this point unanswered', 'Show what changed'])
    assert.ok(words(guide).includes(name), name);
  assert.doesNotMatch(words(guide), /Tell an agent|Place as title|Back to badge|offers Take back/);
  assert.doesNotMatch(words(guide), /Sketched, Drawn, Tested, Building and Built|Next picture|Draw answer|Tested stroke/);
  assert.doesNotMatch(words(guide) + readme, /\b(?:Try it|Just do it|Do it and note it|Show first|Not handling|Cleared first|Pieces to reuse|in Looks|lines taken|Sketched, Agreed)\b/);
});

test('the project command manual lists the write verbs and no gate', () => {
  const block = manual.split('```text\n')[1].split('\n```')[0].split('\n');
  for (const line of block.filter(l => !l.startsWith('  '))) assert.match(line, /^align52 project /, line);
  assert.doesNotMatch(block.join('\n'), /align52 project (?:propose|ask|wait)\b/);
  for (const verb of ['purpose', 'vision', 'part', 'step', 'state', 'look', 'change', 'decide', 'question', 'remove', 'agree', 'take-back',
    'challenge start', 'challenge answer', 'challenge aside', 'challenge try', 'challenge reopen', 'package', 'ready', 'board', '--as'])
    assert.ok(block.some(l => l.startsWith('align52 project ' + verb + ' ')), verb);
  for (const said of ['Wrote <name> (<key>).', 'Took back <record-id> (<key>).', 'Removed <key>.', 'Marked agreed on <key>.', 'Cleared agreement on <key>.',
    'Recorded the challenge action.', 'This record has no write to take back.', 'The entry changed after this write. Read its record.',
    'Name the outside agent with align52 project --as <agent> <command>.', 'Placed <file> on <key>.'])
    assert.ok(manual.includes(said), said);
  assert.doesNotMatch(manual, /Pass the printed picture path to wait|pending proposal|until Take|Take or Leave|waits for Take|The project question ended without an answer|Ask the person|under Waits/);
  assert.match(manual, /Nothing the command does waits for the person/);
});

test('the plan of record ends with the realignment and every superseded passage points to it', () => {
  const heads = [...plan.matchAll(/^## (.+)$/gm)].map(m => m[1]);
  assert.equal(heads.at(-1), 'Terminals first: the surface shows, it never asks (2026-11-28)');
  const last = plan.split('## Terminals first: the surface shows, it never asks (2026-11-28)')[1];
  const numbered = (heading) => (last.split(heading)[1].split('\n### ')[0].match(/^\d+\. \*\*/gm) || []).length;
  assert.equal(numbered('### Eleven rules'), 11);
  assert.equal(numbered('### The lead\'s thirteen decisions'), 13);
  for (const rule of ['The five powers', 'proposal', 'Agreement before Build', 'Home: Needs you', 'The asking choices in Behaviour'])
    assert.ok(last.includes(rule), rule);
  const pointers = plan.split('## Terminals first')[0].match(/\*Superseded on 2026-11-28 by \[Terminals first\]\(#terminals-first-the-surface-shows-it-never-asks-2026-11-28\): [^*]+\*/g) || [];
  assert.ok(pointers.length >= 40, pointers.length + ' pointers');
  assert.match(plan.split('## Powers over the plan')[1].split('\n## ')[0], /Superseded on 2026-11-28/);
  assert.match(plan.split('\n## Home\n')[1].split('\n## ')[0], /Superseded on 2026-11-28/);
});

test('the rule books say amber means a terminal waits and name the rules of the realignment', () => {
  const rules = read('docs/ui-rules.md'), handbook = read('docs/ui-handbook.md');
  for (const book of [rules, handbook]) {
    assert.match(book, /amber[^.]{0,60}terminal waits|terminal waits[^.]{0,60}(?:accent|amber)|accent colour that means "a terminal waits/i);
    assert.doesNotMatch(book, /amber (?:only )?where (?:someone needs to act|the person is needed)|means "needs you"|unless Behaviour asks|band on Home|Home band|confirmation popup or immediate ending/);
  }
  assert.match(rules, /ring’s hover hint and accessible name identify the recipient/);
  assert.match(handbook, /queued change and a difference from a shown picture/);
  for (const rule of ['**Never ask.**', '**Visible workers.**', '**Marked until seen.**', '**One rail.**']) assert.ok(rules.includes(rule), rule);
  for (const rule of ['**The surface shows; it never asks.**', '**An agent\'s write holds at once and is marked.**', '**A worker is always visible.**', '**One system in one place.**'])
    assert.ok(handbook.includes(rule), rule);
});

test('the guide describes a live mark and the current selection command', () => {
  assert.match(words(guide), /Press a terminal agent’s mark to open its pane/);
  assert.match(words(guide), /three seconds after the work ends/);
  assert.match(manual,/align52 project where/);
  assert.match(words(guide),/align52 project where/);
});
