// “Routing”: Settings lists the folders the person opened. Package 2 mounts
// its per-project plan switches alongside these folder preferences.
import type { Project, ProjectPatch } from '../../../core/proto/protocol.ts';
import { call, fail, projects } from '../page.ts';
import { Choice, Row } from './form.tsx';

function change(project: Project, patch: Partial<ProjectPatch>) {
  void call('put', { c: 'projects', id: project.id, patch }).catch(fail);
}

export function ProjectsPane() {
  return <>{projects().filter(p => p.kind === 'folder').map(p =>
    <section key={p.id}>
      <Row name={p.name}><span class="v">{p.folder}</span></Row>
      <Row name="Other names">
        <input class="text" aria-label={p.name + ' other names'} defaultValue={p.aliases.join(', ')}
          onBlur={e => {
            const aliases = e.currentTarget.value.split(',').map(word => word.trim()).filter(Boolean);
            if (aliases.join(', ') !== p.aliases.join(', ')) change(p, { aliases });
          }}/>
      </Row>
      {p.git && <Row name="Where its agent works">
        <Choice name={p.name + ' working folder'} value={p.isolate}
          all={[[ 'busy', 'A copy when busy' ], [ 'always', 'Always a copy' ], [ 'never', 'In this folder' ]]}
          set={isolate => change(p, { isolate })}/>
      </Row>}
    </section>)}</>;
}
