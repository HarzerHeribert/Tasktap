// “The helper”: compare captions on placement or change. A decision on a
// different element, reopening Look and taking a picture do not ask again.
import type { PlanPage, PlanPicture } from '../../../core/proto/protocol.ts';
import { call, client, pref, redraw, serves } from '../page.ts';
import { assetPath, entries, readPictureFile } from './picture-data.ts';

const seen = new Map<string, { stamp: string; sentence: string; mark: string }>();
const identity = (project: string, at: string, p: PlanPicture) => JSON.stringify([project, at, p.file, p.sentence]);
function checksCaptions() {
  const choices = pref('model_choices');
  if (choices && !choices.jobs.sentence_picture) return false;
  const signed = pref('chatgpt')?.state === 'signed_in',
    local = !!pref('own_model');
  switch (choices?.helper?.kind) {
    case 'off':
      return false;
    case 'chatgpt':
      return signed;
    case 'local':
      return local;
    default:
      return signed || local;
  }
}
export const pictureMark = (project: string, at: string, p: PlanPicture) =>
  checksCaptions() ? seen.get(identity(project, at, p))?.mark : undefined;
const generation = new Map<string, number>();
export function checkPictures(page: PlanPage, first: boolean) {
  if (!serves('helper.picture') || !checksCaptions()) return;
  const project = page.project_id;
  generation.set(project, page.rev);
  for (const { at, picture, proposal } of entries(page)) {
    if (!/\.(svg|html?|png|jpe?g|webp)$/i.test(picture.file)) continue;
    const key = identity(project, at, picture);
    void (async () => {
      const previous = seen.get(key);
      const file = await readPictureFile(async () => {
        const { file, stream } = await client.read({ path: assetPath(project, picture.file), unless: previous?.stamp, credit: 1 }, {});
        stream?.close();
        return file;
      });
      if (generation.get(project) !== page.rev || (previous?.stamp === file.stamp && previous.sentence === picture.sentence)) return;
      const event = { stamp: file.stamp, sentence: picture.sentence, mark: '' };
      seen.set(key, event);
      // Separate windows may observe the same saved file. Share a receipt for
      // that version so a second viewer reads the mark already returned.
      const receipt = 'tasktap.picture.' + key;
      const compare = async () => {
        const cached = JSON.parse(localStorage.getItem(receipt) ?? 'null');
        if (cached?.stamp === event.stamp && cached.sentence === event.sentence) event.mark = cached.mark;
        else if (proposal || !first || previous || cached) {
          const answer = await call('helper.picture', { project_id: project, at, picture });
          if (answer?.at === at) event.mark = answer.text;
          localStorage.setItem(receipt, JSON.stringify(event));
        }
        redraw();
      };
      if (navigator.locks) await navigator.locks.request(receipt, compare);
      else await compare();
    })().catch(() => {
      /* The optional helper cannot hold picture review. */
    });
  }
}
