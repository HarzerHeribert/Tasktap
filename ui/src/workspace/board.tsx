import { Arrived, ChallengeCount, Failed } from '../signs/index.tsx';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import type {
  BoardItem,
  PinBody,
  PlanElement,
  PlanEdit,
  PlanPage,
  StageFacts,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import type { ToolName } from '../drawings/index.tsx';
import { records } from '../page.ts';
import { ToolPlace, ToolTray } from './tool-tray.tsx';
import { useToolArrival } from './tool-arrivals.ts';
import { Lamp, settle, travel } from '../prism/effects.tsx';
import { shortcut, toolName, type PlanTool } from './plan-tools.ts';
import { CallError, uuid7 } from '../client.ts';
import { cap } from '../capture.tsx';
import { VisionLines } from './vision.tsx';
import { PartMark } from './part-list.tsx';
import { BoardPinView } from './board-pin.tsx';
import { selection, selectBoard, isLine } from './board-selection.ts';
import { useBoardView, type XY } from './board-view.ts';
import { MenuChip } from './form.tsx';
import { openPad } from './model.ts';
import { drawing, inkKind, useBoardHistory, useConnectionEdit } from './connection-edit.ts';
import { Connections, ConnectionKeys, Ends, Handles, connectionLayout, edgesInBox } from './connections.tsx';
import { facesFor, PartFace } from './part-face.tsx';
import { planFor } from './plan-reader.ts';
import { useBoardHands } from './board-hands.tsx';
import { groupOf, origin } from './board-clipboard.ts';
import { references, startReference } from './board-drag.ts';
import { inkColors as colors, line } from './scratch-canvas.tsx';
import './board.css';

const newPin = (body: PinBody, says: string, p: XY, part: string | null): BoardItem => ({
  key: 'pin/' + uuid7(),
  ...p,
  part,
  pin: { says, body, agent: null },
});
type Drag = {
  mode: 'pan' | 'move' | 'box' | 'ink';
  start: XY;
  here: XY;
  key: string;
  items: BoardItem[];
  initial: string[];
  rev: number;
  shifted: boolean;
  duplicate: boolean;
  moved: boolean;
};
type Editor = { item: BoardItem; value: string; fresh: boolean; rev: number };
type Props = {
  stages?: StageFacts['parts'];
  page: PlanPage;
  openPart: (key: string) => void;
  addPart: (then?: PlanTool) => void;
  usePlanTool: (tool: PlanTool, part: string | null) => void;
  actions: (e: PlanElement) => ComponentChildren;
  details?: () => void;
  status: (key: string) => string | undefined;
  children?: ComponentChildren;
};
export function ProjectBoard({ stages, page, openPart, addPart, usePlanTool, actions, details, status, children }: Props) {
  const project = page.project_id,
    reader = planFor(project);
  const { port, plane, camera, draw, local, world, fit, resized, stopFollowing } = useBoardView(project);
  const ordered = page.items
    .map((i) => i.element)
    .filter((e) => e.body.kind === 'purpose' || e.body.kind === 'part');
  const byKey = new Map((page.board ?? []).map((i) => [i.key, i]));
  const challenges = new Map<string,number>();
  for (const point of page.challenges ?? []) {
    if (point.resolution.state !== 'open') continue;
    challenges.set(point.at, (challenges.get(point.at) ?? 0) + 1);
    if (point.part !== point.at) challenges.set(point.part, (challenges.get(point.part) ?? 0) + 1);
  }
  const cards = ordered.flatMap((e) => byKey.get(e.key) ?? []);
  const pins = (page.board ?? []).filter((i) => i.pin);
  const items = [...cards, ...pins.filter((i) => !isLine(i))],
    lines = pins.filter(isLine);
  const [tool, setTool] = useState<ToolName>('select');
  const [targets, askTarget] = useState<PlanTool>();
  const [from, connectFrom] = useState('');
  const inkPart = useRef<string | null>(null);
  const filePlace = useRef<{ point: XY; part: string | null } | undefined>(undefined);
  const { arrival, dismiss } = useToolArrival(page);
  const agent = records.sessions.get(records.questions.get(arrival?.question ?? '')?.session_id ?? '')?.agent ?? arrival?.agent;
  useLayoutEffect(() => {
    if (arrival?.tool !== 'challenge') return;
    const label = plane.current?.querySelector('[data-caption="' + CSS.escape(arrival.at) + '"]');
    const key = port.current?.parentElement?.querySelector('.tool-tray [data-tool=challenge]');
    if (label && key) return travel(key, label, label);
  }, [arrival?.id]);
  const [faceIndex, showFace] = useState<Record<string, number>>({});
  const selected = selection(project);
  const lastFocus = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!lastFocus.current || lastFocus.current.isConnected || document.activeElement !== document.body) return;
    lastFocus.current = null;
    const key = selected.length === 1 ? CSS.escape(selected[0]!) : null;
    const target = key && plane.current?.querySelector<HTMLElement>('[data-edge="' + key + '"], [data-board-key="' + key + '"] .board-card');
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
  const [edit, setEdit] = useState<Editor>();
  const [error, setError] = useState<Error | string>('');
  const say = (cause: unknown) => setError(cause instanceof Error ? cause : String(cause));
  const [ink, setInk] = useState<ScratchStroke[] | null>(null),
    [color, chooseColor] = useState(0);
  const drag = useRef<Drag | null>(null),
    space = useRef(false),
    lastPointer = useRef<XY | null>(null);
  const nativeDrag = useRef(false);
  // `until`: the dropped cards stay at the drop point until the page reaches this revision (UI rule 10).
  const [preview, move] = useState<{ drag: Drag; dx: number; dy: number; kept?: true; until?: number }>();
  // A drag that ends without a drop clears its preview, and leaves a drop that is saving where it is.
  const unmove = () => move((now) => (now?.kept ? now : undefined));
  const landed = preview?.until !== undefined && page.rev >= preview.until;
  useLayoutEffect(() => {
    if (landed) move(undefined);
  }, [landed]);
  const file = useRef<HTMLInputElement>(null),
    editing = useRef<HTMLTextAreaElement>(null);
  const history = useBoardHistory(project, select);
  const connections = useConnectionEdit(page, select, history, say);
  const selectedLine = selected.length === 1 ? lines.find((i) => i.key === selected[0]) : undefined;
  const busy = useRef(false);
  const nudges = useRef(Promise.resolve());
  const [sizes, measure] = useState<Record<string, XY>>({});
  const center = () => world({ x: port.current!.clientWidth / 2, y: port.current!.clientHeight / 2 });
  const hit = (x: number, y: number, partOnly = false, except = '') =>
    document
      .elementsFromPoint(x, y)
      .map((el) => el.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey)
      .find((k) => k && k !== except && (!partOnly || k.startsWith('part/')));
  const size = (key: string) => sizes[key] ?? { x: 256, y: 100 };
  const pos = (i: BoardItem): XY =>
    preview?.drag.mode === 'move' && !landed && preview.drag.items.some((x) => x.key === i.key)
      ? { x: i.x + preview.dx, y: i.y + preview.dy }
      : i;
  const write = async (put: BoardItem[], remove: string[] = [], rev = page.rev, plan: PlanEdit[] = [], action?: import('../../../core/proto/protocol.ts').BoardAction) => {
    if (busy.current) throw Error('A board edit is saving.');
    busy.current = true;
    say('');
    try {
      const result = await reader.editBoard(put, remove, rev, plan, undefined, action);
      history.remember(result.action_id, selected, put.map(item => item.key));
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
    let x = card.x, y = card.y + size(card.key).y + (face ? 0 : 108) + 26;
    while (items.some(i => !isLine(i) && x < i.x + size(i.key).x + 12 && x + 216 + 12 > i.x &&
      y < i.y + size(i.key).y + 12 && y + 96 + 12 > i.y)) x += 256;
    return { x, y };
  };
  const create = (item: BoardItem) =>
    attempt(async () => {
      await write([item]);
      select([item.key]);
    });
  const note = (point: XY, part: string | null) => {
    const item = newPin({ kind: 'note', words: '' }, '', point, part);
    setEdit({ item, value: '', fresh: true, rev: page.rev });
  };
  const finishEdit = () => {
    if (!edit) return;
    const value = edit.value.trim(),
      i = edit.item;
    if (!value) {
      setEdit(undefined);
      return;
    }
    const body = i.pin!.body;
    attempt(async () => {
      await write(
        [
          {
            ...i,
            pin: {
              ...i.pin!,
              says: value,
              body: body.kind === 'note' ? { kind: 'note', words: value } : body,
            },
          },
        ],
        [],
        edit.rev,
      );
      setEdit(undefined);
      select([i.key]);
    });
  };
  const finishInk = () => {
    if (!ink?.length) {
      setTool('select');
      setInk(null);
      return;
    }
    create(drawing(ink, inkPart.current));
    setTool('select');
    setInk(null);
  };
  const moving = (keys: string[]) =>
    items.filter((i) => keys.includes(i.key) || (!!i.part && keys.includes(i.part)));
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
    if (key.startsWith('part/')) openPart(key);
    else if (i?.pin?.body.kind === 'drawing') openPad(project, { ...cap, boardPin: key });
    else if (i?.pin && i.pin.body.kind !== 'line')
      setEdit({
        item: i,
        value: i.pin.body.kind === 'note' ? i.pin.body.words : i.pin.says,
        rev: page.rev,
        fresh: false,
      });
  };
  const box = (i: BoardItem) => {
    const p = pos(i),
      s = size(i.key);
    return { x: p.x, y: p.y, w: s.x, h: s.y };
  };
  const boxes = useMemo(() => new Map(items.map((i) => [i.key, box(i)])), [page.board, sizes, preview]);
  const paths = useMemo(
    () => connectionLayout(new Map(boxes), lines, connections, plane.current),
    [boxes, connections.drag],
  );
  const names = new Map([
    ...ordered.map((e) => [e.key, e.name] as const),
    ...pins.map((i) => [i.key, i.pin!.says] as const),
  ]);
  const pickTool = (next: ToolName) => {
    dismiss();
    if (ink?.length && next !== 'pen') finishInk();
    connections.cancel();
    connectFrom('');
    askTarget(undefined);
    setInk(next === 'pen' ? ink ?? [] : null);
    setTool(next);
  };
  // “Tools”. Resolve the target at the press, before a file picker or editor
  // can change focus. A detached part and a pin on it share the same owner.
  const useAt = (id: string, point: XY) => {
    const part = id.startsWith('part/') ? id : byKey.get(id)?.part ?? null;
    if (tool === 'select' || tool === 'pen') return false;
    if (tool === 'connection') {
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
    if (tool === 'note') note(attachedPlace(part, point), part);
    else if (tool === 'picture') {
      filePlace.current = { point: attachedPlace(part, point), part };
      file.current?.click();
    } else if (!part && tool !== 'look' && tool !== 'decision') {
      askTarget(tool);
      return true;
    } else usePlanTool(tool, part);
    pickTool('select');
    return true;
  };
  const runKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (e.defaultPrevented || document.querySelector('.popup-layer:not([inert]) .sheet') || target.closest('input,textarea,[contenteditable=true],.xterm,.capture,[popover]:popover-open'))
      return;
    if (
      !port.current?.getClientRects().length ||
      (target !== document.body &&
        !target.closest('.project-page') &&
        !target.closest('.pane:has(.project-board)'))
    )
      return;
    if (target.closest('.connection-keys') && e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) return;
    const next = shortcut(e);
    if (next) { e.preventDefault(); pickTool(next); return; }
    if (target.closest('.tool-rail,.tool-targets') && e.key !== 'Escape') return;
    if (e.code === 'Space') {
      space.current = true;
      e.preventDefault();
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
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      connections.undo(e.shiftKey);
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
      const keys = moving(selected).map((i) => i.key);
      nudges.current = nudges.current
        .then(async () => {
          const current = reader.page!;
          const batch =
            current.board
              ?.filter((i) => keys.includes(i.key))
              .map((i) => ({ ...i, x: i.x + delta.x * step, y: i.y + delta.y * step })) ?? [];
          if (batch.length) await write(batch, [], current.rev);
        })
        .catch((e) => say(e));
    }
  };
  useLayoutEffect(() => {
    const release = (e: KeyboardEvent) => {
      if (e.code === 'Space') space.current = false;
    };
    const blur = () => {
      space.current = false;
    };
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
    const obs = new ResizeObserver((entries) => {
      resized(entries);
      measure((prev) => {
        const next = { ...prev };
        for (const e of entries) {
          const n = e.target as HTMLElement;
          next[n.dataset.boardKey!] = { x: n.offsetWidth, y: n.offsetHeight };
        }
        return next;
      });
    });
    plane.current?.querySelectorAll('[data-board-key]').forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [items.map((i) => i.key).join('|')]);
  const pointed = reader.boardPoint;
  useLayoutEffect(() => {
    if (pointed && byKey.has(pointed)) {
      fit(pointed);
      select([pointed]);
      reader.boardPoint = undefined;
    }
  }, [pointed, page.rev]);
  const press = (e: MouseEvent) => {
    if (
      e.button !== 0 ||
      (e.target as Element).closest(
        'textarea,input,a,.board-transfer,.media-keys,.board-actions button,.tool-targets,.connection-keys,.board-fit,.board-ink-tools,.board-feedback',
      )
    )
      return;
    dismiss();
    const key = (e.target as Element).closest<HTMLElement>('[data-board-key],[data-edge]')?.dataset;
    const id = key?.boardKey ?? key?.edge ?? '';
    if (!space.current && useAt(id, world(local(e.clientX, e.clientY)))) {
      e.preventDefault();
      return;
    }
    hands.clear();
    const mode = space.current ? 'pan' : ink !== null ? 'ink' : id ? 'move' : 'box';
    stopFollowing();
    const start = local(e.clientX, e.clientY);
    let keys = selected;
    if (mode === 'move') {
      keys = e.shiftKey ? [...new Set([...selected, id])] : selected.includes(id) ? selected : [id];
      select(keys);
    }
    if (mode === 'box' && !e.shiftKey) select([]);
    if (mode === 'ink') {
      if (!ink?.length) inkPart.current = id.startsWith('part/') ? id : byKey.get(id)?.part ?? null;
      const p = world(start);
      setInk([...(ink ?? []), { color, points: [[p.x, p.y]] }]);
    }
    drag.current = {
      mode,
      start,
      here: start,
      key: id,
      items: moving(keys),
      initial: selected,
      rev: page.rev,
      shifted: e.shiftKey,
      duplicate: e.altKey && mode === 'move',
      moved: false,
    };
    if (mode === 'move') (e.target as Element).closest<HTMLElement>('.board-card')?.focus({preventScroll:true});
    else port.current!.focus({ preventScroll: true });
    if (mode !== 'move') e.preventDefault();
  };
  const motion = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const here = local(e.clientX, e.clientY);
    lastPointer.current = {x:e.clientX, y:e.clientY};
    if (connections.active.current && connections.track(e, world(here), hit(e.clientX, e.clientY))) return;
    const d = drag.current;
    if (!d) return;
    const dx = here.x - d.start.x,
      dy = here.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    // WebKit keeps a captured pointer through a native drag. The drag session
    // owns those pointers, so the next click can start on its own card.
    if (!d.moved && e.isTrusted && !(d.mode === 'move' && d.key !== 'purpose' && e.pointerType === 'mouse'))
      port.current!.setPointerCapture(e.pointerId);
    d.moved = true;
    if (d.mode === 'pan') {
      camera.current.x += here.x - d.here.x;
      camera.current.y += here.y - d.here.y;
      draw();
    } else if (d.mode === 'ink') {
      const p = world(here);
      setInk((all) => {
        if (!all?.length) return all;
        const s = all.at(-1)!;
        return [...all.slice(0, -1), { ...s, points: [...s.points, [p.x, p.y]] }];
      });
    } else {
      hands.setTarget(d.mode === 'move' && d.items.some(i => i.pin) ? hit(e.clientX,e.clientY,true) ?? null : null);
      window.getSelection()?.removeAllRanges();
      move({ drag: d, dx: Math.round(dx / camera.current.z), dy: Math.round(dy / camera.current.z) });
    }
    d.here = here;
  };
  const release = (e: PointerEvent) => {
    if (
      connections.active.current &&
      connections.track(e, world(local(e.clientX, e.clientY)), hit(e.clientX, e.clientY), true)
    )
      return;
    const d = drag.current;
    drag.current = null;
    hands.setTarget(null);
    if (!d || !(d.mode === 'move' && d.moved)) unmove();
    if (!d) return;
    if (d.mode === 'move' && d.moved) {
      const delta = {
        x: Math.round((d.here.x - d.start.x) / camera.current.z),
        y: Math.round((d.here.y - d.start.y) / camera.current.z),
      };
      // UI rules 9 and 10: the dropped cards stay at the drop point while the board saves, and the
      // drop spring plays there. A refused move takes them back, with its reason in the feedback line.
      const held = { drag: d, dx: delta.x, dy: delta.y, kept: true as const };
      move(held);
      const land = (rev?: number) =>
        move((now) => (now?.drag !== d ? now : rev === undefined ? undefined : { ...held, until: rev }));
      settle(port.current, d.items.map((i) => i.key));
      const target = hit(e.clientX, e.clientY, true);
      const owner = d.items.some(i => i.key === target) ? null : target ?? null;
      if (d.duplicate) {
        // The copies arrive at the drop point as the originals go back to theirs.
        const group = groupOf(page, d.items.map(i => i.key).concat(d.key));
        const start = origin(group);
        void hands.duplicate(group,{point:attachedPlace(owner,{x:start.x+delta.x,y:start.y+delta.y}),part:owner})
          ?.finally(() => land());
        return;
      }
      write(
        d.items.map((i) => {
          const linked = i.part && d.items.some((card) => card.key === i.part);
          const part = i.pin && !linked ? (owner ?? null) : i.part;
          const p = { x: i.x + delta.x, y: i.y + delta.y };
          return { ...i, ...(i.pin && part && !linked ? attachedPlace(part, p) : p), part };
        }),
        [],
        d.rev,
      ).then(
        (result) => land(result.rev),
        (e) => {
          land();
          say(e);
        },
      );
    } else if (d.mode === 'move' && !d.shifted) {
      select([d.key]);
    } else if (d.mode === 'ink' && ink?.length) {
      const to = hit(e.clientX, e.clientY);
      if (d.key && to && d.key !== to && byKey.has(d.key)) {
        const p = world(local(e.clientX, e.clientY)),
          last = ink.at(-1)!;
        const stroke = { ...last, points: [...last.points, [p.x, p.y] as [number, number]] };
        connections.make(d.key, to, inkKind(stroke), d.rev, drawing([stroke], inkPart.current), () => {
          setInk((current) => {
            const rest = current?.filter((s) => s !== last);
            return rest?.length ? rest : [];
          });
        });
      }
    } else if (d.mode === 'box' && d.moved) {
      const a = world(d.start),
        b = world(d.here);
      const touched = items.filter((i) => {
        const s = size(i.key);
        return (
          i.x <= Math.max(a.x, b.x) &&
          i.x + s.x >= Math.min(a.x, b.x) &&
          i.y <= Math.max(a.y, b.y) &&
          i.y + s.y >= Math.min(a.y, b.y)
        );
      });
      select([...(d.shifted ? d.initial : []), ...touched.map((i) => i.key), ...edgesInBox(paths, a, b)]);
    }
  };
  const boardItems = edit?.fresh ? [...items, edit.item] : items;
  const boardButton = (key: string) => (e: KeyboardEvent) => {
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
  return (
    <div class="board-worktable" onFocusIn={e => {lastFocus.current = e.target as Element;}}>
      <ToolTray value={tool} choose={pickTool} arrival={arrival}/>
    <div
      ref={port}
      class={'project-board' + (ink ? ' inking' : '')}
      role="region"
      aria-label="Project board"
      tabIndex={-1}
      data-active-tool={tool}
      onWheel={arrival ? dismiss : undefined}
      onDblClick={e => {
        if (tool === 'select' && e.target === port.current) addPart();
      }}
      onPointerDown={press}
      onMouseDown={e => {
        // WebKit can resume mouse input after a native drop with mousedown
        // and pointermove, without a fresh pointerdown for the next gesture.
        if (!drag.current && !nativeDrag.current && !connections.active.current) press(e);
      }}
      onPointerMove={motion}
      onPointerUp={release}
      onPointerCancel={() => {
        if (nativeDrag.current) return;
        hands.setTarget(null);
        drag.current = null;
        connections.cancel();
        unmove();
      }}
      onPointerLeave={e => {
        // A quick drag may cross the board edge before the browser dispatches
        // dragstart on its source. Keep the press until the button is released.
        if (!e.buttons && !nativeDrag.current && !drag.current?.moved) drag.current = null;
      }}
      onDragStart={e => {
        const source = (e.target as Element).closest<HTMLElement>('.board-card[draggable=true]');
        const key = source?.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey;
        if (!source || !key || !e.dataTransfer) { e.preventDefault(); return; }
        const nodes = selected.includes(key) ? selected : [key];
        // WebKit can start a native drag without delivering pointerdown to the
        // card. The drag source still identifies the selection and its origin.
        if (!drag.current || drag.current.key !== key) {
          const rect = source.getBoundingClientRect();
          const start = local(rect.left + rect.width / 2, rect.top + rect.height / 2);
          drag.current = { mode:'move', start, here:start, key, items:moving(nodes),
            initial:selected, rev:page.rev, shifted:false, duplicate:e.altKey, moved:true };
        }
        nativeDrag.current = true;
        drag.current.moved = true;
        startReference(e.dataTransfer,references(project,nodes));
      }}
      onDragEnd={e => {
        const d = drag.current;
        // WebKit ends a short move over the source card without a drop event.
        // Complete that accepted move here. Escape reports a refused drop.
        const under = document.elementFromPoint(e.clientX,e.clientY);
        if (nativeDrag.current && d && e.dataTransfer?.dropEffect !== 'none' &&
            under?.closest('[data-board-key]')?.getAttribute('data-board-key') === d.key) {
          d.here = local(e.clientX,e.clientY);
          release(e as unknown as PointerEvent);
        }
        nativeDrag.current = false;
        drag.current = null;
        hands.setTarget(null);
        unmove();
      }}
      onDragOver={e => {
        if ((e.target as Element).closest('textarea,input') || e.dataTransfer?.types.includes('application/x-tasktap-tab')) return;
        e.preventDefault();
        const part = hit(e.clientX,e.clientY,true) ?? null;
        hands.setTarget(nativeDrag.current && drag.current?.items.some(i => i.key === part) ? null : part);
        if (e.dataTransfer) e.dataTransfer.dropEffect = nativeDrag.current && !e.altKey ? 'move' : 'copy';
      }}
      onDragLeave={e => {
        if (!port.current?.contains(e.relatedTarget as Node | null)) hands.setTarget(null);
      }}
      onDrop={e => {
        if ((e.target as Element).closest('textarea,input') || !e.dataTransfer) return;
        if (e.dataTransfer.types.includes('application/x-tasktap-tab')) return;
        e.preventDefault();
        if (nativeDrag.current && drag.current) {
          const d = drag.current;
          d.here = local(e.clientX,e.clientY);
          d.duplicate ||= e.altKey;
          release(e as unknown as PointerEvent);
          nativeDrag.current = false;
          return;
        }
        const part = hit(e.clientX,e.clientY,true) ?? null;
        const p = world(local(e.clientX,e.clientY));
        stopFollowing();
        hands.receive('drop',e.dataTransfer,{point:attachedPlace(part,p),part,pointer:p});
        port.current?.focus({preventScroll:true});
      }}
    >
      <Lamp />
      {targets && <div class="tool-targets" role="group" aria-label={'Part for ' + toolName(targets)}>
        <strong>{toolName(targets)} on part</strong>
        {ordered.filter(e => e.body.kind === 'part').map(e =>
          <button class="btn" title={e.name} key={e.key} onClick={() => {
            const chosen = targets; pickTool('select'); usePlanTool(chosen, e.key);
          }}>{e.name}</button>)}
        <button class="btn" onClick={() => { const chosen = targets; pickTool('select'); addPart(chosen); }}>New part</button>
      </div>}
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
      <div class="board-plane" ref={plane}>
        {boardItems.map((i) => {
          const e = ordered.find((e) => e.key === i.key),
            p = pos(i),
            chosen = selected.includes(i.key),
            body = i.pin?.body;
          return (
            <div
              key={i.key}
              data-board-key={i.key}
              data-element={e?.key}
              data-attach-target={hands.target === i.key || undefined}
              data-owned-by={i.part ?? undefined}
              data-connect-target={(connections.drag?.target === i.key && !connections.drag.saving) || undefined}
              class={'board-thing ' + (body?.kind ?? e?.body.kind) + (chosen ? ' selected' : '')}
              style={{
                left: p.x + 'px',
                top: p.y + 'px',
                ...(body?.kind === 'drawing' ? { width: body.width + 'px' } : {}),
              }}
            >
              {arrival?.at === i.key && agent && <ToolPlace key={arrival.id} agent={agent} action={arrival.action} tool={arrival.tool}/>}
              <div
                data-sign={hands.target === i.key ? 'drop-target' : undefined}
                class={'board-card' + (e?.body.kind === 'part' ? ' part-card' : '')}
                role={e?.body.kind === 'purpose' && chosen ? 'group' : 'button'}
                draggable={tool === 'select' && !edit && i.key !== 'purpose'}
                tabIndex={0}
                aria-description={e?.text}
                aria-pressed={e?.body.kind === 'purpose' && chosen ? undefined : chosen}
                aria-label={e?.name ?? i.pin?.says ?? 'Drawing'}
                onFocus={(event) => {
                  if (!event.currentTarget.matches(':focus-visible')) return;
                  const r = event.currentTarget.getBoundingClientRect(),
                    v = port.current!.getBoundingClientRect();
                  if (r.right < v.left || r.left > v.right || r.bottom < v.top || r.top > v.bottom)
                    fit(i.key);
                }}
                data-part={e?.body.kind === 'part' ? i.key : undefined}
                onKeyDown={boardButton(i.key)}
                onDblClick={() => open(i.key)}
                onClick={(event) => {
                  if (event.detail === 0 && !useAt(i.key, i)) select([i.key]);
                  else if (event.detail === 1 && tool === 'select' && !event.shiftKey && !event.altKey &&
                    !selection(project).includes(i.key)) select([i.key]);
                }}
              >
                {e ? (
                  <>
                    {e.body.kind === 'part' && (
                      <PartFace page={page} part={e} card index={faceIndex[e.key]} />
                    )}
                    <div class="board-copy">{e.body.kind !== 'purpose' && reader.changing.has(i.key) && <Arrived key={reader.changing.get(i.key)?.revision} arrival={reader.changing.get(i.key)} />}
                      {e.body.kind === 'purpose' ? (
                        <VisionLines page={page} card interactive={chosen && tool === 'select'}/>
                      ) : (
                        <>
                          <strong>{e.name}</strong>
                          <PartMark facts={stages?.[e.key]} />
                          <ChallengeCount count={challenges.get(i.key) ?? 0}/>
                          <span>{e.text}</span>
                        </>
                      )}
                      {status(i.key) && <small class="board-status" data-review={status(i.key)==='Changed outside Tasktap' || undefined}>{status(i.key)}</small>}
                    </div>
                  </>
                ) : (
                  edit?.item.key !== i.key && <><BoardPinView item={i} page={page} />
                    <ChallengeCount count={challenges.get(i.key) ?? 0}/></>
                )}
              </div>
              {edit?.item.key === i.key && (
                <textarea
                  ref={editing}
                  class="board-writing"
                  aria-label={edit.item.pin?.body.kind === 'note' ? 'Note' : 'Picture caption'}
                  placeholder="Write a note"
                  value={edit.value}
                  onInput={(e) => setEdit({ ...edit, value: e.currentTarget.value })}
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
              )}
              {tool === 'select' && chosen && selected.length === 1 && !edit && ink === null && (
                <Handles id={i.key} box={box(i)} edit={connections} />
              )}
            </div>
          );
        })}
        <Connections
          lines={lines}
          challenges={challenges}
          paths={paths}
          boxes={boxes}
          names={names}
          selected={selected}
          select={select}
          edit={connections}
          moving={preview?.drag.mode === 'move'}
        />
        {ink && ink.length > 0 && (
          <svg class="board-wires board-ink" aria-hidden="true">
            {ink.map((s, i) => (
              <path
                key={i}
                d={line(s)}
                fill="none"
                stroke={'var(--sketch-' + colors[s.color] + ')'}
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            ))}
          </svg>
        )}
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
      {ink !== null && (
        <div class="board-ink-tools">
          <MenuChip
            name="Ink colour"
            value={colors[color]!}
            options={colors.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))}
            choose={(v) => chooseColor(colors.indexOf(v))}
          />
          <button class="btn" onClick={finishInk}>
            Done drawing
          </button>
        </div>
      )}
      {(error || children) && (
        <div class="board-feedback">
          {error && <><Failed>{error instanceof Error ? error.message : error}</Failed>
            {error instanceof CallError && error.details && <details><summary>Details</summary>{error.details}</details>}</>}
          {children}
        </div>
      )}
    </div>
    <div class="board-command-row">
      <div class="board-actions" aria-label="Selection actions" onFocusIn={e => {
        const row = e.currentTarget;
        const key = (e.target as HTMLElement).closest('button');
        if (!key) return;
        const bounds = row.getBoundingClientRect(), rect = key.getBoundingClientRect();
        if (rect.right > bounds.right || rect.left < bounds.left)
          key.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'});
      }}>
        {selected.length > 1 && selectedPins.length > 0 && !edit && ink === null && (
          <button class="btn" onClick={erase}>{deleteLabel}</button>
        )}
        {tool === 'select' && onlyItem && !edit && ink === null && <>
          {onlyElement?.body.kind === 'part' && <button class="btn" onClick={() => open(onlyItem.key)}>Open part</button>}
          {onlyElement?.body.kind === 'part' && facesFor(onlyElement, page, true).length > 1 &&
            <button class="btn" onClick={() => showFace({...faceIndex, [onlyItem.key]: ((faceIndex[onlyItem.key] ?? 0) + 1) % facesFor(onlyElement, page, true).length})}>Next picture</button>}
          {onlyItem.pin && <button class="btn" onClick={() => open(onlyItem.key)}>{onlyItem.pin.body.kind === 'drawing' ? 'Open in Draw' : 'Edit'}</button>}
          {onlyElement?.body.kind === 'purpose' && <><button class="btn" onClick={() => addPart()}>New part</button>{actions(onlyElement)}</>}
          {details && (onlyElement?.body.kind === 'purpose' || (onlyElement?.body.kind === 'part' && !byKey.has('purpose'))) &&
            <button class="btn" onClick={details}>Project details</button>}
        </>}
      </div>
      <button class="btn board-fit" title="Fit board (F)" aria-label="Fit board" onClick={() => { dismiss(); fit(); }}>
        <span>Fit</span><kbd>F</kbd>
      </button>
    </div></div>
  );
}
