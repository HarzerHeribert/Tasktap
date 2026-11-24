// “Working in parallel”: package 2 mounts its per-project plan switches here.
import { projects } from '../page.ts';
import { Row } from './form.tsx';
export function ProjectsPane(){
  return <>{projects().filter(p=>p.kind==='folder').map(p=><Row key={p.id} name={p.name}><span class="v">{p.folder}</span></Row>)}</>;
}
