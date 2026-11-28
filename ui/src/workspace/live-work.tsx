// “Terminals first”. One read follows a visible board. A new window starts at
// the current snapshot, including workers whose command has already returned.
import {createContext} from 'preact';
import {useContext,useEffect,useMemo,useState} from 'preact/hooks';
import type {LivePage,LiveMark, PlanPage, ProjectView} from '../../../core/proto/protocol.ts';
import {agentName,call,serves} from '../page.ts';
import {Glyph} from '../ui.tsx';
import {focusSession, planWindow, windowLabel} from './model.ts';
import './live-work.css';

type Places = Map<string, LiveMark[]>;
const empty:Places = new Map();
export const LivePlaces = createContext<Places>(empty);

function index(page:PlanPage, marks:LiveMark[]):Places {
  const result:Places=new Map(), parents=new Map<string,string>(), headings=new Map<string,string[]>();
  const add=(at:string,m:LiveMark)=>{
    const group=result.get(at)??[];
    if (!group.some(other=>other.agent===m.agent && other.terminal===m.terminal)) group.push(m);
    result.set(at,group);
  };
  for(const {element:e} of page.items){
    headings.set(e.name,[...headings.get(e.name)??[],e.key]);
    const parent='part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : e.body.kind==='vision'?'purpose':null;
    if(parent) parents.set(e.key,parent);
    for(const pic of e.pictures) parents.set(pic.file,e.key);
  }
  for(const b of page.board??[]) if(b.part) parents.set(b.key,b.part);
  for(const p of page.challenges??[]) parents.set(p.id,p.at===p.id?p.part:p.at);
  // A recent refusal stays legible beside a longer-running worker at the same place.
  for(const m of [...marks].sort((a,b)=>Number(!!b.refusal)-Number(!!a.refusal)||b.since-a.since)){
    const destinations=page.items.some(i=>i.element.key===m.at)?[m.at]:headings.get(m.at)??[m.at];
    for(const at of destinations){
      add(at,m);
      const seen=new Set<string>();
      let owner:string|undefined=at;
      while(owner && !seen.has(owner)){
        seen.add(owner);add('board:'+owner,m);owner=parents.get(owner);
      }
    }
  }
  return result;
}

export function useLivePlaces(project:string,page?:PlanPage){
  const [marks,set]=useState<LiveMark[]>([]);
  const ready=serves('project.live') && !!page;
  useEffect(()=>{
    let watching=true;
    set([]);
    if(ready) void (async()=>{
      let since:string|null=null;
      while(watching){
        const snapshot:LivePage=await call('project.live',{project_id:project,since});
        if(!watching)return;
        set(snapshot.marks);
        since=snapshot.version;
      }
    })().catch(e=>{if(watching)console.warn('Could not read project activity.',e);});
    return ()=>{watching=false};
  },[project,ready]);
  return useMemo(()=>page && marks.length?index(page,marks):empty,[page,marks]);
}

export function useProjectView(project:string,view:ProjectView){
  const ready=serves('project.view');
  const value=JSON.stringify(view);
  useEffect(()=>{
    if(!ready)return;
    const report=()=>{void call('project.view',{project_id:project,window:windowLabel,view:JSON.parse(value)}).catch(()=>{});};
    report();
    window.addEventListener('focus',report);
    return ()=>window.removeEventListener('focus',report);
  },[project,ready,value]);
  useEffect(()=>()=>{
    if(ready) void call('project.view',{project_id:project,window:windowLabel,view:null}).catch(()=>{});
  },[project,ready]);
}

export function LiveMarks({at}:{at:string}){
  const marks=useContext(LivePlaces).get(at);
  const [more,expand]=useState(false);
  if(!marks?.length)return null;
  const hints=marks.map(m=>agentName(m.agent)+' '+m.word+' since '+new Date(m.since).toLocaleTimeString()+ (m.refusal?' — '+m.refusal:''));
  const item=(m:LiveMark,i:number)=>{
    const content=<><Glyph agent={m.agent} size={14} working={!m.refusal}/><span>{m.word}</span></>;
    const show=()=>{
      if(!m.terminal)return;
      if(planWindow) void call('host.show',{surface:'workspace',at:m.terminal}).catch(()=>{});
      else focusSession(m.terminal);
    };
    return m.terminal ? <button type="button" key={m.terminal} title={hints[i]} aria-label={hints[i]} onClick={show}>{content}</button>
      : <span class="live-outside" key={m.agent} title={hints[i]} aria-label={hints[i]}>{content}</span>;
  };
  const refusal=marks.find(m=>m.refusal)?.refusal;
  return <div class="live-marks" data-live-at={at} onMouseDown={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()} onDblClick={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <div class="live-agents">{marks.slice(0,3).map(item)}
      {marks.length>3 && <button type="button" aria-expanded={more} aria-label={hints.slice(3).join(', ')} onClick={()=>expand(!more)}>+{marks.length-3}</button>}
    </div>
    {more && marks.length>3 && <div class="live-more">{marks.slice(3).map((m,i)=>item(m,i+3))}</div>}
    {refusal && <span class="live-refusal" title={refusal}>{refusal}</span>}
  </div>;
}
