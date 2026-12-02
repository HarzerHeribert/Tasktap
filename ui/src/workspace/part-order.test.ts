// The plan's one reading order in the window (part-order.ts): what the service lists, every window alike.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { readingOrder } from './part-order.ts';

const page = (document?: object) => ({ project_id: 'p', rev: 1, next: null, items: [], ...(document ? { document } : {}) }) as unknown as PlanPage;
const keys = (entries: { key: string }[]) => entries.map((e) => e.key);
const entries = ['package/bell', 'package/case', 'package/face', 'pin/new'].map((key) => ({ key }));

test('entries read in the order the service lists them, across parts and sections', () => {
  const read = page([
    { entries: [{ key: 'decided/quiet', section: 'rules' }] },
    { part: 'part/clock', entries: [
      { key: 'part/clock', section: 'about' }, { key: 'package/face', section: 'built' }, { key: 'package/bell', section: 'built' },
      { key: 'package/case', section: 'built' },
    ] },
  ]);
  assert.deepEqual(keys(readingOrder(read, entries)), ['package/face', 'package/bell', 'package/case', 'pin/new']);
});

test('an entry the page does not list yet, and every entry of a page without the order, keep the order given', () => {
  const read = page([{ part: 'part/clock', entries: [{ key: 'package/case', section: 'built' }] }]);
  assert.deepEqual(keys(readingOrder(read, entries)), ['package/case', 'package/bell', 'package/face', 'pin/new']);
  assert.deepEqual(keys(readingOrder(page(), entries)), keys(entries));
});
