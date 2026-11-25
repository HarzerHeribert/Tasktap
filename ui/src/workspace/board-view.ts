// Only the board plane moves during wheel and native WebKit gesture events.
// Layout and card rendering stay outside the pointer's hot path.
import { useLayoutEffect, useRef } from 'preact/hooks';

export type XY = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** A connection leaves the middle of the side that faces the other thing, at a right angle to that side, and bends
 *  into the other thing the same way. The words of a line stand on its middle. */
export function wire(a: Box, b: Box, gap = 7) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
  const sx = bx < ax ? -1 : 1, sy = by < ay ? -1 : 1;
  const across = Math.abs(bx - ax) - (a.w + b.w) / 2 >= Math.abs(by - ay) - (a.h + b.h) / 2;
  const p = across ? { x: ax + sx * (a.w / 2 + gap), y: ay } : { x: ax, y: ay + sy * (a.h / 2 + gap) };
  const q = across ? { x: bx - sx * (b.w / 2 + gap), y: by } : { x: bx, y: by - sy * (b.h / 2 + gap) };
  const k = Math.max(12, (across ? Math.abs(q.x - p.x) : Math.abs(q.y - p.y)) / 2);
  const c1 = across ? { x: p.x + sx * k, y: p.y } : { x: p.x, y: p.y + sy * k };
  const c2 = across ? { x: q.x - sx * k, y: q.y } : { x: q.x, y: q.y - sy * k };
  const n = (v: number) => Math.round(v * 10) / 10;
  const d = 'M' + n(p.x) + ' ' + n(p.y) + 'C' + [c1, c2, q].map((c) => n(c.x) + ' ' + n(c.y)).join(' ');
  return { d, from: p, to: q, mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
}
export function useBoardView(project: string) {
  const port = useRef<HTMLDivElement>(null),
    plane = useRef<HTMLDivElement>(null);
  const focusedPlace = useRef<string | undefined>(undefined);
  const camera = useRef({ x: 0, y: 0, z: 1 });
  const draw = () => {
    const { x, y, z } = camera.current;
    const el = plane.current;
    if (!el) return;
    el.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + z + ')';
    el.dataset.zoom = String(z);
    port.current!.style.backgroundPosition = x + 'px ' + y + 'px';
    const spacing = 24 * z * Math.pow(2, -Math.round(Math.log2(z)));
    port.current!.style.backgroundSize = spacing + 'px ' + spacing + 'px';
  };
  const local = (x: number, y: number) => {
    const rect = port.current!.getBoundingClientRect();
    return { x: x - rect.left, y: y - rect.top };
  };
  const world = (p: XY) => {
    const c = camera.current;
    return { x: Math.round((p.x - c.x) / c.z), y: Math.round((p.y - c.y) / c.z) };
  };
  const stopFollowing = () => { focusedPlace.current = undefined; };
  const zoom = (point: XY, scale: number) => {
    stopFollowing();
    const c = camera.current,
      z = Math.max(1e-7, Math.min(5, scale)),
      ratio = z / c.z;
    camera.current = { x: point.x - (point.x - c.x) * ratio, y: point.y - (point.y - c.y) * ratio, z };
    draw();
  };
  const fit = (key?: string) => {
    focusedPlace.current = key;
    if (!port.current || !plane.current) return;
    const nodes = [...plane.current.querySelectorAll<HTMLElement>('[data-board-key]')].filter(
      (el) => !key || el.dataset.boardKey === key,
    );
    if (!nodes.length) return;
    const left = Math.min(...nodes.map((n) => n.offsetLeft)),
      top = Math.min(...nodes.map((n) => n.offsetTop));
    const width = Math.max(...nodes.map((n) => n.offsetLeft + n.offsetWidth)) - left;
    const height = Math.max(...nodes.map((n) => n.offsetTop + n.offsetHeight)) - top;
    const w = port.current.clientWidth,
      h = port.current.clientHeight;
    if (!w || !h) return;
    const z = Math.min(
      1,
      Math.max(1, w - 54) / Math.max(1, width),
      Math.max(1, h - 100) / Math.max(1, height),
    );
    camera.current = { z, x: (w - width * z) / 2 - left * z, y: (h - height * z) / 2 - top * z + 5 };
    draw();
  };
  useLayoutEffect(() => {
    const el = port.current!;
    const wheel = (e: WheelEvent) => {
      focusedPlace.current = undefined;
      e.preventDefault();
      if (e.metaKey || e.ctrlKey)
        zoom(local(e.clientX, e.clientY), camera.current.z * Math.exp(-e.deltaY * 0.009));
      else {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
        camera.current.x -= e.deltaX * unit;
        camera.current.y -= e.deltaY * unit;
        draw();
      }
    };
    type Gesture = MouseEvent & { scale: number };
    let base = 1,
      anchor: XY = { x: 0, y: 0 };
    const gesture = (event: Event) => {
      const e = event as Gesture;
      e.preventDefault();
      if (e.type === 'gesturestart') {
        base = camera.current.z;
        anchor = local(e.clientX, e.clientY);
      }
      if (e.type === 'gesturechange') zoom(anchor, base * e.scale);
    };
    let width = el.clientWidth,
      height = el.clientHeight;
    const resize = new ResizeObserver(() => {
      if (el.clientWidth !== width || (focusedPlace.current && el.clientHeight !== height)) {
        width = el.clientWidth;
        height = el.clientHeight;
        fit(focusedPlace.current);
      }
    });
    resize.observe(el);
    el.addEventListener('wheel', wheel, { passive: false });
    const names = ['gesturestart', 'gesturechange', 'gestureend'];
    names.forEach((n) => el.addEventListener(n, gesture, { passive: false }));
    fit();
    return () => {
      resize.disconnect();
      el.removeEventListener('wheel', wheel);
      names.forEach((n) => el.removeEventListener(n, gesture));
    };
  }, [project]);
  const resized = (entries: ResizeObserverEntry[]) => {
    const key = focusedPlace.current;
    if (key && entries.some(e => (e.target as HTMLElement).dataset.boardKey === key)) fit(key);
  };
  return { port, plane, camera, draw, local, world, fit, resized, stopFollowing };
}
