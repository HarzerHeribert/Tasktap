import { Failed } from '../signs/index.tsx';
import { dragWords } from './board-drag.ts';
import { Pointer } from './pointer.tsx';
import { localChoice } from '../model-options.ts';
import { uuid7 } from '../client.ts';
// A workspace on screen: panes placed from the layout tree, each a tab bar over its terminal, with the question or
// the result its session has in a strip under the terminal; dividers that resize and balance; tabs that drag onto a
// terminal to share its space, or onto tabs to join them. Nothing else: no per-pane toolbar, no status strip, no
// outline. Its menus are the system's (menu.ts), and the window's menu and keys carry the rest.
import type { Question, Thought } from '../../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hasResultChanges, settling, Status, Told } from '../changes.tsx';
import { Ask } from '../question.tsx';
import { plain } from './markdown.ts';
import { Answer, Glyph, I, Key, Seat, ago, madeAt, when } from '../ui.tsx';
import { COMMANDS, tip } from '../keys.ts';
import { entryOf, newestKeys, putWords } from './beside.ts';
import { KindThumb } from './kind-thumb.tsx';
import { thumbOf } from './part-glance.ts';
import { shownPath } from '../system.ts';
import * as L from './layout.ts';
import { type Item, popup } from './menu.ts';
import {
  LOOSE, agentName, attach, call, closeTerminal, closeTab, projectName, copy, cue, details, fail, focusTerminal, keepInBackground, label, layout, newTerminal, popOut, open, paste, questionOf,
  endedSays, openBeside, putsOf, readSoon, records, redraw, resultOf, runs, sessionOf, setLayout, show, store, textSize, textSizeBy, thoughtOf, ui, unheard,
} from './model.ts';
import { EndingRows } from './countdown.tsx';
import { TerminalFind } from './terminal-find.tsx';
import { planFor } from './plan-reader.ts';
import { ResultPane } from './sheets.tsx';
import { Draw } from './draw.tsx';
import { ProjectPage } from './project.tsx';
import { Preview, focusPreview, openedBy, previewMenu } from './preview.tsx';
import { engine, engines, flushFits, queueFit } from './terminal.ts';

/** “Agents on a local model”: a local terminal gets a provider for this run only.
 * Ordinary terminals still start the agent through its shell command. */
export function startAgent(project: string, agent: string, into?: string, local?: ReturnType<typeof localChoice>) {
  if (!local) return newTerminal(project, { into, title: agentName(agent), type: agent });
  show(project);
  if (into) setLayout(project, L.select(layout(project), into));
  return call('thought.capture', {
    id: uuid7(), source: 'typed', text: '', strokes: [], project_id: project, agent, ...local,
  }).catch(fail);
}

export function agentStarts(project: string, into?: string): Item[] {
  return [...records.agents.values()].filter(runs).flatMap(agent => {
    const local = localChoice(agent.id);
    const name = agentName(agent.id);
    const choices: Item[] = [{text: `New ${name} session`, do: () => void startAgent(project, agent.id, into)}];
    if (local) choices.push({text: `${name} on ${local.model}`, do: () => void startAgent(project, agent.id, into, local)});
    return choices;
  });
}
const starts = (project: string, into?: string): Item[] => [
  { text: 'New terminal', key: '⌘T', do: () => newTerminal(project, { into }) },
  ...(project === LOOSE ? [] : agentStarts(project,into)),
];

/** What a tab offers on a right-click: the pane's commands, from the menu and the keys as well. */
function tabMenu(project: string, id: string): Item[] {
  const t = records.terminals.get(id), shows = records.previews.get(id);
  const several = L.panes(layout(project)).length > 1;
  const move: Item[] = several ? [{ text:'Move tab to…', do:()=>open({kind:'move',project,id}) }] : [];
  if (id.startsWith('result:')) return [...move, {text:'Close result tab',key:'⌘W',do:()=>closeTab(project,id)}];
  if (id === L.DRAW) return [
    {text:'Open Draw in new window',do:()=>popOut(project,'draw')},
    ...move,
    {text:'Close Draw tab',key:'⌘W',do:()=>closeTab(project,id)},
  ];
  if (id === L.PROJECT) return [
    { text: 'Open Project tab in new window', do: () => popOut(project, 'project') },
    ...move,
  ];
  if (shows) return previewMenu(project, shows, several, () => open({ kind: 'move', project, id }));
  return [
    ...(sessionOf(id) ? [{ text: 'Session details', key: '⌘I', do: () => void details(id) }, '-' as const] : []),
    { text: 'Find in terminal', key: '⌘F', do: () => open({ kind: 'find', id }) },
    { text: 'Copy', key: '⌘C', do: () => void copy(id), off: !engines.get(id)?.term.hasSelection() },
    { text: 'Paste', key: '⌘V', do: () => void paste(id) },
    '-',
    { text: 'Increase terminal text size', key: '⌘=', do: () => textSizeBy(id, 1) },
    { text: 'Decrease terminal text size', key: '⌘-', do: () => textSizeBy(id, -1) },
    { text: 'Reset terminal text size', key: '⌘0', do: () => textSizeBy(id, 0) },
    { text: 'Release mouse capture', do: () => engines.get(id)?.release() },
    '-',
    ...move,
    ...(t?.state === 'running' ? [
      { text: 'Move to sidebar', do: () => keepInBackground(project, id) },
      { text: 'Stop session', do: () => closeTerminal(project, id, 'stop') },
    ] : []),
    { text: 'Close tab', key: '⌘W', do: () => closeTab(project, id) },
  ];
}

export function Deck({ project }: { project: string }) {
  const l = layout(project);
  const reader = planFor(project);
  // The plan is read while Project shows here or in its own window: the strips under the terminals say what their
  // agents put into it.
  const hasPlan = !!L.paneOf(l, L.PROJECT) || ui.plansOut.has(project);
  useEffect(() => hasPlan ? reader.listen() : undefined, [reader, hasPlan]);
  const area = useRef<HTMLDivElement>(null);
  // Measured before a pane is drawn: a terminal is opened at the size its pane has, and a pane with no size yet
  // would be measured as no room at all (terminal.ts FLOOR).
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const take = (w: number, h: number) => setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    // “The workspace”. WebKit can suspend animation frames in a covered native
    // window. Measure the deck on window resize as well as changes inside it.
    const measure = () => take(area.current!.clientWidth, area.current!.clientHeight);
    measure();
    // “Ending running work”. A countdown can move above the deck when a split
    // narrows and change the very height we observed. Finish this layout pass
    // before applying the new geometry. Timers also run in a covered window.
    let pending = 0;
    const observer = new ResizeObserver(() => {
      clearTimeout(pending);
      pending = window.setTimeout(measure, 0);
    });
    observer.observe(area.current!);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); clearTimeout(pending); window.removeEventListener('resize', measure); };
  }, []);
  const g = L.geometry(l, size?.w ?? 0, size?.h ?? 0);
  const all = size ? L.panes(l) : [];
  return (
    <>
      <EndingRows sizes={g.panes} />
      <div class="deck" ref={area}>
        {!l.tree && (
          <div class="deck-empty">
            <span data-keys="window"><Answer k="⌘T" label="New terminal" onClick={() => newTerminal(project)} /></span>
          </div>
        )}
        {all.map((pane, i) => <Pane key={pane.id} project={project} pane={pane} index={i} sizes={g.panes} focused={pane.id === l.selected || all.length === 1} />)}
        {g.dividers.map((d) => <Divider key={d.id} project={project} d={d} />)}
      </div>
    </>
  );
}

function Pane({ project, pane, index, sizes, focused }: { project: string; pane: L.Pane; index: number; sizes: ReadonlyMap<string,L.Rect>; focused: boolean }) {
  const rect = sizes.get(pane.id);
  const surface = useRef<HTMLDivElement>(null);
  const id = pane.active;
  // A tab is a terminal or a preview (preview.tsx): a preview is drawn in the terminals' place while it is in front.
  const shows = id ? records.previews.get(id) : undefined;
  const s = id ? sessionOf(id) : undefined;
  // The tabs' terminals live in this surface: moved here, never rebuilt; only the active one shows.
  useLayoutEffect(() => {
    // A terminal that left this pane (to the background, or closed) leaves its surface too.
    for (const el of [...surface.current!.children]) {
      const owner = [...engines].find(([, e]) => e.element === el)?.[0];
      if (owner && !pane.tabs.includes(owner)) el.remove();
    }
    for (const tab of pane.tabs) {
      if (tab === L.PROJECT || tab === L.DRAW || tab.startsWith('result:') || records.previews.has(tab)) continue;
      const size = textSize(tab);
      const e = engine(tab, size);
      if (e.element.parentElement !== surface.current) surface.current!.append(e.element);
      e.element.hidden = tab !== pane.active;
      if (e.size !== size) e.setSize(size);
      if (!e.attached) void attach(tab);
      if (tab === pane.active) queueFit(e);
    }
  });
  // The tab in front is in view, however many tabs the pane has.
  useLayoutEffect(() => {
    const strip = surface.current?.parentElement?.querySelector<HTMLElement>('.tabs');
    const tab = strip?.querySelector<HTMLElement>('.tabw.on');
    if (!strip || !tab || !rect) return;
    // Scroll only the tab strip. scrollIntoView also moves a clipped ancestor in WebKit.
    const left = tab.offsetLeft;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = left + tab.offsetWidth - strip.clientWidth;
  }, [id, rect?.w, pane.tabs.length]);
  const select = (event?: Event) => {
    // Package 31. Acting on a countdown or tab cross keeps the person's selected pane.
    if (event?.target instanceof Element && event.target.closest('[data-ending], .tabw>.x')) return;
    const l = layout(project);
    if (l.selected !== pane.id) setLayout(project, L.select(l, pane.id));
  };
  // A result shown in the selected pane of the window in use is read.
  const th = thoughtOf(s);
  const viewed = id?.startsWith('result:') ? records.thoughts.get(id.slice(7)) : th;
  useEffect(() => focused && !ui.sheet ? readSoon(viewed) : undefined, [focused, viewed?.id, viewed?.read, viewed?.status, ui.active, ui.sheet]);
  const style = rect ? { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' } : undefined;
  const q = questionOf(s);
  const full = id ? ui.full.get(id) : undefined, refused = id ? ui.refused.get(id) : undefined;
  return (
    <section class={`pane${focused ? ' focus' : ''}`} hidden={!rect} style={style} data-pane={pane.id} aria-label={`Pane ${index + 1}`}
      onPointerDownCapture={(e) => {
        if ((e.target as Element).closest('.project-page, [aria-label="Open Project tab in new window"]') && document.activeElement?.closest('.xterm')) return;
        select(e);
      }} onFocusIn={select}>
      <div class="tabs" role="tablist" aria-label={`Pane ${index + 1}`}>
        {pane.tabs.map((tab) => <Tab key={tab} project={project} pane={pane} id={tab} />)}
        <button type="button" class="tab-add ib" title={tip('New terminal', '⌘T')} aria-label="New terminal"
          onClick={() => newTerminal(project, { into: pane.id })} onContextMenu={(e) => popup(e, starts(project, pane.id))}>
          <I n="plus" />
        </button>
      </div>
      <EndingRows pane={pane.id} sizes={sizes} />
      <Pointer session={s}/>
      <div class="surface" ref={surface} role="tabpanel" hidden={!!shows || id === L.PROJECT || id === L.DRAW || id?.startsWith('result:')} />
      {id && ui.find === id && <TerminalFind key={id} id={id} />}
      {id?.startsWith('result:') && <ResultPane key={id} id={id.slice(7)}/>}
      {id === L.DRAW && <Draw project={project} />}
      {id === L.PROJECT && <ProjectPage project={project} visible={!!rect} />}
      {shows && <Preview key={shows.id} p={shows} project={project} select={select} />}
      {id && ui.openErrors.has(id) ? <div class="strip" data-open-error={id}>
        <Failed>Tasktap could not open a terminal in {project === LOOSE ? 'Scratch' : projectName(project)}.</Failed>
        <p class="said">{ui.openErrors.get(id)}</p>
        <button type="button" class="btn" onClick={() => void attach(id, true)}>Open terminal again</button>
      </div> : refused && id ? (
        // What the core would not show beside this terminal: said here, in its words, with the way it can be opened.
        <div class="strip" role="status" data-refused={id}>
          <p class="meta"><b>Tasktap could not preview {refused.target}.</b></p>
          <p class="said">{refused.said}</p>
          <div class="qa">
            <button type="button" class="btn" onClick={() => (ui.refused.delete(id), redraw(), void call('host.open', { target: refused.target, cwd: refused.cwd }).catch(fail))}>Open {refused.target}</button>
            <button type="button" class="btn" onClick={() => (ui.refused.delete(id), redraw())}>Dismiss</button>
          </div>
        </div>
      ) : full && id ? (
        // One more view than the core allows of a terminal: said where it would have opened.
        <div class="strip" role="status" data-full={id}>
          <p class="meta"><b>{label(id)} is already open in the maximum number of panes.</b></p>
          <p class="qp">Close a view of {label(id)} in another pane, then try again.</p>
          <div class="qa"><button type="button" class="btn" onClick={() => void attach(id, true)}>Try again</button></div>
        </div>
      ) : q ? <QuestionStrip q={q} terminal={id} /> : hasResultChanges(th) ? <ResultStrip t={th} />
        : id && s && rect && !shows && <PutsStrip project={project} terminal={id} width={rect.w} />}
    </section>
  );
}

type Room = { chrome: number; gap: number; thumbs: number; full: number; short: number; key: number; text: string };
/** “Same page”, the strip under a terminal: what its agent put into the plan that this device has not seen, as the
 *  service's record says: up to three thumbnails of the newest entries, one sentence, and the key that opens Project
 *  beside the terminal at them. It goes once those entries are seen, by any way. Its words are never cut: where the
 *  pane is narrow the thumbnails go first, then "and M other parts", and what is left wraps between words. */
function PutsStrip({ project, terminal, width }: { project: string; terminal: string; width: number }) {
  const page = planFor(project).page;
  const puts = putsOf(project, terminal);
  const words = puts && putWords(agentName(puts.agent), puts, (part) =>
    part ? page?.items.find((i) => i.element.key === part)?.element.name ?? part : projectName(project));
  const keys = puts ? newestKeys(puts) : [];
  const strip = useRef<HTMLDivElement>(null), ruler = useRef<HTMLSpanElement>(null);
  const [room, measured] = useState<Room | null>(null);
  const full = words ? words.lead + words.part + words.others : '';
  const text = document.documentElement.dataset.text ?? '';
  // The natural width of each piece on one line, measured once per sentence and text size: the pane's width alone
  // then decides what stands, so nothing here resizes what it measures.
  useLayoutEffect(() => {
    const measure = () => {
      const el = strip.current, r = ruler.current;
      if (!el || !r) return;
      const s = getComputedStyle(el), [thumbs, long, short, key] = [...r.children].map((c) => c.getBoundingClientRect().width);
      const next = { chrome: (el.parentElement?.clientWidth ?? el.clientWidth) - el.clientWidth + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight), gap: parseFloat(s.columnGap) || 0,
        thumbs: thumbs ?? 0, full: long ?? 0, short: short ?? 0, key: key ?? 0, text: full + '\n' + text };
      measured((was) => was && Object.entries(next).every(([k, v]) => was[k as keyof Room] === v || (typeof v === 'number' && Math.abs(v - (was[k as keyof Room] as number)) < 0.5)) ? was : next);
    };
    if (room?.text !== full + '\n' + text) measure();
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    return () => { live = false; };
  }, [full, text, keys.length]);
  if (!puts || !words) return null;
  const fits = (...w: number[]) => !!room && w.reduce((a, b) => a + b, 0) + room.gap * (w.length - 1) <= width - room.chrome;
  const thumbs = !room || fits(room.thumbs, room.full, room.key);
  const others = thumbs || fits(room!.full, room!.key);
  // One picture per thing: two steps of one flow are its one flow, a part's own key its newest picture.
  const pictured = keys.map((key) => ({ key, thumb: thumbOf(page, key) })).filter((t, i, all) => all.findIndex((u) => (u.thumb?.key ?? u.key) === (t.thumb?.key ?? t.key)) === i);
  const tiles = pictured.map(({ key, thumb }) => <KindThumb key={key} class="put-thumb" page={page!} thumb={thumb} glyph={entryOf(page, key).glyph}/>);
  const sentence = (more: boolean) => <>{words.lead}<b>{words.part}</b>{more && words.others}</>;
  // “Keys that say their outcome”: the key names what opens and where: the plan, beside this terminal.
  const label = <><span>Open the plan beside</span><Key k={COMMANDS['open-beside']!} /></>;
  return (
    <div class="strip put-strip" ref={strip} role="status" data-puts={terminal}>
      <span class="put-ruler" ref={ruler} aria-hidden="true">
        <span class="put-thumbs">{tiles}</span><span class="put-words">{sentence(true)}</span><span class="put-words">{sentence(false)}</span><span class="btn put-key">{label}</span>
      </span>
      {thumbs && keys.length > 0 && <span class="put-thumbs" aria-hidden="true">{tiles}</span>}
      <p class="put-words">{sentence(others)}</p>
      <button type="button" class="btn put-key" aria-keyshortcuts={COMMANDS['open-beside']} title={'Opens ' + words.part + ' in the plan beside this terminal'} onClick={() => openBeside(project, terminal)}>{label}</button>
    </div>
  );
}

/** A question under its terminal: who asks and when, the question in full, the answers. Its keys act while the strip
 *  has the keyboard; Escape gives it back to the terminal. */
function QuestionStrip({ q, terminal }: { q: Question; terminal?: string | null }) {
  const s = q.session_id ? records.sessions.get(q.session_id) : undefined;
  const who = agentName(s?.agent);
  return (
    <div class="strip attn" onKeyDown={(e) => e.key === 'Escape' && terminal && (e.preventDefault(), focusTerminal(terminal))}>
      <p class="meta"><b>{q.reply_via === 'terminal' ? `${who} asks in its terminal` : q.source === 'permission' ? `${who} asks permission` : `${who} asks`}</b>
        <time>{ago(madeAt(q.id))}</time></p>
      <Ask q={q} size="pane" who={who} terminal={terminal ? () => focusTerminal(terminal) : undefined} />
    </div>
  );
}

/** “Packages, send-off and results”. Keep the outcome with the terminal that made it. */
export function ResultStrip({ t }: { t: Thought & { workdir: NonNullable<Thought['workdir']> } }) {
  const r = resultOf(t);
  const s = settling.get(t.id);
  const busy = s?.step === 'settling';
  const canDiscard = t.workdir.changes !== 'discarded';
  const discard = () => open({ kind: 'settle', thought: t.id });
  const review = () => open({ kind: 'review', thought: t.id });
  return (
    <div class="strip" data-result={t.id} tabIndex={-1} data-keys onKeyDown={(e) => {
      if ((e.target as HTMLElement).matches('input') || e.metaKey || e.ctrlKey || e.altKey || busy) return;
      const k = e.key.toLowerCase();
      if (k === 'd' && canDiscard) discard();
      else if (k === 'r') review();
      else return;
      e.preventDefault();
    }}>
      <p class="meta"><b>Result</b><time>{when(t.updated)}</time><span class="end"><Status t={t} /></span></p>
      {unheard(t) ? <p class="qp">{endedSays(t)}</p> : r?.summary && <p class="qp" draggable onDragStart={event => dragWords(event, r.summary, t.agent)}>{plain(r.summary)}</p>}
      <Told t={t} />
      {!busy && (
        <div class="qa">
          {canDiscard && <Answer k="D" label="Discard" onClick={discard} />}
          <Answer k="R" label="Review changes" onClick={review} />
        </div>
      )}
    </div>
  );
}

function Tab({ project, pane, id }: { project: string; pane: L.Pane; id: string }) {
  const active = pane.active === id;
  // A preview's tab says what it shows, and by its mark who opened it: the agent's own mark when the agent did.
  const shows = records.previews.get(id);
  const plan = id === L.PROJECT;
  const result = id.startsWith('result:');
  const c = result ? {s:'ready' as const,words:'Result'} : id === L.DRAW ? {s:'shell' as const,words:'Draw'} : plan ? { s: 'shell' as const, words: tip('Switch between Project and terminal', '⌘U') } : shows ? { s: 'shell' as const, words: [shows.kind === 'web' ? shows.target : shownPath(shows.target), openedBy(shows)].filter(Boolean).join('\n') } : cue(id);
  const reader = plan ? planFor(project) : undefined;
  const item = reader?.page?.items.find(i => i.element.key === reader.review)?.element;
  const partKey = item?.body.kind === 'package' ? item.body.part : undefined;
  const partName = partKey ? reader?.page?.items.find(i => i.element.key === partKey)?.element.name : item?.body.kind === 'part' ? item.name : undefined;
  const name = reader?.review === 'record' ? 'Record' : partName ?? shows?.title ?? label(id);
  return (
    <div class={`tabw${active ? ' on' : ''}${result ? ' result-tab' : ''}${plan ? ' plan-tab' : c.s === 'shell' && !shows && id !== L.DRAW ? ' shl' : ''}`}>
      <button type="button" role="tab" class="tab" aria-label={plan ? name : undefined} data-id={id} aria-selected={active} tabIndex={active ? 0 : -1}
        title={[name, c.words].filter(Boolean).join('\n')} aria-description="Drag onto a terminal to share its space, onto tabs to join them. Right-click for its commands"
        onPointerDown={(e) => grab(e, project, pane.id, id)}
        onClick={e => {
          if (dragged) return;
          // “The workspace”. The tab owns the next key until its terminal takes focus.
          e.currentTarget.focus({preventScroll:true});
          setLayout(project, L.select(layout(project), pane.id, id));
          if (shows) focusPreview(id);
          else focusTerminal(id);
        }}
        onContextMenu={(e) => popup(e, tabMenu(project, id))}
        onKeyDown={(e) => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) return void popup(e, tabMenu(project, id));
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const next = pane.tabs[(pane.tabs.indexOf(id) + step + pane.tabs.length) % pane.tabs.length]!;
          setLayout(project, L.select(layout(project), pane.id, next));
          requestAnimationFrame(() => document.querySelector<HTMLElement>(`.tab[data-id="${next}"]`)?.focus());
        }}>
        {result || id === L.DRAW ? <i class="st" aria-hidden="true"><I n={result ? 'ret' : 'pad'} /></i> : plan ? <i class="st plan-tab-icon" aria-hidden="true"><i class="plan-mark" /></i> : shows ? <i class="st by" data-by={shows.by} role="img" aria-label={openedBy(shows) || 'Preview'}>{shows.by !== 'agent' ? <I n="view" /> : sessionOf(shows.terminal_id) ? <Glyph agent={sessionOf(shows.terminal_id)!.agent} size={14} /> : <I n="term" />}</i>
          : <Seat agent={sessionOf(id)?.agent} s={c.s} label={c.words} />}<span class="lbl">{name}</span>{plan && pane.tabs.length > 1 && <Key k="⌘U" />}{plan && !active && planFor(project).unread && <i class="plan-unread" aria-label="Plan changed" />}
      </button>
      {plan ? <button type="button" class="x" title="Open Project tab in new window" aria-label="Open Project tab in new window" onMouseDown={(e) => e.preventDefault()} onClick={() => popOut(project, 'project')}><I n="window" /></button>
        : <button type="button" class="x" title={tip('Close tab', '⌘W')} aria-label={`Close ${name}`} onClick={() => closeTab(project, id)}><I n="x" /></button>}
    </div>
  );
}

// ——— Dragging a tab ———

let dragged = false;
type Target = { pane: string; before?: string; edge?: L.Edge; box: { left: number; top: number; width: number; height: number } };

function dropTarget(project: string, from: string, x: number, y: number): Target | null {
  for (const el of document.querySelectorAll<HTMLElement>('.pane')) {
    if (el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const pane = el.dataset.pane!;
    const strip = el.querySelector<HTMLElement>('.tabs')!;
    const bar = strip.getBoundingClientRect();
    if (y <= bar.bottom) {
      if (x < bar.left + 24) strip.scrollLeft -= 12;
      else if (x > bar.right - 24) strip.scrollLeft += 12;
      const wraps = [...strip.querySelectorAll('.tabw')];
      const next = wraps.find((w) => {
        const b = w.getBoundingClientRect();
        return x < b.left + b.width / 2;
      });
      const end = wraps.at(-1)?.getBoundingClientRect().right ?? bar.left;
      const left = Math.max(bar.left, Math.min(bar.right, next?.getBoundingClientRect().left ?? end));
      return { pane, before: next?.querySelector<HTMLElement>('.tab')?.dataset.id, box: { left: left - 1, top: bar.top, width: 2, height: bar.height } };
    }
    // Anywhere on the content shares the pane: the top or bottom half within reach of those edges (on the tab's own
    // pane the bottom only, so a short pull down from its tabs never puts it on top), else the left or right half the
    // pointer is in. A pane's only tab has nothing to share its own pane with.
    if (pane === from && L.panes(layout(project)).find((p) => p.id === pane)?.tabs.length === 1) return null;
    const content = { left: r.left, top: bar.bottom, width: r.width, height: r.bottom - bar.bottom };
    const reach = Math.min(72, content.height * 0.23);
    const edge: L.Edge = pane !== from && y - content.top < reach ? 'top' : r.bottom - y < reach ? 'bottom' : x < r.left + r.width / 2 ? 'left' : 'right';
    const box = { ...content };
    if (edge === 'left' || edge === 'right') (box.width /= 2, edge === 'right' && (box.left += box.width));
    else (box.height /= 2, edge === 'bottom' && (box.top += box.height));
    return { pane, edge, box };
  }
  return null;
}

function grab(e: PointerEvent, project: string, from: string, id: string) {
  if (e.button !== 0 || !e.isPrimary) return;
  const tab = e.currentTarget as HTMLElement;
  const start = { x: e.clientX, y: e.clientY };
  let ghost: HTMLElement | null = null;
  let marker: HTMLElement | null = null;
  let target: Target | null = null;
  dragged = false;
  try {
    tab.setPointerCapture(e.pointerId);
  } catch {
    // A pointer the system does not know (a check's synthetic one) is followed without capture.
  }
  const move = (m: PointerEvent) => {
    if (!ghost) {
      if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 6) return;
      dragged = true;
      ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.textContent = label(id);
      marker = document.createElement('div');
      marker.className = 'drop';
      document.body.append(marker, ghost);
      document.body.classList.add('dragging');
    }
    ghost.style.left = Math.min(innerWidth - ghost.offsetWidth - 8, m.clientX + 14) + 'px';
    ghost.style.top = Math.min(innerHeight - ghost.offsetHeight - 8, m.clientY + 14) + 'px';
    target = dropTarget(project, from, m.clientX, m.clientY);
    marker!.hidden = !target;
    if (target) {
      for (const [k, v] of Object.entries(target.box)) marker!.style.setProperty(k, v + 'px');
      marker!.classList.toggle('at-tab', target.box.width === 2);
    }
  };
  const end = (u: PointerEvent) => {
    tab.removeEventListener('pointermove', move);
    tab.removeEventListener('pointerup', end);
    tab.removeEventListener('pointercancel', end);
    ghost?.remove();
    marker?.remove();
    document.body.classList.remove('dragging');
    if (ghost && target && u.type === 'pointerup') {
      setLayout(project, L.move(layout(project), id, target.pane, { before: target.before, edge: target.edge }));
      focusTerminal(id);
    }
    setTimeout(() => (dragged = false));
  };
  tab.addEventListener('pointermove', move);
  tab.addEventListener('pointerup', end);
  tab.addEventListener('pointercancel', end);
}

/** A divider: drag to resize, double-click to balance, arrows and Home and End from the keyboard. */
function Divider({ project, d }: { project: string; d: ReturnType<typeof L.geometry>['dividers'][number] }) {
  const set = (ratio: number, keep: boolean) => setLayout(project, L.resize(layout(project), d.id, ratio), keep);
  const style = { left: d.rect.x + 'px', top: d.rect.y + 'px', width: d.rect.w + 'px', height: d.rect.h + 'px' };
  return (
    <div class="divider" data-axis={d.axis} role="separator" tabIndex={0} style={style}
      aria-orientation={d.axis === 'x' ? 'vertical' : 'horizontal'} aria-label={d.axis === 'x' ? 'Pane width balance' : 'Pane height balance'}
      aria-valuemin={10} aria-valuemax={90} aria-valuenow={d.ratio}
      onDblClick={() => (set(50, true), flushFits())}
      onKeyDown={(e) => {
        const back = d.axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
        const forward = d.axis === 'x' ? 'ArrowRight' : 'ArrowDown';
        if (![back, forward, 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        set(e.key === 'Home' ? 10 : e.key === 'End' ? 90 : d.ratio + (e.key === back ? -2 : 2), true);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const el = e.currentTarget as HTMLElement;
        const origin = el.parentElement!.getBoundingClientRect();
        el.setPointerCapture(e.pointerId);
        el.classList.add('held');
        document.body.dataset.resize = d.axis;
        const move = (m: PointerEvent) => set(L.ratioAt(d, { x: m.clientX - origin.left, y: m.clientY - origin.top }), false);
        const up = () => {
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerup', up);
          el.removeEventListener('pointercancel', up);
          el.classList.remove('held');
          delete document.body.dataset.resize;
          store(project);
          flushFits();
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
      }} />
  );
}
