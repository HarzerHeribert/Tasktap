// Only the board plane moves during wheel and native WebKit gesture events.
// Layout and card rendering stay outside the pointer's hot path.
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { arriving } from './arrivals.ts';
import { crossOnce } from '../craft/index.tsx';
import { nextFrame } from '../frame.ts';
import { redraw } from '../page.ts';
import { duration, motionAllowed } from '../motion/timing.ts';
import { planFor, boardOf } from './plan-reader.ts';
import { docks } from './board-pin.tsx';
import { choosePartMode, partMode, pointHolder, scopeOfKey } from './part-canvas.ts';
import { selection } from './board-selection.ts';

export type XY = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** The zoom a board can take: the zoom control's bar runs over this range on a logarithmic scale. */
export const ZOOM = { min: 0.1, max: 5 };
/** The zoom at which the camera frames one place (`fit(key)`: Show on board, a place reached with the keyboard): its
 *  words read comfortably, half again their size, while the room around shows its neighbours. A larger place takes the
 *  zoom that fits it. */
export const READ_ZOOM = 1.5;
/** “Same page”, readable at every zoom: a canvas shows three levels of detail. Near, every board shows what it holds;
 *  in the middle, a board is its name at a constant size on the screen over its picture or its diagram's silhouette,
 *  without small text, and ties keep their lines but not their words; far, each group is one block with its name and
 *  count. Names, group labels and the caption hold their size on the screen below 100 %. A board's name stands in a
 *  band of fixed height over the board (NAME_BAND), so a level never moves anything: near, two lines of the name fit
 *  the band down to `near`; in the middle one line fits it down to `far`. */
export const DETAIL = { near: 0.86, far: 0.43 };
export type Detail = 'near' | 'middle' | 'far';
export const detailOf = (z: number): Detail => (z >= DETAIL.near - 1e-9 ? 'near' : z >= DETAIL.far - 1e-9 ? 'middle' : 'far');
/** The room of the board that nothing lies over, in the port's own coordinates: the tool tray at its left and the task
 *  field at its foot keep what stands under them. */
export function freeRoom(port: HTMLElement) {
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
const boards = new Set<{ port: HTMLElement; scope: string; zoomBy: (factor: number | 0) => void }>();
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
/** “Same page”: each canvas keeps its camera while the person is elsewhere, per project and scope; the project board
 *  too. */
const cameras = new Map<string, { x: number; y: number; z: number }>();
/** The entry `showOnBoard` frames at reading size, per project, until the board has framed it. */
const reading = new Map<string, string>();
/** A place shown without a glide wears its ring from the moment its board selects it: the board calls this as it
 *  selects the place, and whichever comes first, the board or the wait for it, puts the ring on. */
const ringOnSelect = new Map<string, { key: string; mark: (port: HTMLElement) => void }>();
export function ringSelected(project: string, key: string, port: HTMLElement | null) {
  const ring = ringOnSelect.get(project);
  if (!port || ring?.key !== key) return;
  ringOnSelect.delete(project);
  ring.mark(port);
}
export const readsAt = (project: string, key: string) => {
  if (reading.get(project) !== key) return false;
  reading.delete(project);
  return true;
};
export function useBoardView(project: string, scope = '') {
  const kept = project + '\n' + scope;
  const port = useRef<HTMLDivElement>(null),
    plane = useRef<HTMLDivElement>(null);
  const focusedPlace = useRef<string | undefined>(undefined);
  /** Whether the place in focus is framed at reading size, so that a refit keeps that size. */
  const focusedReading = useRef(false);
  const camera = useRef({ x: 0, y: 0, z: 1 });
  const framing = useRef<'opening' | 'all' | 'place' | 'manual'>('opening');
  const detailZoom = useRef<number | undefined>(undefined);
  /** The level of detail and the held size follow the zoom in steps while it moves, and exactly once it rests. */
  const restingDetail = useRef(0);
  const showDetail = (z: number) => {
    const el = plane.current, p = port.current;
    if (!el || !p) return;
    detailZoom.current = z;
    el.style.setProperty('--connection-scale', String(1 / z));
    el.style.setProperty('--hold', String(Math.max(1, 1 / z)));
    const level = detailOf(z);
    el.style.setProperty('--name-lines', level === 'near' ? '2' : '1');
    if (p.dataset.detail !== level) p.dataset.detail = level;
    el.dispatchEvent(new Event('boardzoom'));
  };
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
      clearTimeout(restingDetail.current);
      if (
        detailZoom.current !== z &&
        (fitted ||
          !detailZoom.current ||
          ratio < 0.85 ||
          ratio > 1.18 ||
          detailOf(z) !== detailOf(detailZoom.current) ||
          Math.abs(log - Math.round(log)) < 0.0001)
      )
        showDetail(z);
      else if (detailZoom.current !== z) restingDetail.current = window.setTimeout(() => showDetail(camera.current.z), 90);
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
  const fit = (key?: string, opening = false, read = false, fill = false) => {
    framing.current = key ? 'place' : opening ? 'opening' : 'all';
    focusedPlace.current = key;
    focusedReading.current = !!key && read;
    frameOn(key);
    if (!port.current || !plane.current) return;
    const nodes = [...plane.current.querySelectorAll<HTMLElement>(':scope > [data-board-key], :scope > [data-fits]')].filter(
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
    // “Same page”: framed at reading size, a place shows at 100 % or the largest zoom at which it fits.
    if (key) {
      const room = freeRoom(port.current), margin = 24;
      const z = Math.min(fill ? ZOOM.max : read ? 1 : READ_ZOOM, Math.max(1, room.w - 2 * margin) / width, Math.max(1, room.h - 2 * margin) / height);
      camera.current = { z, x: room.x + room.w / 2 - (left + width / 2) * z, y: room.y + room.h / 2 - (top + height / 2) * z };
      draw(true);
      return;
    }
    // “Same page”: everything is framed in the room the tool tray and the task field leave. A part's canvas that would
    // open smaller than reading size opens at its caption and first groups instead.
    const room = freeRoom(port.current);
    if (scope) {
      const margin = 32;
      const fitted = Math.min(1, Math.max(1, room.w - 2 * margin) / width, Math.max(1, room.h - 2 * margin) / height);
      // A part opens as a page reads, at 100 % from its caption at the top left, never shrunk to fit everything; F
      // frames everything in the middle.
      if (opening) camera.current = { z: 1, x: room.x + margin - left, y: room.y + margin - top };
      else camera.current = { z: fitted, x: room.x + room.w / 2 - (left + width / 2) * fitted, y: room.y + room.h / 2 - (top + height / 2) * fitted };
      draw(true);
      return;
    }
    // Change 12. Leave the controls clear of the cards. If seeing the whole
    // board would shrink the type, start at its purpose; F still fits everything.
    const innerWidth = Math.max(1, room.w - 32), innerHeight = Math.max(1, room.h - 48);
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
    camera.current = { z, x: room.x + room.w / 2 - cx * z, y: room.y + room.h / 2 - cy * z };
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
        else if (framing.current !== 'manual') fit(focusedPlace.current, framing.current === 'opening', focusedReading.current);
      }
    });
    resize.observe(el);
    const shortcut = { port: el, scope, zoomBy: (factor: number) => zoomTo(factor ? camera.current.z * factor : 1) };
    boards.add(shortcut);
    el.addEventListener('wheel', wheel, { passive: false });
    const names = ['gesturestart', 'gesturechange', 'gestureend'];
    names.forEach((n) => el.addEventListener(n, gesture, { passive: false }));
    const was = cameras.get(kept);
    if (was) {
      camera.current = { ...was };
      framing.current = 'manual';
      draw(true);
    } else fit(undefined, true);
    return () => {
      clearTimeout(restingDetail.current);
      cameras.set(kept, { ...camera.current });
      boards.delete(shortcut);
      showFramed.cancel();
      resize.disconnect();
      el.removeEventListener('wheel', wheel);
      names.forEach((n) => el.removeEventListener(n, gesture));
    };
  }, [project, scope]);
  const resized = (cards: HTMLElement[]) => {
    const key = focusedPlace.current;
    // “Same page”: the camera never moves by itself because an agent wrote something; the opening framing follows
    // the boards only while they first take their sizes.
    if (arriving()) return;
    if (framing.current === 'opening') fit(undefined, true);
    else if (key && cards.some(card => card.dataset.boardKey === key)) fit(key, false, focusedReading.current);
  };
  return { port, plane, camera, draw, local, world, fit, resized, stopFollowing, zoomTo, gestured, framed };
}

/** “Outline”, Show on board: the List has handed its pane to the board. Once that board stands at its opening framing,
 *  the board's own point (`boardPoint`, framed by `fit`) brings the camera to `key` and selects it; the plane glides
 *  there, and the place is marked as arrived at for a moment (`data-ring`) from the glide's start. On the project board
 *  (“Craft”, form A) a thing is arrived at as it is selected: its name and mark in ice and one crossing of its light as
 *  the camera arrives; a docked entry has no place of its own, so the camera frames its part's card and the entry's row
 *  is crossed. On a part's canvas an entry wears a hairline ring that fades a moment later. With reduced motion the
 *  camera jumps and nothing crosses. A wheel, a press or a pinch ends the glide where the camera is.
 *  “Same page”: the camera travels to the canvas `key` lives on (a part's inside, or the project board); an entry
 *  counted on a board brings that board. With `reading`, the place is framed at reading size: 100 % or the largest
 *  zoom at which it fits. */
export function showOnBoard(project: string, key: string, opts: { reading?: boolean } = {}) {
  const reader = planFor(project);
  const glide = motionAllowed();
  const scope = scopeOfKey(reader.page, key);
  const item = boardOf(reader.page, scope || undefined).find((i) => i.key === key);
  const docked = !!item && docks(item) && !!item.part;
  const holder = docked ? item.part! : scope && reader.page ? pointHolder(reader.page, scope, key) : key;
  const card = (port: HTMLElement) => port.querySelector<HTMLElement>('.board-plane > [data-board-key="' + CSS.escape(holder) + '"]');
  const target = (port: HTMLElement) =>
    docked ? port.querySelector<HTMLElement>('.board-plane [data-dock-key="' + CSS.escape(key) + '"]') : card(port);
  const shown = (b: { port: HTMLElement; scope: string }) => b.scope === scope && b.port.isConnected && b.port.getClientRects().length > 0;
  const find = () => [...boards].filter(shown).map((b) => b.port).find((p) => card(p));
  const point = () => {
    reader.review = scope || undefined;
    reader.boardPoint = key;
    if (opts.reading) reading.set(project, key);
    else reading.delete(project);
    if (scope) choosePartMode(project, scope, 'canvas');
    redraw();
  };
  // A row folded into its dock's count shows once the board has selected it.
  // While the camera glides (`data-ring="glide"`), the ring holds until the glide's end before its own time starts.
  const mark = (port: HTMLElement, glide: boolean, tries = 0) => {
    const el = target(port);
    if (!el) return void (tries < 30 && requestAnimationFrame(() => mark(port, glide, tries + 1)));
    el.dataset.ring = glide ? 'glide' : '';
    // “Craft”, form A: a thing is arrived at as it is selected: its name and mark ice, its light crossing it once as the
    // camera arrives (a docked entry's row the same). A shape or a drawing has no surface to cross; on a part's canvas
    // an entry wears the ring (board.css).
    const card = el.matches('.shape, .drawing, .canvas-title') ? null : el.querySelector(':scope > :is(.board-card, .dock-entry)');
    if (glide) setTimeout(() => crossOnce(card), duration('--t-card'));
    else crossOnce(card);
    setTimeout(() => delete el.dataset.ring, duration('--t-arrived') + (glide ? duration('--t-card') : 0));
  };
  // Another canvas than the one shown (or about to be shown: the List hands its pane to its board) opens at once; the
  // camera then frames the place there.
  const here = scope ? reader.review === scope && partMode(project, reader.page, scope) === 'canvas' : !reader.review;
  if (!glide || !here) {
    ringOnSelect.set(project, { key, mark: (port) => mark(port, false) });
    point();
  }
  let frames = 0;
  const wait = () => {
    const port = find();
    if (!port) {
      if (++frames < 60) requestAnimationFrame(wait);
      return;
    }
    if (!glide || !here) return ringSelected(project, key, port);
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
// Page checks travel as the List's rows and the terminal's strip do.
Object.assign(globalThis, { __board: { showOnBoard, selection } });
