import { usePicker } from './picker.ts';
import { dropReference, referenceOver } from './workspace/board-drag.ts';
import { Failed as Failure, Loading, Refused } from './signs/index.tsx';
import { selectBoard, selection, selectionBrief } from './workspace/board-selection.ts';
import { entryOf } from './workspace/beside.ts';
import { planFor } from './workspace/plan-reader.ts';
import { useSessionHint } from './session-hint.ts';
import type { Dictation, DictationTarget, Route, Weight } from '../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useState, useRef } from 'preact/hooks';
import { uuid7 } from './client.ts';
import { hit, keyName, spell } from './keys.ts';
import { type Icon, rows } from './place.ts';
import { talkKey } from './page.ts';

import { AGENT_KEY, AgentControl, AgentList, chosen, open as openAgents } from './rings.tsx';
import { WEIGHT_KEY, WeightList, open as openWeights, shows as weighs } from './weights.tsx';
import { cancel, control, end, follow, mine, needs, place, recoverVoice, setAim, talk, voiced, voiceRecovery } from './speech/record.ts';
import { I, Key, Level, Mark, madeAt } from './ui.tsx';
import { agentName, call, core, coreIn, fail, openQuestions, page, placeArgs, pref, projectName, projects, serves, records, redraw, sessionName } from './page.ts';
import { clock } from './way.ts';
import { Shimmer } from './craft/index.tsx';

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

export type DrawIntent = Pick<typeof cap, 'draft' | 'current' | 'agent' | 'local' | 'weight'> & { challengePoint?:string; boardPin?:string; question?: string; face?: { part: string; brief?: string } };

// “The picture panel”: Draw on the workspace opens the pad in the window. Carry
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
  /** After the folder panel: the workspace takes the keyboard back. */
  picked?: () => void;
  /** The sent thought started; the page may put the capture away. */
  started?: () => void;
  /** An agent that cannot run was chosen: the page shows where it is signed in. */
  agents?: (row:HTMLButtonElement) => void;
  /** Voice is not set up yet: the page leads to where it is (Setup's step in the window, Settings from the workspace). */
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

async function send(e:Event,hooks:Hooks,board?:{project:string;details:string;place?:string},session?:string,about?:{project:string;keys:string[]}){
  e.preventDefault();
  const text=cap.draft.trim();
  if(!text) return;
  const {dest,usual,agent,weight,local}=cap;
  const id=uuid7();
  Object.assign(cap,{draft:'',agent:undefined,local:undefined,weight:undefined,dest:undefined,hint:null,refused:'',sending:cap.sending+1});
  redraw();
  try{
    if(!core.in) await coreIn;
    const match=session ? undefined : await call('route.hint',{text});
    const named=namedProject(match);
    const to=dest === 'later' ? 'later' : folder(dest) ?? named ?? folder(usual);
    if(dest || !(named && match?.confidence==='clear' && !match.brief)){
      const target = session ? records.sessions.get(session)?.project_id : to;
      const context = board?.project === target ? board : undefined;
      await call('thought.capture', {
        id, text, strokes:[], source:'typed', agent, weight, ...local,
        board_context:context?.details, work_at:context?.place ? {at:context.place,word:'reading'} : undefined,
        ...(about?.keys.length ? {about:about.keys} : {}),
        ...(session ? {session_id:session} : to && to!=='later' ? {project_id:to} : {mode:'note'}),
      });
      if(context)selectBoard(context.project,[]);
      if(about && selection(about.project).length)selectBoard(about.project,[]);
      cap.sent={id,to:to??'later'};
    }
    if (to && to !== 'later' && !session) switchProject(to);
    if(to && to!=='later') hooks.started?.();
  }catch(e){
    if(!cap.draft){Object.assign(cap,{draft:text,dest,agent,weight,local});}else cap.draft=text+'\n'+cap.draft;
    cap.refused = e instanceof Error && e.message ? e.message : typeof e === 'string' && e ? e : 'Tasktap could not send the task.';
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

let destinationOpener: HTMLElement | null = null;
export function choose(open: boolean, source?:HTMLElement) {
  if (open) destinationOpener = source ?? document.activeElement as HTMLElement;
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
  // The list was opened from a kept thought's line: it starts there, as from For later.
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

/** “Routing”. Search the open projects; the anchored list also offers a folder and For later. */
function Places({ w, hooks }: { w: ReturnType<typeof where>; hooks: Hooks }) {
  const typed=cap.find.trim().toLowerCase();
  const list=rows({open:recent().filter(p=>[p.name,...p.aliases].some(n=>n.toLowerCase().includes(typed))),moving:!!cap.moving});
  const on=(to:string)=>to===w;
  const panel = usePicker(menu => menu.closest('.cap')?.querySelector('#dest-chip') ?? menu.closest('.cap')?.querySelector('textarea') ?? null, cancel => {
    choose(false);
    page.focus = cancel && destinationOpener?.isConnected ? destinationOpener : '';
  });
  return (
    <div key="list" ref={panel} popover="manual" data-picker class="cap-list places-list" role="listbox" aria-label="Choose destination" data-keys onKeyDown={arrows}
      onMouseDown={e => !(e.target as HTMLElement).closest('input') && e.preventDefault()}>
      <label class="cap-find">
        <I n="search" />
        <input id="cap-find" autocomplete="off" spellcheck={false} aria-label="Find a project" placeholder="Project" value={cap.find}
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
  const { boardContext, workAt } = field.dataset;
  cap.spoken=id;
  return {kind:'thought',id,text:'',strokes:[],source:'voice',agent,weight,...local,
    board_context:boardContext,work_at:workAt ? {at:workAt,word:'reading'} : undefined,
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
const hears = (d: Dictation | undefined) => (d?.phase === 'transcribing' ? 'Transcribing…' : d ? 'Listening' : 'Opening the microphone…');
const sizesField = globalThis.CSS?.supports('field-sizing', 'content');

/** The row while the person speaks and while their words are written down: the mark as loud as the voice, how long it
 *  has run once that matters, what letting go does, the key that ends a new thought as words to edit first (E), the
 *  way out, and the key that ends a recording a click keeps on. In the task field beside the plan (`raised`, “Craft”):
 *  “Listening” shimmering where the words will stand, and at the row's end the level as five bars as loud as the
 *  voice, the microphone in the accent and its key. */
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
      {writing && <Mark s="working" label="" />}
      {!said && <b>{raised && !writing ? <Shimmer>{hears(d)}</Shimmer> : hears(d)}</b>}
      {time && <time>{time}</time>}
      {/* What is written down while the person speaks on (speech on this Mac): the last of it. */}
      {!writing && d?.text && <span class="hear-t">{d.text.slice(-90)}</span>}
      <span class="hear-x">{!writing && !talk.latched && d && (talk.kind === 'thought' ? 'Release to send task' : 'Release to insert words')}</span>
      {!writing && d && talk.kind === 'thought' && <button type="button" class="act" onClick={() => end(true)}><Key k="E" cap /><span>Edit first</span></button>}
      <button type="button" class="act" onClick={cancel}><Key k="esc" cap /><span>Cancel</span></button>
      {raised && !writing && <span class="hear-level" aria-hidden="true">{[.45, .8, 1, .7, .4].map((w, i) => <i key={i} style={{ '--l': String(Math.min(1, ((d?.level ?? 0) / 100) * w * 1.6)) }} />)}</span>}
      {raised && !writing && <span class="hear-mic" aria-hidden="true"><I n="mic" /><Key k={keyName(talkKey())} /></span>}
      {!writing && talk.latched && <button type="button" class={`key${raised ? ' lg' : ''}`} onClick={() => end()}><I n="ret" /><span>Done</span></button>}
    </div>
  );
}

/** A dictation that failed: the core's sentence as it is, what was heard so it can be used, and the way out. */
function Failed({ d }: { d: Dictation }) {
  const dismiss = () => (d.id === talk.id ? cancel() : void call('dictation.cancel', { id: d.id }).catch(fail));
  return (
    <section class="way failed" data-dictation={d.id}>
      <Failure class="way-h"><b>{d.error ?? 'The recording could not be transcribed.'}</b>
        {d.text && <button type="button" class="btn" onClick={() => (place(d.text), dismiss())}>Use these words</button>}
        <button type="button" class="act" onClick={dismiss}><Key k="esc" cap /><span>Dismiss</span></button>
      </Failure>
      {d.text && <p class="way-w"><span>Heard</span>{d.text}</p>}
    </section>
  );
}

/** `line`: the one line the empty field shows where the Composer is a project's (it does not roll there). */
/** `beside`: the field addresses the session of the terminal that Project stands paired with (workspace/model.ts
 *  besideOf): its who-place names the agent and the terminal's `title`, and the words go to that terminal about the
 *  entries `about` names, one chip each, without the board's selection brief. */
export function Capture({ raised = false, asks = false, weights = false, line, part, project, session, beside, visibleProject = project, shortcut, ...hooks }: Hooks & { raised?: boolean; asks?: boolean; weights?: boolean; line?: string; session?: string; beside?: { title: string; about: string[] }; part?: string; project?: string; visibleProject?: string; shortcut?: string }) {
  // The Composer that owns the microphone opens its voice settings.
  useEffect(() => {
    if (talk.said === 'service' && hooks.speech) {
      talk.said = '';
      hooks.speech();
    }
  });
  const w=session ? records.sessions.get(session)?.project_id ?? where() : where(),later=w==='later';
  const [removed, remove] = useState(false);
  const paired = !!beside && !!session && records.sessions.has(session);
  // A chip taken out of the field: a selected entry leaves the selection; the part the field stands in, this field.
  const aboutKeys = beside?.about.join('\n') ?? '', [dropped, drop] = useState({ of: '', keys: [] as string[] });
  const about = paired ? beside!.about.filter((k) => dropped.of !== aboutKeys || !dropped.keys.includes(k)) : [];
  const unpick = (key: string) => {
    const picked = selection(w);
    if (picked.includes(key)) selectBoard(w, picked.filter((k) => k !== key));
    else drop({ of: aboutKeys, keys: [...(dropped.of === aboutKeys ? dropped.keys : []), key] });
  };
  const who = paired ? agentName(records.sessions.get(session!)?.agent) : '';
  // While the session waits for an answer to its own question, the field keeps the words and sends nothing.
  const waits = paired && openQuestions().some((q) => q.session_id === session && q.source === 'agent');
  const board = !paired && project === w && !later ? selectionBrief(planFor(w).page, part ? (removed ? [] : [part]) : undefined) : undefined;
  const context=board?{project:w,details:board.details,place:board.place}:undefined;
  const chip={name:later?'For later':projectName(w),mark:(later?'later':'folder') as Icon};
  const has=!!cap.draft.trim(),busy=!has&&cap.sending>0;
  const d=mine(),service=voiced(),hearing=here()&&(talk.asking||d?.phase==='recording'||d?.phase==='transcribing'),said=hearing&&!raised&&!cap.draft;
  const related = useSessionHint(w, session ? '' : cap.draft);
  const does = cap.refused ? 'Send again' : paired ? 'Send to its terminal' : session ? 'Send' : core.in && later ? 'Save for later' : 'Start';
  const topic = paired ? { project: w, keys: about } : undefined;
  // Let layout wrap the draft and size its field in one pass. Older webviews need a measured height.
  const area = useRef<HTMLTextAreaElement>(null), fitted = useRef({ text: '', width: -1, size: '' });
  const fit = (width = fitted.current.width) => {
    if (sizesField) return;
    const el = area.current!, size = document.documentElement.dataset.text ?? '';
    if (el.value === fitted.current.text && width === fitted.current.width && size === fitted.current.size) return;
    fitted.current = { text: el.value, width, size };
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(() => fit());

  useLayoutEffect(() => {
    if (sizesField) return;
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
    <form class={`capture${raised ? ' raised' : ''}${cap.draft ? ' has' : ''}`} aria-busy={cap.sending > 0} data-keys data-beside={paired || undefined} data-waits={waits || undefined}
      onDragOver={referenceOver}
      onDrop={e => dropReference(e, (text, source) => {
        // A dragged reference already names the selected thing in the brief.
        // Clearing the last canvas selection would otherwise add its part back as implicit context.
        remove(true);
        selectBoard(source, []);
        if (!project && records.projects.has(source)) cap.dest = source;
        const field = area.current!;
        field.focus();
        const before = field.value.slice(0, field.selectionStart);
        const after = field.value.slice(field.selectionEnd);
        const insertion = (before && !/\s$/.test(before) ? ' ' : '') + text + (after && !/^\s/.test(after) ? ' ' : '');
        if (!document.execCommand('insertText', false, insertion)) {
          field.setRangeText(insertion, field.selectionStart, field.selectionEnd, 'end');
          field.dispatchEvent(new Event('input', {bubbles:true}));
        }
      })}
      onSubmit={(e) => waits ? e.preventDefault() : void send(e,hooks,context,session,topic)}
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

      {/* Section 4 of the owner's first try: the Composer is one field. A press anywhere in it that is not on one of
          its keys puts the caret in the field. */}
      <div class="cap" onPointerDown={(e) => {
        const at = e.target as Element;
        if (at.closest('button,a,input,textarea,[role=listbox],[popover],.cap-list,label')) return;
        e.preventDefault();
        (e.currentTarget.querySelector<HTMLTextAreaElement>('textarea') ?? undefined)?.focus();
      }}>
        {(!hearing || raised) && <AgentControl session={session} title={paired ? beside!.title : undefined} />}
        {!raised && hearing && d?.phase === 'recording' && <Level size={28} l={d.level / 100} />}
        <textarea id="capture-input" data-refused={!!cap.refused} aria-invalid={!!cap.refused} aria-describedby={cap.refused ? "capture-refused" : undefined} ref={area} rows={1} autocomplete="off" spellcheck={false} aria-label="New task" data-board-context={context?.details} data-work-at={context?.place} placeholder={said ? hears(d) : hearing && raised ? '' : line ?? 'Task'}
          value={cap.draft}
          onInput={(e) => {
            const first = !cap.draft.trim();
            cap.draft = e.currentTarget.value;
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
            if (sends) e.repeat || waits ? e.preventDefault() : void send(e, hooks, context, session, topic);
            else if (!session && hit('⌘K', e)) {
              // The list, from the field: where it goes, chosen without the pointer.
              e.preventDefault();
              choose(true);
            }
          }} />
        {cap.agents && <AgentList signIn={hooks.agents} weights={weights} />}
        {cap.choosing && <Places w={w} hooks={hooks} />}
        {!cap.agents && cap.weights && weights && weighs(session) && <WeightList session={session} />}
        {hearing ? <Hearing d={d} raised={raised} said={said} /> : (
          // Foundry changes 13–14 keep the selected place beside the task and leave its full name on the chip.
          <div key="foot" class="cap-row task-actions">
            {board && <button type="button" class="btn board-task-chip" title={'Takes ' + board.label + ' out of my message'} aria-label={'Take ' + board.label + ' out of my message'}
              onClick={() => part ? remove(true) : selectBoard(w, [])}><span class="selection-name">{board.label}</span> <span aria-hidden="true">×</span></button>}
            {about.length > 0 && <span class="about-chips">{about.map((key) => {
              const name = entryOf(planFor(w).page, key).name;
              return <button type="button" class="btn about-chip" key={key} data-about={key} title={'Takes ' + name + ' out of my message'} aria-label={'Take ' + name + ' out of my message'}
                onClick={() => unpick(key)}><span class="about-name">{name}</span><span aria-hidden="true">×</span></button>;
            })}</span>}
            {!session && (later || w !== visibleProject) && <button type="button" class="cap-to" id="dest-chip" aria-haspopup="listbox" aria-expanded={cap.choosing} data-starting={!core.in || undefined}
              aria-label={`Choose destination, ${chip.name}`} title="Choose destination" onClick={e => choose(!cap.choosing,e.currentTarget)}
              onKeyDown={(e) => (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.preventDefault(), e.stopPropagation(), choose(true,e.currentTarget))}>
              {icon(chip.mark)}<b>{chip.name}</b>
              <I n="chev" />
            </button>}
            {!line && (!core.in || serves('picture.pad')) && <button type="button" class="cap-draw" data-starting={!core.in || undefined} disabled={!core.in} title="Draw" onClick={() => draw(folder(w), hooks)}>Draw</button>}
            {shortcut && !has && <kbd class="cap-shortcut" title={'Type a task (' + shortcut + ')'}>{shortcut}</kbd>}
            <button type="button" class="mic" disabled={!core.in} data-off={(core.in && !service) || undefined} aria-label="Talk"
              title={!core.in ? undefined : service ? 'Hold to record, or click to start and stop recording' : 'Voice needs setting up first'}
              onPointerDown={(e) => control.down(e, area.current)} onClick={(e) => control.key(e, area.current)}>
              <span><I n="mic" /></span><Key k={keyName(talkKey())} />
            </button>
            {/* The dashboard and project line reveal their key when a thought is ready. */}
            {waits ? <p class="cap-waits" role="status">{who} waits for an answer in its terminal.</p> :
            <button type="submit" class={`key${raised ? ' lg' : ''}`} disabled={!has} data-empty={!has && !busy || undefined} aria-busy={busy || undefined}>
              <span class="capture-key-face">{busy ? <Loading local label="Sending task" /> : <i class="key-ret">{!pref('return_sends') && spell('⌘↩').replace('↩', '')}<I n="ret" /></i>}
              <span class="capture-action">{does}</span></span>
            </button>}
          </div>
        )}
      </div>
      {related && <button class="btn" type="button" onClick={e=>void send(e,hooks,context,related.id)}>Send to {related.name ?? sessionName(related.id)}</button>}
      {talk.said && (talk.said !== 'service' || !hooks.speech) &&
        <Failure>{talk.said === 'service' ? needs() : talk.said}{voiceRecovery() && <button type="button" class="btn" onClick={() => recoverVoice(area.current)}>{voiceRecovery()}</button>}</Failure>}
      {cap.refused && <Refused id="capture-refused">{cap.refused}</Refused>}
      {d?.phase==='failed' && <Failed d={d}/>}
        </form>
  );
}
