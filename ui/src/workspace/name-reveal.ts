// “A name shown whole”. A name cut to fit its place in a List view shows whole while the pointer rests on it or the
// keyboard is on it: in place, over its row, on the surface rank of the round, bright, and gone when the pointer or the
// keyboard leaves. It is drawn on a layer of its own over the window, so nothing in the view moves or changes its box,
// and it stays inside the pane it belongs to.
//
// A view marks the thing the pointer or the keyboard is on with `data-reveal`, and the name in it with `data-name`; a
// name the window cut itself carries its whole words in `data-full`, a name the browser cuts at the letter needs
// nothing more. `data-reveal="down"` keeps the whole name in the name's own column, wrapped, growing downwards: a step
// of a flow, whose neighbours to the right show where the flow goes. Otherwise the name runs on to the right as far as
// the pane allows, as a cell of a column does over the rest of its row.
import './name-reveal.css';

let pointer: Element | null = null;
let keyboard: Element | null = null;
let shown: { host: Element; layer: HTMLElement } | null = null;

const hostOf = (target: EventTarget | null) => (target instanceof Element ? target.closest('[data-reveal]') : null);
const nameOf = (host: Element) => (host.matches('[data-name]') ? host : host.querySelector('[data-name]')) as HTMLElement | null;

/** The whole name, when what shows of it is cut. */
function cut(name: HTMLElement): string | null {
  const full = name.dataset.full ?? name.textContent ?? '';
  if (name.dataset.full !== undefined) return name.textContent !== full ? full : null;
  return name.scrollWidth > name.clientWidth + 0.5 ? full : null;
}

function hide() {
  shown?.layer.remove();
  shown = null;
}

function show(host: Element) {
  if (shown?.host === host && shown.layer.isConnected) return;
  hide();
  const name = nameOf(host);
  const full = name && host.isConnected ? cut(name) : null;
  if (!name || !full) return;
  const look = getComputedStyle(name), at = name.getBoundingClientRect();
  const pane = (host.closest('.project-page') ?? document.documentElement).getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'name-reveal';
  layer.setAttribute('aria-hidden', 'true');
  layer.textContent = full;
  Object.assign(layer.style, { font: look.font, letterSpacing: look.letterSpacing, fontVariantNumeric: look.fontVariantNumeric });
  document.body.append(layer);
  // The layer's text starts where the name's text starts; its padding is the room round it.
  const pad = parseFloat(getComputedStyle(layer).paddingLeft) || 0, padTop = parseFloat(getComputedStyle(layer).paddingTop) || 0;
  const left = Math.max(pane.left, at.left - pad);
  const room = Math.max(at.width + 2 * pad, pane.right - left);
  layer.style.left = left + 'px';
  layer.style.maxWidth = (host.getAttribute('data-reveal') === 'down' ? at.width + 2 * pad : room) + 'px';
  if (host.getAttribute('data-reveal') === 'down') layer.style.width = at.width + 2 * pad + 'px';
  const height = layer.getBoundingClientRect().height;
  layer.style.top = Math.max(pane.top, Math.min(at.top - padTop, pane.bottom - height)) + 'px';
  shown = { host, layer };
}

function update() {
  const host = [pointer, keyboard].find((h) => h?.isConnected);
  if (host) show(host);
  else hide();
}

let installed = false;
/** Follows the pointer and the keyboard over every List view of the window, once. */
export function installReveal() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('pointerover', (e) => { pointer = hostOf(e.target); update(); }, true);
  document.addEventListener('pointerout', (e) => { if (!hostOf(e.relatedTarget)) { pointer = null; update(); } }, true);
  document.addEventListener('focusin', (e) => { keyboard = hostOf(e.target); update(); }, true);
  document.addEventListener('focusout', (e) => { keyboard = hostOf(e.relatedTarget); update(); }, true);
  // What scrolls or resizes under a shown name takes it away; the next pointer move brings it back where it now stands.
  document.addEventListener('scroll', () => { pointer = null; hide(); requestAnimationFrame(update); }, true);
  window.addEventListener('resize', hide);
}
