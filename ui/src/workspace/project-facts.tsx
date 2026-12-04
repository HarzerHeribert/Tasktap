// “Same page”, 3.5. The head of the project's pages says what exists, never a stage: how many parts there are and how
// many have been drawn for, which agents are working, and the packages that stand in the Build table.
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { plural } from '../ui.tsx';
import { projectFacts } from './part-glance.ts';

export function ProjectFacts({ page, building, openBuild, filter }: { page: PlanPage; building: boolean; openBuild: () => void; filter?: (kind: 'parts' | 'packages') => void }) {
  const { parts, drawn, working } = projectFacts(page);
  const packages = page.items.filter((i) => i.element.body.kind === 'package').length;
  if (!parts && !working && !packages) return null;
  return <div class="project-facts" role="group" aria-label="The project">
    {parts > 0 && <span>{filter ? <button class="thing-link" role="link" onClick={() => filter('parts')}>{plural(parts, 'part', 'parts')}</button> : plural(parts, 'part', 'parts')}, {drawn} drawn</span>}
    {working > 0 && <span>{plural(working, 'agent', 'agents')} working</span>}
    {packages > 0 && <button type="button" aria-current={building ? 'page' : undefined} class={filter ? 'thing-link' : undefined} role={filter ? 'link' : undefined} onClick={filter ? () => filter('packages') : openBuild}>
      {plural(packages, 'package', 'packages')}</button>}
  </div>;
}
