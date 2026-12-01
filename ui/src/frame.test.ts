// A size observer's writes wait for one frame, however many notifications ask for them; what a delivery causes to be
// redrawn waits for its end.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { options } from 'preact';
import { afterDelivery, nextFrame, sizeObserver } from './frame.ts';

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

test('a redraw or a follower asked for during a delivery runs once after it, and at once outside one', async () => {
  type Callback = (entries: unknown[], observer: unknown) => void;
  let deliver: () => void = () => {};
  Object.assign(globalThis, {
    ResizeObserver: class {
      constructor(callback: Callback) {
        deliver = () => callback([], this);
      }
    },
  });
  const order: string[] = [];
  const follow = afterDelivery(() => order.push('follower'));
  follow();
  assert.deepEqual(order, ['follower'], 'outside a delivery the follower runs at once');
  sizeObserver(() => {
    order.push('callback');
    follow();
    follow();
    options.debounceRendering!(() => order.push('redraw'));
    queueMicrotask(() => order.push('microtask'));
  });
  deliver();
  await new Promise<void>((done) => queueMicrotask(done));
  assert.deepEqual(order, ['follower', 'callback', 'microtask'], 'nothing waits in the microtasks of the delivery');
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(order, ['follower', 'callback', 'microtask', 'follower', 'redraw'], 'once each, in the next task');
  options.debounceRendering!(() => order.push('later redraw'));
  await new Promise<void>((done) => queueMicrotask(done));
  assert.equal(order.at(-1), 'later redraw', 'after the delivery a redraw is a microtask again');
});

test('the page creates its size observers through sizeObserver only', () => {
  const src = new URL('.', import.meta.url);
  const other = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.test.ts') && file !== 'frame.ts')
    .filter((file) => readFileSync(new URL(file, src), 'utf8').includes('new ResizeObserver'));
  assert.deepEqual(other, [], 'a ResizeObserver made elsewhere would not mark its delivery');
});
