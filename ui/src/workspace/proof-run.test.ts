import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectRecord, ProofRun } from '../../../core/proto/protocol.ts';
import { factWords, outcomeWords, proofFact, whenWords } from './proof-run.ts';

const now = Date.UTC(2026, 11, 2, 14, 30);
const started = now - 60_000, ended = now - 30_000;
const line = (run: Partial<ProofRun>): ProjectRecord => ({
  id: 'r', when: ended, who: 'you', tool: 'Proof', action: run.outcome === 'running' ? 'started' : 'ran', thing: 'Ticks',
  place: 'proofs/clock/ticks', decision: false, replaces: null,
  proof: { outcome: 'passed', command: 'cargo test', terminal: 't', started, ended, ...run },
});

test('a run reads as a still word with its time', () => {
  assert.equal(proofFact(undefined, 'cargo test'), undefined);
  assert.equal(factWords(proofFact(line({}), 'cargo test', now)!), 'Passed ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'failed', exit: 1 }), 'cargo test', now)!), 'Failed, exit 1, ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'failed' }), 'cargo test', now)!), 'Failed to start ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'signalled' }), 'cargo test', now)!), 'Ended by a signal ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'interrupted' }), 'cargo test', now)!), 'Interrupted ' + whenWords(ended, now));
  assert.equal(factWords(proofFact(line({ outcome: 'running', ended: undefined }), 'cargo test', now)!), 'Running since ' + whenWords(started, now));
});

test('the outcome belongs to the command that ran', () => {
  const fact = proofFact(line({ outcome: 'failed', exit: 2 }), 'cargo test --all', now)!;
  assert.deepEqual(fact, { state: 'changed', words: 'Not run since its command changed' });
  assert.equal(proofFact(line({ outcome: 'running', ended: undefined }), 'cargo test --all', now)!.state, 'running');
});

test('a run on another day names its day', () => {
  const yesterday = now - 86_400_000;
  assert.ok(whenWords(yesterday, now) !== whenWords(yesterday, yesterday));
  assert.ok(whenWords(yesterday, now).endsWith(' ' + whenWords(yesterday, yesterday)));
  assert.equal(outcomeWords({ outcome: 'failed', exit: 3, command: 'x', terminal: 't', started }), 'Failed, exit 3');
});
