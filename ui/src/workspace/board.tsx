import type { Fact } from './part-glance.ts';
import { LiveMarks, LivePlaces } from './live-work.tsx';
import { ChallengeCount } from '../signs/index.tsx';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Component, Fragment, type ComponentChildren, type TargetedPointerEvent } from 'preact';
import type {
  BoardItem,
  PinBody,
  PlanElement,
  PlanEdit,
  PlanPage,
  SeenWrite,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';
import { call, fail, redraw } from '../page.ts';
import { putBack, sentenceCase, wayBack } from './outcome.tsx';
import { ToolPlace, ToolTray } from './tool-tray.tsx';
import { useToolArrival } from './tool-arrivals.ts';
import { useArrivals } from './arrivals.ts';
import { Lamp, travel } from '../prism/effects.tsx';
import { shortcut, toolName, type PlanTool } from './plan-tools.ts';
import { BoardFailure, boardError } from './board-failure.tsx';
import { hit as keyHit } from '../keys.ts';
import { CallError, uuid7 } from '../client.ts';
import { cap } from '../capture.tsx';
import { VisionLines } from './vision.tsx';
import { AuthorMark, TakeBackKey, WhatChanged, authorName, isTakeBackKey, takeBackWrite } from './authored.tsx';
import { BoardPinView, EntryCard, EntryCardOpen, EntryLine, EntryOpen, docks, entryKinds, entryOf, hasDetail, writerOf } from './board-pin.tsx';
import { FacePicture } from './picture.tsx';
import { readingOrder } from './part-order.ts';
import { BoardThing, HandLanding, HandMotion, followConnections } from './board-hand-motion.tsx';
import { routes, type Link } from './connection-route.ts';
import { carry, selection, selectBoard, isLine } from './board-selection.ts';
import { useBoardView, freeRoom, readsAt, ringSelected, showOnBoard, type XY } from './board-view.ts';
import { focusSession, focusTerminal, layout as layoutOf, openPad, setLayout } from './model.ts';
import * as L from './layout.ts';
import { PROJECT, paneOf } from './layout.ts';
import { GAP, besideSpot, choosePartMode, canvasBoards, canvasOf, entriesOf, freeSpot, groundPitch, snapPoint, worldPosition, layoutGroups, pointHolder, titleEntry, titleSpot, type Box as CanvasBox, type CanvasEntry } from './part-canvas.ts';
import { Badges, BoardFace, BoardName, Counts, EntryPanel, GroupLabelView, MOCK_CAP, TitleFace } from './part-canvas.tsx';
import type { Played } from '../draw/diagram.tsx';
import { SET_ASIDE } from './challenges.tsx';
import { drawing, inkKind, takeCapture, useBoardHistory, useConnectionEdit } from './connection-edit.ts';
import { boardStepWords } from './change-words.ts';
import { Connections, ConnectionKeys, Ends, Handles, HandTie, connectionLayout, edgesInBox } from './connections.tsx';
import { CompactStatement, fitPartTitles, PartGlance } from './part-card.tsx';
import { planFor, boardOf, changeChallenge, writePlan } from './plan-reader.ts';
import { LandingPlace, landAt, useBoardHands } from './board-hands.tsx';
import { groupOf, origin } from './board-clipboard.ts';
import { references, startReference } from './board-drag.ts';
import { inkColors as colors, line } from './scratch-canvas.tsx';
import { OfferKey, SelectionKeys, ZoomControl, historySurface, standingOffer } from './board-keys.tsx';
import { DrawingBar, type Swatch } from './drawing-bar.tsx';
import { ShapeOutline, shapeColor, WeightGlyph, bounds, clickShape, dragShape, dragged, holdsWords, isLine as lineShape, penShortcut, shapeName, strokeWidth, weights, type Geometry, type PenTool } from './shapes.tsx';
import { Light } from '../craft/index.tsx';
import './board.css';
/** How long a played flow's step stays in play: the comet along the arrow into it, then the light passing it (draw.css). */
const PLAY_STEP = 1500;

/** A shape resized by one of its grips: a box kind keeps the opposite corner where it is, a line keeps its other end.
 *  Shift keeps the box square and the line straight. */
function regrip(was: Geometry, grip: string, p: XY, shift: boolean, line: boolean): Geometry {
  if (line) {
    if (grip === 'end') return dragShape('line', { x: was.x, y: was.y }, p, shift);
    const g = dragShape('line', { x: was.x + was.w, y: was.y + was.h }, p, shift);
    return { x: g.x + g.w, y: g.y + g.h, w: -g.w, h: -g.h };
  }
  const b = bounds(was);
  const fixed = { x: grip.includes('w') ? b.x + b.w : b.x, y: grip.includes('n') ? b.y + b.h : b.y };
  const g = dragShape('box', fixed, p, shift);
  return { ...g, w: Math.max(8, g.w), h: Math.max(8, g.h) };
}
const newPin = (body: PinBody, says: string, p: XY, part: string | null): BoardItem => ({
  key: 'pin/' + uuid7(),
  ...p,
  part,
  pin: { says, body, agent: null },
});
type Drag = {
  mode: 'pan' | 'move' | 'box' | 'ink' | 'shape' | 'resize';
  count?: Fact;
  /** A resize: the grip pressed (a corner of a box kind, an end of a line) and the shape as it was. */
  grip?: string;
  was?: Geometry;
  pitch?: number;
  bounds?: Map<string, { w: number; h: number; radius: string }>;
  start: XY;
  here: XY;
  key: string;
  items: BoardItem[];
  initial: string[];
  rev: number;
  shifted: boolean;
  duplicate: boolean;
  clearOnClick?: boolean;
  moved: boolean;
  pointer?: number;
  capture?: Element;
  cameraStart?: XY;
  portOrigin?: XY;
  occupied?: CanvasBox[];
  canAttach?: boolean;
  motion?: HandMotion;
};
type Editor = { item: BoardItem; value: string; fresh: boolean; rev: number };
type ShapeBody = Extract<PinBody, { kind: 'shape' }>;
const shapeOf = (i?: BoardItem): ShapeBody | undefined => (i?.pin?.body.kind === 'shape' ? i.pin.body : undefined);
/** A board shape's colour as CSS: a sketch colour by its name, an added colour by its hex. */

const title = (n: string) => n[0]!.toUpperCase() + n.slice(1);
type Props = {
  page: PlanPage;
  openPart: (key: string) => void;
  followCount?: (part: string, kind: Fact) => void;
  countKeys?: string[];
  addPart: (then?: PlanTool) => void;
  usePlanTool: (tool: PlanTool, part: string | null) => void;
  details?: () => void;
  status: (key: string) => string | undefined;
  children?: ComponentChildren;
  path?: ComponentChildren;
  /** “Same page”: the part whose inside this board shows; absent on the project board. */
  scope?: string;
  /** The part itself, whose sentence stands as the caption over its canvas. */
  caption?: PlanElement;
  /** Whether an entry is new to this device, for as long as the person stays (project.tsx keeps the visit). */
  fresh?: (key: string) => boolean;
  /** Escape with nothing selected leaves a part's canvas. */
  leave?: () => void;
};
/** The height the service keeps for the purpose on the project board when it lays parts out under it
 *  (core/src/plan/board.rs, `sync_cards`). */
const PURPOSE_ROOM = 164;
const PROJECT_PITCH = 24;
function releaseCapture(board: HTMLElement | null, hand?: Drag | null) {
  if (!board) return;
  delete board.dataset.dragging;
  delete board.dataset.panning;
  if (hand?.pointer !== undefined && hand.capture?.hasPointerCapture(hand.pointer)) hand.capture.releasePointerCapture(hand.pointer);
}

type CardProps = {
  page: PlanPage; part: PlanElement; points: number; level: Parameters<typeof PartGlance>[0]['level'];
  follow: (part: string, kind: Fact) => void; status?: string | null; enter: (key: string) => void;
};

// A drag moves the board shell. Unchanged neighbouring faces should do no render work.
class CardContents extends Component<CardProps> {
  override shouldComponentUpdate(next: CardProps) {
    return (Object.keys(next) as (keyof CardProps)[]).some(key => next[key] !== this.props[key]);
  }

  override render({ page, part, points, level, status, enter, follow }: CardProps) {
    return <PartGlance page={page} part={part} open={points} level={level} follow={kind => follow(part.key, kind)} enter={() => enter(part.key)}>
      {status && <small class="board-status" data-review={status === 'Changed outside Align52' || undefined}>{status}</small>}
    </PartGlance>;
  }
}
export function ProjectBoard(props: Props) {
  const { page, openPart, addPart, usePlanTool, status, children, scope, caption } = props;
  const project = page.project_id,
    reader = planFor(project);
  const { port, plane, camera, draw, local, world, fit, resized, stopFollowing, zoomTo, gestured, framed, projectDetail } = useBoardView(project, scope);
  const ordered = scope ? [] : page.items
    .map((i) => i.element)
    .filter((e) => e.body.kind === 'purpose' || e.body.kind === 'part' || e.body.kind === 'other');
  const scoped = boardOf(page, scope);
  // Inside a part, its boards (the service's canvas, with the places the person gave them) stand where the cards do.
  const canvas = useMemo(() => scope ? canvasBoards(page, scope) : undefined, [page, scope]);
  const byKey = new Map([...scoped, ...(canvas?.items ?? [])].map((i) => [i.key, i]));
  const challenges = useMemo(() => {
    const counts = new Map<string, number>();
    for (const point of page.challenges ?? []) {
      if (point.resolution.state !== 'open') continue;
      counts.set(point.at, (counts.get(point.at) ?? 0) + 1);
      if (point.part !== point.at) counts.set(point.part, (counts.get(point.part) ?? 0) + 1);
    }
    return counts;
  }, [page.challenges]);
  const cards = canvas ? canvas.items : ordered.flatMap((e) => byKey.get(e.key) ?? []);
  const cardKeys = new Set(cards.map((i) => i.key));
  // “Same page”: an entry placed as a title stands as a large sentence, a pin among them.
  const titles = scoped.filter((i) => i.title);
  const insidePart = (i: BoardItem) => !scope && docks(i) && cardKeys.has(i.part!);
  const pins = scoped.filter(i => i.pin && !i.title && !insidePart(i));
  const items = [...cards, ...pins.filter((i) => !isLine(i) && !cardKeys.has(i.key)), ...titles],
    lines = pins.filter(isLine);
  // Inside a part, a text docks under the board it belongs to.
  const isDocked = (i: BoardItem) => !!scope && docks(i) && byKey.has(i.part!);
  const entries = useMemo(() => (scope ? entriesOf(page, scope) : []), [scope, page]);
  const fresh = (key: string) => !!props.fresh?.(key) || !!reader.newWrites(key).length;
  const [tool, setToolState] = useState<ToolName>('select');
  const toolRef = useRef<ToolName>('select');
  const setTool = (next: ToolName) => { toolRef.current = next; setToolState(next); };
  const [targets, askTarget] = useState<PlanTool>();
  const [from, connectFrom] = useState('');
  const inkPart = useRef<string | null>(null);
  const filePlace = useRef<{ point: XY; part: string | null } | undefined>(undefined);
  const { arrival, dismiss } = useToolArrival(page);
  const agent = arrival?.agent;
  // “Same page”: a place where an agent acts is visibly live for as long as the service reports it.
  const live = useContext(LivePlaces);
  useArrivals(page, plane, port, scope, live);
  // “Proofs”: a proof's board is live, as a place an agent acts at is, while its run runs.
  const proving = new Set(page.items.filter((i) => i.last_run?.proof?.outcome === 'running').map((i) => i.element.key));
  const scopeName = scope ? page.items.find((x) => x.element.key === scope)?.element.name : undefined;
  useLayoutEffect(() => {
    if (arrival?.tool !== 'challenge') return;
    const label = plane.current?.querySelector('[data-caption="' + CSS.escape(arrival.at) + '"]');
    const key = port.current?.parentElement?.querySelector('.tool-tray [data-tool=challenge]');
    if (label && key) return travel(key, label, label);
  }, [arrival?.id]);
  const selected = selection(project);
  const lastFocus = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!lastFocus.current || lastFocus.current.isConnected || document.activeElement !== document.body) return;
    lastFocus.current = null;
    const key = selected.length === 1 ? CSS.escape(selected[0]!) : null;
    const target = key && plane.current?.querySelector<HTMLElement>('[data-edge="' + key + '"], [data-board-key="' + key + '"] .board-card, [data-dock-key="' + key + '"] > .dock-entry');
    (target || port.current)?.focus({preventScroll:true});
  }, [selected, page.rev]);
  const onlyItem = selected.length === 1 ? items.find(i => i.key === selected[0]) : undefined;
  const onlyElement = onlyItem && ordered.find(e => e.key === onlyItem.key);
  const selectedPins = pins.filter((p) => selected.includes(p.key));
  const connectionCount = selectedPins.filter(isLine).length;
  const deleteLabel = connectionCount && connectionCount < selectedPins.length ? 'Delete selected pins and connections'
    : connectionCount ? (connectionCount === 1 ? 'Delete connection' : 'Delete ' + connectionCount + ' connections')
    : selectedPins.length === 1 ? 'Delete pin' : 'Delete ' + selectedPins.length + ' pins';
  const select = (keys: string[]) => selectBoard(project, keys);
  /** An entry pressed while it was not selected opens once the press is released, so its opened face does not lie
   *  over the row a drag starts from. */
  const [held, hold] = useState<string>();
  // “Realignment”, decisions 1 and 2: selecting a card acknowledges its new writes on this device. While the card
  // stays selected, its keys still offer to take the agent's write back.
  const [seenHere, setSeenHere] = useState<Map<string, SeenWrite>>(new Map());
  useEffect(() => {
    // The purpose card shows the four vision lines, so selecting it acknowledges all four.
    if (drag.current?.mode === 'move') return;
    const writes = reader.acknowledge(selected.flatMap((k) => k === 'purpose' ? ['purpose', 'vision/for-whom', 'vision/done-when', 'vision/left-out'] : [k]));
    setSeenHere((was) => {
      const kept = new Map([...was].filter(([key]) => selected.includes(key)));
      for (const w of writes) kept.set(w.at, w);
      return kept.size === was.size && [...kept].every(([k, w]) => was.get(k) === w) ? was : kept;
    });
  }, [selected.join('\n'), page.unseen?.length, held]);
  const [edit, setEdit] = useState<Editor>();
  // Section 1 of the owner's first try: a failed board action is one line over the board's lower edge, and it leaves
  // when the next action works. A refused move shows its reason at the card that went back.
  const [failure, setFailure] = useState<{ error: Error; card?: string; n: number }>();
  const say = (cause: unknown, card?: string) => setFailure({ error: boardError(cause), card, n: Date.now() });
  const [refusedInk, setRefusedInk] = useState<ScratchStroke[]>([]);
  const [ink, setInk] = useState<ScratchStroke[] | null>(null),
    [color, chooseColor] = useState(0);
  // “The drawing bar”: the Pen's shape, weight and colours. The palette is the sketch colours, then every colour this
  // board's drawings and shapes already use, then those added here.
  const [penTool, setPenTool] = useState<PenTool>('free'),
    [penWeight, setPenWeight] = useState(2),
    [added, addColour] = useState<string[]>([]);
  const custom = [...new Set([
    ...pins.flatMap((i) => (i.pin?.body.kind === 'shape' && i.pin.body.color.startsWith('#') ? [i.pin.body.color] : i.pin?.body.kind === 'drawing' ? i.pin.body.pad.colors : [])),
    ...added,
  ])];
  const palette: Swatch[] = [...colors.map((c) => ({ value: 'var(--sketch-' + c + ')', name: title(c) })), ...custom.map((c) => ({ value: c, name: c }))];
  const colourAt = (i: number) => (i < colors.length ? colors[i]! : custom[i - colors.length] ?? colors[0]!);
  // A shape being drawn (world coordinates) and a shape being resized, shown until the board has saved them.
  const [sketch, setSketch] = useState<{ kind: Exclude<PenTool, 'free'>; g: Geometry }>();
  const [resizing, setResizing] = useState<{ key: string; g: Geometry; until?: number }>();
  const drag = useRef<Drag | null>(null),
    mousePointer = useRef<number | undefined>(undefined),
    space = useRef(false),
    lastPointer = useRef<XY | null>(null);

  // `until`: the dropped cards stay at the drop point until the page reaches this revision (UI rule 10).
  const [preview, move] = useState<{ drag: Drag; dx: number; dy: number; targets?: Map<string, XY>; owner?: string | null; kept?: true; until?: number }>();
  // A drag that ends without a drop clears its preview, and leaves a drop that is saving where it is.
  const unmove = () => move((now) => (now?.kept ? now : undefined));
  const landed = preview?.until !== undefined && page.rev >= preview.until;
  useLayoutEffect(() => {
    if (!landed) return;
    const id = window.setTimeout(() => move(now => now?.drag === preview?.drag ? undefined : now), 160);
    return () => clearTimeout(id);
  }, [landed, preview?.drag]);
  const file = useRef<HTMLInputElement>(null),
    editing = useRef<HTMLTextAreaElement>(null);
  const history = useBoardHistory(project, scope, keys => { setFailure(undefined); select(keys); }, say);
  const connections = useConnectionEdit(page, keys => { setFailure(undefined); select(keys); }, history, say, drag, scope);
  const selectedLine = selected.length === 1 ? lines.find((i) => i.key === selected[0]) : undefined;
  const busy = useRef(false);
  const nudges = useRef(Promise.resolve());
  const [sizes, measure] = useState<Record<string, XY>>({});
  // Sample one transition for the entire project. Surfaces and route endpoints use the same height in each render.
  const [tileProgress, setTileProgress] = useState(0);
  useLayoutEffect(() => {
    if (scope) return;
    let frame = 0;
    const target = projectDetail === 'title' ? 1 : 0;
    const sample = () => {
      const progress = Number(getComputedStyle(port.current!).getPropertyValue('--tile-progress'));
      setTileProgress(progress);
      if (progress !== target) frame = requestAnimationFrame(sample);
    };
    sample();
    return () => cancelAnimationFrame(frame);
  }, [scope, projectDetail]);
  // Where each docked row stands within its part's card, as the dock lays it out.
  const [offsets, place] = useState<Record<string, XY>>({});
  const center = () => world({ x: port.current!.clientWidth / 2, y: port.current!.clientHeight / 2 });
  const hit = (x: number, y: number, partOnly = false, except = '') =>
    document
      .elementsFromPoint(x, y)
      .map((el) => el.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey)
      .find((k) => k && k !== except && (!partOnly || k.startsWith('part/')));
  // Until a board is measured, its size is told from its kind.
  const guessed: Record<string, XY> = { mock: { x: 480, y: 348 }, flow: { x: 560, y: 150 }, states: { x: 420, y: 260 }, architecture: { x: 500, y: 280 }, proof: { x: 420, y: 130 }, text: { x: 300, y: 200 }, lanes: { x: 900, y: 320 }, choice: { x: 380, y: 300 } };
  const nearSize = (key: string) => sizes[key] ?? (canvas?.boards.get(key) ? guessed[canvas.boards.get(key)!.kind]! : byKey.get(key)?.title ? { x: 360, y: 64 } : { x: key.startsWith('part/') ? 280 : 256, y: 100 });
  const size = (key: string) => {
    const near = nearSize(key), title = sizes['title:' + key];
    return tileProgress && title ? { x: near.x, y: near.y + tileProgress * (title.y - near.y) } : near;
  };
  // “Same page”, 3.3: inside a part, the window lays the groups and their boards out. The width of a row is the room
  // the board had when the part opened, at 100 %, so that it holds still while the person is here; never narrower than
  // a mock at its cap, so a row wraps before a board runs off to the right. A board laid out once in this visit keeps
  // its slot when the person moves it: nothing else moves until the part opens again.
  const [rowWidth, setRowWidth] = useState(0);
  useLayoutEffect(() => {
    if (scope && port.current) setRowWidth(Math.min(1680, Math.max(MOCK_CAP.w, freeRoom(port.current).w - 64)));
  }, [scope]);
  const visitLaid = useRef(new Set<string>());
  // Titles of the part itself stand on the caption's line while it has room, else under it, before the groups.
  const heads = useMemo(() => {
    const at = new Map<string, XY>(), caption = sizes[scope ?? ''] ?? { x: 600, y: 40 };
    let x = caption.x + GAP.title, bottom = caption.y;
    if (!scope) return { at, bottom };
    for (const t of titles) {
      if (t.by_person || titleEntry(page, scope, t)?.holder) continue;
      const s = size(t.key);
      if (x + s.x <= (rowWidth || 1280)) { at.set(t.key, { x, y: 0 }); x += s.x + GAP.title; bottom = Math.max(bottom, s.y); }
      else { at.set(t.key, { x: 0, y: bottom + GAP.board / 2 }); bottom += GAP.board / 2 + s.y; }
    }
    return { at, bottom };
  }, [scope, page.board, sizes, rowWidth]);
  const laid = useMemo(() => {
    if (!scope || !canvas) return undefined;
    for (const i of canvas.items) if (!i.by_person) visitLaid.current.add(i.key);
    const boards = canvas.items.map(i => {
      const kind = canvas.boards.get(i.key)!.kind;
      return { key: i.key, group: i.group ?? '', kind, nameInside: !!i.pin && kind === 'text', moved: i.by_person ? { x: i.x, y: i.y } : undefined };
    });
    return layoutGroups(canvasOf(page, scope)?.groups ?? [], boards, size, {
      top: heads.bottom + GAP.caption, width: rowWidth || 1280, laid: (key) => visitLaid.current.has(key),
    });
  }, [scope, page.board, page.canvases, sizes, rowWidth, heads]);
  // A heading over a row of pictures stands lower, as far as their surfaces begin (part-canvas.ts, GAP.bare).
  const labelBox = (l: { name: string; x: number; y: number; flows: string[]; bare?: number }): CanvasBox =>
    ({ x: l.x, y: l.y, w: sizes['label:' + l.name]?.x ?? 40 + l.name.length * 9 + (l.flows.length ? 64 : 0), h: l.bare ?? 28 });
  /** A board's place inside a part: where the person put it, else where the window lays it out. */
  const boardPlace = (i: BoardItem): XY => (laid && !i.by_person && laid.at.get(i.key)) || i;
  // Titles the window places stand beside their thing in free room; a title the person moved keeps its place.
  const titlePlaces = useMemo(() => {
    const at = new Map<string, XY>();
    if (!scope || !laid) return at;
    const taken: CanvasBox[] = [
      { x: 0, y: 0, ...(sizes[scope] ? { w: sizes[scope]!.x, h: sizes[scope]!.y } : { w: 600, h: 40 }) },
      ...(canvas?.items ?? []).map((i) => ({ ...boardPlace(i), w: size(i.key).x, h: size(i.key).y })),
      ...laid.labels.map(labelBox),
      ...titles.filter((t) => t.by_person).map((t) => ({ x: t.x, y: t.y, w: size(t.key).x, h: size(t.key).y })),
    ];
    for (const t of titles) if (heads.at.has(t.key)) taken.push({ ...heads.at.get(t.key)!, w: size(t.key).x, h: size(t.key).y });
    for (const t of titles) {
      if (t.by_person || heads.at.has(t.key)) continue;
      const holder = titleEntry(page, scope, t)?.holder;
      const thing = holder && byKey.get(holder) ? { ...boardPlace(byKey.get(holder)!), w: size(holder).x, h: size(holder).y } : taken[0]!;
      const p = titleSpot(thing, size(t.key), taken, [], rowWidth || 1280);
      at.set(t.key, p);
      taken.push({ ...p, w: size(t.key).x, h: size(t.key).y });
    }
    return at;
  }, [laid, page.board, sizes]);
  // The laid-out places follow the measured sizes: a camera that frames the opening or a place frames it again.
  useLayoutEffect(() => {
    if (laid && plane.current) resized([...plane.current.querySelectorAll<HTMLElement>(':scope > [data-board-key]')]);
  }, [laid, titlePlaces]);
  // “Craft”: the purpose stands whole, taller than the room the service keeps for it (PURPOSE_ROOM); at rest it grows
  // upwards from the foot of that room, so that nothing placed under it comes to lie beneath it. While it is selected
  // (its lines open to change) it holds its top where the person reaches it and grows downwards over what is under it,
  // as a selected card lies over its neighbours.
  const purposeRest = useRef(PURPOSE_ROOM);
  if (!selected.includes('purpose') && sizes.purpose) purposeRest.current = sizes.purpose.y;
  const grownBy = Math.max(0, purposeRest.current - PURPOSE_ROOM);
  // Legacy card writes did not set by_person. The Record also supplies the order of hand
  // placements when two measured boxes really do overlap. Consume only new rows on refresh.
  const placements = useRef({ newest: '', ranks: new Map<string, number>() });
  const [placementVersion, placedAgain] = useState(0);
  const grown = (i: BoardItem): XY => i.key === 'purpose' && !i.by_person && !placements.current.ranks.has(i.key)
    ? { x: i.x, y: i.y - grownBy } : i;
  useEffect(() => {
    if (scope) return;
    let here = true;
    const seen = placements.current;
    void (async () => {
      let before: string | undefined, newest = '', caughtUp = false;
      const changes = new Map<string, number>();
      do {
        const batch = await call('plan.record', {project_id: project, decisions: false, before});
        newest ||= batch.lines[0]?.id ?? '';
        for (const row of batch.lines) {
          if (row.id === seen.newest) { caughtUp = true; break; }
          if (row.who === 'you' && (row.action === 'moved' || row.action === 'added' && row.place.startsWith('pin/')) && !changes.has(row.place))
            changes.set(row.place, row.when);
        }
        before = batch.next ?? undefined;
      } while (here && before && !caughtUp);
      if (!here) return;
      seen.newest = newest;
      for (const [key, when] of changes) seen.ranks.set(key, when);
      if (changes.size) placedAgain(n => n + 1);
    })().catch(() => {});
    return () => { here = false; };
  }, [project, scope, page.record_version]);
  const projectPlaces = useMemo(() => {
    const at = new Map<string, XY>();
    if (scope) return at;
    const ranks = placements.current.ranks;
    const loosePin = (i: BoardItem) => !!(i.pin && !i.by_person);
    const byHand = (i: BoardItem) => !loosePin(i) && !!(i.by_person || ranks.has(i.key));
    const tier = (i: BoardItem) => byHand(i) ? 0 : i.key === 'purpose' ? 1 : loosePin(i) ? 2 : 3;
    const rank = (i: BoardItem) => ranks.get(i.key) ?? Infinity;
    const ordered = items.filter(i => !isDocked(i)).sort((a,b) => {
      const t = tier(a) - tier(b);
      if (t) return t;
      const ra = rank(a), rb = rank(b);
      return ra === rb ? 0 : ra - rb;
    });
    const taken: CanvasBox[] = [], placedBoxes: CanvasBox[] = [];
    for (const item of ordered) {
      const shape = shapeOf(item), {x: w, y: h} = nearSize(item.key);
      const start = grown(item);
      const box = shape ? bounds({...item, w:shape.w, h:shape.h}) : {...start, w, h:item.key === 'purpose' ? purposeRest.current : h};
      // Hand-placed cards and shapes stay where dropped (later overlaps yield at 0 clearance).
      // Unmoved purpose clears hand-placed cards but not free pins. Free pins and ink keep their
      // coordinates. Automatic parts clear everything by PROJECT_PITCH.
      const t = tier(item);
      const place = t === 2
        ? box
        : freeSpot(box, t < 2 ? placedBoxes : taken, [], t === 0 ? 0 : PROJECT_PITCH, PROJECT_PITCH, {x:0, y:0});
      if (place.x !== box.x || place.y !== box.y) at.set(item.key, {x:start.x + place.x-box.x, y:start.y + place.y-box.y});
      const occupied = {...box, ...place};
      taken.push(occupied);
      if (t !== 2) placedBoxes.push(occupied);
    }
    return at;
  }, [scope, page.items, page.board, sizes, grownBy, placementVersion]);
  useLayoutEffect(() => {
    if (!scope && plane.current) resized([...plane.current.querySelectorAll<HTMLElement>(':scope > [data-board-key]')]);
  }, [projectPlaces]);
  const home = (i: BoardItem): XY => (!scope ? projectPlaces.get(i.key) ?? grown(i) : i.title ? (i.by_person ? i : heads.at.get(i.key) ?? titlePlaces.get(i.key) ?? i) : boardPlace(i));
  /** A shape's place and size, as saved or as it is being resized. */
  const geometry = (i: BoardItem, at: XY = i): Geometry | undefined => {
    const b = shapeOf(i);
    if (!b) return;
    return resizing?.key === i.key && !(resizing.until !== undefined && page.rev >= resizing.until) ? resizing.g : { x: at.x, y: at.y, w: b.w, h: b.h };
  };
  const dragging = (i: BoardItem) => preview?.drag.mode === 'move' && preview.drag.items.some((x) => x.key === i.key);
  /** A docked row dragged off its card is drawn free at the pointer until the board has saved the drop. */
  const draggedOff = (i: BoardItem) => isDocked(i) && dragging(i) && !preview!.drag.items.some((x) => x.key === i.part);
  const dockedNow = (i: BoardItem) => isDocked(i) && !draggedOff(i);
  /** A docked row has no place of its own: it stands under its part's card and moves with it. */
  const dockPlace = (i: BoardItem): XY => {
    const card = byKey.get(i.part!)!,
      at = pos(card),
      o = offsets[i.key] ?? { x: 0, y: size(card.key).y };
    return { x: at.x + o.x, y: at.y + o.y };
  };
  const pos = (i: BoardItem): XY => {
    const start = dragging(i) && preview!.drag.items.find(x => x.key === i.key);
    if (start && (!isDocked(i) || draggedOff(i))) {
      if (preview!.kept) return preview!.targets!.get(i.key)!;
      return { x: start.x + preview!.dx, y: start.y + preview!.dy };
    }
    return isDocked(i) ? dockPlace(i) : home(i);
  };
  const write = async (put: BoardItem[], remove: string[] = [], rev = page.rev, plan: PlanEdit[] = [], action?: import('../../../core/proto/protocol.ts').BoardAction) => {
    if (busy.current) throw new CallError('conflict', 'A board edit is saving.');
    busy.current = true;
    try {
      // A new pin belongs to the canvas on which its tool was used.
      const placed = scope ? put.map(i => i.pin && !i.scope && !byKey.has(i.key) ? { ...i, scope } : i) : put;
      const result = await history.writing(reader.editBoard(placed, remove, rev, plan, undefined, action),
        (result) => history.remember(result.action_id, selected, put.map(item => item.key), boardStepWords(page, put, remove, plan)));
      setFailure(undefined);
      return result;
    } finally {
      busy.current = false;
    }
  };
  const hands = useBoardHands(page, selected, select, write, point => {
    const c = camera.current;
    return {x:c.x+point.x*c.z,y:c.y+point.y*c.z};
  });
  const attempt = (work: () => Promise<unknown>) => void work().catch((e) => say(e));
  const attachedPlace = (part: string | null, p: XY) => {
    const card = part && byKey.get(part);
    if (!card) return p;
    // The first agreed face grows above the part's words. Leave that room
    // when placing an attached pin, so its stored position can stay put.
    const face = plane.current?.querySelector('[data-part="'+CSS.escape(card.key)+'"] .face-art');
    let x = card.x, y = card.y + Math.ceil(size(card.key).y) + (face ? 0 : 108) + 26;
    while (items.some(i => !isLine(i) && x < i.x + size(i.key).x + 12 && x + 216 + 12 > i.x &&
      y < i.y + size(i.key).y + 12 && y + 96 + 12 > i.y)) x += 256;
    return { x, y };
  };
  const note = (point: XY, part: string | null) => {
    const item = newPin({ kind: 'note', words: '' }, '', point, part);
    setEdit({ item, value: '', fresh: true, rev: page.rev });
  };
  // The field leaves the page once its words are saved; its blur then must not save the same words a second time.
  const finished = useRef<Editor>(undefined);
  const finishEdit = () => {
    if (!edit || finished.current === edit) return;
    const value = edit.value.trim(),
      i = edit.item;
    // A shape's words may be emptied; a fresh note or text without words is not kept.
    if (!value && (edit.fresh || !shapeOf(i) || value === i.pin?.says)) {
      setEdit(undefined);
      return;
    }
    if (shapeOf(i) && !edit.fresh && value === i.pin?.says) {
      setEdit(undefined);
      return;
    }
    const body = i.pin!.body;
    finished.current = edit;
    // The field holds a note's sentence. Pinned words that say more than the sentence stay as its detail.
    const words = body.kind === 'note' && !edit.fresh && body.words.trim() !== entryOf(i)?.sentence ? body.words : value;
    attempt(async () => {
      try {
        await write(
          [
            {
              ...i,
              pin: {
                ...i.pin!,
                says: value,
                body: body.kind === 'note' ? { kind: 'note', words } : body,
              },
            },
          ],
          [],
          edit.rev,
        );
      } catch (e) {
        // A refused save leaves the field open to be saved again.
        finished.current = undefined;
        throw e;
      }
      setEdit(undefined);
      select([i.key]);
    });
  };
  const finishInk = () => {
    connections.finishDrawing();
    setTool('select');
    setInk(null);
  };
  /** A shape the Pen drew: a line or an arrow from one thing to another becomes a connection, as a pen stroke between
   *  two cards does; text opens its field; a box, an ellipse or a diamond is saved and takes the words typed next. */
  const placeShape = (kind: Exclude<PenTool, 'free'>, g: Geometry, from: string, to: string | undefined, rev: number) => {
    setSketch(undefined);
    const ends = (k?: string) => !!k && byKey.has(k) && !lineShape(shapeOf(byKey.get(k))?.shape ?? 'box') && !isLine(byKey.get(k)!);
    if (lineShape(kind) && from !== to && ends(from) && ends(to)) {
      connections.make(from, to!, kind === 'arrow' ? 'leads-to' : 'joins', rev);
      return;
    }
    const item: BoardItem = { key: 'pin/' + uuid7(), x: g.x, y: g.y, part: null,
      pin: { says: '', agent: null, body: { kind: 'shape', shape: kind, w: g.w || 1, h: kind === 'line' || kind === 'arrow' ? g.h : g.h || 1, color: colourAt(color), weight: penWeight } } };
    if (kind === 'text') return setEdit({ item, value: '', fresh: true, rev: page.rev });
    attempt(async () => {
      const result = await write([item]);
      select([item.key]);
      if (holdsWords(kind)) setEdit({ item, value: '', fresh: false, rev: result.rev });
    });
  };
  const reshape = (i: BoardItem, change: Partial<ShapeBody>) => {
    const b = shapeOf(i)!;
    attempt(() => write([{ ...i, pin: { ...i.pin!, body: { ...b, ...change } } }]));
  };
  const moving = (keys: string[]) =>
    items
      .filter((i) => keys.includes(i.key) || (!!i.part && keys.includes(i.part)))
      .map((i) => (isDocked(i) ? { ...i, ...dockPlace(i) } : { ...i, ...home(i) }));
  const erase = () =>
    attempt(async () => {
      const keys = selection(project);
      const removed = pins.filter(
        (i) =>
          keys.includes(i.key) ||
          (i.pin?.body.kind === 'line' &&
            [i.pin.body.from, i.pin.body.to].some((k) => keys.includes(k) && k.startsWith('pin/'))),
      );
      if (!removed.length) return;
      await write(
        [],
        removed.map((i) => i.key),
      );
      select(selected.filter((k) => !removed.some((i) => i.key === k)));
    });
  const open = (key: string) => {
    const i = byKey.get(key);
    // Inside a part, a double-click on a board or a title frames it; a mock fills the room.
    if (scope && (canvas?.boards.has(key) || i?.title || key === scope)) return fit(key, false, false, canvas?.boards.get(key)?.kind === 'mock');
    if (key.startsWith('part/')) {
      choosePartMode(project, key, 'canvas');
      openPart(key);
    }
    else if (i?.pin?.body.kind === 'drawing') openPad(project, { ...cap, boardPin: key });
    else if (i?.pin && i.pin.body.kind !== 'line')
      setEdit({
        item: i,
        value: i.pin.body.kind === 'note' ? entryOf(i)!.sentence : i.pin.says,
        rev: page.rev,
        fresh: false,
      });
  };
  const layoutPlace = (i: BoardItem): XY => {
    if (preview && !preview.kept && dragging(i))
      return preview.drag.items.find(item => item.key === i.key)!;
    return pos(i);
  };
  const box = (i: BoardItem) => {
    const p = layoutPlace(i),
      g = geometry(i, p);
    if (g) return bounds(g);
    const s = size(i.key);
    return { x: p.x, y: p.y, w: s.x, h: s.y };
  };
  // Ports touch the surface of the card, above any docked rows.
  const surfaceBox = (key: string, footprint: CanvasBox) => {
    const s = sizes['surface:' + key];
    return s ? { ...footprint, w: s.x, h: s.y } : footprint;
  };
  // A docked row stands inside its part's box. A connection to it is drawn to its part.
  const changedLayout = preview?.kept || preview?.drag.items.some(draggedOff) ? preview : undefined;
  const boxes = useMemo(() => new Map(items.filter((i) => !dockedNow(i)).map((i) => [i.key, box(i)])), [page.board, sizes, tileProgress, offsets, changedLayout, projectPlaces, resizing]);
  const endOf = (key: string) => {
    const i = byKey.get(key);
    return i && (insidePart(i) || dockedNow(i)) ? i.part! : key;
  };
  const drawn = lines.flatMap((l) => {
    const b = l.pin!.body;
    if (b.kind !== 'line') return [l];
    const from = endOf(b.from), to = endOf(b.to);
    if (from === to) return [];
    return from === b.from && to === b.to ? [l] : [{ ...l, pin: { ...l.pin!, body: { ...b, from, to } } }];
  });
  // Inside a part, ties also keep clear of the caption and of the group labels with their keys.
  const around = useMemo(() => {
    const all = new Map(boxes);
    for (const [key, footprint] of boxes) {
      const surface = surfaceBox(key, footprint);
      all.set(key, surface);
      if (scope && surface.h < footprint.h) {
        all.set('dock:' + key, { ...footprint, y: footprint.y + surface.h, h: footprint.h - surface.h });
      }
    }
    if (scope && sizes[scope]) all.set(scope, { x: 0, y: 0, w: sizes[scope]!.x, h: sizes[scope]!.y });
    for (const l of laid?.labels ?? []) all.set('label:' + l.name, labelBox(l));
    return all;
  }, [boxes, laid, page.challenges]);
  const paths = useMemo(
    () => connectionLayout(new Map(around), drawn, connections, plane.current),
    [around, connections.drag],
  );
  // “Board order”, D2: a free entry and its part are joined by a hairline while either of the two is selected.
  const tied = items.filter((i) => !i.title && i.by_person && i.part && byKey.has(i.part) && !dockedNow(i) && (selected.includes(i.key) || selected.includes(i.part)));
  // “Same page”: a title and its thing are joined by a hairline while either of the two is selected.
  const titleOf = (t: BoardItem) => (scope ? titleEntry(page, scope, t)?.holder || scope : undefined);
  const titled = titles.filter((t) => { const h = titleOf(t); return !!h && around.has(h) && (selected.includes(t.key) || selected.includes(h)); });
  const ties = useMemo(
    () => routes(around, [...tied.map((i) => ({ key: i.key, from: i.key, to: i.part! })), ...titled.map((t) => ({ key: 'title:' + t.key, from: t.key, to: titleOf(t)! }))]),
    [around, tied.map((i) => i.key).join('|'), titled.map((t) => t.key).join('|')],
  );
  const handMotion = preview && !preview.kept ? preview.drag.motion : undefined;
  // Only incident wires subscribe to the hand. Keep the occupied boxes and the router used at rest.
  const movingRoutes = useMemo(() => {
    if (!handMotion || !preview) return;
    const keys = new Set(preview.drag.items.map(i => i.key));
    const links: Link[] = drawn.flatMap(i => i.pin?.body.kind === 'line' ? [{
      ...i.pin.body, key: i.key, head: (i.pin.body.relation ?? 'joins') !== 'joins',
    }] : []);
    links.push(...tied.map(i => ({ key: i.key, from: i.key, to: i.part! })),
      ...titled.map(i => ({ key: 'title:' + i.key, from: i.key, to: titleOf(i)! })));
    return followConnections(handMotion, keys, around, links);
  }, [handMotion, preview, around]);
  // A new note stands on the board while its words are written, until the saved one arrives with the page.
  const boardItems = edit?.fresh && !byKey.has(edit.item.key) ? [...items, edit.item] : items;
  const free = boardItems.filter((i) => !dockedNow(i));
  // The room under a drawing inside a part, down to the next thing below it.
  const roomUnder = (card: BoardItem) => {
    const at = layoutPlace(card), w = size(card.key).x;
    const top = at.y + (offsets['dock:' + card.key]?.y ?? size(card.key).y);
    let room = Infinity;
    for (const t of free) {
      if (t.key === card.key || isLine(t)) continue;
      const b = box(t);
      if (b.x < at.x + w && b.x + b.w > at.x && b.y >= top - 1) room = Math.min(room, b.y - top - 8);
    }
    return room;
  };
  // The rows under a board inside a part: notes, then pictures and files, then pins of a newer kind, each kind in the
  // plan's reading order. Up to three show, as many as there is room for under the card, and the rest fold into
  // one counted row. A selected row always shows.
  const previewDock = (i: BoardItem) => !!scope && !!preview?.owner && preview.targets?.has(i.key) &&
    !preview.drag.items.some(card => card.key === i.part) && docks({ ...i, part: preview.owner, by_person: false });
  const rowsOf = new Map<string, BoardItem[]>();
  const addRow = (part: string, i: BoardItem) => rowsOf.set(part, [...rowsOf.get(part) ?? [], i]);
  for (const i of boardItems) {
    if (isDocked(i)) addRow(i.part!, i);
    if (previewDock(i) && !(isDocked(i) && i.part === preview!.owner)) addRow(preview!.owner!, i);
  }
  const docksOf = new Map([...rowsOf].map(([part, rows]) => {
    const all = entryKinds.flatMap((kind) => readingOrder(page, rows.filter((i) => i.pin!.body.kind === kind)));
    const room = roomUnder(byKey.get(part)!), counted = 37;
    // Until a row is measured, its height is told from what it holds: a picture, or a sentence on one or two lines.
    const guess = (i: BoardItem) => (entryOf(i)?.picture ? 141 : (entryOf(i)?.sentence.length ?? 0) > 26 ? 55 : counted);
    const shown: BoardItem[] = [];
    let used = 1;
    for (const [n, i] of all.slice(0, 3).entries()) {
      const height = sizes[i.key]?.y ?? guess(i);
      if (used + height + (all.length > n + 1 ? counted : 0) > room) break;
      shown.push(i);
      used += height;
    }
    const wanted = all.find((i) => !shown.includes(i) && (selected.includes(i.key) || edit?.item.key === i.key));
    if (wanted) shown.splice(Math.max(0, shown.length - 1), 1, wanted);
    return [part, { shown, hidden: all.filter((i) => !shown.includes(i)) }] as const;
  }));
  const layout = [
    ...free.map(i => i.key),
    ...[...challenges.keys()].map(key => 'points:' + key),
    ...[...docksOf].flatMap(([key, dock]) => ['dock:' + key, ...dock.shown.map(i => '^' + i.key)]),
  ].join('|');
  const names = new Map([
    ...ordered.map((e) => [e.key, e.name] as const),
    ...pins.map((i) => [i.key, i.pin!.says] as const),
    ...[...(canvas?.boards.values() ?? [])].map((b) => [b.key, b.name] as const),
  ]);
  const pickTool = (next: ToolName) => {
    dismiss();
    if (ink !== null && next !== 'pen') finishInk();
    connections.cancel();
    connectFrom('');
    askTarget(undefined);
    setInk(next === 'pen' ? ink ?? [] : null);
    setSketch(undefined);
    setTool(next);
  };
  const pickPen = (next: PenTool) => {
    if (tool !== 'pen') pickTool('pen');
    setPenTool(next);
  };
  // “Tools”. Resolve the target at the press, before a file picker or editor
  // can change focus. A detached part and a pin on it share the same owner.
  const useAt = (id: string, point: XY) => {
    const active = toolRef.current;
    const part = scope ? (byKey.has(id) ? id : null) : id.startsWith('part/') ? id : byKey.get(id)?.part ?? null;
    if (active === 'select' || active === 'pen') return false;
    if (active === 'connection') {
      if (id && byKey.has(id) && !isLine(byKey.get(id)!)) {
        if (from && from !== id) {
          connections.make(from, id, connections.kindFor(from), page.rev);
          pickTool('select');
        } else {
          connectFrom(id);
          select([id]);
        }
      }
      return true;
    }
    if (active === 'note') note(attachedPlace(part, point), part);
    else if (active === 'picture') {
      filePlace.current = { point: attachedPlace(part, point), part };
      file.current?.click();
    } else if (!part && !scope && active !== 'look' && active !== 'decision') {
      askTarget(active);
      return true;
    } else usePlanTool(active, scope ?? part);
    pickTool('select');
    return true;
  };
  const runKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (e.key === 'Escape' && (drag.current || connections.active.current)) {
      e.preventDefault();
      endHand();
      return;
    }
    if (e.defaultPrevented || document.querySelector('.popup-layer:not([inert]) .sheet') || target.closest('input,textarea,[contenteditable=true],.xterm,.capture,[popover]:popover-open'))
      return;
    if (
      !port.current?.getClientRects().length ||
      (target !== document.body &&
        !target.closest('.project-page') &&
        !target.closest('.pane')?.querySelector('.project-board'))
    )
      return;
    if (target.closest('.path-heading, .stage-head') && e.key !== 'Escape') return;
    if (target.closest('.connection-keys') && e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) return;
    const next = shortcut(e);
    if (next) { e.preventDefault(); if (next === 'pen') pickPen('free'); else pickTool(next); return; }
    const pen = penShortcut(e);
    if (pen && !edit) { e.preventDefault(); pickPen(pen); return; }
    if (keyHit('⌘Z', e) || keyHit('⇧⌘Z', e)) {
      if (historySurface(target) !== port.current) return;
      e.preventDefault();
      // A plan entry's Go back, while it stands at the lower left, is the latest edit: ⌘Z takes it first.
      const standing = standingOffer(project, scope ?? '');
      if (!e.shiftKey && standing?.plan) return void standing.run();
      connections.undo(e.shiftKey);
      return;
    }
    if (target.closest('.tool-rail,.tool-targets') && e.key !== 'Escape') return;
    if (e.code === 'Space' && !target.closest('a,button,[role=link]')) {
      space.current = true;
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && ink !== null) {
      // “The drawing bar”: esc is Done drawing; what was drawn stays.
      finishInk();
      return;
    }
    // Inside a part, Escape with nothing going on leaves for the project board, as the path's key says.
    if (e.key === 'Escape' && scope && props.leave && (!selected.length || props.countKeys) && !edit && tool === 'select' && !connections.drag) {
      e.preventDefault();
      props.leave();
      return;
    }
    if (e.key === 'Escape') {
      setTool('select'); askTarget(undefined); connectFrom('');
      connections.cancel();
      setInk(null);
      setEdit(undefined);
      select([]);
      return;
    }
    if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      dismiss();
      fit();
      return;
    }
    if (e.key === 'Enter' && ink) {
      e.preventDefault();
      finishInk();
      return;
    }
    if (e.key === 'Enter' && !scope && tool === 'select' && selected.length === 1 && selected[0]!.startsWith('part/') &&
        (target === document.body || target === port.current)) {
      e.preventDefault();
      open(selected[0]!);
      return;
    }
    const taken = selected.length === 1 ? seenHere.get(selected[0]!) ?? reader.newWrites(selected[0]!).at(-1) : undefined;
    if (isTakeBackKey(e) && taken) {
      e.preventDefault();
      void takeBackWrite(project, taken);
      return;
    }
    if (['Delete', 'Backspace'].includes(e.key)) {
      e.preventDefault();
      if (selectedLine) connections.erase(selectedLine.key);
      else erase();
      return;
    }
    const deltas: Record<string, XY> = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    };
    const delta = deltas[e.key];
    if (delta && selected.length) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      // A docked row has no place of its own to nudge.
      const starts = new Map(moving(selected).filter(i => !isDocked(i)).map(i => [i.key, i]));
      nudges.current = nudges.current
        .then(async () => {
          const current = reader.page!;
          const batch =
            boardOf(current, scope)
              .filter((i) => starts.has(i.key))
              .map((i) => {
                const saved = byKey.get(i.key);
                const start = saved?.x === i.x && saved.y === i.y ? starts.get(i.key)! : i;
                return { ...i, x: start.x + delta.x * step, y: start.y + delta.y * step, by_person: true };
              }) ?? [];
          if (batch.length) await write(batch, [], current.rev);
        })
        .catch((e) => say(e));
    } else if (
      delta && !selected.length && !e.metaKey && !e.ctrlKey && !e.altKey &&
      (target === port.current || port.current?.contains(target) && !target.closest('.board-zoom,.canvas-entry,.board-ink-tools'))
    ) {
      e.preventDefault();
      dismiss();
      stopFollowing();
      const step = e.shiftKey ? 240 : 80;
      camera.current.x -= delta.x * step;
      camera.current.y -= delta.y * step;
      draw();
      gestured();
    }
  };
  useLayoutEffect(() => {
    const release = (e: KeyboardEvent) => {
      if (e.code === 'Space') space.current = false;
    };
    const blur = () => { space.current = false; endHand(); };
    const hidden = () => { if (document.hidden) blur(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', runKey);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', blur);
    const board = port.current!;
    const clipboard = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !e.clipboardData || (e.target as Element).closest('textarea,input,[contenteditable=true]')) return;
      const pointer = lastPointer.current;
      const p = pointer ? world(local(pointer.x,pointer.y)) : center();
      if (e.type !== 'paste') return hands.copy(e,p);
      e.preventDefault();
      stopFollowing();
      hands.receive('paste',e.clipboardData, {point:p, part:null});
    };
    const duplicate = (e: Event) => {
      const group = groupOf(page, selected);
      if (group.items.length) { e.preventDefault(); hands.duplicate(group); }
    };
    board.addEventListener('copy',clipboard);
    board.addEventListener('cut',clipboard);
    board.addEventListener('paste',clipboard);
    board.addEventListener('boardduplicate',duplicate);
    return () => {
      window.removeEventListener('keydown', runKey);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', hidden);
      board.removeEventListener('copy',clipboard);
      board.removeEventListener('cut',clipboard);
      board.removeEventListener('paste',clipboard);
      board.removeEventListener('boardduplicate',duplicate);
    };
  });
  useLayoutEffect(() => {
    if (edit) editing.current?.focus();
  }, [edit?.item.key]);
  useLayoutEffect(() => {
    // Measure and refit together after delivery. A thumbnail and a registry
    // label can change the same card while the camera is framing the board.
    let frame = 0;
    const sized = new Map<HTMLElement, ResizeObserverEntry>();
    const obs = new ResizeObserver((entries) => {
      for (const e of entries) sized.set(e.target as HTMLElement, e);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const entries = new Map(sized);
        sized.clear();
        const all = [...entries.keys()].filter(n => !n.dataset.titleKey);
        if (all.length) resized(all.map(n => n.dataset.nearKey ? n.closest<HTMLElement>('[data-board-key]')! : n));
        measure((prev) => {
          const next = { ...prev };
          for (const [n, entry] of entries) {
            // offsetHeight rounds fractional line heights. Use the unscaled border box for project clearances.
            const rect = !scope && entry.borderBoxSize[0];
            const key = n.dataset.titleKey ? 'title:' + n.dataset.titleKey :
              n.dataset.nearKey ?? n.dataset.boardKey ?? n.dataset.dockKey ?? ('surface:' + n.dataset.surfaceKey);
            next[key] = rect
              ? { x: rect.inlineSize, y: rect.blockSize } : { x: n.offsetWidth, y: n.offsetHeight };
          }
          return next;
        });
        // A card that changes its size moves its dock and the rows docked in it.
        const rows = new Set(all.flatMap((n) => (n.dataset.dockKey ? [n] : [...n.querySelectorAll<HTMLElement>('[data-dock-key]')])));
        const docks = all.flatMap((n) => {
          const dock = n.dataset.boardKey && n.querySelector<HTMLElement>(':scope > .board-dock');
          return dock ? [[n.dataset.boardKey!, dock] as const] : [];
        });
        if (rows.size || docks.length)
          place((prev) => {
            const next = { ...prev };
            for (const r of rows) next[r.dataset.dockKey!] = { x: r.offsetLeft, y: r.offsetTop };
            for (const [key, dock] of docks) next['dock:' + key] = { x: 0, y: dock.offsetTop };
            return next;
          });
      });
    });
    for (const n of plane.current!.querySelectorAll('[data-board-key],[data-dock-key],[data-surface-key],[data-near-key],[data-title-key]')) {
      // On a tile, measure both intrinsic faces, even when the board opens zoomed out.
      if (!n.hasAttribute('data-tile-surface') && !n.querySelector(':scope > [data-tile-surface]'))
        obs.observe(n, { box: 'border-box' });
    }
    return () => { cancelAnimationFrame(frame); obs.disconnect(); };
  }, [layout, failure?.card, failure?.n]);
  useLayoutEffect(() => {
    if (scope || !plane.current) return;
    const fit = () => fitPartTitles(plane.current!);
    fit();
    document.fonts.addEventListener('loadingdone', fit);
    return () => document.fonts.removeEventListener('loadingdone', fit);
  }, [scope, layout, sizes, page.items]);
  // “Same page”: an entry opened from its badge lies beside its board until Escape or another opens.
  const [openKey, setOpened] = useState<string>();
  const [panelSize, setPanelSize] = useState<XY>({ x: 340, y: 180 });
  // “Many views”: an entry opened from its badge is the selection the other readings open on.
  const openEntry = (key: string) => { setOpened(key || undefined); carry(project, key); };
  const openedEntry = openKey ? entries.find((e) => e.key === openKey) : undefined;
  const captionBox = (): CanvasBox => ({ x: 0, y: 0, w: sizes[scope ?? '']?.x ?? 600, h: sizes[scope ?? '']?.y ?? 40 });
  /** What a free place on this canvas must keep clear of: the caption, the boards, the group labels and the titles. */
  const taken = (except: Set<string>): CanvasBox[] => [
    ...(scope && sizes[scope] ? [captionBox()] : []),
    ...items.filter((i) => !except.has(i.key) && !dockedNow(i)).map((i) => box(i)),
    ...(laid?.labels.map(labelBox) ?? []),
  ];
  /** The points along every tie, so that nothing the canvas adds lies over a tie's arrow or its words. */
  const tieLines = () => {
    const out: XY[] = [];
    for (const r of [...paths.values(), ...ties.values()]) {
      const pts = r.points;
      for (let n = 0; n + 1 < pts.length; n++) {
        const a = pts[n]!, b = pts[n + 1]!, steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
        for (let k = 0; k <= steps; k++) out.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      }
    }
    return out;
  };
  const holderBox = (holder: string): CanvasBox => (holder && byKey.get(holder) ? box(byKey.get(holder)!) : captionBox());
  const panelAt = openedEntry && besideSpot(holderBox(openedEntry.holder), panelSize, taken(new Set([openedEntry.holder])), tieLines());
  // An entry opened outside the view brings the camera along by as much as it needs, at the same zoom.
  useLayoutEffect(() => {
    const el = plane.current?.querySelector<HTMLElement>(':scope > .canvas-entry');
    if (!el || !port.current) return;
    const room = freeRoom(port.current), v = port.current.getBoundingClientRect(), r = el.getBoundingClientRect(), m = 16;
    const left = v.left + room.x + m, right = v.left + room.x + room.w - m, top = v.top + room.y + m, bottom = v.top + room.y + room.h - m;
    const dx = r.left < left ? left - r.left : r.right > right ? Math.max(left - r.left, right - r.right) : 0;
    const dy = r.top < top ? top - r.top : r.bottom > bottom ? Math.max(top - r.top, bottom - r.bottom) : 0;
    if (!dx && !dy) return;
    stopFollowing();
    camera.current = { ...camera.current, x: camera.current.x + dx, y: camera.current.y + dy };
    draw();
  }, [openKey, panelAt?.x, panelAt?.y, panelSize.x, panelSize.y]);
  const placeTitle = (e: CanvasEntry) =>
    attempt(async () => {
      const i = byKey.get(e.key);
      await write([i?.pin ? { ...i, title: true } : { key: e.key, x: 0, y: 0, part: null, scope, title: true, pin: null }]);
      setOpened(undefined);
      select([e.key]);
    });
  const backToBadge = (key: string) =>
    attempt(async () => {
      const i = byKey.get(key);
      if (i?.pin) {
        const { title: _title, ...rest } = i;
        await write([rest]);
      } else await write([], [key]);
      select([]);
    });
  // “Keys that say their outcome”: after a removal or a closed point, the way back stands at the lower left with ⌘Z.
  const takeBackEntry = (e: CanvasEntry) =>
    attempt(async () => {
      port.current?.focus({preventScroll:true});
      const noun = e.kind === 'decision' ? 'rule' : e.kind;
      const receipt = await writePlan(project, { kind: 'remove', at: e.key }, page.rev);
      setOpened(undefined);
      putBack(project, receipt.record, sentenceCase(noun) + ' removed', 'Put back the ' + noun);
    });
  const setAside = (e: CanvasEntry) =>
    attempt(async () => {
      port.current?.focus({preventScroll:true});
      const point = e.point!.id;
      await changeChallenge(project, { do: 'aside', point, reason: SET_ASIDE });
      setOpened(undefined);
      wayBack(project, 'Point closed unanswered', 'Reopen the point', () =>
        changeChallenge(project, { do: 'revise', point, expected: { state: 'aside', reason: SET_ASIDE }, resolution: { state: 'open' } }).catch(fail).finally(redraw));
    });
  /** “Proofs”: the service runs a proof's command, as its entry holds it at the press, in a terminal of its own beside
   *  the plan; the press names the command it showed, so a command that changed meanwhile runs nothing. A second press
   *  while the proof runs goes to its terminal. */
  const runProof = (proof: string, command: string) =>
    attempt(async () => {
      const id = uuid7();
      const runs: string = await call('plan.prove', { project_id: project, proof, terminal: id, seen: command });
      if (runs !== id) return void focusSession(runs);
      const l = layoutOf(project), into = paneOf(l, PROJECT)?.id;
      setLayout(project, into ? L.split(l, into, 'x', id) : L.open(l, id));
      focusTerminal(id);
      redraw();
    });
  // A flow plays: each of its steps lights in turn, one board after another in its group. The path it took stays drawn,
  // still, until the next press on the canvas.
  const [playing, setPlaying] = useState<{ group: string; boards: Record<string, Played>; on: boolean }>();
  const playTimer = useRef(0);
  useEffect(() => () => clearTimeout(playTimer.current), []);
  const play = (group: string, flows: string[]) => {
    clearTimeout(playTimer.current);
    const steps = flows.flatMap((b) => (canvas?.boards.get(b)?.drawing?.nodes ?? []).map((n) => ({ board: b, step: n.key })));
    const boards: Record<string, Played> = {};
    const at = (n: number) => {
      const last = steps[n - 1];
      if (last) boards[last.board] = { visited: [...(boards[last.board]?.visited ?? []), last.step] };
      const now = steps[n];
      if (!now) return setPlaying({ group, boards: { ...boards }, on: false });
      setPlaying({ group, boards: { ...boards, [now.board]: { visited: boards[now.board]?.visited ?? [], at: now.step } }, on: true });
      playTimer.current = window.setTimeout(() => at(n + 1), PLAY_STEP);
    };
    at(0);
  };
  useLayoutEffect(() => {
    if (props.countKeys?.length) {
      select(props.countKeys);
      fit(props.countKeys);
    }
  }, [props.countKeys]);
  const pointed = reader.boardPoint;
  useLayoutEffect(() => {
    if (!pointed) return;
    // A terminal pointer can arrive before the first plan read. Resolve an attached pin on its owning canvas.
    const pin = byKey.get(pointed);
    if (!scope && pin && insidePart(pin)) return showOnBoard(project, pointed, { reading: readsAt(project, pointed) });
    // “Same page”: inside a part, an entry counted on a board brings that board (and opens there); a step, a state or a
    // component brings the board that draws it; the part itself, its caption.
    const at = scope ? pointHolder(page, scope, pointed) : byKey.has(pointed) ? pointed : undefined;
    if (at === undefined || (at !== scope && !byKey.has(at))) return;
    // A docked row has no place of its own: the camera frames its part's card.
    fit(at === scope ? scope : endOf(at), false, readsAt(project, pointed));
    select([pointed]);
    ringSelected(project, pointed, port.current);
    if (entries.some((e) => e.key === pointed)) openEntry(pointed);
    reader.boardPoint = undefined;
  }, [pointed, page.rev, laid]);
  const openAction = useRef(open);
  openAction.current = open;
  const followAction = useRef(props.followCount);
  followAction.current = props.followCount;
  const follow = useMemo(() => (part: string, kind: Fact) => followAction.current?.(part, kind), []);
  const enterPart = useMemo(() => (key: string) => openAction.current(key), []);
  const press = (e: MouseEvent) => {
    const middle = e.button === 1;
    if (
      drag.current || connections.active.current || (e.button !== 0 && !middle) ||
      (e.target as Element).closest(
        middle
          ? 'textarea,input,[contenteditable=true]'
          : 'textarea,input,[contenteditable=true],a:not(.count-link),.part-card button:not(.count-link),.board-transfer,.media-keys,.selection-keys,.tool-targets,.connection-keys,.board-zoom,.board-offer,.board-ink-tools,.board-feedback,.board-failure,.board-refusal,.canvas-entry,.canvas-badge,.canvas-key,.canvas-group-label .craft-key',
      )
    )
      return;
    if (middle) e.stopPropagation();
    dismiss();
    if (playing && !playing.on) setPlaying(undefined);
    const key = (e.target as Element).closest<HTMLElement>('[data-dock-key],[data-board-key],[data-edge]')?.dataset;
    const id = middle ? '' : key?.dockKey ?? key?.boardKey ?? key?.edge ?? '';
    if (!middle && !space.current && useAt(id, world(local(e.clientX, e.clientY)))) {
      e.preventDefault();
      return;
    }
    hands.clear();
    const grip = middle ? undefined : (e.target as Element).closest<HTMLElement>('[data-grip]')?.dataset.grip;
    const mode = middle || space.current ? 'pan'
      : grip ? 'resize'
      : ink !== null ? (penTool === 'free' ? 'ink' : 'shape')
      : id ? 'move'
      : e.shiftKey ? 'box' : 'pan';
    const pointer = e instanceof PointerEvent ? e.pointerId : mousePointer.current;
    const capture = mode === 'move' ? e.target as Element : port.current!;
    if (e.isTrusted && (pointer === undefined || !takeCapture(capture, pointer))) {
      e.preventDefault();
      return;
    }
    stopFollowing();
    const start = local(e.clientX, e.clientY);
    const count = middle ? undefined : (e.target as Element).closest<HTMLElement>('.count-link')?.dataset.kind as Fact | undefined;
    let keys = selected;
    if (mode === 'move') {
      if (!count && !selected.includes(id)) hold(id);
      keys = e.shiftKey ? [...new Set([...selected, id])] : selected.includes(id) ? selected : [id];
      if (!count && (keys.length !== selected.length || keys.some(k => !selected.includes(k)))) select(keys);
    }
    if (mode === 'ink') {
      if (!ink?.length) inkPart.current = scope ? null : id.startsWith('part/') ? id : byKey.get(id)?.part ?? null;
      const p = world(start);
      setInk([...(ink ?? []), { color, points: [[p.x, p.y]], ...(penWeight !== 2 ? { weight: penWeight } : {}) }]);
    }
    if (mode === 'shape') setSketch({ kind: penTool as Exclude<PenTool, 'free'>, g: clickShape(penTool as Exclude<PenTool, 'free'>, world(start)) });
    drag.current = {
      mode,
      count,
      grip,
      was: grip ? geometry(byKey.get(id)!, home(byKey.get(id)!)) : undefined,
      start,
      here: start,
      key: id,
      items: moving(keys),
      initial: selected,
      rev: page.rev,
      shifted: e.shiftKey,
      duplicate: e.altKey && mode === 'move',
      clearOnClick: !middle && !space.current && mode === 'pan',
      pointer, capture, cameraStart: mode === 'pan' ? { x: camera.current.x, y: camera.current.y } : undefined,
      portOrigin: { x: e.clientX - start.x, y: e.clientY - start.y },
      moved: false,
    };
    if (mode === 'move' || mode === 'resize') (e.target as Element).closest('[data-dock-key],[data-board-key]')?.querySelector<HTMLElement>(':scope > .dock-entry, .board-card')?.focus({preventScroll:true, focusVisible:false});
    else port.current!.focus({ preventScroll: true });
    e.preventDefault();
  };
  // The hand and its destination share the same starting geometry, even if a save reaches the window mid-drop.
  const movePreview = (d: Drag, here: XY) => {
    const z = camera.current.z, dx = (here.x - d.start.x) / z, dy = (here.y - d.start.y) / z;
    d.here = here;
    const pitch = d.pitch ??= Math.round(groundPitch(port.current!, z));
    if (!d.bounds) {
      d.bounds = new Map();
      for (const i of d.items) {
        const node = plane.current!.querySelector<HTMLElement>('[data-board-key="' + CSS.escape(i.key) + '"],[data-dock-key="' + CSS.escape(i.key) + '"]');
        if (!node) continue;
        const face = node.querySelector('.canvas-board-frame') ?? node.querySelector('.board-card, .dock-entry') ?? node;
        const rect = node.getBoundingClientRect();
        d.bounds.set(i.key, { w: rect.width / z, h: rect.height / z, radius: getComputedStyle(face).borderRadius });
      }
    }
    const targets = new Map<string, XY>();
    const occupied = scope ? [...(d.occupied ??= taken(new Set(d.items.map(i => i.key))))] : [];
    for (const i of d.items) {
      const shape = shapeOf(i);
      const ox = Math.min(0, shape?.w ?? 0), oy = Math.min(0, shape?.h ?? 0);
      let at = snapPoint({ x: i.x + ox + dx, y: i.y + oy + dy }, pitch);
      if (scope && !d.duplicate && (canvas?.boards.has(i.key) || i.title)) {
        const { x: w, y: h } = size(i.key);
        at = freeSpot({ ...at, w, h }, occupied, [], 0, pitch);
        occupied.push({ ...at, w, h });
      }
      targets.set(i.key, { x: at.x - ox, y: at.y - oy });
    }
    d.canAttach ??= d.items.some(i => i.pin && !d.items.some(parent => parent.key === i.part));
    const under = d.canAttach && hit(d.portOrigin!.x + here.x, d.portOrigin!.y + here.y, true);
    const owner = under && !d.items.some(i => i.key === under) ? under : null;
    return { drag: d, dx, dy, targets, owner };
  };
  const motion = (e: TargetedPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') mousePointer.current = e.pointerId;
    const d = drag.current;
    if (d?.pointer !== undefined && d.pointer !== e.pointerId) return;
    const here = d?.portOrigin ? { x: e.clientX - d.portOrigin.x, y: e.clientY - d.portOrigin.y } : local(e.clientX, e.clientY);
    lastPointer.current = {x:e.clientX, y:e.clientY};
    if (connections.active.current && connections.track(e, world(here), hit(e.clientX, e.clientY))) return;
    if (!d) return;
    const dx = here.x - d.start.x,
      dy = here.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    if (!d.moved && e.isTrusted && d.capture !== port.current) {
      if (!takeCapture(port.current!, e.pointerId)) return endHand();
      d.capture = port.current!;
      d.pointer = e.pointerId;
    }
    if (!d.moved && d.count && !selected.includes(d.key)) select([d.key]);
    d.moved = true;
    if (d.mode === 'pan') {
      port.current!.dataset.panning = '';
      camera.current.x += here.x - d.here.x;
      camera.current.y += here.y - d.here.y;
      draw();
      gestured();
    } else if (d.mode === 'shape') {
      setSketch({ kind: penTool as Exclude<PenTool, 'free'>, g: dragShape(penTool as Exclude<PenTool, 'free'>, world(d.start), world(here), e.shiftKey) });
    } else if (d.mode === 'resize' && d.was) {
      setResizing({ key: d.key, g: regrip(d.was, d.grip!, world(here), e.shiftKey, lineShape(shapeOf(byKey.get(d.key))!.shape)) });
    } else if (d.mode === 'ink') {
      const p = world(here);
      setInk((all) => {
        if (!all?.length) return all;
        const s = all.at(-1)!;
        return [...all.slice(0, -1), { ...s, points: [...s.points, [p.x, p.y]] }];
      });
    } else {
      if (d.mode === 'move') {
        const next = movePreview(d, here);
        if (!d.motion) {
          window.getSelection()?.removeAllRanges();
          d.motion = new HandMotion();
          port.current!.dataset.dragging = '';
        }
        d.motion.follow(next);
        if (preview?.drag !== d || preview.owner !== next.owner) {
          hands.setTarget(next.owner);
          move(next);
        }
      } else move({ drag: d, dx, dy });
    }
    d.here = here;
  };
  const overBoard = (e: DragEvent) => {
    if ((e.target as Element).closest('textarea,input') || e.dataTransfer?.types.includes('application/x-align52-tab')) return;
    e.preventDefault();
    hands.setTarget(hit(e.clientX, e.clientY, true) ?? null);
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };
  const endHand = (e?: PointerEvent) => {
    const wire = connections.active.current;
    const d = drag.current;
    if (!wire && !d || e && (wire?.pointer ?? d?.pointer ?? e.pointerId) !== e.pointerId) return;
    const board = port.current!;
    const under = e && document.elementFromPoint(e.clientX, e.clientY);
    const inside = !!e && board.contains(under ?? null);
    if (wire) {
      if (e && inside) connections.track(e, world(local(e.clientX, e.clientY)), hit(e.clientX, e.clientY), true);
      else connections.cancel();
      if (board.hasPointerCapture(wire.pointer)) board.releasePointerCapture(wire.pointer);
    }
    drag.current = null;
    releaseCapture(board, d);
    hold(undefined);
    hands.setTarget(null);
    if (!d) return;
    if (!e || !inside && !(d.mode === 'pan' && d.moved) && !(d.mode === 'move' && d.moved && under?.closest('.capture,.term-view'))) {
      if (d.mode === 'ink') setInk(all => all?.slice(0, -1) ?? null);
      if (d.mode === 'shape') setSketch(undefined);
      if (d.mode === 'resize') setResizing(undefined);
      if (d.cameraStart) { Object.assign(camera.current, d.cameraStart); draw(); }
      if (d.mode === 'box' || d.mode === 'move') select(d.initial);
      unmove();
      return;
    }
    if (d.mode !== 'move' || !d.moved) unmove();
    if (d.mode === 'move' && d.moved) {
      // A reference released over a receiving pane uses that pane's ordinary drop handler.
      const under = document.elementFromPoint(e.clientX, e.clientY);
      if (!port.current!.contains(under)) {
        const destination = under?.closest('.capture, .term-view');
        if (destination) {
          const data = new DataTransfer();
          startReference(data, references(project, d.initial.includes(d.key) ? d.initial : [d.key]));
          destination.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
        }
        unmove();
        return;
      }
      const held = { ...movePreview(d, local(e.clientX, e.clientY)), kept: true as const };
      const { owner } = held;
      for (const i of d.items) {
        const slot = owner && plane.current!.querySelector<HTMLElement>('[data-board-key="' + CSS.escape(owner) + '"] [data-landing-for="' + CSS.escape(i.key) + '"]');
        if (slot) {
          const r = slot.getBoundingClientRect();
          held.targets.set(i.key, world(local(r.left, r.top)));
        }
        const node = plane.current!.querySelector<HTMLElement>(':scope > [data-board-key="' + CSS.escape(i.key) + '"]');
        if (!node) continue;
        const at = held.targets.get(i.key)!, g = geometry(i, at);
        landAt(node, g ? bounds(g) : at);
      }
      move(held);
      const land = (rev?: number) =>
        move((now) => (now?.drag !== d ? now : rev === undefined ? undefined : { ...held, until: rev }));
      if (d.duplicate) {
        // The copies arrive at the drop point as the originals go back to theirs.
        const group = groupOf(page, d.items.map(i => i.key).concat(d.key));
        if (!group.items.length) return land();
        group.items = group.items.map(i => ({ ...i, ...held.targets.get(i.key) }));
        void hands.duplicate(group, {point: origin(group), part: owner})
          ?.finally(() => land());
        return;
      }
      write(
        d.items.map((i): BoardItem => {
          const linked = i.part && d.items.some((card) => card.key === i.part);
          const p = held.targets.get(i.key)!;
          // “Same page”: inside a part, a board or a title the person moved keeps the place it was dropped at.
          if (scope && !linked && (canvas?.boards.has(i.key) || i.title)) {
            const { pin, ...place } = i;
            return canvas?.boards.has(i.key) && !pin ? { ...place, ...p, part: null, scope, by_person: true, pin: null }
              : { ...i, ...p, part: i.title ? i.part : null, scope, by_person: true };
          }
          if (!i.pin || linked) return { ...i, ...p, by_person: linked ? i.by_person : true };
          // A project card owns the dropped pin. Inside a part it can belong to a drawing.
          if (owner) return { ...i, ...p, part: owner, by_person: undefined };
          // “Board order”, D2: dropped on the board, a pin or note of a part stays with it as a free entry there.
          if (i.part && docks({ ...i, by_person: undefined })) return { ...i, ...p, by_person: true };
          return { ...i, ...p, part: null, by_person: true };
        }),
        [],
        d.rev,
      ).then(
        (result) => land(result.rev),
        (e) => {
          land();
          say(e, d.key);
        },
      );
    } else if (d.mode === 'move' && d.count) {
      props.followCount?.(d.key, d.count);
    } else if (d.mode === 'move' && !d.shifted) {
      select([d.key]);
    } else if (d.mode === 'shape') {
      const kind = penTool as Exclude<PenTool, 'free'>, end = world(local(e.clientX, e.clientY));
      const g = d.moved ? dragShape(kind, world(d.start), end, e.shiftKey) : clickShape(kind, world(d.start));
      placeShape(kind, d.moved && dragged(g) ? g : clickShape(kind, world(d.start)), d.key, d.moved ? hit(e.clientX, e.clientY) : undefined, d.rev);
    } else if (d.mode === 'resize' && d.was) {
      const item = byKey.get(d.key)!,
        g = regrip(d.was, d.grip!, world(local(e.clientX, e.clientY)), e.shiftKey, lineShape(shapeOf(item)!.shape));
      setResizing({ key: d.key, g });
      write([{ ...item, x: g.x, y: g.y, pin: { ...item.pin!, body: { ...shapeOf(item)!, w: g.w, h: g.h } } }], [], d.rev).then(
        (result) => setResizing((now) => (now?.key === d.key ? { ...now, until: result.rev } : now)),
        (err) => {
          setResizing(undefined);
          say(err, d.key);
        },
      );
    } else if (d.mode === 'ink' && ink?.length) {
      const to = hit(e.clientX, e.clientY);
      const last = ink.at(-1)!;
      const settled = () => setInk(current => current?.filter(s => s !== last) ?? null);
      if (d.key && to && d.key !== to && byKey.has(d.key)) {
        const p = world(local(e.clientX, e.clientY));
        const stroke = { ...last, points: [...last.points, [p.x, p.y] as [number, number]] };
        connections.make(d.key, to, inkKind(stroke), d.rev, drawing([stroke], inkPart.current, custom), settled);
      } else {
        connections.stroke(last, inkPart.current, custom, rev => {
          if (rev === undefined) setRefusedInk(all => [...all, last]);
          settled();
        });
      }
    } else if (d.mode === 'box' && d.moved) {
      const a = world(d.start),
        b = world(d.here);
      const touched = items.filter((i) => {
        const r = box(i);
        return (
          r.x <= Math.max(a.x, b.x) &&
          r.x + r.w >= Math.min(a.x, b.x) &&
          r.y <= Math.max(a.y, b.y) &&
          r.y + r.h >= Math.min(a.y, b.y)
        );
      });
      select([...new Set([...(d.shifted ? d.initial : []), ...touched.map((i) => i.key), ...edgesInBox(paths, a, b)])]);
    } else if (d.mode === 'pan' && !d.moved && d.clearOnClick) {
      select([]);
    }
  };
  const boardButton = (key: string) => (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (useAt(key, byKey.get(key)!)) return;
      select([key]);
      open(key);
    } else if (e.key === ' ' && !e.repeat) {
      e.preventDefault();
      if (useAt(key, byKey.get(key)!)) return;
      select(e.shiftKey ? [...selected, key] : [key]);
    }
  };
  const choose = (i: BoardItem) => (event: MouseEvent) => {
    if (event.detail === 0 && !useAt(i.key, i)) select([i.key]);
    else if (event.detail === 1 && toolRef.current === 'select' && !event.shiftKey && !event.altKey &&
      !selection(project).includes(i.key)) select([i.key]);
  };
  // A thing reached with the keyboard outside the view brings the camera to it; a docked row brings its part's card.
  // The port uses `overflow: clip`, so only the camera ever moves the view.
  const reveal = (key: string) => (event: FocusEvent) => {
    const el = event.currentTarget as HTMLElement;
    if (!el.matches(':focus-visible')) return;
    const p = port.current!, r = el.getBoundingClientRect(), v = p.getBoundingClientRect();
    if (r.right < v.left || r.left > v.right || r.bottom < v.top || r.top > v.bottom) fit(key);
  };
  // “Board order”, D1: the selected entry whose sentence is cut at two lines opens with the whole sentence.
  const [cut, setCut] = useState<string>();
  useLayoutEffect(() => {
    const key = selected.length === 1 ? CSS.escape(selected[0]!) : '';
    const s = key ? plane.current?.querySelector<HTMLElement>('[data-board-key="' + key + '"] > .board-card .entry-sentence, [data-dock-key="' + key + '"] > .dock-entry .entry-sentence') : null;
    const next = s && s.scrollHeight > s.clientHeight + 1 ? selected[0] : undefined;
    if (next !== cut) setCut(next);
  }, [selected.join('\n'), page.rev, sizes]);
  /** The selected entry opens in place, with its detail under the sentence, while nothing else is going on. A free
   *  picture already shows its picture and opens only for a sentence cut short. */
  const opened = (i: BoardItem) => {
    const entry = entryOf(i);
    if (!entry || selected.length !== 1 || selected[0] !== i.key || held === i.key || tool !== 'select' || edit || ink !== null || preview?.drag.mode === 'move') return false;
    return cut === i.key || (dockedNow(i) ? hasDetail(entry) : hasDetail(entry, false));
  };
  const writing = (i: BoardItem) => {
    const body = i.pin?.body;
    return (
      <textarea
        ref={editing}
        class={body?.kind === 'shape' ? 'shape-writing' : 'board-writing'}
        aria-label={body?.kind === 'shape' ? 'Words in the ' + shapeName(body.shape).toLowerCase() : body?.kind === 'note' ? 'Note' : 'Picture caption'}
        placeholder={body?.kind === 'shape' ? (body.shape === 'text' ? 'Label' : undefined) : body?.kind === 'note' ? 'Note' : 'Picture caption'}
        value={edit!.value}
        onInput={(e) => setEdit({ ...edit!, value: e.currentTarget.value })}
        onBlur={finishEdit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setEdit(undefined);
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            finishEdit();
          }
        }}
      />
    );
  };
  /** A row attached to a board inside a part: mark, kind and sentence between hairlines, and a picture under its sentence. */
  const row = (r: BoardItem, part: string) => {
    const slot = previewDock(r) && preview?.owner === part;
    const chosen = selected.includes(r.key),
      acting = live.has('board:' + r.key), expanded = opened(r),
      entry = entryOf(r)!,
      fresh = !!reader.newWrites(r.key).length;
    return (
      <div key={r.key} class={'dock-row' + (chosen ? ' selected' : '')} data-dock-key={slot ? undefined : r.key}
        data-landing-for={slot ? r.key : undefined} data-released={slot && preview?.kept || undefined}
        data-drag-source={!slot && draggedOff(r) || undefined} data-owned-by={part}>
        {edit?.item.key === r.key ? writing(r) : (
          <div
            class="dock-entry"
            role="button"
            tabIndex={0}
            draggable={false}
            aria-pressed={chosen}
            aria-label={entry.sentence}
            data-refused={failure?.card === r.key || undefined}
            key={failure?.card === r.key ? 'refused' + failure.n : 'row'}
            onFocus={reveal(r.part!)}
            onKeyDown={boardButton(r.key)}
            onDblClick={() => open(r.key)}
            onClick={choose(r)}
          >
            <Light live={acting && !expanded}/>
            <EntryLine item={r} entry={entry} fresh={fresh} project={project}/>
            {entry.picture && <FacePicture project={project} rev={page.rev} picture={{ file: entry.picture, sentence: entry.sentence }}/>}
            <ChallengeCount count={challenges.get(r.key) ?? 0}/>
          </div>
        )}
        {expanded && <EntryOpen item={r} page={page} fresh={fresh} live={acting}/>}
        {failure?.card === r.key && <BoardFailure key={failure.n} error={failure.error} place="card" />}
      </div>
    );
  };
  const closeEntry = useMemo(() => () => setOpened(undefined), []);
  const measuredPanel = useMemo(() => (s: XY) => setPanelSize((p) => (p.x === s.x && p.y === s.y ? p : s)), []);
  /** What a board or a title of a part's canvas shows on its card. */
  const canvasFace = (i: BoardItem) => {
    const chosen = selected.includes(i.key);
    if (i.title) {
      const t = titleEntry(page, scope, i);
      return t ? <TitleFace entry={t} fresh={fresh(i.key)} selected={chosen && selected.length === 1} back={() => backToBadge(i.key)} /> : null;
    }
    const b = canvas!.boards.get(i.key)!;
    // The board is new, and carries its writer, by what it draws itself: a neighbouring part an architecture shows
    // changes on its own canvas.
    const drawn = (b.drawing?.nodes ?? []).filter((n) => n.role === 'entry').flatMap((n) => page.items.find((x) => x.element.key === n.key)?.element ?? []);
    const own = page.items.find((x) => x.element.key === i.key)?.element;
    const isNew = fresh(i.key) || drawn.some((x) => fresh(x.key));
    // A picture shown on a part is written by the one who showed it there.
    const shownOn = b.key.startsWith('picture/') ? page.items.find((x) => x.element.pictures.some((p) => 'picture/' + p.file === b.key))?.element : undefined;
    const author = writerOf(i) ?? own?.author ?? (drawn.find((x) => fresh(x.key)) ?? drawn.at(-1))?.author ?? shownOn?.author;
    const places = ['board:' + i.key, ...(b.drawing?.nodes ?? []).filter((n) => n.role !== 'neighbour').map((n) => 'board:' + n.key)];
    const badges = <Badges entries={entries.filter((x) => x.holder === i.key)} open={openEntry} opened={openKey} on={b.name} />;
    // A picture carries its writer's mark, its badges and the words of work in its own head (part-canvas.tsx, MockFace).
    const picture = b.kind === 'mock';
    return <>
      <BoardName name={b.name} author={author} fresh={isNew} kind={b.kind} nameInside={picture || (!!i.pin && b.kind === 'text')} places={places} banded={!!laid?.banded.has(i.key)}>
        {!picture && badges}
      </BoardName>
      <BoardFace page={page} project={project} board={b} item={i} played={playing?.boards[i.key]}
        chosen={selected.find((k) => b.drawing?.nodes.some((n) => n.key === k))} movable={chosen && selected.length === 1} run={runProof}
        fresh={isNew} {...(picture ? { author, places, badges } : {})} />
    </>;
  };
  // Picking up the containing board changes its position. Its drawing and neighbouring boards
  // keep their component instances and faces through that gesture.
  const canvasFaces = useMemo(() => canvas && new Map([...canvas.items, ...titles].map(i => [i.key, canvasFace(i)])),
    [canvas, page, selected.join('\n'), openKey, playing, laid, seenHere, props.fresh]);
  return (
    <div class="board-worktable" data-scope={scope || undefined} onFocusIn={e => {
      const el = e.target as HTMLElement;
      lastFocus.current = el;
      if (el.matches(':focus-visible') && plane.current?.contains(el) && port.current) {
        const key = el.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey;
        const r = el.getBoundingClientRect(), v = port.current.getBoundingClientRect();
        if (key && (r.right < v.left || r.left > v.right || r.bottom < v.top || r.top > v.bottom)) fit(key);
      }
    }}>
      <div class="canvas-controls">
        {props.path}
        <ToolTray part={!!scope} value={tool} choose={pickTool} arrival={arrival}/>
        {ink !== null && (
          <div class="board-ink-tools">
            <DrawingBar tool={penTool} pick={pickPen} weight={penWeight} weigh={setPenWeight} palette={palette} color={color}
              choose={chooseColor} add={(hex) => { const at = palette.findIndex((c) => c.value === hex); if (at < 0) addColour([...added, hex]); chooseColor(at < 0 ? palette.length : at); }}
              done={finishInk} />
          </div>
        )}
        {targets && <div class="tool-targets" role="group" aria-label={'Part for ' + toolName(targets)}>
          <strong>{toolName(targets)} on part</strong>
          {ordered.filter(e => e.body.kind === 'part').map(e =>
            <button class="btn" title={e.name} key={e.key} onClick={() => {
              const chosen = targets; pickTool('select'); usePlanTool(chosen, e.key);
            }}>{e.name}</button>)}
          <button class="btn" onClick={() => { const chosen = targets; pickTool('select'); addPart(chosen); }}>New part</button>
        </div>}
      </div>
    <div
      ref={port}
      class={'project-board' + (ink ? ' inking' : '')}
      role="region"
      aria-label={scope ? 'Canvas of ' + (caption?.name ?? scope) : 'Project board'}
      tabIndex={-1}
      data-active-tool={tool}
      data-connecting={connections.drag ? '' : undefined}
      onWheel={arrival ? dismiss : undefined}
      onDblClick={e => {
        if (!scope && tool === 'select' && e.target === port.current) addPart();
      }}
      onPointerDownCapture={e => {
        if (e.button === 1) press(e);
      }}
      onMouseDownCapture={e => {
        if (e.button === 1 && !(e.target as Element).closest('textarea,input,[contenteditable=true]')) e.preventDefault();
      }}
      onAuxClick={e => {
        if (e.button === 1) e.preventDefault();
      }}
      onPointerDown={press}
      onMouseDown={e => {
        if (!drag.current && !connections.active.current) press(e);
      }}
      onPointerMove={motion}
      onPointerUp={endHand}
      onPointerCancel={e => { if ((connections.active.current?.pointer ?? drag.current?.pointer) === e.pointerId) endHand(); }}
      onLostPointerCapture={e => {
        if (e.target === drag.current?.capture && drag.current.pointer === e.pointerId ||
            e.target === port.current && connections.active.current?.pointer === e.pointerId) endHand();
      }}
      onDragStart={e => e.preventDefault()}
      onDragOver={overBoard}
      onDragLeave={e => {
        if (!port.current?.contains(e.relatedTarget as Node | null)) hands.setTarget(null);
      }}
      onDrop={e => {
        if ((e.target as Element).closest('textarea,input') || !e.dataTransfer) return;
        if (e.dataTransfer.types.includes('application/x-align52-tab')) return;
        e.preventDefault();
        const part = hit(e.clientX,e.clientY,true) ?? null;
        const p = world(local(e.clientX,e.clientY));
        stopFollowing();
        hands.receive('drop',e.dataTransfer,{point:attachedPlace(part,p),part,pointer:p});
        port.current?.focus({preventScroll:true});
      }}
    >
      <Lamp dots />
      <input
        hidden
        ref={file}
        type="file"
        multiple
        accept="image/*,.html,.htm,.mp4,.m4v,.mov,.webm"
        onChange={(e) => {
          const files = e.currentTarget.files;
          const place = filePlace.current;
          if (files?.length && place) {
            const data = new DataTransfer();
            for (const f of files) data.items.add(f);
            hands.receive('drop',data,place);
          }
          filePlace.current = undefined;
          e.currentTarget.value = '';
        }}
      />
      <div class="board-plane" ref={plane} style={scope ? { '--canvas-row': (rowWidth || 1280) + 'px' } : undefined}>
        {scope && caption && (
          <div class="canvas-caption" data-board-key={scope} aria-pressed={selected.includes(scope)} tabIndex={0} role="button"
            aria-label={caption.text || caption.name} onClick={() => select([scope])} onKeyDown={boardButton(scope)}>
            <span class="canvas-caption-sentence">{caption.text || caption.name}</span>
            <Counts entries={entries.filter((x) => x.holder === '')} open={openEntry} opened={openKey} on={caption.name} fresh={fresh} />
          </div>
        )}
        {laid?.labels.map((l) => <GroupLabelView key={'group:' + l.name} label={l} playing={playing?.group === l.name && playing.on} play={() => play(l.name, l.flows)} />)}
        {/* A part's card shows the work going on in its own head (part-card.tsx); above it stands only a refusal. */}
        {boardItems.filter(item => !canvas?.boards.has(item.key)).map(item => <LiveMarks key={item.key} at={'board:' + item.key} name={scope ? scopeName : names.get(item.part ?? item.key) ?? names.get(item.key)} position={pos(item)} origin={layoutPlace(item)} motion={dragging(item) ? handMotion : undefined}
          refusal={!scope && ordered.some((e) => e.key === item.key && e.body.kind === 'part')}/>)}
        {preview?.targets && free.map(i => {
          const at = preview.targets!.get(i.key), measured = preview.drag.bounds?.get(i.key);
          if (!at || !measured || previewDock(i)) return null;
          if (!scope && preview.owner && docks({ ...i, part: preview.owner, by_person: false })) return null;
          const g = geometry(i, at), current = sizes[i.key] && size(i.key);
          const b = g ? bounds(g) : { ...at,
            w: current && Math.abs(current.x - measured.w) > .5 ? current.x : measured.w,
            h: current && Math.abs(current.y - measured.h) > .5 ? current.y : measured.h };
          return <HandLanding motion={handMotion} offset={{x: b.x - at.x, y: b.y - at.y}} key={'landing:' + i.key} item={i.key} box={b} radius={measured.radius} released={preview.kept} />;
        })}
        {free.map((i) => {
          const e = ordered.find((e) => e.key === i.key),
            p = pos(i),
            chosen = selected.includes(i.key),
            body = i.pin?.body,
            g = geometry(i, p),
            r = g && bounds(g),
            entry = entryOf(i),
            fresh = !!reader.newWrites(i.key).length,
            dock = docksOf.get(i.key),
            points = challenges.get(i.key) ?? 0,
            board = canvas?.boards.get(i.key),
            // “Craft”: an entry without a picture pinned to the project board is one surface with a head (board-pin.tsx).
            noted = !scope && !!entry && !entry.picture && !board && !i.title,
            tile = !scope && !i.title && (e?.body.kind === 'part' || e?.body.kind === 'purpose' || body?.kind === 'note'),
            expanded = !!entry && !board && !i.title && opened(i),
            // An agent acts here (live-work.tsx): the board carries the live sign, and its light crosses its surface.
            acting = live.has('board:' + i.key) || proving.has(i.key) || !!board?.drawing?.nodes.some((n) => live.has('board:' + n.key));
          // An agent's pin that docks under this card shows its tool's light at the card.
          const arrived = arrival && (arrival.at === i.key || (byKey.get(arrival.at)?.part === i.key && (insidePart(byKey.get(arrival.at)!) || isDocked(byKey.get(arrival.at)!))));
          const PinFace = tile ? 'div' : Fragment;
          return (
            <BoardThing at={r ?? p} motion={dragging(i) ? handMotion : undefined}
              origin={{ x: (r ?? p).x - (preview?.dx ?? 0), y: (r ?? p).y - (preview?.dy ?? 0) }}
              key={i.key}
              data-board-key={i.key}
              data-hand={dragging(i) ? preview!.kept ? 'landing' : 'lifted' : undefined}
              data-element={e?.key}
              data-attach-target={hands.target === i.key || undefined}
              data-owned-by={i.part ?? undefined}
              data-framed={(framed === i.key && (!selected.length || selected.includes(i.key))) || undefined}
              data-live={acting || undefined}
              data-connect-target={(connections.drag?.target === i.key && !connections.drag.saving) || undefined}
              class={'board-thing ' + (board ? 'canvas-board' : i.title ? 'canvas-title' : (body?.kind ?? e?.body.kind) + (entry && !entry.picture ? ' entry' : '')) +
                (body?.kind === 'shape' ? ' shape-' + body.shape + (lineShape(body.shape) ? ' shape-line' : '') : '') + (chosen ? ' selected' : '') +
                (dock?.shown.some((row) => selected.includes(row.key)) ? ' holds-selection' : '')}
              // “Craft”, form A: a shape has no name and no surface; its ink (board.css) turns ice while it is selected.
              style={{ ...(r ? { ...worldPosition(r), width: Math.max(1, r.w) + 'px', height: Math.max(1, r.h) + 'px', ...(body?.kind === 'shape' ? { '--shape-own': shapeColor(body.color) } : {}) } : {
                ...worldPosition(p),
                ...(body?.kind === 'drawing' ? { width: body.width + 'px' } : {}),
              }), '--hand-radius': dragging(i) ? preview!.drag.bounds?.get(i.key)?.radius : undefined }}
            >
              {arrived && agent && <ToolPlace key={arrival.id} agent={agent} action={arrival.action} tool={arrival.tool}/>}
              <div
                data-sign={hands.target === i.key ? 'drop-target' : undefined}
                data-refused={failure?.card === i.key || undefined}
                data-live={acting || undefined}
                key={failure?.card === i.key ? 'refused' + failure.n : 'card'}
                class={'board-card' + (e?.body.kind === 'part' ? ' part-card' : '') + (body?.kind === 'shape' ? ' board-shape' : '') +
                  // “Craft”: a part's card, the purpose and a pinned entry without a picture are each one surface.
                  (e?.body.kind === 'part' || e?.body.kind === 'purpose' || noted ? ' craft-surface' : '')}
                role={e?.body.kind === 'part' || e?.body.kind === 'purpose' && chosen ? 'group' : 'button'}
                draggable={false}
                tabIndex={0}
                aria-description={e?.text}
                aria-current={e?.body.kind === 'part' && chosen || undefined}
                aria-pressed={e?.body.kind === 'part' || e?.body.kind === 'purpose' && chosen ? undefined : chosen}
                aria-label={e?.name ?? (body?.kind === 'shape' ? shapeName(body.shape) + (i.pin!.says ? ': ' + i.pin!.says : '') : entry?.sentence ?? i.pin?.says) ?? 'Drawing'}
                onFocus={reveal(i.key)}
                data-part={e?.body.kind === 'part' ? i.key : undefined}
                data-tile-surface={tile || undefined}
                style={tile && tileProgress && sizes[i.key] && sizes['title:' + i.key] ? { '--tile-height': size(i.key).y + 'px' } : undefined}
                data-surface-key={board || e?.body.kind === 'part' || noted ? i.key : undefined}
                onKeyDown={boardButton(i.key)}
                onDblClick={() => open(i.key)}
                onClick={choose(i)}
              >
                <Light live={acting && !expanded}/>
                {!scope && !i.title && (entry || e && e.body.kind !== 'part') &&
                  <CompactStatement tileKey={tile ? i.key : undefined} purpose={e?.body.kind === 'purpose'} text={e?.body.kind === 'purpose' ? e.text : (entry?.sentence || e?.text || e?.name || '').split('\n')[0]!}/>}
                {board || i.title ? canvasFaces?.get(i.key) : e ? (
                  e.body.kind === 'part' ? (
                    <CardContents level={projectDetail} page={page} part={e} points={points} status={status(i.key)} enter={enterPart} follow={follow}/>
                  ) : (
                    <div class="board-copy" data-near-key={!scope && e.body.kind === 'purpose' ? i.key : undefined}>
                      {e.body.kind === 'purpose' ? (
                        <VisionLines page={page} card interactive={chosen && tool === 'select'}/>
                      ) : (
                        <>
                          <strong><AuthorMark author={e.author} fresh={fresh}/>{e.name}</strong>
                          <ChallengeCount count={challenges.get(i.key) ?? 0}/>
                          <span>{e.text}</span>
                        </>
                      )}
                      {status(i.key) && <small class="board-status" data-review={status(i.key)==='Changed outside Align52' || undefined}>{status(i.key)}</small>}
                    </div>
                  )
                ) : body?.kind === 'shape' && r ? (
                  <>
                    <span class="shape-author"><AuthorMark fresh={fresh} author={i.pin!.author ?? (i.pin!.agent ? {kind:'agent',agent:i.pin!.agent} : undefined)}/></span>
                    <svg class="shape-art" width={Math.max(1, r.w)} height={Math.max(1, r.h)} overflow="visible" aria-hidden="true">
                      <ShapeOutline kind={body.shape} w={g!.w} h={g!.h} color={edit?.item.key === i.key ? 'var(--accent)' : 'var(--shape-ink)'} weight={body.weight} hit />
                    </svg>
                    {edit?.item.key !== i.key && i.pin!.says && <span class="shape-words" style={{ color: body.shape === 'text' ? 'var(--shape-ink)' : undefined }}>{i.pin!.says}</span>}
                    <ChallengeCount count={challenges.get(i.key) ?? 0}/>
                  </>
                ) : (
                  <PinFace data-near-key={tile ? i.key : undefined}>
                    {edit?.item.key !== i.key && <>{noted ? <EntryCard item={i} entry={entry} fresh={fresh} project={project}/> : <BoardPinView item={i} page={page} fresh={fresh}/>}
                      <ChallengeCount count={points}/></>}
                  </PinFace>
                )}
              </div>
              {!scope && e?.body.kind === 'part' && (hands.target === i.key || preview?.kept && preview.owner === i.key) &&
                <LandingPlace item={i.key} box={{ x: 0, y: 0, w: size(i.key).x, h: size(i.key).y }} radius="var(--craft-radius)" released={preview?.kept}/>}
              {expanded && (noted ? <EntryCardOpen item={i} page={page} fresh={fresh} live={acting}/> : <EntryOpen item={i} page={page} fresh={fresh} live={acting} pictureFirst={!!entry.picture}/>)}
              {dock && (
                <div class="board-dock" role="group" aria-label={'Pins on ' + (e?.name ?? i.key)}>
                  {dock?.shown.map(r => row(r, i.key))}
                  {dock && dock.hidden.length > 0 && (
                    <div class="dock-more" role="button" tabIndex={0} aria-label={dock.hidden.length + ' more on ' + (e?.name ?? i.key)}
                      onDblClick={() => openPart(i.key)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        openPart(i.key);
                      }}>
                      <span class="mark-column"/>
                      <span class="entry-glyph"/>
                      <span class="entry-sentence">{dock.hidden.length} more</span>
                      <span class="entry-end">
                        {[...new Map(dock.hidden.filter((h) => reader.newWrites(h.key).length).map((h) => [authorName(writerOf(h)), writerOf(h)])).entries()]
                          .map(([name, author]) => <AuthorMark key={name} author={author} fresh/>)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {body?.kind === 'shape' && chosen && selected.length === 1 && tool === 'select' && !edit && (
                (lineShape(body.shape) ? ['start', 'end'] : ['nw', 'ne', 'sw', 'se']).map((grip) => {
                  const at = lineShape(body.shape)
                    ? { x: (grip === 'start' ? g!.x : g!.x + g!.w) - r!.x, y: (grip === 'start' ? g!.y : g!.y + g!.h) - r!.y }
                    : { x: grip.includes('w') ? 0 : r!.w, y: grip.includes('n') ? 0 : r!.h };
                  return <span key={grip} class="shape-grip" data-grip={grip} style={{ left: at.x + 'px', top: at.y + 'px' }} aria-hidden="true" />;
                })
              )}
              {edit?.item.key === i.key && writing(i)}
              {failure?.card === i.key && <BoardFailure key={failure.n} error={failure.error} place="card" />}
              {/* “Craft”, form A: a board's ports stand where a connection can start (the one selected board, or every board
                  with the connection tool), and show only where the pointer is at the board's edge or while a connection is
                  being drawn (connections.css). */}
              {((tool === 'select' && chosen && selected.length === 1) || tool === 'connection') && !edit && ink === null && !i.title && !(body?.kind === 'shape' && lineShape(body.shape)) && !(entry && opened(i)) && (
                <Handles id={i.key} box={surfaceBox(i.key, box(i))} edit={connections} />
              )}
            </BoardThing>
          );
        })}
        {openedEntry && panelAt && (
          <EntryPanel project={project} entry={openedEntry} at={panelAt} fresh={fresh(openedEntry.key)} close={closeEntry} measured={measuredPanel}
            keys={{
              title: () => placeTitle(openedEntry),
              tell: () => select([openedEntry.key]),
              ...(openedEntry.kind === 'point' ? { setAside: () => setAside(openedEntry) } : { takeBack: () => takeBackEntry(openedEntry) }),
            }} />
        )}
        <Connections
          lines={drawn}
          challenges={challenges}
          paths={paths}
          boxes={boxes}
          names={names}
          selected={selected}
          select={select}
          edit={connections}
          hand={movingRoutes}
          moving={preview?.drag.mode === 'move'}
        >
          {[...ties].map(([key, r]) => <HandTie key={'tie-' + key} id={key} route={r} hand={movingRoutes}/>)}
        </Connections>
        {(refusedInk.length > 0 || !!ink?.length) && (
          <svg class="board-wires board-ink" aria-hidden="true">
            {[...refusedInk, ...(ink ?? [])].map((s, i) => (
              <path
                key={i}
                d={line(s)}
                fill="none"
                stroke={palette[s.color]?.value ?? 'var(--sketch-violet)'}
                stroke-width={strokeWidth(s.weight ?? 2)}
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            ))}
          </svg>
        )}
        {sketch && (() => {
          const r = bounds(sketch.g);
          return (
            <svg class="board-wires board-ink shape-sketch" aria-hidden="true" style={{ ...worldPosition(r), width: Math.max(1, r.w) + 'px', height: Math.max(1, r.h) + 'px' }} overflow="visible">
              <ShapeOutline kind={sketch.kind} w={sketch.g.w} h={sketch.g.h} color={palette[color]?.value ?? 'var(--sketch-violet)'} weight={penWeight} />
            </svg>
          );
        })()}
        {selectedLine && ink === null && (
          <Ends item={selectedLine} r={paths.get(selectedLine.key)} edit={connections} />
        )}
      </div>
      {hands.feedback}
      {preview?.drag.mode === 'box' && (
        <div
          class="board-rectangle"
          style={{
            left: Math.min(preview.drag.start.x, preview.drag.here.x) + 'px',
            top: Math.min(preview.drag.start.y, preview.drag.here.y) + 'px',
            width: Math.abs(preview.dx * camera.current.z) + 'px',
            height: Math.abs(preview.dy * camera.current.z) + 'px',
          }}
        />
      )}
      {selectedLine && paths.has(selectedLine.key) && ink === null && <ConnectionKeys item={selectedLine} edit={connections} paths={paths} />}
      {(() => {
        // The keys of a selection stand at the selection. Opening a part or a pin is a double-click or Return on it,
        // so no key repeats that; what is left is what only the selection can do.
        if (edit || ink !== null) return null;
        const manyPins = selected.length > 1 && selectedPins.length > 0;
        const details = props.details && tool === 'select' && onlyItem &&
          (onlyElement?.body.kind === 'purpose' || (onlyElement?.body.kind === 'part' && !byKey.has('purpose')));
        // A selected shape is recoloured and reweighted at the selection, with the drawing bar's own keys.
        const shape = tool === 'select' && onlyItem ? shapeOf(onlyItem) : undefined;
        const taken = tool === 'select' && onlyItem ? seenHere.get(onlyItem.key) : undefined;
        const removable = scope && onlyItem?.pin && entryKinds.some(kind => kind === onlyItem.pin?.body.kind);
        if (!removable && !manyPins && !details && !shape && !taken) return null;
        return (
          <SelectionKeys keys={selected} label="Selection actions" frozen={!!handMotion}>
            {removable && <button class="btn" onClick={() => attempt(async () => {
              const part = boardOf(page).find(i => i.key === scope);
              if (!part) return;
              await write([{ ...onlyItem!, scope: undefined, group: undefined, part: null, by_person: true,
                x: part.x + size(part.key).x + PROJECT_PITCH, y: part.y }]);
              select([]);
            })}>Move to project board</button>}
            {manyPins && <button class="btn" onClick={erase}><span>{deleteLabel}</span><kbd>⌫</kbd></button>}
            {taken && <><TakeBackKey project={project} write={taken} name={onlyElement?.name ?? onlyItem?.pin?.says} />
              {onlyElement ? onlyElement.body.kind !== 'purpose' && <WhatChanged project={project} write={taken} now={onlyElement.text} />
                : onlyItem?.pin && <WhatChanged project={project} write={taken} now={onlyItem.pin.says} />}</>}
            {details && <button class="btn" onClick={props.details}>Project details</button>}
            {shape && <>
              {palette.map((c, i) => (
                <button key={c.value + i} type="button" class="ink" style={{ '--ink': c.value }} aria-label={'Colour ' + c.name}
                  title={c.name} aria-pressed={colourAt(i) === shape.color} onClick={() => reshape(onlyItem!, { color: colourAt(i) })} />
              ))}
              {weights.map((w) => (
                <button key={'w' + w} type="button" class="bar-key" aria-label={['Thin', 'Medium', 'Bold'][w - 1] + ' line'}
                  title={['Thin', 'Medium', 'Bold'][w - 1] + ' line'} aria-pressed={shape.weight === w} onClick={() => reshape(onlyItem!, { weight: w })}>
                  <WeightGlyph weight={w} />
                </button>
              ))}
            </>}
          </SelectionKeys>
        );
      })()}
      <ZoomControl port={port} camera={camera} zoomTo={zoomTo} fit={() => { dismiss(); fit(); }} />
      <div class="board-foot">
        {children && <div class="board-feedback">{children}</div>}
        <OfferKey project={project} surface={scope ?? ''} />
        {failure && !failure.card && <BoardFailure key={failure.n} error={failure.error} place="foot" />}
      </div>
    </div>
    </div>
  );
}
