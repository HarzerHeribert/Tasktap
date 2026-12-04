import { motionAllowed, timing as motionTiming } from '../motion/timing.ts';
import type { ComponentChildren, Ref } from 'preact';
import { useHandPaint, type HandMotion } from './board-hand-motion.tsx';
import { nextFrame } from '../frame.ts';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import type { BoardItem, ConnectionKind } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { along, normals, rounded, routeBounds, routes, sides, type Link, type Route } from './connection-route.ts';
import { kinds, type useConnectionEdit } from './connection-edit.ts';
import { worldPosition } from './part-canvas.ts';
import type { Box, XY } from './board-view.ts';
import { touchesBox } from './board-selection.ts';
import '../draw/draw.css';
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
          style={{ left: box.w * (1 + normals[side].x) / 2 + 'px', top: box.h * (1 + normals[side].y) / 2 + 'px' }}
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
      d="M0 0 L-8 -3.5 L-8 3.5 Z"
    />
  );
}
/** A port: the small ring where a tie leaves its card (and, for a tie that joins two cards, where it enters). */
const translate = (at: XY) => 'translate(' + at.x + ' ' + at.y + ')';
function Port({ at, element }: { at: XY; element?: Ref<SVGGElement> }) {
  return (
    <g transform={translate(at)} ref={element}>
      <g class="connection-scale"><circle class="connection-port" r="2.75" /></g>
    </g>
  );
}
type HandRoutes = { motion: HandMotion; keys: Set<string>; route: (id: string) => Route | undefined };
const tip = (r: Route) => translate(r.to) + ' rotate(' + r.arrivalAngle + ')';
function Shape({ r, kind, hit, id, hand, children }: {
  r: Route; kind: ConnectionKind; hit?: boolean; id?: string;
  hand?: HandRoutes; children?: ComponentChildren;
}) {
  const wire = useRef<SVGPathElement>(null), area = useRef<SVGPathElement>(null);
  const head = useRef<SVGGElement>(null), from = useRef<SVGGElement>(null), to = useRef<SVGGElement>(null);
  const caption = useRef<SVGGElement>(null);
  const scale = useRef(1);
  const stroke = (route: Route) => rounded(route.corners, kind === 'joins' ? 0 : 8 * scale.current, 10 * scale.current).d;
  const path = stroke(r);
  const middle = children && along(r.points, .5);
  const moving = id && hand?.keys.has(id) ? hand : undefined;
  const currentRoute = () => id && moving?.route(id) || r;
  const drawStroke = (route: Route) => {
    const d = stroke(route);
    if (wire.current!.getAttribute('d') !== d) {
      wire.current!.setAttribute('d', d);
      area.current?.setAttribute('d', d);
    }
  };
  useLayoutEffect(() => {
    const plane = wire.current!.closest<HTMLElement>('.board-plane')!;
    const resize = () => {
      scale.current = 1 / (Number(plane.dataset.zoom) || 1);
      drawStroke(currentRoute());
    };
    resize();
    plane.addEventListener('connectionscale', resize);
    return () => plane.removeEventListener('connectionscale', resize);
  }, [r, kind, moving, id]);
  useHandPaint(moving?.motion, frame => {
    const next = frame ? currentRoute() : r;
    drawStroke(next);
    head.current!.setAttribute('transform', tip(next));
    from.current!.setAttribute('transform', translate(next.from));
    to.current?.setAttribute('transform', translate(next.to));
    // Keep the caption's original clearance as the middle of its wire moves.
    if (!frame) caption.current?.removeAttribute('transform');
    else if (caption.current && middle) {
      const centre = along(next.points, .5);
      caption.current.setAttribute('transform', translate({ x: centre.x - middle.x, y: centre.y - middle.y }));
    }
  });
  return <>
    <path ref={wire} d={path} class="wire" stroke-dasharray={kind === 'refers-to' ? '4 4' : undefined}/>
    <g ref={head} transform={tip(r)}><g class="connection-scale"><Head kind={kind}/></g></g>
    <Port at={r.from} element={from}/>
    {kind === 'joins' && <Port at={r.to} element={to}/>}
    {hit && <path ref={area} d={path} class="wire-hit"/>}
    {children && <g ref={caption}>{children}</g>}
  </>;
}

export function HandTie({ id, route, hand }: { id: string; route: Route; hand?: HandRoutes }) {
  const ref = useRef<SVGPathElement>(null);
  useHandPaint(hand?.keys.has(id) ? hand.motion : undefined, frame =>
    ref.current!.setAttribute('d', (frame && hand?.route(id) || route).d));
  return <path ref={ref} d={route.d} class="wire board-tie"/>;
}
export function connectionLayout(
  boxes: Map<string, Box>,
  lines: BoardItem[],
  edit: Editor,
  plane: HTMLElement | null,
) {
  const links: Link[] = lines.flatMap((i) =>
    i.pin?.body.kind === 'line' ? [{ ...i.pin.body, key: i.key, head: (i.pin.body.relation ?? 'joins') !== 'joins' }] : [],
  );
  const d = edit.drag;
  if (d && !(d.saving && !d.key && links.some((l) => l.key === d.saving!.key))) {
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
    const add = (r: DOMRect) => {
      if (r.width && r.height)
        rects.push({
          x: box.x + (r.left - origin.left) / zoom,
          y: box.y + (r.top - origin.top) / zoom,
          w: r.width / zoom,
          h: r.height / zoom,
        });
    };
    while (walker.nextNode()) {
      if (getComputedStyle(walker.currentNode.parentElement!).visibility !== 'visible') continue;
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects()) add(r);
    }
    return rects;
  }, (key, box) => {
    // A key on the card: a tie never enters or leaves where one stands at the card's edge.
    const card = plane?.querySelector('[data-board-key="' + CSS.escape(key) + '"] .board-card');
    if (!card) return [];
    const origin = card.getBoundingClientRect(), zoom = Number(plane!.dataset.zoom) || 1;
    const keys = [...card.querySelectorAll('button')].filter(k => getComputedStyle(k).visibility === 'visible').map((k) => {
      const r = k.getBoundingClientRect();
      return { x: box.x + (r.left - origin.left) / zoom, y: box.y + (r.top - origin.top) / zoom, w: r.width / zoom, h: r.height / zoom };
    }).filter((b) => b.w && b.h);
    return keys;
  });
}
export function edgesInBox(paths: Map<string, Route>, a: XY, b: XY) {
  return [...paths]
    .filter(([, r]) => r.points.some((v, i) => i > 0 && touchesBox(r.points[i - 1]!, v, a, b)))
    .map(([key]) => key);
}
function wrapped(text: string, max = 23) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= max) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return max >= 23 ? lines.flatMap((l) => l.match(/.{1,23}/gu) ?? [l]) : lines;
}
// Split at extrema once. On a monotone run the two edges of a caption's
// column give its entire blocked y interval, however many samples it contains.
function strokeRuns(route: Route) {
  const points = route.points,
    runs: XY[][] = [];
  let run = [points[0]!],
    dx = 0,
    dy = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      x = Math.sign(b.x - a.x),
      y = Math.sign(b.y - a.y);
    if (run.length > 1 && (x !== dx || (y && dy && y !== dy))) {
      runs.push(run);
      run = [a];
      dy = 0;
    }
    run.push(b);
    dx = x;
    dy = y || dy;
  }
  runs.push(run);
  return runs.map((points) => {
    if (points[0]!.x > points.at(-1)!.x) points.reverse();
    const a = points[0]!,
      b = points.at(-1)!;
    return { points, left: a.x, right: b.x, top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
  });
}
function yAtX(points: XY[], x: number) {
  let lo = 0,
    hi = points.length - 1;
  if (x <= points[lo]!.x) return points[lo]!.y;
  if (x >= points[hi]!.x) return points[hi]!.y;
  while (hi - lo > 1) {
    const i = (hi + lo) >>> 1;
    if (points[i]!.x < x) lo = i;
    else hi = i;
  }
  const a = points[lo]!,
    b = points[hi]!;
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}
// For this x, collect forbidden caption centres as vertical intervals. Clipping
// each nearby segment to the width of the words avoids treating a whole curve
// as solid. Merging intervals finds the nearest free paper even at fit zoom.
function freePaperY(
  p: XY,
  w: number,
  h: number,
  occupied: Box[],
  strokes: { runs: ReturnType<typeof strokeRuns>; bounds: Box }[],
  min = -Infinity,
  max = Infinity,
  searchDistance = Infinity,
) {
  const left = p.x - w / 2,
    right = p.x + w / 2,
    spans: [number, number][] = [];
  const top = p.y - h / 2 - searchDistance,
    bottom = p.y + h / 2 + searchDistance;
  for (const b of occupied)
    if (left < b.x + b.w && right > b.x && top < b.y + b.h && bottom > b.y)
      spans.push([b.y - h / 2, b.y + b.h + h / 2]);
  for (const { runs, bounds } of strokes) {
    if (left > bounds.x + bounds.w || right < bounds.x || top > bounds.y + bounds.h || bottom < bounds.y)
      continue;
    for (const run of runs) {
      if (left > run.right || right < run.left || top > run.bottom || bottom < run.top) continue;
      let lo = run.top,
        hi = run.bottom;
      if (run.left !== run.right && lo !== hi && (left > run.left || right < run.right)) {
        const y1 = yAtX(run.points, left),
          y2 = yAtX(run.points, right);
        lo = Math.min(y1, y2);
        hi = Math.max(y1, y2);
      }
      spans.push([lo - h / 2, hi + h / 2]);
    }
  }
  if (!spans.some(([lo, hi]) => lo < p.y && hi > p.y)) return p.y;
  let start = Infinity,
    end = -Infinity;
  for (const [lo, hi] of spans.sort((a, b) => a[0] - b[0])) {
    if (lo > end) {
      if (end >= p.y) break;
      start = lo;
    }
    end = Math.max(end, hi);
  }
  if (start < min) return end;
  if (end > max) return start;
  return p.y - start < end - p.y ? start : end;
}
export function Connections({
  lines, challenges,
  paths,
  boxes,
  names,
  selected,
  select,
  edit,
  moving, hand,
  children,
}: {
  lines: BoardItem[];
  challenges: Map<string,number>;
  paths: Map<string, Route>;
  boxes: Map<string, Box>;
  names: Map<string, string>;
  selected: string[];
  select: (keys: string[]) => void;
  edit: Editor;
  moving: boolean;
  hand?: HandRoutes;
  children?: ComponentChildren;
}) {
  const labels = useRef<SVGSVGElement>(null);
  const previous = useRef(paths);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = paths;
    if (!moving || !motionAllowed()) return;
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
      const timing = motionTiming('--t-switch');
      const animation = fade.animate([{ opacity: 0.8 }, { opacity: 0 }], timing);
      animation.onfinish = animation.oncancel = () => fade.remove();
      line.animate([{ opacity: 0.2 }, { opacity: 1 }], timing);
    }
  }, [paths, moving]);
  useLayoutEffect(() => {
    const layer = labels.current!.parentElement!;
    const flip = (route: Route) => ({ ...route, points: route.points.map((p) => ({ x: p.y, y: p.x })) });
    const strokes = [...paths.values()].map((route) => ({
      route,
      runs: strokeRuns(route),
      bounds: routeBounds(route),
      // The same strokes with x and y swapped: the vertical search then finds free paper sideways.
      across: { runs: strokeRuns(flip(route)), bounds: routeBounds(flip(route)) },
    }));
    const captions = [...layer.querySelectorAll<SVGGElement>('[data-caption]')].map((el) => {
      const route = paths.get(el.dataset.caption!)!,
        bounds = el.querySelector('g')!.getBBox();
      const length = route.points
        .slice(1)
        .reduce((sum, p, i) => sum + Math.hypot(p.x - route.points[i]!.x, p.y - route.points[i]!.y), 0);
      // The arrowhead is not cut by the caption: keep the words off it, as off a card.
      const kind = el.closest('[data-edge]')?.getAttribute('data-kind'),
        angle = (route.arrivalAngle * Math.PI) / 180;
      const head = kind && kind !== 'joins' ? { tip: route.to, dx: Math.cos(angle), dy: Math.sin(angle) } : undefined;
      return {
        el,
        head,
        width: 2 * Math.max(-bounds.x, bounds.x + bounds.width) + 2,
        height: 2 * Math.max(-bounds.y, bounds.y + bounds.height) + 4,
        // “Same page”, the drawings: words stand beside their wire, never on it, so their own wire is in the way too.
        others: strokes,
        // From the middle outwards, alternately towards the arrow and towards the start.
        spots: Array.from({ length: 39 }, (_, i) => {
          const t = 0.5 + ((i % 2 ? -1 : 1) * Math.ceil(i / 2)) / 40;
          return { p: along(route.points, t), along: Math.abs(t - 0.5) * length, start: t < 0.5 };
        }),
      };
    });
    const positions = () => {
      if (layer.closest<HTMLElement>('.project-board')?.dataset.detail !== 'near') return;
      const cards = [...boxes.values()],
        occupied = [...cards],
        // Heads keep their size on screen as the board zooms (board-view.ts), so their room is in screen units.
        scale = Number(layer.style.getPropertyValue('--connection-scale')) || 1;
      // “A connection says what it means”. Move captions around the selected line's keys
      // just as they move around cards. The keys themselves stay by the wire.
      const board = layer.closest('.project-board');
      const keys = board?.querySelector('.connection-keys');
      if (keys) {
        const plane = layer.closest<HTMLElement>('.board-plane')!;
        const origin = plane.getBoundingClientRect(), zoom = Number(plane.dataset.zoom);
        const rect = keys.getBoundingClientRect();
        occupied.push({x:(rect.x-origin.x-4)/zoom, y:(rect.y-origin.y-4)/zoom,
          w:(rect.width+8)/zoom, h:(rect.height+8)/zoom});
      }
      const across = (b: Box) => ({ x: b.y, y: b.x, w: b.h, h: b.w });
      // Nothing may stand between a caption and the place on its line it belongs to: a caption
      // pushed past a card would read as that card's title.
      const inSight = (c: XY, p: XY) =>
        cards.every((b) => !touchesBox(c, p, { x: b.x + 1, y: b.y + 1 }, { x: b.x + b.w - 1, y: b.y + b.h - 1 }));
      // “Same page”, readable at every zoom: below 100 % a connection's words hold their size on the screen, as names
      // do; above it they scale with the board as the cards' words do.
      const hold = Math.max(1, scale);
      for (const { el, head, width, height, spots, others } of captions) {
        const w = (width + 4) * hold, h = (height + 4) * hold;
        const blocked = head
          ? [...occupied, { x: head.tip.x - head.dx * 6 * scale - 8 * scale, y: head.tip.y - head.dy * 6 * scale - 8 * scale, w: 16 * scale, h: 16 * scale }]
          : occupied;
        const middle = spots[0]!.p;
        let found = { x: middle.x, y: freePaperY(middle, w, h, blocked, others) },
          best = Math.abs(found.y - middle.y);
        if (best) {
          // Off the middle, the caption stays on or beside its line, nearer the arrow than the start.
          best = Infinity;
          const sideways = blocked.map(across),
            othersAcross = others.map((s) => s.across);
          for (const { p, along: distance, start } of spots) {
            const cost = distance * (start ? 0.6 : 0.2);
            if (cost >= best) continue;
            const y = freePaperY(p, w, h, blocked, others);
            const x = freePaperY({ x: p.y, y: p.x }, h, w, sideways, othersAcross);
            for (const c of [{ x: p.x, y }, { x, y: p.y }]) {
              const total = cost + Math.hypot(c.x - p.x, c.y - p.y);
              if (total < best && inSight(c, p)) {
                found = c;
                best = total;
              }
            }
            if (!best) break;
          }
        }
        const transform = 'translate(' + found.x + ' ' + found.y + ')' + (hold > 1 ? ' scale(' + hold + ')' : '');
        if (el.getAttribute('transform') !== transform) el.setAttribute('transform', transform);
        occupied.push({ x: found.x - w / 2, y: found.y - h / 2, w, h });
      }
    };
    positions();
    const plane = layer.closest('.board-plane')!;
    plane.addEventListener('boardzoom', positions);
    plane.addEventListener('connectionkeys', positions);
    return () => {
      plane.removeEventListener('boardzoom', positions);
      plane.removeEventListener('connectionkeys', positions);
    };
  }, [paths, boxes, challenges]);
  const preview = paths.get('preview');
  const drawLine = (i: BoardItem) => {
    const pin = i.pin!,
      b = pin.body,
      r = paths.get(i.key);
    if (!r || b.kind !== 'line') return null;
    const relation = b.relation ?? 'joins';
    // When a horizontal connection crosses a narrow gap between two cards, wrap its caption to fit the gap
    // so the words stay beside their line instead of jumping far above both cards.
    const mid = along(r.points, 0.5);
    let leftWall = -Infinity, rightWall = Infinity;
    for (const card of boxes.values()) {
      if (mid.y >= card.y && mid.y <= card.y + card.h) {
        if (card.x + card.w <= mid.x + 1) leftWall = Math.max(leftWall, card.x + card.w);
        if (card.x >= mid.x - 1) rightWall = Math.min(rightWall, card.x);
      }
    }
    const corridor = rightWall - leftWall;
    const wrapAt = corridor > 0 && corridor < 140 ? Math.max(1, Math.floor((corridor - 4) / 6.5)) : 23;
    const words = wrapped(pin.says, wrapAt);
    const count=challenges.get(i.key);
    const finding=count ? count+(count===1?' challenge':' challenges') : '';
    if (finding) words.push(finding);
    const chosen = selected.includes(i.key),
      hidden = chosen && selected.length === 1 && !finding ? 'hidden' : undefined,
      name =
        (names.get(b.from) ?? b.from) +
        ' ' +
        kinds[relation] +
        ' ' +
        (names.get(b.to) ?? b.to) +
        (pin.says ? ', ' + pin.says : '') +
        (pin.agent ? '. Drawn by ' + agentName(pin.agent) + '.' : '');
    return (
      <g
        key={i.key}
        data-edge={i.key}
        data-kind={relation}
        role="button"
        tabindex={0}
        aria-label={finding ? name+', '+finding : name}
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
        <Shape id={i.key} r={r} kind={relation} hand={hand} hit>
        {words.length > 0 && (
          <g data-caption={i.key} visibility={hidden}>
            <g>
              {words.map((s, n) => (
                <text y={(n - (words.length - 1) / 2) * 15}>{s}</text>
              ))}
            </g>
          </g>
        )}
        </Shape>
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
          style={worldPosition(r[end])}
          onPointerDown={(e) =>
            edit.begin(e, { key: item.key, end, source: b[end === 'from' ? 'to' : 'from'], here: r[end] })
          }
        />
      ))}
    </>
  );
}
// In viewport pixels the keys keep their type size as the paper moves. A nearest
// free rectangle either touches the preferred point, an obstacle or the viewport.
function placeKeys(keys: HTMLElement, selected: string, route: Route, paths: Map<string, Route>) {
  const board = keys.parentElement!,
    view = board.getBoundingClientRect();
  const plane = board.querySelector<HTMLElement>('.board-plane')!;
  const origin = plane.getBoundingClientRect(),
    zoom = Number(plane.dataset.zoom);
  const wire = board.querySelector<SVGPathElement>('[data-edge="' + CSS.escape(selected) + '"] path.wire');
  const matrix = wire?.getScreenCTM();
  const mid = wire && matrix ? wire.getPointAtLength(wire.getTotalLength()/2).matrixTransform(matrix) : null;
  const centre = along(route.points, 0.5),
    w = keys.offsetWidth,
    h = keys.offsetHeight,
    gap = 4;
  const target = { x: (mid?.x ?? origin.x + centre.x * zoom) - view.x - w/2, y: (mid?.y ?? origin.y + centre.y * zoom) - view.y - h/2 };
  const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
  const maxX = view.width - w,
    maxY = view.height - h;
  const xs = new Set([clamp(target.x, maxX)]),
    ys = new Set([clamp(target.y, maxY)]);
  const obstacles = [
    ...board.querySelectorAll('[data-board-key], .board-fit'),
  ].map((el) => {
    const r = el.getBoundingClientRect();
    const box = {
      left: r.left - view.left - gap,
      right: r.right - view.left + gap,
      top: r.top - view.top - gap,
      bottom: r.bottom - view.top + gap,
    };
    xs.add(clamp(box.left - w, maxX));
    xs.add(clamp(box.right, maxX));
    ys.add(clamp(box.top - h, maxY));
    ys.add(clamp(box.bottom, maxY));
    return box;
  });
  // Slanted strokes can also leave a gap between two obstacle boundaries.
  for (let x = gap; x < maxX; x += 16) xs.add(x);
  const paperBoxes = obstacles.map((b) => ({
    x: b.left + gap,
    y: b.top + gap,
    w: b.right - b.left - 2 * gap,
    h: b.bottom - b.top - 2 * gap,
  }));
  const strokes = [...paths.values()].filter((r) => r !== route).map((r) => {
    const route = {
      ...r,
      points: r.points.map((p) => ({ x: origin.x - view.x + p.x * zoom, y: origin.y - view.y + p.y * zoom })),
    };
    return { runs: strokeRuns(route), bounds: routeBounds(route) };
  });
  let clear: XY | undefined,
    nearest = Infinity;
  for (const x of xs) {
    const y =
      freePaperY(
        { x: x + w / 2, y: clamp(target.y, maxY) + h / 2 },
        w + 2 * gap,
        h + 2 * gap,
        paperBoxes,
        strokes,
        h / 2,
        view.height - h / 2,
      ) -
      h / 2;
    if (y < 0 || y > maxY) continue;
    const dx = Math.abs(x - target.x), dy = Math.abs(y - target.y);
    // Keep an edge of the controls close to the selected wire. An equally
    // close placement centred on the wire takes precedence.
    const distance = Math.hypot(Math.max(0, dx - w / 2), Math.max(0, dy - h / 2)) + Math.hypot(dx, dy) * 0.001;
    if (distance < nearest) {
      clear = { x, y };
      nearest = distance;
    }
  }
  if (clear && nearest < 80) {
    keys.style.left = clear.x + 'px';
    keys.style.top = clear.y + 'px';
    return;
  }
  // A full viewport may leave only a gap across a wire, or part of a card.
  let bestOverlap = clear ? 0 : Infinity,
    bestDistance = nearest;
  let best = clear ?? target;
  for (const x of xs)
    for (const y of ys) {
      const dx = Math.abs(x-target.x), dy = Math.abs(y-target.y);
      const distance = Math.hypot(Math.max(0, dx-w/2), Math.max(0, dy-h/2)) + Math.hypot(dx,dy)*.001;
      if (bestOverlap === 0 && distance >= bestDistance) continue;
      const overlap = obstacles.reduce(
        (sum, b) =>
          sum +
          Math.max(0, Math.min(x + w, b.right) - Math.max(x, b.left)) *
            Math.max(0, Math.min(y + h, b.bottom) - Math.max(y, b.top)),
        0,
      );
      if (overlap < bestOverlap || (overlap === bestOverlap && distance < bestDistance)) {
        bestOverlap = overlap;
        bestDistance = distance;
        best = { x, y };
      }
    }
  keys.style.left = best.x + 'px';
  keys.style.top = best.y + 'px';
}
export function ConnectionKeys({
  item,
  edit,
  paths,
}: {
  item: BoardItem;
  edit: Editor;
  paths: Map<string, Route>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const keys = ref.current!,
      board = keys.parentElement!;
    const plane = board.querySelector('.board-plane')!;
    const update = () => {
      placeKeys(keys, item.key, paths.get(item.key)!, paths);
      plane.dispatchEvent(new Event('connectionkeys'));
    };
    update();
    // The keys are observed and their place can change their width: the place is written in the next frame.
    const updated = nextFrame(update), resize = new ResizeObserver(updated);
    resize.observe(board);
    resize.observe(keys);
    board.addEventListener('boardview', update);
    return () => {
      resize.disconnect();
      updated.cancel();
      board.removeEventListener('boardview', update);
      requestAnimationFrame(() => plane.dispatchEvent(new Event('connectionkeys')));
    };
  }, [paths, item]);
  const pin = item.pin!,
    b = pin.body;
  if (b.kind !== 'line') return null;
  return (
    <div
      ref={ref}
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
          {/* Drawn with the kind keys' line and box: one row, one hand (UI rule 12). */}
          <svg viewBox="0 0 36 18" aria-hidden="true">
            <path class="wire" d="M4 6 H31 M27 2.5 L31 6 L27 9.5" />
            <path class="wire" d="M32 12 H5 M9 8.5 L5 12 L9 15.5" />
          </svg>
        </button>

      </div>
      <div class="connection-description">
        <input
          key={item.key + pin.says}
          aria-label="Connection label"
          placeholder="Connection label"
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
        <button type="button" class="btn" onClick={() => edit.erase(item.key)}>
          Delete connection
        </button>
        {pin.agent && (
          <span class="connection-author">
            <Glyph agent={pin.agent} size={14} />
            {agentName(pin.agent)}
          </span>
        )}
      </div>
    </div>
  );
}
