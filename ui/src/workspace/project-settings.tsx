// “The project's folder” and “AGENTS.md”: use the service's actual settings
// for the selected folder. Each write carries both values from that same read.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProjectSettings as Options } from '../../../core/proto/protocol.ts';
import { call, records } from '../page.ts';
import { Row, Switch } from './form.tsx';
import { ui } from './model.ts';

function OptionsFor({ project }: { project: string }) {
  const [options, set] = useState<Options | null>(null);
  const [error, say] = useState('');
  const [busy, wait] = useState(false);
  const pending = useRef(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let here = true;
    void call('settings.project', { project_id: project }).then((v) => { if (here) set(v); },
      (e: Error) => { if (here) say(e.message); });
    return () => { here = false; };
  }, [project, attempt]);
  const change = async (key: keyof Options, on: boolean) => {
    if (!options || pending.current) return;
    pending.current = true;
    wait(true);
    say('');
    try { set(await call('settings.project', { project_id: project, set: { ...options, [key]: on } })); }
    catch (e) { say(e instanceof Error ? e.message : String(e)); }
    finally { pending.current = false; wait(false); }
  };
  return <>
    {options && <div class="project-settings" aria-busy={busy}>
      <Row name="Keep the plan in git" hint="Git can track this project’s plan files."><Switch name="Keep the plan in git" on={options.plan_in_git} set={(on) => change('plan_in_git', on)} /></Row>
      <Row name="Write AGENTS.md" hint="Tasktap updates its project block when the purpose or parts change."><Switch name="Write AGENTS.md" on={options.agents_md} set={(on) => change('agents_md', on)} /></Row>
    </div>}
    {error && <p role="alert">{error} <button class="btn" onClick={() => { say(''); retry(attempt + 1); }}>Read settings again</button></p>}
  </>;
}
export function ProjectSettings() {
  const projects = [...records.projects.values()].filter((p) => p.open && p.kind === 'folder').sort((a,b) => a.name.localeCompare(b.name));
  const [choice, choose] = useState(ui.view);
  const id = projects.some((p) => p.id === choice) ? choice : projects[0]?.id;
  if (!id) return null;
  return <><h3>Project plan</h3><Row name="Project"><select aria-label="Project" value={id} onChange={(e) => choose(e.currentTarget.value)}>
    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Row><OptionsFor key={id} project={id} /></>;
}
