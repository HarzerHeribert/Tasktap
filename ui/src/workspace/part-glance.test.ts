// What a part's card says (part-glance.ts): counts by kind in plain words, thumbnails, who is working, what is new.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { countWords, glanceOf, projectFacts, workingWords } from './part-glance.ts';

const element = (key: string, body: object, author: object = { kind: 'agent', agent: 'claude' }) => ({ agreement: 'unagreed', element: { key, name: key, text: '', body, pictures: [], author } });
const page = {
  project_id: 'p', rev: 1, next: null,
  items: [
    element('part/a', { kind: 'part' }), element('part/b', { kind: 'part' }), element('part/c', { kind: 'part' }),
    element('step/a/1', { kind: 'step', part: 'part/a' }),
    element('rule/a/1', { kind: 'decision', at: 'part/a', ground: { kind: 'because', evidence: 'x' } }),
    element('rule/a/2', { kind: 'decision', at: 'part/a' }, { kind: 'person' }),
    element('rule/a/3', { kind: 'decision', at: 'part/a' }),
  ],
  board: [{ key: 'pin/1', x: 0, y: 0, part: null, scope: 'part/a', pin: { says: 'Pinned', body: { kind: 'picture', file: 'pinned.svg' } } }],
  canvases: [{ part: 'part/a', groups: [], boards: [
    { key: 'flow/a', kind: 'flow', name: 'Flow', group: 'Flow' }, { key: 'states/a', kind: 'states', name: 'States', group: 'States' },
    { key: 'architecture/a', kind: 'architecture', name: 'Parts', group: 'Architecture' }, { key: 'proof/a/x', kind: 'proof', name: 'Proof', group: 'Proofs' },
    { key: 'picture/one.svg', kind: 'mock', name: 'One', group: 'Mocks' }, { key: 'pin/1', kind: 'mock', name: 'Pinned', group: 'Mocks' },
  ] }, { part: 'part/b', groups: [], boards: [{ key: 'flow/b', kind: 'flow', name: 'Flow', group: 'Flow' }] }],
  working: { 'part/a': [{ session: 's1', terminal: null, agent: 'claude' }, { session: 's2', terminal: null, agent: 'claude' }], 'part/b': [{ session: 's3', terminal: null, agent: 'codex' }] },
  unseen: [{ at: 'step/a/1', record: 'r1' }, { at: 'step/a/1', record: 'r2' }, { at: 'pin/1', record: 'r3' }, { at: 'flow/b', record: 'r4' }],
} as unknown as PlanPage;

test('counts by kind in plain words, rules only when they bind', () => {
  const g = glanceOf(page, 'part/a');
  assert.equal(countWords(g.counts), '2 mockups, 1 flow, 2 diagrams, 1 proof, 2 rules');
  assert.equal(countWords(g.counts, true), '2 mocks, 1 flow, 2 diagrams, 1 proof, 2 rules');
  assert.equal(countWords(glanceOf(page, 'part/b').counts), '1 flow');
  assert.equal(countWords(glanceOf(page, 'part/c').counts), '');
});

test('thumbnails show mocks first, at most three, with the file of a picture', () => {
  const g = glanceOf(page, 'part/a');
  assert.deepEqual(g.thumbs.map((t) => [t.kind, t.file]), [['mock', 'one.svg'], ['mock', 'pinned.svg'], ['flow', undefined]]);
  assert.equal(glanceOf(page, 'part/c').thumbs.length, 0);
});

test('the last cell counts every remaining board by kind', () => {
  const g = glanceOf(page, 'part/a');
  assert.ok(g.thumbs.every((t) => t.kind !== 'proof'));
  assert.deepEqual(g.rest, [{ fact: 'diagram', n: 2 }, { fact: 'proof', n: 1 }]);
  assert.deepEqual(glanceOf(page, 'part/b').rest, []);
});

test('the newest write this device has not seen is the one with the greatest record', () => {
  assert.equal(glanceOf(page, 'part/a').newest, 'pin/1');
  assert.equal(glanceOf(page, 'part/b').newest, 'flow/b');
  assert.equal(glanceOf(page, 'part/c').newest, undefined);
});

test('working agents are named once; new entries are counted once each, per part', () => {
  assert.deepEqual(glanceOf(page, 'part/a').working, ['claude']);
  assert.equal(glanceOf(page, 'part/a').fresh, 2);
  assert.equal(glanceOf(page, 'part/b').fresh, 1);
  assert.equal(workingWords(['Claude Code']), 'Claude Code is working here');
  assert.equal(workingWords(['Claude Code', 'Codex']), 'Claude Code and Codex are working here');
  assert.equal(workingWords(['A', 'B', 'C']), '3 agents are working here');
});

test('the project states what exists', () => {
  assert.deepEqual(projectFacts(page), { parts: 3, drawn: 2, working: 3 });
});
