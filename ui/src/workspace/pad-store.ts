// “The picture panel”: a tab can go away while a stroke is being written.
// Keep one write in flight per project and send later edits against its reply.
import type { ScratchPad } from '../../../core/proto/protocol.ts';
import { call, redraw } from '../page.ts';
import { uuid7 } from '../client.ts';

export const blankPad = (caption = '', version = 0): ScratchPad => ({
  drawing: uuid7(),
  version,
  part: '',
  caption,
  names: [],
  colors: [],
  strokes: [],
});
const recoveryKey = (project: string) => 'tasktap.unsaved-pad.' + project;
class PadStore {
  value?: ScratchPad;
  error = '';
  private pending?: Promise<void>;
  private saved?: ScratchPad;
  private loading?: Promise<void>;
  private timer?: number;

  readonly project: string;
  constructor(project: string) {
    this.project = project;
  }

  load(caption = '') {
    return (this.loading ??= (async () => {
      await this.flush();
      const pad = await call('picture.pad', { project_id: this.project });
      if (this.value !== this.saved) return;
      this.saved = pad ?? blankPad();
      this.value = this.saved;
      this.error = '';
      // Closing the native window can destroy its connection before an async
      // save returns. Recover its last edit only against the revision it saw.
      const key = recoveryKey(this.project);
      const raw = localStorage.getItem(key);
      if (raw) {
        const draft: ScratchPad = JSON.parse(raw);
        if (draft.version === this.saved.version) this.change(draft);
        localStorage.removeItem(key);
      }
      if (caption && !this.value.caption) this.change({ ...this.value, caption });
    })()
      .catch((e) => {
        this.error = String(e);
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
        const result = await call('picture.pad', {
          project_id: this.project,
          set: { ...next, version: this.saved?.version ?? 0 },
        });
        if (!result) throw new Error('Tasktap could not save the scratch.');
        this.saved = result;
        if (this.value === next) this.value = result;
      }
    })()
      .catch((e) => {
        this.error = String(e);
        throw e;
      })
      .finally(() => {
        this.pending = undefined;
        redraw();
      });
    return this.pending;
  }

  beforeClose() {
    if (this.value && this.value !== this.saved) {
      localStorage.setItem(recoveryKey(this.project), JSON.stringify({ ...this.value, version: this.saved?.version ?? 0 }));
    }
  }

  async reread() {
    if (this.pending) await this.pending.catch(() => {});
    this.value = this.saved;
    await this.load();
  }
}
const pads = new Map<string, PadStore>();
export function padFor(project: string) {
  let pad = pads.get(project);
  if (!pad) pads.set(project, (pad = new PadStore(project)));
  return pad;
}
addEventListener('pagehide', () => {
  for (const pad of pads.values()) pad.beforeClose();
});
