// The Document's blocks (document-read.ts): the page's one reading order, every entry once, a drawing per board.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { readDocument } from './document-read.ts';

const el = (key: string, body: object, text = key) => ({ agreement: 'unagreed', element: { key, name: key, text, body, pictures: [] } });
const page = {
  project_id: 'p', rev: 1, next: null,
  items: [
    el('purpose', { kind: 'purpose' }), el('part/clock', { kind: 'part' }),
    el('states/clock/on', { kind: 'state', part: 'part/clock' }), el('states/clock/off', { kind: 'state', part: 'part/clock' }),
    el('decided/clock/hours', { kind: 'decision', at: 'part/clock' }), el('decided/quiet', { kind: 'decision', at: null }),
    { agreement: 'unagreed', element: { key: 'part/face', name: 'Face', text: 'The face.', body: { kind: 'part' }, pictures: [{ file: 'face.png', sentence: 'The face at night.' }] } },
  ],
  board: [{ key: 'pin/1', x: 0, y: 0, part: 'states/clock', scope: 'part/clock', pin: { agent: 'codex', says: 'Why it sleeps', body: { kind: 'note', words: 'At night.' } } }],
  challenges: [{ id: 'x', run: 'r', part: 'part/clock', at: 'part/clock', kind: 'gap', agent: 'codex', words: 'Nothing says when.', resolution: { state: 'open' } }],
  canvases: [{ part: 'part/clock', groups: ['States'], boards: [{ key: 'states/clock', kind: 'states', name: 'States', group: 'States', drawing: {
    nodes: [{ key: 'states/clock/on', name: 'On', says: '', role: 'entry' }, { key: 'states/clock/off', name: 'Off', says: '', role: 'entry' }], edges: [] } }] }],
  document: [
    { entries: [{ key: 'purpose', section: 'about' }, { key: 'decided/quiet', section: 'rules' }] },
    { part: 'part/face', entries: [{ key: 'part/face', section: 'about' }, { key: 'picture/face.png', section: 'looks', board: 'picture/face.png' }] },
    { part: 'part/clock', entries: [
      { key: 'part/clock', section: 'about' },
      { key: 'states/clock/off', section: 'looks', board: 'states/clock' }, { key: 'states/clock/on', section: 'looks', board: 'states/clock' },
      { key: 'pin/1', section: 'looks', board: 'states/clock' },
      { key: 'decided/clock/hours', section: 'rules' }, { key: 'challenge/x', section: 'open' }, { key: 'decided/gone', section: 'rules' },
    ] },
  ],
} as unknown as PlanPage;

test('chapters and blocks follow the page’s order, not the plan’s, and a drawing holds the entries its board draws', () => {
  const doc = readDocument(page);
  assert.deepEqual(doc.map((c) => c.key), ['', 'part/face', 'part/clock']);
  const clock = doc[2]!;
  assert.deepEqual(clock.sections.map((s) => s.section), ['about', 'looks', 'rules', 'open']);
  assert.deepEqual(clock.sections.map((s) => s.blocks.map((b) => b.kind + ' ' + b.key)),
    [['lede part/clock'], ['drawing states/clock', 'note pin/1'], ['rule decided/clock/hours'], ['point challenge/x']]);
  const drawing = clock.sections[1]!.blocks[0]!;
  assert.deepEqual(drawing.kind === 'drawing' && drawing.keys, ['states/clock/off', 'states/clock/on'], 'a drawing reads its entries in the order given');
  assert.deepEqual(clock.keys, ['part/clock', 'states/clock/off', 'states/clock/on', 'pin/1', 'decided/clock/hours', 'challenge/x'], 'an entry the page no longer holds is left out');
});

test('a picture shown on a part reads with the sentence of the entry that holds it', () => {
  const face = readDocument(page)[1]!;
  const picture = face.sections[1]!.blocks[0]!;
  assert.equal(picture.kind, 'picture');
  assert.deepEqual(picture.kind === 'picture' && [picture.file, picture.sentence, picture.element?.key], ['face.png', 'The face at night.', 'part/face']);
});

test('a page without the order reads as nothing', () => {
  assert.deepEqual(readDocument({ ...page, document: undefined }), []);
});
