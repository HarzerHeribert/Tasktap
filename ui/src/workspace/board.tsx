import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import type {
  BoardItem,
  PinBody,
  PlanElement,
  PlanPage,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { cap } from '../capture.tsx';
import { BoardPinView } from './board-pin.tsx';
import { selection, selectBoard, isLine, touchesBox } from './board-selection.ts';
import { useBoardView, type XY } from './board-view.ts';
import { MenuChip } from './form.tsx';
import { openPad } from './model.ts';
import { blankPad } from './pad-store.ts';
import { facesFor, PartFace } from './part-face.tsx';
import { planFor } from './plan-reader.ts';
import { uploadBoardFile } from './board-file.ts';
import { inkColors as colors, line } from './scratch-canvas.tsx';
import './board.css';

const newPin = (body: PinBody, says: string, p: XY, part: string | null): BoardItem => ({
  key: 'pin/' + uuid7(),
  ...p,
  part,
  pin: { says, body, agent: null },
});
type Drag = {
  mode: 'pan' | 'move' | 'box' | 'link' | 'ink';
  start: XY;
  here: XY;
  key: string;
  items: BoardItem[];
  initial: string[];
  rev: number;
  shifted: boolean;
  moved: boolean;
};
type Editor = { item: BoardItem; value: string; fresh: boolean; rev: number };
type Props = {
  page: PlanPage;
  openPart: (key: string) => void;
  addPart: () => void;
  actions: (e: PlanElement) => ComponentChildren;
  details?: () => void;
  status: (key: string) => string | undefined;
  children?: ComponentChildren;
};
export function ProjectBoard({ page, openPart, addPart, actions, details, status, children }: Props) {
  const project = page.project_id,
    reader = planFor(project);
  const { port, plane, camera, draw, local, world, fit, resized, stopFollowing } = useBoardView(project);
  const ordered = page.items
    .map((i) => i.element)
    .filter((e) => e.body.kind === 'purpose' || e.body.kind === 'part');
  const byKey = new Map((page.board ?? []).map((i) => [i.key, i]));
  const cards = ordered.flatMap((e) => byKey.get(e.key) ?? []);
  const pins = (page.board ?? []).filter((i) => i.pin);
  const items = [...cards, ...pins.filter((i) => !isLine(i))],
    lines = pins.filter(isLine);
  const [faceIndex, showFace] = useState<Record<string, number>>({});
  const selected = selection(project);
  const groupHost =
    selected.length > 1
      ? selected.filter((key) => byKey.get(key) && !isLine(byKey.get(key)!)).at(-1)
      : undefined;
  const selectedPins = pins.filter((p) => selected.includes(p.key));
  const select = (keys: string[]) => selectBoard(project, keys);
  const [edit, setEdit] = useState<Editor>();
  const [error, say] = useState('');
  const [ink, setInk] = useState<ScratchStroke[] | null>(null),
    [color, chooseColor] = useState(0);
  const drag = useRef<Drag | null>(null),
    space = useRef(false),
    last = useRef<XY | null>(null);
  const [preview, move] = useState<{ drag: Drag; dx: number; dy: number }>();
  const file = useRef<HTMLInputElement>(null),
    editing = useRef<HTMLTextAreaElement>(null);
  const history = useRef<BoardItem[][]>([]);
  const busy = useRef(false);
  const nudges = useRef(Promise.resolve());
  const [sizes, measure] = useState<Record<string, XY>>({});
  const selPart =
    selected.find((k) => k.startsWith('part/')) ??
    (selected.length === 1 ? byKey.get(selected[0]!)?.part : null) ??
    null;
  const center = () => world({ x: port.current!.clientWidth / 2, y: port.current!.clientHeight / 2 });
  const hit = (x: number, y: number, partOnly = false, except = '') =>
    document
      .elementsFromPoint(x, y)
      .map((el) => el.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey)
      .find((k) => k && k !== except && (!partOnly || k.startsWith('part/')));
  const size = (key: string) => sizes[key] ?? { x: 256, y: 100 };
  const pos = (i: BoardItem): XY =>
    preview?.drag.mode === 'move' && preview.drag.items.some((x) => x.key === i.key)
      ? { x: i.x + preview.dx, y: i.y + preview.dy }
      : i;
  const write = async (put: BoardItem[], remove: string[] = [], rev = page.rev) => {
    if (busy.current) throw Error('A board edit is saving.');
    busy.current = true;
    say('');
    try {
      return await reader.editBoard(put, remove, rev);
    } finally {
      busy.current = false;
    }
  };
  const attempt = (work: () => Promise<unknown>) => void work().catch((e) => say(String(e)));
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
  const image = async (f: File, point: XY, part: string | null) => {
    const path = await uploadBoardFile(project, f);
    const item = newPin(
      { kind: 'picture', file: path },
      f.name.replace(/\.[^.]+$/, '') || 'Picture',
      point,
      part,
    );
    await write([item]);
    select([item.key]);
  };
  const finishInk = () => {
    if (!ink?.length) {
      setInk(null);
      return;
    }
    const pts = ink.flatMap((s) => s.points);
    const x = Math.min(...pts.map((p) => p[0])) - 6,
      y = Math.min(...pts.map((p) => p[1])) - 6;
    const w = Math.max(...pts.map((p) => p[0])) - x + 6,
      h = Math.max(...pts.map((p) => p[1])) - y + 6;
    const width = Math.max(20, w, h * 1.6),
      scale = 640 / width;
    const pad = {
      ...blankPad('Hand drawing'),
      part: selPart ?? '',
      names: [...colors],
      strokes: ink.map((s) => ({
        ...s,
        points: s.points.map(([px, py]): [number, number] => [
          Math.round((px - x) * scale),
          Math.round((py - y) * scale),
        ]),
      })),
    };
    create(newPin({ kind: 'drawing', pad, width: Math.ceil(width) }, pad.caption, { x, y }, selPart));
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
      history.current.push(removed);
      select(selected.filter((k) => !removed.some((i) => i.key === k)));
    });
  const undo = () =>
    attempt(async () => {
      const last = history.current.at(-1);
      if (!last) return;
      // Rebase an undo across unrelated changes, preserving any newer pin with the same key.
      if (last.some((i) => byKey.has(i.key))) throw Error('A removed pin already exists.');
      await write(last, [], page.rev);
      history.current.pop();
      select(last.map((i) => i.key));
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
  const anchor = (i: BoardItem) => {
    const p = pos(i),
      s = size(i.key);
    return { x: p.x + s.x / 2, y: p.y + s.y / 2 };
  };
  const runKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('input,textarea,[contenteditable=true],.xterm,.capture,.sheet,[popover]:popover-open'))
      return;
    if (
      !port.current?.getClientRects().length ||
      (target !== document.body &&
        !target.closest('.project-page') &&
        !target.closest('.pane:has(.project-board)'))
    )
      return;
    if (e.code === 'Space') {
      space.current = true;
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      setInk(null);
      setEdit(undefined);
      select([]);
      return;
    }
    if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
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
      undo();
      return;
    }
    if (['Delete', 'Backspace'].includes(e.key)) {
      e.preventDefault();
      erase();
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
        .catch((e) => say(String(e)));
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
    const paste = (e: ClipboardEvent) => {
      if (
        !port.current?.getClientRects().length ||
        (e.target as Element)?.closest('textarea,input,.xterm,[contenteditable=true]')
      )
        return;
      const f = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      const p = last.current ?? center(),
        r = port.current.getBoundingClientRect(),
        c = camera.current;
      const owner = hit(r.left + c.x + p.x * c.z, r.top + c.y + p.y * c.z, true) ?? null;
      attempt(() => image(f, attachedPlace(owner, p), owner));
    };
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', runKey);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', blur);
      window.removeEventListener('paste', paste);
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
  const press = (e: TargetedPointerEvent<HTMLDivElement>) => {
    if (
      e.altKey ||
      e.button !== 0 ||
      (e.target as Element).closest(
        'textarea,input,.board-actions button:not(.link-handle),.board-add,.board-fit,.board-ink-tools,.board-feedback',
      )
    )
      return;
    const key = (e.target as Element).closest<HTMLElement>('[data-board-key],[data-edge]')?.dataset;
    const id = key?.boardKey ?? key?.edge ?? '';
    const mode = space.current
      ? 'pan'
      : ink !== null
        ? 'ink'
        : (e.target as Element).closest('.link-handle')
          ? 'link'
          : id
            ? 'move'
            : 'box';
    stopFollowing();
    const start = local(e.clientX, e.clientY);
    let keys = selected;
    if (mode === 'move') {
      keys = e.shiftKey ? [...new Set([...selected, id])] : selected.includes(id) ? selected : [id];
      select(keys);
    }
    if (mode === 'box' && !e.shiftKey) select([]);
    if (mode === 'ink') {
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
      moved: false,
    };
    if (mode !== 'move' || e.target === port.current) port.current!.focus({ preventScroll: true });
    if (mode !== 'move') e.preventDefault();
  };
  const motion = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const here = local(e.clientX, e.clientY);
    last.current = world(here);
    const d = drag.current;
    if (!d) return;
    const dx = here.x - d.start.x,
      dy = here.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    if (!d.moved && e.isTrusted) port.current!.setPointerCapture(e.pointerId);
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
      window.getSelection()?.removeAllRanges();
      move({ drag: d, dx: Math.round(dx / camera.current.z), dy: Math.round(dy / camera.current.z) });
    }
    d.here = here;
  };
  const release = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    move(undefined);
    if (!d) return;
    if (d.mode === 'move' && d.moved) {
      const delta = {
        x: Math.round((d.here.x - d.start.x) / camera.current.z),
        y: Math.round((d.here.y - d.start.y) / camera.current.z),
      };
      const owner = hit(e.clientX, e.clientY, true);
      attempt(() =>
        write(
          d.items.map((i) => {
            const linked = i.part && d.items.some((card) => card.key === i.part);
            const part = i.pin && !linked ? (owner ?? null) : i.part;
            const p = { x: i.x + delta.x, y: i.y + delta.y };
            return { ...i, ...(i.pin && part && !linked ? attachedPlace(part, p) : p), part };
          }),
          [],
          d.rev,
        ),
      );
    } else if (d.mode === 'move' && !d.shifted) {
      select([d.key]);
    } else if (d.mode === 'link') {
      const to = hit(e.clientX, e.clientY, false, d.key);
      if (to && to !== d.key) create(newPin({ kind: 'line', from: d.key, to }, '', { x: 0, y: 0 }, null));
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
      const edges = lines.filter((i) => {
        const body = i.pin!.body;
        if (body.kind !== 'line') return false;
        const from = byKey.get(body.from),
          to = byKey.get(body.to);
        return from && to && touchesBox(anchor(from), anchor(to), a, b);
      });
      select([...(d.shifted ? d.initial : []), ...[...touched, ...edges].map((i) => i.key)]);
    }
  };
  const boardItems = edit?.fresh ? [...items, edit.item] : items;
  const boardButton = (key: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      select([key]);
      open(key);
    } else if (e.key === ' ' && !e.repeat) {
      e.preventDefault();
      select(e.shiftKey ? [...selected, key] : [key]);
    }
  };
  return (
    <div
      ref={port}
      class={'project-board' + (ink ? ' inking' : '')}
      role="region"
      aria-label="Project board"
      tabIndex={-1}
      onPointerDown={press}
      onPointerMove={motion}
      onPointerUp={release}
      onPointerCancel={() => {
        drag.current = null;
        move(undefined);
      }}
      onPointerLeave={() => {
        if (!drag.current?.moved) drag.current = null;
      }}
      onDragStart={(e) => {
        if ((e.target as Element).closest('.board-thing')) e.preventDefault();
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer?.files[0];
        if (f) {
          const part = hit(e.clientX, e.clientY, true) ?? null;
          attempt(() => image(f, attachedPlace(part, world(local(e.clientX, e.clientY))), part));
        }
      }}
    >
      <div class="board-add">
        <MenuChip
          name="Add"
          value="Add"
          options={['part', 'note', 'picture', 'drawing'].map((value) => ({ value, label: 'Add ' + value }))}
          choose={(kind) => {
            const p = attachedPlace(selPart, center());
            if (kind === 'part') addPart();
            else if (kind === 'note') note(p, selPart);
            else if (kind === 'picture') file.current?.click();
            else setInk([]);
          }}
        />
      </div>
      <input
        hidden
        ref={file}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) attempt(() => image(f, attachedPlace(selPart, center()), selPart));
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
              data-owned-by={i.part ?? undefined}
              class={'board-thing ' + (body?.kind ?? e?.body.kind) + (chosen ? ' selected' : '')}
              style={{
                left: p.x + 'px',
                top: p.y + 'px',
                ...(body?.kind === 'drawing' ? { width: body.width + 'px' } : {}),
              }}
            >
              <div
                class={'board-card' + (e?.body.kind === 'part' ? ' part-card' : '')}
                role="button"
                tabIndex={0}
                aria-description={e?.text}
                aria-pressed={chosen}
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
                  if (event.detail === 0) select([i.key]);
                }}
              >
                {e ? (
                  <>
                    {e.body.kind === 'part' && (
                      <PartFace page={page} part={e} card index={faceIndex[e.key]} />
                    )}
                    <div class={'board-copy' + (reader.changing.has(i.key) ? ' changing' : '')}>
                      {e.body.kind === 'purpose' ? (
                        <>
                          <span class="board-label">Purpose</span>
                          <strong class="purpose">{e.text}</strong>
                        </>
                      ) : (
                        <>
                          <strong>{e.name}</strong>
                          <span>{e.text}</span>
                        </>
                      )}
                      {status(i.key) && <small>{status(i.key)}</small>}
                    </div>
                  </>
                ) : (
                  edit?.item.key !== i.key && <BoardPinView item={i} page={page} />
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
              {i.key === groupHost && selectedPins.length > 0 && !edit && ink === null && (
                <div class="board-actions">
                  <button type="button" class="btn" onClick={erase}>
                    {selectedPins.some(isLine)
                      ? 'Delete pins and lines'
                      : selectedPins.length === 1
                        ? 'Delete pin'
                        : 'Delete ' + selectedPins.length + ' pins'}
                  </button>
                </div>
              )}
              {chosen && selected.length === 1 && !edit && ink === null && (
                <div class="board-actions">
                  {e?.body.kind === 'part' && (
                    <button class="btn" onClick={() => open(i.key)}>
                      Open part
                    </button>
                  )}
                  {e?.body.kind === 'part' && facesFor(e, page, true).length > 1 && (
                    <button
                      type="button"
                      class="btn"
                      onClick={() =>
                        showFace({
                          ...faceIndex,
                          [e.key]: ((faceIndex[e.key] ?? 0) + 1) % facesFor(e, page, true).length,
                        })
                      }
                    >
                      Next picture
                    </button>
                  )}
                  {body && (
                    <button class="btn" onClick={() => open(i.key)}>
                      {body.kind === 'drawing' ? 'Open in Draw' : 'Edit'}
                    </button>
                  )}
                  {e?.body.kind === 'purpose' && actions(e)}
                  {(e?.body.kind === 'purpose' || (e?.body.kind === 'part' && !byKey.has('purpose'))) &&
                    details && (
                      <button class="btn" onClick={details}>
                        Project details
                      </button>
                    )}
                  <button class="btn link-handle" aria-label="Drag to connect" title="Drag to connect">
                    ↗
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <svg class="board-wires" aria-label="Connections">
          {lines.map((i) => {
            const body = i.pin!.body;
            if (body.kind !== 'line') return null;
            const from = byKey.get(body.from),
              to = byKey.get(body.to);
            if (!from || !to) return null;
            const centerA = anchor(from),
              centerB = anchor(to);
            const dx = centerB.x - centerA.x,
              dy = centerB.y - centerA.y;
            const border = (key: string) =>
              Math.min(0.5, Math.abs(size(key).x / (2 * dx)), Math.abs(size(key).y / (2 * dy)));
            const a = { x: centerA.x + dx * border(from.key), y: centerA.y + dy * border(from.key) };
            const b = { x: centerB.x - dx * border(to.key), y: centerB.y - dy * border(to.key) };
            const vertical = Math.abs(dy) > Math.abs(dx);
            return (
              <g
                key={i.key}
                data-edge={i.key}
                tabIndex={0}
                role="button"
                aria-label={i.pin!.says || 'Connection'}
                onKeyDown={boardButton(i.key)}
                onClick={(e) => select(e.shiftKey ? [...selected, i.key] : [i.key])}
              >
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  class={'wire' + (selected.includes(i.key) ? ' chosen' : '')}
                />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="wire-hit" />
                {i.pin!.says && (
                  <text
                    style={{ textAnchor: vertical ? 'start' : 'middle' }}
                    x={(a.x + b.x) / 2 + (vertical ? 8 : 0)}
                    y={(a.y + b.y) / 2 + (vertical ? 4 : -5)}
                  >
                    {i.pin!.says}
                  </text>
                )}
              </g>
            );
          })}
          {preview?.drag.mode === 'link' &&
            (() => {
              const a = anchor(byKey.get(preview.drag.key)!),
                b = world(preview.drag.here);
              return <line class="wire chosen" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
            })()}
          {ink?.map((s, i) => (
            <path
              key={i}
              d={line(s)}
              fill="none"
              stroke={'var(--sketch-' + colors[s.color] + ')'}
              stroke-width="3"
              stroke-linecap="round"
            />
          ))}
        </svg>
      </div>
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
      {selected.length === 1 && byKey.get(selected[0]!)?.pin?.body.kind === 'line' && (
        <div class="board-feedback">
          <input
            aria-label="Line words"
            key={String(selected[0]) + page.rev}
            defaultValue={byKey.get(selected[0]!)!.pin!.says}
            placeholder="Line words"
            onBlur={(e) => {
              const i = byKey.get(selected[0]!)!,
                says = e.currentTarget.value;
              if (says !== i.pin!.says) attempt(() => write([{ ...i, pin: { ...i.pin!, says } }]));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>
      )}
      {ink !== null && (
        <div class="board-ink-tools">
          <MenuChip
            name="Ink colour"
            value={colors[color]!}
            options={colors.map((v) => ({ value: v, label: v }))}
            choose={(v) => chooseColor(colors.indexOf(v))}
          />
          <button class="btn" onClick={finishInk}>
            Done drawing
          </button>
        </div>
      )}
      {(error || children) && (
        <div class="board-feedback">
          {error && <p role="alert">{error}</p>}
          {children}
        </div>
      )}
      <button class="btn board-fit" title="Fit board (F)" aria-label="Fit board" onClick={() => fit()}>
        Fit <kbd>F</kbd>
      </button>
    </div>
  );
}
