// Only the board plane moves during wheel and native WebKit gesture events.
// Layout and card rendering stay outside the pointer's hot path.
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { nextFrame } from '../frame.ts';
import { redraw } from '../page.ts';
import { duration, motionAllowed } from '../motion/timing.ts';
import { planFor, boardOf } from './plan-reader.ts';
import { docks } from './board-pin.tsx';

export type XY = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** The zoom a board can take: the zoom control's bar runs over this range on a logarithmic scale. */
export const ZOOM = { min: 0.1, max: 5 };
/** The zoom at which the camera frames one place (`fit(key)`: Show on board, a place reached with the keyboard): its
 *  words read comfortably, half again their size, while the room around shows its neighbours. A larger place takes the
 *  zoom that fits it. */
export const READ_ZOOM = 1.5;
/** The room of the board that nothing lies over, in the port's own coordinates: the tool tray at its left and the task
 *  field at its foot keep what stands under them. */
function freeRoom(port: HTMLElement) {
  const p = port.getBoundingClientRect(), gap = 8;
  let left = 0, top = 0, right = port.clientWidth, bottom = port.clientHeight;
  const over = (r?: DOMRect) => !!r && r.width > 0 && r.height > 0 && r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom;
  const tray = port.parentElement?.querySelector('.tool-tray')?.getBoundingClientRect();
  if (over(tray) && tray!.left < p.left + p.width / 2) left = Math.max(left, tray!.right - p.left + gap);
  const task = port.closest('.pane, .project-page')?.querySelector('.project-composer')?.getBoundingClientRect();
  if (over(task)) bottom = Math.min(bottom, task!.top - p.top - gap);
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}
/** The boards on screen, so the zoom shortcuts (⌘=, ⌘- and ⌘0, the window's own commands) reach the board in the
 *  focused project pane before they fall back to the terminal's text size. */
const boards = new Set<{ port: HTMLElement; zoomBy: (factor: number | 0) => void }>();
export function zoomFocusedBoard(step: 1 | -1 | 0) {
  const active = document.activeElement;
  for (const b of boards) {
    const pane = b.port.closest('.project-page, .pane') ?? b.port;
    if (!b.port.getClientRects().length || !(active === document.body ? pane.closest('.pane:not([hidden])') && !document.querySelector('.xterm-helper-textarea:focus') : pane.contains(active))) continue;
    b.zoomBy(step === 0 ? 0 : step > 0 ? Math.SQRT2 : Math.SQRT1_2);
    return true;
  }
  return false;
}
export function useBoardView(project: string) {
  const port = useRef<HTMLDivElement>(null),
    plane = useRef<HTMLDivElement>(null);
  const focusedPlace = useRef<string | undefined>(undefined);
  const camera = useRef({ x: 0, y: 0, z: 1 });
  const framing = useRef<'opening' | 'all' | 'place' | 'manual'>('opening');
  const detailZoom = useRef<number | undefined>(undefined);
  /** The place the camera frames (`fit(key)`) until the person moves the camera: the purpose card shows its lines whole.
   *  `fit` also runs in the port's size observer, so the state follows in the next frame (ui/src/frame.ts). */
  const [framed, setFramed] = useState<string>();
  const framedNext = useRef<string | undefined>(undefined);
  const showFramed = useMemo(() => nextFrame(() => setFramed(framedNext.current)), []);
  const frameOn = (key?: string) => {
    if (framedNext.current === key) return;
    framedNext.current = key;
    showFramed();
  };
  const draw = (fitted = false) => {
    const { x, y, z } = camera.current;
    const el = plane.current;
    if (!el) return;
    el.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + z + ')';
    if (el.dataset.zoom !== String(z) || fitted) {
      el.dataset.zoom = String(z);
      // Let the plane carry small pinch movements. Repainting every caption
      // at every wheel tick costs a frame in WKWebView.
      const ratio = z / (detailZoom.current ?? z);
      const log = Math.log2(z);
      if (
        detailZoom.current !== z &&
        (fitted ||
          !detailZoom.current ||
          ratio < 0.85 ||
          ratio > 1.18 ||
          Math.abs(log - Math.round(log)) < 0.0001)
      ) {
        detailZoom.current = z;
        el.style.setProperty('--connection-scale', String(1 / z));
        el.dispatchEvent(new Event('boardzoom'));
      }
    }
    port.current!.dispatchEvent(new Event('boardview'));
    port.current!.style.setProperty('--grid-origin', x + 'px ' + y + 'px');
    const spacing = 24 * z * Math.pow(2, -Math.round(Math.log2(z)));
    port.current!.style.setProperty('--grid-size', spacing + 'px');
  };
  const local = (x: number, y: number) => {
    const rect = port.current!.getBoundingClientRect();
    return { x: x - rect.left, y: y - rect.top };
  };
  const world = (p: XY) => {
    const c = camera.current;
    return { x: Math.round((p.x - c.x) / c.z), y: Math.round((p.y - c.y) / c.z) };
  };
  const stopFollowing = () => { focusedPlace.current = undefined; framing.current = 'manual'; frameOn(undefined); };
  /** The person zooms or pans: the zoom control appears for the gesture and a moment after it (section 1 of the
   *  owner's first try, 2026-11-28). A fit or a pointer's arrival is no gesture. */
  const gestured = () => port.current?.dispatchEvent(new Event('boardgesture'));
  const zoom = (point: XY, scale: number) => {
    stopFollowing();
    const c = camera.current,
      z = Math.max(1e-7, Math.min(ZOOM.max, scale)),
      ratio = z / c.z;
    camera.current = { x: point.x - (point.x - c.x) * ratio, y: point.y - (point.y - c.y) * ratio, z };
    draw();
    gestured();
  };
  /** Zooms about the board's middle: the bar, the zoom shortcuts; `0` goes back to 100 %. */
  const zoomTo = (scale: number) => {
    const el = port.current;
    if (el) zoom({ x: el.clientWidth / 2, y: el.clientHeight / 2 }, scale);
  };
  const fit = (key?: string, opening = false) => {
    framing.current = key ? 'place' : opening ? 'opening' : 'all';
    focusedPlace.current = key;
    frameOn(key);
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
    // “Board order”: one place stands in the middle of the free room at a zoom where its words read comfortably, with
    // its docked rows, clear of the tool tray and the task field.
    if (key) {
      const room = freeRoom(port.current), margin = 24;
      const z = Math.min(READ_ZOOM, Math.max(1, room.w - 2 * margin) / width, Math.max(1, room.h - 2 * margin) / height);
      camera.current = { z, x: room.x + room.w / 2 - (left + width / 2) * z, y: room.y + room.h / 2 - (top + height / 2) * z };
      draw(true);
      return;
    }
    // Change 12. Leave the controls clear of the cards. If seeing the whole
    // board would shrink the type, start at its purpose; F still fits everything.
    const innerWidth = Math.max(1, w - 32), innerHeight = Math.max(1, h - 96);
    let z = Math.min(1, innerWidth / width, innerHeight / height);
    let cx = left + width / 2, cy = top + height / 2;
    if (opening && w <= 460) {
      const anchor = nodes.find(n => n.dataset.boardKey === 'purpose') ?? nodes[0]!;
      camera.current = {z:1, x:12-anchor.offsetLeft, y:Math.max(16,(h-anchor.offsetHeight)/2)-anchor.offsetTop};
      draw(true);
      return;
    }
    if (opening && z < .88) {
      const anchor = nodes.find(n => n.dataset.boardKey === 'purpose') ?? nodes[0]!;
      z = Math.min(1, innerWidth / Math.max(1,anchor.offsetWidth), innerHeight / Math.max(1,anchor.offsetHeight));
      // Keep neighbouring cards in the remaining room on the far side.
      cx = Math.max(left + innerWidth / (2*z), Math.min(cx, anchor.offsetLeft + innerWidth / (2*z)));
      cy = Math.max(top + innerHeight / (2*z), Math.min(cy, anchor.offsetTop + innerHeight / (2*z)));
      if (width*z < innerWidth) cx = left + width/2;
      if (height*z < innerHeight) cy = top + height/2;
    }
    camera.current = { z, x: w / 2 - cx * z, y: h / 2 - cy * z };
    draw(true);
  };
  useLayoutEffect(() => {
    const el = port.current!;
    const wheel = (e: WheelEvent) => {
      stopFollowing();
      e.preventDefault();
      if (e.metaKey || e.ctrlKey)
        zoom(local(e.clientX, e.clientY), camera.current.z * Math.exp(-e.deltaY * 0.009));
      else {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
        camera.current.x -= e.deltaX * unit;
        camera.current.y -= e.deltaY * unit;
        draw();
        gestured();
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
      if (el.clientWidth !== width || el.clientHeight !== height) {
        width = el.clientWidth;
        height = el.clientHeight;
        // “The board as a working surface”. Keep the field being edited in the
        // window when its pane narrows, including after a manual camera move.
        const editor = plane.current?.querySelector('.vision-edit');
        const edited = editor?.closest<HTMLElement>('[data-board-key]')?.dataset.boardKey;
        if (edited) fit(edited);
        else if (framing.current !== 'manual') fit(focusedPlace.current, framing.current === 'opening');
      }
    });
    resize.observe(el);
    const shortcut = { port: el, zoomBy: (factor: number) => zoomTo(factor ? camera.current.z * factor : 1) };
    boards.add(shortcut);
    el.addEventListener('wheel', wheel, { passive: false });
    const names = ['gesturestart', 'gesturechange', 'gestureend'];
    names.forEach((n) => el.addEventListener(n, gesture, { passive: false }));
    fit(undefined, true);
    return () => {
      boards.delete(shortcut);
      showFramed.cancel();
      resize.disconnect();
      el.removeEventListener('wheel', wheel);
      names.forEach((n) => el.removeEventListener(n, gesture));
    };
  }, [project]);
  const resized = (cards: HTMLElement[]) => {
    const key = focusedPlace.current;
    if (framing.current === 'opening') fit(undefined, true);
    else if (key && cards.some(card => card.dataset.boardKey === key)) fit(key);
  };
  return { port, plane, camera, draw, local, world, fit, resized, stopFollowing, zoomTo, gestured, framed };
}

/** “Outline”, Show on board: the List has handed its pane to the board. Once that board stands at its opening framing,
 *  the board's own point (`boardPoint`, framed by `fit`) brings the camera to `key` and selects it; the plane glides
 *  there, and the card wears a hairline ring for a moment (`data-ring`) from the glide's start, so that it stands when
 *  the camera arrives and fades a moment later. A docked entry has no place of its own:
 *  the camera frames its part's card and the ring stands on the entry's row. With reduced motion the
 *  camera jumps and the ring stands without fading. A wheel, a press or a pinch ends the glide where the camera is. */
export function showOnBoard(project: string, key: string) {
  const reader = planFor(project);
  const glide = motionAllowed();
  const item = boardOf(reader.page).find((i) => i.key === key);
  const holder = item && docks(item) && item.part ? item.part : key;
  const card = (port: HTMLElement) => port.querySelector<HTMLElement>('.board-plane > [data-board-key="' + CSS.escape(holder) + '"]');
  const target = (port: HTMLElement) =>
    holder === key ? card(port) : port.querySelector<HTMLElement>('.board-plane [data-dock-key="' + CSS.escape(key) + '"]');
  const find = () => [...boards].map((b) => b.port).find((p) => p.isConnected && p.getClientRects().length > 0 && card(p));
  const point = () => {
    reader.review = undefined;
    reader.boardPoint = key;
    redraw();
  };
  // A row folded into its dock's count shows once the board has selected it.
  // While the camera glides (`data-ring="glide"`), the ring holds until the glide's end before its own time starts.
  const mark = (port: HTMLElement, glide: boolean, tries = 0) => {
    const el = target(port);
    if (!el) return void (tries < 30 && requestAnimationFrame(() => mark(port, glide, tries + 1)));
    el.dataset.ring = glide ? 'glide' : '';
    setTimeout(() => delete el.dataset.ring, duration('--t-arrived') + (glide ? duration('--t-card') : 0));
  };
  if (!glide) point();
  let frames = 0;
  const wait = () => {
    const port = find();
    if (!port) {
      if (++frames < 60) requestAnimationFrame(wait);
      return;
    }
    if (!glide) return mark(port, false);
    // The first frame shows where the board opens; the glide starts from there.
    requestAnimationFrame(() => {
      const stop = () => {
        delete port.dataset.travel;
        for (const name of ['wheel', 'pointerdown', 'gesturestart']) port.removeEventListener(name, stop);
      };
      for (const name of ['wheel', 'pointerdown', 'gesturestart']) port.addEventListener(name, stop);
      port.dataset.travel = '';
      point();
      mark(port, true);
      setTimeout(stop, duration('--t-card'));
    });
  };
  requestAnimationFrame(wait);
}
