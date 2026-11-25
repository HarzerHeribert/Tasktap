import { uuid7 } from '../client.ts';
import { call } from '../page.ts';

export async function uploadBoardFile(project: string, file: File) {
  if (!file.size) throw Error('The image is empty.');
  const id = uuid7();
  const extension = file.type.split('/')[1]?.replace('svg+xml', 'svg') || file.name.split('.').pop()!;
  let path = '';
  for (let offset = 0; offset < file.size; offset += 96 * 1024) {
    const bytes = new Uint8Array(await file.slice(offset, offset + 96 * 1024).arrayBuffer());
    path = await call('plan.board_upload', {
      project_id: project,
      id,
      extension,
      offset,
      bytes: Array.from(bytes),
      last: offset + bytes.length === file.size,
    });
  }
  return path;
}
