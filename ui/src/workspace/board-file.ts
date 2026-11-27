import { uuid7 } from '../client.ts';
import { call } from '../page.ts';

const types = new Set('png jpeg jpg webp gif svg avif html htm mp4 m4v webm mov'.split(' '));
function extensionOf(file: File) {
  return file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? file.type.split('/')[1]?.replace('svg+xml', 'svg') ?? '';
}
export function checkBoardFile(file: File) {
  if (!file.size) throw Error(file.name + ' is empty.');
  if (!types.has(extensionOf(file))) throw Error(file.name + ' needs to be an image, an HTML mock or a recording.');
}

export async function uploadBoardFile(project: string, file: File, signal?: AbortSignal, progress?: (have: number) => void, planAsset = false) {
  if (!planAsset) checkBoardFile(file);
  const args = { project_id: project, id: uuid7(), extension: extensionOf(file), ...(planAsset ? {asset_name:file.name} : {}) };
  let path = '', offset = 0;
  try {
    do {
      signal?.throwIfAborted();
      const bytes = new Uint8Array(await file.slice(offset, offset + 96 * 1024).arrayBuffer());
      path = await call('plan.board_upload', { ...args, offset, bytes: Array.from(bytes), last: offset + bytes.length === file.size });
      offset += bytes.length;
      progress?.(offset);
    } while (offset < file.size);
    return path;
  } catch (error) {
    await call('plan.board_upload', { ...args, offset, bytes: [], last: true }).catch(() => {});
    throw error;
  }
}
