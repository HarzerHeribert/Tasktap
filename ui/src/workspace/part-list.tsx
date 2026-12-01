// “The 23 changes”, 20. Board, List and the part page use the same five facts. “Realignment”, decision 13: the
// facts say what was done (Sketched, Drawn, Tested, Building, Built); Agreed is a separate free mark.
// A missing date stays blank until the core has observed an edit on this Mac.
// “Board order”, D5: the List is the project's outline. A part's row opens in place to its entries in the part view's
// closed counted rows; “Open points” above the parts opens to the backlog; a selected row leads to its place on the board.
import { Fragment, type ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Agreement, BoardItem, ChallengePoint, PartStage, PlanAuthor, PlanElement, PlanPage, SeenWrite, StageFacts } from '../../../core/proto/protocol.ts';
import { Drawing, StageMark, type ToolName } from '../drawings/index.tsx';
import { Failed, Loading } from '../signs/index.tsx';
import { records, serves } from '../page.ts';
import { stageSteps } from '../drawings/index.tsx';
import { usePackageActivity } from './package-activity.ts';
import { changedPackage, packageLabels } from './packages.tsx';
import { MenuChip } from './form.tsx';
import { Section } from './part-sections.tsx';
import { AuthorMark, TakeBackKey, WhatChanged } from './authored.tsx';
import { DeliveryRings } from './delivery.tsx';
import { BoardPinView } from './board-pin.tsx';
import { facesFor, parentOf } from './part-face.tsx';
import { readingOrder } from './part-order.ts';
import { selection } from './board-selection.ts';
import { showOnBoard } from './board-view.ts';
import './part-list.css';

const steps = stageSteps;
const columns = ['Part', 'Stage', 'Open', 'Package', 'Changed'] as const;
type Column = (typeof columns)[number];
const collate = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const rank = (facts?: PartStage) => (facts ? steps.reduce((n, s, i) => n + (facts[s] ? 1 << i : 0), 0) : -1);

export function PartMark({ facts, agreement, compact = false }: { facts?: PartStage; agreement?: Agreement; compact?: boolean }) {
  const last = steps.findLast((s) => facts?.[s]);
  return (
    <span class="part-stage">
      <StageMark facts={facts} />
      {last && <span>{last[0]!.toUpperCase() + last.slice(1)}</span>}
      {agreement === 'agreed' && <AgreedMark state={agreement} compact={compact} />}
    </span>
  );
}

/** A saved agreement shows on the board card and in the stage column of the list. */
function AgreedMark({ state, compact }: { state: Agreement; compact: boolean }) {
  if (state !== 'agreed') return null;
  return <span class="agreed-mark" data-on role={compact ? 'img' : undefined} aria-label={compact ? 'Agreed' : undefined} title="Agreed">
    <svg class="agreed-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6"/></svg>{!compact && 'Agreed'}
  </span>;
}

/** One entry of a part in the outline: a plan element, a pin on the board, or an open point. */
type Entry =
  | { kind: 'element'; key: string; element: PlanElement }
  | { kind: 'pin'; key: string; item: BoardItem }
  | { kind: 'point'; key: string; point: ChallengePoint };
type Group = { id: string; tool: ToolName; name: string; entries: Entry[] };
type Lookup = (key: string) => PlanElement | undefined;
/** The part view's order: the plan tools as numbered in the tool tray, then questions, then what is pinned. */
const planKinds = [
  ['flow', 'step', 'Steps'], ['states', 'state', 'States'], ['look', 'look', 'Screen drawings'],
  ['decision', 'decision', 'Decisions'], ['package', 'package', 'Packages'],
] as const;
const pinKinds = [['note', 'note', 'Notes'], ['picture', 'picture', 'Pictures'], ['pen', 'drawing', 'Drawings'], ['select', 'other', 'Pins']] as const;
const pinNames: Record<string, string> = { note: 'Note', picture: 'Picture', drawing: 'Drawing', shape: 'Shape', other: 'Pin' };

export const pointKey = (point: ChallengePoint) => 'challenge/' + point.id;
const openPoints = (page: PlanPage) => (page.challenges ?? []).filter((p) => p.resolution.state === 'open');
/** The point's evidence. “Points” adds `detail` to the protocol; a point without it has none. */
const pointDetail = (point: ChallengePoint) => (point as ChallengePoint & { detail?: string | null }).detail?.trim() ?? '';
const pinAuthor = (item: BoardItem): PlanAuthor | undefined =>
  item.pin?.author ?? (item.pin?.agent ? { kind: 'agent', agent: item.pin.agent } : undefined);
const entryAuthor = (entry: Entry): PlanAuthor | undefined | null =>
  entry.kind === 'element' ? entry.element.author : entry.kind === 'pin' ? pinAuthor(entry.item) : { kind: 'agent', agent: entry.point.agent };
const lookup = (page: PlanPage): Lookup => {
  const elements = new Map(page.items.map(({ element }) => [element.key, element]));
  return (key) => elements.get(key);
};

/** The part an element belongs to, through its parents. */
function partOf(element: PlanElement, parts: Set<string>, get: Lookup) {
  const seen = new Set<string>();
  let at = parentOf(element);
  while (at && !seen.has(at)) {
    if (parts.has(at)) return at;
    seen.add(at);
    const parent = get(at);
    at = parent ? parentOf(parent) : null;
  }
  return null;
}

/** A part's entries in closed counted rows, kinds without entries left out. */
function groupsOf(page: PlanPage, part: string, parts: Set<string>, get: Lookup): Group[] {
  const scoped = page.items.map((i) => i.element).filter((e) => e.body.kind !== 'part' && partOf(e, parts, get) === part);
  const element = (e: PlanElement): Entry => ({ kind: 'element', key: e.key, element: e });
  const groups: Group[] = planKinds.map(([tool, kind, name]) => {
    const found = scoped.filter((e) => e.body.kind === kind);
    return { id: tool, tool, name, entries: (kind === 'package' ? readingOrder(page.project_id, part, 'package', found) : found).map(element) };
  });
  groups.push({ id: 'challenge', tool: 'challenge', name: 'Open points',
    entries: openPoints(page).filter((p) => p.part === part).map((point) => ({ kind: 'point', key: pointKey(point), point })) });
  groups.push({ id: 'questions', tool: 'note', name: 'Questions', entries: scoped.filter((e) => e.body.kind === 'question').map(element) });
  const pins = (page.board ?? []).filter((i) => i.part === part && i.pin && i.pin.body.kind !== 'line');
  for (const [tool, kind, name] of pinKinds) {
    const kept = pins.filter((i) => i.pin!.body.kind === kind || (kind === 'drawing' && i.pin!.body.kind === 'shape'));
    groups.push({ id: kind, tool, name, entries: readingOrder(page.project_id, part, kind, kept).map((item) => ({ kind: 'pin', key: item.key, item })) });
  }
  return groups.filter((g) => g.entries.length);
}

/** “Show on board”: the board item the camera travels to for an outline entry. A part card and a pin are their own
 *  target; a point and a plan entry go to their part's card; an entry whose part has no card has no target. */
export function boardTarget(page: PlanPage, key: string): string | undefined {
  const placed = (at: string | null | undefined) => (at && page.board?.some((i) => i.key === at) ? at : undefined);
  const pin = page.board?.find((i) => i.key === key && i.pin);
  if (pin) return key;
  const point = page.challenges?.find((p) => pointKey(p) === key);
  if (point) return placed(point.part);
  const get = lookup(page), element = get(key);
  if (!element) return undefined;
  const parts = new Set(page.items.filter((i) => i.element.body.kind === 'part').map((i) => i.element.key));
  return placed(element.body.kind === 'part' ? key : partOf(element, parts, get));
}

/** What the outline keeps per project while the board stands in its place: opened rows, the selection, the board
 *  item a Show on board selected there and the board's selection as the List was left. */
type Outline = { parts: Set<string>; kinds: Set<string>; points: boolean; selected: string; shown?: string; left?: string };
const outlines = new Map<string, Outline>();
function outlineOf(project: string) {
  let outline = outlines.get(project);
  if (!outline) outlines.set(project, (outline = { parts: new Set(), kinds: new Set(), points: false, selected: '' }));
  return outline;
}
/** Where an entry stands in the outline: its part row and its kind row. */
function placeOf(page: PlanPage, key: string, parts: Set<string>, get: Lookup) {
  if (parts.has(key)) return { part: key };
  const element = get(key);
  const part = page.board?.find((i) => i.key === key)?.part ?? page.challenges?.find((p) => pointKey(p) === key)?.part ??
    (element ? partOf(element, parts, get) : null);
  if (!part || !parts.has(part)) return;
  const group = groupsOf(page, part, parts, get).find((g) => g.entries.some((e) => e.key === key));
  return group && { part, kind: group.id };
}

/** Rows the arrow keys walk: part rows, the open points row, kind rows and entry rows. */
const ROW = '[data-outline], .outline-body .section-toggle, .outline-body .plan-line';
const GROUP = '[data-outline], .section-toggle';

/** The selected entry's detail under its sentence, in a block that scrolls inside itself. */
function Detail({ children }: { children: ComponentChildren }) {
  return <div class="outline-detail"><div>{children}</div></div>;
}

function Chevron() {
  return <span class="outline-chevron" aria-hidden="true"><svg viewBox="0 0 16 16" class="section-chevron"><path d="m6 3 5 5-5 5"/></svg></span>;
}

export function PartList({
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
  facts?: StageFacts;
  error?: string;
  retry: () => void;
  open: (key: string) => void;
  selected: string;
  select: (key: string) => void;
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string, more?: ComponentChildren) => ComponentChildren;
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
  const { data, error: jobError, reload } = usePackageActivity(project);
  const by = (column: Column) =>
    setSort({ by: column, desc: sort.by === column ? !sort.desc : column === 'Changed' });
  const get = lookup(page);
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
    // Decision 4: an open question is plan content at its element and leaves every count.
  }
  const parts = new Set(elements.filter((e) => e.body.kind === 'part').map((e) => e.key));
  // One pass finds the parts with entries; a part without any has no disclosure.
  const filled = new Set<string>();
  for (const e of elements) if (e.body.kind !== 'part') { const at = partOf(e, parts, get); if (at) filled.add(at); }
  for (const i of page.board ?? []) if (i.part && i.pin && i.pin.body.kind !== 'line') filled.add(i.part);
  const points = openPoints(page).filter((p) => parts.has(p.part));
  for (const p of points) filled.add(p.part);
  const known = (key: string) => parts.has(key) || !!get(key) || !!page.board?.some((i) => i.key === key) || points.some((p) => pointKey(p) === key);
  const rows = elements
    .filter((e) => e.body.kind === 'part')
    .map((e) => {
      const stage = facts?.parts[e.key],
        lines = packages.get(e.key) ?? [];
      return {
        key: e.key,
        stage,
        agreement: page.items.find((i) => i.element.key === e.key)?.agreement,
        Part: e.name,
        Stage: rank(stage),
        Open: stage?.open_challenges ?? 0,
        Package: lines.map((line) => line.state).join(', '),
        description: lines.map((line) => line.name + ' — ' + line.state).join('\n'),
        Changed: stage?.changed ?? 0,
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

  // Arriving at the List: a single part or pin the person selected on the board opens its row and becomes the
  // selection. A board selection left untouched since the List, or the target of a Show on board, finds the outline
  // as it was left.
  const [arrival] = useState(() => {
    const chosen = selection(project);
    const one = chosen.length === 1 ? chosen[0]! : undefined;
    if (one && one !== outline.shown && chosen.join('\n') !== outline.left) {
      const place = placeOf(page, one, parts, get);
      if (place) {
        outline.parts.add(place.part);
        if (place.kind) outline.kinds.add(place.part + '\n' + place.kind);
        outline.selected = one;
      }
    }
    outline.shown = undefined;
    return known(outline.selected) ? outline.selected : '';
  });
  const arrived = useRef(false);
  const rowFor = (key: string) => root.current?.querySelector<HTMLElement>(
    '[data-outline][data-key="' + CSS.escape(key) + '"], [data-element="' + CSS.escape(key) + '"] > .plan-line');
  useLayoutEffect(() => {
    arrived.current = true;
    if (!arrival) return;
    if (arrival !== selected) select(arrival);
    rowFor(arrival)?.focus({ preventScroll: true });
    // Once the selection has drawn its detail, the whole entry comes into view.
    reveal.current = arrival;
  }, []);
  useLayoutEffect(() => {
    if (arrived.current) outline.selected = selected;
  }, [selected]);
  useLayoutEffect(() => () => { outline.left = selection(project).join('\n'); }, []);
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
    // The key appears with the selection, under a pointer that may be pressing a second time: that press belongs to
    // the row's double press.
    return target && <button type="button" class="btn show-on-board" onClick={(e) => { e.stopPropagation(); if (e.detail < 2) show(target); }}>Show on board</button>;
  };
  /** Closing a row keeps the keyboard on its row when the focus was inside. */
  const keep = (inside: Element | null | undefined, row: () => HTMLElement | null | undefined) => {
    if (inside?.contains(document.activeElement)) refocus.current = row;
  };
  const contentOf = (key: string) => root.current?.querySelector('[data-outline-content="' + CSS.escape(key) + '"]');
  // A selection hidden by a closing row lets go, unless the same point still shows in the other place it stands.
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
  const setKind = (part: string, group: Group, opened: boolean) => change((o) => {
    const id = part + '\n' + group.id;
    if (opened) return void o.kinds.add(id);
    const section = () => contentOf(part)?.querySelector<HTMLElement>('.part-section[aria-label="' + CSS.escape(group.name) + '"]');
    keep(section(), () => section()?.querySelector<HTMLElement>('.section-toggle'));
    o.kinds.delete(id);
    if (group.entries.some((e) => e.key === selected) && !inBacklog(selected)) select('');
  });

  const entryRow = (entry: Entry, glyph = false): ComponentChildren => {
    const fresh = newWrite(entry.key);
    if (entry.kind === 'element') {
      const e = entry.element, part = partOf(e, parts, get), holder = part ? get(part) : undefined;
      const faces = new Set(holder ? facesFor(holder, page).map((f) => f.picture.file) : []);
      return row(e, e.pictures.filter((p) => !faces.has(p.file)), 'outline-entry', showKey(e.key));
    }
    const current = selected === entry.key;
    const toggle = () => select(current ? '' : entry.key);
    if (entry.kind === 'point') {
      const { point } = entry, detail = pointDetail(point);
      return <div key={entry.key} data-element={entry.key} class={'plan-row summary-row outline-point' + (current ? ' selected' : '')}>
        <button type="button" class="plan-line" data-glyph={glyph || undefined} title={point.words} aria-expanded={current} onClick={toggle}>
          {glyph && <span class="mark-column outline-glyph"><Drawing name="challenge"/></span>}
          <span class="mark-column"><AuthorMark author={{ kind: 'agent', agent: point.agent }} fresh={!!fresh}/></span>
          <span class="sentence">{point.words}</span>
          <span class="row-trailing"><span class="entry-end"><DeliveryRings page={page} at={entry.key}/></span></span>
        </button>
        {/* Join: replace with EntryDetail from board-pin.tsx */}
        {current && detail && <Detail><p>{detail}</p></Detail>}
        {current && <div class="row-keys">{fresh && <TakeBackKey project={project} write={fresh}/>}{showKey(entry.key)}</div>}
      </div>;
    }
    const { item } = entry, pin = item.pin!, body = pin.body;
    const words = body.kind === 'note' ? body.words.trim() : '';
    const sentence = pin.says.trim() || words.split('\n')[0]!.trim() || pinNames[body.kind]!;
    return <div key={entry.key} data-element={entry.key} class={'plan-row summary-row outline-pin' + (current ? ' selected' : '')}>
      <button type="button" class="plan-line" title={sentence} aria-expanded={current} onClick={toggle}>
        <span class="mark-column"><AuthorMark author={pinAuthor(item)} fresh={!!fresh}/></span>
        <span class="sentence">{sentence}</span>
        <span class="row-trailing"><span class="entry-end"><DeliveryRings page={page} at={entry.key}/></span></span>
      </button>
      {/* Join: replace with EntryDetail from board-pin.tsx */}
      {current && (body.kind !== 'note' || words !== sentence) && <Detail><BoardPinView item={item} page={page} showAuthor={false}/></Detail>}
      {current && <div class="row-keys">{fresh && <><TakeBackKey project={project} write={fresh}/>
        <WhatChanged project={project} write={fresh} now={pin.says}/></>}{showKey(entry.key)}</div>}
    </div>;
  };

  const partContent = (part: string) => <div class="outline-body">
    {groupsOf(page, part, parts, get).map((group) => {
      const opened = outline.kinds.has(part + '\n' + group.id);
      return <Section key={group.id} tool={group.tool} name={group.name} count={group.entries.length} open={opened}
        toggle={() => setKind(part, group, !opened)}
        writers={group.entries.flatMap((e) => { const a = newWrite(e.key) && entryAuthor(e); return a ? [a] : []; })}
        delivery={<DeliveryRings page={page} at={group.entries.map((e) => e.key)}/>}>
        {group.entries.map((e) => entryRow(e))}
      </Section>;
    })}
  </div>;

  const pointsContent = () => <div class="outline-body outline-points">
    {rows.flatMap((r) => {
      const here = points.filter((p) => p.part === r.key);
      return here.length ? [<section key={r.key} class="outline-group" aria-label={r.Part}>
        <h2 class="outline-group-name" title={r.Part}>{r.Part}</h2>
        {here.map((point) => entryRow({ kind: 'point', key: pointKey(point), point }, true))}
      </section>] : [];
    })}
  </div>;

  /** The arrow keys walk the visible rows; Right and Left open and close; Enter on a part opens its part view;
   *  Escape closes the innermost open row around the keyboard. */
  const keys = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = event.target as HTMLElement;
    if (!root.current || !target.matches(ROW)) return;
    const all = [...root.current.querySelectorAll<HTMLElement>(ROW)];
    const index = all.indexOf(target);
    const group = target.matches(GROUP), expanded = target.getAttribute('aria-expanded') === 'true';
    const above = (el: HTMLElement) => {
      if (el.matches('[data-outline]')) return null;
      const section = el.closest('.part-section');
      if (section && !el.matches('.section-toggle')) return section.querySelector<HTMLElement>('.section-toggle');
      return el.closest('tr')?.previousElementSibling?.querySelector<HTMLElement>('[data-outline]') ?? null;
    };
    const toggle = (el: HTMLElement, opened: boolean) => {
      if (el.matches('.section-toggle')) return el.click();
      if (el.dataset.outline === 'points') return setPoints(opened);
      setPart(el.dataset.key!, opened);
    };
    const go = (el: HTMLElement | null | undefined) => {
      event.preventDefault();
      el?.focus();
    };
    switch (event.key) {
      case 'ArrowDown': return go(all[index + 1]);
      case 'ArrowUp': return go(all[index - 1]);
      case 'ArrowRight':
        event.preventDefault();
        if (!group || (!target.matches('.section-toggle') && target.dataset.filled === undefined)) return;
        if (!expanded) toggle(target, true);
        else if (all[index + 1] && above(all[index + 1]!) === target) all[index + 1]!.focus();
        return;
      case 'ArrowLeft':
        event.preventDefault();
        if (group && expanded) toggle(target, false);
        else above(target)?.focus();
        return;
      case 'Enter':
        if (target.dataset.outline === 'part') { event.preventDefault(); open(target.dataset.key!); }
        else if (target.dataset.outline === 'points') { event.preventDefault(); setPoints(!expanded); }
        return;
      case 'Escape': {
        // A selected entry closes its detail first, by the page's own Escape.
        if (!group && expanded) return;
        const innermost = group && expanded ? target : above(target);
        if (!innermost) return;
        event.preventDefault();
        innermost.focus();
        toggle(innermost, false);
        return;
      }
    }
  };
  /** A press selects the part's row and keeps the keyboard on it; the chevron opens or closes it in place. */
  const press = (event: MouseEvent, key: string, opened: boolean) => {
    const button = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-outline]');
    if ((event.target as Element).closest('.outline-chevron') && filled.has(key)) setPart(key, !opened);
    else select(selected === key ? '' : key);
    button?.focus({ preventScroll: true });
  };
  const span = columns.length + 1;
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
            Read stages again
          </button>
        </Failed>
      )}
      {jobError && <Failed>{jobError} <button class="btn" onClick={reload}>Read package activity again</button></Failed>}
      {serves('plan.facts') && !facts && !error && <Loading label="Reading part stages" />}
      {!!rows.length && (
        <>
          <div class="compact-sort">
            <MenuChip
              name={'Sort parts, ' + sort.by + ', ' + (sort.desc ? 'descending' : 'ascending')}
              label={sort.by + (sort.desc ? ' ↓' : ' ↑')}
              value={sort.by}
              options={columns.map((c) => ({ value: c, label: c }))}
              choose={(s) => by(s as Column)}
            />
          </div>
          <table aria-label="Parts">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c}
                    scope="col"
                    data-column={c}
                    aria-sort={sort.by === c ? (sort.desc ? 'descending' : 'ascending') : undefined}
                  >
                    <button type="button" onClick={() => by(c)}>
                      {c}
                      {sort.by === c && <span aria-hidden="true">{sort.desc ? ' ↓' : ' ↑'}</span>}
                    </button>
                  </th>
                ))}
                <th class="row-end" aria-hidden="true"/>
              </tr>
            </thead>
            <tbody>
              {points.length > 0 && <Fragment key="open-points">
                <tr class="outline-row outline-points-row" onClick={(e) => {
                  setPoints(!outline.points);
                  (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-outline]')?.focus({ preventScroll: true });
                }}>
                  <td data-column="Part">
                    <button type="button" class="outline-button" data-outline="points" data-key="open-points" data-filled aria-expanded={outline.points}>
                      <Chevron/><span class="outline-name">Open points</span>
                    </button>
                  </td>
                  <td data-column="Stage"/>
                  <td data-column="Open"><span title={points.length + (points.length === 1 ? ' open point' : ' open points')}>{points.length}</span></td>
                  <td data-column="Package"/>
                  <td data-column="Changed"/>
                  <td class="row-end"/>
                </tr>
                {outline.points && <tr class="outline-open" data-outline-content="open-points">
                  <td colSpan={span}>{pointsContent()}</td>
                </tr>}
              </Fragment>}
              {rows.map((r) => {
                const has = filled.has(r.key), opened = has && outline.parts.has(r.key), current = selected === r.key;
                return <Fragment key={r.key}>
                  <tr class={'outline-row' + (current ? ' selected' : '')} onClick={(e) => press(e, r.key, opened)}
                    onDblClick={(e) => { if (!(e.target as Element).closest('.outline-chevron')) open(r.key); }}>
                    <td data-column="Part">
                      <button type="button" class="outline-button" data-outline="part" data-key={r.key} title={r.Part}
                        data-filled={has || undefined} aria-expanded={has ? opened : undefined}>
                        {has ? <Chevron/> : <span class="outline-chevron" aria-hidden="true"/>}<span class="outline-name">{r.Part}</span>
                      </button>
                    </td>
                    <td data-column="Stage">
                      <PartMark facts={r.stage} agreement={r.agreement} compact />
                    </td>
                    <td data-column="Open">
                      {r.Open > 0 && <span title={r.Open + (r.Open === 1 ? ' open point' : ' open points')}>{r.Open}</span>}
                    </td>
                    <td data-column="Package" title={r.description}>
                      {r.Package}
                    </td>
                    <td data-column="Changed">
                      {!!r.Changed && (
                        <time
                          title={new Date(r.Changed).toLocaleString()}
                          dateTime={new Date(r.Changed).toISOString()}
                        >
                          {new Date(r.Changed).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                        </time>
                      )}
                    </td>
                    <td class="row-end">{current && <span class="row-end-key">{showKey(r.key)}</span>}</td>
                  </tr>
                  {opened && <tr class="outline-open" data-outline-content={r.key}>
                    <td colSpan={span}>{partContent(r.key)}</td>
                  </tr>}
                </Fragment>;
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
