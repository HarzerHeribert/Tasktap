// “Frames”, change 15. The transparent window has a hit area only on its
// count. A held capture shortcut records a task without taking the keyboard.
import '../tokens.css';
import '../parts.css';
import './notch.css';
import { listen } from '@tauri-apps/api/event';
import { render } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { uuid7 } from '../client.ts';
import { waitingTerminals, returnedTasks } from '../terminal-notices.ts';
import { begin, cancel, end, follow, live, loudness, mine, talk } from '../speech/record.ts';
import { call, client, fail, onRedraw, openQuestions, pref, records, recordsFailed, recordsIn, redraw } from '../page.ts';
import { Level } from '../ui.tsx';

let geom = {width: 0, height: 32, cutout: false, offset: 0, wing: 0, corner: 0, inspectNeeds: false};
const workspace = (at: string) => void call('host.show', {surface:'workspace', at}).catch(fail);
let timer: number | undefined, held = false, speaking = false;
function voiceDown() {
  if (held) return;
  held = true;
  timer = window.setTimeout(() => {
    speaking = true;
    if (talk.id) cancel();
    const project = records.projects.get(localStorage.getItem('tasktap.lastProject') ?? '');
    void begin({kind:'thought',id:uuid7(),text:'',source:'voice',strokes:[],
      ...(project?.kind === 'folder' && project.open ? { project_id:project.id } : { mode:'note' })}, null);
  }, 180);
}
function voiceUp() {
  if (!held) return;
  clearTimeout(timer);
  held = false;
  if (speaking) {
    end();
    if (talk.said) workspace('settings:voice');
  } else workspace('capture:new-task');
  speaking = false;
  redraw();
}

function App() {
  const [, tick] = useState(0);
  onRedraw(() => tick(n => n + 1));
  useLayoutEffect(() => {document.documentElement.dataset.text = pref('text_size');}, [pref('text_size')]);
  const ref = useRef<HTMLElement>(null);
  const sent = useRef('');
  const prompts = waitingTerminals();
  const count = prompts.size;
  const result = returnedTasks()[0];
  const question = prompts.values().next().value;
  const recording = live() || talk.asking;
  const project = records.projects.get(localStorage.getItem('tasktap.lastProject') ?? '');
  const label = project?.open ? project.name : 'For later';
  const height = Math.max(24, geom.height);
  useLayoutEffect(() => {
    const width = ref.current?.offsetWidth ?? 0;
    // Measure the complete label even before the host has made room for it.
    const words = recording ? ref.current?.lastElementChild : null;
    const content = width + (words ? words.scrollWidth - words.clientWidth : 0);
    const wing = recording ? Math.min(160, content) : geom.cutout ? width : 0;
    const left = geom.cutout ? (geom.width - 2*geom.wing)/2 : -width/2;
    const right = left + width;
    const hit = (count || result) && !recording ? [left,0,right,0,right,height,left,height] : [];
    const args = { wing, hit };
    const key = JSON.stringify(args);
    if (geom.width && key !== sent.current) {
      sent.current = key;
      void call('host.notch',args).catch(fail);
    }
  });
  const anchor = geom.offset + (geom.cutout ? (geom.width - geom.wing*2)/2 : 0);
  const style = {'--housing-corner':geom.corner+'px', top:0, height:height+'px', left:'calc(50% + '+anchor+'px)',
    maxWidth: recording && geom.cutout ? 'min(160px, calc(50% - '+anchor+'px))' : undefined,
    transform: geom.cutout ? undefined : 'translateX(-50%)'};
  if (recording) return <span class="notch-voice" data-cutout={geom.cutout || undefined} style={style} ref={el => {ref.current=el;}} role="status"><Level l={loudness()} /><span title={label}>{label}</span></span>;
  if (!question && !result) return null;
  return <span class="notch-count" data-cutout={geom.cutout || undefined} style={style} ref={el => { ref.current=el; }}>
    {question && <button class="prompt-count" title={count === 1 ? '1 terminal waits' : count + ' terminals wait'} aria-label="Open waiting terminal"
      onClick={() => workspace('question:'+question.id)}>{count}</button>}
    {result && <button class="result-count" title={result.text} aria-label={'Open result for '+result.text} onClick={() => workspace('report:'+result.id)}>Result</button>}
  </span>;
}
records.onchange = () => { follow(); if (mine()?.phase === 'failed') { cancel(); workspace('settings:voice'); } redraw(); };
void listen<typeof geom & {do:string}>('ui', ({payload}) => {
  switch (payload.do) {
    case 'geometry': geom = {...geom,...payload}; redraw(); break;
    case 'capture-down': voiceDown(); break;
    case 'capture-up': voiceUp(); break;
    case 'capture': workspace('capture:new-task'); break;
    case 'answer': { const q = waitingTerminals().values().next().value; if (q) workspace('question:'+q.id); break; }
  }
});
render(<App />, document.body);
Object.assign(window, { __records:records, __speech:{talk,live} });
void client.sub(['glance','thoughts','questions','results','sessions','terminals','projects','prefs','dictations'], records)
  .then(() => (recordsIn(),redraw(),call('host.notch',{}))).catch(e => (recordsFailed(e),fail(e)));
