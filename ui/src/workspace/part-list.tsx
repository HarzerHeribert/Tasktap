// “The 23 changes”, 20. Board, List and the part page use the same five facts. “Realignment”, decision 13: the
// facts say what was done (Sketched, Drawn, Tested, Building, Built); Agreed is a separate free mark.
// A missing date stays blank until the core has observed an edit on this Mac.
import { useState } from 'preact/hooks';
import type { Agreement, PartStage, PlanPage, StageFacts } from '../../../core/proto/protocol.ts';
import { StageMark } from '../drawings/index.tsx';
import { Failed, Loading } from '../signs/index.tsx';
import { records, serves } from '../page.ts';
import { stageSteps } from '../drawings/index.tsx';
import { usePackageActivity } from './package-activity.ts';
import { changedPackage, packageLabels } from './packages.tsx';
import { MenuChip } from './form.tsx';
import './part-list.css';

const steps = stageSteps;
const columns = ['Part', 'Stage', 'Open', 'Package', 'Changed'] as const;
type Column = (typeof columns)[number];
const collate = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const rank = (facts?: PartStage) => (facts ? steps.reduce((n, s, i) => n + (facts[s] ? 1 << i : 0), 0) : -1);

export function PartMark({ facts, agreement, compact = false }: { facts?: PartStage; agreement?: Agreement; compact?: boolean }) {
  const last = steps.findLast((s) => facts?.[s]);
  return (
    <span class="part-stage">
      <StageMark facts={facts} />
      {last && <span>{last[0]!.toUpperCase() + last.slice(1)}</span>}
      {agreement === 'agreed' && <AgreedMark state={agreement} compact={compact} />}
    </span>
  );
}

/** A saved agreement shows on the board card and in the stage column of the list. */
function AgreedMark({ state, compact }: { state: Agreement; compact: boolean }) {
  if (state !== 'agreed') return null;
  return <span class="agreed-mark" data-on role={compact ? 'img' : undefined} aria-label={compact ? 'Agreed' : undefined} title="Agreed">
    <svg class="agreed-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6"/></svg>{!compact && 'Agreed'}
  </span>;
}

export function PartList({
  page,
  facts,
  error,
  retry,
  open,
}: {
  page: PlanPage;
  facts?: StageFacts;
  error?: string;
  retry: () => void;
  open: (key: string) => void;
}) {
  const [sort, setSort] = useState<{ by: Column; desc: boolean }>({ by: 'Part', desc: false });
  const { data, error: jobError, reload } = usePackageActivity(page.project_id);
  const by = (column: Column) =>
    setSort({ by: column, desc: sort.by === column ? !sort.desc : column === 'Changed' });
  const elements = new Map(page.items.map(({ element }) => [element.key, element]));
  const packages = new Map<string, { name: string; state: string }[]>();
  const jobs = new Map(
    data?.runs
      .slice()
      .reverse()
      .map((r) => [r.package, r]),
  );
  for (const e of elements.values()) {
    if (e.body.kind === 'package') {
      const run = jobs.get(e.key);
      const state =
        run?.state ??
        (e.body.package.state === 'ready' && changedPackage(page, e) ? 'changed' : e.body.package.state);
      const agent = run && records.thoughts.get(run.thought)?.agent;
      const label =
        state === 'building' && agent
          ? 'Building, ' + (records.agents.get(agent)?.name ?? agent)
          : packageLabels[state];
      const lines = packages.get(e.body.part) ?? [];
      lines.push({ name: e.name, state: label });
      packages.set(e.body.part, lines);
    }
    // Decision 4: an open question is plan content at its element and leaves every count.
  }
  const rows = [...elements.values()]
    .filter((e) => e.body.kind === 'part')
    .map((e) => {
      const stage = facts?.parts[e.key],
        lines = packages.get(e.key) ?? [];
      return {
        key: e.key,
        stage,
        agreement: page.items.find((i) => i.element.key === e.key)?.agreement,
        Part: e.name,
        Stage: rank(stage),
        Open: stage?.open_challenges ?? 0,
        Package: lines.map((line) => line.state).join(', '),
        description: lines.map((line) => line.name + ' — ' + line.state).join('\n'),
        Changed: stage?.changed ?? 0,
      };
    })
    .sort((a, b) => {
      const x = a[sort.by],
        y = b[sort.by];
      const difference =
        typeof x === 'number' && typeof y === 'number' ? x - y : collate.compare(String(x), String(y));
      return (
        (sort.desc ? -difference : difference) || collate.compare(a.Part, b.Part) || a.key.localeCompare(b.key)
      );
    });
  return (
    <div class="part-list">
      {error && (
        <Failed>
          {error}{' '}
          <button class="btn" onClick={retry}>
            Read stages again
          </button>
        </Failed>
      )}
      {jobError && <Failed>{jobError} <button class="btn" onClick={reload}>Read package activity again</button></Failed>}
      {serves('plan.facts') && !facts && !error && <Loading label="Reading part stages" />}
      {!!rows.length && (
        <>
          <div class="compact-sort">
            <MenuChip
              name={'Sort parts, ' + sort.by + ', ' + (sort.desc ? 'descending' : 'ascending')}
              label={sort.by + (sort.desc ? ' ↓' : ' ↑')}
              value={sort.by}
              options={columns.map((c) => ({ value: c, label: c }))}
              choose={(s) => by(s as Column)}
            />
          </div>
          <table aria-label="Parts">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c}
                    scope="col"
                    data-column={c}
                    aria-sort={sort.by === c ? (sort.desc ? 'descending' : 'ascending') : undefined}
                  >
                    <button type="button" onClick={() => by(c)}>
                      {c}
                      {sort.by === c && <span aria-hidden="true">{sort.desc ? ' ↓' : ' ↑'}</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} onClick={() => open(r.key)}>
                  <td data-column="Part">
                    <button
                      type="button"
                      title={r.Part}
                      onClick={(e) => {
                        e.stopPropagation();
                        open(r.key);
                      }}
                    >
                      {r.Part}
                    </button>
                  </td>
                  <td data-column="Stage">
                    <PartMark facts={r.stage} agreement={r.agreement} compact />
                  </td>
                  <td data-column="Open">
                    {r.Open > 0 && <span title={r.Open + (r.Open === 1 ? ' open challenge point' : ' open challenge points')}>{r.Open}</span>}
                  </td>
                  <td data-column="Package" title={r.description}>
                    {r.Package}
                  </td>
                  <td data-column="Changed">
                    {!!r.Changed && (
                      <time
                        title={new Date(r.Changed).toLocaleString()}
                        dateTime={new Date(r.Changed).toISOString()}
                      >
                        {new Date(r.Changed).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                      </time>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
