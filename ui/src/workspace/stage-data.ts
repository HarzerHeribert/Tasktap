// “Three stages”. A closed part, a returned job and a plan edit can all change
// the mark. Read the core again on their revisions, including in a split pane.
import { useEffect, useState } from 'preact/hooks';
import type { StageFacts } from '../../../core/proto/protocol.ts';
import { call, records, serves } from '../page.ts';
import { planFor } from './plan-reader.ts';

// Opening Home can reveal hundreds of folders. Limit its stage reads so a new
// board or an Answer key can still send a request to the core immediately.
const homeReads: (() => void)[] = [];
let reading = 0;
const firstPages = new Map<string, { revision: string; read: Promise<StageFacts> }>();
// “Realignment” contract: `plan.facts` carries the written stage facts. A core that predates it still answers
// `plan.stages` with the same shape.
const factsCall = () => (serves('plan.facts') ? 'plan.facts' : 'plan.stages') as 'plan.facts';

function firstPage(project: string, revision: string, summary: boolean) {
  const cached = firstPages.get(project);
  if (cached?.revision === revision) return cached.read;
  const read = new Promise<StageFacts>((resolve, reject) => {
    const start = () => {
      if (summary) reading++;
      void call(factsCall(), { project_id: project }).then(resolve, reject).finally(() => {
        if (summary) {
          reading--;
          homeReads.shift()?.();
        }
      });
    };
    if (summary && reading >= 4) homeReads.push(start);
    else start();
  });
  firstPages.set(project, { revision, read });
  void read.catch(() => {
    if (firstPages.get(project)?.read === read) firstPages.delete(project);
  });
  return read;
}

export function useStages(project: string, planRev?: number) {
  const [reply, setReply] = useState<{ project: string; facts?: StageFacts; error?: string }>();
  const [retry, again] = useState(0);
  const available = (serves('plan.facts') || serves('plan.stages')) && !!project;
  const folder = records.projects.get(project)?.rev;
  const jobs = [...records.thoughts.values()]
    .filter((t) => t.project_id === project && t.workdir)
    .map((t) => t.rev)
    .join(',');
  const revision = [folder, jobs, project && planFor(project).page?.rev].join('/');
  useEffect(() => {
    if (!available) return;
    let active = true;
    const read = async () => {
      if (!active) return;
      const first = await firstPage(project, revision, planRev === undefined);
      if (!active || !first) return;
      const facts = { ...first, parts: { ...first.parts } };
      // Home only needs the totals. A board needs every page of marks.
      let after = facts.next;
      while (after && planRev !== undefined && active) {
        const next = await call(factsCall(), { project_id: project, after });
        Object.assign(facts.parts, next.parts);
        after = next.next;
      }
      if (active) setReply({ project, facts });
    };
    void read().catch((e) => {
      if (active)
        setReply((previous) => ({
          project,
          facts: previous?.project === project ? previous.facts : undefined,
          error: String(e instanceof Error ? e.message : e).replace(/^Error:\s*/, ''),
        }));
    });
    return () => {
      active = false;
    };
  }, [project, available, revision, planRev, retry]);
  return { ...(reply?.project === project ? reply : undefined), reload: () => again((n) => n + 1) };
}

export function projectStage(facts: StageFacts) {
  switch (facts.current) {
    case 'vision':
      return 'Vision, ' + (facts.vision_lines_written ?? facts.vision_lines_taken) + ' of 4 lines written';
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
