// PlanReader watch synchronization against optimistic board edits and board history reversals.
// Run by `npm run check` with Node's own test runner; the test answers plan RPCs directly.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import type { BoardItem, ConnectionKind, PlanPage } from '../../../core/proto/protocol.ts';
import { CallError } from '../client.ts';

type Pending = {
  name: string;
  args: Record<string, unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
};
const pending: Pending[] = [];
const kept = new Map<string, string>();
Object.assign(globalThis, {
  __planCalls: pending,
  location: { search: '' },
  window: { setTimeout },
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  },
});

const moduleUrl = (text: string) => 'data:text/javascript,' + encodeURIComponent(text);
const stand = {
  '../page.ts': moduleUrl(
    'export const call = (name, args) => new Promise((resolve, reject) => globalThis.__planCalls.push({ name, args, resolve, reject }));' +
      'export const redraw = () => {};' +
      'export const serves = () => false;',
  ),
  './picture-marks.ts': moduleUrl('export const checkPictures = () => {};'),
};
register(
  moduleUrl(
    `const stand = ${JSON.stringify(stand)};
export async function resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/plan-reader.ts') && stand[specifier]) return { url: stand[specifier], shortCircuit: true };
  return next(specifier, context);
}`,
  ),
);

const { PlanReader } = await import('./plan-reader.ts');

const settled = () => new Promise<void>((done) => setTimeout(done, 0));

const lineItem = (from: string, to: string, relation: ConnectionKind): BoardItem => ({
  key: 'pin/line-1',
  x: 0,
  y: 0,
  part: null,
  pin: { says: 'reads', agent: null, body: { kind: 'line', from, to, relation } },
});

const makePage = (project_id: string, rev: number, board: BoardItem[], record_version = 'rec-1'): PlanPage => ({
  project_id,
  rev,
  record_version,
  items: [],
  board,
  challenges: [],
  unseen: [],
  next: null,
});

async function takeCall(name: string) {
  for (let i = 0; i < 10; i++) {
    const idx = pending.findIndex((c) => c.name === name);
    if (idx >= 0) return pending.splice(idx, 1)[0]!;
    await settled();
  }
  throw new Error(`expected ${name} call, saw: ${pending.map((c) => c.name).join(', ') || '(none)'}`);
}

const edgeBody = (page?: PlanPage) => {
  const body = page?.board?.find((i) => i.key === 'pin/line-1')?.pin?.body;
  return body?.kind === 'line' ? body : undefined;
};

test('a stale plan.read arriving while editBoard is in flight does not overwrite the acknowledged board', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-stale-inflight');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    assert.equal(initial.args.since, undefined);
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    initial.resolve(makePage('proj-stale-inflight', 100, [refers]));

    const watch = await takeCall('plan.read');
    assert.equal(watch.args.since, 100);

    // Turn the connection around while the standing watch returns a stale pre-turn snapshot.
    const turned = lineItem('part/tea-picker', 'part/tea-list', 'refers-to');
    const turning = reader.editBoard([turned], [], 100);
    const write = await takeCall('plan.board_write');

    // Stale read arrives while editBoard is still in localWrites.
    watch.resolve(makePage('proj-stale-inflight', 100, [refers], 'rec-2'));
    await settled();

    // Now the local board write succeeds.
    write.resolve({ rev: 200, action_id: 'act-turn' });
    await turning;
    await settled();

    assert.equal(reader.page?.rev, 200);
    assert.equal(edgeBody(reader.page)?.from, 'part/tea-picker');
    assert.equal(reader.unread, false);

    // The reader asks for a fresh authoritative snapshot instead of trusting the stale read.
    const confirm = await takeCall('plan.read');
    assert.equal(confirm.args.since, undefined);
    assert.equal(confirm.args.since_record, '');
    confirm.resolve(makePage('proj-stale-inflight', 200, [turned], 'rec-2'));
    await settled();

    assert.equal(reader.page?.rev, 200);
    assert.equal(edgeBody(reader.page)?.from, 'part/tea-picker');
    assert.equal(reader.unread, false);
  } finally {
    stop();
  }
});

test('a stale plan.read arriving after editBoard settled does not revert the board', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-stale-after');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    initial.resolve(makePage('proj-stale-after', 100, [refers]));

    const watch = await takeCall('plan.read');
    assert.equal(watch.args.since, 100);

    const turned = lineItem('part/tea-picker', 'part/tea-list', 'refers-to');
    const turning = reader.editBoard([turned], [], 100);
    const write = await takeCall('plan.board_write');
    write.resolve({ rev: 200, action_id: 'act-turn' });
    await turning;
    assert.equal(reader.page?.rev, 200);

    // A stale watch reply arrives after localWrites has already drained.
    watch.resolve(makePage('proj-stale-after', 100, [refers], 'rec-2'));
    await settled();

    assert.equal(reader.page?.rev, 200);
    assert.equal(edgeBody(reader.page)?.from, 'part/tea-picker');
    assert.equal(reader.unread, false);

    const confirm = await takeCall('plan.read');
    assert.equal(confirm.args.since, undefined);
    confirm.resolve(makePage('proj-stale-after', 200, [turned], 'rec-2'));
    await settled();

    assert.equal(reader.page?.rev, 200);
    assert.equal(edgeBody(reader.page)?.from, 'part/tea-picker');
    assert.equal(reader.unread, false);
  } finally {
    stop();
  }
});

test('an outside write that reverts to a prior content hash is still accepted and marked unread', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-outside-revert');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    initial.resolve(makePage('proj-outside-revert', 100, [refers]));

    const watch = await takeCall('plan.read');
    const turned = lineItem('part/tea-picker', 'part/tea-list', 'refers-to');
    const turning = reader.editBoard([turned], [], 100);
    const write = await takeCall('plan.board_write');
    write.resolve({ rev: 200, action_id: 'act-turn' });
    await turning;

    // Outside writer reverts disk back to rev 100.
    watch.resolve(makePage('proj-outside-revert', 100, [refers]));
    const confirm = await takeCall('plan.read');
    assert.equal(confirm.args.since, undefined);
    confirm.resolve(makePage('proj-outside-revert', 100, [refers]));
    await settled();

    assert.equal(reader.page?.rev, 100);
    assert.equal(edgeBody(reader.page)?.from, 'part/tea-list');
    assert.equal(reader.unread, true);
  } finally {
    stop();
  }
});

test('reverseBoard tracks the reversal as local and waits for the reversed snapshot before resolving', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-reverse-sync');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    const joins = lineItem('part/tea-list', 'part/tea-picker', 'joins');
    initial.resolve(makePage('proj-reverse-sync', 100, [refers]));

    // Advance cleanly to joins (rev 200) and start watching from 200.
    const watch1 = await takeCall('plan.read');
    const editing = reader.editBoard([joins], [], 100);
    const write1 = await takeCall('plan.board_write');
    write1.resolve({ rev: 200, action_id: 'act-joins' });
    await editing;
    watch1.resolve(makePage('proj-reverse-sync', 200, [joins]));

    const watch2 = await takeCall('plan.read');
    assert.equal(watch2.args.since, 200);

    // Undo joins -> refers-to (rev 100), with the watch lagging behind the history reply.
    let done = false;
    const undoing = reader.reverseBoard('act-joins', 'undo').then((res) => ((done = true), res));
    const history = await takeCall('plan.board_history');
    history.resolve({ rev: 100, action_id: 'redo-joins' });
    await settled();

    // Must not resolve while reader.page still holds the pre-undo rev 200.
    assert.equal(done, false);
    assert.equal(reader.page?.rev, 200);

    // Watch delivers the reversed snapshot.
    watch2.resolve(makePage('proj-reverse-sync', 100, [refers]));
    const receipt = await undoing;
    assert.equal(done, true);
    assert.equal(receipt.action_id, 'redo-joins');
    assert.equal(reader.page?.rev, 100);
    assert.equal(edgeBody(reader.page)?.relation, 'refers-to');
    assert.equal(reader.unread, false);
  } finally {
    stop();
  }
});

test('reverseBoard replaces a standing watch parked on the same revision (A -> B -> A cycle)', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-aba-cycle');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    const joins = lineItem('part/tea-list', 'part/tea-picker', 'joins');
    initial.resolve(makePage('proj-aba-cycle', 100, [refers]));

    // Standing watch asks for since: 100 and stays unanswered while joins (100 -> 200) and undo (200 -> 100) run.
    const parked = await takeCall('plan.read');
    assert.equal(parked.args.since, 100);

    const editing = reader.editBoard([joins], [], 100);
    const write1 = await takeCall('plan.board_write');
    write1.resolve({ rev: 200, action_id: 'act-joins' });
    await editing;
    assert.equal(reader.page?.rev, 200);

    const undoing = reader.reverseBoard('act-joins', 'undo');
    const history = await takeCall('plan.board_history');
    history.resolve({ rev: 100, action_id: 'redo-joins' });

    // PlanReader detects readingSince === 100 and replaces the parked watch with a fresh read.
    const fresh = await takeCall('plan.read');
    assert.equal(fresh.args.since, undefined);
    assert.equal(fresh.args.since_record, '');
    parked.reject(new CallError('gone', 'A new plan read replaced this one.'));
    fresh.resolve(makePage('proj-aba-cycle', 100, [refers]));

    await undoing;
    assert.equal(reader.page?.rev, 100);
    assert.equal(edgeBody(reader.page)?.relation, 'refers-to');
    assert.equal(reader.error, '');
    assert.equal(reader.unread, false);
  } finally {
    stop();
  }
});

test('reverseBoard does not hang if the reader unsubscribes while waiting for the watch', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-reverse-stop');
  const stop = reader.listen();
  const initial = await takeCall('plan.read');
  const joins = lineItem('part/tea-list', 'part/tea-picker', 'joins');
  initial.resolve(makePage('proj-reverse-stop', 200, [joins]));
  await takeCall('plan.read');

  const undoing = reader.reverseBoard('act-joins', 'undo');
  const history = await takeCall('plan.board_history');
  history.resolve({ rev: 100, action_id: 'redo-joins' });
  await settled();
  stop();

  const receipt = await undoing;
  assert.equal(receipt.action_id, 'redo-joins');
});

test('a stale echo from the undone edit arriving during reverseBoard is skipped until the reversed snapshot lands', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-stale-during-reverse');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    const refers = lineItem('part/tea-list', 'part/tea-picker', 'refers-to');
    const joins = lineItem('part/tea-list', 'part/tea-picker', 'joins');
    initial.resolve(makePage('proj-stale-during-reverse', 100, [refers]));

    const watch = await takeCall('plan.read');
    assert.equal(watch.args.since, 100);

    // Edit to joins (100 -> 200), then immediately undo (200 -> 100) while joins's watch echo arrives late.
    const editing = reader.editBoard([joins], [], 100);
    const write = await takeCall('plan.board_write');
    write.resolve({ rev: 200, action_id: 'act-joins' });
    await editing;

    let done = false;
    const undoing = reader.reverseBoard('act-joins', 'undo').then((res) => ((done = true), res));
    const history = await takeCall('plan.board_history');

    // Stale echo of joins (rev 200) arrives while board_history is in flight.
    watch.resolve(makePage('proj-stale-during-reverse', 200, [joins]));
    await settled();

    history.resolve({ rev: 100, action_id: 'redo-joins' });
    await settled();

    // Must NOT resolve on the stale rev 200 echo; must request a fresh read for rev 100.
    assert.equal(done, false);
    const confirm = await takeCall('plan.read');
    assert.equal(confirm.args.since, undefined);
    assert.equal(confirm.args.since_record, '');
    confirm.resolve(makePage('proj-stale-during-reverse', 100, [refers]));

    await undoing;
    assert.equal(done, true);
    assert.equal(reader.page?.rev, 100);
    assert.equal(edgeBody(reader.page)?.relation, 'refers-to');
    assert.equal(reader.unread, false);
  } finally {
    stop();
  }
});

test('reverseBoard resolves without hanging when plan.board_history returns no rev', async () => {
  pending.length = 0;
  const reader = new PlanReader('proj-no-rev-history');
  const stop = reader.listen();
  try {
    const initial = await takeCall('plan.read');
    initial.resolve(makePage('proj-no-rev-history', 100, []));
    await takeCall('plan.read');

    const undoing = reader.reverseBoard('act-1', 'undo');
    const history = await takeCall('plan.board_history');
    history.resolve({ action_id: 'redo-1' });

    const receipt = await undoing;
    assert.equal(receipt.action_id, 'redo-1');
  } finally {
    stop();
  }
});
