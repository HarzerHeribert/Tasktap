// “The 23 changes”, 21. Connections order the table. Only the package's existing dispatch rules decide whether a
// worker can actually start. “Realignment”: a returned result is a quiet state, never amber; Build is a tool.
import { useMemo, useState } from 'preact/hooks';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { agentName, records } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { Drawing } from '../drawings/index.tsx';
import { Done, Failed, Loading, Working } from '../signs/index.tsx';
import { uuid7 } from '../client.ts';
import { buildOrder } from './build-order.ts';
import { usePackageActivity } from './package-activity.ts';
import { launchPackage } from './plan-reader.ts';
import { buildingLabel, changedPackage, packageLabels } from './packages.tsx';

import { roleAgent } from './role-agents.ts';

const columns = ['Package','Part','Waits for','Agent','State','Used'];
const compact = new Intl.NumberFormat('en', {notation:'compact',maximumSignificantDigits:3});
export function BuildTable({page, open}: {page: PlanPage; open: (key:string) => void}) {
  const {data, error, reload} = usePackageActivity(page.project_id);
  const {ordered, preceding, names} = useMemo(() => buildOrder(page), [page]);
  const [starting, start] = useState('');
  const [failure, fail] = useState<{key:string; message:string}>();
  const build = roleAgent('build');
  const builder = build.available ? build : undefined;
  const kept = new Set(ordered.filter(e => e.body.kind === 'package' && e.body.package.state === 'kept').map(e => e.key));
  const runs = new Map(data?.runs.slice().reverse().map(r => [r.package, r]));
  const total = new Map<string, number>();
  for (const run of data?.runs ?? []) {
    if (run.used != null) total.set(run.package, (total.get(run.package) ?? 0) + run.used);
  }
  const dispatch = async (key: string) => {
    if (!builder || starting) return;
    start(key); fail(undefined);
    try {
      await launchPackage(page.project_id, key, uuid7());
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
      const state = job?.state === 'building' || job?.state === 'returned' || job?.state === 'discarded'
        ? job.state : brief.state === 'ready' && changedPackage(page,e) ? 'changed' : brief.state;
      const waits = (preceding.get(e.key) ?? []).filter(key => !kept.has(key)).map(key => names.get(key) ?? key).join(', ');
      const dispatchable = brief.state === 'ready' && job?.state !== 'building' && job?.state !== 'returned';
      const waiting = dispatchable && brief.depends_on.some(key => !kept.has(key));
      const ready = dispatchable && !waiting;
      const thought = job && records.thoughts.get(job.thought);
      const who = job?.agent ?? thought?.agent ?? (ready ? builder?.agent : undefined);
      const used = total.get(e.key);
      const usage = used == null ? undefined : used.toLocaleString() + (used === 1 ? ' token' : ' tokens');
      const markChanged = state === 'changed' && (waiting || (ready && !!builder && !!data));
      const stateLabel = waiting ? 'Waiting' : state === 'building'
        ? buildingLabel(thought?.created) : packageLabels[state];
      const title = [e.name, names.get(part) ?? part, waits && 'Waits for ' + waits, who && agentName(who),
        stateLabel, usage].filter(Boolean).join('\n');
      return <tr key={e.key} onClick={() => open(e.key)} title={title}>
        <td data-column="Package"><button type="button" class="package-name" title={title}><Drawing name="package"/>{e.name}</button></td>
        <td data-column="Part" title={names.get(part) ?? part}>{names.get(part) ?? part}</td>
        <td data-column="Waits for" title={waits}>{waits}</td>
        <td data-column="Agent">{who && <span class="build-agent" title={agentName(who)}>
          <Working active={state === 'building'}><span class="build-mark"><Glyph agent={who} size={14}/></span></Working>{agentName(who)}</span>}</td>
        <td data-column="State">{markChanged && <span class="package-changed">Changed</span>}{ready && builder && data ? <button type="button" class="btn" disabled={!!starting} onClick={ev => {
            ev.stopPropagation(); void dispatch(e.key);
          }}>Build{starting === e.key && <Loading local label="Starting the worker"/>}</button> : state === 'kept' ? <Done celebrate={false}>{stateLabel}</Done> : state === 'changed' && waiting ? 'Waiting' : stateLabel}</td>
        <td data-column="Used" title={usage}>
          {used == null ? '' : compact.format(used).toLowerCase()}</td>
      </tr>;
    })}</tbody></table>}
    {failure && <Failed>{names.get(failure.key) ?? failure.key} — {failure.message}</Failed>}
  </section>;
}
