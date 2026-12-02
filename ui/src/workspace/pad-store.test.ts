// The Draw pad's store and a sentence handed over from the Composer of another window. Run by `npm run check` with
// Node's own test runner; the test answers the store's calls to the core, which in the app go through the page.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import type { ScratchPad } from '../../../core/proto/protocol.ts';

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
    'export const call = (name, args) => new Promise((answer) => globalThis.__padCalls.push({ name, args, answer }));' +
      'export const redraw = () => {};',
  ),
  './plan-reader.ts': module('export const planFor = () => ({}); export const boardOf = () => [];'),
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
