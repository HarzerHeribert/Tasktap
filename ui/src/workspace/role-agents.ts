// “Challenge and roles”. Roles keep the adapter's identity when its model
// runs locally. A missing local server must never send a task to the cloud.
import type { AgentRoles } from '../../../core/proto/protocol.ts';
import { agentName, pref, records } from '../page.ts';
import { localChoice } from '../model-options.ts';

export function roleAgent(role: keyof AgentRoles) {
  const value = pref('agent_roles')[role];
  const agent = value.split('/')[0]!;
  const local = value.endsWith('/local') ? localChoice(agent) : undefined;
  return {
    value, agent, local,
    label: (records.agents.get(agent)?.name ?? ({claude:'Claude Code',codex:'Codex'}[agent]) ?? agentName(agent)) + (value.endsWith('/local') ? ' on '+(local?.model ?? 'local server') : ''),
    available: !value.endsWith('/local') || !!local,
  };
}

export function roleOptions() {
  return [...records.agents.values()].filter(a => a.installed && a.supported).flatMap(a => {
    const local = localChoice(a.id);
    return [
      ...(a.signed_in !== false ? [{value:a.id,label:a.name}] : []),
      ...(local ? [{value:a.id+'/local',label:a.name+' on '+local.model}] : []),
    ];
  });
}
