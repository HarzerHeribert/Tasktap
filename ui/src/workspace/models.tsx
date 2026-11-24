// “Settings › Models”, board 16. The stored choices are shared with the Composer and every terminal picker.
import { useEffect, useState } from 'preact/hooks';
import type { HelperJobs, ModelChoices, ModelSettings } from '../../../core/proto/protocol.ts';
import { agentName, call, fail, pref, records, runs } from '../page.ts';
import { localAgents } from '../model-options.ts';
import { Row, Choice, Switch } from './form.tsx';
import { OwnRow, SignIn } from './consent.tsx';

const jobs: [keyof HelperJobs,string][]=[
  ['first_draft','First draft of a project'],['loose_code','A part for loose code'],['sentence_picture','Sentence against picture'],
  ['fresh_eyes','Fresh-eyes check'],['result_line','One line for a result']
];
export function ModelsPane(){
  const [settings,set]=useState<ModelSettings>(),[models,list]=useState<string[]>([]),[saving,busy]=useState(false);
  const local=pref('own_model'),chat=pref('chatgpt'),stored=pref('model_choices');
  useEffect(()=>{let current=true;void call('settings.models',{}).then(s=>current&&set(s),fail);
    return ()=>{current=false};
  },[stored,local,chat]);
  useEffect(()=>{let current=true;list([]);
    if(local)void call('own_model.list',{address:local.address}).then(r=>current&&list(r.models),()=>{});
    localAgents(true);
    return ()=>{current=false};
  },[local?.address,local?.model]);
  const choices=settings?.choices;
  const save=(patch:Partial<ModelChoices>)=>{
    if(!choices||saving)return;
    busy(true);void call('settings.models',{set:{...choices,...patch}}).then(set,fail).finally(()=>busy(false));
  };
  const provider=choices?.helper?.kind??(chat?.state==='signed_in'?'chatgpt':local?'local':'off');
  const chooser=(name:string,value:string,change:(model:string)=>void)=><select aria-label={name} class="text" value={value} onChange={e=>change(e.currentTarget.value)}>{[...new Set([value,...models])].filter(Boolean).map(m=><option key={m}>{m}</option>)}</select>;
  const available=localAgents().filter(id=>runs(records.agents.get(id)));
  return <>
    <Row name="ChatGPT"><SignIn/></Row>
    <Row name="Local model"><OwnRow/></Row>
    <fieldset class="model-options" disabled={saving||!choices}>
    <Row name="The helper runs on"><Choice name="The helper runs on" value={provider} all={[...(chat?.state==='signed_in'?[['chatgpt','ChatGPT'] as const]:[]),...(local?[['local','Local model'] as const]:[]),['off','Off']].map(([v,label])=>[v,label])} set={v=>save({helper:v==='local'?{kind:'local',model:local!.model}:v==='chatgpt'?{kind:'chatgpt'}:{kind:'off'}})}/>
      {provider==='local'&&local&&chooser('Helper model',choices?.helper?.kind==='local'?choices.helper.model:local.model,model=>save({helper:{kind:'local',model}}))}
    </Row>
    <Row name="The helper does"><div class="model-jobs">{jobs.map(([id,name])=><label key={id}><Switch name={name} on={choices?.jobs[id]??true} set={on=>choices&&save({jobs:{...choices.jobs,[id]:on}})}/>{name}</label>)}</div></Row>
    <Row name="Agents on the local model">{local?<div class="model-jobs">{chooser('Agent model',choices?.agents_model??local.model,model=>save({agents_model:model}))}
      {available.map(id=><label key={id}><Switch name={agentName(id)} on={!choices?.disabled_agents.includes(id)} set={on=>choices&&save({disabled_agents:on?choices.disabled_agents.filter(a=>a!==id):[...choices.disabled_agents,id]})}/>{agentName(id)}</label>)}</div>:<span class="v">No local model</span>}</Row>
    </fieldset>
  </>;
}
