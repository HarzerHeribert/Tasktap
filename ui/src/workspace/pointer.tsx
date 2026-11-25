import type { Session } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { call, fail, records } from '../page.ts';
import { Glyph } from '../ui.tsx';
import * as L from './layout.ts';
import { layout, open, openPad, setLayout, show, ui } from './model.ts';
import { planFor } from './plan-reader.ts';
import { SECTIONS } from './settings.tsx';

export function followPointer(s: Session) {
  const pointer = s.pointer, terminal = s.terminal_id, project = s.project_id;
  if (!pointer || !terminal) return;
  if (ui.only !== project && ui.out.has(project)) {
    void call('host.window', {do:'front',project,at:'pointer:' + s.id}).catch(fail);
    return;
  }
  const { place, says } = pointer;
  const source = L.open(layout(project), terminal);
  const pane = L.paneOf(source, terminal)!;
  const target = place === 'pad' ? L.DRAW : place.startsWith('result:') ? place : L.PROJECT;
  show(project);
  if (place.startsWith('settings/')) {
    const section = SECTIONS.find(([key]) => 'settings/' + (key === 'thoughts' ? 'tasks' : key) === place);
    if (!section) return;
    setLayout(project, source);
    open({kind:'settings',at:section[0]});
  } else {
    const current = L.paneOf(source,target);
    const neighbor = L.panes(source).find(p => p.id !== pane.id && (p.active === L.PROJECT || p.active === L.DRAW || p.active?.startsWith('result:') || p.tabs.some(id => records.previews.get(id)?.terminal_id === terminal)));
    let next = {...source,focus:false};
    if (ui.narrow) next = L.open(next,target,pane.id);
    else if (current && current.id !== pane.id) next = L.select(next,current.id,target);
    else if (neighbor) next = current ? L.move(next,target,neighbor.id) : L.open(next,target,neighbor.id);
    else next = L.split(next,pane.id,'x',target);
    if (target === L.PROJECT) {
      const reader = planFor(project);
      if (place.startsWith('pin/') || place.startsWith('part/') || place==='purpose') {
        reader.review=undefined; reader.boardPoint=place;
      } else reader.review=place;
    }
    setLayout(project,next);
    if (place === 'pad') openPad(project, {...cap, current:s.id, agent:s.agent, draft:'', question:says});
  }
  void call('project.follow',{session:s.id,pointer}).catch(fail);
}

export function Pointer({session}: {session?: Session}) {
  if (!session?.pointer || session.state === 'ended') return null;
  return <button type="button" tabIndex={0} class="project-pointer" onClick={() => followPointer(session)} title={session.pointer.says}>
    <Glyph agent={session.agent} size={14}/><span>{session.pointer.says}</span><span aria-hidden="true">›</span>
  </button>;
}
