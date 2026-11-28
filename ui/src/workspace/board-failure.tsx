// “Signs”. Keep the action sentence and its optional system diagnosis together at the failure.
import { CallError } from '../client.ts';
import { Failed, Refused } from '../signs/index.tsx';

export function boardError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}

export function BoardFailure({ error, place }: { error: Error; place: 'card' | 'foot' | 'transfer' }) {
  const foot = place === 'foot';
  const Sign = foot ? Failed : Refused;
  return <div class={foot ? 'board-failure' : place === 'card' ? 'board-refusal' : undefined}>
    <Sign><span title={error.message}>{error.message}</span></Sign>
    {error instanceof CallError && error.details && <details><summary>Details</summary><div>{error.details}</div></details>}
  </div>;
}
