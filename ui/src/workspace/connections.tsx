import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { BoardItem, ConnectionKind } from '../../../core/proto/protocol.ts';
import { Glyph } from '../ui.tsx';
import { along, normals, routes, sides, type Link, type Route, type Side } from './connection-route.ts';
import { kinds, type useConnectionEdit } from './connection-edit.ts';
import type { Box, XY } from './board-view.ts';
import { touchesBox } from './board-selection.ts';
import './connections.css';

type Editor = ReturnType<typeof useConnectionEdit>;
export function Handles({ id, edit, box }: { id: string; edit: Editor; box: Box }) {
  return (
    <>
      {sides.map((side) => (
        <button
          key={side}
          type="button"
          tabIndex={-1}
          class={'connection-handle ' + side}
          title={'Connect from ' + side}
          aria-label={'Connect from ' + side}
          onPointerDown={(e) =>
            edit.begin(e, {
              source: id,
              side,
              here: {
                x: box.x + (box.w * (1 + normals[side].x)) / 2,
                y: box.y + (box.h * (1 + normals[side].y)) / 2,
              },
            })
          }
        />
      ))}
    </>
  );
}
function Head({ kind }: { kind: ConnectionKind }) {
  if (kind === 'joins') return null;
  return (
    <path
      class={'connection-head ' + kind}
      d={
        kind === 'refers-to'
          ? 'M-9 -4.5 L0 0 L-9 4.5'
          : kind === 'kind-of'
            ? 'M0 0 L-12 -6 L-12 6 Z'
            : 'M0 0 L-9 -4 L-9 4 Z'
      }
    />
  );
}
const angle: Record<Side, number> = { left: 0, top: 90, right: 180, bottom: -90 };
function Shape({ r, kind }: { r: Route; kind: ConnectionKind }) {
  return (
    <>
      <path d={r.d} class="wire" stroke-dasharray={kind === 'refers-to' ? '6 5' : undefined} />
      <g transform={'translate(' + r.to.x + ' ' + r.to.y + ') rotate(' + angle[r.endSide] + ')'}>
        <g class="connection-scale">
          <Head kind={kind} />
        </g>
      </g>
    </>
  );
}
export function connectionLayout(
  boxes: Map<string, Box>,
  lines: BoardItem[],
  edit: Editor,
  plane: HTMLElement | null,
) {
  const links: Link[] = lines.flatMap((i) =>
    i.pin?.body.kind === 'line' ? [{ ...i.pin.body, key: i.key }] : [],
  );
  const d = edit.drag;
  if (d) {
    const loose = d.target ?? 'loose';
    if (!d.target) boxes.set(loose, { ...d.here, w: 0, h: 0 });
    const link = links.find((l) => l.key === d.key);
    if (link && d.end) link[d.end] = loose;
    else links.push({ key: 'preview', from: d.source, to: loose, startSide: d.target ? undefined : d.side });
  }
  return routes(boxes, links, (key, box) => {
    const card = plane?.querySelector('[data-board-key="' + CSS.escape(key) + '"] .board-card');
    if (!card) return [];
    const origin = card.getBoundingClientRect(),
      zoom = Number(plane!.dataset.zoom) || 1;
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT),
      rects: Box[] = [];
    const range = document.createRange();
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects())
        if (r.width && r.height)
          rects.push({
            x: box.x + (r.left - origin.left) / zoom,
            y: box.y + (r.top - origin.top) / zoom,
            w: r.width / zoom,
            h: r.height / zoom,
          });
    }
    return rects;
  });
}
export function edgesInBox(paths: Map<string, Route>, a: XY, b: XY) {
  return [...paths]
    .filter(([, r]) => r.points.some((v, i) => i > 0 && touchesBox(r.points[i - 1]!, v, a, b)))
    .map(([key]) => key);
}
function wrapped(text: string) {
  return text.match(/.{1,23}(?:\s+|$)|.{1,23}/gu)?.map((s) => s.trim()) ?? [];
}
export function Connections({
  lines,
  paths,
  boxes,
  names,
  selected,
  select,
  edit,
  moving,
  children,
}: {
  lines: BoardItem[];
  paths: Map<string, Route>;
  boxes: Map<string, Box>;
  names: Map<string, string>;
  selected: string[];
  select: (keys: string[]) => void;
  edit: Editor;
  moving: boolean;
  children?: ComponentChildren;
}) {
  const labels = useRef<SVGSVGElement>(null);
  const previous = useRef(paths);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = paths;
    if (!moving || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [key, r] of paths) {
      const before = old.get(key);
      if (!before || (before.startSide === r.startSide && before.endSide === r.endSide)) continue;
      const line = labels.current?.querySelector<SVGPathElement>(
        '[data-edge="' + CSS.escape(key) + '"] > .wire',
      );
      if (!line) continue;
      const fade = line.cloneNode(false) as SVGPathElement;
      fade.setAttribute('d', before.d);
      fade.classList.add('previous-wire');
      fade.style.pointerEvents = 'none';
      line.after(fade);
      const timing = { duration: 100, easing: 'ease-out' };
      const animation = fade.animate([{ opacity: 0.8 }, { opacity: 0 }], timing);
      animation.onfinish = animation.oncancel = () => fade.remove();
      line.animate([{ opacity: 0.2 }, { opacity: 1 }], timing);
    }
  }, [paths, moving]);
  useLayoutEffect(() => {
    const layer = labels.current!.parentElement!;
    const captions = [...layer.querySelectorAll<SVGGElement>('[data-caption]')].map((el) => {
      const route = paths.get(el.dataset.caption!)!,
        bounds = el.getBBox();
      return {
        el,
        width: 2 * Math.max(-bounds.x, bounds.x + bounds.width) + 8,
        height: 2 * Math.max(-bounds.y, bounds.y + bounds.height) + 6,
        spots: [0.5, 0.38, 0.62, 0.25, 0.75, 0.12, 0.88].map((t) => along(route.points, t)),
      };
    });
    const positions = () => {
      const scale = Number(layer.style.getPropertyValue('--connection-scale')) || 1,
        occupied = [...boxes.values()];
      for (const { el, width, height, spots } of captions) {
        const w = width * scale,
          h = height * scale;
        let found: XY | undefined;
        for (let n = 0; !found; n++) {
          for (const p of spots) {
            for (const sign of n ? [1, -1] : [0]) {
              const y = p.y + n * sign * (h / 2 + 5);
              if (
                !occupied.some(
                  (b) =>
                    p.x + w / 2 > b.x && p.x - w / 2 < b.x + b.w && y + h / 2 > b.y && y - h / 2 < b.y + b.h,
                )
              ) {
                found = { x: p.x, y };
                break;
              }
            }
            if (found) break;
          }
        }
        const transform = 'translate(' + found.x + ' ' + found.y + ') scale(' + scale + ')';
        if (el.getAttribute('transform') !== transform) el.setAttribute('transform', transform);
        occupied.push({ x: found.x - w / 2, y: found.y - h / 2, w, h });
      }
    };
    positions();
    const plane = layer.closest('.board-plane')!;
    plane.addEventListener('boardzoom', positions);
    return () => plane.removeEventListener('boardzoom', positions);
  }, [paths, boxes]);
  const preview = paths.get('preview');
  const drawLine = (i: BoardItem) => {
    const pin = i.pin!,
      b = pin.body,
      r = paths.get(i.key);
    if (!r || b.kind !== 'line') return null;
    const relation = b.relation ?? 'joins',
      words = wrapped(pin.says),
      mark = pin.agent;
    const chosen = selected.includes(i.key),
      name =
        (names.get(b.from) ?? b.from) +
        ' ' +
        kinds[relation] +
        ' ' +
        (names.get(b.to) ?? b.to) +
        (pin.says ? ', ' + pin.says : '');
    const labelWidth = Math.max(0, ...words.map((s) => s.length * 6.8)) + (mark ? 19 : 0);
    return (
      <g
        key={i.key}
        data-edge={i.key}
        data-kind={relation}
        role="button"
        tabindex={0}
        aria-label={name}
        aria-pressed={chosen}
        class={chosen ? 'chosen' : undefined}
        onClick={(e) => select(e.shiftKey ? [...selected, i.key] : [i.key])}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
            e.preventDefault();
            select([i.key]);
          }
        }}
      >
        <Shape r={r} kind={relation} />
        <path d={r.d} class="wire-hit" />
        {(pin.says || mark) && (
          <g data-caption={i.key}>
            {words.map((s, n) => (
              <text x={mark ? 9 : 0} y={(n - (words.length - 1) / 2) * 15}>
                {s}
              </text>
            ))}
            {mark && (
              <svg x={-labelWidth / 2} y={-7} width="14" height="14" viewBox="0 0 14 14">
                <Glyph agent={mark} size={14} />
              </svg>
            )}
          </g>
        )}
      </g>
    );
  };
  const above = lines.filter((i) => paths.get(i.key)?.above);
  return (
    <>
      <svg class="board-wires" ref={labels} aria-label="Connections">
        {lines.filter((i) => !paths.get(i.key)?.above).map(drawLine)}
        {preview && edit.drag && (
          <g class="chosen connection-preview">
            <Shape r={preview} kind={edit.kindFor(edit.drag.source)} />
          </g>
        )}
        {children}
      </svg>
      {above.length > 0 && (
        <svg class="board-wires foreground" aria-label="Contained connections">
          {above.map(drawLine)}
        </svg>
      )}
    </>
  );
}
export function Ends({ item, r, edit }: { item: BoardItem; r?: Route; edit: Editor }) {
  const b = item.pin?.body;
  if (!r || b?.kind !== 'line') return null;
  return (
    <>
      {(['from', 'to'] as const).map((end) => (
        <button
          class="connection-end"
          type="button"
          tabIndex={-1}
          aria-label={'Move ' + (end === 'from' ? 'start' : 'end') + ' of connection'}
          style={{ left: r[end].x + 'px', top: r[end].y + 'px' }}
          onPointerDown={(e) =>
            edit.begin(e, { key: item.key, end, source: b[end === 'from' ? 'to' : 'from'], here: r[end] })
          }
        />
      ))}
    </>
  );
}
export function ConnectionKeys({ item, edit }: { item: BoardItem; edit: Editor }) {
  const pin = item.pin!,
    b = pin.body;
  if (b.kind !== 'line') return null;
  return (
    <div
      class="connection-keys"
      role="group"
      aria-label="Selected connection"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div>
        {(Object.keys(kinds) as ConnectionKind[]).map((kind) => (
          <button
            type="button"
            class="btn"
            title={kinds[kind]}
            aria-label={kinds[kind]}
            aria-pressed={kind === (b.relation ?? 'joins')}
            onClick={() => edit.change(item.key, (body) => ({ body: { ...body, relation: kind } }))}
          >
            <svg viewBox="0 0 36 18" aria-hidden="true">
              <path class="wire" d="M3 9 H32" stroke-dasharray={kind === 'refers-to' ? '4 3' : undefined} />
              <g transform="translate(32 9)">
                <Head kind={kind} />
              </g>
            </svg>
          </button>
        ))}
        <button
          type="button"
          class="btn"
          title="Turn around"
          aria-label="Turn around"
          onClick={() =>
            edit.change(item.key, (body) => ({ body: { ...body, from: body.to, to: body.from } }))
          }
        >
          ⇄
        </button>
        <button type="button" class="btn" onClick={() => edit.erase(item.key)}>
          Delete
        </button>
      </div>
      <input
        key={item.key + pin.says}
        aria-label="Line words"
        placeholder="Connection words"
        defaultValue={pin.says}
        onBlur={(e) => {
          const says = e.currentTarget.value.trim();
          if (says !== pin.says)
            edit.change(item.key, (_, current) => {
              if (current.says !== pin.says)
                throw Error('The connection words changed while you were writing.');
              return { says };
            });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </div>
  );
}
