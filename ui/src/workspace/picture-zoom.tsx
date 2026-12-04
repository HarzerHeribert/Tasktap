import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

type Size = { w: number; h: number };
type Point = { x: number; y: number };
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

/** Keep the pixel under the pointer in place when changing scale. A fitting axis stays centred. */
export function PictureZoom({ own, children }: { own: Size; children: ComponentChildren }) {
  const port = useRef<HTMLDivElement>(null);
  const [room, resize] = useState<Size>({ w: 0, h: 0 });
  const [camera, move] = useState({ scale: 0, x: 0, y: 0 });
  const fit = Math.min(room.w / own.w, room.h / own.h, 1);
  const scale = camera.scale || fit;
  const bound = (x: number, y: number, z: number) => ({
    x: clamp(x, Math.max(0, (own.w * z - room.w) / 2)),
    y: clamp(y, Math.max(0, (own.h * z - room.h) / 2)),
  });
  const offset = bound(camera.x, camera.y, scale);
  const zoom = (z: number, point?: Point) => {
    if (!scale) return;
    if (!z) return move({ scale: 0, x: 0, y: 0 });
    const next = Math.max(Math.min(fit, 0.1), Math.min(16, z));
    const r = port.current!.getBoundingClientRect();
    const x = point ? point.x - r.left - r.width / 2 : 0;
    const y = point ? point.y - r.top - r.height / 2 : 0;
    move({ scale: next, ...bound(x + (offset.x - x) * next / scale, y + (offset.y - y) * next / scale, next) });
  };
  useLayoutEffect(() => {
    const el = port.current!;
    const size = () => resize({ w: el.clientWidth, h: el.clientHeight });
    size();
    const observer = new ResizeObserver(size);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const controls = useRef({ scale, zoom });
  controls.current = { scale, zoom };
  useLayoutEffect(() => {
    const el = port.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      controls.current.zoom(controls.current.scale * Math.exp(-e.deltaY * unit * 0.009), { x: e.clientX, y: e.clientY });
    };
    let base = 1;
    const gesture = (event: Event) => {
      event.preventDefault();
      const e = event as MouseEvent & { scale: number };
      if (e.type === 'gesturestart') base = controls.current.scale;
      if (e.type === 'gesturechange') controls.current.zoom(base * e.scale, { x: e.clientX, y: e.clientY });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    const events = ['gesturestart', 'gesturechange', 'gestureend'];
    events.forEach(name => el.addEventListener(name, gesture, { passive: false }));
    return () => {
      el.removeEventListener('wheel', wheel);
      events.forEach(name => el.removeEventListener(name, gesture));
    };
  }, []);
  const pointers = useRef(new Map<number, Point>()).current;
  const actual = camera.scale === 1;
  return <div class="picture-zoom" data-enlarged={camera.scale > fit || undefined}>
    <div class="picture-viewport" style={{ aspectRatio: own.w + " / " + own.h }} ref={port} data-zoom={camera.scale || 'fit'}
      onDblClick={e => zoom(actual ? 0 : 1, { x: e.clientX, y: e.clientY })}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={e => {
        const previous = pointers.get(e.pointerId);
        if (!previous) return;
        const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (other) {
          const was = Math.hypot(previous.x - other.x, previous.y - other.y);
          if (was) zoom(scale * Math.hypot(e.clientX - other.x, e.clientY - other.y) / was,
            { x: (e.clientX + other.x) / 2, y: (e.clientY + other.y) / 2 });
        } else move({ scale: camera.scale, ...bound(offset.x + e.clientX - previous.x, offset.y + e.clientY - previous.y, scale) });
      }}
      onLostPointerCapture={e => pointers.delete(e.pointerId)}>
      <div class="picture-pixels" style={{ width: own.w, height: own.h,
        transform: 'translate(-50%, -50%) translate(' + offset.x + 'px, ' + offset.y + 'px) scale(' + scale + ')' }}>{children}</div>
    </div>
    <div class="picture-scale">
      <button type="button" class="btn" aria-label="Zoom out" disabled={scale <= Math.min(fit, 0.1)} onClick={() => zoom(scale / 1.5)}>−</button>
      <button type="button" class="btn" aria-label={actual ? 'Fit picture' : 'Show picture at 100%'} onClick={() => zoom(actual ? 0 : 1)}>{Math.round(scale * 100)}%</button>
      <button type="button" class="btn" aria-label="Zoom in" disabled={scale >= 16} onClick={() => zoom(scale * 1.5)}>+</button>
    </div>
  </div>;
}
