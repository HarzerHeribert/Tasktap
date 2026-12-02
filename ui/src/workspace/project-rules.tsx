// “Same page”, 3.4: the project's rules, few, grounded and visible. One sentence to a row between hairlines, grouped by
// what the rule binds, with its ground in a column of its own: the person's words as they typed them, or the proof it
// stands on. A rule without a ground binds no one and stands last, quieter. The agents' assumptions are their own
// filter and are never mixed into the rules. A selected row offers two keys in place and asks nothing.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanElement, PlanPage, ProjectRecord } from '../../../core/proto/protocol.ts';
import { call, redraw } from '../page.ts';
import { nextFrame } from '../frame.ts';
import { spell } from '../keys.ts';
import { Failed } from '../signs/index.tsx';
import { AuthorMark, TAKE_BACK_KEY, authorName, isTakeBackKey, knownWriter } from './authored.tsx';
import { carriedEntry, carry, selectBoard } from './board-selection.ts';
import { showOnBoard } from './board-view.ts';
import { planFor, takeBack, writePlan } from './plan-reader.ts';
import { openRecordAt, recordWords } from './project-record.tsx';
import { OfferKey } from './board-keys.tsx';
import { LivePlaces } from './live-work.tsx';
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

/** The rows of one filter in groups: the whole project first, then each part in the board's order, then the rules
 *  that bind no one. Groups without a row are left out. */
export function groupsOf(rows: Row[], filter: Filter, page: PlanPage): Group[] {
  const chosen = rows.filter(r => filter === 'Assumptions' ? r.assumed : !r.assumed && (filter === 'All' || (filter === 'Yours' ? r.yours : r.ground.kind !== 'you' && r.ground.kind !== 'said' && r.binds)));
  const parts = page.items.filter(i => i.element.body.kind === 'part').map(i => i.element);
  const groups: Group[] = [{ key: '', name: 'Whole project', rows: chosen.filter(r => r.binds && !r.part) }];
  for (const part of parts) groups.push({ key: part.key, name: part.name, rows: chosen.filter(r => r.binds && r.part === part.key) });
  if (filter === 'Assumptions') for (const g of groups) g.rows = chosen.filter(r => (r.part ?? '') === g.key);
  else groups.push({ key: 'none', name: 'No ground', rows: chosen.filter(r => !r.binds) });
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

/** The person's original words: three lines, and the rest where they stand once opened. */
function Quote({ words }: { words: string }) {
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    const measure = () => { if (!node.hasAttribute('data-open')) setClipped(node.scrollHeight > node.clientHeight + 1); };
    const later = nextFrame(measure), watch = new ResizeObserver(later);
    measure();
    watch.observe(node);
    return () => { later.cancel(); watch.disconnect(); };
  }, [words]);
  const live = clipped || open;
  return <button type="button" class="rule-quote" data-clipped={clipped || undefined} data-open={open || undefined}
    aria-expanded={live ? open : undefined} tabIndex={live ? 0 : -1} onClick={() => { if (live) setOpen(!open); }}>
    <span ref={el} class="quote-words" data-open={open || undefined}>{'“' + words + '”'}</span></button>;
}

export function RulesView({ project, name, page, back }: { project: string; name: string; page: PlanPage; back: () => void }) {
  // “Many views”: the rules open on the entry selected in another reading, under the filter that shows it.
  const [filter, setFilter] = useState<Filter>(() => rowsOf(page).find(r => r.element.key === carriedEntry(project))?.assumed ? 'Assumptions' : 'All');
  const [selected, choose] = useState(() => rowsOf(page).some(r => r.element.key === carriedEntry(project)) ? carriedEntry(project) : '');
  const select = (key: string) => { choose(key); carry(project, key); };
  const [taking, setTaking] = useState('');
  const [refusal, refuse] = useState<{ key: string; words: string }>();
  const list = useRef<HTMLElement>(null);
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
  const ground = (row: Row) => {
    const g = row.ground;
    switch (g.kind) {
      case 'you': return <><span class="ground-who">You</span></>;
      case 'said': return <><span class="ground-who">You said</span><Quote words={g.words}/></>;
      case 'proof': return <><span class="ground-who">Proven</span>
        <button type="button" class="ground-link" onClick={() => showOnBoard(project, g.key)}>{g.words}</button></>;
      case 'record': {
        const line = lines.get(g.id);
        return <><span class="ground-who">Proven</span>
          <button type="button" class="ground-link" onClick={() => openRecordAt(project, g.id)}>{line ? recordWords(line) : 'A line of the record'}</button></>;
      }
      case 'code': return <><span class="ground-who">Proven</span><code class="ground-code">{g.ref}</code></>;
      case 'text': return <><span class="ground-who">Proven</span><span class="ground-text">{g.words}</span></>;
      default: return row.assumed ? knownWriter(row.element.author) && <span class="ground-who">{authorName(row.element.author)}</span>
        : <span class="ground-who">{page.items.find(i => i.element.key === row.part)?.element.name ?? 'Whole project'}</span>;
    }
  };
  const item = (row: Row) => {
    const e = row.element, key = e.key, on = selected === key;
    const mine = e.author?.kind === 'person';
    const sentence = e.text || e.name;
    return <li class="rule-row" key={key} data-key={key} data-ground={row.assumed ? 'assumed' : row.ground.kind} data-selected={on || undefined} data-pointed-entry={on || undefined}>
      <span class="mark-column"><AuthorMark author={e.author} fresh={unseen(key)}/></span>
      <button type="button" class="rule-select" aria-pressed={on} onClick={() => { refuse(undefined); select(on ? '' : key); }}
        onKeyDown={ev => {
          move(ev);
          if (ev.key === 'Escape' && on) { ev.preventDefault(); select(''); }
          if (on && isTakeBackKey(ev)) { ev.preventDefault(); void takeRuleBack(row); }
        }}><Foretold project={project} at={key}>{sentence}</Foretold></button>
      <div class="rule-ground">{ground(row)}</div>
      {on && <div class="row-keys rule-keys">
        {write !== undefined && <button type="button" class="btn rule-take-back" disabled={!!taking} aria-keyshortcuts={mine ? undefined : 'Alt+Meta+Z'}
          data-outcome-key={undoes ? 'returns' : 'leaves'}
          title={undoes ? (was !== undefined ? 'Brings back “' + was + '”' : 'Brings back the ' + nounOf(page, key) + ' as it was') : 'Removes “' + sentence + '”'}
          {...foretell(() => [[key, undoes ? 'returns' : 'leaves']])}
          onClick={() => void takeRuleBack(row)}><span>{undoes ? undoLabel(writerName(e.author)) : 'Remove this ' + nounOf(page, key)}</span>{!mine && <kbd>{spell(TAKE_BACK_KEY)}</kbd>}</button>}
        <button type="button" class="btn" onClick={() => tell(row)}>Add to my message</button>
      </div>}
      {refusal?.key === key && <Failed>{refusal.words}</Failed>}
    </li>;
  };
  return <section class="project-rules" aria-label="Rules" ref={list}>
    <header class="part-heading path-heading">
      <h1><button type="button" title={name} onClick={back}>{name}</button><span aria-hidden="true">›</span>Rules</h1>
      <nav class="plan-view-switch" aria-label="Rules filter">
        {FILTERS.map(label => <button key={label} type="button" aria-pressed={filter === label}
          onClick={() => { setFilter(label); select(''); refuse(undefined); }}>{label}{' '}<span class="filter-count">{total[label]}</span></button>)}
      </nav>
      <button class="path-up" onClick={back}><kbd>esc</kbd>Board</button>
    </header>
    <div class="rules-head" aria-hidden="true"><span/><span>{filter === 'Assumptions' ? 'Assumption' : 'Rule'}</span><span>{filter === 'Assumptions' ? 'Writer' : 'Ground'}</span></div>
    {groups.map(group => <section key={group.key} class="rule-group" aria-label={group.name} data-group={group.key || 'whole'}>
      <header data-live={(!!group.key && live.has('board:' + group.key)) || undefined}><h2>{group.name}</h2><span>{group.rows.length}</span></header>
      <ul>{group.rows.map(item)}</ul>
    </section>)}
    <div class="view-foot"><OfferKey project={project}/></div>
  </section>;
}
