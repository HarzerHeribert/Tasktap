import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';
import { call, fail } from '../page.ts';
import { AuthorMark, authorName } from './authored.tsx';
import { FacePicture } from './picture.tsx';
import { PadShapes, inkColors, line } from './scratch-canvas.tsx';
import { ShapeOutline, strokeWidth, shapeColor } from './shapes.tsx';

export function BoardPinView({ item, page, showAuthor = true, fresh = false }: { item: BoardItem; page: PlanPage; fresh?: boolean; showAuthor?: boolean }) {
  const pin = item.pin;
  if (!pin) return null;
  const body = pin.body;
  // The speaker of quoted words comes first: a note the person pinned from an agent's terminal keeps that agent's mark.
  const author = pin.agent ? {kind:'agent' as const, agent:pin.agent} : pin.author;
  const name = authorName(author);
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
      {body.kind === 'shape' && body.shape !== 'text' && (
        <svg class="board-sketch" viewBox={`-3 -3 ${Math.abs(body.w)+6} ${Math.abs(body.h)+6}`} aria-label={pin.says || body.shape}>
          <ShapeOutline kind={body.shape} w={body.w} h={body.h} color={shapeColor(body.color)} weight={body.weight}/>
        </svg>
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
      {showAuthor && author?.kind !== 'person' && (
        <span class="board-author" title={'Written by ' + name}>
          <AuthorMark author={author} fresh={fresh}/>{author?.kind === 'agent' && name !== 'Unknown agent' && name}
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
