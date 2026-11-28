import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';
import { agentName, call, fail } from '../page.ts';
import { AuthorMark } from './authored.tsx';
import { Glyph } from '../ui.tsx';
import { FacePicture } from './picture.tsx';
import { PadShapes, inkColors, line } from './scratch-canvas.tsx';
import { strokeWidth } from './shapes.tsx';

export function BoardPinView({ item, page }: { item: BoardItem; page: PlanPage }) {
  const pin = item.pin;
  if (!pin) return null;
  const body = pin.body;
  let link: URL | undefined;
  if (body.kind === 'note' && /^https?:\/\/[^\s]+$/i.test(body.words.trim())) {
    try { link = new URL(body.words.trim()); } catch { /* Keep malformed addresses as words. */ }
  }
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
            <path key={i} d={line(s)} stroke={palette[s.color]} stroke-width={s.weight ? (strokeWidth(s.weight) * 640) / body.width : undefined} />
          ))}
          <PadShapes shapes={body.pad.shapes ?? []} palette={palette} />
          {body.pad.labels.map((l, i) => (
            <text key={i} x={l.x} y={l.y} fill={palette[l.color]}>
              {l.text}
            </text>
          ))}
        </svg>
      )}
      {!pin.agent && pin.author && pin.author.kind !== 'person' && <span class="board-author"><AuthorMark author={pin.author}/></span>}
      {pin.agent && (
        <span class="board-author">
          <Glyph agent={pin.agent} size={14} />
          {agentName(pin.agent)}
        </span>
      )}
      {body.kind === 'note' && <span class="board-note-words">{link ? <a href={link.href} title={link.href} draggable={false} onClick={e => {
        e.preventDefault(); e.stopPropagation();
        void call('host.open', { target:link.href }).catch(fail);
      }}>{body.words}</a> : body.words}</span>}
      {pin.says && !(body.kind === 'note' && body.words === pin.says) && (
        <span class="board-caption">{pin.says}</span>
      )}
    </>
  );
}
