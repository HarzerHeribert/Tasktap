import { Done, Failed, Loading } from '../signs/index.tsx';
// “Packages, send-off and results”: the picture belongs to this build even after the live plan changes. Read the
// snapshot through the core's file stream. “Realignment”, decision 7: a clean result is kept by itself when the
// worker's turn ends; a conflict keeps the copy, names its files here and goes to the worker's own terminal. Discard
// is the person's way to take a result back. Nothing on this page waits for the person.
import { useEffect, useState } from 'preact/hooks';
import type { PackageResult, PackageRun, PlanPicture, Thought } from '../../../core/proto/protocol.ts';
import { focusSession, open } from './model.ts';
import { Picture } from './picture.tsx';
import { agentName, call, fail, records } from '../page.ts';
import { pending, settle, settling } from '../changes.tsx';
import { editKey, planFor, revertTurn, writePlan } from './plan-reader.ts';

/** The picture a worker was given: the part's newest picture at dispatch, kept with the result. */
export function GivenPicture({ title = 'Picture it was given', picture, project, at, path }: { title?: string; picture: PlanPicture; project: string; at: string; path?: string }) {
  return (
    <section class="package-picture">
      <h2>{title}</h2>
      <Picture project={project} at={at} picture={picture} snapshot={path} />
    </section>
  );
}

/** Rule 1: every worker runs in a terminal pane the person can see. The key brings that pane forward. */
export function WorkerTerminal({ thought, agent }: { thought?: Thought; agent?: string }) {
  const session = thought?.session_id;
  if (!session || !records.sessions.has(session)) return null;
  return <button type="button" class="btn" title={'Show the terminal of ' + agentName(agent ?? thought.agent)} onClick={() => focusSession(session)}>Show terminal</button>;
}

export function ResultDetail({ run, project, line }: { run: PackageRun; project: string; line?: string | null }) {
  const [result, setResult] = useState<PackageResult>();
  const [error, say] = useState('');
  const [readAgain, retry] = useState(0);
  const [details, expand] = useState(false);
  const [confirm, ask] = useState(false);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    say('');
    ask(false);
    expand(false);
    if (run.result)
      void call('package.result', { id: run.result }).then(
        (r) => {
          if (active) setResult(r);
        },
        (e) => {
          if (active) say(e instanceof Error ? e.message : String(e));
        },
      );
    return () => {
      active = false;
    };
  }, [run.result, records.thoughts.get(run.thought)?.rev, readAgain]);
  const thought = records.thoughts.get(run.thought);
  const state = settling.get(run.thought);
  const busy = state?.step === 'settling' || state?.step === 'stopping';
  const reader = planFor(project);
  const page = reader.page;
  if (!result) return error ? <Failed>{error} <button class="btn" onClick={() => retry(n => n + 1)}>Read result again</button></Failed> : <Loading local label="Reading package result"/>;
  // “Packages, send-off and results”: open points are shown, never waited on. An older core still calls them waits.
  const open_ = result.open ?? result.waits;
  const lists: Record<'built' | 'learned' | 'open', string[]> = { built: result.built, learned: result.learned, open: open_ };
  const fields = (['built', 'learned', 'turned', 'open'] as const).filter(field => field === 'turned' ? result.turned.length : lists[field].length);
  const labels = { built: 'Built', learned: 'Learned', turned: 'Changed from the plan', open: 'Open' };
  const given = result.picture ?? result.agreed;
  // One reported turn goes back by its stable index. A kept turn's inverse is the person's own write when the entry
  // still reads as the worker left it.
  const turns = result.turned.map((turn, i) => {
    const edit = turn.undo;
    if (!edit) return;
    if (run.state === 'returned') return () => revertTurn(result.id, turn.index ?? i, turn);
    if (run.state !== 'kept' || !page) return;
    const key = editKey(edit);
    const current = page.items.find(i => i.element.key === key)?.element;
    const change = result.plan_changes.find(e => editKey(e) === key);
    if (change?.kind === 'write' && JSON.stringify(current && { ...current, author: undefined }) === JSON.stringify({ ...change.element, author: undefined }))
      return () => writePlan(project, edit, page.rev);
  });
  const workdir = thought?.workdir;
  const conflicts = workdir?.conflict_files ?? [];
  const canOpen = !!workdir && ['clean','pending'].includes(workdir.changes) && ['building','returned'].includes(run.state);
  const canReview = !given && canOpen;
  const canDiscard = !!thought && (run.state === 'kept' || pending(thought));
  const hasDetails = canOpen || turns.some(Boolean);
  return (
    <section aria-label="Package result">
      {line && <p>{line}</p>}
      <div class="package-compare">
        <dl class="plan-fields">
          {fields.map((field) => (
            <div key={field}>
              <dt>{labels[field]}</dt>
              {field === 'turned'
                ? result.turned.map((t, i) => (
                    <dd key={i}>
                      {t.text}{' '}
                      {details && turns[i] && <button class="btn" disabled={busy}
                        onClick={() => void turns[i]!().catch(fail)}>Undo this change</button>}
                    </dd>
                  ))
                : lists[field].map((s, i) => <dd key={i}>{s}</dd>)}
            </div>
          ))}
        </dl>
        {given && run.picture_path && <GivenPicture project={project} at={result.package} picture={given} path={run.picture_path} />}
      </div>
      {result.matches_picture !== null && (
        <p>
          {result.matches_picture
            ? 'The build matches the picture it was given.'
            : 'The build differs from the picture it was given.'}
        </p>
      )}
      {conflicts.length > 0 && <Failed>
        The merge stopped on {conflicts.length === 1 ? 'one file' : conflicts.length + ' files'}: {conflicts.join(', ')}. {agentName(run.agent ?? thought?.agent)} resolves the conflict in its terminal.
        {' '}<WorkerTerminal thought={thought} agent={run.agent}/>
      </Failed>}
      {run.state === 'kept' && <Done celebrate={false}>Kept</Done>}
      {state?.step === 'said' && <Failed>{state.why}</Failed>}
      {confirm && thought ? (
        <div class="plan-actions">
          <span>
            {run.state === 'kept' ? 'Take back the kept result and its plan edits?' : 'Discard the worker’s copy and its returned plan edits?'}
          </span>
          <button class="btn danger" onClick={() => { ask(false); void settle(thought, false); }}>
            {run.state === 'kept' ? 'Discard' : 'Discard copy'}
          </button>
          <button class="btn" onClick={() => ask(false)}>
            Cancel
          </button>
        </div>
      ) : (hasDetails || canDiscard) && (
        <div class="plan-actions">
          {hasDetails && <button class="btn" aria-expanded={details} onClick={()=>expand(!details)}>Result</button>}
          {details && canReview && <button class="btn" onClick={()=>open({kind:'review',thought:run.thought})}>Review changes</button>}
          {details && canOpen && (
            <button
              class="btn"
              onClick={() => void call('host.open', { target: workdir.path, reveal: true }).catch(fail)}
            >
              {given ? 'Open' : 'Inspect the build'}
            </button>
          )}
          {canDiscard && <button class="btn" disabled={busy} onClick={() => ask(true)}>Discard</button>}
        </div>
      )}
    </section>
  );
}
