// “Three stages”. The sidebar and project page share each read. The totals
// describe the whole project even when the part-by-part reply is paginated.
import type { StageFacts } from '../../../core/proto/protocol.ts';
import { useEffect } from 'preact/hooks';
import { call, records, redraw, serves } from '../page.ts';
import { planFor } from './plan-reader.ts';

type Summary = { revision: string; facts?: StageFacts; error?: string };
const summaries = new Map<string, Summary>();
export function useStages(project: string) {
  const revision = [records.projects.get(project)?.rev, planFor(project).page?.rev].join('/');
  const enabled = records.projects.get(project)?.kind === 'folder' && serves('plan.stages');
  useEffect(() => {
    if (!enabled || summaries.get(project)?.revision === revision) return;
    const summary: Summary = { revision, facts: summaries.get(project)?.facts };
    summaries.set(project, summary);
    void call('plan.stages', { project_id: project }).then(facts => {
      summary.facts = facts;
    }, reason => {
      summary.error = String(reason);
      summary.facts = undefined;
    }).finally(() => { if (summaries.get(project) === summary) redraw(); });
  }, [project, revision, enabled]);
  return enabled ? summaries.get(project) : undefined;
}
