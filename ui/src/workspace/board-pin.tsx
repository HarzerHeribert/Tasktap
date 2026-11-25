import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { FacePicture } from './picture.tsx';
import { inkColors, line } from './scratch-canvas.tsx';

export function BoardPinView({ item, page }: { item: BoardItem; page: PlanPage }) {
  const pin = item.pin;
  if (!pin) return null;
  const body = pin.body;
  const palette = [
    ...inkColors.map((c) => 'var(--sketch-' + c + ')'),
    ...(body.kind === 'drawing' ? body.pad.colors : []),
  ];
  return (
    <>
      {body.kind === 'picture' && (
        <FacePicture
          project={page.project_id}
          rev={page.rev}
          picture={{ file: body.file, sentence: pin.says }}
        />
      )}
      {body.kind === 'drawing' && (
        <svg
          class="board-sketch"
          viewBox="0 0 640 400"
          aria-label={pin.says}
          fill="none"
          stroke-width={Math.max(3, 1600 / body.width)}
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          {body.pad.strokes.map((s, i) => (
            <path key={i} d={line(s)} stroke={palette[s.color]} />
          ))}
          {body.pad.labels.map((l, i) => (
            <text key={i} x={l.x} y={l.y} fill={palette[l.color]}>
              {l.text}
            </text>
          ))}
        </svg>
      )}
      {pin.agent && (
        <span class="board-author">
          <Glyph agent={pin.agent} size={14} />
          {agentName(pin.agent)}
        </span>
      )}
      {body.kind === 'note' && <span class="board-note-words">{body.words}</span>}
      {pin.says && !(body.kind === 'note' && body.words === pin.says) && (
        <span class="board-caption">{pin.says}</span>
      )}
    </>
  );
}
