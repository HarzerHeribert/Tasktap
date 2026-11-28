// Ink and labels use the same 640 × 400 coordinate space in the editor and exported SVG.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ScratchLabel, ScratchPad, ScratchStroke } from '../../../core/proto/protocol.ts';

export const inkColors = ['violet', 'green', 'pink', 'blue'];
/** A stroke as one curve: each point bends the line toward itself and the line passes through the middle between two
 *  points, so a hand's corners come out round. */
export const line = (s: ScratchStroke) => {
  const p = s.points, n = p.length, at = (i: number) => p[i]![0] + ' ' + p[i]![1];
  if (n === 1) return 'M' + at(0) + 'l0.1 0';
  if (n === 2) return 'M' + at(0) + 'L' + at(1);
  let d = 'M' + at(0);
  for (let i = 1; i < n - 1; i++)
    d += 'Q' + at(i) + ' ' + (p[i]![0] + p[i + 1]![0]) / 2 + ' ' + (p[i]![1] + p[i + 1]![1]) / 2;
  return d + 'L' + at(n - 1);
};

export function ScratchCanvas({ pad, palette, color, locked, update }: {
  pad: ScratchPad; palette: string[]; color: number; locked: boolean;
  update: (change: Partial<ScratchPad>) => void;
}) {
  const canvas = useRef<SVGSVGElement>(null);
  const pointer = useRef<{ id: number; transform: DOMMatrix; index?: number; dx: number; dy: number } | undefined>(undefined);
  const strokes = useRef(pad.strokes);
  strokes.current = pad.strokes;
  const labels = pad.labels ?? [];
  const [selected, select] = useState<number>();
  const [editing, edit] = useState<ScratchLabel>();
  const input = useRef<HTMLInputElement>(null);
  const hasEditor = !!editing;
  useLayoutEffect(() => { if (hasEditor) input.current?.focus(); }, [hasEditor]);
  const lastDots = useRef<ScratchStroke[]>([]);
  const place = (x: number, y: number) => { select(undefined); edit({ color, x, y, text: '' }); };
  const save = () => {
    if (editing?.text.trim()) update({ labels: [...labels, { ...editing, text: editing.text.trim() }] });
    edit(undefined);
  };
  const remove = () => { update({ labels: labels.filter((_, i) => i !== selected) }); select(undefined); };
  const position = (e: MouseEvent) => new DOMPoint(e.clientX, e.clientY)
    .matrixTransform(pointer.current?.transform ?? canvas.current!.getScreenCTM()!.inverse());
  const clamp = (n: number, max: number) => Math.round(Math.max(0, Math.min(max, n)));
  const replaceStrokes = (next: ScratchStroke[]) => { strokes.current = next; update({ strokes: next }); };
  return <div class="scratch-paper">
    {!locked && <div class="scratch-text-tools">
      <button type="button" class="btn" onClick={() => place(260, 200)}>Add text</button>
      {selected !== undefined && <button type="button" class="btn" onClick={remove}>Remove label</button>}
    </div>}
    <svg ref={canvas} class="scratch-ink" viewBox="0 0 640 400" aria-label="Drawing canvas"
      tabindex={locked ? -1 : 0} fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"
      onKeyDown={e => {
        if (locked || editing || e.target instanceof HTMLInputElement) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (selected !== undefined) { e.preventDefault(); remove(); }
        } else if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault(); place(260, 200);
        }
      }}
      onDblClick={e => {
        if (locked || editing || (e.target as Element).closest('[data-label]')) return;
        const p = position(e);
        // A double click on paper first produces two single-point strokes.
        const dots = lastDots.current;
        const all = strokes.current;
        if (dots.length === 2 && dots.every((s, i) => s === all[all.length - 2 + i]))
          replaceStrokes(all.slice(0, -2));
        lastDots.current = [];
        place(clamp(p.x, 620), clamp(p.y, 390));
      }}
      onPointerDown={e => {
        if (locked || editing || e.button !== 0 || pointer.current) return;
        const p = position(e);
        const hit = (e.target as Element).closest('[data-label]');
        const index = hit ? Number(hit.getAttribute('data-label')) : undefined;
        const label = index === undefined ? undefined : labels[index];
        select(index);
        pointer.current = { id: e.pointerId, transform: canvas.current!.getScreenCTM()!.inverse(),
          index, dx: p.x - (label?.x ?? 0), dy: p.y - (label?.y ?? 0) };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!label) {
          const stroke: ScratchStroke = { color, points: [[clamp(p.x, 640), clamp(p.y, 400)]] };
          lastDots.current = [...lastDots.current.slice(-1), stroke];
          replaceStrokes([...strokes.current, stroke]);
        }
      }}
      onPointerMove={e => {
        const drag = pointer.current;
        if (drag?.id !== e.pointerId) return;
        const p = position(e);
        if (drag.index !== undefined) {
          update({ labels: labels.map((label, i) => i === drag.index ?
            { ...label, x: clamp(p.x - drag.dx, 630), y: clamp(p.y - drag.dy, 395) } : label) });
        } else {
          const all = strokes.current, last = all.at(-1);
          const next: [number, number] = [clamp(p.x, 640), clamp(p.y, 400)];
          if (last && String(last.points.at(-1)) !== String(next))
            replaceStrokes([...all.slice(0, -1), { ...last, points: [...last.points, next] }]);
        }
      }}
      onPointerUp={() => { pointer.current = undefined; }}
      onPointerCancel={() => { pointer.current = undefined; }}
      onLostPointerCapture={e => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) pointer.current = undefined; }}>
      {pad.strokes.map((s, i) => <path key={i} d={line(s)} stroke={palette[s.color]} />)}
      {labels.map((l, i) => <text key={i} data-label={i} x={l.x} y={l.y} fill={palette[l.color]}
        class={selected === i && !locked ? 'selected' : ''}>{l.text}</text>)}
      {editing && !locked && <foreignObject x={Math.min(editing.x, 435)} y={Math.max(0, editing.y - 26)} width="200" height="40">
        <input ref={input} class="label-editor" aria-label="Drawing label" placeholder="Type a label" style={{color: palette[editing.color]}}
          value={editing.text} onInput={e => edit({ ...editing, text: e.currentTarget.value })}
          onBlur={save} onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); save(); }
            if (e.key === 'Escape') edit(undefined);
          }}/>
      </foreignObject>}
    </svg>
  </div>;
}
