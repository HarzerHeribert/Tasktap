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
  LOOSE, closeTerminal, closeTab, closeWorkspace, cue, details, focusSession, keepInBackground, label, layout, newTerminal, open, partOf, popOut, questionOf,
  records, redraw, sessionOf, show, showTerminals, thoughtOf, ui, workspaces,
} from './model.ts';
import { I, Seat, madeAt, when } from '../ui.tsx';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Clock, Shimmer, fontOf, roomBeside, wholeWords } from '../craft/index.tsx';
import { planFor } from './plan-reader.ts';
import { tip } from '../keys.ts';
import { mac } from '../system.ts';
import { MenuButton } from './chrome.tsx';
import { serves } from '../page.ts';
import { StatisticsIcon } from './statistics.tsx';

const ORDER = { asks: 0, working: 1, ready: 2, failed: 3, ended: 4, shell: 5 } as Record<string, number>;

/** “Craft”: an agent's task in at most two lines of its row, broken between words; longer, its second line ends after
 *  its last whole word that fits, and the whole task shows in its column while the pointer or the keyboard is on the
 *  row (craft/cut.ts). Measured on the next frame after the row's width changes. */
function Task({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, show] = useState(text);
  useLayoutEffect(() => {
    const el = ref.current, row = el?.parentElement;
    if (!el || !row) return;
    let frame = 0;
    const fit = () => show(wholeWords(text, el.clientWidth, fontOf(getComputedStyle(el)), 2));
    fit();
    const room = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    room.observe(row);
    return () => { room.disconnect(); cancelAnimationFrame(frame); };
  }, [text]);
  return <span ref={ref} class="task" data-name data-full={text} aria-label={shown === text ? undefined : text}>{shown}</span>;
}

/** The words of a row's facts line, on that one line before its time: whole, or cut after their last whole word that
 *  fits, then “…”, and shown whole while the pointer or the keyboard is on them (craft/cut.ts). Measured again on the
 *  next frame when the line or the time beside the words changes its width. */
function FactWords({ words, kind }: { words: string; kind?: 'waits' | 'work' }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, show] = useState(words);
  useLayoutEffect(() => {
    const el = ref.current, line = el?.parentElement;
    if (!el || !line) return;
    let frame = 0;
    const fit = () => show(wholeWords(words, roomBeside(el, line, line.clientWidth), fontOf(getComputedStyle(el)), 1));
    fit();
    const room = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    room.observe(line);
    for (const c of line.children) if (c !== el) room.observe(c);
    return () => { room.disconnect(); cancelAnimationFrame(frame); };
  }, [words]);
  return <span ref={ref} class="told-words" data-tint={kind === 'waits' ? 'waits' : undefined} data-reveal data-name data-full={words}
    aria-label={shown === words ? undefined : words}>{kind === 'work' ? <Shimmer>{shown}</Shimmer> : shown}</span>;
}

/** What a session's row says under its task, on one line: while it works, where it writes (“Writes in Rehearsal timer”)
 *  shimmering and the clock since its turn began; while it waits on the person, that, in amber and still, and since
 *  when; otherwise its state in words and when it last changed. The time stands whole at the line's end, where the
 *  row's cross stands under the pointer. */
function Told({ project, id }: { project: string; id: string }) {
  const c = cue(id), s = sessionOf(id), t = thoughtOf(s), q = questionOf(s);
  if (c.s === 'asks') return <p class="craft-facts told-facts"><FactWords kind="waits" words="Waits on you" />{q && <span class="told-time">{when(madeAt(q.id))}</span>}</p>;
  if (c.s === 'working') {
    const where = partOf(project, id);
    const part = where?.now ? planFor(project).page?.items.find((i) => i.element.key === where.part)?.element.name : undefined;
    return <p class="craft-facts told-facts"><FactWords kind="work" words={part ? 'Writes in ' + part : c.words} />{t && <span class="told-time"><Clock since={t.created} /></span>}</p>;
  }
  return <p class="craft-facts told-facts"><FactWords words={c.words} />{t && <span class="told-time">{when(t.updated)}</span>}</p>;
}

function Session({ project, id, bg }: { project: string; id: string; bg: boolean }) {
  const c = cue(id);
  const s = sessionOf(id);
  const t = thoughtOf(s);
  const term = records.terminals.get(id);
  const shell = c.s === 'shell';
  const name = label(id);
  const selected = ui.view === project && L.selectedPane(layout(project))?.active === id;
  // An agent's row says its task whole, in two lines at most, and what it does under it (“Craft”); a shell is one line.
  const told = !shell && !!s && !s.local_server;
  const time = shell || told ? '' : when(t?.updated ?? Date.now());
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
      <button type="button" class={`row s${selected ? ' sel' : ''}${bg ? ' bg' : ''}${shell ? ' shl' : ''}${told ? ' told' : ''}`} data-s={c.s} data-local={s?.local_server ? true : undefined} data-id={id} onClick={() => focusSession(id)}
        data-reveal={told ? 'down' : undefined}
        onContextMenu={(e) => popup(e, menu)} onKeyDown={(e) => e.key.toLowerCase() === 'i' && !e.metaKey && !e.ctrlKey && details(id) && e.preventDefault()}>
        <Seat agent={s?.agent} s={c.s} bg={bg} label={`${c.words}${bg ? ', in background' : ''}`} />
        {told ? <span class="lbl"><Task text={name} /><Told project={project} id={id} /></span>
          : <span class="lbl" title={s?.local_server ? name + (s.model ? `, ${s.model}` : '') : name}>{s?.local_server
          ? <><span class="session-name">{name}</span><span class="model-name" title={s.model ?? undefined}>{s.model}</span></>
          : name}</span>}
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