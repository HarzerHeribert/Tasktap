// “Settings › Behaviour” keeps the instructions for the next run in the core.
import './behaviour.css';
import { Failed, Loading } from '../signs/index.tsx';
import type { BehaviourSettings, BriefSentence } from '../../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { I } from '../ui.tsx';
import { Choice, Row, Switch, setPref } from './form.tsx';
import { call, fail, pref } from './model.ts';

// A read after reopening Settings waits for writes from the previous visit.
let pending = Promise.resolve();

export function BehaviourPane() {
  const [settings, show] = useState<BehaviourSettings | null>(null);
  const [readError, say] = useState('');
  const [attempt, retry] = useState(0);
  const [adding, add] = useState(false);
  const [draft, write] = useState('');
  const focusAfterEdit = useRef<number | 'add' | null>(null);
  const group = useRef<HTMLDivElement>(null);
  const newSentence = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (adding) newSentence.current?.focus(); }, [adding]);
  useLayoutEffect(() => {
    const next = focusAfterEdit.current;
    if (next === null) return;
    focusAfterEdit.current = null;
    const row = typeof next === 'number' && group.current?.querySelectorAll<HTMLTextAreaElement>('textarea')[next];
    (row || group.current?.querySelector<HTMLButtonElement>('.sentence-add'))?.focus();
  }, [settings?.sentences, adding]);
  const mounted = useRef(false);
  const latest = useRef(0);
  useEffect(() => {
    mounted.current = true;
    say('');
    void pending.then(() => call('settings.behaviour', {})).then(s => { if (mounted.current) show(s);  }, e => { if (mounted.current) say(e instanceof Error ? e.message : String(e)); });
    return () => { mounted.current = false; };
  }, [attempt]);
  if (!settings) return readError ? <Failed>{readError} <button class="btn" onClick={() => retry(n=>n+1)}>Read settings again</button></Failed> : <Loading label="Reading behaviour settings" />;
  const save = (change: Partial<BehaviourSettings>) => {
    const next = { ...settings, ...change };
    show(next);
    const version = ++latest.current;
    pending = pending.then(async () => {
      try {
        const saved = await call('settings.behaviour', { set: change });
        if (mounted.current && latest.current === version) show(saved);
      } catch (error) {
        fail(error);
        if (mounted.current && latest.current === version) {
          const saved = await call('settings.behaviour', {});
          if (mounted.current && latest.current === version) show(saved);
        }
      }
    }).catch(fail);
  };
  const edit = (i: number, change: Partial<BriefSentence>) =>
    save({ sentences: settings.sentences.map((s, n) => n === i ? { ...s, ...change } : s) });
  const words = settings.sentences.filter(s => s.enabled).reduce((count, s) => count + s.text.trim().split(/\s+/).length, 0);
  const size = 'When a task’s size is unclear', send = 'Sending off work', leave = 'When a build leaves its plan';
  const append = () => {
    if (!draft.trim()) return;
    save({ sentences: [...settings.sentences, { text: draft.trim(), enabled: true }] });
    focusAfterEdit.current = 'add';
    write(''); add(false);
  };
  return <>
    <Row name={size}><Choice name={size} value={settings.unclear} all={[['just_do_it', 'Do the task'], ['do_it_and_note_it', 'Do the task and leave a note'], ['show_first', 'Show the plan first']]} set={unclear => save({ unclear })} /></Row>
    <Row name={send}><Choice name={send} value={settings.send_off} all={[['agents_never', 'Agents never'], ['agents_ask_you', 'Agents ask you'], ['agents_decide', 'Agents decide']]} set={send_off => save({ send_off })} /></Row>
    <Row name={leave}><Choice name={leave} value={settings.departure} all={[['finish_and_say_so', 'Finish and say so'], ['stop_and_wait', 'Stop and wait']]} set={departure => save({ departure })} /></Row>
    <Row name="Before ending a running session"><Choice name="Before ending a running session" value={pref('before_ending')}
      all={[['countdown', 'Count down 10 s'], ['ask', 'Ask'], ['immediate', 'End at once']]} set={patch => setPref({id:'before_ending', patch})} /></Row>
    <Row name={<span>Told to every agent at its start<span class="v behaviour-words">{words} {words === 1 ? 'word' : 'words'} a run</span></span>}>
      <div ref={group} class="sentence-list">{settings.sentences.map((s, i) => <div class="behaviour-sentence" key={i}>
        <Switch name={s.text} on={s.enabled} set={enabled => edit(i, { enabled })} />
        <div class="sentence-text"><span aria-hidden="true">{s.text}</span>
        <textarea class="text" rows={1} title={s.text} aria-label={`Start sentence ${i + 1}`} value={s.text}
          onChange={e => { const text = e.currentTarget.value.trim(); if (text) edit(i, { text }); else e.currentTarget.value = s.text; }} /></div>
        <button type="button" class="ib remove-sentence" aria-label={`Remove start sentence ${i + 1}`} onClick={() => {
          focusAfterEdit.current = settings.sentences.length > 1 ? Math.min(i, settings.sentences.length - 2) : 'add';
          save({ sentences: settings.sentences.filter((_, n) => n !== i) });
        }}><I n="x"/></button>
      </div>)}
      {adding && <input class="text" ref={newSentence} aria-label="New start sentence" value={draft} onInput={e => write(e.currentTarget.value)}
        onKeyDown={e => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); focusAfterEdit.current = 'add'; write(''); add(false); } else if (e.key === 'Enter') { e.preventDefault(); append(); } }} />}
      {(!adding || draft.trim()) && <button type="button" class="btn sentence-add" onClick={() => adding ? append() : add(true)}>{adding ? 'Save sentence' : 'Add a sentence'}</button>}</div>
    </Row>
  </>;
}
