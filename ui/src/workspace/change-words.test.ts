// “Keys that say their outcome”: What changed marks only the words that differ, and says in one statement what else a
// write changed when its sentence stayed.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardItem, PlanElement } from '../../../core/proto/protocol.ts';
import { boardStepWords, changeAt, changeStatement, wayBackWords, wordDiff } from './change-words.ts';
import type { PlanPage } from '../../../core/proto/protocol.ts';

const EARLIER = 'Keep the remaining scene time visible to the stage manager and the cast from every seat in the hall, even when the lights go down.';
const LATER = 'Keep the remaining scene time visible to the stage manager and the cast from every row in the hall, even when the lights go down.';
const part = (text: string, extra = ''): PlanElement => ({ key: 'part/timer', name: 'Rehearsal timer', text, body: { kind: 'part' }, pictures: [], author: { kind: 'agent', agent: 'claude' } });
const block = (file: string, previous: string | null, at = 'part/timer') => ({ at, file, previous, previous_after: null, written_digest: '0'.repeat(64) });

test('one word changed in a long sentence: unchanged words once, the removed word and the added word marked', () => {
  const words = wordDiff(EARLIER, LATER);
  assert.deepEqual(words.map((w) => w.kind), ['same', 'del', 'ins', 'same']);
  assert.equal(words[1]!.words, 'seat');
  assert.equal(words[2]!.words, 'row');
  assert.equal(words[0]!.words + ' ' + words[3]!.words, EARLIER.replace(' seat', ''));
  assert.deepEqual(wordDiff('Same words.', 'Same words.'), [{ kind: 'same', words: 'Same words.' }]);
  assert.deepEqual(wordDiff('a b c', 'a x y c').map((w) => w.kind + ':' + w.words), ['same:a', 'del:b', 'ins:x y', 'same:c']);
});

test('a changed sentence is named as such, with whose change', () => {
  const change = changeAt([block('parts.md', '## Rehearsal timer\nKey: part/timer\nBy: claude\n\n' + EARLIER + '\n')], { sentence: LATER, element: part(LATER) });
  assert.equal(change.was, EARLIER);
  assert.deepEqual(change.aspects, []);
  assert.equal(changeStatement('Claude Code', 'part', change), 'Claude Code changed this part’s sentence');
});

test('an unchanged sentence says what else changed instead of printing two equal lines', () => {
  const rule: PlanElement = { key: 'decided/tone', name: 'Warning tone', text: 'The last minute shows in the warning tone.', pictures: [], author: { kind: 'agent', agent: 'claude' },
    body: { kind: 'decision', at: 'flow/timer/warn', ground: { kind: 'said', words: 'make the last minute stand out.' } } };
  const previous = '## Warning tone\nKey: decided/tone\nBy: claude\nAt: flow/timer/start\nSaid: make the last minute stand out.\n\nThe last minute shows in the warning tone.\n';
  const change = changeAt([block('decided.md', previous, 'decided/tone')], { sentence: rule.text, element: rule });
  assert.equal(change.was, undefined);
  assert.deepEqual(change.aspects, ['place']);
  assert.equal(changeStatement('Claude Code', 'rule', change), 'Claude Code changed this rule’s place');
});

test('a moved note says it moved', () => {
  const item: BoardItem = { key: 'pin/a', x: 400, y: 80, part: null, pin: { says: 'Hall measurements', body: { kind: 'note', words: 'Row 20.' }, agent: 'codex', author: { kind: 'agent', agent: 'codex' } } as BoardItem['pin'] };
  const change = changeAt([block('board/places.jsonl', '{"key":"pin/a","part":null,"x":120,"y":80}', 'pin/a')], { sentence: 'Hall measurements', item });
  assert.equal(change.was, undefined);
  assert.equal(change.moved, true);
  assert.equal(changeStatement('Codex', 'note', change), 'Codex moved this note');
  const both = changeAt([block('board/places.jsonl', '{"key":"pin/a","part":null,"x":120,"y":80}', 'pin/a'),
    block('board/pins/a.json', '{"says":"Hall measurements","body":{"kind":"note","words":"Row 12."}}', 'pin/a')], { sentence: 'Hall measurements', item });
  assert.equal(changeStatement('Codex', 'note', both), 'Codex moved this note and changed its detail');
});

test('an added entry is named added', () => {
  const change = changeAt([block('parts.md', null)], { sentence: LATER, element: part(LATER) });
  assert.equal(change.added, true);
  assert.equal(changeStatement('Claude Code', 'part', change), 'Claude Code added this part');
});

// The board's own Undo and Redo, and the person's way back on a plan entry, name their thing and their outcome.
const note = (key: string, x: number, says = 'Bring the bell forward.'): BoardItem => ({ key, x, y: 0, part: null, pin: { says, agent: null, body: { kind: 'note', words: says } } });
const card = (x: number): BoardItem => ({ key: 'part/timer', x, y: 0, part: null, pin: null });
const page = { items: [{ agreement: 'unagreed', element: part(EARLIER) }], board: [card(0), note('pin/a', 0), note('pin/b', 40)] } as unknown as PlanPage;
test('a board edit names its thing and what its undo and redo do', () => {
  assert.deepEqual(boardStepWords(page, [card(24)], []), { undo: 'Move Rehearsal timer back', redo: 'Move Rehearsal timer again', undoes: [['part/timer', 'returns']], redoes: [['part/timer', 'returns']] });
  assert.deepEqual(boardStepWords(page, [note('pin/a', 10), note('pin/b', 50)], []).undo, 'Move 2 notes back');
  assert.deepEqual(boardStepWords(page, [note('pin/c', 0)], []), { undo: 'Remove the note', redo: 'Add the note again', undoes: [['pin/c', 'leaves']], redoes: [] });
  assert.deepEqual(boardStepWords(page, [], ['pin/a']), { undo: 'Put back the note', redo: 'Remove the note again', undoes: [], redoes: [['pin/a', 'leaves']] });
  assert.deepEqual(boardStepWords(page, [note('pin/a', 0, 'Bring the bell forward by two seconds.')], []).undo, 'Undo your change to the note');
  assert.deepEqual(boardStepWords(page, [note('pin/c', 0), card(24)], []).undo, 'Undo your change to 2 things');
});
test('the person\'s way back on a plan entry names the entry and what the press does', () => {
  const was = part(EARLIER), now = part(LATER);
  assert.deepEqual(wayBackWords('part', was, now), { label: 'Undo your change to the part', outcome: [['part/timer', 'returns']] });
  assert.deepEqual(wayBackWords('rule', undefined, { ...now, key: 'decided/x' }), { label: 'Remove the new rule', outcome: [['decided/x', 'leaves']] });
  assert.deepEqual(wayBackWords('part', was, undefined), { label: 'Put back the part', outcome: [] });
});
