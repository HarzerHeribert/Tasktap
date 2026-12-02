// Controls that appear when their situation arises, laid over the board and never in its layout (the owner,
// 2026-11-28: "when a user is zooming around show a zoom bar in the bottom right … so its there when it matters").
// No standing row under the board: the zoom control comes with a zoom or a pan, the keys of a selection stand at
// the selection, Undo stands at the lower left for a moment after an edit, and a failed board action is one line
// over the board's lower edge until the next action works. Each control shows its shortcut.
import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { duration } from '../motion/timing.ts';
import { redraw } from '../page.ts';
import { ZOOM } from './board-view.ts';

/** The bar's place for a zoom, on a logarithmic scale between ZOOM.min and ZOOM.max: 0 to 1000. */
const toBar = (z: number) => Math.round((1000 * Math.log(Math.min(ZOOM.max, Math.max(ZOOM.min, z)) / ZOOM.min)) / Math.log(ZOOM.max / ZOOM.min));
const fromBar = (v: number) => ZOOM.min * Math.pow(ZOOM.max / ZOOM.min, v / 1000);
export const percent = (z: number) => Math.round(z * 100) + '%';

/** Shows a situational control while its gesture runs and `--t-linger` after it, and for as long as the pointer or
 *  the keyboard is on the control. Hidden, the control takes no pointer events and no keyboard. */
function useLinger(source: RefObject<HTMLElement | null>, event: string) {
  const [shown, show] = useState(false);
  const held = useRef({ pointer: false, focus: false });
  const timer = useRef<number | undefined>(undefined);
  const later = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!held.current.pointer && !held.current.focus) show(false);
    }, duration('--t-linger'));
  };
  useLayoutEffect(() => {
    const el = source.current;
    if (!el) return;
    const on = () => (show(true), later());
    el.addEventListener(event, on);
    return () => (el.removeEventListener(event, on), clearTimeout(timer.current));
  }, []);
  const hold = (what: 'pointer' | 'focus', on: boolean) => {
    held.current[what] = on;
    if (on) (clearTimeout(timer.current), show(true));
    else later();
  };
  return { shown, hold };
}

export function ZoomControl({ port, camera, zoomTo, fit }: {
  port: RefObject<HTMLDivElement | null>;
  camera: RefObject<{ x: number; y: number; z: number }>;
  zoomTo: (z: number) => void;
  fit: () => void;
}) {
  const { shown, hold } = useLinger(port, 'boardgesture');
  const [z, setZoom] = useState(camera.current?.z ?? 1);
  useLayoutEffect(() => {
    const el = port.current;
    if (!el) return;
    const read = () => setZoom(camera.current!.z);
    el.addEventListener('boardview', read);
    return () => el.removeEventListener('boardview', read);
  }, []);
  return (
    <div class="board-zoom" role="group" aria-label="Zoom" data-shown={shown || undefined} inert={!shown}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerEnter={() => hold('pointer', true)} onPointerLeave={() => hold('pointer', false)}
      onFocusIn={() => hold('focus', true)}
      onFocusOut={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && hold('focus', false)}>
      <input class="zoom-bar" type="range" min={0} max={1000} step={1} value={toBar(z)} aria-label="Zoom"
        aria-valuetext={percent(z)} style={{ '--stop': toBar(z) / 10 + '%' }}
        onInput={(e) => zoomTo(fromBar(Number(e.currentTarget.value)))} />
      <output class="zoom-value">{percent(z)}</output>
      <button type="button" class="btn board-fit" title="Fit board (F)" aria-label="Fit board" aria-keyshortcuts="F" onClick={fit}>
        <span>Fit</span><kbd>F</kbd>
      </button>
    </div>
  );
}

/** “Undo after an edit”: one offer per project, the latest edit's, shown at the board's lower left for `--t-offer`.
 *  ⌘Z on the board takes the offer while it stands; the board's own history answers ⌘Z at any time.
 *  “Keys that say their outcome”: the way back after a removal or an undo states what happened (`said`) beside its
 *  key, and ⌘Z takes it wherever the keyboard is but in a field or a terminal (`undo`). */
/** What a key shows while the pointer or the keyboard is on it (outcome.tsx `foretell`). */
export type Preview = { ref: (key: Element | null) => void; onPointerEnter: (e: Event) => void; onPointerLeave: (e: Event) => void; onFocus: (e: Event) => void; onBlur: (e: Event) => void };
/** `plan`: the person's own Go back on a plan entry, which ⌘Z on the board takes before the board's own history. */
type Offer = { id: number; label: string; keys?: string; run: () => unknown; until: number; said?: string; undo?: boolean; preview?: Preview; plan?: boolean };
const offers = new Map<string, Offer>();
let serial = 0;
export function offer(project: string, label: string, run: () => unknown, keys?: string, more: { said?: string; undo?: boolean; preview?: Preview; plan?: boolean } = {}) {
  const until = performance.now() + duration('--t-offer');
  const id = ++serial;
  offers.set(project, { id, label, keys, run, until, ...more });
  setTimeout(redraw, duration('--t-offer') + 20);
  redraw();
  return id;
}
/** The offer still stands: it is the project's latest and its time has not run out. */
export function offerStands(project: string, id: number) {
  const o = offers.get(project);
  return !!o && o.id === id && o.until > performance.now();
}
export function standingOffer(project: string) {
  const o = offers.get(project);
  return o && o.until > performance.now() ? o : undefined;
}
export function withdraw(project: string, label?: string) {
  if (!label || offers.get(project)?.label === label) offers.delete(project);
  redraw();
}
export function OfferKey({ project }: { project: string }) {
  const o = standingOffer(project);
  const take = () => {
    if (!o || offers.get(project) !== o) return;
    offers.delete(project);
    redraw();
    void o.run();
  };
  // ⌘Z takes a way back while it stands; a field and a terminal keep their own ⌘Z.
  useLayoutEffect(() => {
    if (!o?.undo) return;
    const press = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.code !== 'KeyZ' || e.defaultPrevented || !standingOffer(project)) return;
      if ((e.target as Element | null)?.closest?.('input,textarea,[contenteditable=true],.xterm')) return;
      e.preventDefault();
      e.stopPropagation();
      take();
    };
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  }, [o?.id]);
  if (!o) return null;
  // The pointer or the keyboard on the key keeps it; it leaves `--t-linger` after they do, as the zoom control does.
  const keep = () => (o.until = Infinity);
  const release = () => {
    o.until = performance.now() + duration('--t-linger');
    setTimeout(redraw, duration('--t-linger') + 20);
  };
  const key = (
    <button type="button" class={o.said ? 'btn way-back-key' : 'btn board-offer'} key={o.id}
      aria-keyshortcuts={o.undo ? 'Meta+Z' : undefined}
      // The preview knows a key by this: without it the key's pointer and keyboard would tell it nothing to mark.
      ref={o.preview?.ref}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerEnter={(e) => { keep(); o.preview?.onPointerEnter(e); }} onPointerLeave={(e) => { release(); o.preview?.onPointerLeave(e); }}
      onFocus={(e) => { keep(); o.preview?.onFocus(e); }} onBlur={(e) => { release(); o.preview?.onBlur(e); }}
      onClick={take}>
      <span>{o.label}</span>{o.keys && <kbd>{o.keys}</kbd>}
    </button>
  );
  return o.said ? <div class="board-offer way-back" key={o.id} role="status"><span class="way-back-said">{o.said}</span>{key}</div> : key;
}

/** The keys of what is selected, on the floating ground a selected connection's keys use, placed above the selection
 *  (below it and its opened detail when the board's top edge is in the way) and kept inside the board. A row docked
 *  under a part's card is a selection of its own. */
export function SelectionKeys({ keys, label, children, hidden }: {
  keys: string[];
  label: string;
  children: ComponentChildren;
  hidden?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const ground = ref.current;
    const board = ground?.closest<HTMLElement>('.project-board');
    const plane = board?.querySelector<HTMLElement>('.board-plane');
    if (!ground || !board || !plane) return;
    const place = () => {
      const view = board.getBoundingClientRect();
      const at = (k: string, selector: string) => {
        const key = CSS.escape(k);
        return plane.querySelector(selector.replaceAll('$', () => key))?.getBoundingClientRect();
      };
      const shown = (r: DOMRect | undefined): r is DOMRect => !!r && r.width > 0;
      const rects = keys
        .map((k) => at(k, '[data-board-key="$"] .board-card, [data-board-key="$"] .board-shape, [data-dock-key="$"] > .dock-entry'))
        .filter(shown);
      if (!rects.length) return void (ground.style.visibility = 'hidden');
      ground.style.visibility = '';
      const opened = keys.map((k) => at(k, '[data-board-key="$"] > .entry-open, [data-dock-key="$"] > .entry-open')).filter(shown);
      const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right));
      const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...[...rects, ...opened].map((r) => r.bottom));
      const gap = 8, w = ground.offsetWidth, h = ground.offsetHeight;
      const x = Math.max(4, Math.min((left + right) / 2 - w / 2 - view.left, view.width - w - 4));
      const above = top - view.top - h - gap;
      const y = above >= 4 ? above : Math.min(bottom - view.top + gap, view.height - h - 4);
      // A focused card can scroll the board independently of its camera.
      // The button is positioned in the board's content coordinates.
      ground.style.transform = 'translate(' + Math.round(x + board.scrollLeft) + 'px,' + Math.round(y + board.scrollTop) + 'px)';
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(board);
    resize.observe(ground);
    board.addEventListener('boardview', place);
    board.addEventListener('scroll', place);
    return () => {
      resize.disconnect();
      board.removeEventListener('boardview', place);
      board.removeEventListener('scroll', place);
    };
  });
  return (
    <div ref={ref} class="selection-keys" role="group" aria-label={label} hidden={hidden}
      onPointerDown={(e) => e.stopPropagation()} onDblClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  );
}
