import { Loading } from '../signs/index.tsx';
// “Settings › Models”, board 16. Each preference applies to every window's pickers.
import { useEffect, useState } from 'preact/hooks';
import type { HelperJobs, ModelChoices, ModelSettings } from '../../../core/proto/protocol.ts';
import { agentName, call, fail, pref, records, runs } from '../page.ts';
import { localAgents } from '../model-options.ts';
import { Row, Choice, FailedRow, Switch, MenuChip } from './form.tsx';
import { OwnRow, SignIn } from './consent.tsx';

const jobs: [keyof HelperJobs, string][] = [
  ['first_draft', 'First draft of a project'],
  ['loose_code', 'A part for loose code'],
  ['sentence_picture', 'Sentence against picture'],
  ['fresh_eyes', 'Fresh-eyes check'],
  ['result_line', 'One line for a result'],
];

export function ModelsPane() {
  const [settings, setSettings] = useState<ModelSettings>();
  const [readError, say] = useState('');
  const [attempt, retry] = useState(0);
  const [models, setModels] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const local = pref('own_model'), chat = pref('chatgpt'), stored = pref('model_choices');
  useEffect(() => {
    let current = true;
    say('');
    void call('settings.models', {}).then(value => current && setSettings(value), e => current && say(e instanceof Error ? e.message : String(e)));
    return () => { current = false; };
  }, [stored, local, chat, attempt]);
  useEffect(() => {
    let current = true;
    setModels([]);
    if (local) {
      void call('own_model.list', {address:local.address}).then(r => current && setModels(r.models), () => {});
    }
    localAgents(true);
    return () => { current = false; };
  }, [local?.address, local?.model]);

  const choices = settings?.choices;
  function save(patch: Partial<ModelChoices>) {
    if (!choices || saving) return;
    setSaving(true);
    void call('settings.models', {set:{...choices, ...patch}}).then(setSettings, fail).finally(() => setSaving(false));
  }
  function selectModel(label: string, value: string, change: (model: string) => void) {
    const names = [...new Set([value, ...models])].filter(Boolean);
    return <MenuChip name={label} value={value} options={names.map(name=>({value:name,label:name}))} choose={change} />;
  }
  const providers: [string, string][] = [];
  if (chat?.state === 'signed_in') providers.push(['chatgpt', 'ChatGPT']);
  if (local) providers.push(['local', 'Local model']);
  providers.push(['off', 'Off']);
  const provider = choices?.helper?.kind ?? providers[0]?.[0] ?? 'off';
  const agents = localAgents().filter(id => runs(records.agents.get(id)));
  // With nothing to run on, the helper is Off and there is nothing to choose: Off is said, and what it would do is quiet.
  const idle = provider === 'off';
  return <>
    <Row name="ChatGPT"><SignIn /></Row>
    <Row name="Local model"><OwnRow /></Row>
    {readError && <FailedRow keys={<button type="button" class="btn" onClick={()=>retry(n=>n+1)}>Read settings again</button>}>{readError}</FailedRow>}
    {!readError && !choices && <Loading label="Reading model settings" />}
    {/* While a choice is written the others wait (save), and every control keeps the keyboard. */}
    {!readError && choices && <div class="model-options" aria-busy={saving}>
      <Row name="The helper runs on">
        {providers.length > 1 ? <Choice name="The helper runs on" value={provider} all={providers} set={kind => {
          if (kind === 'local' && local) save({helper:{kind, model:local.model}});
          else save({helper:{kind:kind === 'chatgpt' ? 'chatgpt' : 'off'}});
        }} /> : <span class="v">{providers[0]![1]}</span>}
        {provider === 'local' && local && selectModel('Helper model',
          choices?.helper?.kind === 'local' ? choices.helper.model : local.model, model => save({helper:{kind:'local', model}}))}
      </Row>
      <Row name="The helper does"><div class="model-jobs">
        {jobs.map(([id, name]) => <label key={id}>
          <Switch name={name} on={choices?.jobs[id] ?? true} disabled={idle} set={on => choices && save({jobs:{...choices.jobs, [id]:on}})} />{name}
        </label>)}
      </div></Row>
      <Row name="Agents on the local model">{local ? <div class="model-jobs">
        {selectModel('Agent model', choices?.agents_model ?? local.model, model => save({agents_model:model}))}
        {agents.map(id => <label key={id}>
          <Switch name={agentName(id)} on={!choices?.disabled_agents.includes(id)} set={on => {
            if (choices) save({disabled_agents:on ? choices.disabled_agents.filter(a => a !== id) : [...choices.disabled_agents, id]});
          }} />{agentName(id)}
        </label>)}
      </div> : <span class="v">No local model</span>}</Row>
    </div>}
  </>;
}
