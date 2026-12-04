// “Hands on the board”. Read the pasteboard in the event itself. WebKit
// releases its files and strings as soon as the event returns.
import type { Ref } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { BoardAction, BoardItem, PlanEdit, PlanPage } from '../../../core/proto/protocol.ts';
import { duration, motionAllowed } from '../motion/timing.ts';
import { nextFrame } from '../frame.ts';
import { Loading } from '../signs/index.tsx';
import { BoardFailure, boardError } from './board-failure.tsx';
import { CallError, uuid7 } from '../client.ts';
import {
  boundaries,
  copyGroup,
  groupOf,
  origin,
  placeGroup,
  readGroup,
  ticket,
  type BoardGroup,
} from './board-clipboard.ts';
import { checkBoardFile, uploadBoardFile } from './board-file.ts';
import { speaker } from './board-drag.ts';
import { worldPosition } from './part-canvas.ts';
import type { Box, XY } from './board-view.ts';
import { write as planWrite } from './plan-reader.ts';

/** The unscaled footprint under the hand, shared by a board item and a node inside its diagram. */
export function LandingPlace({ item, box, radius, released, element }: { item: string; box: Box; radius: string; released?: boolean; element?: Ref<HTMLDivElement> }) {
  return <div ref={element} class="board-landing" data-landing-for={item} aria-hidden="true" data-released={released}
    style={{ ...worldPosition(box), width: box.w + 'px', height: box.h + 'px', borderRadius: radius }} />;
}

/** Once layout adopts the previewed position, undo just its visual displacement and ease it to zero. */
export function landAt(el: HTMLElement, at: XY) {
  if (!motionAllowed()) return;
  const dx = parseFloat(el.style.left) - at.x, dy = parseFloat(el.style.top) - at.y;
  const style = getComputedStyle(el);
  const from = 'translate(' + dx + 'px,' + dy + 'px) ' + (style.transform === 'none' ? '' : style.transform);
  el.animate([{ transform: from.trim() }, { transform: 'none' }], {
    duration: duration('--t-settle-short'), easing: style.getPropertyValue('--hand-ease').trim(),
  });
}

type Place = { point: XY; part: string | null; pointer?: XY };
type Save = (put: BoardItem[], remove?: string[], rev?: number, plan?: PlanEdit[], action?: BoardAction) => Promise<unknown>;
export function useBoardHands(
  page: PlanPage,
  selected: string[],
  select: (keys: string[]) => void,
  save: Save,
  projectPoint: (point: XY) => XY,
) {
  const [target, setTarget] = useState<string | null>(null);
  const [refusal, refuse] = useState<{ point: XY; error: Error }>();
  const [progress, report] = useState<{ point: XY; have: number; total: number }>();
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => active.current?.abort(), [page.project_id]);

  async function batch(group: BoardGroup, place: Place, action: BoardAction, keepOwners = false) {
    const next = placeGroup(group, page, place.point, keepOwners ? undefined : place.part);
    await save(next.items, [], page.rev, next.elements.map(planWrite), action);
    select(next.items.map((i) => i.key));
  }
  async function run(
    point: XY,
    operation: (signal: AbortSignal, count: (have: number, total: number) => void) => Promise<void>,
  ) {
    if (active.current) {
      refuse({ point, error: new CallError('conflict', 'Another board transfer is saving.') });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    refuse(undefined);
    try {
      await operation(controller.signal, (have, total) => report({ point, have, total }));
    } catch (e) {
      if (!controller.signal.aborted) refuse({ point, error: boardError(e) });
    } finally {
      active.current = null;
      report(undefined);
    }
  }
  function copy(e: ClipboardEvent, point: XY) {
    if (!e.clipboardData) return;
    const group = groupOf(page, selected);
    if (!group.items.length) return;
    e.preventDefault();
    const cut = e.type === 'cut';
    const single = group.items.length === 1 && group.items[0]?.pin?.body;
    const image =
      single && single.kind === 'picture'
        ? document.querySelector<HTMLImageElement>(
            '[data-board-key="' + CSS.escape(group.items[0]!.key) + '"] img',
          )
        : null;
    const copied = copyGroup(e.clipboardData, group, e.isTrusted ? image : null);
    if (!cut) {
      void copied.catch((e) => refuse({ point, error: boardError(e) }));
      return;
    }
    void run(point, async () => {
      await copied;
      const removed = [...group.items, ...boundaries(page, group)].filter((i) => i.pin).map((i) => i.key);
      await save(
        [],
        removed,
        page.rev,
        group.elements
          .slice()
          .reverse()
          .map((e) => ({ kind: 'remove', at: e.key })),
        'cut',
      );
      select([]);
    });
  }
  function duplicate(group: BoardGroup, place?: Place) {
    if (!group.items.length) return;
    const from = origin(group);
    const first = group.items.find((i) => i.pin?.body.kind !== 'line');
    const at = place ?? { point: { x: from.x + 32, y: from.y + 32 }, part: first?.part ?? null };
    return run(at.point, () => batch(group, at, 'duplicate', !place));
  }
  function receive(action: 'paste' | 'drop', data: DataTransfer, place: Place) {
    const { point, part } = place,
      files = [...data.files],
      id = ticket(data);
    const text =
      data.getData('text/plain') ||
      data
        .getData('text/uri-list')
        .split(/\r?\n/)
        .find((s) => s && !s.startsWith('#')) ||
      '';
    const agent = speaker(data);
    setTarget(null);
    void run(place.pointer ?? point, async (signal, count) => {
      if (id) {
        const group = await readGroup(id, page.project_id, signal, count);
        signal.throwIfAborted();
        return batch(group, place, action);
      }
      let pins: BoardItem[] = [];
      if (files.length) {
        files.forEach(checkBoardFile);
        const total = files.reduce((sum, f) => sum + f.size, 0);
        let have = 0;
        count(0, total);
        for (const f of files) {
          const path = await uploadBoardFile(page.project_id, f, signal, (n) => count(have + n, total));
          have += f.size;
          pins.push({
            key: 'pin/' + uuid7(),
            x: point.x + pins.length * 240,
            y: point.y,
            part,
            pin: {
              agent: null,
              says: f.name.replace(/\.[^.]+$/, '') || f.name,
              body: { kind: 'picture', file: path },
            },
          });
        }
      } else if (text.trim()) {
        pins = [
          {
            key: 'pin/' + uuid7(),
            ...point,
            part,
            pin: {
              agent,
              ...(agent ? { placed_by_person: true } : {}),
              says: text,
              body: { kind: 'note', words: text },
            },
          },
        ];
      } else throw new CallError('invalid', 'The board needs text, an image, an HTML mock or a recording.');
      signal.throwIfAborted();
      await save(pins, [], page.rev, [], action);
      select(pins.map((i) => i.key));
    });
  }
  const label = useRef<HTMLDivElement>(null);
  const at = (refusal ?? progress)?.point;
  useLayoutEffect(() => {
    const el = label.current,
      port = el?.parentElement;
    if (!el || !port || !at) return;
    const place = () => {
      const point = projectPoint(at);
      const pane = port.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      const gap = 8;
      const clampX = (x: number) => Math.max(gap, Math.min(x, pane.width - w - gap));
      const clampY = (y: number) => Math.max(gap, Math.min(y, pane.height - h - gap));
      const x = clampX(point.x + gap), y = clampY(point.y + gap);
      const cards = [...port.querySelectorAll('[data-board-key]')].map(card => card.getBoundingClientRect())
        .filter(r => r.right > pane.left && r.left < pane.right && r.bottom > pane.top && r.top < pane.bottom);
      const candidates = [{x, y}];
      for (const r of cards) {
        candidates.push({x, y:clampY(r.bottom - pane.top + gap)}, {x, y:clampY(r.top - pane.top - h - gap)},
          {x:clampX(r.left - pane.left - w - gap), y}, {x:clampX(r.right - pane.left + gap), y});
      }
      const chosen = candidates.sort((a,b) => Math.hypot(a.x-x,a.y-y) - Math.hypot(b.x-x,b.y-y))
        .find(p => !cards.some(r => p.x+pane.left < r.right && p.x+w+pane.left > r.left &&
          p.y+pane.top < r.bottom && p.y+h+pane.top > r.top)) ?? {x,y};
      el.style.left = chosen.x + 'px';
      el.style.top = chosen.y + 'px';
    };
    place();
    // The label is observed and its place can change its width: the place is written in the next frame.
    const placed = nextFrame(place), size = new ResizeObserver(placed);
    size.observe(el);
    size.observe(port);
    port.addEventListener('boardview', place);
    return () => {
      size.disconnect();
      placed.cancel();
      port.removeEventListener('boardview', place);
    };
  }, [at]);
  const feedback =
    refusal || progress ? (
      <div ref={label} class="board-transfer">
        {refusal ? (
          <BoardFailure error={refusal.error} place="transfer" />
        ) : (
          progress && (
            <Loading
              label="Copying files"
              local
              transfer={{ have: progress.have, total: progress.total, stop: () => active.current?.abort() }}
            />
          )
        )}
      </div>
    ) : null;
  return { target, setTarget, copy, duplicate, receive, feedback, clear: () => refuse(undefined) };
}
