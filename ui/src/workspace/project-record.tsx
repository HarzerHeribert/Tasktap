// “Package 28. Record”. Keep days in local time. The cursor belongs to the
// chosen filter so a page of ordinary work cannot hide an older decision.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProjectRecord, RecordPage } from '../../../core/proto/protocol.ts';
import { agentName, call } from '../page.ts';
import { Failed, Loading } from '../signs/index.tsx';
import { Drawing, tools, type ToolName } from '../drawings/index.tsx';
import { Glyph } from '../ui.tsx';
import './project-record.css';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const actors: Record<string, string> = { you: 'You', helper: 'Helper', outside: 'Outside Tasktap', external: 'External agent' };
const actionText = (line: ProjectRecord) =>
  ['Decision','Run','Package','Question','Note'].includes(line.tool) ? line.action + ' “' + line.thing + '”' : line.action + ' ' + line.thing;
const otherTools: Record<string, ToolName | 'board'> = { vision:'board', part:'select', board:'board', question:'note', drawing:'pen', run:'package' };
function RecordTool({ name }: { name: string }) {
  const kind = name.toLowerCase();
  const drawing = tools.find(t => t === kind) ?? otherTools[kind] ?? 'board';
  return <Drawing name={drawing}/>;
}
const speaker = (id: string) => actors[id] ?? agentName(id);

export function ProjectRecordView({ project, name, version, back, visit, historical }: {
  project: string; name: string; version?: string; back: () => void;
  visit: (line: ProjectRecord) => void; historical?: ProjectRecord;
}) {
  const [decisions, filter] = useState(false);
  const [page, setPage] = useState<RecordPage | undefined>();
  const [error, fail] = useState('');
  const [reading, busy] = useState(false);
  const [attempt, retry] = useState(0);
  const generation = useRef(0);
  const [usedFilter, setUsedFilter] = useState(false);
  async function read(before?: string) {
    const current = ++generation.current;
    busy(true);
    fail('');
    try {
      const result = await call('plan.record', { project_id: project, before, decisions });
      if (current === generation.current)
        setPage(last => before && last ? { lines: [...last.lines, ...result.lines], next: result.next } : result);
    } catch (e) {
      if (current === generation.current) fail(e instanceof Error ? e.message : String(e));
    } finally {
      if (current === generation.current) busy(false);
    }
  }
  useEffect(() => {
    void read();
    return () => { generation.current++; };
  }, [project, version, decisions, attempt]);
  const days = new Map<string, ProjectRecord[]>();
  const today = date.format(Date.now());
  for (const line of page?.lines ?? []) {
    if (decisions && !line.decision) continue;
    const stamp = date.format(line.when);
    const key = stamp === today ? 'Today' : stamp;
    const group = days.get(key) ?? [];
    group.push(line);
    days.set(key, group);
  }
  return <section class="project-record" aria-label="Project record">
    <header class="part-heading path-heading">
      <h1><button type="button" title={name} onClick={back}>{name}</button><span aria-hidden="true">›</span>Record</h1>
      {!historical && (usedFilter || !!page?.lines.length) && <nav class="plan-view-switch" aria-label="Record filter">
        {['All', 'Decisions'].map((label, i) => <button key={label} type="button" aria-pressed={decisions === !!i}
          onClick={() => { if (decisions !== !!i) { setUsedFilter(true); setPage(undefined); filter(!!i); } }}>{label}</button>)}
      </nav>}
      <button class="path-up" onClick={back}><kbd>esc</kbd>Board</button>
    </header>
    {historical ? <div class="record-entry">
      <h2>{speaker(historical.who)} {actionText(historical)}</h2>
      <p class="record-tool"><RecordTool name={historical.tool}/>{historical.tool} <time dateTime={new Date(historical.when).toISOString()}>{date.format(historical.when)} {clock.format(historical.when)}</time></p>
      {historical.replaces && <p>Replaces “{historical.replaces}”</p>}
      <button type="button" class="btn" onClick={() => visit(historical)}>Back to record</button>
    </div> : <>
      {error && <Failed>{error} <button type="button" class="btn" onClick={() => retry(n => n + 1)}>Read record again</button></Failed>}
      {reading && !page && <Loading label="Reading project record"/>}
      {[...days].map(([day, lines]) => <section key={day} class="record-day" aria-label={day}>
        <h2>{day}</h2>
        {lines.map(line => {
          const who = speaker(line.who);
          const detail = line.replaces ? 'Replaces “' + line.replaces + '”' : line.tool;
          const words = who + ' ' + actionText(line) + ' at ' + clock.format(line.when) + (detail ? ' ' + detail : '');
          return <button type="button" class="record-row" key={line.id} onClick={() => visit(line)} title={words} aria-label={words}>
            <span class="record-who">{!actors[line.who] && <Glyph agent={line.who} size={14}/>}<span>{who}</span></span>
            <span class="record-action">{actionText(line)}</span>
            <time dateTime={new Date(line.when).toISOString()}>at {clock.format(line.when)}</time>
            {detail && <span class="record-tool"><RecordTool name={line.tool}/>{detail}</span>}
          </button>;
        })}
      </section>)}
      {page?.next && <button class="btn record-older" disabled={reading} onClick={() => void read(page.next!)}>Earlier entries{reading && <Loading local label="Reading project record"/>}</button>}
    </>}
  </section>;
}
