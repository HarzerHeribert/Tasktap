// “Packages, send-off and results”: the picture belongs to this build even
// after the live plan changes. Read the snapshot through the core's file stream.
import { useEffect, useState } from 'preact/hooks';
import {
  MAX_CREDIT,
  type PackageActivity,
  type PackageResult,
  type PackageRun,
  type PlanPicture,
} from '../../../core/proto/protocol.ts';
import { type Stream } from '../client.ts';
import { call, client, fail, records, serves } from '../page.ts';
import { pending, running, settle, settling } from '../changes.tsx';
import { editKey, planFor } from './plan-reader.ts';

export function usePackageActivity(project: string) {
  const [data, setData] = useState<PackageActivity>();
  const [error, setError] = useState('');
  const stamp = [
    records.projects.get(project)?.rev,
    ...[...records.thoughts.values()].filter((t) => t.project_id === project).map((t) => t.rev),
    ...[...records.sessions.values()].filter((s) => s.project_id === project).map((s) => s.rev),
  ].join(',');
  useEffect(() => {
    let active = true;
    if (project && serves('package.activity'))
      void call('package.activity', project).then(
        (next) => {
          if (active) {
            setData(next);
            setError('');
          }
        },
        (e) => {
          if (active) setError(String(e));
        },
      );
    return () => {
      active = false;
    };
  }, [project, stamp]);
  return { data, error };
}

export function AgreedPicture({ picture, path }: { picture: PlanPicture; path: string }) {
  const [url, show] = useState('');
  const [error, say] = useState('');
  useEffect(() => {
    let active = true,
      blob = '',
      stream: Stream | null = null;
    const chunks: BlobPart[] = [];
    show('');
    say('');
    // Other formats use package 5's named tile at this seam.
    if (/\.(svg|png|jpe?g|webp|gif)$/i.test(path))
      void (async () => {
        let finish = () => {};
        const ended = new Promise<void>((done) => {
          finish = done;
        });
        const read = await client.read(
          { path, credit: MAX_CREDIT },
          {
            ondata(this: Stream, bytes: Uint8Array) {
              chunks.push(new Uint8Array(bytes).buffer);
              this.consumed(bytes.length);
            },
            onclose: () => finish(),
          },
        );
        stream = read.stream;
        if (!active) {
          stream?.close();
          return;
        }
        if (!stream) return;
        await ended;
        if (!active) return;
        const mime = {
          svg: 'image/svg+xml',
          png: 'image/png',
          jpeg: 'image/jpeg',
          webp: 'image/webp',
          gif: 'image/gif',
        }[read.file.kind as 'svg' | 'png' | 'jpeg' | 'webp' | 'gif'];
        if (mime) {
          blob = URL.createObjectURL(new Blob(chunks, { type: mime }));
          show(blob);
        }
      })().catch((e) => {
        if (active) say(String(e));
      });
    return () => {
      active = false;
      stream?.close();
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [path]);
  return (
    <figure class="package-picture">
      <h2>Agreed picture</h2>
      {url ? <img src={url} alt={picture.sentence} /> : <b>{picture.file.split('/').at(-1)}</b>}
      <figcaption>{picture.sentence}</figcaption>
      {error && <p role="alert">{error}</p>}
    </figure>
  );
}

export function ResultDetail({ run, project, line }: { run: PackageRun; project: string; line?: string | null }) {
  const [result, setResult] = useState<PackageResult>();
  const [error, say] = useState('');
  const [confirm, ask] = useState<'keep' | 'discard' | null>(null);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    say('');
    ask(null);
    if (run.result)
      void call('package.result', { id: run.result }).then(
        (r) => {
          if (active) setResult(r);
        },
        (e) => {
          if (active) say(String(e));
        },
      );
    return () => {
      active = false;
    };
  }, [run.result, records.thoughts.get(run.thought)?.rev]);
  const thought = records.thoughts.get(run.thought);
  const state = settling.get(run.thought);
  const busy = state?.step === 'settling' || state?.step === 'stopping';
  const reader = planFor(project);
  const page = reader.page;
  const apply = async (keep: boolean) => {
    ask(null);
    if (thought) await settle(thought, keep);
  };
  if (!result) return error ? <p role="alert">{error}</p> : null;
  return (
    <section aria-label="Package result">
      {line && <p>{line}</p>}
      <div class="package-compare">
        <dl class="plan-fields">
          {(['built', 'learned', 'turned', 'waits'] as const).map((field) => (
            <div key={field}>
              <dt>{field[0]!.toUpperCase() + field.slice(1)}</dt>
              {field === 'turned'
                ? result.turned.map((t, i) => (
                    <dd key={i}>
                      {t.text}{' '}
                      {t.undo && run.state === 'returned' && (
                        <button
                          class="btn"
                          disabled={busy}
                          onClick={() => void call('package.undo', { result: result.id, turn: t }).catch(fail)}
                        >
                          Undo this turn
                        </button>
                      )}{' '}
                      {t.undo &&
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
                              void call('plan.change', { project_id: project, if_rev: page.rev, edit: t.undo! }).catch(
                                fail,
                              )
                            }
                          >
                            Undo this turn
                          </button>
                        )}
                    </dd>
                  ))
                : result[field].map((s, i) => <dd key={i}>{s}</dd>)}
              {!result[field].length && <dd>{field === 'waits' ? 'Nothing waits for you' : 'None reported'}</dd>}
            </div>
          ))}
        </dl>
        {result.agreed && run.picture_path && <AgreedPicture picture={result.agreed} path={run.picture_path} />}
      </div>
      {result.matches_picture !== null && (
        <p>
          {result.matches_picture
            ? 'The build matches its agreed picture.'
            : 'The build differs from its agreed picture.'}
        </p>
      )}
      {state?.step === 'said' && <p role="alert">{state.why}</p>}
      {confirm ? (
        <div class="plan-actions">
          <span>
            {confirm === 'discard'
              ? 'Discard the worker’s copy and its returned plan edits?'
              : 'Stop the worker and keep the result?'}
          </span>
          <button class="key" onClick={() => void apply(confirm === 'keep')}>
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
              <button class="btn" disabled={busy} onClick={() => ask('discard')}>
                Discard
              </button>
            </>
          )}
          {thought?.workdir && ['building', 'returned'].includes(run.state) && (
            <button
              class="btn"
              onClick={() => void call('host.open', { target: thought.workdir!.path, reveal: true }).catch(fail)}
            >
              Open
            </button>
          )}
        </div>
      )}
    </section>
  );
}
