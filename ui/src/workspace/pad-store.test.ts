// The Draw pad's store and a sentence handed over from the Composer of another window. Run by `npm run check` with
// Node's own test runner; the test answers the store's calls to the core, which in the app go through the page.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import type { BoardItem, ScratchPad } from '../../../core/proto/protocol.ts';

type Call = { name: string; args: { set?: ScratchPad }; answer: (pad: ScratchPad | null) => void };
const calls: Call[] = [];
const kept = new Map<string, string>();
Object.assign(globalThis, {
  __padCalls: calls,
  addEventListener: () => {},
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  },
});
// The store's imports of the page and of the plan's reader, which reach Tauri's bridge, stand in for the core here.
const module = (text: string) => 'data:text/javascript,' + encodeURIComponent(text);
const stand = {
  '../page.ts': module(
    'export const call = (name, args) => name === "plan.board_history" ? Promise.resolve({action_id: args.action_id}) : new Promise((answer) => globalThis.__padCalls.push({ name, args, answer }));' +
      'export const redraw = () => {};',
  ),
  './plan-reader.ts': module('export const planFor = () => globalThis.__padReader; export const boardOf = () => [];'),
};
register(
  module(
    `const stand = ${JSON.stringify(stand)};
export async function resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/pad-store.ts') && stand[specifier]) return { url: stand[specifier], shortCircuit: true };
  return next(specifier, context);
}`,
  ),
);
const { blankPad, padFor } = await import('./pad-store.ts');

/** Until every reply already given has been taken in. */
const settled = () => new Promise((done) => setTimeout(done, 0));
const reading = async () => {
  await settled();
  const call = calls.shift();
  assert.equal(call?.name, 'picture.pad');
  assert.equal(call?.args.set, undefined, 'a reading, not a write');
  return call!;
};

test('a sentence handed over while the pad is still being read is the pad’s once it has been read', async () => {
  const store = padFor('project-a');
  // The pad opens without a sentence, and its reading is slow; the other window's sentence arrives meanwhile.
  const opened = store.load();
  const first = await reading();
  const handed = store.load('Caption from the other window.');
  first.answer(null);
  await Promise.all([opened, handed]);
  assert.equal(store.value?.caption, 'Caption from the other window.');
});

test('a sentence handed over to a pad that has one of its own leaves it', async () => {
  const store = padFor('project-b');
  const opened = store.load();
  const first = await reading();
  const handed = store.load('Caption from the other window.');
  first.answer({ ...blankPad('The drawn sentence', 3) });
  await Promise.all([opened, handed]);
  assert.equal(store.value?.caption, 'The drawn sentence');
});

test('the 201st history step drops the oldest and closing a pad releases only that pad', async () => {
  const { keepStep, closePad } = await import('./pad-store.ts');
  const padHistory = padFor('project-c').stepsFor('drawing');
  for (let i = 0; i <= 200; i++) keepStep(padHistory.past, {strokes:[{color:i,points:[]}], labels:[], shapes:[]});
  assert.deepEqual(padFor('project-c').stepsFor('drawing').past.map(s => s.strokes[0]!.color), Array.from({length:200}, (_, i) => i + 1));
  const pad = padFor('project-c', 'pin/a'), other = padFor('project-c', 'pin/b');
  await closePad('project-c', 'pin/a');
  assert.ok(padFor('project-c', 'pin/a') !== pad);
  assert.equal(padFor('project-c', 'pin/b'), other);
});

test('a pinned pad can reverse only the newest 200 saved gestures', async () => {
  const page = {rev: 1, board: [{
    key: 'pin/test', x: 0, y: 0, part: null, pin: {agent: null, says: 'Drawing', body: {kind: 'drawing', pad: blankPad('Drawing'), width: 640}},
  }] as BoardItem[]};
  Object.assign(globalThis, {__padReader: {
    page,
    editBoard(put: BoardItem[]) {
      page.board = put;
      return Promise.resolve({rev: ++page.rev, action_id: String(page.rev)});
    },
  }});
  const store = padFor('project-pinned', 'pin/test');
  await store.load();
  for (let i = 1; i <= 201; i++) {
    store.change({...store.value!, caption: 'Edit ' + i}, true);
    store.checkpoint();
    await store.flush();
  }
  for (let i = 0; i < 200; i++) {
    assert.ok(store.canReverse(true));
    store.reversePin(true);
    await store.flush();
  }
  assert.equal(store.value?.caption, 'Edit 1');
  assert.equal(store.canReverse(true), false);
  assert.equal(store.canReverse(false), true);
});
