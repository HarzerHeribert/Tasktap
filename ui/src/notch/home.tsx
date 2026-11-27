import { Failed } from '../signs/index.tsx';
// The notch open with nothing asking: the newest result the person has not seen, with Keep and Discard when it ran in
// its own copy of the project; what runs and what else finished, one line each; and the capture line, first when the
// capture shortcut opened it.
import type { Thought } from '../../../core/proto/protocol.ts';
import { homeFigures, needsCount, planNeeds, projectOfResult, questionProject, resultNeeds } from '../home-data.ts';
import { useEffect, useState } from 'preact/hooks';
import { Capture } from '../capture.tsx';
import { usePackageReturn } from '../workspace/package-activity.ts';
import { plain } from '../workspace/markdown.ts';
import { talk } from '../speech/record.ts';
import { lost, next, pending, running, settle, settling, Status, Told } from '../changes.tsx';
import { Answer as Act, Seat, type State, elapsed, plural, when } from '../ui.tsx';
import { call, endedSays, fail, openQuestions, redraw, projectName, records, resultOf, title, ui, unheard, why } from './model.ts';
import { fold, peek } from './panel.ts';

/** The notch's hooks into the shared capture line, here and under a question. */
// The question about a task a model would have placed, with the agreement to what was sent before, leads to Settings.

export const hooks = {
  // After the folder panel the notch takes the keyboard back.
  picked: () => void call('host.notch', { open: true, key: true }),
  // Started: the notch has done its job unless the person is doing something else in it.
  started: () => ui.mode === 'pinned' && !ui.inside && !openQuestions().length && fold(),
  // An agent is signed in from the workspace window, where the same ring leads to it.
  agents: () => void call('host.show', { surface: 'workspace' }).then(fold, fail),
  // A speech service is chosen in the workspace's Settings, at Speech.
  speech: () => void call('host.show', { surface: 'workspace', at: 'settings:voice' }).then(fold, fail),
};

const stateOf = (t: Thought): State =>
  t.status === 'working' || t.status === 'routed' ? 'working' : t.status === 'failed' ? 'failed' : t.status === 'done' ? (t.read || unheard(t) ? 'ended' : 'ready') : 'ended';

function Row({ t }: { t: Thought }) {
  const s = t.session_id ? records.sessions.get(t.session_id) : undefined;
  const live = t.status === 'working' || t.status === 'routed';
  // Placed and held: it starts once its hold ends, or waits for Return where none runs (a model was torn).
  const fact = t.status === 'routed' ? (t.hold_until ? 'Starting soon' : 'Waits for you') : live ? s?.activity.at(-1) : t.status === 'failed' ? why(t) : unheard(t) ? endedSays(t) : plain(resultOf(t)?.summary ?? '');
  return (
    <button type="button" class="row" data-status={t.status} title={[t.text, fact].filter(Boolean).join('\n')} disabled={!t.session_id}
      onClick={() => t.session_id && peek(t.session_id)}>
      <Seat agent={t.agent} s={stateOf(t)} />
      <span class="t">{title(t)}</span>
      <span class="x">{fact}</span>
      <time>{live ? elapsed(t.created) : when(t.updated)}</time>
    </button>
  );
}

/** A result: the thought, its summary, its changes, and what can be done with it. */
function Result({ t }: { t: Thought }) {
  const [asking, ask] = useState<'' | 'keep' | 'discard'>('');
  const { run: packageRun, line: packageLine } = usePackageReturn(t);
  const r = resultOf(t);
  const changes = pending(t) ? t : null;
  const s = settling.get(t.id);
  const busy = s?.step === 'stopping' || s?.step === 'settling';
  const open = () => packageRun?.result ? void call('host.show',{surface:'workspace',at:'report:'+t.id}).then(fold,fail) : t.session_id && peek(t.session_id);
  const main = changes && next(changes);
  const discard = () => ask('discard');
  const keep = () => (!main?.keep ? discard() : running(changes!) ? ask('keep') : void settle(changes!, true));
  const confirm = () => {
    if (!changes) return;
    void settle(changes, asking === 'keep');
    ask('');
  };
  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).matches('input') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (asking && k === 'enter') confirm();
    else if (asking && k === 'escape') ask('');
    else if (!asking && changes && !busy && k === 'enter' && !(e.target as HTMLElement).closest('button')) keep();
    else if (!asking && main?.keep && !busy && k === 'd') discard();
    else if (!asking && k === 'o') open();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <section class="result" tabIndex={-1} data-result={t.id} data-keys onKeyDown={keys}>
      {t.status === 'failed' ? <Failed class="ctx">Failed</Failed> : <p class="ctx">{unheard(t) ? 'Ended' : 'Result'}</p>}
      <p class="qp">{(packageRun && records.sessions.get(t.session_id ?? '')?.name) || title(t)}</p>
      {packageLine ? <p class="sum">{packageLine}</p> : (t.status === 'failed' || unheard(t) || r?.summary) && <p class="sum">{t.status === 'failed' ? `${why(t)}${r?.summary ? `: ${plain(r.summary)}` : ''}` : unheard(t) ? endedSays(t) : plain(r!.summary)}</p>}
      {t.workdir && t.workdir.changes !== 'none' && <p class="status"><Status t={{ ...t, workdir: t.workdir }} /></p>}
      {changes && <Told t={changes} />}
      {asking ? (
        <div class="confirm">
          <p>{asking === 'keep' ? 'The session is still running. Stop it and keep its changes?' : `${running(changes!) ? 'Stop the session and discard? ' : 'Discard? '}${lost(changes!)}`}</p>
          <div class="qa">
            <Act k="↩" label={asking === 'keep' ? 'Stop and keep' : main?.keep ? 'Discard' : 'Remove the copy'} primary={asking === 'keep'} danger={asking === 'discard'} onClick={confirm} />
            <Act k="esc" label="Cancel" onClick={() => ask('')} />
          </div>
        </div>
      ) : (
        <div class="qa">
          {main && !busy && <Act k="↩" label={main.label} primary onClick={keep} />}
          {main?.keep && !busy && <Act k="D" label="Discard" onClick={discard} />}
          {t.session_id && <Act k="O" label="Open" onClick={open} />}
        </div>
      )}
    </section>
  );
}

export function Home() {
  const [selected, select] = useState('');
  const results = resultNeeds();
  // A retry can turn a selected result back into running work (“Home”).
  const picked = records.thoughts.get(selected);
  const top = picked && (picked.status === 'done' || picked.status === 'failed') ? picked : results[0];
  const first = ui.capturing || !!talk.id || talk.asking;
  const shown = !first ? top : undefined;
  // Mark only the result actually shown. Other projects may have returned while
  // the notch was open, and their results still need the person (“Home”).
  useEffect(() => {
    if (!shown || shown.read || ui.mode === 'closed') return;
    const timer = setTimeout(() => {
      select(shown.id);
      void call('thought.read', { id: shown.id }).catch(fail);
    }, 1200);
    return () => clearTimeout(timer);
  }, [shown?.id, shown?.read, ui.mode]);
  const questions = openQuestions(), plans = planNeeds(), waiting = homeFigures.value?.waiting_agents;
  const working = [...records.thoughts.values()].filter(t => t.status === 'working');
  const capture = <div class="capture-block"><Capture {...hooks} asks /></div>;
  const choose = (id: string) => { ui.capturing = false; select(id); redraw(); };
  return <div class="view">
    <header class="band"><span>{shown ? projectName(projectOfResult(shown)) : 'Needs you'}</span>
      <time>{needsCount()} {needsCount() === 1 ? 'needs' : 'need'} you</time></header>
    <div class="pad">
      {first && capture}
      {shown && <Result key={shown.id} t={shown} />}
      <div class="rows notch-needs">
        {questions.map(q => <button class="row" key={q.id} onClick={() => {
          ui.question = q.id; ui.view = 'answer'; ui.capturing = false; redraw();
        }}><Seat s="asks" agent={records.sessions.get(q.session_id ?? '')?.agent}/><b>{questionProject(q) ? projectName(questionProject(q)) : 'Project question'}</b><span>{q.prompt}</span><em>Answer</em></button>)}
        {plans.map(({project,row}) => <button class="row" key={project + row.key} onClick={() =>
          void call('host.show', { surface:'workspace', at:'review:' + project + '/' + row.key }).then(fold,fail)}>
          <Seat s="asks" agent={row.agent ?? undefined}/><b>{projectName(project)}</b><span>{row.title}</span><em>{row.kind==='picture'?'Look':row.kind==='question'?'Answer':'Read'}</em></button>)}
        {results.filter(t => t.id !== shown?.id).map(t => <button class="row" key={t.id} onClick={() => choose(t.id)}>
          <Seat agent={t.agent} s="ready"/><b>{projectName(projectOfResult(t))}</b><span>{title(t)}</span><em>Result</em></button>)}
      </div>
      {waiting !== undefined && waiting > 0 && <p class="ctx">{plural(waiting,'agent waiting on you','agents waiting on you')}</p>}
      {working.length > 0 && <div class="rows">{working.slice(0,4).map(t => <Row key={t.id} t={t} />)}</div>}
      {!first && capture}
    </div>
  </div>;
}
