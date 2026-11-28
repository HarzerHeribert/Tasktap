// “Challenge and roles”. Only a press sends a run. The watched plan carries
// its points back to the open part even when another window started the run.
import { useEffect, useState } from 'preact/hooks';
import type { ChallengeAction, ChallengePoint, ChallengeView, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { agentName, call, records, serves } from '../page.ts';
import { Drawing } from '../drawings/index.tsx';
import { ChallengeCount, Failed, Working, Loading } from '../signs/index.tsx';
import { Glyph } from '../ui.tsx';
import { cap } from '../capture.tsx';
import { openPad } from './model.ts';
import { planFor } from './plan-reader.ts';
import { roleAgent } from './role-agents.ts';
import './challenges.css';

// The agent cannot predict how many points it will find. Show its actual
// elapsed time when the wait becomes long, and keep Stop within reach.
function RunProgress({started,label,typical,stop}:{started:number;label:string;typical?:number;stop:()=>void}) {
  const seconds = () => Math.max(0,Math.floor((Date.now()-started)/1000));
  const [elapsed,setElapsed] = useState(seconds);
  useEffect(()=>{
    const clock = setInterval(()=>setElapsed(seconds()),1000);
    return ()=>clearInterval(clock);
  },[started]);
  return <div class="challenge-run" role="status">{label}
    {elapsed >= 10 ? <><progress aria-label={label} max={typical} value={typical && elapsed<typical ? elapsed : undefined}/><time>{typical && elapsed<typical ? 'About '+(typical-elapsed)+' s left' : elapsed+' s elapsed'}</time></> : <Loading local label={label}/>}
    <button class="btn danger" onClick={stop}>Stop</button>
  </div>;
}

const kinds = { gap:'Gap', assumption:'Assumption', contradiction:'Contradiction', unclear:'Unclear' };
function resolution(point: ChallengePoint) {
  const value = point.resolution;
  switch (value.state) {
    case 'open': return '';
    case 'answered': return 'Answered — ' + value.words;
    case 'aside': return 'Set aside — ' + value.reason;
    case 'tried': return (value.holds ? 'Holds' : 'Does not hold') + ' — ' + value.finding;
  }
}
function resolutionWords(value?: ChallengePoint['resolution']) {
  return value?.state === 'answered' ? value.words : value?.state === 'aside' ? value.reason : '';
}
export function Challenges({page,part,requested}: {page:PlanPage;part:PlanElement;requested:boolean}) {
  const [view, show] = useState<ChallengeView>();
  const [error, say] = useState('');
  const [busy, wait] = useState(false);
  const [refresh, again] = useState(0);
  const [editing, edit] = useState('');
  const [aside, setAside] = useState(false);
  const [words, type] = useState('');
  type Readback = {id:string; point:ChallengePoint; words:string};
  const [readback,retryReadback] = useState<Readback>();
  const [compared, compare] = useState(false);
  const [observed, observe] = useState<ChallengePoint['resolution']>();
  const points = (page.challenges ?? []).filter(p => p.part === part.key);
  const open = points.filter(p => p.resolution.state === 'open').length;
  const args = {project_id:page.project_id,part:part.key};
  const run = view?.running ? records.thoughts.get(view.running) : undefined;
  useEffect(() => {
    if (!serves('challenge.read')) return;
    let here = true;
    void call('challenge.read', args).then(v => {if(here) show(v);}, e => {if(here) say(e.message);});
    return () => {here=false;};
  }, [page.project_id, part.key, page.rev, page.record_version, run?.status, refresh, requested]);
  const active = run && run.live && run.status !== 'done' && run.status !== 'failed';
  const readAnswer = async ({id,point,words}:Readback) => {
    const draw = roleAgent('draw');
    if (!draw.available) throw Error('The drawing agent needs its local model in Settings.');
    const pin = point.at.startsWith('pin/');
    const scope = pin ? point.at : part.key;
    planFor(page.project_id).planTerminalPending = true;
    await call('thought.capture', {id,agent:draw.agent,...draw.local,project_id:page.project_id,
      source:'generated',strokes:[],text:[
        'Read back the answer on '+point.at, point.words, words,
        'Read the challenged item with tasktap project read --at '+scope+'.',
        pin ? 'Show the proposed correction to '+point.at+' by pinning the revised words or drawing beside it with tasktap project pin <file-or-words> --at '+point.at+' --says "<what changed>".'
          : 'Propose the correction to '+point.at+' with tasktap project propose change '+point.at+' --says "<revised sentence>".',
      ].join('\n')});
    retryReadback(undefined);
  };
  const finishAnswer = async (id:string, words:string) => {
    const point = points.find(p=>p.id===id)!;
    const next = {id:uuid7(),point,words};
    retryReadback(next);
    await readAnswer(next);
  };
  const revise = async (point:ChallengePoint, resolution:{state:'open'}|{state:'aside';reason:string}|{state:'answered';words:string}) => {
    if (!observed || busy) return;
    wait(true); say('');
    try {
      if (!serves('challenge.revise')) throw Error('This core cannot change a settled challenge point.');
      await call('challenge.revise',{...args,point:point.id,expected:observed,resolution});
      edit(''); type(''); observe(undefined); again(n=>n+1);
      if (resolution.state==='answered') await finishAnswer(point.id,resolution.words);
    } catch (e) {
      planFor(page.project_id).planTerminalPending = false;
      say(e instanceof Error ? e.message : String(e));
    } finally {wait(false);}
  };
  const action = async (action:ChallengeAction) => {
    if (busy) return;
    wait(true); say('');
    try {
      if (action.do==='start' || action.do==='try') planFor(page.project_id).planTerminalPending = true;
      await call('challenge.act', {...args,action});
      edit(''); type(''); again(n=>n+1);
      if (action.do==='answer') await finishAnswer(action.point,action.words);
    } catch (e) {
      planFor(page.project_id).planTerminalPending = false;
      say(e instanceof Error ? e.message : String(e));
    }
    finally {wait(false);}
  };
  if (!requested && !points.length && !view?.reviewed && !run) return null;
  const agent = run?.agent ?? points.at(-1)?.agent ?? view?.reviewer;
  const latest = [points.at(-1)?.id,view?.reviewed].filter((id):id is string=>!!id).sort().at(-1);
  const date = latest && new Date(parseInt(latest.replaceAll('-','').slice(0,12),16));
  const previous = run && [...records.thoughts.values()].filter(t=>t.id!==run.id && t.project_id===page.project_id &&
    t.agent===run.agent && t.status==='done' && t.text.split('\n')[0]===run.text.split('\n')[0])
    .sort((a,b)=>b.updated-a.updated)[0];
  const failed = run && !active && (run.status === 'failed' || (run.status==='done' && !(view?.trial
    ? points.some(p=>p.id===view.trial && p.resolution.state==='tried') : view?.reviewed===run.id)));
  return <section class="part-section challenge-section" aria-label="Challenges">
    <h2 class="part-tool-heading"><Drawing name="challenge"/>Challenges
      <ChallengeCount count={open} open/>
      {agent && <span class="challenge-who" title={agentName(agent)}>
        <Working active={!!active}><span><Glyph agent={agent} size={14}/></span></Working>
        {agentName(agent)}{date && ', '+date.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span>}
    </h2>
    {points.length > 0 && <div class="challenge-points">{points.map(point => {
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
        edit(expanded?'':point.id); compare(false); observe(point.resolution); setAside(point.resolution.state==='aside');
        type(resolutionWords(point.resolution));
      };
      return <div class="challenge-point" key={point.id}>
        <div class="challenge-row" data-challenge-at={point.at}>
          <span class="challenge-kind"><Drawing name="challenge"/>{kinds[point.kind]}</span>
          <button type="button" class="challenge-words" disabled={busy} title={point.words} aria-expanded={expanded} onClick={toggle}>{point.words}</button>
          {settled ? <button class="challenge-result" aria-expanded={expanded} disabled={busy} title={settled} onClick={toggle}>{settled}</button>
            : <button class="btn" disabled={busy || (!!active && point.kind==='assumption')} onClick={point.kind==='assumption'
              ? ()=>void action({do:'try',point:point.id}):toggle}>{point.kind==='assumption'?'Test assumption':'Answer'}</button>}
        </div>
        {expanded && <div class="challenge-detail">
          <strong>{kinds[point.kind]} on {title}</strong><p>{agentName(point.agent)} raised this point.</p><p>{point.words}</p>
          {compared && !stale ? <section class="edit-comparison" aria-label="Current wording">
            <h3>Current wording</h3><p>{settled || 'Open'}</p>
          </section> : settled && <p>{settled}</p>}
          {settled && <button class="btn" disabled={busy || stale} onClick={()=>void revise(point,{state:'open'})}>Reopen point</button>}
          {stale && <Failed>The saved resolution changed. <button class="btn" onClick={readCurrent}>{dirty ? 'Compare edits' : 'Read current resolution'}</button></Failed>}
          {(!settled || compared || observed?.state==='answered' || observed?.state==='aside') && <form onSubmit={e=>{e.preventDefault();
            if (stale || busy || !words.trim()) return;
            if (observed && observed.state!=='open') {
              void revise(point,aside ? {state:'aside',reason:words.trim()} : {state:'answered',words:words.trim()}); return;
            }
            void action(aside
            ? {do:'aside',point:point.id,reason:words.trim()}:{do:'answer',point:point.id,words:words.trim()});}}>
            {compared && <h3>{aside ? 'Reason' : 'Answer'}</h3>}
            <textarea rows={2} aria-label={aside?'Reason':'Answer'} placeholder={aside?'Reason for setting aside':'Your answer'} value={words}
              onInput={e=>type(e.currentTarget.value)}/>
            <div class="plan-actions"><button class="btn" disabled={busy||stale||!words.trim()}>{aside?'Save reason':'Save answer'}</button>
              {!settled && !aside && <button type="button" class="btn" onClick={()=>openPad(page.project_id,{...cap,
                face:{part:part.key},question:point.words,challengePoint:point.id})}>Draw answer</button>}
              <button type="button" class="btn" onClick={()=>setAside(!aside)}>{aside?'Answer instead':'Set aside'}</button></div>
          </form>}
        </div>}
      </div>;
    })}</div>}
    {active && <RunProgress started={run.created} typical={previous && Math.ceil((previous.updated-previous.created)/1000)} label={view?.trial?'Trying the assumption':'Reading the part'}
      stop={()=>void call('thought.stop',{id:run.id}).catch(e=>say(e.message))}/>}
    {failed && <Failed>{agentName(run.agent)} finished without reporting {view?.trial?'a trial finding':'a completed reading'}.</Failed>}
    {error && <Failed>{error} {!view && <button class="btn" onClick={()=>{say('');again(n=>n+1);}}>Read challenges again</button>} {readback && <button class="btn" disabled={busy} onClick={async ()=>{
        wait(true);
        try { await readAnswer(readback); say(''); }
        catch(e) { planFor(page.project_id).planTerminalPending=false; say(e instanceof Error ? e.message : String(e)); }
        finally { wait(false); }
      }}>Read answer back</button>}</Failed>}
    {requested && !active && (view?.changed !== false || failed) &&
      <button class="btn" disabled={busy} onClick={()=>void action({do:'start'})}>{view?.reviewed?'Challenge changes':'Challenge part'}</button>}
    {requested && !open && view?.reviewed && !view.changed && !active && <p role="status">{part.name} has no open challenges.</p>}
  </section>;
}
