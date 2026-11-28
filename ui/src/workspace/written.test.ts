// “Realignment”: what an agent writes holds at once. The board lights the tool an agent used for each entry it wrote
// or changed, never for the person's own writes, and the earlier sentence of a changed entry reads from its block.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { toolArrivals } from './tool-arrivals.ts';
import { blockSentence } from './written.ts';

const element = (key: string, name: string, body: PlanElement['body'], author?: PlanElement['author'], text = name + '.'): PlanElement =>
  ({ key, name, text, body, pictures: [], ...(author ? { author } : {}) });
const page = (rev: number, items: PlanElement[]): PlanPage => ({
  project_id: 'p', rev, next: null, proposals: [],
  items: items.map((e) => ({ element: e, agreement: 'unagreed' })),
  board: items.filter((e) => e.body.kind === 'part' || e.body.kind === 'purpose').map((e, i) => ({ key: e.key, x: i * 300, y: 0, part: null, pin: null })),
});
const codex = { kind: 'agent' as const, agent: 'codex' };

test('an agent part lights Select at its new card, a step lights Flow at its part', () => {
  const before = page(1, [element('purpose', 'Purpose', { kind: 'purpose' })]);
  const after = page(2, [element('purpose', 'Purpose', { kind: 'purpose' }), element('part/clock', 'Clock', { kind: 'part' }, codex),
    element('flow/clock/ring', 'Ring', { kind: 'step', part: 'part/clock' }, codex)]);
  assert.deepEqual(toolArrivals(before, after).map((a) => [a.tool, a.action, a.at, a.agent]), [
    ['select', 'wrote a part', 'part/clock', 'codex'],
    ['flow', 'wrote a flow step', 'part/clock', 'codex'],
  ]);
});

test('the person\'s own writes and unchanged agent entries stay quiet', () => {
  const part = element('part/clock', 'Clock', { kind: 'part' }, codex);
  const before = page(1, [part]);
  const after = page(2, [part, element('part/bell', 'Bell', { kind: 'part' }, { kind: 'person' }), element('part/old', 'Old', { kind: 'part' })]);
  assert.deepEqual(toolArrivals(before, after), []);
});

test('an agent changing an entry says what it changed, and a new picture lights Picture', () => {
  const part = element('part/clock', 'Clock', { kind: 'part' }, codex);
  const before = page(1, [part, element('decided/ring', 'Ring once', { kind: 'decision', at: 'part/clock' }, codex)]);
  const after = page(2, [{ ...part, pictures: [{ file: 'clock.svg', sentence: 'The face.' }] },
    element('decided/ring', 'Ring once', { kind: 'decision', at: 'part/clock' }, codex, 'Ring twice.')]);
  assert.deepEqual(toolArrivals(before, after).map((a) => [a.tool, a.action, a.at]), [
    ['picture', 'showed a picture', 'part/clock'],
    ['decision', 'changed Ring once', 'part/clock'],
  ]);
});

test('the earlier sentence of a recorded block leaves its heading and metadata out', () => {
  assert.equal(blockSentence('## Steep timer\nKey: part/steep-timer\nBy: codex\n\nTime the steep.\nRing once.'), 'Time the steep.\nRing once.');
  assert.equal(blockSentence('Key: purpose\r\n\r\nChoose a tea.'), 'Choose a tea.');
  assert.equal(blockSentence(''), '');
});
