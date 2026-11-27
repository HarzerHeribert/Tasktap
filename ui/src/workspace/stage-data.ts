// “Three stages”. A closed part, a returned job and a plan edit can all change
// the mark. Read the core again on their revisions, including in a split pane.
import { useEffect, useState } from 'preact/hooks';
import type { StageFacts } from '../../../core/proto/protocol.ts';
import { call, records, serves } from '../page.ts';

export function useStages(project: string, planRev?: number) {
  const [reply, setReply] = useState<{project: string; facts?: StageFacts; error?: string}>();
  const [retry, again] = useState(0);
  const available = serves('plan.stages') && !!project;
  const folder = records.projects.get(project)?.rev;
  const jobs = [...records.thoughts.values()].filter(t => t.project_id === project && t.workdir).map(t => t.rev).join(',');
  useEffect(() => {
    if (!available) return;
    let active = true;
    void (async () => {
      const facts = await call('plan.stages', { project_id: project });
      if (!active || !facts) return;
      // Home only needs the totals. A board needs every page of marks.
      let after = facts.next;
      while (after && planRev !== undefined && active) {
        const next = await call('plan.stages', { project_id: project, after });
        Object.assign(facts.parts, next.parts);
        after = next.next;
      }
      if (active) setReply({project, facts});
    })().catch(e => { if (active) setReply({project, error: String(e)}); });
    return () => { active = false; };
  }, [project, available, folder, jobs, planRev, retry]);
  return { ...(reply?.project === project ? reply : undefined), reload: () => again(n => n + 1) };
}

export function projectStage(facts: StageFacts) {
  switch (facts.current) {
    case 'vision': return 'Vision, ' + facts.vision_lines_taken + ' of 4 lines taken';
    case 'plan': return 'Plan, ' + facts.tested_parts + ' of ' + facts.total_parts + ' parts tested';
    case 'build': return 'Build, ' + facts.built_parts + ' of ' + facts.total_parts + ' parts built';
  }
}
