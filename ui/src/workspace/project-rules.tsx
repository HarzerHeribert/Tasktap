import type { ComponentChildren } from 'preact';
// “Same page”, 3.4: the project's rules, few, grounded and visible. “Craft”: one surface per part, a rule's sentence whole
// with its ground under it as a state word and its place: “Proven” with the proof, the line or the code it stands on,
// “You said” with the person's words whole, “No ground” for a rule that binds no one (it stands last on its part's
// surface), “Assumption” for an agent's own choice. The writer's mark stands before the rule, lit while it is new. The
// agents' assumptions are their own filter and are never mixed into the rules. A selected row offers two keys in place
// and asks nothing.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage, ProjectRecord } from '../../../core/proto/protocol.ts';
import { call, redraw } from '../page.ts';
import { spell } from '../keys.ts';
import { Failed } from '../signs/index.tsx';
import { TAKE_BACK_KEY, isTakeBackKey } from './authored.tsx';
import { WriterMark } from './writer-mark.tsx';
import { Cut, Key, Surface, Verdict, Word } from '../craft/index.tsx';
import { carriedEntry, carry, selectBoard } from './board-selection.ts';
import { showOnBoard } from './board-view.ts';
import { planFor, takeBack, writePlan } from './plan-reader.ts';
import { openRecordAt, recordWords } from './project-record.tsx';
import { OfferKey } from './board-keys.tsx';
import { LivePlaces, LiveSign } from './live-work.tsx';
import { changeAt, nounOf, removes } from './change-words.ts';
import { Foretold, foretell, putBack, sentenceCase, setEarlier, undoLabel, writerName } from './outcome.tsx';
import './project-rules.css';

export type Ground =
  | { kind: 'none' }
  | { kind: 'you' }
  | { kind: 'said'; words: string }
  | { kind: 'proof'; key: string; words: string }
  | { kind: 'record'; id: string }
  | { kind: 'code'; ref: string }
  | { kind: 'text'; words: string };
type Filter = 'All' | 'Yours' | 'Proven' | 'Assumptions';
const FILTERS: Filter[] = ['All', 'Yours', 'Proven', 'Assumptions'];
const PATH_LINE = /^[^\s:]+:\d+$/;

/** The part an entry stands on, walking up through what it is about. Null: the whole project. */
export function partOf(element: PlanElement, page: PlanPage): string | null {
  const parts = new Set(page.items.filter(i => i.element.body.kind === 'part').map(i => i.element.key));
  const seen = new Set<string>();
  let at: string | null = parentOf(element);
  while (at && !seen.has(at)) {
    if (parts.has(at)) return at;
    seen.add(at);
    const parent = page.items.find(i => i.element.key === at)?.element;
    at = parent ? parentOf(parent) : null;
  }
  return null;
}
const parentOf = (e: PlanElement) => 'part' in e.body ? e.body.part : 'at' in e.body ? e.body.at : null;

/** What a rule stands on. A person's own rule needs none; an agent's rule without a ground binds no one. */
export function groundOf(element: PlanElement, page: PlanPage): Ground {
  if (element.author?.kind === 'person') return { kind: 'you' };
  const ground = element.body.kind === 'decision' ? element.body.ground : undefined;
  if (!ground) return { kind: 'none' };
  if (ground.kind === 'said') return { kind: 'said', words: ground.words };
  const evidence = ground.evidence.trim();
  const bare = evidence.replace(/^proofs?\//, '');
  const proof = page.items.find(i => i.element.body.kind === 'proof' && (i.element.key === evidence || i.element.key.replace(/^proof\//, '') === bare))?.element;
  if (proof) return { kind: 'proof', key: proof.key, words: proof.text || proof.name };
  if (PATH_LINE.test(evidence)) return { kind: 'code', ref: evidence };
  const id = evidence.replace(/^record\//, '');
  if (/^[\w.-]+$/.test(id)) return { kind: 'record', id };
  return { kind: 'text', words: evidence };
}

type Row = { element: PlanElement; part: string | null; ground: Ground; binds: boolean; yours: boolean; assumed: boolean };
type Group = { key: string; name: string; rows: Row[] };

function rowsOf(page: PlanPage): Row[] {
  return page.items.flatMap(({ element }): Row[] => {
    if (element.body.kind !== 'decision' && element.body.kind !== 'assumption') return [];
    const ground = element.body.kind === 'decision' ? groundOf(element, page) : { kind: 'none' as const };
    return [{ element, part: partOf(element, page), ground, assumed: element.body.kind === 'assumption',
      binds: ground.kind !== 'none', yours: ground.kind === 'you' || ground.kind === 'said' }];
  });
}

/** The rows of one filter in groups: the whole project first, then each part in the board's order; on each, the rules
 *  that bind no one stand last. Groups without a row are left out. */
export function groupsOf(rows: Row[], filter: Filter, page: PlanPage): Group[] {
  const chosen = rows.filter(r => filter === 'Assumptions' ? r.assumed : !r.assumed && (filter === 'All' || (filter === 'Yours' ? r.yours : r.ground.kind !== 'you' && r.ground.kind !== 'said' && r.binds)));
  const parts = page.items.filter(i => i.element.body.kind === 'part').map(i => i.element);
  const on = (key: string) => chosen.filter(r => (r.part ?? '') === key);
  const ordered = (rows: Row[]) => [...rows.filter(r => r.binds || r.assumed), ...rows.filter(r => !r.binds && !r.assumed)];
  const groups: Group[] = [{ key: '', name: 'Whole project', rows: ordered(on('')) }];
  for (const part of parts) groups.push({ key: part.key, name: part.name, rows: ordered(on(part.key)) });
  return groups.filter(g => g.rows.length);
}

const counts = (rows: Row[]): Record<Filter, number> => ({
  All: rows.filter(r => !r.assumed).length,
  Yours: rows.filter(r => !r.assumed && r.yours).length,
  Proven: rows.filter(r => !r.assumed && r.ground.kind !== 'you' && r.ground.kind !== 'said' && r.binds).length,
  Assumptions: rows.filter(r => r.assumed).length,
});

/** The record lines that ground rules, read page by page until each is found. */
function useRecordLines(project: string, ids: string[], version?: string) {
  const [found, setFound] = useState<Map<string, ProjectRecord>>(() => new Map());
  const wanted = ids.join('\n');
  useEffect(() => {
    const missing = new Set(ids.filter(id => !found.has(id)));
    if (!missing.size) return;
    let here = true;
    (async () => {
      const next = new Map(found);
      let before: string | undefined;
      for (let hop = 0; hop < 20 && missing.size; hop++) {
        const read = await call('plan.record', { project_id: project, before, decisions: false });
        for (const line of read.lines) if (missing.delete(line.id)) next.set(line.id, line);
        if (!read.next) break;
        before = read.next;
      }
      if (here) setFound(next);
    })().catch(() => {});
    return () => { here = false; };
  }, [project, version, wanted]);
  return found;
}

/** An assumption's state glyph: the tick of a rule, drawn in dashes, since it binds no one. */
function Assumed() {
  return <svg class="craft-glyph" viewBox="0 0 16 16" data-assumed aria-hidden="true"><path d="M3.2 8.4l3.1 3.1 6.5-7" stroke-dasharray="2.2 2.2"/></svg>;
}

export function RulesView({ project, path, page, marked }: { project: string; path: ComponentChildren; page: PlanPage; marked?: string[] }) {
  // “Many views”: the rules open on the entry selected in another reading, under the filter that shows it.
  const [filter, setFilter] = useState<Filter>(() => !marked && rowsOf(page).find(r => r.element.key === carriedEntry(project))?.assumed ? 'Assumptions' : 'All');
  const [selected, choose] = useState(() => !marked && rowsOf(page).some(r => r.element.key === carriedEntry(project)) ? carriedEntry(project) : '');
  const [marks, mark] = useState(marked);
  const select = (key: string) => { mark(undefined); choose(key); carry(project, key); };
  const [taking, setTaking] = useState('');
  const [refusal, refuse] = useState<{ key: string; words: string }>();
  const list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const row = list.current?.querySelector('[data-count-mark]');
    row?.closest('.rule-group')?.scrollIntoView({ block: 'start' });
  }, [marked]);
  // A part's group breathes while an agent acts in the part (arrivals.css).
  const live = useContext(LivePlaces);
  const rows = rowsOf(page), total = counts(rows);
  const lines = useRecordLines(project, rows.flatMap(r => r.ground.kind === 'record' ? [r.ground.id] : []), page.record_version);
  const groups = groupsOf(rows, filter, page);
  useEffect(() => { if (selected && !rows.some(r => r.element.key === selected)) select(''); });
  const unseen = (key: string) => !!page.unseen?.some(w => w.at === key);

  // “Keys that say their outcome”: the selected agent's rule is taken back through its newest write, read as soon as
  // the rule is selected, so the key can say whether that removes the rule or undoes the writer's change.
  const [newest, setNewest] = useState<{ key: string; line: ProjectRecord | null }>();
  const chosen = rows.find(r => r.element.key === selected);
  const agents = !!chosen && chosen.element.author?.kind !== 'person';
  useEffect(() => {
    if (!selected || !agents) return;
    let here = true;
    (async () => {
      let before: string | undefined;
      for (let hop = 0; hop < 20; hop++) {
        const read = await call('plan.record', { project_id: project, before, decisions: false });
        const line = read.lines.find(l => l.place === selected && l.blocks?.length);
        if (line) return line;
        if (!read.next) break;
        before = read.next;
      }
      return null;
    })().then(line => here && setNewest({ key: selected, line }), () => here && setNewest({ key: selected, line: null }));
    return () => { here = false; };
  }, [selected, agents, page.record_version, page.rev]);
  const write = agents && newest?.key === selected ? newest.line : agents ? undefined : null;
  const undoes = !!write && !removes(write.blocks!.filter(b => b.at === selected));
  const was = undoes && chosen ? changeAt(write!.blocks!.filter(b => b.at === selected), { sentence: chosen.element.text, element: chosen.element }).was : undefined;
  useEffect(() => {
    if (!selected) return;
    setEarlier(project, selected, was);
    return () => setEarlier(project, selected, undefined);
  }, [selected, was]);

  const takeRuleBack = async (row: Row) => {
    const key = row.element.key;
    if (taking || (key === selected && write === undefined)) return;
    setTaking(key); refuse(undefined);
    const noun = nounOf(page, key);
    try {
      // The person's own rule is removed; an agent's is taken back through its newest write.
      if (write) {
        const receipt = await takeBack(project, write.id);
        putBack(project, receipt.record, undoes ? 'Change undone' : sentenceCase(noun) + ' removed', undoes ? 'Put back the change' : 'Put back the ' + noun);
      } else {
        const receipt = await writePlan(project, { kind: 'remove', at: key }, planFor(project).page?.rev);
        putBack(project, receipt.record, sentenceCase(noun) + ' removed', 'Put back the ' + noun);
      }
    } catch (e) {
      refuse({ key, words: e instanceof Error ? e.message : String(e) });
    } finally {
      setTaking('');
      redraw();
    }
  };
  const tell = (row: Row) => {
    selectBoard(project, [row.element.key]);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.project-composer textarea')?.focus());
  };
  const move = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    const all = [...(list.current?.querySelectorAll<HTMLElement>('.rule-select') ?? [])];
    const to = all[all.indexOf(e.currentTarget as HTMLElement) + step];
    if (to) { e.preventDefault(); to.focus(); }
  };
  /** The ground under a rule: its state word, and the place it stands on, whole; only a path and line is cut. */
  const ground = (row: Row) => {
    const g = row.ground;
    const proven = <><Verdict is="passed"/><span class="ground-who"><Word tint="passed">Proven</Word></span></>;
    switch (g.kind) {
      case 'you': return <span class="ground-who"><Word>Your rule</Word></span>;
      case 'said': return <><span class="ground-who"><Word>You said</Word></span><span class="rule-quote">{'“' + g.words + '”'}</span></>;
      case 'proof': return <>{proven}<button type="button" class="ground-link" onClick={() => showOnBoard(project, g.key)}>{g.words}</button></>;
      case 'record': {
        const line = lines.get(g.id);
        return <>{proven}<button type="button" class="ground-link" onClick={() => openRecordAt(project, g.id)}>{line ? recordWords(line) : 'A line of the record'}</button></>;
      }
      case 'code': return <>{proven}<span class="ground-code"><Cut code text={g.ref}/></span></>;
      case 'text': return <>{proven}<span class="ground-text">{g.words}</span></>;
      default: return row.assumed ? <><Assumed/><span class="ground-who"><Word>Assumption</Word></span></>
        : <span class="ground-who"><Word tint="quiet">No ground</Word></span>;
    }
  };
  const item = (row: Row) => {
    const e = row.element, key = e.key, on = selected === key;
    const mine = e.author?.kind === 'person';
    const sentence = e.text || e.name;
    const fresh = unseen(key);
    return <li class="rule-row" key={key} data-key={key} data-ground={row.assumed ? 'assumed' : row.ground.kind} data-count-mark={marks?.includes(key) || undefined} data-selected={on || undefined} data-pointed-entry={on || marks?.includes(key) || undefined}
      data-new={fresh || undefined}>
      <span class="mark-column"><WriterMark author={e.author} fresh={fresh} row/></span>
      <button type="button" class="rule-select" aria-pressed={on} onClick={() => { refuse(undefined); select(on ? '' : key); }}
        onKeyDown={ev => {
          move(ev);
          if (ev.key === 'Escape' && on) { ev.preventDefault(); select(''); }
          if (on && isTakeBackKey(ev)) { ev.preventDefault(); void takeRuleBack(row); }
        }}><Foretold project={project} at={key}>{sentence}</Foretold></button>
      <div class="rule-ground">{ground(row)}{fresh && <span class="rule-new"><Word tint="active">new</Word></span>}</div>
      {on && <div class="rule-keys">
        <Key onClick={() => tell(row)}>Add to my message</Key>
        {write !== undefined && <button type="button" class="craft-key rule-take-back" data-ends={undoes ? undefined : ''} disabled={!!taking} aria-keyshortcuts={mine ? undefined : 'Alt+Meta+Z'}
          data-outcome-key={undoes ? 'returns' : 'leaves'}
          title={undoes ? (was !== undefined ? 'Brings back “' + was + '”' : 'Brings back the ' + nounOf(page, key) + ' as it was') : 'Removes “' + sentence + '”'}
          {...foretell(() => [[key, undoes ? 'returns' : 'leaves']])}
          onClick={() => void takeRuleBack(row)}><span>{undoes ? undoLabel(writerName(e.author)) : 'Remove this ' + nounOf(page, key)}</span>{!mine && <kbd>{spell(TAKE_BACK_KEY)}</kbd>}</button>}
      </div>}
      {refusal?.key === key && <Failed>{refusal.words}</Failed>}
    </li>;
  };
  return <section class="project-rules" aria-label="Rules" ref={list}>
    <header class="stage-head path-heading">
      {path}
      <nav class="plan-view-switch" aria-label="Rules filter">
        {FILTERS.map(label => <button key={label} type="button" aria-pressed={filter === label}
          onClick={() => { setFilter(label); select(''); refuse(undefined); }}>{label}{' '}<span class="filter-count">{total[label]}</span></button>)}
      </nav>
    </header>
    <div class="view-body">
      <div class="rule-groups">
        {groups.map(group => <Surface key={group.key} class="rule-group" role="region" aria-label={group.name} data-group={group.key || 'whole'}>
          <header data-live={(!!group.key && live.has('board:' + group.key)) || undefined}><h2>{group.name}</h2><span class="rule-count">{group.rows.length}</span>{!!group.key && <LiveSign at={'board:' + group.key}/>}</header>
          <ul>{group.rows.map(item)}</ul>
        </Surface>)}
      </div>
      <div class="view-foot"><OfferKey project={project}/></div>
    </div>
  </section>;
}
