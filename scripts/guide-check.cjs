// Check the directions people follow, including the controls and examples they can actually use.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');
const guide = read('site/docs/index.html');
const readme = read('README.md');
const words = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
function section(id) {
  const match = guide.match(new RegExp('<section id="' + id + '"[^>]*>([\\s\\S]*?)</section>'));
  assert.ok(match, 'Missing guide section ' + id);
  return words(match[1]);
}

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
});

test('Windows directions name the current commands and where Cursor takes a question', () => {
  const directions = section('windows');
  for (const key of ['Ctrl+Shift+J', 'Ctrl+Shift+K', 'Ctrl+Shift+L', 'Ctrl+Shift+M']) assert.ok(directions.includes(key), key);
  assert.doesNotMatch(directions, /Ctrl\+Shift\+G|L and G|other nine|Open workspace/i);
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

test('an instruction to edit or propose a plan entry includes the key that submits the form', () => {
  assert.match(section('workspace'), /Choose Change to edit a plan entry and Save/);
  assert.match(section('workspace'), /Choose Try to edit a draft, then Propose draft/);
  assert.match(section('workspace'), /Choose Point.{1,65}then press Pin/);
});

test('the plan command example includes the program, command and argument value', () => {
  assert.match(guide, /<code>tasktap project read --at "Clock"<\/code>/);
});

test('About names the update key for each platform', () => {
  const update = read('ui/src/workspace/update.tsx').match(/mac \? '([^']+)' : '([^']+)'/g);
  assert.ok(update?.includes("mac ? 'Install and restart' : 'Install'"));
  assert.match(section('settings'), /Install and restart on Mac or Install on Windows/);
});

test('the repository overview describes the running interface and the verification workflow', () => {
  for (const name of ['Vision', 'Plan', 'Build', 'Prism']) assert.ok(readme.includes(name), name);
  assert.doesNotMatch(readme, /notch panel|holds no durable data|every push except|only Python left/);
  const workflow = read('.github/workflows/verify-and-publish.yml');
  for (const branch of ['main', 'rebuild*']) {
    assert.ok(workflow.includes(branch) && readme.includes('`' + branch + '`'), branch);
  }
});

test('challengers read their frozen part and enabled rules', () => {
  assert.match(section('agents'), /challenger reads a frozen copy of the selected part and the enabled Behaviour rules/i);
  assert.doesNotMatch(section('agents'), /(?:each|every|all) project runs?.{0,60}purpose/i);
  assert.match(section('windows'), /built-in agents are Claude Code and Codex/);
});

test('the public story and guide open waiting items in Tasktap', () => {
  assert.match(section('questions'), /count to open the first waiting item in the Tasktap workspace/);
  const product = words(read('site/index.html'));
  assert.match(product, /The count opens the question\. Answer in Tasktap\./);
  assert.doesNotMatch(product + words(guide), /·/);
});

test('the window, guide and overview use the same names for plan work', () => {
  for (const name of ['Test assumption', 'Screen drawings', 'Already settled', 'Left out', 'Reuse',
    'Show the plan first', 'Do the task and leave a note', 'Do the task']) {
    assert.ok(words(guide).includes(name), name);
    assert.ok(readme.includes(name), name);
  }
  assert.doesNotMatch(words(guide) + readme, /\b(?:Try it|Just do it|Do it and note it|Show first|Not handling|Cleared first|Pieces to reuse|in Looks)\b/);
});
