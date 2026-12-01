// “Realignment”, rule 6 and decision 5: a challenge is one agent testing another agent's plan. The page shows it as a
// conversation at the part: each point by the challenger with its mark, and under it the answer by whoever settled
// it, with that writer's mark. Open points belong to the agent that drew the part; nothing is owed by the person and
// nothing is amber. The person may start a challenge with the tool, step in on any point, or add a point of their own.
// The watched plan carries points back to the open part even when another window or an agent started the run.
import { DeliveryRings } from './delivery.tsx';
import {LiveMarks} from './live-work.tsx';
import { useEffect, useState } from 'preact/hooks';
import type { ChallengePoint, ChallengeView, PlanAuthor, PlanElement, PlanPage, SeenWrite, PointAction } from '../../../core/proto/protocol.ts';
import { agentName, call, records, serves } from '../page.ts';
import { Drawing } from '../drawings/index.tsx';
import { Failed, Working, Loading } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { cap } from '../capture.tsx';
import { focusSession, openPad } from './model.ts';
import { changeChallenge } from './plan-reader.ts';
import { Section } from './part-sections.tsx';
import { AuthorMark, authorName } from './authored.tsx';
import { EntryDetail } from './board-pin.tsx';
import './challenges.css';

// The agent cannot predict how many points it will find. Show its actual elapsed time when the wait becomes long,
// keep Stop within reach, and lead to the run's own terminal, which opened beside the person's pane.
function RunProgress({started,label,typical,stop,session}:{started:number;label:string;typical?:number;stop:()=>void;session?:string|null}) {
  const seconds = () => Math.max(0,Math.floor((Date.now()-started)/1000));
  const [elapsed,setElapsed] = useState(seconds);
  useEffect(()=>{
    const clock = setInterval(()=>setElapsed(seconds()),1000);
    return ()=>clearInterval(clock);
  },[started]);
  return <div class="challenge-run" role="status">{label}
    {elapsed >= 10 ? <><progress aria-label={label} max={typical} value={typical && elapsed<typical ? elapsed : undefined}/><time>{typical && elapsed<typical ? 'About '+(typical-elapsed)+' s left' : elapsed+' s elapsed'}</time></> : <Loading local label={label}/>}
    {session && <button class="btn" onClick={()=>focusSession(session)}>Show terminal</button>}
    <button class="btn danger" onClick={stop}>Stop</button>
  </div>;
}

const kinds = { gap:'Gap', assumption:'Assumption', contradiction:'Contradiction', unclear:'Unclear' };
function resolution(point: ChallengePoint) {
  const value = point.resolution;
  switch (value.state) {
    case 'open': return '';
    case 'answered': return value.words;
    case 'aside': return 'Set aside: ' + value.reason;
    case 'tried': return (value.holds ? 'Holds: ' : 'Does not hold: ') + value.finding;
  }
}
/** A settled point's state, for the row's trailing place; an open point has none. */
function settledState(point: ChallengePoint) {
  const value = point.resolution;
  switch (value.state) {
    case 'open': return '';
    case 'answered': return 'Answered';
    case 'aside': return 'Set aside';
    case 'tried': return value.holds ? 'Holds' : 'Does not hold';
  }
}
/** What the settler said: the answer, the reason for setting the point aside or the trial's finding. */
function settledWords(point: ChallengePoint) {
  const value = point.resolution;
  return value.state === 'answered' ? value.words : value.state === 'aside' ? value.reason : value.state === 'tried' ? value.finding : '';
}
function resolutionWords(value?: ChallengePoint['resolution']) {
  return value?.state === 'answered' ? value.words : value?.state === 'aside' ? value.reason : '';
}
/** A writer in the conversation: the agent's product mark and name, the helper by its word, the person as You. */
function Who({ author, fresh }: { author?: PlanAuthor | null; fresh?: boolean }) {
  if (!author) return null;
  return <span class="thread-who" title={authorName(author)}>
    <AuthorMark author={author} fresh={fresh}/>
  </span>;
}
export function Challenges({page,part,requested,addPoint,select,newWrite}: {page:PlanPage;part:PlanElement;requested:boolean;newWrite?:(key:string)=>SeenWrite|undefined;addPoint?:()=>void;select?:(key:string)=>void}) {
  const [expandedSection, expandSection] = useState(false);
  const [view, show] = useState<ChallengeView>();
  const [error, say] = useState('');
  const [busy, wait] = useState(false);
  const [refresh, again] = useState(0);
  const [editing, edit] = useState('');
  const [aside, setAside] = useState(false);
  const [words, type] = useState('');
  const [compared, compare] = useState(false);
  const [observed, observe] = useState<ChallengePoint['resolution']>();
  const points = (page.challenges ?? []).filter(p => p.part === part.key);
  const run = view?.running ? records.thoughts.get(view.running) : undefined;
  useEffect(() => {
    if (!serves('challenge.read') || !part.key) return;
    let here = true;
    void call('challenge.read', {project_id:page.project_id,part:part.key}).then(v => {if(here) show(v);}, e => {if(here) say(e.message);});
    return () => {here=false;};
  }, [page.project_id, part.key, page.rev, page.record_version, run?.status, refresh, requested]);
  const active = run && run.live && run.status !== 'done' && run.status !== 'failed';
  const act = async (action: PointAction) => {
    if (busy) return;
    wait(true); say('');
    try {
      await changeChallenge(page.project_id, action);
      edit(''); select?.(''); type(''); observe(undefined); again(n=>n+1);
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally {wait(false);}
  };
  const revise = (point:ChallengePoint, next:ChallengePoint['resolution']) => {
    if (observed) void act({do:'revise',point:point.id,expected:observed,resolution:next});
  };
  const place='challenge:'+part.key;
  if (!requested && !points.length) return null;
  const challenger = run?.agent ?? points.at(-1)?.agent ?? view?.reviewer;
  const latest = [points.at(-1)?.id,view?.reviewed].filter((id):id is string=>!!id).sort().at(-1);
  const date = latest && new Date(parseInt(latest.replaceAll('-','').slice(0,12),16));
  const previous = run && [...records.thoughts.values()].filter(t=>t.id!==run.id && t.project_id===page.project_id &&
    t.agent===run.agent && t.status==='done' && t.text.split('\n')[0]===run.text.split('\n')[0])
    .sort((a,b)=>b.updated-a.updated)[0];
  const failed = run && !active && (run.status === 'failed' || (run.status==='done' && !(view?.trial
    ? points.some(p=>p.id===view.trial && p.resolution.state==='tried') : view?.reviewed===run.id)));
  return <Section tool="challenge" name="Challenges" count={points.length} open={requested || expandedSection}
    toggle={requested ? undefined : () => expandSection(!expandedSection)}
    delivery={<DeliveryRings page={page} at={points.map(p => 'challenge/' + p.id)}/>}
    writers={points.flatMap(p => newWrite?.('challenge/' + p.id) ? [{kind:'agent',agent:p.agent}] : [])}>
    <div class="challenge-section"><LiveMarks at={place}/>
    {challenger && <span class="challenge-who" title={agentName(challenger)}>
      <span class="mark-column"><Working active={!!active}><span><Glyph agent={challenger} size={14}/></span></Working></span>
      <span>{agentName(challenger)}{date && ', '+date.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></span>}
    {points.length > 0 && <ol class="challenge-thread" aria-label={'Challenge points on ' + part.name}>{points.map(point => {
      const settled=resolution(point), expanded=editing===point.id;
      const stale = expanded && !!observed && JSON.stringify(observed)!==JSON.stringify(point.resolution);
      const dirty = words !== resolutionWords(observed) || aside !== (observed?.state === 'aside');
      const readCurrent = () => {
        observe(point.resolution); compare(dirty); say('');
        if (!dirty) {
          setAside(point.resolution.state === 'aside'); type(resolutionWords(point.resolution));
        }
      };
      const title=page.items.find(i=>i.element.key===point.at)?.element.name ?? point.at;
      const toggle=()=>{
        select?.(expanded?'':point.id); edit(expanded?'':point.id); compare(false); observe(point.resolution); setAside(point.resolution.state==='aside');
        type(resolutionWords(point.resolution));
      };
      const state = settledState(point);
      return <li class={'challenge-point' + (expanded ? ' selected' : '')} key={point.id} data-state={point.resolution.state}><LiveMarks at={point.id}/>
        <div class="challenge-says" data-challenge-at={point.at}>
          <Who author={{kind:'agent',agent:point.agent}} fresh={!!newWrite?.('challenge/' + point.id)}/>
          <span class="challenge-kind"><Drawing name="challenge"/>{kinds[point.kind]}{point.at !== part.key && <span class="challenge-at" title={title}>{title}</span>}</span>
          <button type="button" class="challenge-words" disabled={busy} title={point.words} aria-expanded={expanded} onClick={toggle}>{point.words}</button>
          <span class="entry-end">{state && <span class="challenge-state">{state}</span>}<DeliveryRings page={page} at={'challenge/' + point.id}/></span>
          {expanded && <EntryDetail words={point.detail}/>}
        </div>
        {settled && <div class="challenge-reply">
          {point.resolved_by && <Who author={point.resolved_by}/>}
          <button type="button" class="challenge-result" aria-expanded={expanded} disabled={busy} aria-label={settled} title={settled} onClick={toggle}>{settledWords(point)}</button><span class="entry-end"/>
        </div>}
        {expanded && <div class="challenge-detail">
          {compared && !stale && <section class="edit-comparison" aria-label="Current wording">
            <h3>Current wording</h3><p>{settled || 'Open'}</p>
          </section>}
          {stale && <Failed>The saved resolution changed. <button class="btn" onClick={readCurrent}>{dirty ? 'Compare edits' : 'Read current resolution'}</button></Failed>}
          <form onSubmit={e=>{e.preventDefault();
            if (stale || busy || !words.trim()) return;
            const next = aside ? {state:'aside' as const,reason:words.trim()} : {state:'answered' as const,words:words.trim()};
            if (observed && observed.state!=='open') return revise(point,next);
            void act(aside ? {do:'aside',point:point.id,reason:words.trim()} : {do:'answer',point:point.id,words:words.trim()});}}>
            <textarea class="challenge-answer" rows={1} aria-label={aside?'Reason':'Answer'} placeholder={aside?'Reason':'Answer'} value={words}
              onInput={e=>type(e.currentTarget.value)}/>
            <div class="row-keys"><button class="btn" disabled={busy||stale||!words.trim()}>{aside?'Save reason':'Save answer'}</button>
              <button type="button" class="btn" onClick={()=>setAside(!aside)}>{aside?'Answer instead':'Set aside'}</button>
              {!settled && point.kind==='assumption' && <button type="button" class="btn" disabled={busy || !!active} onClick={()=>void act({do:'try',point:point.id})}>Test assumption</button>}
              {!settled && !aside && <button type="button" class="btn" onClick={()=>openPad(page.project_id,{...cap,
                face:{part:part.key},question:point.words,challengePoint:point.id})}>Draw answer</button>}
              {settled && <button type="button" class="btn" disabled={busy || stale} onClick={()=>revise(point,{state:'open'})}>Reopen point</button>}
            </div>
          </form>
        </div>}
      </li>;
    })}</ol>}
    {active && <RunProgress started={run.created} session={run.session_id} typical={previous && Math.ceil((previous.updated-previous.created)/1000)} label={view?.trial?'Trying the assumption':'Reading the part'}
      stop={()=>void call('thought.stop',{id:run.id}).catch(e=>say(e.message))}/>}
    {failed && <Failed>{agentName(run.agent)} finished without reporting {view?.trial?'a trial finding':'a completed reading'}.</Failed>}
    {error && <Failed>{error} {!view && <button class="btn" onClick={()=>{say('');again(n=>n+1);}}>Read challenges again</button>}</Failed>}
    {requested && !active && <div class="plan-actions">
      {(view?.changed !== false || failed) && <button class="btn" disabled={busy} onClick={()=>void act({do:'start',part:part.key})}>{view?.reviewed?'Challenge changes':'Challenge part'}</button>}
      {addPoint && <button class="btn" disabled={busy} onClick={addPoint}>Add a point</button>}
    </div>}
    {requested && !points.some(p => p.resolution.state === 'open') && view?.reviewed && !view.changed && !active && <p role="status">{part.name} has no open challenges.</p>}
  </div></Section>;
}
