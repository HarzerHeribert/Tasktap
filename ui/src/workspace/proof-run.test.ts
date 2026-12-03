import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectRecord, ProofRun } from '../../../core/proto/protocol.ts';
import { factWords, outcomeWords, proofFact, tookWords, whenWords } from './proof-run.ts';

const now = Date.UTC(2026, 11, 2, 14, 30);
const started = now - 222_000, ended = now - 30_000;
const line = (run: Partial<ProofRun>): ProjectRecord => ({
  id: 'r', when: ended, who: 'you', tool: 'Proof', action: run.outcome === 'running' ? 'started' : 'ran', thing: 'Ticks',
  place: 'proofs/clock/ticks', decision: false, replaces: null,
  proof: { outcome: 'passed', command: 'cargo test', terminal: 't', started, ended, ...run },
});

test('a run reads as its state word, its time and how long it took', () => {
  assert.equal(factWords(proofFact(undefined, 'cargo test')), 'Not run yet');
  assert.equal(proofFact(undefined, 'cargo test').state, 'none');
  assert.equal(factWords(proofFact(line({}), 'cargo test', now)), 'Passed ' + whenWords(ended, now) + ' 3 min 12 s');
  assert.equal(factWords(proofFact(line({ outcome: 'failed', exit: 1 }), 'cargo test', now)), 'Failed, exit 1 ' + whenWords(ended, now) + ' 3 min 12 s');
  assert.equal(factWords(proofFact(line({ outcome: 'failed' }), 'cargo test', now)), 'Failed to start ' + whenWords(ended, now) + ' 3 min 12 s');
  assert.equal(factWords(proofFact(line({ outcome: 'signalled' }), 'cargo test', now)), 'Stopped ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'interrupted' }), 'cargo test', now)), 'Stopped ' + whenWords(ended, now));
  const running = proofFact(line({ outcome: 'running', ended: undefined }), 'cargo test', now);
  assert.equal(factWords(running), 'Running since ' + whenWords(started, now));
  assert.equal(running.since, started);
});

test('how long a run took, in words', () => {
  assert.equal(tookWords(48_000), '48 s');
  assert.equal(tookWords(192_000), '3 min 12 s');
  assert.equal(tookWords(180_000), '3 min');
  assert.equal(tookWords(3_840_000), '1 h 4 min');
});

test('the outcome belongs to the command that ran', () => {
  const fact = proofFact(line({ outcome: 'failed', exit: 2 }), 'cargo test --all', now);
  assert.deepEqual(fact, { state: 'changed', word: 'Not run since its command changed' });
  assert.equal(proofFact(line({ outcome: 'running', ended: undefined }), 'cargo test --all', now).state, 'running');
});

test('a run on another day names its day, and a run the person ended is stopped', () => {
  const yesterday = now - 86_400_000;
  assert.ok(whenWords(yesterday, now) !== whenWords(yesterday, yesterday));
  assert.ok(whenWords(yesterday, now).endsWith(' ' + whenWords(yesterday, yesterday)));
  assert.equal(outcomeWords({ outcome: 'failed', exit: 3, command: 'x', terminal: 't', started }), 'Failed, exit 3');
  assert.equal(outcomeWords({ outcome: 'signalled', command: 'x', terminal: 't', started }), 'Stopped');
});
