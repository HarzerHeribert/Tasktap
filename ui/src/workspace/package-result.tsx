import { Failed } from '../signs/index.tsx';
// “Packages, send-off and results”: the picture belongs to this build even
// after the live plan changes. Read the snapshot through the core's file stream.
import { useEffect, useState } from 'preact/hooks';
import {
  type PackageResult,
  type PackageRun,
  type PlanPicture,
} from '../../../core/proto/protocol.ts';
import { open } from './model.ts';
import { Picture } from './picture.tsx';
import { call, fail, records } from '../page.ts';
import { pending, running, settle, settling } from '../changes.tsx';
import { changePlan, editKey, planFor } from './plan-reader.ts';

export function AgreedPicture({ picture, project, at, path }: { picture: PlanPicture; project: string; at: string; path?: string }) {
  return (
    <section class="package-picture">
      <h2>Agreed picture</h2>
      <Picture project={project} at={at} picture={picture} snapshot={path} />
    </section>
  );
}

export function ResultDetail({ run, project, line }: { run: PackageRun; project: string; line?: string | null }) {
  const [result, setResult] = useState<PackageResult>();
  const [error, say] = useState('');
  const [readAgain, retry] = useState(0);
  const [details, expand] = useState(false);
  const [confirm, ask] = useState<'keep' | 'discard' | null>(null);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    say('');
    ask(null);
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
  const apply = async (keep: boolean) => {
    ask(null);
    if (thought) await settle(thought, keep);
  };
  if (!result) return error ? <Failed>{error} <button class="btn" onClick={() => retry(n => n + 1)}>Read result again</button></Failed> : null;
  const fields = (['built', 'learned', 'turned', 'waits'] as const).filter(field => result[field].length);
  const labels = { built: 'Built', learned: 'Learned', turned: 'Changed from the plan', waits: 'Waits' };
  return (
    <section aria-label="Package result">
      {line && <p>{line}</p>}
      <div class="package-compare">
        <dl class="plan-fields">
          {fields.map((field) => (
            <div key={field}>
              <dt>{field === fields[0]
                ? <button class="plan-line" aria-label="Result details" aria-expanded={details} onClick={()=>expand(!details)}>{labels[field]} <span aria-hidden="true">⌄</span></button>
                : labels[field]}</dt>
              {field === 'turned'
                ? result.turned.map((t, i) => (
                    <dd key={i}>
                      {t.text}{' '}
                      {details && t.undo && run.state === 'returned' && (
                        <button
                          class="btn"
                          disabled={busy}
                          onClick={() => void call('package.undo', { result: result.id, turn: t }).catch(fail)}
                        >
                          Undo this change
                        </button>
                      )}{' '}
                      {details && t.undo &&
                        run.state === 'kept' &&
                        page &&
                        (() => {
                          const key = editKey(t.undo),
                            current = page.items.find((i) => i.element.key === key)?.element;
                          const change = result.plan_changes.find((e) => editKey(e) === key);
                          return change?.kind === 'write' && JSON.stringify(current) === JSON.stringify(change.element);
                        })() && (
                          <button
                            class="btn"
                            onClick={() =>
                              void changePlan('plan.change', { project_id: project, if_rev: page.rev, edit: t.undo! }).catch(
                                fail,
                              )
                            }
                          >
                            Undo this change
                          </button>
                        )}
                    </dd>
                  ))
                : result[field].map((s, i) => <dd key={i}>{s}</dd>)}

            </div>
          ))}
        </dl>
        {result.agreed && run.picture_path && <AgreedPicture project={project} at={result.package} picture={result.agreed} path={run.picture_path} />}
      </div>
      {result.matches_picture !== null && (
        <p>
          {result.matches_picture
            ? 'The build matches its agreed picture.'
            : 'The build differs from its agreed picture.'}
        </p>
      )}
      {!fields.length && <button class="btn" aria-expanded={details} onClick={()=>expand(!details)}>Result details</button>}
      {details && !result.agreed && thought?.workdir && <button class="btn" onClick={()=>open({kind:'review',thought:run.thought})}>Review the build changes</button>}
      {state?.step === 'said' && <Failed>{state.why}</Failed>}
      {confirm ? (
        <div class="plan-actions">
          <span>
            {confirm === 'discard'
              ? 'Discard the worker’s copy and its returned plan edits?'
              : 'Stop the worker and keep the result?'}
          </span>
          <button class="btn danger" onClick={() => void apply(confirm === 'keep')}>
            {confirm === 'keep' ? 'Stop and keep' : 'Discard copy'}
          </button>
          <button class="btn" onClick={() => ask(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <div class="plan-actions">
          {thought && pending(thought) && (
            <>
              <button class="key" disabled={busy} onClick={() => (running(thought) ? ask('keep') : void apply(true))}>
                Keep
              </button>
              {details && <button class="btn" disabled={busy} onClick={() => ask('discard')}>
                Discard
              </button>}
            </>
          )}
          {details && thought?.workdir && ['building', 'returned'].includes(run.state) && (
            <button
              class="btn"
              onClick={() => void call('host.open', { target: thought.workdir!.path, reveal: true }).catch(fail)}
            >
              {result.agreed ? 'Open' : 'Inspect the build'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
