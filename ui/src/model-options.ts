// “Agents on a local model”: offer a second entry when the server answers the agent's API.
import { call, pref, redraw, serves } from './page.ts';

let checked = '';
let agents: string[] = [];

export function localAgents(refresh = false) {
  const local = pref('own_model');
  const key = JSON.stringify([local, pref('keys')]);
  if (refresh || checked !== key) {
    checked = key;
    agents = [];
    if (local && serves('models.agents')) {
      void call('models.agents', {}).then(list => {
        if (checked === key) {
          agents = list;
          redraw();
        }
      }, () => {});
    }
  }
  return agents;
}

export function localChoice(agent: string) {
  const local = pref('own_model');
  const choices = pref('model_choices');
  if (!local || !localAgents().includes(agent) || choices?.disabled_agents.includes(agent)) return undefined;
  return { model: choices?.agents_model ?? local.model, local_server: local.address };
}
