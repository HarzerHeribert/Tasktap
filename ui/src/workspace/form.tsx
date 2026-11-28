import { motionAllowed, timing } from '../motion/timing.ts';
import { Refused } from '../signs/index.tsx';
// The parts of a form, wherever one is: Settings, and the sheets that ask before something leaves this Mac. One row
// for every setting: its question at the left, the answer at the right (a value to read, a control to change it). What
// the choice means (what is sent, what is stored, what costs power) is its hint, which Settings says in the foot of its
// window while the row has the pointer or the keyboard, and the sheets that ask before something leaves this Mac under
// the answer.
// Every row shares the two columns (window.css .set), so labels stand on one edge and answers on another.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PrefPatch, Shortcut } from '../../../core/proto/protocol.ts';
import { heldNow, isModifier, keyName, pressed, recorder } from '../keys.ts';
import { Key } from '../ui.tsx';
import './form.css';
import { call, fail, redraw, sentence, ui } from './model.ts';

/** What the foot of the Settings window says: the hint of the row the pointer is on, else of the row that has the
 *  keyboard, else nothing (`footing`; Frame `hint`). Nothing else says what a row's choice means. Each is kept with the
 *  row it is of, so that a hint that changes with the row's state (a sentence) is said as it changes. */
type Said = { by: object; hint: ComponentChildren } | null;
export const foot: { focus: Said; point: Said } = { focus: null, point: null };
const wordsOf = (h: ComponentChildren): string => (h == null || typeof h === 'boolean' ? '' : Array.isArray(h) ? h.map(wordsOf).join('') : typeof h === 'object' ? wordsOf((h as { props?: { children?: ComponentChildren } }).props?.children) : String(h));
export const footing = () => (foot.point ?? foot.focus)?.hint ?? null;
export const unfoot = () => ((foot.focus = foot.point = null), undefined);
/** In Settings a row's hint is not drawn in the row: the foot says it while the row has the pointer or the keyboard.
 *  Elsewhere (the sheets that ask before something leaves this Mac) it stands under the answer. */
export function Row({ name, hint, children, class: extra }: { class?:string; name: ComponentChildren; hint?: ComponentChildren; children: ComponentChildren }) {
  const settings = ui.sheet?.kind === 'settings', me = useRef({}).current;
  const label = useRef<HTMLSpanElement>(null);
  const fullHint = () => {
    const el = label.current;
    return el && el.scrollWidth > el.clientWidth && wordsOf(name)
      ? <>{wordsOf(name)}{hint && <> — {hint}</>}</> : hint;
  };
  const say = (at: 'focus' | 'point') => {
    const text = fullHint();
    if (text && foot[at]?.by !== me) { foot[at] = { by: me, hint:text }; redraw(); }
  };
  const lose = (at: 'focus' | 'point') => foot[at]?.by === me && ((foot[at] = null), redraw());
  // A hint that changes with its row (a sentence or a few words of markup) is said as it changes, the pointer or the
  // keyboard being on the row all the while; compared by its words, since markup is new at every draw.
  useLayoutEffect(() => {
    let changed = false;
    for (const at of ['focus', 'point'] as const) {
      const now = foot[at];
      if (now?.by === me) {
        const text = fullHint();
        if (wordsOf(now.hint) !== wordsOf(text)) { foot[at] = text ? {by:me,hint:text} : null; changed = true; }
      }
    }
    if (changed) redraw();
  });
  useLayoutEffect(() => () => {
    for (const at of ['focus', 'point'] as const) if (foot[at]?.by === me) foot[at] = null;
  }, [me]);
  return (
    <div class={extra ? 'set '+extra : 'set'} onFocusIn={settings ? () => say('focus') : undefined} onFocusOut={settings ? (e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && lose('focus') : undefined}
      onPointerEnter={settings ? () => say('point') : undefined} onPointerLeave={settings ? () => lose('point') : undefined}>
      <span ref={label} class="t" title={wordsOf(name)}>{name}</span>
      <div class="c">{children}{hint && !settings && <p class="hint">{hint}</p>}</div>
    </div>
  );
}
/** A press of a control takes the keyboard to it, as Chromium does by itself and WebKit, the Mac's engine, does not: so
 *  that the keys after a click (Tab to the next choice, Space again) start where the person pressed. */
export const taking = (e: MouseEvent) => (e.currentTarget as HTMLElement).focus();
/** One of a few: the choices side by side, the chosen one marked. */
export function Choice<T extends string | number | boolean>({ name, value, all, set }: { name: string; value: T; all: [T, ComponentChildren][]; set: (v: T) => void }) {
  const selected = all.findIndex(([id]) => id === value);
  const names = all.map(([, label]) => wordsOf(label));
  const compact = ui.sheet?.kind === 'settings' && names.join(' ').length > 23 && all.length > 1;
  const arrows = (e: KeyboardEvent) => {
    const radio = (e.target as HTMLElement).closest<HTMLButtonElement>('[role=radio]');
    if (!radio || e.altKey || e.ctrlKey || e.metaKey) return;
    const buttons = Array.from(radio.parentElement!.querySelectorAll('button'));
    const index = buttons.indexOf(radio);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1
      : ['ArrowRight','ArrowDown'].includes(e.key) ? (index + 1) % buttons.length
      : ['ArrowLeft','ArrowUp'].includes(e.key) ? (index + buttons.length - 1) % buttons.length : -1;
    if (next < 0) return;
    e.preventDefault();
    buttons[next]?.click();
  };
  return <>
    <div class={compact ? "seg wide-choices" : "seg"} role="radiogroup" aria-label={name} onKeyDown={arrows}>
      {all.map(([id, label], i) => <button key={String(id)} type="button" role="radio" aria-checked={value === id}
        tabIndex={i === Math.max(0, selected) ? 0 : -1} onClick={(e) => (taking(e), set(id))}>{label}</button>)}
    </div>
    {compact && <div class="compact-choices"><MenuChip name={name} value={String(value)}
      options={all.map(([id], i) => ({value:String(id), label:names[i]!}))}
      choose={id => { const choice = all.find(([v]) => String(v) === id); if (choice) set(choice[0]); }} /></div>}
  </>;
}
export const Switch = ({ on, name, set }: { on: boolean; name: string; set: (on: boolean) => void }) => (
  <button type="button" role="switch" class="switch" aria-checked={on} aria-label={name} onClick={(e) => (taking(e), set(!on))}><span /></button>
);

/** A key combination, recorded: the one in use is shown as a key; a click (or Return, or Space) listens, and the next
 *  combination pressed is tried with `set`. Starting to listen takes the keyboard to the recorder itself: WebKit, the
 *  Mac's engine, gives none to a button it clicked, and the keys would go past it to the sheet (Escape would close it).
 *  Whoever keeps the key decides whether it may be one: a refusal is shown under the key in their own words, and the
 *  key that was in use stays. Escape stops listening and changes nothing, and goes no further; so does leaving the
 *  control, or the sheet closing. `own`: the person chose this key, so there is a way back to the default, named by its
 *  key (`usual`). `value` null: no key is in use. */
export function Recorder({ name, value, own, usual, set }: { name: string; value: Shortcut | null; own: boolean; usual?: Shortcut; set: (key: Shortcut | null) => Promise<unknown> }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [held, hold] = useState<string | null>(null);
  const [said, say] = useState('');
  const listens = held !== null;
  // Which recorder listens is kept by the recorder itself: another one going (the section it was in left) leaves it
  // listening, and its own going ends it there and then. (Preact runs an effect's end after the next frame, and a
  // window not drawn has none: a recorder of the section left ended the listening of one pressed in the meantime.)
  const [me] = useState(() => ({}));
  const listen = (on: boolean) => {
    hold(on ? '' : null);
    if (on) recorder.by = me;
    else if (recorder.by === me) recorder.by = null;
  };
  useLayoutEffect(() => () => void (recorder.by === me && (recorder.by = null)), []);
  const tries = (key: Shortcut | null) => {
    listen(false);
    say('');
    set(key).catch((e: unknown) => say(sentence(e instanceof Error ? e.message : String(e))));
  };
  const keys = (e: KeyboardEvent) => {
    // (Its own as well as the state: a key let go in the moment after one was tried belongs to nobody.)
    if (!listens || recorder.by !== me) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'keyup' || isModifier(e)) return hold(heldNow(e));
    if (e.repeat) return;
    if (e.key === 'Escape' && !heldNow(e)) return listen(false);
    tries(pressed(e));
  };
  return (
    <>
      <button type="button" ref={trigger} class="rec" data-refused={!!said} aria-pressed={listens} aria-label={`${name}: ${value ? keyName(value) : 'no key'}. ${listens ? 'Press the keys, or Escape to leave it' : 'Press to change it'}`}
        onClick={(e) => (listens ? listen(false) : (taking(e), listen(true)))} onKeyDown={keys} onKeyUp={keys} onBlur={() => listens && listen(false)}>
        {listens ? <>{held && <Key k={held} cap />}<span>{held ? 'and a key' : 'Press the keys'}</span><Key k="esc" /></>
          : value ? <><Key k={keyName(value)} cap /><span>Change</span></> : <span>Record a key</span>}
      </button>
      {own && !listens && <button type="button" class="btn" onClick={() => { trigger.current?.focus(); tries(null); }}>{usual ? `Use ${keyName(usual)}` : 'Use the default'}</button>}
      {said && <Refused class="hint err">{said}</Refused>}
    </>
  );
}

// Every choice the core keeps is a preference, written at once, so every window follows. One write in flight per
// preference; the latest value waits for it (a hue slider moves faster than the core needs).
const pending = new Map<string, PrefPatch | null>();
export function setPref(p: PrefPatch) {
  if (pending.has(p.id)) return void pending.set(p.id, p);
  pending.set(p.id, null);
  void call('put', { c: 'prefs', ...p }).catch(fail).finally(() => {
    const next = pending.get(p.id);
    pending.delete(p.id);
    if (next) setPref(next);
  });
}

// “The picture panel”: the same compact choice as the Composer, with the
// menu in the top layer so a short pane or a scrolling row cannot clip it.
export function MenuChip({ name, value, options, choose, mark, label, checked, disabled }: {
  label?:string; checked?:string[]; disabled?:(value:string)=>boolean;
  name: string; value: string; options: { value: string; label: string }[];
  choose: (value: string) => void; mark?: ComponentChildren;
}) {
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [expanded, expand] = useState(false);
  const [menuId] = useState(() => 'choices-' + crypto.randomUUID());
  // Foundry rules 9 and 10. The menu stays in the top layer while it leaves.
  // It releases input immediately and the same key can reopen it mid-flight.
  const motion = useRef<Animation | undefined>(undefined);
  const folded = {opacity:0, transform:'scale(.96)'};
  const shown = {opacity:1, transform:'scale(1)'};
  const hide = () => {
    const menu = panel.current;
    if (!menu?.matches(':popover-open') || menu.inert) return;
    const style = getComputedStyle(menu);
    const from = {opacity:style.opacity, transform:style.transform};
    motion.current?.cancel();
    if (menu.contains(document.activeElement)) button.current?.focus();
    menu.inert = true;
    menu.setAttribute('aria-hidden', 'true');
    expand(false);
    if (!motionAllowed()) return menu.hidePopover();
    const exit = menu.animate([from, folded], timing('--t-menu-out', '--ease-fold'));
    motion.current = exit;
    exit.onfinish = () => {
      if (menu.isConnected && menu.inert && motion.current === exit) menu.hidePopover();
    };
  };
  const items = () => Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
  const position = () => {
    const menu = panel.current, anchor = button.current?.getBoundingClientRect();
    if (!menu?.matches(':popover-open') || !anchor) return;
    if (!anchor.width) return hide();
    const left = Math.max(4, Math.min(anchor.left, innerWidth - menu.offsetWidth - 4));
    const below = anchor.bottom + menu.offsetHeight < innerHeight;
    menu.style.left = left + 'px';
    menu.style.top = (below ? anchor.bottom : Math.max(4, anchor.top - menu.offsetHeight)) + 'px';
    menu.style.transformOrigin = (anchor.left + anchor.width / 2 - left) + 'px ' + (below ? 'top' : 'bottom');
  };
  useLayoutEffect(() => {
    if (!expanded || !button.current) return;
    const observer = new ResizeObserver(position);
    observer.observe(button.current);
    window.addEventListener('resize', position);
    const scroll = (e: Event) => { if (!panel.current?.contains(e.target as Node)) position(); };
    const outside = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(panel.current!) && !path.includes(button.current!)) hide();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('scroll', scroll, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', scroll, true);
    };
  }, [expanded]);
  const reveal = () => {
    const menu = panel.current!;
    const leaving = menu.matches(':popover-open') && menu.inert;
    if (menu.matches(':popover-open') && !leaving) return hide();
    const style = getComputedStyle(menu);
    const from = leaving ? {opacity:style.opacity, transform:style.transform} : folded;
    motion.current?.cancel();
    menu.inert = false;
    menu.removeAttribute('aria-hidden');
    menu.showPopover();
    position();
    expand(true);
    if (motionAllowed()) motion.current = menu.animate([from, shown], timing('--t-menu-in'));
    (items().find(b => b.getAttribute('aria-checked') === 'true') ?? items()[0])?.focus();
  };
  const current = label ?? options.find(o=>o.value===value)?.label ?? value;
  // WebKit sends mouse focus to the surrounding sheet between down and up.
  // Keep it on the pressed key so the menu can receive the completed click.
  const mouseFocus = (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLButtonElement).focus();
  };
  return <>
    <button type="button" ref={button} disabled={!options.length} title={current} class="surface-chip" aria-label={name} aria-haspopup="menu" aria-expanded={expanded}
      aria-controls={menuId} onMouseDown={mouseFocus} onClick={reveal} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();reveal();}}}>
      {mark}<span class="choice-name">{current}</span><span aria-hidden="true">⌄</span>
    </button>
    <div id={menuId} ref={panel} popover="manual" class="surface-menu" role="menu" aria-label={name}
      onKeyDown={e=>{
        const rows = items(), index = rows.indexOf(document.activeElement as HTMLButtonElement);
        const target = e.key==='ArrowDown' ? (index+1)%rows.length : e.key==='ArrowUp' ? (index+rows.length-1)%rows.length :
          e.key==='Home' ? 0 : e.key==='End' ? rows.length-1 : -1;
        if(target>=0){e.preventDefault();rows[target]?.focus();}
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide();button.current?.focus();}
        if(e.key==='Tab') {hide();button.current?.focus();}
      }}>
      {options.map(o=><button type="button" role={checked ? "menuitemcheckbox" : "menuitemradio"} disabled={disabled?.(o.value)} key={o.value} aria-checked={checked ? checked.includes(o.value) : o.value===value}
        title={o.label} onMouseDown={mouseFocus} onClick={()=>{if (!checked) {hide();button.current?.focus();} choose(o.value);}}>{o.label}</button>)}
    </div>
  </>;
}
