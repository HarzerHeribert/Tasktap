import { Failed as Failure, Loading, Refused } from './signs/index.tsx';
import { selectBoard, selectionBrief } from './workspace/board-selection.ts';
import { planFor } from './workspace/plan-reader.ts';
import { useSessionHint } from './session-hint.ts';
import type { Dictation, DictationTarget, Route, Weight } from '../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useState, useRef } from 'preact/hooks';
import { uuid7 } from './client.ts';
import { hit, keyName, spell } from './keys.ts';
import { type Icon, rows } from './place.ts';
import { inFront, talkKey } from './page.ts';
import { Roll, rollIn, rolls, stopRoll } from './lines.ts';
import { effectsOf } from './motion/motion.tsx';

import { AGENT_KEY, AgentControl, AgentList, chosen, open as openAgents } from './rings.tsx';
import { WEIGHT_KEY, WeightControl, WeightList, open as openWeights, shows as weighs } from './weights.tsx';
import { cancel, control, end, follow, mine, needs, place, setAim, talk, voiced } from './speech/record.ts';
import { Brand, I, Key, Level, Mark, madeAt } from './ui.tsx';
import { call, core, coreIn, fail, focus, page, placeArgs, pref, projectName, projects, serves, records, redraw, sentence, sessionName } from './page.ts';
import { clock } from './way.ts';

/** The line in the empty field (lines.ts), one for every Composer of the page, and the one owner of its timer: the
 *  line with the key held to talk where talking is set up, the line about a second task while one runs. A line rolls in
 *  over the field with the keyboard; any other field showing the line simply has the new words. */
export const invite = new Roll(
  () => ({ key: voiced() ? keyName(talkKey()) : null, running: [...records.thoughts.values()].some((t) => t.status === 'working') }),
  (line, roll) => {
    stopRoll();
    for (const f of document.querySelectorAll<HTMLTextAreaElement>('textarea[data-lines]')) roll && f === document.activeElement ? rollIn(f, f.placeholder, line) : (f.placeholder = line);
  },
  stopRoll,
);
/** An input method's composition is under way in the field: its first letters are not the field's value yet. */
let composing = false;
const dictating = () => talk.asking || [...records.dictations.values()].some((x) => x.phase === 'recording' || x.phase === 'transcribing');
/** Whether the line rolls in field `el` (the one with the keyboard, by default) now: never before the core has
 *  answered (the person's effects are not known yet), nor while the page is not shown (a display asleep). */
export const rollsHere = (el = document.activeElement) =>
  core.in && el instanceof HTMLTextAreaElement && el.id === 'capture-input' && el.hasAttribute('data-lines')
  && rolls({ empty: !cap.draft, held: document.activeElement === el, front: inFront(), shown: document.visibilityState === 'visible', dictating: dictating(), composing, effects: effectsOf(pref('motion_ambient')) });

// “Routing”: the field, its project and the agent chosen for this one thought.
export const cap = {
  draft:'', dest:undefined as string|undefined, usual:undefined as string|undefined, current:null as string|null,
  agent:undefined as string|undefined, local:undefined as {model:string;local_server:string}|undefined, weight:undefined as Weight|undefined,
  choosing:false,agents:false,findAgent:'',weights:false,moving:null as string|null,find:'',
  sending:0, sent:null as {id:string;to:string}|null, spoken:'',refused:'',hint:null as {text:string;route:Route}|null,
};
export const routing=()=>cap.sending>0;
const folder=(id?:string)=>id && id!=='later' && records.projects.get(id)?.kind==='folder' && records.projects.get(id)?.open ? id : undefined;
const namedProject=(route?:Route)=>route?.confidence==='clear' && 'project' in route.to ? folder(route.to.project) : undefined;
function where(){
  return cap.dest==='later'?'later':folder(cap.dest) ?? namedProject(cap.hint?.text===cap.draft.trim()?cap.hint.route:undefined) ?? folder(cap.usual) ?? 'later';
}
function switchProject(id:string){
  cap.usual=id;
  void call('host.show',{surface:'workspace',at:'project:'+id}).catch(fail);
}

export type DrawIntent = Pick<typeof cap, 'draft' | 'current' | 'agent' | 'local' | 'weight'> & { boardPin?:string; question?: string; face?: { part: string; brief?: string } };

// “The picture panel”: Draw on the notch opens the pad in the window. Carry
// the sentence and the agent chosen in this Composer, including on first open.
function draw(project: string | undefined, hooks: Hooks) {
  if (hooks.draw) return hooks.draw(project);
  const { draft, current, agent, local, weight } = cap;
  const key = 'tasktap.draw.' + uuid7();
  localStorage.setItem(key, JSON.stringify({project, intent: { draft, current, agent, local, weight }}));
  void call('host.show', { surface:'workspace', at:'draw:'+key }).catch(error => { localStorage.removeItem(key); fail(error); });
}
export async function takeDrawing(key: string): Promise<{project?: string; intent: DrawIntent}> {
  // The host can raise the other web view before WebKit delivers its storage change.
  const stored = localStorage.getItem(key) ?? await new Promise<string>((resolve, reject) => {
    const changed = (event: StorageEvent) => {
      if (event.key !== key || event.newValue === null) return;
      clearTimeout(timer);
      removeEventListener('storage', changed);
      resolve(event.newValue);
    };
    const timer = setTimeout(() => {
      removeEventListener('storage', changed);
      reject(new Error('The drawing draft could not be opened.'));
    }, 10000);
    addEventListener('storage', changed);
  });
  localStorage.removeItem(key);
  return JSON.parse(stored);
}

type Hooks = {
  draw?: (project?: string) => void;
  /** After the folder panel: the notch takes the keyboard back. */
  picked?: () => void;
  /** The sent thought started; the page may put the capture away. */
  started?: () => void;
  /** An agent that cannot run was chosen: the page shows where it is signed in. */
  agents?: () => void;
  /** Voice is not set up yet: the page leads to where it is (Setup's step in the window, Settings from the notch). */
  speech?: () => void;
};

async function addProject(hooks: Hooks): Promise<string | undefined> {
  const moving = cap.moving;
  Object.assign(cap, { choosing: false, moving: null });
  try {
    const chosen = await call('host.pick', { folder: true });
    const added = chosen ? await call('project.add', { id: uuid7(), folder: chosen }) : undefined;
    if (added && moving) await call('thought.update', { id: moving, project_id: added });
    else if (added) cap.dest = added;
  } catch (e) {
    fail(e);
  }
  page.focus = '#capture-input';
  hooks.picked?.();
  redraw();
  return folder(cap.dest);
}

async function send(e:Event,hooks:Hooks,board?:{project:string;details:string},session?:string){
  e.preventDefault();
  const text=cap.draft.trim();
  if(!text) return;
  const {dest,usual,agent,weight,local}=cap;
  const id=uuid7();
  Object.assign(cap,{draft:'',agent:undefined,local:undefined,weight:undefined,dest:undefined,hint:null,refused:'',sending:cap.sending+1});
  invite.next(rollsHere());redraw();
  try{
    if(!core.in) await coreIn;
    const match=session ? undefined : await call('route.hint',{text});
    const named=namedProject(match);
    const to=dest === 'later' ? 'later' : folder(dest) ?? named ?? folder(usual);
    if(!(named && match?.confidence==='clear' && !match.brief)){
      const target = session ? records.sessions.get(session)?.project_id : to;
      const context = board?.project === target ? board : undefined;
      await call('thought.capture',{id,text,...(context?{board_context:context.details}:{}),strokes:[],source:'typed',...(session?{session_id:session}:to && to!=='later'?{project_id:to}:{mode:'note'}),agent,weight,...local});
      if(context)selectBoard(context.project,[]);
      cap.sent={id,to:to??'later'};
    }
    if(named && (!dest || match?.confidence==='clear' && !match.brief)) switchProject(named);
    if(to && to!=='later') hooks.started?.();
  }catch(e){
    if(!cap.draft){Object.assign(cap,{draft:text,dest,agent,weight,local});}else cap.draft=text+'\n'+cap.draft;
    cap.refused=sentence(String(e));
  }finally{cap.sending--;redraw();}
}

let hintTimer = 0;
/** Asks the core where the text typed so far would go, a moment after typing stops. */
function askRoute() {
  clearTimeout(hintTimer);
  // Before the core has answered nothing is asked (the questions would all go at once when it comes); then once.
  if (!core.in) return;
  const text = cap.draft.trim();
  if (!text) {
    cap.hint = null;
    return redraw();
  }
  hintTimer = window.setTimeout(() => {
    void call('route.hint', { text, current: cap.current, ...(cap.usual ? { view: cap.usual } : {}) }).then((route) => {
      cap.hint = { text, route };
      redraw();
    }, () => {});
  }, 150);
}

export function choose(open: boolean) {
  cap.choosing = open;
  if (open) Object.assign(cap, { agents: false, weights: false });
  cap.find = '';
  if (!open) cap.moving = null;
  // The field to find a project has the keyboard; the arrows reach the rows under it.
  page.focus = open ? '#cap-find' : '#capture-input';

  redraw();
}

function pick(dest: string) {
  const moving = cap.moving;
  // The list was opened from a kept thought's line: it starts there, as from Home's For later.
  if (moving) void call('thought.update', { id: moving, ...placeArgs(dest) }).catch(fail);
  else Object.assign(cap, { dest, back: undefined });
  Object.assign(cap, { choosing: false, moving: null });
  page.focus = '#capture-input';
  redraw();
}

/** Opens the list to send a thought kept for later to a folder. */

/** The arrows move from the field through the destinations under it and back; Return in the field takes the first,
 *  the browser's Enter and Space press a row; Escape leaves everything as it was. Left and Right stay the field's. */
function arrows(e: KeyboardEvent) {
  if (e.key === 'Escape') return (e.preventDefault(), e.stopPropagation(), choose(false));
  const list = e.currentTarget as HTMLElement, field = list.querySelector<HTMLInputElement>('#cap-find');
  const items = [...list.querySelectorAll<HTMLElement>('button')];
  if (e.target === field && e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    e.stopPropagation();
    return items[0]?.click();
  }
  const sideways = e.key === 'ArrowRight' || e.key === 'ArrowLeft';
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
  if (!step || (sideways && e.target === field)) return;
  e.preventDefault();
  e.stopPropagation();
  const all = field ? [field, ...items] : items;
  const at = all.indexOf(document.activeElement as HTMLElement);
  all[(at + step + all.length) % all.length]?.focus({ focusVisible: true });
}

/** The open folders, the one a thought last went to first, and the Scratchpad. */
function recent() {
  const last = new Map<string, number>();
  for (const t of records.thoughts.values()) if (t.project_id) last.set(t.project_id, Math.max(last.get(t.project_id) ?? 0, t.updated));
  // The Scratchpad last: a thought goes there only when the person chooses it, so it is there to choose.
  return projects().sort((a, b) => Number(a.kind === 'scratch') - Number(b.kind === 'scratch') || (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0) || a.name.localeCompare(b.name));
}

/** The list the chip opens, in the Composer's row (docs/projects-design.md, the owner's decisions of 2026-11-19 and
 *  2026-11-21): only what is in use, Auto, the open folders, the Scratchpad and For later (place.ts `rows`), under a
 *  field that finds any project Tasktap knows, by its names or the line about it. A project not open appears only as
 *  an answer: to what is typed in the field or, with a thought already written, as the places (three at most) its words
 *  name or describe, first; none when they point at none, and never one only because it was worked on lately. Never a
 *  row of every folder, and nothing "more" to page through: the field reaches the rest. In the notch it is three rows of
 *  each. */
function Places({ w, later, raised, hooks }: { w: ReturnType<typeof where>; later: boolean; raised: boolean; hooks: Hooks }) {
  const typed=cap.find.trim().toLowerCase();
  const list=rows({open:recent().filter(p=>[p.name,...p.aliases].some(n=>n.toLowerCase().includes(typed))),moving:!!cap.moving});
  const on=(to:string)=>to===w;
  return (
    <div key="list" class="cap-row cap-list" role="listbox" aria-label={cap.moving ? 'Send the task to' : 'Where the task goes'} data-keys onKeyDown={arrows}
      // A row pressed keeps the keyboard in the field. A button takes none in WebKit (the Mac's web view): the field lost
      // it, the list closed under the pointer, and the click on "Open another folder…" or a project never landed.
      onMouseDown={(e) => !(e.target as HTMLElement).closest('input') && e.preventDefault()}
      onFocusOut={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && cap.choosing && ((cap.choosing = false), (cap.moving = null), redraw())}>
      <label class="cap-find">
        <I n="search" />
        <input id="cap-find" autocomplete="off" spellcheck={false} aria-label="Find a project" placeholder="Find a project" value={cap.find}
          onInput={(e) => {
            cap.find = e.currentTarget.value;

            redraw();
          }} />
        <Key k="esc" cap />
      </label>
      {/* Nothing found for what is typed: then the list is only Open another folder…, under this line. */}
      {list.map((r) => (r.to === 'add'
        ? <button type="button" onClick={() => void addProject(hooks)}>{icon(r.mark)}<span>{r.name}</span></button>
        : <button type="button" role="option" aria-selected={on(r.to)} data-to={r.to} onClick={() => pick(r.to)}>{icon(r.mark)}<span>{r.name}</span>{r.dim.map((d) => <em>{d}</em>)}</button>))}
    </div>
  );
}
/** A row's or the chip's icon (place.ts), For later's being its mark. */
const icon = (m: Icon) => (m === 'later' ? <Mark s="later" label="" /> : <I n={m} />);

// ——— Voice ———

// A new thought when it is spoken into an empty Composer: captured as typing and Return would have, so it names its
// place the same way. Anything else is words for the field: one that holds text, a reply, a thought taken back.
setAim((field):DictationTarget=>{
  if(field?.id!=='capture-input'||field.value.trim()) return {kind:'text'};
  const id=uuid7(),{agent,weight,local,dest,usual}=cap;
  const board_context = field.dataset.boardContext;
  cap.spoken=id;
  return {kind:'thought',id,text:'',strokes:[],source:'voice',agent,weight,...local,...(board_context?{board_context}:{}),
    ...(dest==='later'?{mode:'note'}:folder(dest)?{project_id:dest}:{view:folder(usual)})};
});
export function followSpeech(){
  const d=mine();
  if(d?.phase==='heard' && d.target.kind==='thought' && cap.spoken){
    const text=d.text;
    cap.spoken='';
    void call('route.hint',{text}).then(r=>{const p=namedProject(r);if(p)switchProject(p)},fail);
    cancel();return;
  }
  follow();
  const t=cap.spoken && records.thoughts.get(cap.spoken);
  if(t){
    cap.sent={id:t.id,to:t.project_id??'later'};
    if(t.project_id && t.project_id!==cap.usual) switchProject(t.project_id);
    Object.assign(cap,{spoken:'',dest:undefined,agent:undefined,local:undefined,weight:undefined});
  }
}
const here=()=>!talk.field || talk.field.id==='capture-input';
/** What a dictation is doing, in a word. */
const hears = (d: Dictation | undefined) => (d?.phase === 'transcribing' ? 'Writing it down…' : d ? 'Listening' : 'Opening the microphone…');

/** The row while the person speaks and while their words are written down: the mark as loud as the voice, how long it
 *  has run once that matters, what letting go does, the key that ends a new thought as words to edit first (E), the
 *  way out, and the key that ends a recording a click keeps on. */
function Hearing({ d, raised, said }: { d: Dictation | undefined; raised: boolean; said: boolean }) {
  const writing = d?.phase === 'transcribing';
  useEffect(() => {
    if (writing) return undefined;
    const timer = setInterval(redraw, 1000);
    return () => clearInterval(timer);
  }, [writing]);
  const time = d && !writing ? clock((Date.now() - madeAt(d.id)) / 1000, 300) : '';
  return (
    <div class="cap-row hear" role="status" data-phase={d?.phase ?? 'opening'}>
      {writing ? <Mark s="working" label="" /> : raised && <Level l={(d?.level ?? 0) / 100} />}
      {!said && <b>{hears(d)}</b>}
      {time && <time>{time}</time>}
      {/* What is written down while the person speaks on (speech on this Mac): the last of it. */}
      {!writing && d?.text && <span class="hear-t">{d.text.slice(-90)}</span>}
      <span class="hear-x">{!writing && !talk.latched && d && (talk.kind === 'thought' ? 'Let go to send' : 'Let go to add it')}</span>
      {!writing && d && talk.kind === 'thought' && <button type="button" class="act" onClick={() => end(true)}><Key k="E" cap /><span>Edit first</span></button>}
      <button type="button" class="act" onClick={cancel}><Key k="esc" cap /><span>Cancel</span></button>
      {!writing && talk.latched && <button type="button" class={`key${raised ? ' lg' : ''}`} onClick={() => end()}><I n="ret" /><span>Done</span></button>}
    </div>
  );
}

/** A dictation that failed: the core's sentence as it is, what was heard so it can be used, and the way out. */
function Failed({ d }: { d: Dictation }) {
  const dismiss = () => (d.id === talk.id ? cancel() : void call('dictation.cancel', { id: d.id }).catch(fail));
  return (
    <section class="way failed" role="alert" data-dictation={d.id}>
      <p class="way-h"><Mark s="failed" label="" /><b>{d.error ?? 'The recording could not be transcribed.'}</b>
        {d.text && <button type="button" class="btn" onClick={() => (place(d.text), dismiss())}>Use these words</button>}
        <button type="button" class="act" onClick={dismiss}><Key k="esc" cap /><span>Dismiss</span></button>
      </p>
      {d.text && <p class="way-w"><span>Heard</span>{d.text}</p>}
    </section>
  );
}

/** `line`: the one line the empty field shows where the Composer is a project's (it does not roll there). */
export function Capture({ raised = false, asks = false, weights = false, line, part, project, ...hooks }: Hooks & { raised?: boolean; asks?: boolean; weights?: boolean; line?: string; part?: string; project?: string }) {
  // The Composer that owns the microphone opens its voice settings.
  useEffect(() => {
    if (talk.said === 'service' && hooks.speech) {
      talk.said = '';
      hooks.speech();
    }
  });
  const w=where(),later=w==='later',session=undefined;
  const [removed, remove] = useState(false);
  const board = project === w && !later ? selectionBrief(planFor(w).page, part ? (removed ? [] : [part]) : undefined) : undefined;
  const context=board?{project:w,details:board.details}:undefined;
  const chip={name:later?'For later':projectName(w),mark:(later?'later':'folder') as Icon};
  const has=!!cap.draft.trim(),busy=!has&&cap.sending>0;
  const d=mine(),service=voiced(),hearing=here()&&(talk.asking||d?.phase==='recording'||d?.phase==='transcribing'),said=hearing&&!raised&&!cap.draft;
  const related = useSessionHint(w, cap.draft);
  const does=core.in&&later?'Save for later':'Start';
  // The field is as high as its words, a line at a time. It is measured when they change, typed or put there, or its
  // width or the text size does (set on the page's root once the core has said it, or the person changed it), and on
  // no other render: a measure makes the page lay itself out there and then.
  const area = useRef<HTMLTextAreaElement>(null), fitted = useRef({ text: '', width: -1, size: '' });
  const fit = (width = fitted.current.width) => {
    const el = area.current!, size = document.documentElement.dataset.text ?? '';
    if (el.value === fitted.current.text && width === fitted.current.width && size === fitted.current.size) return;
    fitted.current = { text: el.value, width, size };
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(() => fit());

  // “The workspace”: keep the project, agent and action on one line. Hide
  // secondary hints before shortening names when the Composer gets narrow.
  const foot = useRef<HTMLDivElement>(null), runs = chosen(session).a?.id, weighed = weights && weighs(session) ? cap.weight ?? 'standard' : '';
  useLayoutEffect(() => {
    const row = foot.current;
    if (!row) return undefined;
    const room = () => {
      const place = row.querySelector<HTMLElement>('#dest-chip b'), reason = row.querySelector<HTMLElement>('#dest-chip span'), who = row.querySelector<HTMLElement>('.cap-agent .nm');
      if (!place) return;
      const cut = (el: HTMLElement | null) => !!el && el.scrollWidth > el.clientWidth + 0.5;
      const over = () => row.scrollWidth > row.clientWidth + 0.5;
      row.removeAttribute('data-short');
      row.removeAttribute('data-bare');
      row.removeAttribute('data-tight');
      // Drop the secondary chip text as a unit when it would be clipped.
      if (!cut(reason) && !cut(place) && !over()) return;
      row.setAttribute('data-bare', '');
      // Then the key hints, the microphone's and the agent control's, where a name is still cut without them.
      if (cut(place) || cut(who) || over()) row.setAttribute('data-short', '');
      // Then the place on the key (the review's N5): the key says only what Return does, and the chip has the room.
      if (row.querySelector('.key .k-in') && (cut(place) || over())) row.setAttribute('data-tight', '');
    };
    room();
    // The chips can resize their own row. Measure on the next frame so WebKit
    // can finish delivering the current resize before the labels change.
    let frame = 0;
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(room);
    });
    watch.observe(row);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [chip.name, does, busy, hearing, cap.choosing, cap.agents, cap.weights, runs, weighed]);
  // The line rolls while this field may (lines.ts `rolls`): told on every render, as the field gains or loses the
  // keyboard, as the window does, and as Reduce Motion changes; the field gone, its roll goes with it.
  const sync = () => invite.run(rollsHere(area.current), area.current);
  useLayoutEffect(sync);
  useLayoutEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)'), field = area.current;
    addEventListener('focus', sync);
    addEventListener('blur', sync);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    return () => {
      removeEventListener('focus', sync);
      removeEventListener('blur', sync);
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      composing = false;
      invite.stop(field);
    };
  }, []);
  useLayoutEffect(() => {
    let frame = 0;
    const watch = new ResizeObserver(([e]) => {
      const width = e!.contentRect.width;
      if (width === fitted.current.width) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fit(width));
    });
    watch.observe(area.current!);
    const sized = new MutationObserver(() => fit());
    sized.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text'] });
    return () => (watch.disconnect(), sized.disconnect(), cancelAnimationFrame(frame));
  }, []);
  return (
    <form class={`capture${raised ? ' raised' : ''}${cap.draft ? ' has' : ''}`} aria-busy={cap.sending > 0} data-keys
      onSubmit={(e) => void send(e,hooks,context)}
      onKeyDown={(e) => {
        if (hit(AGENT_KEY, e) && !chosen(session).fixed && !hearing) {
          // Who runs it, from anywhere in the Composer (the agent control's key).
          e.preventDefault();
          openAgents(!cap.agents);
        } else if (weights && hit(WEIGHT_KEY, e) && weighs(session) && !hearing) {
          // How heavy it is, from anywhere in the Composer (the weight control's key).
          e.preventDefault();
          openWeights(!cap.weights);
        }
      }}>

      <div class="cap" onPointerDown={(e) => e.target === e.currentTarget && (e.preventDefault(), focus('#capture-input'))}>
        {!raised && (hearing && d?.phase === 'recording' ? <Level size={28} l={d.level / 100} /> : <Brand size={28} live={cap.sending > 0} />)}
        <textarea id="capture-input" data-refused={!!cap.refused} aria-invalid={!!cap.refused} aria-describedby={cap.refused ? "capture-refused" : undefined} ref={area} rows={1} autocomplete="off" spellcheck={false} aria-label="New task" data-board-context={context?.details} placeholder={said ? hears(d) : line ?? invite.line} data-lines={said || line ? undefined : ''}
          value={cap.draft}
          onFocus={sync} onBlur={sync}
          onCompositionStart={() => ((composing = true), sync())} onCompositionEnd={() => ((composing = false), sync())}
          onInput={(e) => {
            const first = !cap.draft.trim();
            cap.draft = e.currentTarget.value;
            // The first letter: the line is gone at once, never left half rolled.
            if (cap.draft) invite.run(false, e.currentTarget);
            if (!cap.draft.trim()) cap.refused = '';
            fit();

            askRoute();
            // The first of a thought: the key says at once what Return now does.
            if (first) redraw();
          }}
          onKeyDown={(e) => {
            // Return sends, once however long it is held, and Shift-Return starts a new line; or, as the person set it
            // (`return_sends`), Return starts a new line and Command-Return sends (Control-Return off the Mac).
            const sends = e.key === 'Enter' && !e.isComposing && (pref('return_sends') ? !e.shiftKey : e.metaKey || e.ctrlKey);
            if (sends) e.repeat ? e.preventDefault() : void send(e, hooks, context);
            else if (hit('⌘K', e)) {
              // The list, from the field: where it goes, chosen without the pointer.
              e.preventDefault();
              choose(true);
            }
          }} />
        {cap.choosing ? (
          // The choice has the field's row to itself, so it covers nothing the person is reading. Return then picks, so
          // the key that sends is away until one is picked. An element of its own (`key`), never the chip's: the chip
          // had the keyboard, and losing it as the list took the chip's place would close the list again where the
          // engine says so (Chromium, so Windows). The list takes the keyboard; Escape and a choice give it back to the
          // field. Opened from a kept thought's line, it sends that one.
          <Places w={w} later={later} raised={raised} hooks={hooks} />
        ) : cap.agents ? <AgentList signIn={hooks.agents} /> : cap.weights && weighed ? <WeightList session={session} /> : hearing ? <Hearing d={d} raised={raised} said={said} /> : (
          // The foot: where it goes, who runs it, the microphone, and the key that says what Return does, in that order.
          <div key="foot" class="cap-row" ref={foot}>
            {board && <button type="button" class="btn board-task-chip" title="Remove board selection from task"
              onClick={() => part ? remove(true) : selectBoard(w, [])}>{board.label} <span aria-hidden="true">×</span></button>}
            <button type="button" class="cap-to" id="dest-chip" aria-haspopup="listbox" aria-expanded={false} data-starting={!core.in || undefined}
              title="Choose a project" onClick={() => choose(true)}
              onKeyDown={(e) => (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.preventDefault(), e.stopPropagation(), choose(true))}>
              {icon(chip.mark)}<b>{chip.name}</b>
              <I n="chev" />
            </button>
            <AgentControl session={session} />
            {weights && <WeightControl session={session} />}
            {!line && (!core.in || serves('picture.pad')) && <button type="button" class="cap-draw" data-starting={!core.in || undefined} disabled={!core.in} title="Draw" onClick={() => draw(folder(w), hooks)}>Draw</button>}
            <button type="button" class="mic" data-off={(core.in && !service) || undefined} aria-label="Talk"
              title={!core.in ? undefined : service ? `Hold to talk, or hold ${keyName(talkKey())}. A click keeps it on until the next` : 'Voice needs setting up first'}
              onPointerDown={(e) => control.down(e, area.current)} onClick={(e) => control.key(e, area.current)}>
              <span><I n="mic" /></span><Key k={keyName(talkKey())} />
            </button>
            {/* The dashboard and project line reveal their key when a thought is ready. */}
            <button type="submit" class={`key${raised ? ' lg' : ''}`} disabled={!has} data-empty={!has && !busy || undefined} aria-busy={busy || undefined}>
              {busy ? <Loading local label="Sending task" /> : <i class="key-ret">{!pref('return_sends') && spell('⌘↩').replace('↩', '')}<I n="ret" /></i>}
              <span class="capture-action">{does}</span>
            </button>
          </div>
        )}
      </div>
      {related && <button class="btn" type="button" onClick={e=>void send(e,hooks,context,related.id)}>Send to {related.name ?? sessionName(related.id)}</button>}
      {talk.said && (talk.said !== 'service' || !hooks.speech) &&
        <Failure>{talk.said === 'service' ? needs() : talk.said}</Failure>}
      {cap.refused && <Refused id="capture-refused">{cap.refused}</Refused>}
      {d?.phase==='failed' && <Failed d={d}/>}
        </form>
  );
}
