// “The code registry”. The page watches local changes. Only opening the project or
// choosing a helper action asks a model. A suggestion always waits for a choice.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CodeExcerpt, CodePiece, PlanElement, PlanPage, RegistryEntry, RegistryPage } from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { agentName, call, pref, records, runs, serves } from '../page.ts';
import { localChoice } from '../model-options.ts';
import { popup, type Item } from './menu.ts';

const key = (c: CodePiece) => JSON.stringify(c);
const name = (c: CodePiece) => c.kind === 'symbol' ? c.path + ' › ' + c.name : c.path;
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

function helperOn() {
  const choices = pref('model_choices');
  if (choices && !choices.jobs.loose_code) return false;
  switch (choices?.helper?.kind) {
    case 'off': return false;
    case 'chatgpt': return !!pref('chatgpt');
    case 'local': return !!pref('own_model');
    default: return !!pref('chatgpt') || !!pref('own_model');
  }
}
export function useRegistry(project: string, ready: boolean) {
  const [entries, setEntries] = useState<RegistryEntry[]>([]);
  const [hints, setHints] = useState<Map<string,string>>(new Map());
  const [error, setError] = useState('');
  const [retry, reload] = useState(0);
  const asked = useRef('');
  useEffect(() => {
    let current = true;
    setEntries([]); setHints(new Map()); setError('');
    if (!ready || !serves('registry.map')) return;
    const load = async () => {
      const rows: RegistryEntry[] = [];
      let cursor: string | null = null;
      do {
        const result: RegistryPage = await call('registry.read', { project_id: project, cursor });
        if (!current) return;
        rows.push(...result.entries);
        cursor = result.next;
      } while (cursor);
      setEntries(rows);
      if (asked.current === project) return;
      asked.current = project;
      const pieces = rows.filter(r => r.ownership.kind === 'no_part_yet').map(r => r.code);
      if (helperOn() && pieces.length) {
        void (async () => {
          for (let start = 0; start < pieces.length && current; start += 64) {
            const found = await call('helper.part', { project_id: project, pieces: pieces.slice(start, start + 64) });
            if (!found || !current) return;
            setHints(old => new Map([...old, ...found.map(h => [key(h.code), h.part] as const)]));
          }
        })().catch(() => {}); // Manual mapping remains available if the model is offline.
      }
    };
    void (async () => {
      let since = await call('registry.watch', { project_id: project, since: null });
      while (current) {
        try { await load(); }
        catch (e) { if ((e as {code?:string}).code === 'conflict') continue; throw e; }
        if (current) since = await call('registry.watch', { project_id: project, since });
      }
    })().catch(e => { if (current) setError(message(e)); });
    return () => { current = false; };
  }, [project, ready, retry]);
  return { entries, hints, error, again: () => reload(n => n + 1) };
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
  useEffect(() => {
    let current = true;
    void call('registry.show', {project_id:project, code}).then(result => {
      if (current) { show(result); say(''); }
    }, e => { if (current) { show(null); say(message(e)); } });
    return () => { current = false; };
  }, [project, key(code), entries]);
  if (error) return <p role="alert">{error}</p>;
  if (!value) return <div class="plan-skeleton" aria-label="Reading code" />;
  return <div class="registry-source">{code.kind === 'symbol' && <b>Line {value.first_line}</b>}<pre>{value.text}</pre></div>;
}

export function RegistryRows({registry, page, part, changes = false}: {registry: CodeRegistry; page: PlanPage; part?: PlanElement; changes?: boolean}) {
  const {entries, hints} = registry;
  const project = page.project_id;
  const [expanded, open] = useState(false);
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
  const heading = part ? 'Code' : changes ? 'Changed outside Tasktap' : 'No part yet';
  const rows = part ? ownedBy(entries, page, part.key) : entries.filter(e => changes ? e.ownership.kind === 'changed_outside' : !owner(e));
  const outside = rows.filter(r => r.ownership.kind === 'changed_outside');
  const parts = page.items.map(i => i.element).filter(e => e.body.kind === 'part');
  const map = (code: CodePiece, at: string) => act(key(code), () => call('registry.map', {project_id: project, code, at}));
  const pickPart = (e: MouseEvent, code: CodePiece) => popup(e, parts.map(p => ({text:p.name, do:() => void map(code,p.key)})), e.currentTarget as Element);
  const pickAgent = (e: MouseEvent, at?: string) => {
    const changed = outside.filter(r => owner(r) === at);
    const folder = JSON.stringify(records.projects.get(project)?.folder);
    const prompt = at
      ? 'Reconcile the plan element ' + JSON.stringify(at) + ' with the current code in ' + changed.map(r => name(r.code)).join(', ') + '. Read the plan, the current source in the main project folder ' + folder + ' and its uncommitted changes. Propose the revised text with tasktap project propose change <element> --says <sentence>.'
      : 'Read the project plan and run tasktap project unmapped. Map these files to their elements with tasktap project map <path> --at <element>. Map a shared folder with a trailing slash.';
    const start = (agent: string, local?: ReturnType<typeof localChoice>) => act('agent', () => call('thought.capture', {id:uuid7(), project_id:project, source:'typed', strokes:[], text:prompt, agent, ...local}));
    const items: Item[] = [];
    if (at && helperOn()) items.push({text:'Helper', do:() => void act('helper', async () => {
      const result = await call('registry.reconcile', {project_id:project, at, if_rev:page.rev});
      if (!result) throw new Error('The helper is off.');
    })});
    for (const agent of records.agents.values()) {
      if (!runs(agent)) continue;
      if (agent.id !== 'claude') items.push({text:agentName(agent.id), do:() => void start(agent.id)});
      const local = localChoice(agent.id);
      if (local) items.push({text:agentName(agent.id) + ' on ' + local.model, do:() => void start(agent.id,local)});
    }
    if (!items.length) { say('No agent is available for this project.'); return; }
    void popup(e, items, e.currentTarget as Element);
  };
  if (!rows.length && (!registry.error || changes)) return null;
  const owners = [...new Set(outside.map(owner))];
  return <section class="plan-group registry" aria-label={heading} data-registry-part={part?.key}>
    <header><h2>{heading}</h2><span>{rows.length}</span>
      <button class="btn" aria-expanded={expanded} onClick={() => open(!expanded)}>{expanded ? 'Hide code' : loose ? 'Map code' : 'Show code'}</button>
    </header>
    {owners.map(at => <div key={at} class="plan-actions">{!changes && <span class="plan-status">Changed outside Tasktap</span>}
      <button class="key" disabled={!!busy} onClick={e => pickAgent(e,at)}>{owners.length > 1 ? 'Reconcile ' + (page.items.find(i => i.element.key === at)?.element.name ?? at) : 'Reconcile'}</button></div>)}
    {registry.error && <p role="alert">{registry.error} <button class="btn" onClick={registry.again}>Read code again</button></p>}
    {issue && <p role="alert">{issue}</p>}
    {expanded && <>
      {loose && <button class="btn" disabled={!!busy} onClick={e => pickAgent(e)}>Map with agent</button>}
      <div class="registry-columns registry-head"><span>Code</span><span>Part</span><span>Last change</span></div>
      {rows.slice(0,limit).map(({code,ownership}) => {
        const id = key(code), likely = hints.get(id);
        const title = parts.find(p => p.key === likely)?.name;
        return <div key={id} class={'plan-row' + (busy === id ? ' changing' : '')}>
          <div class="registry-columns"><button class="btn registry-path" onClick={() => read(excerpt === id ? '' : id)}>{name(code)}</button>
          <span>{ownership.kind === 'no_part_yet' ? 'No part yet' : page.items.find(i => i.element.key === ownership.at)?.element.name}</span>
          <span class={ownership.kind === 'changed_outside' ? 'plan-status' : ''}>{ownership.kind === 'changed_outside' ? 'Changed outside Tasktap'
            : ownership.kind === 'with_part' && ownership.last_session ? (records.sessions.has(ownership.last_session) ? 'By ' + agentName(records.sessions.get(ownership.last_session)!.agent) : 'In Tasktap')
            : ownership.kind === 'with_part' && ownership.agreed_hash ? 'As agreed' : ''}</span></div>
          <div class="plan-actions">
          {loose && <>{likely && title && <button class="key" disabled={!!busy} onClick={() => void map(code,likely)}>Use {title}</button>}
            <button class="btn" disabled={!!busy || !parts.length} onClick={e => void pickPart(e,code)}>Choose part</button></>}
          </div>
          {excerpt === id && <Source project={project} code={code} entries={entries} />}
        </div>;
      })}
      {rows.length > limit && <button class="btn" onClick={() => more(n => n+30)}>Show more code</button>}
    </>}
  </section>;
}
