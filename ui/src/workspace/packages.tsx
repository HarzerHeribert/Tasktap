import { Failed, Loading } from '../signs/index.tsx';
// “Packages, send-off and results”, boards 11 and 12. The selected package remains on its part while the worker and
// its result come and go. “Realignment”, decision 7: Build is a tool anyone may use; the worker runs in a terminal
// pane the person sees from its first second; a clean result is kept by itself and Discard takes it back.
import { DeliveryRings } from './delivery.tsx';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { PackageCheck, PackageFields, PackageState, PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { EntryDayCell, EntryMakerCell } from './list-entries.tsx';
import { AuthorMark, authorName, knownWriter } from './authored.tsx';
import { Clock, Columns, Fact, Head, Key, Light, Shimmer, Verdict, Word, WorkSign, type Tint } from '../craft/index.tsx';
import { focusSession } from './model.ts';
import { PackageMessages } from './package-messages.tsx';
import { agentName, call, records } from '../page.ts';
import { Glyph, elapsed } from '../ui.tsx';
import { uuid7 } from '../client.ts';
import { roleAgent } from './role-agents.ts';
import { usePackageActivity } from './package-activity.ts';
import { GivenPicture, ResultDetail, WorkerTerminal } from './package-result.tsx';
import { launchPackage, write, newKey, writePlan } from './plan-reader.ts';
import { facesFor } from './part-face.tsx';

export const packageLabels = {
  draft: 'Draft',
  ready: 'Ready',
  changed: 'Changed',
  building: 'Building',
  returned: 'Returned',
  kept: 'Kept',
  discarded: 'Discarded',
};
export function buildingLabel(created?: number) {
  return created == null ? packageLabels.building : packageLabels.building + ', ' + elapsed(created);
}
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
export function PackageLines({name, outcome, value, start, change, focus = 'Name', short = false, author, fresh, delivery}: {
  delivery?: ComponentChildren; name: string; outcome: string; value: PackageFields; focus?: string; short?: boolean; fresh?: boolean; author?: PlanAuthor | null;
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
      : <button class="brief-name" type="button" title={name} aria-label="Edit package name" onClick={() => start?.('Name')}><span class="mark-column"><AuthorMark author={author} fresh={fresh}/></span><span>{name}</span><span class="entry-end">{delivery}</span></button>}
    {line('Outcome', outcome, text => change?.(name, text, value))}
    {!short && fields.map(([key,label]) => line(label, value[key].join('\n'),
      text => change?.(name, outcome, {...value, [key]:text.split('\n')})))}
  </div>;
}

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
/** A package's state as its tile's glyph: not ready yet or changed since (an open ring), ready (half filled), built and
 *  returned or kept (a tick), discarded (a square). While a worker builds it, the worker's work sign stands there. */
function StateGlyph({ state }: { state: PackageState }) {
  switch (state) {
    case 'returned': case 'kept': return <Verdict is="passed"/>;
    case 'discarded': return <Verdict is="stopped"/>;
    case 'ready': return <svg class="craft-glyph" viewBox="0 0 16 16" data-ready aria-hidden="true">
      <circle cx="8" cy="8" r="4.6" stroke-width="1.4"/><path d="M8 3.4a4.6 4.6 0 0 1 0 9.2z" fill="currentColor" stroke="none"/></svg>;
    default: return <Verdict is="open"/>;
  }
}
const TINTS: Partial<Record<PackageState, Tint>> = { draft: 'quiet', changed: 'quiet', returned: 'active', kept: 'passed', discarded: 'quiet' };
const OPEN = 'Open package', SHOW = 'Show its terminal';

/** “Craft”: a package in the List, in the form of the purpose. Its head: its state in the tile (Draft, the worker's work
 *  sign while it is built with “Codex builds it since 3:52 PM” and the clock, built), its name, its facts and the key at
 *  the right; under it its outcome as the statement, large and whole, and what it leaves out, takes as settled and
 *  reuses as columns of full text. Selected, its keys stand under the columns. */
export function PackageEntry({ page, element, selected, fresh, select, edit, open, onKeyDown, keys, grouped = false, dateMs }: {
  page: PlanPage; element: PlanElement; selected: boolean; fresh: boolean; select: () => void; edit: () => void; open: () => void;
  onKeyDown: (e: KeyboardEvent) => void; keys?: ComponentChildren; grouped?: boolean; dateMs?: number;
}) {
  const { data } = usePackageActivity(page.project_id);
  if (element.body.kind !== 'package') return null;
  const value = element.body.package;
  const run = data?.runs.slice().reverse().find((r) => r.package === element.key);
  const state: PackageState = run?.state ?? (value.state === 'ready' && changedPackage(page, element) ? 'changed' : value.state);
  const thought = run ? records.thoughts.get(run.thought) : undefined;
  const worker = run?.agent ?? thought?.agent;
  const building = state === 'building';
  const partKey = element.body.part;
  const part = page.items.find((i) => i.element.key === partKey)?.element.name;
  const session = thought?.session_id && records.sessions.has(thought.session_id) ? thought.session_id : undefined;
  const name = (key: string) => page.items.find((i) => i.element.key === key)?.element.name ?? key;
  const columns = fields.filter(([f]) => value[f].some((l) => l.trim()));
  const key = building ? (session ? SHOW : undefined) : OPEN;
  const action = key && <Key also={[OPEN, SHOW]} onClick={e => {
    e.stopPropagation();
    if (key === SHOW) focusSession(session!); else open();
  }}>{key}</Key>;
  const facts = building ? <><Shimmer>{agentName(worker ?? '') + ' builds it'}</Shimmer>{thought && <span>since {time.format(thought.created)}</span>}{thought && <Clock since={thought.created}/>}</>
    : <><Word tint={TINTS[state]}>{packageLabels[state]}</Word>{part && <span>{part}</span>}{knownWriter(element.author) && <span>{authorName(element.author)}</span>}
      {fresh && <Word tint="active">new</Word>}</>;
  const line = <button type="button" class={'plan-line package-select' + (grouped ? ' list-entry-line list-entry-plain' : '')} aria-expanded={selected} aria-keyshortcuts="Enter Delete"
    onClick={select} onDblClick={edit} onKeyDown={onKeyDown}>
    <span class="sentence"><span>{element.name}</span>{grouped && element.text !== element.name && <span class="entry-explanation">{element.text}</span>}</span>
    {grouped && <EntryMakerCell author={element.author} fresh={fresh}/>}
    {grouped && <EntryDayCell ms={dateMs} fresh={fresh} extra={<span class="entry-end"><DeliveryRings page={page} at={element.key}/></span>}/>}
  </button>;
  return <div class={'plan-row package-entry' + (grouped ? ' list-entry-row' : '') + (selected ? ' selected' : '')} data-element={element.key} data-state={state} data-live={building || undefined}>
    <Light live={building}/>
    {grouped ? line : <Head tile={building && worker ? <WorkSign agent={worker}/> : <StateGlyph state={state}/>}
      statement={line} facts={facts} keys={action}/>}
    {(!grouped || selected || building) && <div class="package-body">
      {grouped ? <p class="craft-facts">{facts}{action}</p> : <p class="package-outcome">{element.text}</p>}
      {columns.length > 0 && <Columns>{columns.map(([f, label]) => <Fact key={f} label={label}>
        {(f === 'depends_on' ? value[f].map(name).join(', ') : value[f].join(' '))}</Fact>)}</Columns>}
    </div>}
    {selected && keys && <div class="row-keys package-keys">{keys}</div>}
  </div>;
}

// “Fresh-eyes check”. A mark is answered by the agent that drew the plan; the person may step in with a decision.
function Marks({ check, page }: { check: PackageCheck; page: PlanPage }) {
  const drawer = roleAgent('draw');
  const [answer, setAnswer] = useState('');
  const [index, select] = useState(-1);
  const [saving, wait] = useState(false);
  const [error, say] = useState('');
  const save = async (at: string, question: string) => {
    if (saving || !answer.trim()) return;
    wait(true); say('');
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
      await writePlan(page.project_id, write(element), page.rev);
      select(-1);
      setAnswer('');
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally { wait(false); }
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
          <div key={i} class="fresh-mark">
            <b>{page.items.find((j) => j.element.key === m.at)?.element.name ?? m.at}</b>
            <p>{m.text}</p>
            {drawer.available && <span class="thread-who" title={agentName(drawer.agent) + ' answers'}><Glyph agent={drawer.agent} size={14}/><span>{agentName(drawer.agent)}</span></span>}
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
                <button class="btn" disabled={saving || !answer.trim()}>
                  Decide{saving && <Loading local label="Saving the decision"/>}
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



export function Packages({
  page,
  elements,
  row,
  initial,
  fresh,
  openPackage,
  editing,
}: {
  editing?: string;
  page: PlanPage;
  elements: PlanElement[];
  row: (e: PlanElement) => ComponentChildren;
  initial?: string;
  fresh?: (key: string) => boolean;
  openPackage?: (key: string) => void;
}) {
  const [expanded, expand] = useState('');
  const [key, select] = useState(initial ?? '');
  const [pending, wait] = useState('');
  const busy = !!pending;
  const [error, say] = useState('');
  const { data, error: readError, reload } = usePackageActivity(page.project_id);
  const current = elements.find((e) => e.key === key) ?? elements[0];
  const job = (key: string) => data?.runs.find((r) => r.package === key);
  const run = current && job(current.key);
  const build = roleAgent('build');
  const choice = build.available ? build : undefined;
  const act = async (key: string, action: () => Promise<unknown>) => {
    if (pending) return;
    wait(key);
    say('');
    try {
      await action();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally {
      wait('');
    }
  };
  const thought = run && records.thoughts.get(run.thought);
  const worker = run?.agent ?? thought?.agent ?? choice?.agent ?? '';
  const loading = (key: string, label: string) => pending === key && <Loading local label={label}/>;
  const reader = roleAgent('check');
  const field = current?.body.kind === 'package' ? current.body.package : undefined;
  const dependency = field?.depends_on.find(
    (key) =>
      !page.items.some(
        (i) => i.element.key === key && i.element.body.kind === 'package' && i.element.body.package.state === 'kept',
      ),
  );
  const changed = current && changedPackage(page,current);
  const ready = field?.state === 'ready';

  const canStart = !editing && run?.state !== 'building' && run?.state !== 'returned' && field?.state !== 'kept';
  const check = data?.checks.find((c) => c.at === current?.key && c.result === (run?.result ?? null));
  // Decision 13 and row 2.10: the worker gets the newest picture of the part, agreed or not.
  const partKey = current?.body.kind === 'package' ? current.body.part : undefined;
  const partElement = partKey ? page.items.find((i) => i.element.key === partKey)?.element : undefined;
  const own = current?.pictures.at(-1);
  const face = partElement && facesFor(partElement, page)[0];
  const pic = run ? undefined : own ?? face?.picture;
  const picAt = own ? current!.key : partElement?.key;
  // Row 2.14: Ready is a fact anyone sets. It couples with nothing.
  const markReady = () =>
    act('ready', async () => {
      if (!current || current.body.kind !== 'package') return;
      const { author: _author, ...plain } = current;
      const element = {
        ...plain,
        body: { ...current.body, package: { ...current.body.package, state: 'ready' as const } },
      };
      await writePlan(page.project_id, write(element), page.rev);
    });
  if (!elements.length) return null;
  return (
    <div class={'package-browser' + (elements.length === 1 ? ' single-package' : '')}>
      {elements.length > 1 && <nav aria-label="Packages">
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
            <span class="mark-column"><AuthorMark author={e.author} fresh={fresh?.(e.key)}/></span>
            <strong title={e.name}>{e.name}</strong>
            <span class="row-trailing"><span class="plan-status">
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
            </span><span class="entry-end"><DeliveryRings page={page} at={e.key}/></span></span>
          </button>
        ))}
      </nav>}
      {current && field && (
        <div class={'package-detail' + (busy ? ' changing' : '')}>
          {elements.length === 1 && run?.result && <div class="package-result-title">
            <strong title={current.name}>{current.name}</strong><span class="plan-status">{packageLabels[run.state]}</span>
            <span class="entry-end"><DeliveryRings page={page} at={current.key}/></span>
          </div>}
          {run?.result ? (
            <ResultDetail project={page.project_id} run={run} line={check?.line} />
          ) : (
            <div class={pic ? 'package-compare' : ''}>
              {row(current)}
              {pic && picAt && (
                <GivenPicture title="Picture for the build" project={page.project_id} at={picAt} picture={pic} />
              )}
            </div>
          )}
          {run?.state === 'building' && <div class="package-working" role="status">
            {(run.agent || thought?.agent) && <span class="build-mark" title={agentName(worker)}><Glyph agent={worker} size={14} working/></span>}
            {buildingLabel(thought?.created)}
            <WorkerTerminal thought={thought} agent={worker}/>
          </div>}
          {!editing && (elements.length === 1 || expanded === current.key) && (data?.choose_reviewer || run?.result) && !check?.readers && reader.available && (ready || run?.result) && (
            <div class="plan-actions">
              <button
                class="btn"
                disabled={busy}
                onClick={() =>
                  void act('review', () =>
                    call('package.review', {
                      check: { project_id: page.project_id, at: current.key, result: run?.result ?? null },
                      reviewer: reader.value,
                      worker,
                    }),
                  )
                }
              >
                Check with fresh eyes{loading('review','Checking with fresh eyes')}
              </button>
            </div>
          )}
          {check && <Marks check={check} page={page} />}
          {canStart && (
            <div class="plan-actions">
              {changed && <span class="plan-status">Changed</span>}
              {!ready ? (
                <button class="key" disabled={busy} onClick={() => void markReady()}>
                  Mark ready{loading('ready','Marking the package ready')}
                </button>
              ) : (
                <>
                  <button
                    class="key"
                    disabled={busy || !data || !choice || !!dependency}
                    onClick={() =>
                      choice &&
                      void act('build', async () => {
                        await launchPackage(page.project_id, current.key, uuid7());
                        reload();
                      })
                    }
                  >
                    Build{loading('build','Starting the worker')}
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
          <PackageMessages key={page.project_id + '/' + current.key} project={page.project_id} at={current.key}
            count={data?.message_counts[current.key] ?? 0} legacy={data?.legacyMessages}/>
        </div>
      )}
      {(error || readError) && <Failed>{error || readError}{readError && <button class="btn" onClick={reload}>Read package activity again</button>}</Failed>}
    </div>
  );
}
