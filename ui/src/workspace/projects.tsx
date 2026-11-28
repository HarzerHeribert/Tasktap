import type { Project, ProjectPatch } from '../../../core/proto/protocol.ts';
import { call, fail, projects, serves } from '../page.ts';
import { useState } from 'preact/hooks';
import { ui } from './model.ts';
import { Choice, MenuChip, Row } from './form.tsx';
import { ProjectSettings } from './project-settings.tsx';

function change(project: Project, patch: Partial<ProjectPatch>) {
  void call('put', { c: 'projects', id: project.id, patch }).catch(fail);
}

export function ProjectsPane() {
  const folders = projects().filter(p => p.kind === 'folder');
  const [choice, choose] = useState(ui.view);
  const p = folders.find(p => p.id === choice) ?? folders[0];
  // No project yet: what is true, in the row's place, and nothing more (handbook 1.1).
  if (!p) return <Row name="Project"><span class="v">No project</span></Row>;
  const end = Math.max(0, p.folder.lastIndexOf('/'), p.folder.lastIndexOf('\\'));
  return <>
    <Row name="Project"><MenuChip name="Project" value={p.id}
      options={folders.map(p => ({value:p.id,label:p.name}))} choose={choose} /></Row>
    <section key={p.id}>
      <Row name="Folder"><span class="v project-folder" tabIndex={0} title={p.folder} aria-label={p.folder}><span>{p.folder.slice(0, end)}</span><span>{p.folder.slice(end)}</span></span></Row>
      {serves('settings.project') && <ProjectSettings project={p.id} />}
      <Row name="Other names">
        <input class="text" aria-label={p.name + ' other names'} defaultValue={p.aliases.join(', ')}
          onBlur={e => {
            const aliases = e.currentTarget.value.split(',').map(word => word.trim()).filter(Boolean);
            if (aliases.join(', ') !== p.aliases.join(', ')) change(p, { aliases });
          }}/>
      </Row>
      {p.git && <Row name="Agent working folder">
        <Choice name={p.name + ' working folder'} value={p.isolate}
          all={[[ 'busy', 'A copy when busy' ], [ 'always', 'Always a copy' ], [ 'never', 'In this folder' ]]}
          set={isolate => change(p, { isolate })}/>
      </Row>}
    </section>
  </>;
}
