// “Settings › Behaviour” keeps the instructions for the next run in the core.
import './behaviour.css';
import type { BehaviourSettings, BriefSentence } from '../../../core/proto/protocol.ts';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Choice, Row, Switch } from './form.tsx';
import { call, fail } from './model.ts';

export function BehaviourPane() {
  const [settings, show] = useState<BehaviourSettings | null>(null);
  const [adding, add] = useState(false);
  const [draft, write] = useState('');
  const pending = useRef(Promise.resolve());
  useEffect(() => {
    let open = true;
    void call('settings.behaviour', {}).then(s => { if (open) show(s); }, fail);
    return () => { open = false; };
  }, []);
  if (!settings) return null;
  const save = (change: Partial<BehaviourSettings>) => {
    const next = { ...settings, ...change };
    show(next);
    pending.current = pending.current.then(() => call('settings.behaviour', { set: next })).then(() => {}, fail);
  };
  const edit = (i: number, change: Partial<BriefSentence>) =>
    save({ sentences: settings.sentences.map((s, n) => n === i ? { ...s, ...change } : s) });
  const words = settings.sentences.filter(s => s.enabled).reduce((count, s) => count + s.text.trim().split(/\s+/).length, 0);
  const size = 'When a task’s size is unclear', send = 'Sending off work', leave = 'When a build leaves its plan';
  const append = () => {
    if (!draft.trim()) return;
    save({ sentences: [...settings.sentences, { text: draft.trim(), enabled: true }] });
    write(''); add(false);
  };
  return <>
    <Row name={size}><Choice name={size} value={settings.unclear} all={[['just_do_it', 'Just do it'], ['do_it_and_note_it', 'Do it and note it'], ['show_first', 'Show first']]} set={unclear => save({ unclear })} /></Row>
    <Row name={send}><Choice name={send} value={settings.send_off} all={[['agents_never', 'Agents never'], ['agents_ask_you', 'Agents ask you'], ['agents_decide', 'Agents decide']]} set={send_off => save({ send_off })} /></Row>
    <Row name={leave}><Choice name={leave} value={settings.departure} all={[['finish_and_say_so', 'Finish and say so'], ['stop_and_wait', 'Stop and wait']]} set={departure => save({ departure })} /></Row>
    <Row name="Told to every agent at its start">
      <span class="v">{words} {words === 1 ? 'word' : 'words'} a run</span>
      {settings.sentences.map((s, i) => <div class="behaviour-sentence" key={i}>
        <Switch name={s.text} on={s.enabled} set={enabled => edit(i, { enabled })} />
        <input aria-label={`Start sentence ${i + 1}`} value={s.text}
          onChange={e => { const text = e.currentTarget.value.trim(); if (text) edit(i, { text }); else e.currentTarget.value = s.text; }} />
        <button type="button" class="btn" aria-label={`Remove start sentence ${i + 1}`} onClick={() => save({ sentences: settings.sentences.filter((_, n) => n !== i) })}>Remove</button>
      </div>)}
      {adding && <input autoFocus aria-label="New start sentence" value={draft} onInput={e => write(e.currentTarget.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); append(); } }} />}
      <button type="button" class="btn" disabled={adding && !draft.trim()} onClick={() => adding ? append() : add(true)}>{adding ? 'Save sentence' : 'Add a sentence'}</button>
    </Row>
  </>;
}
