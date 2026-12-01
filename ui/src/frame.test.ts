// A size observer's writes wait for one frame, however many notifications ask for them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nextFrame } from './frame.ts';

test('many asks make one run in the next frame and cancel drops it', () => {
  const frames = new Map<number, () => void>();
  let next = 1;
  Object.assign(globalThis, {
    requestAnimationFrame: (f: () => void) => (frames.set(next, f), next++),
    cancelAnimationFrame: (id: number) => void frames.delete(id),
  });
  let runs = 0;
  const ask = nextFrame(() => runs++);
  ask(); ask(); ask();
  assert.equal(runs, 0, 'nothing runs while the notification is delivered');
  assert.equal(frames.size, 1);
  frames.forEach(f => f());
  frames.clear();
  assert.equal(runs, 1);
  ask();
  assert.equal(frames.size, 1, 'a later ask takes a new frame');
  ask.cancel();
  assert.equal(frames.size, 0);
  ask();
  frames.forEach(f => f());
  assert.equal(runs, 2);
});
