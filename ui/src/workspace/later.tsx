// “The workspace”. Saved thoughts and finished tasks share a sidebar destination.
import { useEffect, useState } from 'preact/hooks';
import { Failed, Loading } from '../signs/index.tsx';
import { I, when } from '../ui.tsx';
import { call, fail, open, projectName, records, resultOf, title } from './model.ts';
import { older, past } from './past.ts';

export function EmptyWindow() {
  return <section class="empty-window"><h1>{[...records.projects.values()].some(p => p.open && p.kind === 'folder') ? 'No project in this window' : 'No project open'}</h1>
    <button class="key" onClick={() => open({kind:'open-workspace'})}><I n="ret"/>Open a folder…</button></section>;
}

export function ForLater() {
  const [query, search] = useState('');
  const [selected, select] = useState('');
  const saved = [...records.thoughts.values()].filter(t => t.mode === 'note' && t.phase === 'captured')
    .sort((a,b) => b.created - a.created);
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  // Live records supersede an archived copy, including a task that has since restarted.
  const all = new Map(past.thoughts.map(t => [t.id,t]));
  for (const [id,t] of records.thoughts) all.set(id,t);
  const finished = [...all.values()].filter(t => t.mode !== 'note' && (t.status === 'done' || t.status === 'failed'))
    .filter(t => words.every(w => [t.text, projectName(t.project_id), resultOf(t)?.summary].join(' ').toLocaleLowerCase().includes(w)))
    .sort((a,b) => b.updated - a.updated);
  useEffect(() => {
    if (words.length && past.more && !past.loading && !past.error) void older();
  }, [query,past.loading,past.more,past.error,past.before,past.after]);
  return <section class="saved-tasks" aria-label="For later">
    <label class="find"><I n="search"/><input id="find-thought" type="search" placeholder="Find finished tasks" aria-label="Find finished tasks"
      value={query} onInput={e => search(e.currentTarget.value)} /></label>
    {words.length ? <>
      {finished.map(t => <button class="saved-row" data-thought={t.id} key={t.id} title={title(t)} onClick={() => open({kind:'review',thought:t.id,report:true})}>
        <span>{title(t)}</span><time>{when(t.updated)}</time></button>)}
      {past.loading && <Loading local label="Finding finished tasks"/>}
      {past.error && <Failed>{past.error} <button class="btn" onClick={() => void older()}>Find again</button></Failed>}
      {!finished.length && !past.more && <p>No finished tasks match “{query.trim()}”.</p>}
    </> : saved.length ? saved.map(t => <div class="saved-row" key={t.id} data-thought={t.id}>
      <button class="saved-title" title={title(t)} aria-expanded={selected === t.id} onClick={() => select(selected === t.id ? '' : t.id)}>{title(t)}</button>
      {selected === t.id ? <><button class="btn" onClick={() => open({kind:'send',thought:t.id})}>Send to project…</button>
        <button class="btn" onClick={() => void call('delete',{c:'thoughts',id:t.id}).catch(fail)}>Drop</button></> : <time>{when(t.created)}</time>}
    </div>) : <p>No saved tasks.</p>}
  </section>;
}
