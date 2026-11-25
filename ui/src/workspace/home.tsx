// “Home”: the people and projects that need attention come before the Composer.
import type { Question, Thought } from '../../../core/proto/protocol.ts';
import { draftResult } from '../home-data.ts';
import { homeFigures, needsCount, planNeeds, projectOfResult, questionProject, resultNeeds, usageValue } from '../home-data.ts';
import './home.css';
import { usePackageReturn } from './package-activity.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Capture, cap } from '../capture.tsx';
import { Body, Peek, glance, unpeek, useSettle } from './card.tsx';
import { next, pending, running, settle, Status, Told } from '../changes.tsx';
import { Ask } from '../question.tsx';
import { I, Mark, Seat, type State, elapsed, said, when } from '../ui.tsx';
import { middle } from '../way.ts';
import { Light, useLight } from './light.tsx';
import { firstLine } from './markdown.ts';
import { popup } from './menu.ts';
import { showWelcome } from './welcome.tsx';
import { older, past } from './past.ts';
import {
  agentName, call, details, endedSays, fail, focusSession, open, openQuestions, page, projectName, projects, records, redraw, resultOf, show,
  title, ui, unheard, why, openPad, showTerminals, reviewNeed,
} from './model.ts';

/** The rows Home draws, from the records: one pass. */
export function home() {
  const all = [...records.thoughts.values()];
  const thoughts = all.filter((t) => t.mode !== 'note');
  const questions = openQuestions();
  const runningRows = thoughts.filter(t => t.status === 'working');
  const waiting = thoughts.filter((t) => pending(t)).sort((a, b) => b.updated - a.updated);
  const results = thoughts.filter((t) => (t.status === 'done' || t.status === 'failed') && !pending(t)).sort((a, b) => b.updated - a.updated);
  const later = all.filter((t) => t.mode === 'note' && t.phase === 'captured').sort((a, b) => b.created - a.created);
  return { questions, running: runningRows, waiting, results, later };
}

// What an agent of the plain tier ran has ended, whatever came of it: never a result that is ready (page.ts unheard).
const stateOf = (t: Thought): State => (t.status === 'failed' ? 'failed' : !t.read && !unheard(t) ? 'ready' : 'ended');

/** Board 6 keeps each need on one row until the person opens its answer or review. */
function NeedRow({ project, agent, text, action, choose, thought }: {
  project: string; agent?: string | null; text: string; action: string; choose: () => void; thought?: string;
}) {
  return <button type="button" data-nav data-thought={thought} class="home-need" onClick={choose}>
    <Mark s="asks" label="" /><b>{project}</b>{agent && <Seat agent={agent} s="asks" />}
    <span class="need-title">{text}</span><em>{action}</em>
  </button>;
}

function ReturnedNeed({ thought, expanded, choose }: { thought: Thought; expanded: boolean; choose: () => void }) {
  const { run, line } = usePackageReturn(thought);
  return expanded ? <Row t={thought} kind="res" card summary={line ?? undefined} /> :
    <NeedRow thought={thought.id} project={projectName(projectOfResult(thought))} agent={thought.agent}
      text={line || title(thought)} action="Result" choose={run?.result ? () => open({kind:'review',thought:thought.id,report:true}) : choose} />;
}

/** A question: open, in full with its answers; or a row that opens it, the question where a thought's row has its
 *  title. Its seat is the agent that asks, in the attention colour. */
function QuestionRow({ q, open: isOpen, choose }: { q: Question; open: boolean; choose: () => void }) {
  const t = q.thought_id ? records.thoughts.get(q.thought_id) : undefined;
  const s = q.session_id ? records.sessions.get(q.session_id) : undefined;
  const agent = s?.agent ?? t?.agent;
  const who = agentName(agent);
  const where = questionProject(q) ? projectName(questionProject(q)) : 'Project question';
  const seat = <Seat agent={agent} s="asks" size={20} label={who + ' asks'} />;
  const time = <time>{elapsed(t?.updated ?? Date.now())}</time>;
  if (!isOpen) return <NeedRow project={where} agent={agent} text={q.prompt} action="Answer" choose={choose} />;
  return (
    <article class="hq open">
      {seat}
      <span class="hq-m"><b>{where}</b><span>{who}</span>{t && <span class="hq-t">{title(t)}</span>}</span>
      {time}
      <Ask q={q} size="home" who={who} class="hq-a" terminal={q.reply_via === 'terminal' && s ? () => focusSession(s.id) : undefined} />
    </article>
  );
}

/** One thought, as an object that keeps its shape at every width: its agent's mark in the state it is in, the thought
 *  in the person's words, the project at its right (one column for every row) and the time; under that, only where
 *  there is something to say, how it failed or the first line of the answer. Who works on it is in the mark's name. The
 *  row opens its terminal; a result not yet opened is a card (card.tsx) that says more and opens the same way. While the
 *  keyboard is on a row, or the pointer rests on it, a peek shows what its card would. */
function Row({ t, kind, bg, card, summary }: { summary?: string; t: Thought; kind: 'run' | 'res'; bg?: boolean; card?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useSettle(ref, !!card);
  const s = t.session_id ? records.sessions.get(t.session_id) : undefined;
  const r = resultOf(t);
  const failed = kind === 'res' && t.status === 'failed';
  // The second line, only when there is something to say: how it failed, else the first line of what the agent answered.
  const fact = kind === 'run' ? (s?.activity.at(-1) ?? 'Starting') : failed ? `${why(t)}${r?.summary ? `: ${firstLine(r.summary)}` : ''}` : unheard(t) ? endedSays(t) : r?.summary ? firstLine(r.summary) : '';
  const changes = pending(t) ? t : null;
  const retry = () => void call('thought.retry', { id: t.id }).catch(fail);
  const go = () => {
    unpeek();
    if (t.session_id) focusSession(t.session_id);
    if ((t.status === 'done' || t.status === 'failed') && !t.read)
      void call('thought.read', { id: t.id }).catch(fail);
  };
  const acts = changes ? (
    <div class="hr-a">
      <ChangeActs t={changes} />
    </div>
  ) : failed && !t.read ? (
    <div class="hr-a">
      {t.session_id && <button type="button" class="btn" onClick={go}>Open terminal</button>}
      <button type="button" class="btn" onClick={retry}>Try again</button>
    </div>
  ) : null;
  const k = kind === 'run' ? 'working' : stateOf(t);
  const agent = s?.agent ?? t.agent, who = agentName(agent ?? undefined);
  // A thought begun here is this session's follow-up unless its words say otherwise.
  const follow = () => {
    unpeek();
    Object.assign(cap, { usual: s?.project_id ?? t.project_id, current: t.session_id });
    page.focus = '#capture-input';
    open({ kind: 'capture' });
  };
  return (
    <div ref={ref} class={`hr task ${kind}${bg ? ' bgd' : ''}${card ? ' card' : ''}${kind === 'res' && t.read && !changes ? ' seen' : ''}`} data-nav tabIndex={0} data-thought={t.id}
      {...(card ? { role: 'group', 'aria-label': `${who}: ${said(k, bg)}` } : glance(t, kind))}
      onClick={(e) => !(e.target as HTMLElement).closest('button') && go()}
      onContextMenu={(e) => t.session_id && popup(e, [{ text: 'Open Terminal', do: go }, { text: 'Session Details…', do: () => void details(t.session_id ?? undefined) }])}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement) !== e.currentTarget || e.metaKey || e.ctrlKey) return;
        const key = e.key.toLowerCase();
        if (key === 'enter') go();
        else if (key === 'i') details(t.session_id ?? undefined);
        else if (changes && key === 'k') main(changes);
        else if (changes && key === 'd') open({ kind: 'settle', thought: t.id, keep: false });
        else if (changes && key === 'r') open({ kind: 'review', thought: t.id });
        else if (card && key === 'f' && t.session_id) follow();
        else return;
        e.preventDefault();
      }}>
      {card ? (
        <>
          <Body t={t} kind={kind} summary={summary} />
          {changes && <Told t={changes} />}
          <div class="hr-a">
            <button type="button" class="btn pri" onClick={go}>{t.session_id && s ? 'Open' : 'Mark read'}</button>
            {failed && <button type="button" class="btn" onClick={retry}>Try again</button>}
            {t.session_id && <button type="button" class="btn" onClick={follow}>Follow up</button>}
            {changes && <ChangeActs t={changes} />}
          </div>
        </>
      ) : (
        <>
          <Seat agent={agent} s={k} bg={bg} size={20} label={`${who}: ${said(k, bg)}`} />
          <span class="hr-t">{title(t)}</span>
          <span class="hr-p">{middle(projectName(t.project_id))}</span>
          <time>{kind === 'run' ? elapsed(t.created) : when(t.updated)}</time>
          {fact && <span class={`hr-x${failed ? ' fail' : ''}`}>{fact}</span>}
          {kind === 'res' && t.workdir && <span class="hr-d"><Status t={{ ...t, workdir: t.workdir }} /></span>}
          {changes && <Told t={changes} />}
          {acts}
        </>
      )}
    </div>
  );
}

type Changed = Thought & { workdir: NonNullable<Thought['workdir']> };
/** The main action on changes that wait (changes.tsx `next`): a session still running is asked about first, and so is any discard. */
const main = (t: Changed) => (next(t).keep && !running(t) ? void settle(t, true) : open({ kind: 'settle', thought: t.id, keep: next(t).keep }));

/** Keep, Discard and Review changes, for a result whose changes wait. */
export function ChangeActs({ t }: { t: Changed }) {
  return (
    <>
      {/* Quiet on Home: the Composer's key is Home's one metal key (NOTES §13). */}
      <button type="button" class="btn" onClick={() => main(t)}>{next(t).label}</button>
      {next(t).keep && <button type="button" class="btn" onClick={() => open({ kind: 'settle', thought: t.id, keep: false })}>Discard</button>}
      {next(t).keep && <button type="button" class="btn" onClick={() => open({ kind: 'review', thought: t.id })}>Review changes</button>}
    </>
  );
}

/** A saved thought opens its own actions by touch or keyboard. */
function LaterRow({ t }: { t: Thought }) {
  const [expanded, expand] = useState(false);
  return <div data-thought={t.id} class={`hr later${t.id === cap.sent?.id ? ' new' : ''}`}>
    <Mark s="later" />
    <button class="hr-t later-title" type="button" data-nav aria-expanded={expanded} onClick={() => expand(!expanded)}>{title(t)}</button>
    <time>{when(t.created)}</time>
    {expanded && <div class="hr-a">
      <button type="button" class="btn" onClick={() => open({ kind: 'send', thought: t.id })}>Send to project…</button>
      <button type="button" class="btn" onClick={() => void call('delete', { c: 'thoughts', id: t.id }).catch(fail)}>Drop</button>
    </div>}
  </div>;
}

/** The width of the project column, in characters: that of the longest name shown, at most what a name is cut to. */
const column = (rows: Thought[]) => Math.max(4, ...rows.map((t) => [...middle(projectName(t.project_id))].length));

/** Keeps the minutes of what runs current, once a minute, while something runs and the window is seen. */
function useMinutes(on: boolean) {
  useEffect(() => {
    if (!on) return undefined;
    const timer = setInterval(() => !document.hidden && redraw(), 30000);
    return () => clearInterval(timer);
  }, [on]);
}

/** ↓ and ↑ move through the capture line, the questions, the rows and the fold lines; Escape steps out one level. */
function nav(e: KeyboardEvent) {
  const typing = (e.target as HTMLElement).matches('input, textarea');
  if (e.key === 'Escape') {
    if (ui.fold) (ui.fold = ''), redraw();
    page.focus = '#capture-input';
    redraw();
    return e.preventDefault();
  }
  if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.metaKey || (typing && (e.target as HTMLElement).id !== 'capture-input')) return;
  // A thought of several lines keeps ↑ and ↓ for its own lines until the caret is at its start or end.
  const field = e.target as HTMLTextAreaElement;
  if (field.id === 'capture-input' && field.clientHeight > 44 && field.selectionStart !== (e.key === 'ArrowDown' ? field.value.length : 0)) return;
  const items = [...document.querySelectorAll<HTMLElement>('.hx #capture-input, .hx [data-question], .hx [data-nav]')];
  const at = items.findIndex((x) => x === document.activeElement || x.contains(document.activeElement));
  const next = items[Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
  if (next) (e.preventDefault(), next.focus({ focusVisible: true }));
}

export function Home() {
  useLayoutEffect(() => {
    const restore = () => {
      const last = localStorage.getItem('tasktap.lastProject') ?? undefined;
      if (last !== cap.usual) { cap.usual = last; redraw(); }
    };
    const changed = (event: StorageEvent) => { if (event.key === 'tasktap.lastProject') restore(); };
    restore();
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  const h = home();
  const [openResult, setOpenResult] = useState('');
  const folders = projects().filter(p => p.kind === 'folder');
  const questions = h.questions;
  const shownQ = questions.find(q => q.id === ui.homeQuestion) ?? questions[0];
  const plans = planNeeds();
  const results = resultNeeds();
  const n = homeFigures.value;
  const needs = needsCount();
  const light = useLight();
  useMinutes(h.running.length > 0);
  const quiet = !needs && !h.running.length && !h.later.length && !h.results.length && !h.waiting.length && !(n?.usage.length || n?.kept_results || n?.discarded_results);
  return <div class="room" style={light.vars}>
    <Light load={needs ? 'asks' : h.running.length ? 'busy' : 'quiet'} />
    <div class={'home dashboard' + (quiet && folders.length <= 1 ? ' first-home' : '')} id="main" tabIndex={-1} onKeyDown={nav} onScroll={unpeek}>
      <div class="hx" style={{ '--pj': column(results) }}>
        <div class="cols"><div class="col">
          {!folders.length && <button type="button" class="first-action home-first" data-nav onClick={() => open({kind: 'open-workspace'})}><span>Open your first project</span><I n="plus" /></button>}
          {needs > 0 && <section class="hsec needs" aria-label="Needs you">
            <h3><Mark s="asks" label="" /><span>Needs you</span><i>{needs}</i><button class="btn earlier-link" data-nav onClick={() => show('earlier')}>Earlier</button></h3>
            <div class="hrs">{questions.map(q => <QuestionRow key={q.id} q={q} open={q === shownQ}
              choose={() => { ui.homeQuestion = q.id; page.focus = `[data-question="${q.id}"]`; redraw(); }} />)}
              {plans.map(({ project, row }) => <NeedRow key={project + row.key} project={projectName(project)}
                agent={row.agent} text={row.title} action={row.kind === 'question' ? 'Answer' : 'Look'} choose={() => reviewNeed(project, row.key)} />)}
              {results.map(t => <ReturnedNeed key={t.id} thought={t} expanded={t.id === openResult}
                  choose={() => { setOpenResult(t.id); page.focus = `[data-thought="${t.id}"]`; redraw(); }} />)}
            </div>
          </section>}
          {folders.length > 0 && <section class="hsec" aria-label="Projects"><h3><span>Projects</span><i>{folders.length}</i></h3>
            <div class="home-projects">{folders.map(p => {
              const attention = questions.filter(q => questionProject(q) === p.id).length + plans.filter(n => n.project === p.id).length
                + results.filter(t => projectOfResult(t) === p.id).length;
              const working = [...records.sessions.values()].filter(s => s.project_id === p.id && s.state === 'working'
                && !questions.some(q => q.session_id === s.id)).length;
              const ready = results.filter(t => projectOfResult(t) === p.id && t.status === 'done').length;
              return <button type="button" class="home-project" key={p.id} data-nav onClick={() => showTerminals(p.id)}>
                <b>{p.name}</b><span>{attention > 0 && <em>{attention} {attention === 1 ? 'needs' : 'need'} you</em>}
                {working > 0 && <span>{working} working</span>}{ready > 0 && <span>{ready} ready</span>}{!p.available ? 'Folder unavailable' : !attention && !working ? p.folder : ''}</span></button>;
            })}</div>
          </section>}
          {n && !!(n.usage.length || n.waiting_agents || n.matched_results || n.kept_results || n.discarded_results) && <section class="hsec" aria-label="Numbers"><h3><span>Numbers</span></h3>
            <div class="home-numbers">
              {n.usage.length > 0 && <div class="home-usage" aria-label="Usage"><span>Usage</span>{n.usage.map(u =>
                <div key={u.agent + '/' + u.plan}><b>{agentName(u.agent)}</b><span>{u.plan}</span><strong>{usageValue(u)}</strong>
                {u.resets !== null && <time dateTime={new Date(u.resets).toISOString()}>Resets {new Date(u.resets).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>}
                </div>)}</div>}
              {n.waiting_agents > 0 && <button type="button" onClick={() => {
                const q = questions.find(q => q.session_id);
                if (q) {
                  ui.homeQuestion = q.id;
                  const target = `[data-question="${q.id}"]`;
                  page.focus = target;
                  redraw();
                  requestAnimationFrame(() => document.querySelector(target)?.scrollIntoView({block: 'nearest'}));
                }
              }}><span>Agents waiting on you</span><strong>{n.waiting_agents}</strong></button>}
              {n.matched_results > 0 && <div><span>Matched their picture</span><strong>{n.matched_results}</strong></div>}
              {n.kept_results > 0 && <button type="button" onClick={() => show('earlier')}><span>Results kept</span><strong>{n.kept_results}</strong></button>}
              {n.discarded_results > 0 && <button type="button" onClick={() => show('earlier')}><span>Results discarded</span><strong>{n.discarded_results}</strong></button>}
            </div>
          </section>}
          {h.later.length > 0 && <section class="hsec" aria-label="For later"><h3><span>For later</span><i>{h.later.length}</i></h3>
            <div class="hrs">{h.later.map(t => <LaterRow key={t.id} t={t} />)}</div>
          </section>}
        </div></div>
        <Capture draw={openPad} raised weights asks={ui.sheet?.kind !== 'capture'} agents={() => open({ kind: 'settings', at: 'agents' })} speech={() => showWelcome('voice')} />
      </div>
    </div><Peek />
  </div>;
}

// ——— Earlier: every result by day, with ideas and a find field ———

// What left the live set is read from the core's history a page at a time (past.ts).
const earlier = { query: '' };

function day(ms: number) {
  const d = new Date(ms), now = new Date();
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function Earlier() {
  const h = home();
  const words = earlier.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const match = (t: Thought) => words.every((w) => `${t.text} ${projectName(t.project_id)} ${resultOf(t)?.summary ?? ''}`.toLocaleLowerCase().includes(w));
  const seen = new Set<string>();
  const pages = past.thoughts.filter((t) => t.mode !== 'note');
  const rows = [...h.waiting, ...h.results, ...pages].filter((t) => !seen.has(t.id) && (seen.add(t.id), true) && match(t)).sort((a, b) => b.updated - a.updated);
  const later = h.later.filter(match);
  const groups = new Map<string, Thought[]>();
  for (const t of rows) {
    const k = day(t.updated);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  useLayoutEffect(() => void (page.focus = '#find-thought'), []);
  return (
    <div class="room">
    <Light load="paged" />
    <div class="home paged" id="main" tabIndex={-1} onScroll={unpeek}>
      <div class="hx" style={{ '--pj': column(rows) }} onKeyDown={(e) => {
        if (e.key === 'Escape') (e.preventDefault(), show('home'));
        else nav(e);
      }}>
        <label class="find"><I n="search" />
          <input id="find-thought" type="search" placeholder="Find a task" aria-label="Find a task" autocomplete="off" spellcheck={false}
            value={earlier.query} onInput={(e) => ((earlier.query = e.currentTarget.value), redraw())} />
        </label>
        {later.length > 0 && (
          <section class="hsec">
            <h3><span>For later</span><i>{later.length}</i></h3>
            <div class="hrs">{later.map((t) => <LaterRow key={t.id} t={t} />)}</div>
          </section>
        )}
        {[...groups].map(([name, ts]) => (
          <section class="hsec">
            <h3><span>{name}</span><i>{ts.length}</i></h3>
            <div class="hrs">{ts.map((t) => <Row key={t.id} t={t} kind="res" />)}</div>
          </section>
        ))}
        {!rows.length && !later.length && words.length > 0 && <p class="none">Nothing matches “{earlier.query.trim()}”.</p>}
        {past.more && h.results.length + pages.length >= 200 && (
          <button type="button" class="more" data-nav onClick={() => void older()}>{past.loading ? 'Reading…' : 'Earlier results'}<I n="chev" /></button>
        )}
      </div>
    </div>
    <Peek />
    </div>
  );
}

export const homeCounts = () => {
  const h = home();
  const fresh = h.results.filter((t) => !t.read && !draftResult(t));
  return { needs: needsCount(), working: h.running.length, fresh: fresh.length + h.waiting.length, waiting: h.waiting.length, ended: fresh.filter(unheard).length };
};
