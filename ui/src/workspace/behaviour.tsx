// “Settings › Behaviour” keeps the instructions for the next run in the core.
import './behaviour.css';
import { Loading } from '../signs/index.tsx';
import type { BriefSentence } from '../../../core/proto/protocol.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { I } from '../ui.tsx';
import { FailedRow, Switch } from './form.tsx';
import { call } from './model.ts';

// A read after reopening Settings waits for writes from the previous visit.
let pending = Promise.resolve();

export function BehaviourPane() {
  const [settings, show] = useState<BriefSentence[] | null>(null);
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
  }, [settings, adding]);
  const mounted = useRef(false);
  const latest = useRef(0);
  const [saveError, report] = useState('');
  const retrySave = useRef<(() => void) | null>(null);
  useEffect(() => {
    mounted.current = true;
    say('');
    void pending.then(() => call('settings.sentences', {})).then(s => { if (mounted.current) show(s);  }, e => { if (mounted.current) say(e instanceof Error ? e.message : String(e)); });
    return () => { mounted.current = false; };
  }, [attempt]);
  if (!settings) return readError ? <FailedRow keys={<button type="button" class="btn" onClick={() => retry(n=>n+1)}>Read settings again</button>}>{readError}</FailedRow> : <Loading label="Reading behaviour settings" />;
  type Edit = (current: BriefSentence[]) => BriefSentence[];
  const save = (edit: Edit) => {
    const version = ++latest.current;
    report('');
    show(edit(settings));
    const write = async () => {
      const current = await call('settings.sentences', {});
      const saved = await call('settings.sentences', {set:{sentences:edit(current), expected_sentences:current}});
      if (mounted.current && latest.current === version) show(saved);
    };
    pending = pending.then(write).catch(error => {
      if (!mounted.current) return;
      retrySave.current = () => save(edit);
      report(error instanceof Error ? error.message : String(error));
    });
  };
  const sentence = (i: number, change?: Partial<BriefSentence>) => {
    const original = settings[i]!;
    save(current => {
      // Sentences have no stored IDs. Refuse an ambiguous edit after another window
      // moves or rewrites this sentence, so a neighbouring instruction is never changed.
      let index = i;
      if (current[index]?.text !== original.text) {
        const matches = current.flatMap((s, n) => s.text === original.text ? [n] : []);
        if (matches.length !== 1) throw Error('The start sentence changed in another window.');
        index = matches[0]!;
      }
      return current.flatMap((s, n) => n !== index ? [s] : change ? [{ ...s, ...change }] : []);
    });
  };
  const words = settings.filter(s => s.enabled).reduce((count, s) => count + s.text.trim().split(/\s+/).length, 0);
  const append = () => {
    if (!draft.trim()) return;
    const text = draft.trim();
    save(current => [...current, {text, enabled:true}]);
    focusAfterEdit.current = 'add';
    write(''); add(false);
  };
  return <>
    <section class="start-sentences">
      <header><h3>Told to every agent at its start</h3><span>{words} {words === 1 ? 'word' : 'words'} a run</span></header>
      <div ref={group} class="sentence-list">{settings.map((s, i) => <div class="behaviour-sentence" key={i}>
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
          focusAfterEdit.current = settings.length > 1 ? Math.min(i, settings.length - 2) : 'add';
          sentence(i);
        }}><I n="x"/></button>
      </div>)}
      {/* A new sentence is written in a row of the list, its words where the sentences' words start. */}
      {adding && <div class="behaviour-sentence new"><span class="sentence-room" /><input class="text" ref={newSentence} aria-label="New start sentence" value={draft} onInput={e => write(e.currentTarget.value)}
        onKeyDown={e => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); focusAfterEdit.current = 'add'; write(''); add(false); } else if (e.key === 'Enter') { e.preventDefault(); append(); } }} /><span class="sentence-room x" /></div>}
      {/* A focused sentence expands. Keep it open until the click lands, or blur moves the button between pointer-down and release.
          While a sentence is written the key that keeps it stands from the first moment, quiet until there are words. */}
      <button type="button" class={adding && !draft.trim() ? 'btn sentence-add is-off' : 'btn sentence-add'} aria-disabled={adding && !draft.trim()} onMouseDown={e => { if (e.button === 0) e.preventDefault(); }} onClick={() => adding ? append() : add(true)}>{adding ? 'Save sentence' : 'Add a sentence'}</button></div>
    </section>
    {saveError && <FailedRow keys={<>
      <button type="button" class="btn" onClick={() => retrySave.current?.()}>Save again</button>
      <button type="button" class="btn" onClick={() => { report(''); show(null); retry(n => n + 1); }}>Read settings again</button>
    </>}>Align52 could not save Behaviour. {saveError}</FailedRow>}
  </>;
}
