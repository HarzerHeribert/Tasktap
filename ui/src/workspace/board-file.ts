import type { BoardFileBytes } from '../../../core/proto/protocol.ts';
import { CallError, uuid7 } from '../client.ts';
import { call } from '../page.ts';

// “Hands on the board”. A clip contains complete files, including recordings
// and binary assets that the preview cannot open. Each reply fits one frame.
export async function boardFileBytes(project: string, file: string) {
  let offset = 0,
    stamp: string | null = null;
  let buffer: Uint8Array<ArrayBuffer> | undefined;
  do {
    const chunk: BoardFileBytes = await call('plan.board_file', {
      project_id: project,
      file,
      offset,
      stamp,
    });
    buffer ??= new Uint8Array(chunk.size);
    buffer.set(chunk.bytes, offset);
    stamp = chunk.stamp;
    offset += chunk.bytes.length;
  } while (offset < buffer.length);
  return buffer.buffer;
}

const types = new Set('png jpeg jpg webp gif svg avif html htm mp4 m4v webm mov'.split(' '));
function extensionOf(file: File) {
  return (
    file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ??
    file.type.split('/')[1]?.replace('svg+xml', 'svg') ??
    ''
  );
}
export function checkBoardFile(file: File) {
  if (!file.size) throw new CallError('invalid', file.name + ' is empty.');
  if (!types.has(extensionOf(file)))
    throw new CallError('invalid', file.name + ' needs to be an image, an HTML mock or a recording.');
}

export async function uploadBoardFile(
  project: string,
  file: File,
  signal?: AbortSignal,
  progress?: (have: number) => void,
  planAsset = false,
) {
  if (!planAsset) checkBoardFile(file);
  const args = {
    project_id: project,
    id: uuid7(),
    extension: extensionOf(file),
    ...(planAsset ? { asset_name: file.name } : {}),
  };
  let path = '',
    offset = 0;
  try {
    do {
      signal?.throwIfAborted();
      const bytes = new Uint8Array(await file.slice(offset, offset + 96 * 1024).arrayBuffer());
      signal?.throwIfAborted();
      path = await call('plan.board_upload', {
        ...args,
        offset,
        bytes: Array.from(bytes),
        last: offset + bytes.length === file.size,
      });
      offset += bytes.length;
      progress?.(offset);
    } while (offset < file.size);
    return path;
  } catch (error) {
    await call('plan.board_upload', {
      project_id: project,
      id: args.id,
      extension: '',
      offset,
      bytes: [],
      last: true,
    }).catch(() => {});
    throw error;
  }
}
