// Moving the hand changes geometry. It must not enter Preact's page-wide diff and
// scroll measurement hooks on every pointer event.
import type { ComponentChildren, HTMLAttributes } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { LandingPlace } from './board-hands.tsx';
import { routes, type Link, type Route } from './connection-route.ts';
import type { Box, XY } from './board-view.ts';

export type HandFrame = { dx: number; dy: number; targets: Map<string, XY> };
export class HandMotion {
  frame?: HandFrame;
  readonly listeners = new Set<(frame: HandFrame) => void>();
  follow(frame: HandFrame) {
    this.frame = frame;
    for (const paint of this.listeners) paint(frame);
  }
}

// Stationary wires keep their paths. Incident wires share one routing pass for a pointer sample.
export function followConnections(motion: HandMotion, moving: Set<string>, boxes: Map<string, Box>, links: Link[]) {
  const attached = links.filter(link => moving.has(link.from) || moving.has(link.to));
  const sources = [...boxes].filter(([key]) => moving.has(key) || key.startsWith('dock:') && moving.has(key.slice(5)));
  const obstacles = new Map(boxes);
  let sampled: HandFrame | undefined;
  let paths = new Map<string, Route>();
  function route(key: string) {
    const frame = motion.frame;
    if (!frame) return;
    if (frame !== sampled) {
      for (const [id, box] of sources)
        obstacles.set(id, { ...box, x: box.x + frame.dx, y: box.y + frame.dy });
      paths = routes(obstacles, attached);
      sampled = frame;
    }
    return paths.get(key);
  }
  return { motion, keys: new Set(attached.map(link => link.key)), route };
}

// On release Preact can see identical props even though the hand has moved the DOM.
// Restore precisely the geometry the renderer currently owns, including after Escape.
export function useHandPaint(motion: HandMotion | undefined, paint: (frame?: HandFrame) => void) {
  const following = useRef(false);
  useLayoutEffect(() => {
    if (!motion) {
      if (following.current) paint();
      following.current = false;
      return;
    }
    following.current = true;
    paint(motion.frame);
    motion.listeners.add(paint);
    return () => { motion.listeners.delete(paint); };
  });
}
function place(el: HTMLElement, x: number, y: number) {
  const left = x + 'px', top = y + 'px';
  if (left !== el.style.left) {
    el.style.left = left;
    el.style.setProperty('--world-x', left);
  }
  if (top !== el.style.top) {
    el.style.top = top;
    el.style.setProperty('--world-y', top);
  }
}

export function BoardThing({ motion, origin, at, ...attrs }: HTMLAttributes<HTMLDivElement> & {
  motion?: HandMotion; origin: XY; at: XY; children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useHandPaint(motion, frame => {
    if (frame) place(ref.current!, origin.x + frame.dx, origin.y + frame.dy);
    else place(ref.current!, at.x, at.y);
  });
  return <div {...attrs} ref={ref}/>;
}

export function HandLanding({ motion, offset, ...props }: Parameters<typeof LandingPlace>[0] & {
  motion?: HandMotion; offset: XY;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useHandPaint(motion, frame => {
    const at = frame?.targets.get(props.item);
    place(ref.current!, at ? at.x + offset.x : props.box.x, at ? at.y + offset.y : props.box.y);
  });
  return <LandingPlace {...props} element={ref}/>;
}
