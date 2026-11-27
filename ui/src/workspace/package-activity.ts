// The part, Home and the notch read the same package return and helper line.
import { useEffect, useState } from 'preact/hooks';
import type { PackageActivity, Thought } from '../../../core/proto/protocol.ts';
import { call, records, serves } from '../page.ts';

const pending = new Map<string, Promise<PackageActivity>>();

function readActivity(project: string, stamp: string) {
  const key = project + '/' + stamp;
  let read = pending.get(key);
  if (!read) {
    read = call('package.activity', project).finally(() => pending.delete(key));
    pending.set(key, read);
  }
  return read;
}

export function usePackageActivity(project: string) {
  const [data, setData] = useState<PackageActivity>();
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
    if (project && serves('package.activity'))
      void readActivity(project, stamp).then(
        (next) => {
          if (active) {
            setData(next);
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
  return { data, error, reload: () => retry(n => n + 1) };
}

export function usePackageReturn(t: Thought) {
  const { data } = usePackageActivity(t.workdir ? t.project_id ?? '' : '');
  const run = data?.runs.find(r => r.thought === t.id);
  return { run, line: run?.result && data?.checks.find(c => c.result === run.result)?.line };
}
