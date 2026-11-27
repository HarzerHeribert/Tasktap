// “Three stages”. A closed part, a returned job and a plan edit can all change
// the mark. Read the core again on their revisions, including in a split pane.
import { useEffect, useState } from 'preact/hooks';
import type { StageFacts } from '../../../core/proto/protocol.ts';
import { call, records, serves } from '../page.ts';

// Opening Home can reveal hundreds of folders. Limit its stage reads so a new
// board or an Answer key can still send a request to the core immediately.
const homeReads: (() => void)[] = [];
let reading = 0;
function readHomeStage(read: () => Promise<void>) {
  const start = () => {
    reading++;
    void read().finally(() => {
      reading--;
      homeReads.shift()?.();
    });
  };
  if (reading < 4) start();
  else homeReads.push(start);
}

export function useStages(project: string, planRev?: number) {
  const [reply, setReply] = useState<{ project: string; facts?: StageFacts; error?: string }>();
  const [retry, again] = useState(0);
  const available = serves('plan.stages') && !!project;
  const folder = records.projects.get(project)?.rev;
  const jobs = [...records.thoughts.values()]
    .filter((t) => t.project_id === project && t.workdir)
    .map((t) => t.rev)
    .join(',');
  useEffect(() => {
    if (!available) return;
    let active = true;
    const read = async () => {
      if (!active) return;
      const facts = await call('plan.stages', { project_id: project });
      if (!active || !facts) return;
      // Home only needs the totals. A board needs every page of marks.
      let after = facts.next;
      while (after && planRev !== undefined && active) {
        const next = await call('plan.stages', { project_id: project, after });
        Object.assign(facts.parts, next.parts);
        after = next.next;
      }
      if (active) setReply({ project, facts });
    };
    const attempt = () =>
      read().catch((e) => {
        if (active)
          setReply((previous) => ({
            project,
            facts: previous?.project === project ? previous.facts : undefined,
            error: e instanceof Error ? e.message : String(e),
          }));
      });
    if (planRev === undefined) readHomeStage(attempt);
    else void attempt();
    return () => {
      active = false;
    };
  }, [project, available, folder, jobs, planRev, retry]);
  return { ...(reply?.project === project ? reply : undefined), reload: () => again((n) => n + 1) };
}

export function projectStage(facts: StageFacts) {
  switch (facts.current) {
    case 'vision':
      return 'Vision, ' + facts.vision_lines_taken + ' of 4 lines taken';
    case 'plan':
      return (
        'Plan, ' +
        facts.tested_parts +
        ' of ' +
        facts.total_parts +
        (facts.total_parts === 1 ? ' part tested' : ' parts tested')
      );
    case 'build':
      return (
        'Build, ' +
        facts.built_parts +
        ' of ' +
        facts.total_parts +
        (facts.total_parts === 1 ? ' part built' : ' parts built')
      );
  }
}
