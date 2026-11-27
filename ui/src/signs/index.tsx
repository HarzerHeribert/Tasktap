// “Signs”. Keep the content and its accessible name when the person chooses
// still motion. A timer belongs to the pending read and dies with it.
import { cloneElement, type ComponentChildren, type VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { duration } from '../motion/timing.ts';
import './signs.css';

export function Working({ children, active = true }: { children: VNode; active?: boolean }) {
  return active ? cloneElement(children, { 'data-sign': 'working' }) : children;
}

export function Loading({ label = 'Loading', local = false }: { label?: string; local?: boolean }) {
  const [visible, show] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => show(true), duration('--t-loading-delay'));
    return () => clearTimeout(timer);
  }, []);
  return visible ? <span role="status" aria-label={label} data-sign="loading"
    class={local ? 'loading-spinner' : 'plan-skeleton'} /> : null;
}

export function Arrived() {
  return <span data-sign="arrived" role="img" aria-label="Changed" title="Changed" />;
}

export function NeedsYou() {
  return <span data-sign="needs-you" aria-hidden="true" />;
}

interface Message {
  children: ComponentChildren;
  class?: string;
  as?: 'p' | 'span' | 'pre' | 'section';
}
export function Failed({ as: Tag = 'p', class: cls, children }: Message) {
  return <Tag role="alert" class={cls} data-sign="failed">{children}</Tag>;
}
export function Refused({ children, class: cls, id }: Message & { id?: string }) {
  return <p id={id} role="alert" class={cls} data-sign="refused">{children}</p>;
}
export function Done({ children }: { children: ComponentChildren }) {
  return <span data-sign="done"><svg aria-hidden="true" viewBox="0 0 12 12"><path d="m1.5 6 3 3 6-6.5" /></svg>{children}</span>;
}
