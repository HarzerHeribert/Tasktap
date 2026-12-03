// “Proofs”: how a proof's last run reads, in words. The service keeps each run as a line of the plan's record and a
// proof carries its newest one (`PlanItem.last_run`); its board, the Record and any view that shows a proof say it the
// same way. “Craft”: the facts line under the proof's claim, its state word in its tint and then times and counts,
// separated by space only: “Not run yet”, “Running since 4:13 PM 0:42”, “Passed 9:05 AM 3 min 12 s”, “Failed, exit 1
// 9:06 AM 48 s”, “Stopped 4:14 PM” (a run the person ended), “Not run since its command changed” (when the command
// that ran is not the one the proof holds now).
import type { ProjectRecord, ProofRun } from '../../../core/proto/protocol.ts';

/** What the facts line says, and what the tile shows: no run yet, running, passed, failed, stopped, or changed. */
export type ProofState = 'none' | 'running' | 'passed' | 'failed' | 'stopped' | 'changed';
/** A run's facts: its state, its state word, then the time it ran or since when it runs, how long it took, and for a
 *  run that runs the moment it started (its clock counts from there). */
export type ProofFact = { state: ProofState; word: string; at?: string; took?: string; since?: number };

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** A time as the board says it: the clock on the same day, the day before the clock on another. */
export function whenWords(ms: number, now = Date.now()) {
  return new Date(ms).toDateString() === new Date(now).toDateString() ? clock.format(ms) : day.format(ms) + ' ' + clock.format(ms);
}

/** How long a run took: “48 s”, “3 min 12 s”, “1 h 4 min”. */
export function tookWords(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return h + ' h' + (m ? ' ' + m + ' min' : '');
  if (m) return m + ' min' + (r ? ' ' + r + ' s' : '');
  return r + ' s';
}

/** The outcome alone: “Passed”, “Failed, exit 1”, “Failed to start”, “Stopped”, “Running”. A run ended by a signal or by
 *  its terminal stopping is one the person ended: “Stopped”. */
export function outcomeWords(run: ProofRun) {
  switch (run.outcome) {
    case 'running': return 'Running';
    case 'passed': return 'Passed';
    case 'failed': return run.exit == null ? 'Failed to start' : 'Failed, exit ' + run.exit;
    case 'signalled':
    case 'interrupted': return 'Stopped';
  }
}

/** The facts a proof's board states about its last run, for the command it holds now. A run still running states that
 *  first, whatever the command holds now. */
export function proofFact(line: ProjectRecord | null | undefined, command: string, now = Date.now()): ProofFact {
  const run = line?.proof;
  if (!run) return { state: 'none', word: 'Not run yet' };
  if (run.outcome === 'running') return { state: 'running', word: 'Running', at: 'since ' + whenWords(run.started, now), since: run.started };
  if (run.command !== command) return { state: 'changed', word: 'Not run since its command changed' };
  const ended = run.ended ?? line!.when;
  const at = whenWords(ended, now);
  if (run.outcome === 'signalled' || run.outcome === 'interrupted') return { state: 'stopped', word: 'Stopped', at };
  return { state: run.outcome, word: outcomeWords(run), at, took: tookWords(ended - run.started) };
}

/** The facts as one line of words (the running clock left out). */
export const factWords = (fact: ProofFact) => [fact.word, fact.at, fact.took].filter(Boolean).join(' ');
