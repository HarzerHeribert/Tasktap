// “The picture panel”: a tab can go away while a stroke is being written.
// Keep one write in flight per project and send later edits against its reply.
import type { ScratchPad } from '../../../core/proto/protocol.ts';
import { call, redraw } from '../page.ts';
import { planFor } from './plan-reader.ts';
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
/** All three drawing surfaces discard the oldest inverse when their history is full. */
export function keepStep<T>(steps: T[], step: T) {
  steps.push(step);
  if (steps.length > 200) steps.shift();
}
type Recovery = { draft: ScratchPad; writing?: string };
export type PadSnapshot = Pick<ScratchPad, 'strokes' | 'labels' | 'shapes'>;
type PinStep = { id: string; before: ScratchPad; after: ScratchPad };
export class PadStore {
  readonly scratchSteps = { drawing: '', past: [] as PadSnapshot[], future: [] as PadSnapshot[] };
  stepsFor(drawing: string) {
    if (this.scratchSteps.drawing !== drawing) {
      this.clearHistory();
      this.scratchSteps.drawing = drawing;
    }
    return this.scratchSteps;
  }
  private pinSteps = { undo: [] as PinStep[], redo: [] as PinStep[] };
  private checkpoints: ScratchPad[] = [];
  private preview = false;
  private reversing?: Promise<void>;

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
        const item=planFor(this.project).page?.board?.find(i=>i.key===this.pin);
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

  change(next: ScratchPad, preview = false) {
    this.preview = !!this.pin && preview;
    this.value = next;
    this.error = '';
    clearTimeout(this.timer);
    if (!this.preview) this.timer = window.setTimeout(() => void this.flush().catch(() => {}), 180);
    redraw();
  }

  /** A saved drawing gets one plan ticket for a whole gesture, even if the previous stroke is still saving. */
  checkpoint() {
    this.preview = false;
    if (!this.value || !this.pin || this.value === this.saved || this.writing === this.value || this.checkpoints.at(-1) === this.value) return;
    this.checkpoints.push(this.value);
    void this.flush().catch(() => {});
  }

  canReverse(back: boolean) {
    return !!this.pinSteps[back ? 'undo' : 'redo'].length || (back && !!this.checkpoints.length);
  }

  get reversingPin() { return !!this.reversing; }

  reversePin(back: boolean) {
    const direction = back ? 'undo' : 'redo', opposite = back ? 'redo' : 'undo';
    const steps = this.pinSteps;
    const previous = this.reversing ?? this.flush();
    const reversal = previous.then(async () => {
      const step = steps[direction].at(-1);
      if (!step) return;
      const visible = this.value;
      const result = await call('plan.board_history', { project_id: this.project, action_id: step.id, direction });
      steps[direction].pop();
      if (result.action_id) keepStep(steps[opposite], { ...step, id: result.action_id });
      const pad = back ? step.before : step.after;
      this.saved = pad;
      if (this.value && this.value !== visible) {
        // A caption or colour name typed while the service was answering is still the person's edit.
        this.change({ ...pad, caption: this.value.caption, names: this.value.names, colors: this.value.colors, part: this.value.part });
      } else this.value = pad;
    }).catch(e => { this.error = e instanceof Error ? e.message : String(e); }).finally(() => {
      if (this.reversing === reversal) this.reversing = undefined;
      redraw();
    });
    this.reversing = reversal;
  }

  flush(): Promise<void> {
    if (this.reversing) return this.reversing.then(() => this.flush());
    if (this.pending) return this.pending;
    if (!this.value || (!this.checkpoints.length && (this.preview || this.value === this.saved))) return Promise.resolve();
    clearTimeout(this.timer);
    this.pending = (async () => {
      while (this.value && (this.checkpoints.length || (!this.preview && this.value !== this.saved))) {
        const next = this.checkpoints[0] ?? this.value;
        this.writing = next;
        let result;
        if (this.pin) {
          if (this.saved && content(next) === content(this.saved)) {
            if (this.checkpoints[0] === next) this.checkpoints.shift();
            if (this.value === next) this.value = this.saved;
            continue;
          }
          let page = planFor(this.project).page;
          let item = page?.board?.find(i => i.key === this.pin);
          // The watch can lag an undo reply. Read the actual pin before building on that inverse.
          if (item?.pin?.body.kind !== 'drawing' || item.pin.body.pad.version !== this.saved?.version) {
            page = await call('plan.read', { project_id: this.project });
            item = page.board?.find(i => i.key === this.pin);
            while (!item && page.next) {
              page = await call('plan.read', { project_id: this.project, cursor: page.next });
              item = page.board?.find(i => i.key === this.pin);
            }
          }
          if (!page || item?.pin?.body.kind !== 'drawing' || !this.saved || item.pin.body.pad.version !== this.saved.version ||
              content({ ...item.pin.body.pad, part: item.part ?? '' }) !== content(this.saved))
            throw Error('The board drawing changed. Read the saved scratch.');
          result={...next,version:item.pin.body.pad.version+1};
          const steps = this.pinSteps;
          const receipt = await planFor(this.project).editBoard([{...item,part:result.part||null,pin:{...item.pin,says:result.caption,body:{...item.pin.body,pad:result}}}],[],page.rev);
          if (receipt.action_id && this.saved) {
            keepStep(steps.undo, { id: receipt.action_id, before: this.saved, after: result });
            steps.redo.length = 0;
          }
          if (this.checkpoints[0] === next) this.checkpoints.shift();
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

  async finishWriting() {
    await this.loading;
    await this.flush();
  }

  beforeClose() {
    if (this.value && this.value !== this.saved) {
      const draft = { ...this.value, version: this.saved?.version ?? 0 };
      const writing = this.writing && this.value !== this.writing ? content(this.writing) : undefined;
      localStorage.setItem(recoveryKey(this.project+(this.pin??'')), JSON.stringify({ draft, writing }));
    }
  }

  clearHistory() {
    this.pinSteps = { undo: [], redo: [] };
    this.scratchSteps.past.length = this.scratchSteps.future.length = 0;
  }

  async reread() {
    if (this.pending) await this.pending.catch(() => {});
    this.checkpoints = [];
    this.preview = false;
    this.clearHistory();
    this.value = this.saved;
    await this.load();
  }
}
const pads = new Map<string, PadStore>();
const closing = new WeakSet<PadStore>();
const padKey = (project: string, pin?: string) => JSON.stringify([project, pin]);
export function padFor(project: string, pin?: string) {
  const key = padKey(project, pin);
  let pad = pads.get(key);
  if (!pad) pads.set(key, (pad = new PadStore(project, pin)));
  closing.delete(pad);
  return pad;
}
export async function closePad(project: string, pin?: string) {
  const key = padKey(project, pin), pad = pads.get(key);
  if (!pad) return;
  closing.add(pad);
  pad.clearHistory();
  try { await pad.finishWriting(); }
  catch { pad.beforeClose(); }
  if (closing.has(pad) && pads.get(key) === pad) {
    pad.clearHistory();
    pads.delete(key);
  }
}
export function flushProjectPads(project: string) {
  return Promise.all([...pads.values()].filter(pad => pad.project === project).map(pad => pad.finishWriting()));
}
export function closeProjectPads(project: string) {
  for (const pad of pads.values()) if (pad.project === project) void closePad(project, pad.pin);
}
addEventListener('pagehide', () => {
  for (const pad of pads.values()) pad.beforeClose();
});
