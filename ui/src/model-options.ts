// “Agents on a local model”: the address must speak this agent's API. Probe once for a configured connection.
import { call, pref, redraw, serves } from './page.ts';
let checked='',agents:string[]=[];
export function localAgents(refresh=false){
  const own=pref('own_model'),key=JSON.stringify([own,pref('keys')]);
  if (refresh||checked!==key){
    checked=key;agents=[];
    if(own&&serves('models.agents')) void call('models.agents',{}).then(list=>{if(checked===key){agents=list;redraw()}},()=>{});
  }
  return agents;
}
export function localChoice(agent:string){
  const own=pref('own_model'),choices=pref('model_choices');
  if(!own||!localAgents().includes(agent)||choices?.disabled_agents.includes(agent))return undefined;
  return {model:choices?.agents_model??own.model,local_server:own.address};
}
