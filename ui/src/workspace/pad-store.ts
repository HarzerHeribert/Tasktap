// “The picture panel”: a tab can go away while a stroke is being written.
// Keep one write in flight per project and send later edits against its reply.
import type { ScratchPad } from '../../../core/proto/protocol.ts';
import { call, redraw } from '../page.ts';
import { planFor, boardOf } from './plan-reader.ts';
import { uuid7 } from '../client.ts';

export const blankPad = (caption = '', version = 0): ScratchPad => ({
  drawing: uuid7(),
  version,
  part: '',
  caption,
  shapes: [],
  names: [],
  colors: [],
  strokes: [],
  labels: [],
});
const recoveryKey = (project: string) => 'tasktap.unsaved-pad.' + project;
// Compare the content of a write independently of the version the core assigned.
const content = (pad: ScratchPad) => JSON.stringify([
  pad.drawing, pad.part, pad.caption, pad.names, pad.colors, pad.strokes.map((s) => (s.weight ? [s.color, s.points, s.weight] : [s.color, s.points])),
  ...(pad.labels?.length ? [pad.labels.map(l => [l.color, l.x, l.y, l.text])] : []),
  ...(pad.shapes?.length ? [pad.shapes.map(s => [s.kind, s.color, s.weight, s.x, s.y, s.w, s.h, s.text])] : []),
]);
type Recovery = { draft: ScratchPad; writing?: string };
class PadStore {
  value?: ScratchPad;
  error = '';
  private pending?: Promise<void>;
  private saved?: ScratchPad;
  private writing?: ScratchPad;
  private loading?: Promise<void>;
  private timer?: number;
  /** A sentence handed over (from the Composer, also of another window): the pad takes it while it has none. */
  private handed = '';

  readonly project: string;
  readonly pin?: string;
  constructor(project: string,pin?:string) {
    this.pin=pin;
    this.project = project;
  }

  load(caption = '') {
    // A sentence that comes while the pad is still being read is taken once it has been read.
    if (caption) this.handed = caption;
    return (this.loading ??= (async () => {
      await this.flush();
      let pad;
      if(this.pin){
        const item=boardOf(planFor(this.project).page).find(i=>i.key===this.pin);
        if(item?.pin?.body.kind!=='drawing')return;
        pad={...item.pin.body.pad,part:item.part??''};
      }else pad=await call('picture.pad', { project_id: this.project });
      if (this.value !== this.saved) return;
      this.saved = pad ?? blankPad();
      this.value = this.saved;
      this.error = '';
      // Closing the native window can destroy its connection before an async
      // save returns. Recover its last edit only against the revision it saw.
      const key = recoveryKey(this.project+(this.pin??''));
      const raw = localStorage.getItem(key);
      if (raw) {
        const record: Recovery | ScratchPad = JSON.parse(raw);
        const draft = 'draft' in record ? record.draft : record;
        const followsWrite = 'draft' in record && draft.version + 1 === this.saved.version && record.writing === content(this.saved);
        if (draft.version === this.saved.version || followsWrite) this.change(draft);
        localStorage.removeItem(key);
      }
    })()
      .then(() => {
        const handed = this.handed;
        this.handed = '';
        if (handed && this.value && !this.value.caption) this.change({ ...this.value, caption: handed });
      })
      .catch((e) => {
        this.error = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        this.loading = undefined;
        redraw();
      }));
  }

  change(next: ScratchPad) {
    this.value = next;
    this.error = '';
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush().catch(() => {}), 180);
    redraw();
  }

  flush(): Promise<void> {
    if (this.pending) return this.pending;
    if (this.value === this.saved || !this.value) return Promise.resolve();
    clearTimeout(this.timer);
    this.pending = (async () => {
      while (this.value && this.value !== this.saved) {
        const next = this.value;
        this.writing = next;
        let result;
        if(this.pin){
          const page=planFor(this.project).page;
          const item=boardOf(page).find(i=>i.key===this.pin);
          if (!page||item?.pin?.body.kind!=='drawing'||item.pin.body.pad.version!==this.saved?.version)
            throw Error('The board drawing changed. Read the saved scratch.');
          result={...next,version:item.pin.body.pad.version+1};
          await planFor(this.project).editBoard([{...item,part:result.part||null,pin:{...item.pin,says:result.caption,body:{...item.pin.body,pad:result}}}],[],page.rev);
        }else result = await call('picture.pad', {
          project_id: this.project,
          set: { ...next, version: this.saved?.version ?? 0 },
        });
        if (!result) throw new Error('Tasktap could not save the scratch.');
        this.saved = result;
        if (this.value === next) this.value = result;
      }
    })()
      .catch((e) => {
        this.error = e instanceof Error ? e.message : String(e);
        throw e;
      })
      .finally(() => {
        this.pending = undefined;
        this.writing = undefined;
        redraw();
      });
    return this.pending;
  }

  beforeClose() {
    if (this.value && this.value !== this.saved) {
      const draft = { ...this.value, version: this.saved?.version ?? 0 };
      const writing = this.writing && this.value !== this.writing ? content(this.writing) : undefined;
      localStorage.setItem(recoveryKey(this.project+(this.pin??'')), JSON.stringify({ draft, writing }));
    }
  }

  async reread() {
    if (this.pending) await this.pending.catch(() => {});
    this.value = this.saved;
    await this.load();
  }
}
const pads = new Map<string, PadStore>();
export function padFor(project: string,pin?:string) {
  const key=project+(pin??'');
  let pad = pads.get(key);
  if (!pad) pads.set(key, (pad = new PadStore(project,pin)));
  return pad;
}
addEventListener('pagehide', () => {
  for (const pad of pads.values()) pad.beforeClose();
});
