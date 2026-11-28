import { cycleTab, departingFace, topPicker } from '../picker.ts';
import { dragWords } from './board-drag.ts';
import { motionAllowed, timing as motionTiming } from '../motion/timing.ts';
import { Failed, Loading } from '../signs/index.tsx';
// “Frames”. A popup holds the keyboard until dismissal and returns it to its opener.
import { resultOf, why } from '../page.ts';
import { ResultDetail } from './package-result.tsx';
import { usePackageReturn } from './package-activity.ts';
import { planFor } from './plan-reader.ts';
import { openPad, reportViews } from './model.ts';
import type { ComponentChildren } from 'preact';
import type { Thought } from '../../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Capture, cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';
import { type Review, Told, lost, next, pending, review, running, settle } from '../changes.tsx';
import { Ask } from '../question.tsx';
import { Answer, Diffstat, I, Key } from '../ui.tsx';
import { hit, spell } from '../keys.ts';
import { mac, plain } from '../system.ts';
import * as L from './layout.ts';
import {
  agentName, call, closeSettings, core, dismiss, fail, finishEnding, focus, focusSession, focusTerminal, label, layout, open, openDraftSettings,
  projectName, projects, QUIET, byPerson, records, redraw, setLayout, title, ui,
} from './model.ts';
import { SpeechSheet } from './consent.tsx';
import { SessionSheet } from './session.tsx';
import { footing, room } from './form.tsx';
import { Settings } from './settings.tsx';

export type Act = { k: string; label: string; do: () => void; kind?: 'primary' | 'danger' };

/** The frame of every sheet. `size`: a quick decision (the default), a form or a list (`md`), a view to read (`lg`).
 *  `choices`: answers that are a list of their own (where to move, where to send), each a row of the body with its
 *  key. `acts`: the foot. The way out (Esc) is always there, "Close" unless the sheet names it. `bare`: the body is
 *  the Composer, which has its own action row and puts Close beside the title. A Return within 600 ms of its answer appearing or changing
 *  by itself is held back and said in the foot, so nothing meant for what was there before lands on it. `hint`: the foot has a place of a fixed height at its left for a line that
 *  comes and goes (null: empty), which Settings fills with the hint of the row pointed at or focused (form.tsx `foot`). Escape, which only puts it away, and a click are the person's at once. */
export function Frame({ title: name, aside, children, choices = [], acts = [], size = 'sm', bare, hint }: {
  title: ComponentChildren; aside?: ComponentChildren; children?: ComponentChildren; choices?: Act[]; acts?: Act[]; size?: 'sm' | 'md' | 'lg'; bare?: boolean; hint?: ComponentChildren;
}) {
  const [held, hold] = useState('');
  const out = acts.find((x) => x.k === 'esc') ?? { k: 'esc', label: 'Close', do: dismiss };
  const rest = acts.filter((x) => x.k !== 'esc');
  // What Return gives, and since when: from the moment it appears or changes by itself (the core's answer turns "Searching…" into a question), never by the
  // person's own key or click. A Return within 600 ms of that is held back: one meant for what was there before, or
  // pressed twice, never answers what the person has not seen.
  const returns = [...choices, ...rest].find((x) => x.k === '↩')?.label ?? '';
  const since = useRef({ what: returns, at: -Infinity });
  if (since.current.what !== returns) since.current = { what: returns, at: byPerson() ? since.current.at : performance.now() };
  // The answer: the one Return gives, else the only one there is, unless the answers are a list of their own.
  const main = rest.find((x) => x.kind === 'primary') ?? (rest.length === 1 && !choices.length ? rest[0] : undefined);
  // Escape does what the answer does (a sheet that only reports): one key is shown, the answer's; Escape still works.
  const one = !!main && main.do === out.do;
  const keys = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement).matches('input, textarea');
    const act = [...choices, ...rest, out].find((x) => matches(x.k, e, typing));
    // Return or Space on a button of it is the browser's press of that button, and held back the same.
    const press = !act && (e.key === 'Enter' || e.key === ' ') && !!(e.target as HTMLElement).closest('button');
    // No Return within 600 ms of its answer appearing or changing by itself.
    const early = e.key === 'Enter' && performance.now() - since.current.at < QUIET;
    if (early && (act ? act !== out : press)) {
      e.preventDefault();
      e.stopPropagation();
      const k = act ? act.k : '↩';
      return hold(`You were typing: press ${said(k)} again${act ? ` to ${toDo(act.label)}` : ''}.`);
    }
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    hold('');
    act.do();
  };
  const answer = (x: Act) => <Answer cls="act" title={x.label} k={x.k} label={x.label} danger={x.kind === 'danger'} onClick={x.do} />;
  return (
    <div class={`sheet ${size}${bare ? ' bare' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title" aria-describedby="sheet-body" tabIndex={-1} data-keys onKeyDown={keys}>
      <header class="sh-h"><h2 id="sheet-title">{name}</h2>{aside}{bare && answer(out)}</header>
      <div class="sh-b" id="sheet-body">
        {children}
        {choices.length > 0 && <div class="choices">{choices.map(answer)}</div>}
      </div>
      {!bare && (
        <footer class="sh-f">
          {hint !== undefined && <div class="sh-say"><p class="sh-room" aria-hidden="true">{room().map((h) => <span>{h}</span>)}</p><p class="sh-hint"><span>{hint}</span></p></div>}
          {rest.filter((x) => x !== main).map(answer)}
          {held && <span class="sh-held" role="status">{held}</span>}
          <span class="sh-r">
            {!one && answer(out)}
            {main && (main.kind !== 'primary' ? answer(main)
              : <button type="button" class="key" onClick={main.do}>{main.k === '↩' && <I n="ret" />}<span>{main.label}</span>{main.k !== '↩' && <Key k={main.k} />}</button>)}
          </span>
        </footer>
      )}
    </div>
  );
}
const cancel: Act = { k: 'esc', label: 'Cancel', do: dismiss };
/** Whether a key press is the one a choice's key cap shows. Return never presses a choice while a button or a field
 *  has the keyboard: those take it themselves. */
/** What an answer does, as the end of "press Return again to …": its label as a verb, "close" for one that only
 *  puts the sheet away (Done, Close, OK). */
const toDo = (label: string) => (/^(Done|Close|OK)$/.test(label) ? 'close' : label.replace(/…$/, '').toLowerCase());
/** A key as a sentence says it: Return (Enter off the Mac), Space, Escape, else as its cap spells it. */
const said = (k: string) => (k === '↩' ? (mac ? 'Return' : 'Enter') : k === 'Space' ? 'Space' : k === 'esc' ? 'Escape' : spell(k));
function matches(k: string, e: KeyboardEvent, typing: boolean) {
  if (e.isComposing) return false;
  const on = (e.target as HTMLElement).closest('button');
  if (k === 'esc') return e.key === 'Escape';
  if (k === '↩') return e.key === 'Enter' && !e.shiftKey && !e.metaKey && !on && !typing;
  if (k === '⇧↩') return e.key === 'Enter' && e.shiftKey && !typing;
  // Control-Backspace takes a word out of a field on Windows: there it is the field's while one has the keyboard.
  if (k === '⌘⌫') return hit(k, e) && (mac || !typing);
  if (k.startsWith('⌘')) return hit(k, e);
  return !typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === k.toLowerCase();
}
const quote = (s: string) => `“${s}”`;

/** Names in a sentence: "a", "a and b", "a, b and c". */
const and = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** The changes of a thought: its files, then the diff, each line marked by its sign as well as its shade. */
export function ResultPane({ id }: { id: string }) {
  const thought = records.thoughts.get(id);
  return thought ? <ResultContents thought={thought}/> : null;
}

function ResultContents({thought}: {thought:Thought}) {
  const {run,line}=usePackageReturn(thought);
  const project=thought.project_id;
  const answer=resultOf(thought)?.summary;
  const session=records.sessions.get(thought.session_id ?? '');
  const speaker=session?.agent ?? thought.agent;
  const failed=thought.status === 'failed';
  const terminal=session?.terminal_id && records.terminals.has(session.terminal_id) && thought.reason !== 'launch';
  const report=reportViews.get(thought.id) ?? true;
  useEffect(()=> project && run ? planFor(project).listen() : undefined,[project,run?.package]);
  const select=(value:boolean)=>{reportViews.set(thought.id,value);redraw();};
  return <section class="result-pane" role="tabpanel" aria-label="Result">
    <header><h1 title={thought.text}>{title(thought)}</h1>
      {run?.result && <div class="seg" aria-label="Result view"><button aria-pressed={report} onClick={()=>select(true)}>Result</button><button aria-pressed={!report} onClick={()=>select(false)}>Changes</button></div>}
      {thought.workdir && <Diffstat w={thought.workdir}/>}</header>
    {failed && <div class="task-failure"><Failed>{why(thought)}.</Failed>
      {terminal ? <button class="btn" onClick={()=>focusSession(session.id)}>Open terminal</button> :
        <button class="btn" onClick={()=>void call('thought.retry',{id:thought.id}).catch(fail)}>Try again</button>}
    </div>}
    {report && run?.result && project ? <ResultDetail run={run} project={project} line={line}/> : thought.workdir ? <ChangeReview t={thought}/> :
      (answer || !failed) && <p class="task-result" draggable={!!answer} onDragStart={e => answer && dragWords(e,answer,speaker)}>{answer ?? records.sessions.get(thought.session_id ?? '')?.activity.at(-1)}</p>}
  </section>;
}
function ChangeReview({ t }: {t:Thought}) {
  const id=t.id;
  const [r, setR] = useState<Review | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let here = true;
    setError(''); setR(null);
    void review(id, value => { if (here) setR(value); }).catch(e => { if (here) setError(e instanceof Error ? e.message : String(e)); });
    return () => { here = false; };
  }, [id, attempt]);
  const changes = pending(t) ? t : null;
  const go = (path: string) => document.getElementById(`diff-${path}`)?.scrollIntoView({ block: 'start' });
  const main = changes && next(changes);
  const discard = () => open({ kind: 'settle', thought: id, keep: false });
  const acts: Act[] = [
    ...(main ? [{ k: '↩', label: main.label, kind: 'primary' as const, do: () => (!main.keep ? discard() : running(changes) ? open({ kind: 'settle', thought: id, keep: true }) : (dismiss(), void settle(changes, true))) }] : []),
    ...(main?.keep ? [{ k: 'D', label: 'Discard', do: discard }] : []),
  ];
  return (
    <>
      <div class="review">
        {changes && <Told t={changes} />}
        {error && <Failed class="said">Tasktap could not read changes for {title(t)}. {error} <button class="btn" onClick={() => retry(n => n + 1)}>Read changes again</button></Failed>}
        {!r && !error && <Loading label="Reading the changes" />}
        {r && (
          <>
            {(r.files.length > 0 || r.more > 0) && <div class="files">
              {r.files.map((f) => (
                <button type="button" class="file" title={f.path} onClick={() => go(f.path)}>
                  <span class="ch">{f.change === 'added' ? 'A' : f.change === 'deleted' ? 'D' : f.change === 'type' ? 'T' : 'M'}</span>
                  <span class="path">{f.path}</span>
                  <span class="diff">{f.insertions === null ? 'binary' : <><i class="p">+{f.insertions}</i> <i class="m">−{f.deletions}</i></>}</span>
                </button>
              ))}
              {r.more > 0 && <p class="said">and {r.more} more {r.more === 1 ? 'file' : 'files'}</p>}
            </div>}
            <div class="code">
              {r.parsed.map((f) => (
                <section id={`diff-${f.path}`}>
                  <h4>{f.path}{f.change !== 'modified' && <span> {f.change}</span>}</h4>
                  {f.binary ? <p class="said">A binary file: no lines to show.</p> : (
                    <table>
                      {f.lines.map((l) => l.k === '@' ? <tr class="h"><td colSpan={3}>{l.t || '⋯'}</td></tr> : (
                        <tr class={l.k === '+' ? 'add' : l.k === '-' ? 'del' : ''}>
                          <td class="n">{l.k === '+' ? '' : l.a}</td><td class="n">{l.k === '-' ? '' : l.b}</td>
                          <td class="t"><span class="sign">{l.k === ' ' ? ' ' : l.k === '+' ? '+' : '−'}</span>{l.t}</td>
                        </tr>
                      ))}
                    </table>
                  )}
                </section>
              ))}
              {!r.cut && r.total > r.shown ? <p class="said cut">Showing {r.shown.toLocaleString()} of {r.total.toLocaleString()} changed lines on <code>{t.workdir?.branch}</code>.</p>
                : r.cut && <p class="said cut">The preview shows the beginning of the diff on <code>{t.workdir?.branch}</code>.</p>}
            </div>
          </>
        )}
      </div>
      <footer class="plan-actions">
        {acts.map((action) => <button type="button" class={action.kind === 'primary' ? 'key' : 'btn'} onClick={action.do}>{action.label}</button>)}
      </footer>
    </>
  );
}

function SendTo({thought}: {thought: string}) {
  const task = records.thoughts.get(thought);
  const [failure, report] = useState('');
  const busy = useRef(false);
  const send = async (project?: string) => {
    if (busy.current) return;
    busy.current = true;
    report('');
    try {
      if (!project) {
        const folder = await call('host.pick', {folder:true});
        if (!folder) return;
        project = await call('project.add', {id:uuid7(), folder});
      }
      await call('thought.update', {id:thought, project_id:project});
      if (ui.sheet?.kind === 'send' && ui.sheet.thought === thought) dismiss();
    } catch (e) {
      report(e instanceof Error ? e.message : String(e));
    } finally { busy.current = false; }
  };
  return <Frame title={task ? `Send ${quote(title(task))} to` : 'Send to'}
    choices={projects().filter(p => p.kind === 'folder').map((p, i) => ({k:i < 9 ? String(i + 1) : '', label:p.name, do:() => void send(p.id)}))}
    acts={[{k:'⌘O', label:'Open a folder…', do:() => void send()}, cancel]}>
    {failure && <Failed>Tasktap could not send the task. {failure}</Failed>}
  </Frame>;
}

function Body({ d }: { d: NonNullable<typeof ui.sheet> }) {
  if (!d) return null;
  switch (d.kind) {
    case 'close-tab': {
      return <Frame title={`Close ${quote(label(d.id))}?`} acts={[
        { k: '⌘⌫', label: 'Stop and close', kind: 'danger', do: () => finishEnding(d) }, cancel,
      ]}><p>{d.runs.state === 'unknown' ? `Tasktap could not identify the process in ${label(d.id)}.` : `${label(d.id)} is running in ${projectName(d.project)}.`}{d.runs.what.length > 0 && ' ' + and(d.runs.what) + '.'}</p></Frame>;
    }
    case 'stop':
      return <Frame title={`Stop ${quote(label(d.id))}?`} acts={[
        { k: '⌘⌫', label: 'Stop session', kind: 'danger', do: () => finishEnding(d) }, cancel,
      ]}><p>{d.runs?.what.length ? `Stopping ${label(d.id)} ends ${and(d.runs.what)}.` : `Tasktap could not identify the process in ${label(d.id)}.`} The terminal keeps its history.</p></Frame>;
    case 'close-workspace':
      return <Frame title={`Close ${projectName(d.project)}?`} acts={[
        { k: '⌘⌫', label: 'Stop and close', kind: 'danger', do: () => finishEnding(d) }, cancel,
      ]}><p>Closing {projectName(d.project)} stops {d.busy.length} running {d.busy.length === 1 ? 'session' : 'sessions'}.</p>{d.busy.map(t => <p key={t.id}>{label(t.id)}{t.runs.what.length > 0 && ' — ' + and(t.runs.what)}</p>)}</Frame>;
    case 'move': {
      const l = layout(d.project);
      const from = L.paneOf(l, d.id);
      const others = L.panes(l).filter((p) => p !== from);
      return (
        <Frame title={`Move ${quote(label(d.id))}${others.length ? ' to' : ''}`} acts={[cancel]} choices={others.slice(0, 9).map((p, i) => ({ k: String(i + 1), label: p.active ? `Beside ${label(p.active)}` : 'An empty pane', do: () => {
          setLayout(d.project, L.move(layout(d.project), d.id, p.id));
          dismiss();
          focusTerminal(d.id);
        } }))}>{!others.length && <p>No other pane is open.</p>}</Frame>
      );
    }
    case 'capture':
      return (
        <Frame bare title={d.session ? 'Follow up' : 'New task'} aside={!core.in && <span class="cap-starting" role="status">Starting…</span>}>
          <Capture session={d.session} visibleProject={ui.view} draw={openPad} asks weights started={dismiss} agents={row => openDraftSettings(d,row)} speech={() => openDraftSettings(d)} />
        </Frame>
      );
    case 'settings':
      return <Frame size="lg" title="Settings" hint={footing()} acts={[{k:'esc',label:'Close',do:closeSettings}]}><Settings at={d.at ?? 'thoughts'} /></Frame>;
    case 'speech':
      return <SpeechSheet />;
    case 'reply': {
      const q = records.questions.get(d.question);
      if (!q || q.state !== 'open') return <Frame title="Answered" acts={[{ k: 'esc', label: 'Close', do: dismiss }]} />;
      const t = q.thought_id ? records.thoughts.get(q.thought_id) : undefined;
      return (
        <Frame title={t ? quote(title(t)) : 'A question'} acts={[cancel]}>
          <Ask q={q} size="notch" terminal={q.session_id ? () => { dismiss(); void focusSession(q.session_id!); } : undefined} />
        </Frame>
      );
    }
    case 'session':
      return <SessionSheet id={d.id} />;
    case 'settle': {
      const t = records.thoughts.get(d.thought);
      const changes = t?.workdir?.changes;
      if (changes === 'kept' || changes === 'discarded') return <Frame title="Settled" acts={[{ k: 'esc', label: 'Close', do: dismiss }]}><p>{changes === 'kept' ? `Changes were kept in ${t?.workdir?.destination ?? 'the project'}.` : 'The working copy was discarded.'}</p></Frame>;
      if (!pending(t)) return <Frame title="No changes to settle" acts={[{ k: 'esc', label: 'Close', do: dismiss }]} />;
      const live = running(t);
      const go = () => (dismiss(), void settle(t, d.keep));
      const s = t.session_id ? records.sessions.get(t.session_id) : undefined;
      return d.keep ? (
        <Frame title="Stop the session and keep?" acts={[{ k: '↩', label: 'Stop and keep', kind: 'danger', do: go }, cancel]}>
          <p>{agentName(s?.agent ?? t.agent)} is still running. Stopping the session keeps the changes and the terminal history.</p>
        </Frame>
      ) : (
        <Frame title={next(t).keep ? `Discard the changes of ${quote(title(t))}?` : `Remove the working copy left by ${quote(title(t))}?`} acts={[{ k: '⌘⌫', label: live ? 'Stop and discard' : next(t).keep ? 'Discard' : 'Remove the copy', kind: 'danger', do: go }, cancel]}>
          <p>{live ? agentName(s?.agent ?? t.agent) + ' stops first. ' : ''}{lost(t)}</p>
        </Frame>
      );
    }
    case 'send': return <SendTo key={d.thought} thought={d.thought} />;
  }
}

export function Sheets() {
  const d = ui.sheet;
  // Settings is one sheet whichever of its sections is shown.
  const key = !d ? '' : d.kind === 'settings' ? d.kind : JSON.stringify(d);
  const layer = useRef<HTMLDivElement>(null);
  const previous = useRef('');
  const exit = useRef<HTMLElement | null>(null);
  const animations = useRef<Animation[]>([]);
  const [, finish] = useState(0);
  // “Frames”. Dismiss the live sheet immediately so its shortcuts, timers and
  // microphone stop. Only its last painted content stays for the exit motion.
  if (!d && previous.current && !exit.current && motionAllowed()) {
    const live = layer.current?.querySelector<HTMLElement>('.sheet');
    if (live) {
      exit.current = departingFace(live);
    }
  }
  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = key;
    const layerEl = layer.current;
    const copy = exit.current;
    if (d && copy) { copy.remove(); exit.current = null; }
    if (!d && copy) layerEl?.append(copy);
    const sheet = layerEl?.querySelector<HTMLElement>('.sheet');
    const veil = layerEl?.querySelector<HTMLElement>('.scrim');
    const interrupted = animations.current.some(a => a.playState === 'running');
    for (const a of animations.current) { a.onfinish = null; a.cancel(); }
    animations.current = [];
    if (!sheet || !veil) return;
    const opening = !!d;
    if ((!prior || !opening || interrupted) && motionAllowed()) {
      const timing = motionTiming(opening ? '--t-pane-in' : '--t-pane-out', opening ? '--spring-drop' : '--ease-fold');
      const frames = {
        transform:[opening ? 'translateY(14px) scale(.9)' : sheet.style.transform, opening ? 'translateY(0px) scale(1)' : 'scale(.96)'],
        opacity:[opening ? 0 : Number(sheet.style.opacity), opening ? 1 : 0],
      };
      const motion = sheet.animate(frames, {...timing, fill:'both'});
      animations.current = [motion, veil.animate({opacity:frames.opacity}, {...timing, fill:'both'})];
      motion.onfinish = () => {
        if (!opening && !ui.sheet) {
          copy?.remove();
          exit.current = null;
          finish(n => n + 1);
        }
      };
    }
    if (!opening) return;
    // The sheet takes the keyboard at once, without the ring a key press would show: the first thing a person would
    // use where there is one (a field, the first answer, Settings' open section), else the sheet, whose keys then act.
    focus(sheet?.querySelector<HTMLElement>('#capture-input, #find-text, .field input, .ask-notch .ans, .reply input, [role=tab][aria-selected=true]') ?? sheet);
  }, [key]);
  // Tab stays inside the sheet, from the moment it is there; the trap of the sheet before goes the same moment (one
  // that came by itself would give Shift-Tab to the Composer behind this one).
  useLayoutEffect(() => {
    if (!d) return undefined;
    const trap = (e: KeyboardEvent) => {
      const sheet = layer.current?.querySelector<HTMLElement>('[role=dialog]');
      if (!sheet || topPicker()) return;
      // Settings groups use arrow keys within the group. Other popups tab through every enabled answer.
      if (e.key === 'Tab') cycleTab(e, sheet, d.kind !== 'settings');
      if (e.key === 'Escape' && !sheet.contains(e.target as Node)) {
        // A removed or disabled field can leave focus on the window between renders.
        e.preventDefault();
        e.stopImmediatePropagation();
        sheet.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
      }
    };
    document.addEventListener('keydown', trap, true);
    return () => document.removeEventListener('keydown', trap, true);
  }, [key]);
  if (!d && !exit.current) return null;
  return (
    <div class="popup-layer" ref={layer} inert={!d}>
      <div class="scrim" onPointerDown={() => (cap.choosing = false, d?.kind === 'settings' ? closeSettings() : dismiss())} />
      {d && <Body d={d} />}
    </div>
  );
}
