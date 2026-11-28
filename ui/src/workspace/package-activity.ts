// The part, Home and the notch read the same package return and helper line.
import { useEffect, useState } from 'preact/hooks';
import type { PackageActivity, Thought } from '../../../core/proto/protocol.ts';
import type { ActivitySummary } from './surface-protocol.ts';
import { uuid7 } from '../client.ts';
import { roleAgent } from './role-agents.ts';
import { call, records, serves } from '../page.ts';

type Summary = ActivitySummary & { legacyMessages?:PackageActivity['messages'] };
const pending = new Map<string, Promise<Summary>>();

// Older running cores advertise only the combined reply. Keep their wire
// format at this seam while a project still has sessions on that core.
async function summary(project:string):Promise<Summary> {
  if (serves('package.summary')) {
    let page = await call('package.summary',{project_id:project,cursor:null});
    const {runs,checks,message_counts,choose_reviewer} = page;
    while (page.next) {
      page = await call('package.summary',{project_id:project,cursor:page.next});
      runs.push(...page.runs); checks.push(...page.checks);
      Object.assign(message_counts,page.message_counts);
    }
    return {runs,checks,message_counts,choose_reviewer};
  }
  const {messages,...data} = await call('package.activity',project);
  const counts:Record<string,number> = {};
  for (const {message} of messages) counts[message.package] = (counts[message.package] ?? 0) + 1;
  return {...data,message_counts:counts,legacyMessages:messages};
}

export function buildPackage(project:string, key:string, attempt = uuid7()) {
  const args = {project_id:project,package:key,attempt};
  if (serves('package.summary')) return call('package.build',args);
  const role = roleAgent('build');
  return call('package.build',{...args,agent:role.agent,local_model:role.local?.model ?? null});
}

function readActivity(project: string, stamp: string) {
  const key = project + '/' + stamp;
  let read = pending.get(key);
  if (!read) {
    read = summary(project).finally(() => pending.delete(key));
    pending.set(key, read);
  }
  return read;
}

export function usePackageActivity(project: string) {
  const [data, setData] = useState<{project:string; summary:Summary}>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const stamp = [
    attempt,
    records.projects.get(project)?.rev,
    ...[...records.thoughts.values()].filter((t) => t.project_id === project).map((t) => t.rev),
    ...[...records.sessions.values()].filter((s) => s.project_id === project).map((s) => s.rev),
  ].join(',');
  useEffect(() => {
    let active = true;
    if (project && (serves('package.summary') || serves('package.activity')))
      void readActivity(project, stamp).then(
        (next) => {
          if (active) {
            setData({project,summary:next});
            setError('');
          }
        },
        (e) => {
          if (active) setError(String(e instanceof Error ? e.message : e).replace(/^Error:\s*/, ''));
        },
      );
    return () => {
      active = false;
    };
  }, [project, stamp]);
  return { data:data?.project===project ? data.summary : undefined, error, reload: () => retry(n => n + 1) };
}

export function usePackageReturn(t: Thought) {
  const { data } = usePackageActivity(t.workdir ? t.project_id ?? '' : '');
  const run = data?.runs.find(r => r.thought === t.id);
  return { run, line: run?.result && data?.checks.find(c => c.result === run.result)?.line };
}
