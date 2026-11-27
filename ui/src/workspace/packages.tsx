import { Failed } from '../signs/index.tsx';
// “Packages, send-off and results”, boards 11 and 12. The selected package
// remains on its part while the worker and its result come and go.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { PackageCheck, PackageFields, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { agent, call, records } from '../page.ts';
import { localChoice } from '../model-options.ts';
import { MenuChip } from './form.tsx';
import { Glyph } from '../ui.tsx';
import { usePackageActivity } from './package-activity.ts';
import { AgreedPicture, ResultDetail } from './package-result.tsx';
import { changePlan, write, newKey } from './plan-reader.ts';

export const packageLabels = {
  draft: 'Draft',
  ready: 'Ready',
  changed: 'Changed',
  building: 'Building',
  returned: 'Returned',
  kept: 'Kept',
  discarded: 'Discarded',
};
export function changedPackage(page: PlanPage, e: PlanElement) {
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
}

const fields = [
  ['not_handling', 'Left out'],
  ['cleared_first', 'Already settled'],
  ['pieces_to_reuse', 'Reuse'],
  ['depends_on', 'Depends on'],
] as const;

// "The 23 changes", 11. The reading and writing lines share their label
// column. Pressing prose puts the caret in that line, including multiline lists.
export function PackageLines({name, outcome, value, start, change, focus = 'Name', short = false}: {
  name: string; outcome: string; value: PackageFields; focus?: string; short?: boolean;
  start?: (label: string) => void;
  change?: (name: string, outcome: string, fields: PackageFields) => void;
}) {
  const line = (label: string, text: string, update: (text: string) => void) => {
    if (!change && !text) return null;
    return <div class="brief-line" key={label}>
      <span>{label}</span>
      {change ? <textarea rows={1} aria-label={label} data-first={label === focus || undefined}
        value={text} onInput={e => update(e.currentTarget.value)}/>
        : <button type="button" aria-label={'Edit ' + label} onClick={() => start?.(label)}>{text}</button>}
    </div>;
  };
  return <div class="brief-lines">
    {change ? <input class="brief-name" aria-label="Name" data-first={focus === 'Name' || undefined}
      value={name} placeholder="Package name" onInput={e => change(e.currentTarget.value, outcome, value)}/>
      : <button class="brief-name" type="button" title={name} aria-label="Edit package name" onClick={() => start?.('Name')}>{name}</button>}
    {line('Outcome', outcome, text => change?.(name, text, value))}
    {!short && fields.map(([key,label]) => line(label, value[key].join('\n'),
      text => change?.(name, outcome, {...value, [key]:text.split('\n')})))}
  </div>;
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
      await changePlan('plan.change', { project_id: page.project_id, if_rev: page.rev, edit: write(element) });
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
      {check.error && <Failed>{check.error}</Failed>}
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
                <div>
                  <input aria-label="Decision" placeholder="Decision" value={answer} onInput={(e) => setAnswer(e.currentTarget.value)} />
                </div>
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
      {error && <Failed>{error}</Failed>}
    </section>
  );
}

export function packageAgents() {
  return [...records.agents.values()]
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
}

export function Packages({
  page,
  elements,
  row,
  initial,
  openPackage,
  editing,
}: {
  editing?: string;
  page: PlanPage;
  elements: PlanElement[];
  row: (e: PlanElement) => ComponentChildren;
  initial?: string;
  openPackage?: (key: string) => void;
}) {
  const [expanded, expand] = useState('');
  const [key, select] = useState(initial ?? '');
  const [reviewer, setReviewer] = useState('');
  const [picked, pick] = useState('');
  const [busy, wait] = useState(false);
  const [error, say] = useState('');
  const { data, error: readError } = usePackageActivity(page.project_id);
  const current = elements.find((e) => e.key === key) ?? elements[0];
  const job = (key: string) => data?.runs.find((r) => r.package === key);
  const run = current && job(current.key);
  const choices = packageAgents();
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
  const changed = current && changedPackage(page,current);
  const ready = field?.state === 'ready' && !changed;
  const reAgree = changed && changed.element.key !== current?.key;
  const canStart = !editing && run?.state !== 'building' && run?.state !== 'returned' && field?.state !== 'kept';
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
      const { rev } = await changePlan('plan.change', {
        project_id: page.project_id,
        if_rev: page.rev,
        edit: write(element),
      });
      await changePlan('plan.agree', { project_id: page.project_id, if_rev: rev, at: element.key });
    });
  if (!elements.length) return null;
  return (
    <div class={'package-browser' + (elements.length === 1 ? ' single-package' : '')}>
      {(elements.length > 1 || run?.result) && <nav aria-label="Packages">
        {elements.map((e) => (
          <button
            class="plan-line"
            type="button"
            key={e.key}
            aria-pressed={current?.key === e.key}
            aria-expanded={expanded === e.key}
            onClick={() => {
              expand(expanded === e.key ? '' : e.key);
              select(e.key);
              if (initial !== e.key) openPackage?.(e.key);
              say('');
            }}
          >
            <strong title={e.name}>{e.name}</strong>
            <span class="plan-status">
              {
                packageLabels[
                  job(e.key)?.state ??
                    (e.body.kind === 'package'
                      ? e.body.package.state === 'ready' && changedPackage(page,e)
                        ? 'changed'
                        : e.body.package.state
                      : 'draft')
                ]
              }
            </span>
          </button>
        ))}
      </nav>}
      {current && field && (
        <div class={'package-detail' + (busy ? ' changing' : '')}>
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
          {!editing && (elements.length === 1 || expanded === current.key) && data?.choose_reviewer && !check?.readers && reader && (ready || run?.result) && (
            <div class="plan-actions">
              <MenuChip name="Fresh reviewer" value={reader.agent} options={reviewers.map(o=>({value:o.agent,label:o.label}))}
                mark={<Glyph agent={reader.agent} size={14}/>} choose={setReviewer} />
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
                      changePlan('plan.agree', { project_id: page.project_id, at: changed.element.key, if_rev: page.rev }),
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
                  {choice && <MenuChip name="Build agent" value={choice.value} options={choices}
                    mark={<Glyph agent={choice.agent} size={14}/>} choose={pick} />}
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
      {(error || readError) && <Failed>{error || readError}</Failed>}
    </div>
  );
}
