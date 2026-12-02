// “Proofs”: how a proof's last run reads, in words. The service keeps each run as a line of the plan's record and a
// proof carries its newest one (`PlanItem.last_run`); its board, the Record and any view that shows a proof say it the
// same way: a still word with its time (“Passed 14:02”, “Failed, exit 1, 14:02”), or “Not run since its command changed”
// when the command that ran is not the one the proof holds now.
import type { ProjectRecord, ProofRun } from '../../../core/proto/protocol.ts';

export type ProofState = ProofRun['outcome'] | 'changed';
/** A run in words: its state, the words before its time, and the time (none for a changed command). */
export type ProofFact = { state: ProofState; words: string; time?: string };

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** A time as the board says it: the clock on the same day, the day before the clock on another. */
export function whenWords(ms: number, now = Date.now()) {
  return new Date(ms).toDateString() === new Date(now).toDateString() ? clock.format(ms) : day.format(ms) + ' ' + clock.format(ms);
}

/** The outcome alone: “Passed”, “Failed, exit 1”, “Failed to start”, “Ended by a signal”, “Interrupted”, “Running”. */
export function outcomeWords(run: ProofRun) {
  switch (run.outcome) {
    case 'running': return 'Running';
    case 'passed': return 'Passed';
    case 'failed': return run.exit == null ? 'Failed to start' : 'Failed, exit ' + run.exit;
    case 'signalled': return 'Ended by a signal';
    case 'interrupted': return 'Interrupted';
  }
}

/** The fact a proof's board states about its last run, for the command it holds now; none before its first run. A run
 *  still running states that first, whatever the command holds now. */
export function proofFact(line: ProjectRecord | null | undefined, command: string, now = Date.now()): ProofFact | undefined {
  const run = line?.proof;
  if (!run) return undefined;
  if (run.outcome === 'running') return { state: 'running', words: 'Running since', time: whenWords(run.started, now) };
  if (run.command !== command) return { state: 'changed', words: 'Not run since its command changed' };
  const time = whenWords(run.ended ?? line!.when, now);
  return { state: run.outcome, words: run.outcome === 'failed' && run.exit != null ? outcomeWords(run) + ',' : outcomeWords(run), time };
}

/** The fact as one line of words. */
export const factWords = (fact: ProofFact) => fact.words + (fact.time ? ' ' + fact.time : '');
