// “Home”: both windows read the same questions, plan proposals and results.
// The core changes the project or session revision when its review list or usage changes.
import { useEffect, useState } from 'preact/hooks';
import type { HomeNumbers, HomeNeedsPage, HomePlanNeed, Question, Thought } from '../../core/proto/protocol.ts';
import { pending } from './changes.tsx';
import { CallError } from './client.ts';
import { call, core, fail, openQuestions, projects, records, redraw, serves, unheard } from './page.ts';

const plans = new Map<string, { rev: number; rows: HomePlanNeed[] }>();
export const homeFigures = { value: undefined as HomeNumbers | undefined, error: '', retrying: false, retry: () => {} };
export function questionProject(q: Question) {
  return records.sessions.get(q.session_id ?? '')?.project_id ?? records.thoughts.get(q.thought_id ?? '')?.project_id
    ?? [...plans].find(([, p]) => p.rows.some(n => n.question === q.id))?.[0];
}
export const planNeeds = () => projects().flatMap(p => (plans.get(p.id)?.rows ?? [])
  .filter(n => !n.question).map(row => ({ project: p.id, row })));
export function draftResult(t: Thought) {
  const project = t.project_id;
  if (!project || t.status !== 'done' || pending(t) || t.id !== localStorage.getItem('tasktap.draft-request.' + project)) return false;
  return plans.get(project)?.rows.some(n => n.key === 'draft') || localStorage.getItem('tasktap.taken-draft.' + project) === t.id;
}
export const resultNeeds = () => [...records.thoughts.values()]
  .filter(t => !draftResult(t))
  .filter(t => t.mode !== 'note' && (pending(t) || (!t.read && !unheard(t) && (t.status === 'done' || t.status === 'failed'))))
  .sort((a,b) => Number(pending(b)) - Number(pending(a)) || b.updated - a.updated);
export const needsCount = () => openQuestions().length + planNeeds().length + resultNeeds().length;

async function readPlanNeeds(project_id: string) {
  const rows: HomePlanNeed[] = [];
  let cursor: string | null = null;
  do {
    const page: HomeNeedsPage = await call('home.needs', { project_id, cursor });
    rows.push(...page.needs);
    cursor = page.next;
  } while (cursor);
  return rows;
}

export function useHomeData(on = true) {
  const folders = projects().filter(p => p.kind === 'folder');
  const projectRevision = folders.map(p => p.id + '/' + p.rev).join(',');
  const [retry, setRetry] = useState(0);
  const ready = on && core.in && serves('home.needs');
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    let timer: number | undefined;
    for (const id of plans.keys()) if (!folders.some(p => p.id === id)) plans.delete(id);
    // Page through one folder at a time, even when dozens of folders reopened together.
    void (async () => {
      for (const p of folders) {
        if (plans.get(p.id)?.rev === p.rev) continue;
        const rows = await readPlanNeeds(p.id);
        if (cancelled) return;
        plans.set(p.id, { rev: p.rev, rows });
        redraw();
      }
    })().catch(e => {
      if (cancelled) return;
      if (e instanceof CallError && e.code === 'conflict') timer = window.setTimeout(() => setRetry(n => n + 1), 100);
      else fail(e);
    });
    return () => { cancelled = true; clearTimeout(timer); };
  }, [ready, projectRevision, retry]);

  // Quiet pages make no calls. A reset wakes the reading once even if every agent is idle.
  const rev = (rows: Iterable<{rev: number}>) => {
    let max = 0, count = 0;
    for (const r of rows) { max = Math.max(max, r.rev); count++; }
    return max + '/' + count;
  };
  const changes = [records.questions, records.sessions, records.thoughts].map(rows => rev(rows.values())).join(',');
  const [reset, setReset] = useState(0);
  const numbersReady = ready && serves('home.numbers');
  useEffect(() => {
    if (!numbersReady) { homeFigures.retrying = false; return; }
    let cancelled = false;
    let timer: number | undefined;
    // “Twelve rules of craft”, waiting. Keep the recovery key in place while its read is pending.
    homeFigures.retry = () => {
      if (homeFigures.retrying) return;
      homeFigures.retrying = true;
      setReset(v => v + 1);
      redraw();
    };
    void call('home.numbers', {}).then(n => {
      if (cancelled || !n) return;
      homeFigures.value = n;
      homeFigures.retrying = false;
      homeFigures.error = '';
      const ends = n.usage.flatMap(u => u.resets === null ? [] : [u.resets]).filter(t => t > Date.now());
      if (ends.length) timer = window.setTimeout(() => setReset(v => v + 1), Math.min(2_147_483_647, Math.min(...ends) - Date.now() + 1));
      redraw();
    }, e => { if (!cancelled) { homeFigures.retrying = false; homeFigures.error = e instanceof Error ? e.message : String(e); redraw(); } });
    return () => { cancelled = true; clearTimeout(timer); };
  }, [numbersReady, changes, reset, projectRevision]);
}

export const projectOfResult = (t: Thought) => t.project_id ?? records.sessions.get(t.session_id ?? '')?.project_id;
export function usageValue(row: HomeNumbers['usage'][number]) {
  const format = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const amount = row.limit ?? row.used;
  const unit = row.unit === 'percent' ? '%' : ' ' + (amount === 1 && row.unit === 'tokens' ? 'token' : row.unit);
  return format(row.used) + (row.limit === null ? '' : ' / ' + format(row.limit)) + unit;
}
