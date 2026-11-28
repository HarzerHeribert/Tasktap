// “Settings › Behaviour” keeps the instructions for the next run in the core.
import './behaviour.css';
import { Loading } from '../signs/index.tsx';
import type { BehaviourSettings, BriefSentence } from '../../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { I } from '../ui.tsx';
import { CallError } from '../client.ts';
import { Choice, FailedRow, Row, Switch, setPref } from './form.tsx';
import { call, pref, serves } from './model.ts';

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
  const [editing, typeSentence] = useState<{index:number; text:string} | null>(null);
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
  const [saveError, report] = useState('');
  const retrySave = useRef<(() => void) | null>(null);
  useEffect(() => {
    mounted.current = true;
    say('');
    void pending.then(() => call('settings.behaviour', {})).then(s => { if (mounted.current) show(s);  }, e => { if (mounted.current) say(e instanceof Error ? e.message : String(e)); });
    return () => { mounted.current = false; };
  }, [attempt]);
  if (!settings) return readError ? <FailedRow keys={<button type="button" class="btn" onClick={() => retry(n=>n+1)}>Read settings again</button>}>{readError}</FailedRow> : <Loading label="Reading behaviour settings" />;
  type Edit = (current: BehaviourSettings) => Partial<BehaviourSettings>;
  const save = (edit: Edit) => {
    const version = ++latest.current;
    report('');
    show({ ...settings, ...edit(settings) });
    const write = async () => {
      // The core merges separate fields. A sentence list also names the version being edited.
      const current = await call('settings.behaviour', {});
      const patch = edit(current);
      const saved = await call('settings.behaviour', { set: { ...patch, ...(patch.sentences ? {expected_sentences:current.sentences} : {}) } }).catch(error => {
        // Core design §3. The core that introduced board history also accepts partial Behaviour.
        // Only an older core that actually rejects a partial write needs the entire document.
        if (!(error instanceof CallError) || error.code !== 'invalid' || serves('plan.board_history')) throw error;
        const legacyWrite = async () => {
          const prior = await call('settings.behaviour', {});
          return call('settings.behaviour', {set:{...prior, ...edit(prior)}});
        };
        return navigator.locks ? navigator.locks.request('tasktap.behaviour', legacyWrite) : legacyWrite();
      });
      if (mounted.current && latest.current === version) show(saved);
    };
    pending = pending.then(write).catch(error => {
      if (!mounted.current) return;
      retrySave.current = () => save(edit);
      report(error instanceof Error ? error.message : String(error));
    });
  };
  const sentence = (i: number, change?: Partial<BriefSentence>) => {
    const original = settings.sentences[i]!;
    save(current => {
      // Sentences have no stored IDs. Refuse an ambiguous edit after another window
      // moves or rewrites this sentence, so a neighbouring instruction is never changed.
      let index = i;
      if (current.sentences[index]?.text !== original.text) {
        const matches = current.sentences.flatMap((s, n) => s.text === original.text ? [n] : []);
        if (matches.length !== 1) throw Error('The start sentence changed in another window.');
        index = matches[0]!;
      }
      return { sentences: current.sentences.flatMap((s, n) => n !== index ? [s] : change ? [{ ...s, ...change }] : []) };
    });
  };
  const words = settings.sentences.filter(s => s.enabled).reduce((count, s) => count + s.text.trim().split(/\s+/).length, 0);
  const size = 'When a task’s size is unclear', send = 'Sending off work', leave = 'When a build leaves its plan';
  const append = () => {
    if (!draft.trim()) return;
    const text = draft.trim();
    save(current => ({ sentences: [...current.sentences, { text, enabled: true }] }));
    focusAfterEdit.current = 'add';
    write(''); add(false);
  };
  return <>
    <Row name={size}><Choice name={size} value={settings.unclear} all={[['just_do_it', 'Do the task'], ['do_it_and_note_it', 'Do the task and leave a note'], ['show_first', 'Show the plan first']]} set={unclear => save(() => ({ unclear }))} /></Row>
    <Row name={send}><Choice name={send} value={settings.send_off} all={[['agents_never', 'Agents never'], ['agents_ask_you', 'Agents ask you'], ['agents_decide', 'Agents decide']]} set={send_off => save(() => ({ send_off }))} /></Row>
    <Row name={leave}><Choice name={leave} value={settings.departure} all={[['finish_and_say_so', 'Finish and say so'], ['stop_and_wait', 'Stop and wait']]} set={departure => save(() => ({ departure }))} /></Row>
    <Row name="Before ending a running session"><Choice name="Before ending a running session" value={pref('before_ending')}
      all={[['countdown', 'Count down 10 s'], ['ask', 'Ask'], ['immediate', 'End at once']]} set={patch => setPref({id:'before_ending', patch})} /></Row>
    <Row name={<span>Told to every agent at its start<span class="v behaviour-words">{words} {words === 1 ? 'word' : 'words'} a run</span></span>}>
      <div ref={group} class="sentence-list">{settings.sentences.map((s, i) => <div class="behaviour-sentence" key={i}>
        <Switch name={s.text} on={s.enabled} set={enabled => sentence(i, { enabled })} />
        <div class="sentence-text"><span aria-hidden="true">{s.text}</span>
        <textarea class="text" rows={1} title={s.text} aria-label={`Start sentence ${i + 1}`} value={editing?.index === i ? editing.text : s.text}
          onInput={e => typeSentence({index:i, text:e.currentTarget.value})}
          onBlur={e => {
            const text = e.currentTarget.value.trim();
            if (text && text !== s.text) sentence(i, { text });
            typeSentence(null);
          }} /></div>
        <button type="button" class="ib remove-sentence" aria-label={`Remove start sentence ${i + 1}`} onClick={() => {
          focusAfterEdit.current = settings.sentences.length > 1 ? Math.min(i, settings.sentences.length - 2) : 'add';
          sentence(i);
        }}><I n="x"/></button>
      </div>)}
      {/* A new sentence is written in a row of the list, its words where the sentences' words start. */}
      {adding && <div class="behaviour-sentence new"><span class="sentence-room" /><input class="text" ref={newSentence} aria-label="New start sentence" value={draft} onInput={e => write(e.currentTarget.value)}
        onKeyDown={e => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); focusAfterEdit.current = 'add'; write(''); add(false); } else if (e.key === 'Enter') { e.preventDefault(); append(); } }} /><span class="sentence-room x" /></div>}
      {/* A focused sentence expands. Keep it open until the click lands, or blur moves the button between pointer-down and release.
          While a sentence is written the key that keeps it stands from the first moment, quiet until there are words. */}
      <button type="button" class={adding && !draft.trim() ? 'btn sentence-add is-off' : 'btn sentence-add'} aria-disabled={adding && !draft.trim()} onMouseDown={e => { if (e.button === 0) e.preventDefault(); }} onClick={() => adding ? append() : add(true)}>{adding ? 'Save sentence' : 'Add a sentence'}</button></div>
    </Row>
    {saveError && <FailedRow keys={<>
      <button type="button" class="btn" onClick={() => retrySave.current?.()}>Save again</button>
      <button type="button" class="btn" onClick={() => { report(''); show(null); retry(n => n + 1); }}>Read settings again</button>
    </>}>Tasktap could not save Behaviour. {saveError}</FailedRow>}
  </>;
}
