// “Frames”, change 15. The transparent window has a hit area only on its
// count. A held capture shortcut records a task without taking the keyboard.
import '../tokens.css';
import '../parts.css';
import './notch.css';
import { listen } from '@tauri-apps/api/event';
import { render } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { uuid7 } from '../client.ts';
import { needsCount, planNeeds, resultNeeds, useHomeData } from '../home-data.ts';
import { begin, cancel, end, follow, live, loudness, mine, talk } from '../speech/record.ts';
import { call, client, fail, onRedraw, openQuestions, pref, records, recordsFailed, recordsIn, redraw } from '../page.ts';
import { Level } from '../ui.tsx';

let geom = {width: 0, height: 32, cutout: false, offset: 0, wing: 0, corner: 0, inspectNeeds: false};
const workspace = (at: string) => void call('host.show', {surface:'workspace', at}).catch(fail);
function firstNeed() {
  const question = openQuestions()[0];
  if (question) return 'question:' + question.id;
  const plan = planNeeds()[0];
  if (plan) return 'review:' + plan.project + '/' + plan.row.key;
  const result = resultNeeds()[0];
  return result && 'report:' + result.id;
}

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
  useHomeData();
  const [, tick] = useState(0);
  onRedraw(() => tick(n => n + 1));
  useLayoutEffect(() => {document.documentElement.dataset.text = pref('text_size');}, [pref('text_size')]);
  const ref = useRef<HTMLElement>(null);
  const sent = useRef('');
  const count = needsCount();
  const recording = live() || talk.asking;
  const project = records.projects.get(localStorage.getItem('tasktap.lastProject') ?? '');
  const label = project?.open ? project.name : 'For later';
  const at = firstNeed();
  const attention = count === 1 ? '1 item needs attention' : count + ' items need attention';
  const height = Math.max(24, geom.height);
  useLayoutEffect(() => {
    const width = ref.current?.offsetWidth ?? 0;
    // Measure the complete label even before the host has made room for it.
    const words = recording ? ref.current?.lastElementChild : null;
    const content = width + (words ? words.scrollWidth - words.clientWidth : 0);
    const wing = recording ? Math.min(160, content) : geom.cutout ? width : 0;
    const left = geom.cutout ? (geom.width - 2*geom.wing)/2 : -width/2;
    const right = left + width;
    const hit = count && !recording ? [left,0,right,0,right,height,left,height] : [];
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
  // “Frames”, change 15. The debug host can expand its fixture to inspect the records behind the count.
  // The desktop opens an item in the workspace when the person presses the count.
  const inspection = geom.inspectNeeds && count > 0 && <ul class="notch-needs" style={{top:height+'px'}} aria-label="Needs you">
    {openQuestions().map(q=><li key={q.id}>{q.prompt}</li>)}
    {planNeeds().map(({project,row})=><li key={project+'/'+row.key}>{row.title}</li>)}
    {resultNeeds().map(t=><li key={t.id}>{t.text}</li>)}
  </ul>;
  return count && at ? <><button class="notch-count" data-cutout={geom.cutout || undefined} style={style} ref={el => {ref.current=el;}} title={attention} aria-label={'Open next item. '+attention} onClick={() => workspace(at)}>{count}</button>{inspection}</> : null;
}
records.onchange = () => { follow(); if (mine()?.phase === 'failed') { cancel(); workspace('settings:voice'); } redraw(); };
void listen<typeof geom & {do:string}>('ui', ({payload}) => {
  switch (payload.do) {
    case 'geometry': geom = {...geom,...payload}; redraw(); break;
    case 'capture-down': voiceDown(); break;
    case 'capture-up': voiceUp(); break;
    case 'capture': workspace('capture:new-task'); break;
    case 'answer': { const at = firstNeed(); if (at) workspace(at); break; }
  }
});
render(<App />, document.body);
Object.assign(window, { __records:records, __speech:{talk,live} });
void client.sub(['glance','thoughts','questions','results','sessions','projects','prefs','dictations'], records)
  .then(() => (recordsIn(),redraw(),call('host.notch',{}))).catch(e => (recordsFailed(e),fail(e)));
