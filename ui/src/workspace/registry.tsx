import { LiveMarks, LivePlaces } from './live-work.tsx';
import { Drawing } from '../drawings/index.tsx';
import { Failed, Loading } from '../signs/index.tsx';
// The registry watches local files. Opening Map code asks for suggestions once per project.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { CodeExcerpt, CodePiece, PlanElement, PlanPage, RegistryEntry } from '../../../core/proto/protocol.ts';
import { readRegistry } from './registry-data.ts';
import { uuid7 } from '../client.ts';
import { agentName, call, pref, records, runs, serves } from '../page.ts';
import { localChoice } from '../model-options.ts';
import { MenuChip } from './form.tsx';
import { writeReview } from './plan-reader.ts';

const key = (c: CodePiece) => JSON.stringify(c);
const name = (c: CodePiece) => c.kind === 'symbol' ? c.path + ' › ' + c.name : c.path;
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

function helperOn() {
  const choices = pref('model_choices');
  if (choices && !choices.jobs.loose_code) return false;
  switch (choices?.helper?.kind) {
    case 'off': return false;
    case 'chatgpt': return pref('chatgpt')?.state === 'signed_in';
    case 'local': return !!pref('own_model');
    default: return pref('chatgpt')?.state === 'signed_in' || !!pref('own_model');
  }
}
export function useRegistry(project: string, ready: boolean) {
  const [entries, setEntries] = useState<RegistryEntry[]>([]);
  const [hints, setHints] = useState<Map<string,string>>(new Map());
  const [error, setError] = useState('');
  const [retry, reload] = useState(0);
  const asked = useRef('');
  const [missingHints, setMissingHints] = useState(new Map<string,string>());
  const generation = useRef(0);
  useEffect(() => {
    let current = true;
    generation.current++; asked.current = ''; setMissingHints(new Map());
    setEntries([]); setHints(new Map()); setError('');
    if (!ready || !serves('registry.map')) return;
    const load = async () => {
      const rows = await readRegistry(project, () => current);
      if (!rows) return;
      setEntries(rows);
    };
    void (async () => {
      let since = await call('registry.watch', { project_id: project, since: null });
      while (current) {
        try { await load(); }
        catch (e) { if ((e as {code?:string}).code === 'conflict') continue; throw e; }
        if (current) since = await call('registry.watch', { project_id: project, since });
      }
    })().catch(e => { if (current) setError(message(e).replace(/^Error: /, '')); });
    return () => { current = false; generation.current++; };
  }, [project, ready, retry]);
  async function suggest(piece?: CodePiece) {
    if (!helperOn()) {
      if (piece) throw Error('The code suggestion helper is unavailable in Settings › Models.');
      return;
    }
    if (!piece && asked.current === project) return;
    const request = generation.current;
    const pieces = piece ? [piece] : entries.filter(r => r.ownership.kind === 'no_part_yet').map(r => r.code);
    if (!pieces.length) return;
    asked.current = project;
    for (let start = 0; start < pieces.length && request === generation.current; start += 64) {
      const batch = pieces.slice(start, start + 64);
      try {
        const found = await call('helper.part', {project_id:project, pieces:batch});
        if (request !== generation.current) return;
        if (found) setHints(old => new Map([...old, ...found.map(h => [key(h.code), h.part] as const)]));
        setMissingHints(old => {
          const next = new Map(old);
          for (const code of batch) next.delete(key(code));
          return next;
        });
      } catch (error) {
        if (request === generation.current) setMissingHints(old => new Map([...old, ...batch.map(code => [key(code), message(error)] as const)]));
      }
    }
  }
  return { entries, hints, missingHints, error, suggest, again: () => reload(n => n + 1) };
}
export type CodeRegistry = ReturnType<typeof useRegistry>;
const owner = (r: RegistryEntry) => r.ownership.kind === 'no_part_yet' ? '' : r.ownership.at;
export function ownedBy(rows: RegistryEntry[], page: PlanPage, part: string) {
  const parents = new Map(page.items.map(({element:e}) => [e.key, 'part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : null]));
  return rows.filter(row => {
    const seen = new Set<string>();
    let at = owner(row);
    while (at && !seen.has(at)) {
      if (at === part) return true;
      seen.add(at);
      at = parents.get(at) || '';
    }
    return false;
  });
}

function Source({project, code, entries}: {project:string; code: CodePiece; entries:RegistryEntry[]}) {
  const [value, show] = useState<CodeExcerpt | null>(null);
  const [error, say] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void call('registry.show', {project_id:project, code}).then(result => {
      if (current) { show(result); say(''); }
    }, e => { if (current) { show(null); say('Align52 could not read ' + code.path + '. ' + message(e)); } });
    return () => { current = false; };
  }, [project, key(code), entries, attempt]);
  if (error) return <Failed>{error} <button class="btn" onClick={() => retry(n => n+1)}>Read code again</button></Failed>;
  if (!value) return <Loading label="Reading code" />;
  return <div class="registry-source">{code.kind === 'symbol' && <b>Line {value.first_line}</b>}<pre>{value.text}</pre></div>;
}

export function RegistryRows({registry, page, part, all = false, changes = false}: {registry: CodeRegistry; page: PlanPage; part?: PlanElement; all?: boolean; changes?: boolean}) {
  const {entries, hints} = registry;
  const project = page.project_id;
  const [expanded, open] = useState(all);
  const [limit, more] = useState(30);
  const [excerpt, read] = useState('');
  const [issue, say] = useState('');
  const [busy, setBusy] = useState('');
  const lock = useRef(false);
  const act = async (label: string, work: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true; setBusy(label); say('');
    try { await work(); } catch (e) { say(message(e)); }
    finally { lock.current = false; setBusy(''); }
  };
  const loose = !part && !changes;
  useEffect(() => {
    if (loose && expanded && entries.length) void registry.suggest();
  }, [project, loose, expanded, entries, helperOn()]);
  const heading = all ? 'Files' : part ? 'Code' : changes ? 'Changed outside Align52' : 'No part yet';
  const rows = all ? entries : part ? ownedBy(entries, page, part.key) : entries.filter(e => changes ? e.ownership.kind === 'changed_outside' : !owner(e));
  const outside = rows.filter(r => r.ownership.kind === 'changed_outside');
  const parts = page.items.map(i => i.element).filter(e => e.body.kind === 'part');
  const map = (code: CodePiece, at: string) => act(key(code), () => call('registry.map', {project_id: project, code, at}));
  const agentMenu = (label:string, at?: string) => {
    const changed = outside.filter(r => owner(r) === at);
    const folder = JSON.stringify(records.projects.get(project)?.folder);
    const prompt = at
      ? 'Review the plan element ' + JSON.stringify(at) + ' with the current code in ' + changed.map(r => name(r.code)).join(', ') + '. Read the plan, the current source in the main project folder ' + folder + ' and its uncommitted changes. Write the revised text with align52 project change <element> --says <sentence>. The change holds at once.'
      : 'Read the project plan and run align52 project unmapped. Map these files to their elements with align52 project map <path> --at <element>. Map a shared folder with a trailing slash.';
    const task = at ? 'Review ' + (page.items.find(i => i.element.key === at)?.element.name ?? at) : 'Map code to parts';
    const start = (agent: string, local?: ReturnType<typeof localChoice>) => act('agent', () => call('thought.capture', {id:uuid7(), project_id:project, source:'generated', work_at:at ? {at,word:'reading'} : undefined, strokes:[], text:task + '\n' + prompt, agent, ...local}));
    const items: {text:string; do:()=>void}[] = [];
    if (at && helperOn()) items.push({text:'Helper', do:() => void act('helper', async () => {
      const result = await writeReview(project, at, page.rev);
      if (!result) throw new Error('The helper is off.');
    })});
    for (const agent of records.agents.values()) {
      if (!runs(agent)) continue;
      if (agent.id !== 'claude') items.push({text:agentName(agent.id), do:() => void start(agent.id)});
      const local = localChoice(agent.id);
      if (local) items.push({text:agentName(agent.id) + ' on ' + local.model, do:() => void start(agent.id,local)});
    }
    if (!items.length) return null;
    return <MenuChip name={label} value={label} options={items.map(o=>({value:o.text,label:o.text}))}
      choose={who=>items.find(i=>i.text===who)?.do()} />;
  };
  const place=part ? 'code:'+part.key : '';
  const working=useContext(LivePlaces).has(place);
  if (!rows.length && (!registry.error || changes) && !working) return null;
  const owners = [...new Set(outside.map(owner))];
  const allUnmapped = loose && rows.length > 0 && rows.every(row => !owner(row));
  return <section class={'plan-group registry' + (busy ? ' changing' : '')} aria-label={heading} data-registry-part={part?.key}>
    {part && <LiveMarks at={place}/>}
    <header>{part && <Drawing name="connection"/>}<h2>{heading}</h2>{rows.length > 0 && <span>{rows.length}</span>}
      {rows.length > 0 && <button class="btn" aria-expanded={expanded} onClick={() => open(!expanded)}>{expanded ? 'Hide code' : loose ? 'Map code' : 'Show code'}</button>}
    </header>
    {owners.map(at => <div key={at} class="plan-actions">{!changes && <span class="plan-status">Changed outside Align52</span>}
      {!busy && agentMenu(owners.length > 1 ? 'Review ' + (page.items.find(i=>i.element.key===at)?.element.name ?? at) : 'Review',at)}</div>)}
    {registry.error && <Failed>{registry.error} <button class="btn" onClick={registry.again}>Read code again</button></Failed>}
    {issue && <Failed>{issue}</Failed>}
    {expanded && rows.length > 0 && <>
      {loose && parts.length > 0 && agentMenu('Map with agent')}
      {allUnmapped ? <div class="unmapped-head"><span>Source file</span><span>Part</span></div> : <div class="registry-columns registry-head"><span>Path</span><span>Part</span><span>Last change</span></div>}
      {rows.slice(0,limit).map(({code,ownership}) => {
        const id = key(code), likely = hints.get(id);
        const title = parts.find(p => p.key === likely)?.name;
        return <div key={id} class={'plan-row' + (allUnmapped ? ' unmapped-row' : '') + (busy === id ? ' changing' : '')}>
          <div class="registry-columns"><button class="btn registry-path" title={name(code)} aria-label={name(code)} onClick={() => read(excerpt === id ? '' : id)}><span class="dir">{name(code).slice(0,name(code).lastIndexOf('/')+1)}</span><span class="leaf">{name(code).slice(name(code).lastIndexOf('/')+1)}</span></button>
          {!allUnmapped && <><span title={ownership.kind === 'no_part_yet' ? 'No part yet' : page.items.find(i => i.element.key === ownership.at)?.element.name}>{ownership.kind === 'no_part_yet' ? 'No part yet' : page.items.find(i => i.element.key === ownership.at)?.element.name}</span>
          <span class={ownership.kind === 'changed_outside' ? 'plan-status' : ''}>{ownership.kind === 'changed_outside' ? 'Outside edit'
            : ownership.kind === 'with_part' && ownership.last_session ? (records.sessions.has(ownership.last_session) ? 'By ' + agentName(records.sessions.get(ownership.last_session)!.agent) : 'In Align52')
            : ownership.kind === 'with_part' && ownership.agreed_hash ? 'As agreed' : ''}</span></>}</div>
          <div class="plan-actions">
          {loose && !owner({code,ownership}) && <>{likely && title && <button class="key" disabled={!!busy} onClick={() => void map(code,likely)}>Use {title}</button>}
            {!busy && parts.length>0 && <MenuChip name="Choose part" value="Choose part" options={parts.map(p=>({value:p.key,label:p.name}))} choose={at=>void map(code,at)}/>}</>}
          </div>
          {loose && ownership.kind === 'no_part_yet' && registry.missingHints.has(id) && <Failed>The helper could not suggest a part for {code.path}. {registry.missingHints.get(id)} <button class="btn" onClick={() => void act(id, () => registry.suggest(code))} disabled={busy === id}>Ask for a suggestion</button></Failed>}
          {excerpt === id && <Source project={project} code={code} entries={entries} />}
        </div>;
      })}
      {rows.length > limit && <button class="btn" onClick={() => more(n => n+30)}>Show more code</button>}
    </>}
  </section>;
}
