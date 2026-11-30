// Delivery belongs to the live session. Two sessions can use the same agent.
import { useState } from 'preact/hooks';
import type { PlanActivity, PlanPage, DeliveryAgent } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import './delivery.css';

type Places = { page?: PlanPage; at: string | string[] };
function recipients({ page, at }: Places) {
  const agents = new Map<string, DeliveryAgent>();
  for (const key of typeof at === 'string' ? [at] : at) {
    for (const agent of page?.activity?.unread[key] ?? []) agents.set(agent.session, agent);
  }
  return [...agents.values()];
}
const waiting = (id: string) => agentName(id) + ' has not read this change yet';

export function DeliveryRings(places: Places) {
  const agents = recipients(places);
  return agents.length ? <span class="delivery-rings">{agents.map(({session, agent}) =>
    <span key={session} role="img" class="delivery-ring" aria-label={waiting(agent)} title={waiting(agent)}>
      <svg class="delivery-outline" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5"/></svg>
      <Glyph agent={agent} size={12}/>
    </span>)}</span> : null;
}

export function Difference({page, file}: {page?: PlanPage; file: string}) {
  return page?.activity?.different.includes(file) ? <small class="picture-difference">The result differs</small> : null;
}

export function UnplacedFiles({activity}: {activity?: PlanActivity}) {
  const [open, expand] = useState(false);
  const rows = Object.entries(activity?.unplaced ?? {});
  if (!rows.length) return null;
  return <section class="unplaced-files" aria-label="No part yet">
    <button type="button" aria-expanded={open} onClick={() => expand(!open)}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 3h6l3.5 3.5V17h-9.5zM11.5 3v3.5H15"/></svg>
      <span>No part yet<span class="file-count">{rows.length}</span></span>
      <svg class="section-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>
    </button>
    {open && rows.map(([path, agents]) => <div key={path} class="unplaced-file">
      <span>{agents?.map(({session,agent}) => <span key={session} role="img" aria-label={'Changed by ' + agentName(agent)}><Glyph agent={agent} size={14}/></span>)}</span>
      <code>{path}</code>
    </div>)}
  </section>;
}
