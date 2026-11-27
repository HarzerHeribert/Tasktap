// “The 23 changes”, 21. Connections order the table. Only the package's
// existing dispatch rules decide whether a worker can actually start.
import { useMemo, useState } from 'preact/hooks';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { agent, agentName, call, records } from '../page.ts';
import { uuid7 } from '../client.ts';
import { Glyph } from '../ui.tsx';
import { Failed, Working } from '../signs/index.tsx';
import { buildOrder } from './build-order.ts';
import { usePackageActivity } from './package-activity.ts';
import { changedPackage, packageLabels } from './packages.tsx';
import { localChoice } from '../model-options.ts';

const columns = ['Package','Part','Waits for','Agent','State','Used'];
const compact = new Intl.NumberFormat('en', {notation:'compact',maximumSignificantDigits:3});
export function BuildTable({page, open}: {page: PlanPage; open: (key:string) => void}) {
  const {data, error, reload} = usePackageActivity(page.project_id);
  const {ordered, preceding, names} = useMemo(() => buildOrder(page), [page]);
  const [starting, start] = useState('');
  const [failure, fail] = useState<{key:string; message:string}>();
  // The Build role replaces this existing default picker choice at the join.
  const preferred = agent();
  const available = [...records.agents.values()].filter(a => a.supported && a.installed && (a.signed_in !== false || localChoice(a.id)));
  const builder = available.find(a => a.id === preferred?.id) ?? available[0];
  const runs = new Map(data?.runs.slice().reverse().map(r => [r.package, r]));
  const total = new Map<string, number>();
  for (const run of data?.runs ?? []) {
    if (run.used != null) total.set(run.package, (total.get(run.package) ?? 0) + run.used);
  }
  const dispatch = async (key: string) => {
    if (!builder || starting) return;
    start(key); fail(undefined);
    try {
      await call('package.build',{project_id:page.project_id,package:key,agent:builder.id,
        local_model:builder.signed_in === false ? localChoice(builder.id)?.model : undefined,attempt:uuid7()});
      reload();
    } catch (e) { fail({key,message:e instanceof Error ? e.message : String(e)}); }
    finally { start(''); }
  };
  return <section class="stage-packages" aria-label="Build">
    {error && <Failed>{error} <button class="btn" onClick={reload}>Read package activity again</button></Failed>}
    {!!ordered.length && <table aria-label="Packages in build order"><thead><tr>
      {columns.map(c => <th key={c} scope="col" data-column={c}>{c}</th>)}
    </tr></thead><tbody>{ordered.map(e => {
      if (e.body.kind !== 'package') return null;
      const {part, package:brief} = e.body;
      const job = runs.get(e.key);
      const active = job?.state === 'building' || job?.state === 'returned';
      const state = active ? job.state : changedPackage(page,e) && brief.state === 'ready' ? 'changed' : brief.state;
      const kept = (key:string) => page.items.some(i => i.element.key === key && i.element.body.kind === 'package' && i.element.body.package.state === 'kept');
      const waits = (preceding.get(e.key) ?? []).filter(key => !kept(key)).map(key => names.get(key) ?? key).join(', ');
      const waiting = state === 'ready' && brief.depends_on.some(key => !kept(key));
      const ready = state === 'ready' && !waiting;
      const who = job?.agent ?? (job && records.thoughts.get(job.thought)?.agent) ?? (ready ? builder?.id : undefined);
      const used = total.get(e.key);
      const stateLabel = waiting ? 'Waiting' : packageLabels[state];
      const title = [e.name, names.get(part) ?? part, waits && 'Waits for ' + waits, who && agentName(who),
        stateLabel, used != null && used.toLocaleString() + ' tokens'].filter(Boolean).join('\n');
      return <tr key={e.key} onClick={() => open(e.key)} title={title}>
        <td data-column="Package"><button type="button" class="package-name" title={title}>{e.name}</button>
          {failure?.key === e.key && <Failed>{failure.message}</Failed>}</td>
        <td data-column="Part" title={names.get(part) ?? part}>{names.get(part) ?? part}</td>
        <td data-column="Waits for" title={waits}>{waits}</td>
        <td data-column="Agent">{who && <span class="build-agent" title={agentName(who)}>
          <Working active={state === 'building'}><span class="build-mark"><Glyph agent={who} size={14}/></span></Working>{agentName(who)}</span>}</td>
        <td data-column="State">{state === 'returned' ? <button type="button" class="btn">See result</button>
          : ready && builder && data ? <button type="button" class="btn" disabled={!!starting} onClick={ev => {
            ev.stopPropagation(); void dispatch(e.key);
          }}>Start</button> : stateLabel}</td>
        <td data-column="Used" title={used == null ? undefined : used.toLocaleString() + ' tokens'}>
          {used == null ? '' : compact.format(used).toLowerCase()}</td>
      </tr>;
    })}</tbody></table>}
  </section>;
}
