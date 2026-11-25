// “Packages, send-off and results”, boards 11 and 12. The selected package
// remains on its part while the worker and its result come and go.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { PackageCheck, PackageFields, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { agent, call, records } from '../page.ts';
import { localChoice } from '../model-options.ts';
import { usePackageActivity } from './package-activity.ts';
import { AgreedPicture, ResultDetail } from './package-result.tsx';
import { write, newKey } from './plan-reader.ts';

const labels = {
  draft: 'Draft',
  ready: 'Ready',
  changed: 'Changed',
  building: 'Building',
  returned: 'Came back',
  kept: 'Kept',
  discarded: 'Discarded',
};
const fields = [
  ['not_handling', 'Not handling'],
  ['cleared_first', 'Cleared first'],
  ['pieces_to_reuse', 'Pieces to reuse'],
  ['depends_on', 'Depends on'],
] as const;

export function PackageBriefFields({ value }: { value: PackageFields }) {
  return <dl class="plan-fields">{fields.map(([key, label]) => {
    const lines = value[key];
    if (!lines.length && key === 'depends_on') return null;
    return <div key={key}><dt>{label}</dt>
      {lines.length ? lines.map((text, i) => <dd key={i}>{text}</dd>) : <dd>None</dd>}
    </div>;
  })}</dl>;
}

export function EditPackageFields({ value, change }: { value: PackageFields; change: (p: PackageFields) => void }) {
  return (
    <>
      {fields.map(([key, label]) => (
        <label key={key}>
          {label}
          <textarea
            value={value[key].join('\n')}
            onInput={(e) => change({ ...value, [key]: e.currentTarget.value.split('\n') })}
          />
        </label>
      ))}
    </>
  );
}
function Marks({ check, page }: { check: PackageCheck; page: PlanPage }) {
  const [answer, setAnswer] = useState('');
  const [index, select] = useState(-1);
  const [error, say] = useState('');
  const save = async (at: string, question: string) => {
    const element = {
      key: newKey(
        page.items.map((i) => i.element),
        'decided',
        question,
      ),
      name: question,
      text: answer.trim(),
      pictures: [],
      body: { kind: 'decision' as const, at },
    };
    try {
      await call('plan.change', { project_id: page.project_id, if_rev: page.rev, edit: write(element) });
      select(-1);
      setAnswer('');
    } catch (e) {
      say(String(e));
    }
  };
  return (
    <section aria-label="Fresh-eyes check">
      {check.readers > 0 && (
        <p>
          Checked by {check.readers} fresh {check.readers === 1 ? 'reader' : 'readers'}
        </p>
      )}
      {check.error && <p role="alert">{check.error}</p>}
      {check.marks.map((m, i) =>
        page.items.some(
          ({ element: e }) => e.body.kind === 'decision' && e.body.at === m.at && e.name === m.text,
        ) ? null : (
          <div key={i} class="plan-proposal">
            <b>{page.items.find((j) => j.element.key === m.at)?.element.name ?? m.at}</b>
            <p>{m.text}</p>
            {index === i ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(m.at, m.text);
                }}
              >
                <label>
                  Decision <input value={answer} onInput={(e) => setAnswer(e.currentTarget.value)} />
                </label>
                <button class="key" disabled={!answer.trim()}>
                  Decide
                </button>
              </form>
            ) : (
              <button
                class="btn"
                onClick={() => {
                  select(i);
                  setAnswer('');
                }}
              >
                Answer
              </button>
            )}
          </div>
        ),
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Packages({
  page,
  elements,
  row,
  add,
}: {
  page: PlanPage;
  elements: PlanElement[];
  row: (e: PlanElement) => ComponentChildren;
  add: ComponentChildren;
}) {
  const [key, select] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [picked, pick] = useState('');
  const [busy, wait] = useState(false);
  const [error, say] = useState('');
  const { data, error: readError } = usePackageActivity(page.project_id);
  const current = elements.find((e) => e.key === key) ?? elements[0];
  const job = (key: string) => data?.runs.find((r) => r.package === key);
  const run = current && job(current.key);
  const choices = [...records.agents.values()]
    .filter((a) => a.supported)
    .flatMap((a) => {
      const local = localChoice(a.id);
      return [
        ...(a.installed && a.signed_in !== false
          ? [{ value: a.id, agent: a.id, model: null as string | null, label: a.name }]
          : []),
        ...(local && a.installed
          ? [{ value: a.id + '/local', agent: a.id, model: local.model, label: a.name + ' on ' + local.model }]
          : []),
      ];
    });
  const choice = choices.find((o) => o.value === picked) ?? choices.find((o) => o.value === agent()?.id) ?? choices[0];
  const act = async (action: () => Promise<unknown>) => {
    wait(true);
    say('');
    try {
      await action();
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  };
  const worker = (run && records.thoughts.get(run.thought)?.agent) || choice?.agent || '';
  const reviewers = choices.filter(
    (o) => o.model === null && ['codex', 'claude'].includes(o.agent) && o.agent !== worker,
  );
  const reader = reviewers.find((o) => o.agent === reviewer) ?? reviewers[0];
  const field = current?.body.kind === 'package' ? current.body.package : undefined;
  const dependency = field?.depends_on.find(
    (key) =>
      !page.items.some(
        (i) => i.element.key === key && i.element.body.kind === 'package' && i.element.body.package.state === 'kept',
      ),
  );
  const changedAt = (e: PlanElement) => {
    if (e.body.kind !== 'package') return undefined;
    const part = e.body.part;
    return page.items.find(
      (i) =>
        i.agreement === 'changed' &&
        (i.element.key === e.key ||
          i.element.key === part ||
          (['step', 'state', 'look'].includes(i.element.body.kind) &&
            ('part' in i.element.body
              ? i.element.body.part === part
              : 'at' in i.element.body && i.element.body.at === part))),
    );
  };
  const changed = current && changedAt(current);
  const ready = field?.state === 'ready' && !changed;
  const reAgree = changed && changed.element.key !== current?.key;
  const canStart = run?.state !== 'building' && run?.state !== 'returned' && field?.state !== 'kept';
  const check = data?.checks.find((c) => c.at === current?.key && c.result === (run?.result ?? null));
  const agreed =
    page.items
      .filter((i) => i.agreement === 'agreed')
      .find((i) => i.element.key === current?.key && i.element.pictures.length) ??
    page.items.find(
      (i) =>
        i.agreement === 'agreed' &&
        current?.body.kind === 'package' &&
        (i.element.key === current.body.part ||
          ('part' in i.element.body && i.element.body.part === current.body.part)) &&
        i.element.pictures.length,
    );
  const pic = agreed?.element.pictures.at(-1);
  const markReady = () =>
    act(async () => {
      if (!current || current.body.kind !== 'package') return;
      const element = {
        ...current,
        body: { ...current.body, package: { ...current.body.package, state: 'ready' as const } },
      };
      const { rev } = await call('plan.change', {
        project_id: page.project_id,
        if_rev: page.rev,
        edit: write(element),
      });
      await call('plan.agree', { project_id: page.project_id, if_rev: rev, at: element.key });
    });
  return (
    <div class="package-browser">
      <nav aria-label="Packages">
        {elements.map((e) => (
          <button
            class="plan-line"
            type="button"
            key={e.key}
            aria-pressed={current?.key === e.key}
            onClick={() => {
              select(e.key);
              say('');
            }}
          >
            <strong>{e.name}</strong>
            <span class="plan-status">
              {
                labels[
                  job(e.key)?.state ??
                    (e.body.kind === 'package'
                      ? e.body.package.state === 'ready' && changedAt(e)
                        ? 'changed'
                        : e.body.package.state
                      : 'draft')
                ]
              }
            </span>
          </button>
        ))}
        {add}
      </nav>
      {current && field && (
        <div class="package-detail">
          {run?.result ? (
            <ResultDetail project={page.project_id} run={run} line={check?.line} />
          ) : (
            <div class={pic ? 'package-compare' : ''}>
              {row(current)}
              {pic && (
                <AgreedPicture project={page.project_id} at={agreed!.element.key} picture={pic} />
              )}
            </div>
          )}
          {data?.choose_reviewer && !check?.readers && reader && (ready || run?.result) && (
            <div class="plan-actions">
              <select
                aria-label="Fresh reviewer"
                value={reader.agent}
                onChange={(e) => setReviewer(e.currentTarget.value)}
              >
                {reviewers.map((o) => (
                  <option key={o.value} value={o.agent}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                class="btn"
                disabled={busy}
                onClick={() =>
                  void act(() =>
                    call('package.review', {
                      check: { project_id: page.project_id, at: current.key, result: run?.result ?? null },
                      reviewer: reader.agent,
                      worker,
                    }),
                  )
                }
              >
                Check with fresh eyes
              </button>
            </div>
          )}
          {check && <Marks check={check} page={page} />}
          {canStart && (
            <div class="plan-actions">
              {reAgree ? (
                <button
                  class="key"
                  disabled={busy}
                  onClick={() =>
                    void act(() =>
                      call('plan.agree', { project_id: page.project_id, at: changed.element.key, if_rev: page.rev }),
                    )
                  }
                >
                  Agree to {changed.element.name}
                </button>
              ) : !ready ? (
                <button class="key" disabled={busy} onClick={() => void markReady()}>
                  Mark ready
                </button>
              ) : (
                <>
                  <select
                    aria-label="Build agent"
                    value={choice?.value ?? ''}
                    onChange={(e) => pick(e.currentTarget.value)}
                  >
                    {choices.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    class="key"
                    disabled={busy || !choice || !!dependency}
                    onClick={() =>
                      choice &&
                      void act(() =>
                        call('package.build', {
                          project_id: page.project_id,
                          package: current.key,
                          attempt: uuid7(),
                          agent: choice.agent,
                          local_model: choice.model,
                        }),
                      )
                    }
                  >
                    Build
                  </button>
                  {dependency && (
                    <span>
                      Waits for {page.items.find((i) => i.element.key === dependency)?.element.name ?? dependency}
                    </span>
                  )}
                </>
              )}
            </div>
          )}
          {data?.messages
            .filter((m) => m.message.package === current.key)
            .map((m, i) => (
              <div class="plan-row" key={i}>
                <strong>{{ claim: 'Claim', heads_up: 'Heads-up', handoff: 'Handoff' }[m.message.kind]}</strong>{' '}
                <span>{m.agent}</span>
                <p>{m.message.text}</p>
              </div>
            ))}
        </div>
      )}
      {(error || readError) && <p role="alert">{error || readError}</p>}
    </div>
  );
}
