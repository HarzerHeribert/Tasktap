import { pinListPart } from './board-scope.ts';
import { Fragment, type ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ChallengePoint, PlanElement, PlanPage, SeenWrite, StageFacts } from '../../../core/proto/protocol.ts';
import { Failed, Loading } from '../signs/index.tsx';
import { records, serves } from '../page.ts';
import { usePackageActivity } from './package-activity.ts';
import { changedPackage, packageLabels } from './packages.tsx';
import { MenuChip } from './form.tsx';
import { Chevron } from './part-sections.tsx';
import { TakeBackKey } from './authored.tsx';
import { WriterMark } from './writer-mark.tsx';
import { Foretold } from './outcome.tsx';
import { DeliveryRings } from './delivery.tsx';
import { Fold } from './fold.tsx';
import { LivePlaces, doesWords } from './live-work.tsx';
import { Clock, Cut, Key, Shimmer, Well, Word, WorkSign } from '../craft/index.tsx';
import { countWords, glanceOf } from './part-glance.ts';
import { scopeOfKey } from './part-canvas.ts';
import { carriedEntry } from './board-selection.ts';
import { showOnBoard } from './board-view.ts';
import { boardOf } from './plan-reader.ts';
import {
  PartEntries,
  boardTarget,
  elementPartOf,
  evidenceOf,
  handleListKeys,
  listKinds,
  lookupElements,
  openPoints,
  partGroupsOf,
  pointKey,
  raisedOn,
  useEntryDates,
  type Lookup,
  type PartGroup,
} from './list-entries.tsx';
import './part-list.css';

export { boardTarget, evidenceOf, pointKey };
export type { Evidence } from './list-entries.tsx';

const columns = ['Part', 'Drawn', 'Open', 'Package', 'Changed', 'New'] as const;
/** The columns that may be left out when no part has anything in them. */
const optional = ['Drawn', 'Open', 'Package', 'Changed'] as const;
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
type Column = (typeof columns)[number];
const collate = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const KINDS: Record<string, string> = { gap: 'Gap', contradiction: 'Contradiction', assumption: 'Assumption', unclear: 'Unclear' };

function Said({ text }: { text: string }) {
  return <>{text.split('`').map((s, i) => (i % 2 ? <code key={i} class="point-code">{s}</code> : s))}</>;
}

/** What the outline keeps per project while the board stands in its place: opened rows, the selection, the board
 *  item a Show on board selected there and the board's selection as the List was left. */
type Outline = { parts: Set<string>; kinds: Set<string>; points: boolean; selected: string; shown?: string; left?: string };
const outlines = new Map<string, Outline>();
function outlineOf(project: string) {
  let outline = outlines.get(project);
  if (!outline) outlines.set(project, (outline = { parts: new Set(), kinds: new Set(), points: true, selected: '' }));
  return outline;
}
/** Where an entry stands in the outline: its part row and its kind row. */
function placeOf(page: PlanPage, key: string, parts: Set<string>, get: Lookup) {
  if (parts.has(key)) return { part: key };
  const element = get(key);
  const part = boardOf(page).find((i) => i.key === key)?.part ?? page.challenges?.find((p) => pointKey(p) === key)?.part ??
    (element ? elementPartOf(element, parts, get) : scopeOfKey(page, key));
  if (!part || !parts.has(part)) return;
  const group = partGroupsOf(page, part, parts, get).find((g) => g.entries.some((e) => e.key === key));
  return group && { part, kind: group.id };
}

export function PartList({
  filter, pointPart,
  page,
  facts,
  error,
  retry,
  open,
  selected,
  select,
  row,
  newWrite,
  toBoard,
}: {
  page: PlanPage;
  filter?: 'parts' | 'packages' | 'points';
  pointPart?: string;
  facts?: StageFacts;
  error?: string;
  retry: () => void;
  open: (key: string) => void;
  selected: string;
  select: (key: string) => void;
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string, more?: ComponentChildren, dateMs?: number) => ComponentChildren;
  newWrite: (key: string) => SeenWrite | undefined;
  toBoard: () => void;
}) {
  const project = page.project_id;
  const [sort, setSort] = useState<{ by: Column; desc: boolean }>({ by: 'Part', desc: false });
  const [, redrawn] = useState(0);
  const outline = outlineOf(project);
  const change = (write: (o: Outline) => void) => { write(outline); redrawn((n) => n + 1); };
  const root = useRef<HTMLDivElement>(null);
  const refocus = useRef<(() => HTMLElement | null | undefined) | null>(null);
  const reveal = useRef('');
  const recordInfo = useEntryDates(project, page.record_version);
  // A part's row breathes, cell by cell, while an agent acts in the part (arrivals.css).
  const live = useContext(LivePlaces);
  const { data, error: jobError, reload } = usePackageActivity(project);
  const by = (column: Column) =>
    setSort({ by: column, desc: sort.by === column ? !sort.desc : column === 'Changed' || column === 'New' });
  const get = lookupElements(page);
  const elements = page.items.map(({ element }) => element);
  const packages = new Map<string, { name: string; state: string }[]>();
  const jobs = new Map(
    data?.runs
      .slice()
      .reverse()
      .map((r) => [r.package, r]),
  );
  for (const e of elements) {
    if (e.body.kind === 'package') {
      const run = jobs.get(e.key);
      const state =
        run?.state ??
        (e.body.package.state === 'ready' && changedPackage(page, e) ? 'changed' : e.body.package.state);
      const agent = run && records.thoughts.get(run.thought)?.agent;
      const label =
        state === 'building' && agent
          ? 'Building, ' + (records.agents.get(agent)?.name ?? agent)
          : packageLabels[state];
      const lines = packages.get(e.body.part) ?? [];
      lines.push({ name: e.name, state: label });
      packages.set(e.body.part, lines);
    }
  }
  const parts = new Set(elements.filter((e) => e.body.kind === 'part').map((e) => e.key));
  // One pass finds the parts with entries; a part without any has no disclosure.
  const filled = new Set<string>();
  for (const e of elements) if (listKinds.has(e.body.kind)) { const at = elementPartOf(e, parts, get); if (at) filled.add(at); }
  for (const item of page.board ?? []) {
    const part = pinListPart(item);
    if (part) filled.add(part);
  }
  const points = openPoints(page).filter((p) => parts.has(p.part) && (!pointPart || p.part === pointPart));
  for (const p of points) filled.add(p.part);
  for (const c of page.canvases ?? []) if (c.boards.length) filled.add(c.part);
  const known = (key: string) => parts.has(key) || !!get(key) || !!boardOf(page).some((i) => i.key === key) || points.some((p) => pointKey(p) === key) || !!scopeOfKey(page, key);
  // What is new in each part since the person last looked: the writes the service has not seen them read.
  const freshIn = new Map<string, Set<string>>();
  for (const w of page.unseen ?? []) {
    const element = get(w.at);
    const at = parts.has(w.at) ? w.at : boardOf(page).find((i) => i.key === w.at)?.part ?? page.challenges?.find((p) => pointKey(p) === w.at)?.part
      ?? (element ? elementPartOf(element, parts, get) : null);
    if (at && parts.has(at)) freshIn.set(at, (freshIn.get(at) ?? new Set()).add(w.at));
  }
  const rows = elements
    .filter((e) => e.body.kind === 'part')
    .map((e) => {
      const stage = facts?.parts[e.key],
        lines = packages.get(e.key) ?? [],
        glance = glanceOf(page, e.key);
      return {
        key: e.key,
        drawn: countWords(glance.counts),
        Part: e.name,
        Drawn: glance.counts.reduce((n, c) => n + c.n, 0),
        Open: stage?.open_challenges ?? 0,
        Package: lines.map((line) => line.state).join(', '),
        description: lines.map((line) => line.name + ' — ' + line.state).join('\n'),
        Changed: stage?.changed ?? 0,
        New: freshIn.get(e.key)?.size ?? 0,
      };
    })
    .sort((a, b) => {
      const x = a[sort.by],
        y = b[sort.by];
      const difference =
        typeof x === 'number' && typeof y === 'number' ? x - y : collate.compare(String(x), String(y));
      return (
        (sort.desc ? -difference : difference) || collate.compare(a.Part, b.Part) || a.key.localeCompare(b.key)
      );
    });

  // Arriving at the List: the entry the person selected in another reading (“Many views”) opens its rows and becomes
  // the selection.
  const [arrival] = useState(() => {
    const one = carriedEntry(project);
    if (filter === 'points') outline.points = true;
    if (filter) return '';
    if (one !== outline.shown && one !== outline.left) {
      const place = one ? placeOf(page, one, parts, get) : undefined;
      if (place) {
        outline.parts.add(place.part);
        if (place.kind) outline.kinds.add(place.part + '\n' + place.kind);
      }
      outline.selected = place ? one : '';
    }
    outline.shown = undefined;
    return known(outline.selected) ? outline.selected : '';
  });
  const arrived = useRef(false);
  const rowFor = (key: string) => root.current?.querySelector<HTMLElement>(
    '[data-outline][data-key="' + CSS.escape(key) + '"], [data-element="' + CSS.escape(key) + '"] > .plan-line, [data-element="' + CSS.escape(key) + '"] > .point-subject-row > .plan-line, [data-element="' + CSS.escape(key) + '"] > .craft-head .plan-line');
  useLayoutEffect(() => {
    arrived.current = true;
    if (!arrival) return;
    if (arrival !== selected) select(arrival);
    rowFor(arrival)?.focus({ preventScroll: true });
    reveal.current = arrival;
  }, []);
  useLayoutEffect(() => {
    if (arrived.current) outline.selected = selected;
  }, [selected]);
  useLayoutEffect(() => () => { outline.left = carriedEntry(project); }, []);
  useLayoutEffect(() => {
    const find = refocus.current;
    refocus.current = null;
    find?.()?.focus({ preventScroll: true });
    if (!reveal.current || selected !== reveal.current) return;
    const row = rowFor(reveal.current);
    reveal.current = '';
    (row?.closest('[data-element]') ?? row?.closest('tr'))?.scrollIntoView({ block: 'nearest' });
  });

  const show = (target: string) => {
    outline.shown = target;
    toBoard();
    showOnBoard(project, target);
  };
  const showKey = (key: string) => {
    const target = boardTarget(page, key);
    return target && <button type="button" class="btn show-on-board" onClick={(e) => { e.stopPropagation(); if (e.detail < 2) show(target); }}>Show on board</button>;
  };
  /** Closing a row keeps the keyboard on its row when the focus was inside. */
  const keep = (inside: Element | null | undefined, row: () => HTMLElement | null | undefined) => {
    if (inside?.contains(document.activeElement)) refocus.current = row;
  };
  const contentOf = (key: string) => root.current?.querySelector('[data-outline-content="' + CSS.escape(key) + '"]');
  const inBacklog = (key: string) => outline.points && points.some((p) => pointKey(p) === key);
  const inPart = (key: string) => points.some((p) => pointKey(p) === key && outline.parts.has(p.part) && outline.kinds.has(p.part + '\nchallenge'));
  const setPart = (key: string, opened: boolean) => change((o) => {
    if (opened) return void o.parts.add(key);
    keep(contentOf(key), () => rowFor(key));
    o.parts.delete(key);
    if (selected && selected !== key && !inBacklog(selected) && placeOf(page, selected, parts, get)?.part === key) select('');
  });
  const setPoints = (opened: boolean) => change((o) => {
    if (!opened) {
      keep(contentOf('open-points'), () => rowFor('open-points'));
      if (points.some((p) => pointKey(p) === selected) && !inPart(selected)) select('');
    }
    o.points = opened;
  });
  const setKind = (part: string, group: PartGroup, opened: boolean) => change((o) => {
    const id = part + '\n' + group.id;
    if (opened) return void o.kinds.add(id);
    const section = () => contentOf(part)?.querySelector<HTMLElement>('.part-section[aria-label="' + CSS.escape(group.name) + '"]');
    keep(section(), () => section()?.querySelector<HTMLElement>('.section-toggle'));
    o.kinds.delete(id);
    if (group.entries.some((e) => e.key === selected) && !inBacklog(selected)) select('');
  });

  const backlogPointRow = (point: ChallengePoint) => {
    const key = pointKey(point);
    const fresh = newWrite(key);
    const current = selected === key;
    const toggle = () => select(current ? '' : key);
    const target = boardTarget(page, key);
    const read = point.detail?.trim() ? evidenceOf(point.detail) : undefined;
    const raised = raisedOn(point.id), part = get(point.part)?.name;
    const subject = get(point.at)?.name || page.board?.find((i) => i.key === point.at)?.pin?.says ||
      page.canvases?.flatMap((c) => c.boards).find((b) => b.key === point.at)?.name || part;
    const subjectKey = get(point.at) || scopeOfKey(page, point.at) || page.board?.some((i) => i.key === point.at) ? point.at : point.part;
    const subjectLink = subject && <button class="thing-link" role="link" onClick={() => show(subjectKey)}>{subject}</button>;
    const takes = fresh && <div class="row-keys point-keys"><TakeBackKey project={project} write={fresh} /></div>;
    const pointButton = (
      <button type="button" class="plan-line point-select backlog-line" aria-expanded={current} onClick={toggle}>
        <Chevron />
        <span class="sentence"><Foretold project={project} at={key}>{point.words}</Foretold></span>
      </button>
    );
    return (
      <div key={key} data-element={key} data-kind={point.kind} class={'plan-row point-entry outline-point' + (current ? ' selected' : '')}>
        <div class="point-subject-row">
          {pointButton}
          {part && <button class="thing-link point-part" role="link" onClick={() => show(point.part)}>{part}</button>}
        </div>
        {current && (
          <div class="point-expanded">
            {subjectKey !== point.part && subjectLink}
            <span class="craft-facts">
              <span>{KINDS[point.kind] ?? 'Open point'}</span>
              {raised && <span>{raised}</span>}
              {fresh && <Word tint="active">new</Word>}
              <DeliveryRings page={page} at={key} />
            </span>
            {target && showKey(key)}
          </div>
        )}
        {read ? (
          <Fold open={current} still={reveal.current === key}>
            {(fold) => <div {...fold}><div class="fold-lines">
              <Well who={<WriterMark author={{ kind: 'agent', agent: point.agent }} fresh={!!fresh} row uncredited />}>
                <div class="point-evidence">{read.evidence.map((e, i) => <div class="point-ev" key={i}>
                  {e.path && <Cut code text={e.path} />}<p><Said text={e.words} /></p>
                </div>)}</div>
              </Well>
              {read.todo && <div class="point-todo craft-fact"><span class="craft-label">To do</span><p>{read.todo}</p></div>}
              {takes}
            </div></div>}
          </Fold>
        ) : current && takes}
      </div>
    );
  };

  const partContent = (part: string) => (
    <div class="outline-body">
      <PartEntries
        page={page}
        part={part}
        parts={parts}
        get={get}
        recordInfo={recordInfo}
        selected={selected}
        select={select}
        newWrite={newWrite}
        row={row}
        show={show}
        isOpen={(group) => outline.kinds.has(part + '\n' + group.id)}
        toggleGroup={(group) => setKind(part, group, !outline.kinds.has(part + '\n' + group.id))}
        reveal={reveal.current}
        mode="outline"
      />
    </div>
  );

  const pointsContent = () => (
    <div class="outline-body outline-points">
      {rows.flatMap((r) => points.filter((p) => p.part === r.key).map(backlogPointRow))}
    </div>
  );

  const keys = (event: KeyboardEvent) =>
    handleListKeys(root.current, event, { rowFor, openPart: open, setPart, setPoints });

  /** A press selects the part's row and keeps the keyboard on it; the chevron opens or closes it in place. */
  const press = (event: MouseEvent, key: string, opened: boolean) => {
    const button = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-outline]');
    if ((event.target as Element).closest('.outline-chevron') && filled.has(key)) setPart(key, !opened);
    else select(selected === key ? '' : key);
    button?.focus({ preventScroll: true });
  };
  const shown = optional.filter((c) => (c === 'Open' && points.length > 0) || rows.some((r) => !!r[c]));
  const anyNew = rows.some((r) => r.New > 0);
  const atWork = (part: string, name: string) => {
    const mark = live.get('board:' + part)?.[0];
    if (!mark) return null;
    const at = get(mark.at) ?? page.items.find((i) => i.element.name.trim() === mark.at.trim())?.element;
    const words = at && at.key !== part ? doesWords(mark, at.name) : doesWords(mark) + ' here';
    return <span class="craft-facts list-at-work" data-live-at={part} title={doesWords(mark, name)}><WorkSign agent={mark.agent} size={14} />
      <Shimmer>{words}</Shimmer><Clock since={mark.since} /></span>;
  };
  return (
    <div class="part-list" ref={root} onKeyDown={keys} onClick={(event) => {
      // WebKit leaves a pressed button unfocused; the arrow keys continue from the row the pointer chose.
      const at = event.target as Element, line = at.closest<HTMLElement>('.outline-body .plan-line, .outline-body .section-toggle');
      if (line && !at.closest('.row-keys')) line.focus({ preventScroll: true });
    }}>
      {error && (
        <Failed>
          {error}{' '}
          <button class="btn" onClick={retry}>
            Read the parts again
          </button>
        </Failed>
      )}
      {jobError && <Failed>{jobError} <button class="btn" onClick={reload}>Read package activity again</button></Failed>}
      {serves('plan.facts') && !facts && !error && <Loading label="Reading the parts" />}
      {(rows.length > 0 || filter === 'packages') && (
        <>
          {filter === 'packages' && (
            <section class="list-table" aria-label="Packages">
              <header class="list-head"><h2>Packages</h2></header>
              {elements.filter((e) => e.body.kind === 'package').map((e) => row(e, e.pictures, 'package-table', showKey(e.key)))}
            </section>
          )}
          {(!filter || filter === 'points') && points.length > 0 && (
            <section class="list-table" aria-label="Open points">
              <header class="list-head outline-points-row">
                <h2>
                  <button class="outline-button" type="button" data-outline="points" data-key="open-points" data-filled
                    aria-expanded={outline.points} onClick={(e) => { setPoints(!outline.points); e.currentTarget.focus({ preventScroll: true }); }}>
                    Open points
                  </button>
                  <span class="list-count">{points.length}</span>
                </h2>
                <span>Part</span>
              </header>
              <Fold open={outline.points}>{(fold) => <div data-outline-content="open-points"><div {...fold}>{pointsContent()}</div></div>}</Fold>
            </section>
          )}
          {(!filter || filter === 'parts') && (
            <table class="list-table" aria-label="Parts">
              <thead><tr class="list-head">
                <th scope="col"><div class="list-heading"><MenuChip
                  name={'Sort parts, ' + sort.by + ', ' + (sort.desc ? 'descending' : 'ascending')}
                  label="Parts" value={sort.by}
                  options={columns.filter((c) => c === 'Part' || (c === 'New' ? anyNew : shown.includes(c)))
                    .map((c) => ({ value: c, label: c === 'Drawn' ? 'Holds' : c }))}
                  choose={(c) => by(c as Column)} />
                  <span class="list-count">{rows.length}</span></div></th>
                <th scope="col">Holds</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const has = filled.has(r.key), opened = has && outline.parts.has(r.key), current = selected === r.key;
                  const acting = live.has('board:' + r.key) || undefined;
                  const target = current ? boardTarget(page, r.key) : undefined;
                  const holds = [r.drawn, r.Open ? r.Open + (r.Open === 1 ? ' open point' : ' open points') : '', r.Package, sort.by === 'Changed' && r.Changed ? day.format(r.Changed) : ''].filter(Boolean).join(', ');
                  return (
                    <Fragment key={r.key}>
                      <tr class={'outline-row' + (current ? ' selected' : '')} data-open={opened || undefined} data-live={acting}
                        onClick={(e) => press(e, r.key, opened)}
                        onDblClick={(e) => { if (!(e.target as Element).closest('.outline-chevron, .row-end-key')) open(r.key); }}>
                        <td data-column="Part">
                          <button type="button" class="outline-button" data-outline="part" data-key={r.key}
                            data-filled={has || undefined} aria-expanded={has ? opened : undefined}>
                            {has ? <Chevron /> : <span class="outline-chevron" aria-hidden="true" />}
                            <span class="outline-name">{r.Part}</span>
                          </button>
                          {acting && atWork(r.key, r.Part)}
                        </td>
                        <td class="holds" data-column="Drawn" title={[r.description, r.Changed ? new Date(r.Changed).toLocaleString() : ''].filter(Boolean).join('\n')}>
                          <div class="holds-words" data-hidden={target ? '' : undefined}>
                            {holds}
                            {r.New > 0 && <span class="list-new">{r.New} new</span>}
                          </div>
                          {target && <span class="row-end-key"><Key onClick={(e) => { e.stopPropagation(); if (e.detail < 2) show(target); }}>Show on board</Key></span>}
                        </td>
                      </tr>
                      <Fold open={opened}>{(fold) => (
                        <tr class="outline-open" data-outline-content={r.key}>
                          <td colSpan={2}><div {...fold}>{partContent(r.key)}</div></td>
                        </tr>
                      )}</Fold>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
