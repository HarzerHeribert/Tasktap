import { Pointer } from './pointer.tsx';
import { NeedsYou } from '../signs/index.tsx';
import { waitingTerminals } from '../terminal-notices.ts';
// The sidebar lists open projects and the sessions in each one. A row shows what runs;
// it never starts or resumes anything. Its menus are the system's.
import { agentStarts } from './deck.tsx';
import * as L from './layout.ts';
import { command } from './main.tsx';
import { type Item, popup } from './menu.ts';
import {
  LOOSE, closeTerminal, closeTab, closeWorkspace, cue, details, focusSession, keepInBackground, label, layout, newTerminal, open, popOut, questionOf,
  records, redraw, sessionOf, show, showTerminals, thoughtOf, ui, workspaces,
} from './model.ts';
import { I, Seat, elapsed, madeAt, when } from '../ui.tsx';
import { tip } from '../keys.ts';
import { mac } from '../system.ts';
import { MenuButton } from './chrome.tsx';
import { serves } from '../page.ts';
import { StatisticsIcon } from './statistics.tsx';

const ORDER = { asks: 0, working: 1, ready: 2, failed: 3, ended: 4, shell: 5 } as Record<string, number>;

function Session({ project, id, bg }: { project: string; id: string; bg: boolean }) {
  const c = cue(id);
  const s = sessionOf(id);
  const t = thoughtOf(s);
  const term = records.terminals.get(id);
  const shell = c.s === 'shell';
  const name = label(id);
  const selected = ui.view === project && L.selectedPane(layout(project))?.active === id;
  const q = questionOf(s);
  const time = shell ? '' : q ? elapsed(madeAt(q.id)) : c.s === 'working' ? elapsed(t?.created ?? Date.now()) : when(t?.updated ?? Date.now());
  // ⌘W closes the terminal in front, which is this row's when it is selected.
  const shut = selected ? tip('Close tab', '⌘W') : 'Close tab';
  const menu: Item[] = [
    { text: 'Open terminal', do: () => focusSession(id) },
    ...(s ? [{ text: 'Session details', do: () => void details(id) }] : []),
    ...(term?.state === 'running' && !bg ? [{ text: 'Move to sidebar', do: () => keepInBackground(project, id) }] : []),
    ...(term?.state === 'running' ? [{ text: 'Stop session', do: () => closeTerminal(project, id, 'stop') }] : []),
    '-' as const, { text: 'Close tab', ...(selected ? { key: '⌘W' } : {}), do: () => closeTab(project, id) },
  ];
  // The cross stands in the row's trailing place, over its time, on hover and focus: a sibling of the row's button,
  // so neither holds the other, and the row's words and mark stay where they are.
  return (
    <><div class="srow" data-id={id}>
      <button type="button" class={`row s${selected ? ' sel' : ''}${bg ? ' bg' : ''}${shell ? ' shl' : ''}`} data-s={c.s} data-local={s?.local_server ? true : undefined} data-id={id} onClick={() => focusSession(id)}
        onContextMenu={(e) => popup(e, menu)} onKeyDown={(e) => e.key.toLowerCase() === 'i' && !e.metaKey && !e.ctrlKey && details(id) && e.preventDefault()}>
        <Seat agent={s?.agent} s={c.s} bg={bg} label={`${c.words}${bg ? ', in background' : ''}`} />
        <span class="lbl" title={s?.local_server ? name + (s.model ? `, ${s.model}` : '') : name}>{s?.local_server
          ? <><span class="session-name">{name}</span><span class="model-name" title={s.model ?? undefined}>{s.model}</span></>
          : name}</span>
        {bg && <span class="bgi" title="Running in background"><I n="bg" /></span>}
        {time && <span class="meta">{time}</span>}
      </button>
      <button type="button" class="x" title={shut} aria-label={`Close ${name}`} onClick={() => closeTab(project, id)}><I n="x" /></button>
    </div><Pointer session={s}/></>
  );
}

function Workspace({ id, name, folder, waits, loose = false }: { id: string; name: string; folder?: string; waits: boolean; loose?: boolean }) {
  const folded = ui.folded.has(id);
  const rows = (loose ? [id, LOOSE] : [id]).flatMap((project) => {
    const l = layout(project);
    return [...L.tabs(l).filter((t) => t !== L.PROJECT && t !== L.DRAW && !t.startsWith('result:') && !records.previews.has(t)).map((t) => ({ t, project, bg: false })),
      ...l.background.map((t) => ({ t, project, bg: true }))];
  })
    .sort((a, b) => (ORDER[cue(a.t).s] ?? 9) - (ORDER[cue(b.t).s] ?? 9) || Number(a.bg) - Number(b.bg));
  const out = ui.out.has(id);
  // A workspace that is out is arranged in its own window: here its row brings that window forward, or closes the workspace.
  const menu: Item[] = out ? [
    { text: 'Show window', do: () => show(id) },
    '-' as const, { text: 'Close project', do: () => closeWorkspace(id) },
  ] : [
    { text: 'New terminal', do: () => newTerminal(id) },
    ...(id === LOOSE ? [] : agentStarts(id)),
    ...(id === LOOSE ? [] : [{ text: 'Open project in new window', ...(ui.view === id ? { key: '⇧⌘N' } : {}), do: () => popOut(id) }, '-' as const, { text: 'Close project', do: () => closeWorkspace(id) }]),
  ];
  return (
    <section class="ws" data-workspace={id}>
      <div class={`row w${ui.view === id ? ' on' : ''}${out ? ' out' : ''}`} onContextMenu={(e) => popup(e, menu)}>
        <button type="button" class="fold" aria-expanded={!folded} aria-label={`${folded ? 'Show' : 'Hide'} the sessions of ${name}`}
          onClick={() => (folded ? ui.folded.delete(id) : ui.folded.add(id), redraw())}>
          <I n="chev" />
        </button>
        <button type="button" class="name" title={folder} aria-current={ui.view === id ? 'page' : undefined} onClick={() => showTerminals(id)}>
          <span class="lbl">{name}</span>{waits && <span title="A terminal waits" role="img" aria-label="A terminal waits"><NeedsYou/></span>}{out && <span class="mark"><I n="window" /></span>}
        </button>
        {!out && id !== LOOSE && <button type="button" class="pop" title="Open project in new window" aria-label="Open project in new window" onClick={() => popOut(id)}><I n="window" /></button>}
      </div>
      {!folded && rows.map(({ t, bg, project }) => <Session key={t} project={project} id={t} bg={bg} />)}
    </section>
  );
}

export function Sidebar() {
  const open_ = workspaces().filter((p) => p.kind === 'folder' || L.tabs(layout(p.id)).length + layout(p.id).background.length > 0);
  const scratch = [...records.projects.values()].find((p) => p.kind === 'scratch');
  const waiting = new Set([...waitingTerminals().keys()].map(id => records.terminals.get(id)?.project_id ?? LOOSE));
  const sidebarAction = ui.slide === 'out' ? 'Show sidebar' : 'Hide sidebar';
  return (
    <aside class="side" id="sidebar" aria-label="Sidebar">
      <div class="side-top" data-tauri-drag-region>
        {!mac && <MenuButton run={command} />}
        <button type="button" class="ib" title={tip(sidebarAction, '⌃⌘S')} aria-label={sidebarAction} onClick={() => command('sidebar')}><I n="sidebar" /></button>
      </div>
      <nav class="tree" aria-label="Projects">
        {serves('usage.read') && <button type="button" class={`row stat-place${ui.view === 'statistics' ? ' sel' : ''}`} aria-current={ui.view === 'statistics' ? 'page' : undefined}
          onClick={() => show('statistics')}><StatisticsIcon/><span class="lbl">Statistics</span></button>}
        <div class="sec"><span>Projects</span></div>
        {open_.filter((p) => p.kind === 'folder').map((p) => <Workspace key={p.id} id={p.id} name={p.name} folder={p.folder} waits={waiting.has(p.id)} />)}
        <button type="button" class="row new-project" title={tip('New project', '⌘O')} onClick={() => open({ kind: 'open-workspace' })}><I n="plus" /><span class="lbl">New project</span></button>
        <Workspace id={scratch?.id ?? LOOSE} name={scratch?.name ?? 'Scratch'} loose={!!scratch} waits={waiting.has(scratch?.id ?? LOOSE) || waiting.has(LOOSE)} />
        <button type="button" class={`row saved${ui.view === 'later' ? ' sel' : ''}`} aria-current={ui.view === 'later' ? 'page' : undefined} onClick={() => show('later')}>
          <I n="search"/><span class="lbl">For later</span></button>
      </nav>
    </aside>
  );
}