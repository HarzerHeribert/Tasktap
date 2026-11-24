import test from 'node:test';
import assert from 'node:assert/strict';
import type {Thought} from '../../core/proto/protocol.ts';
import {agentState,listed,ownAgentLacks,letters,lettersOf,briefOf,ring,clock,into,middle} from './way.ts';

test('an agent\'s row says what its own commands said, and when, and never more', () => {
  const row = (o: object = {}) => ({ supported: true, installed: true, checks: true, signed_in: null as boolean | null, stale: false, checked: 0, ...o });
  const says = (o: object, looking = false) => agentState(row(o), looking, '2 h ago');
  assert.equal(says({ supported: false, installed: false }), 'does not run on this system yet');
  assert.equal(says({ installed: false, signed_in: true }), 'not installed');
  // Nothing of it runs as the app starts: until it is asked, nothing is known, and the row says so.
  assert.equal(says({}), 'not checked yet');
  assert.equal(says({}, true), 'checking…');
  assert.equal(says({ signed_in: true, checked: 9 }), 'signed in');
  assert.equal(says({ signed_in: false, checked: 9 }), 'not signed in');
  // What a core before this one kept, or what stands because it could not say this time, has its age.
  assert.equal(says({ signed_in: true, checked: 9, stale: true }), 'signed in when last checked, 2 h ago');
  assert.equal(says({ signed_in: false, checked: 9, stale: true }, true), 'not signed in when last checked, 2 h ago');
  assert.equal(says({ checked: 9 }), 'sign-in could not be checked');
  // One with no command that says whether it has a key is never asked, and never shown as signed in or out.
  assert.equal(says({ checks: false, checked: 9 }, true), 'sign-in not checked');
});

test('the Composer\'s list offers every agent that is here and runs on this system, in the core\'s order, and narrows by what is typed', () => {
  const a = (id: string, name: string, o: object = {}) => ({ id, name, installed: true, supported: true, signed_in: true as boolean | null, ...o });
  const ids = (x: { id: string }[]) => x.map((r) => r.id).join(' ');
  const all = [a('claude', 'Claude Code'), a('codex', 'Codex', { signed_in: false }), a('agy', 'Antigravity', { installed: false }), a('pi', 'Pi', { supported: false }), a('aider', 'Aider', { signed_in: null }),
    a('opencode', 'OpenCode'), a('qwen', 'Qwen Code'), a('gemini', 'Gemini CLI')];
  // Signed out is listed (its row leads to where it is signed in); not here, or not for this system, is not.
  assert.equal(ids(listed(all, (x) => x.name)), 'claude codex aider opencode qwen gemini');
  // Typing narrows by name or id, whatever the case: a name that begins with it first, then one with a word that does,
  // then the rest that hold it (the review: "co" chose Claude Code over Codex).
  assert.equal(ids(listed(all, (x) => x.name, 'CODE')), 'codex claude qwen opencode');
  assert.equal(ids(listed(all, (x) => x.name, 'co')), 'codex claude qwen opencode');
  assert.equal(ids(listed(all, (x) => x.name, 'gem')), 'gemini');
  assert.equal(ids(listed(all, (x) => x.name, 'nothing')), '');
  assert.equal(ids(listed([], (x: { id: string; name: string; installed: boolean; supported: boolean }) => x.name)), '');
});

test('the form for an agent of the person\'s own says what its command lacks, in the core\'s words', () => {
  assert.equal(ownAgentLacks('Goose', 'goose run -t {prompt}'), '');
  assert.equal(ownAgentLacks('Goose', '"/Applications/My Tool/run" \'do: {prompt}\''), '');
  assert.equal(ownAgentLacks(' ', 'goose {prompt}'), 'Give the agent a name of up to 40 characters');
  assert.equal(ownAgentLacks('x'.repeat(41), 'goose {prompt}'), 'Give the agent a name of up to 40 characters');
  assert.equal(ownAgentLacks('Goose', '  '), 'Goose needs a command');
  assert.equal(ownAgentLacks('Goose', '{prompt}'), 'The command of Goose needs a program before {prompt}');
  assert.equal(ownAgentLacks('Goose', 'goose run'), 'The command of Goose needs {prompt} where the task goes');
});

test('the two letters of a ring are no two agents alike', () => {
  assert.deepEqual(['agy', 'pi', 'opencode', 'cursor-agent', 'x'].map(letters), ['Ag', 'Pi', 'Op', 'CA', 'X']);
  // Alone, each shows its own.
  assert.deepEqual([...lettersOf(['agy', 'pi', 'opencode']).values()], ['Ag', 'Pi', 'Op']);
  // Where a later one's are taken, it keeps its first letter and takes its next letter that is free.
  assert.deepEqual([...lettersOf(['copilot', 'codex', 'cody', 'co']).entries()], [['copilot', 'Co'], ['codex', 'Cd'], ['cody', 'Cy'], ['co', 'Co']]);
  assert.deepEqual([...lettersOf(['crush', 'cline', 'crow']).values()], ['Cr', 'Cl', 'Co']);
  // A ring too small for two letters shows one, and still no two agents the same.
  assert.deepEqual([...lettersOf(['agy', 'pi', 'opencode'], true).values()], ['A', 'P', 'O']);
  assert.deepEqual([...lettersOf(['agy', 'aider', 'amp'], true).values()], ['A', 'I', 'M']);
});

test('the brief shows only when it says the words differently', () => {
  assert.equal(briefOf({ text: 'Fix the header.', brief: 'fix the header' }), null);
  assert.equal(briefOf({ text: 'Fix the header', brief: null }), null);
  assert.equal(briefOf({ text: 'äh, also der Header, der soll, nee, der muss einzeilig bleiben', brief: 'Der Header muss einzeilig bleiben.' }), 'Der Header muss einzeilig bleiben.');
});

test('a ring counts what its agent works on, and asking is its state, not part of the count', () => {
  const ts = [
    { agent: 'claude', status: 'working', mode: 'ask' }, { agent: 'claude', status: 'working', mode: 'ask' }, { agent: 'claude', status: 'needs_you', mode: 'ask' },
    { agent: 'codex', status: 'needs_you', mode: 'ask' }, { agent: 'codex', status: 'done', mode: 'ask' }, { agent: 'claude', status: 'captured', mode: 'note' },
  ] as Thought[];
  const asking = (a: string) => a === 'claude' || a === 'codex';
  assert.deepEqual(ring({ id: 'claude', signed_in: true }, ts, asking), { n: 2, s: 'asks' });
  assert.deepEqual(ring({ id: 'codex', signed_in: true }, ts, asking), { n: 0, s: 'asks' });
  assert.deepEqual(ring({ id: 'claude', signed_in: true }, ts, () => false), { n: 2, s: 'working' });
  assert.deepEqual(ring({ id: 'codex', signed_in: true }, ts, () => false), { n: 0, s: '' });
  assert.deepEqual(ring({ id: 'codex', signed_in: false }, ts, asking), { n: 0, s: 'off' });
});

test('a recording shows its time after a few seconds and its limit as it nears', () => {
  assert.deepEqual([0, 4.9, 5, 67, 269, 270, 299, 304].map((s) => clock(s, 300)), ['', '', '0:05', '1:07', '4:29', '4:30 of 5:00', '4:59 of 5:00', '5:00 of 5:00']);
});

test('heard words go in at the caret, set off from what is beside them', () => {
  assert.deepEqual(into('', 0, 0, 'Der Header bleibt einzeilig'), { text: 'Der Header bleibt einzeilig', caret: 27 });
  assert.deepEqual(into('Fix the header', 14, 14, 'and keep the logo'), { text: 'Fix the header and keep the logo', caret: 32 });
  assert.deepEqual(into('Fix  now.', 4, 4, ' the header '), { text: 'Fix the header now.', caret: 14 });
  assert.deepEqual(into('Fix it, please', 4, 6, 'the header'), { text: 'Fix the header, please', caret: 14 });
});

test('a project name too long for its column is cut in the middle', () => {
  assert.equal(middle('cuegrid'), 'cuegrid');
  assert.equal(middle('a'.repeat(24)), 'a'.repeat(24));
  const cut = middle('harbormaster-tide-tables-backend-v2');
  assert.equal([...cut].length, 24);
  assert.equal(cut, 'harbormaster…-backend-v2');
});
