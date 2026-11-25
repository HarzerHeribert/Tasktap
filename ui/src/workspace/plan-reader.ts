// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { PlanEdit, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { checkPictures } from './picture-marks.ts';
import { CallError } from '../client.ts';
import { call, redraw } from '../page.ts';

export const editKey = (edit: PlanEdit) => edit.kind === 'write' ? edit.element.key : edit.at;
export const write = (element: PlanElement): PlanEdit => ({ kind: 'write', element, after: null });

export function newKey(elements: PlanElement[], prefix: string, name: string) {
  const slug = name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';
  const base = prefix + '/' + slug;
  let key = base;
  for (let n = 2; elements.some((e) => e.key === key); n++) key = base + '-' + n;
  return key;
}

export class PlanReader {
  page?: PlanPage;
  review?: string;
  error = '';
  unread = false;
  private opened = false;

  // “The helper”: one draft request for the folder-opening event. A later read,
  // a tab switch or a second window must not independently ask for another.
  folderOpened() {
    this.opened = true;
    if (this.page) void this.offerDraft(this.page);
  }
  private async offerDraft(page: PlanPage) {
    if (!this.opened) return;
    this.opened = false;
    if (page.items.length || page.proposals.length) return;
    try {
      const draft = await call('helper.draft', { id: this.project });
      if (draft) await call('plan.draft', { project_id: this.project, if_rev: page.rev, draft });
    } catch (e) {
      // A person may have started the plan while the helper read the folder.
      if (e instanceof CallError && (e.code === 'conflict' || e.code === 'unknown')) return;
      this.error = e instanceof Error ? e.message : String(e);
      redraw();
    }
  }
  changing = new Set<string>();
  private readers = 0;
  private waiting = false;
  private generation = 0;
  private timer?: number;

  readonly project: string;
  constructor(project: string) { this.project = project; }
  listen() {
    this.readers++;
    void this.read();
    return () => {
      if (--this.readers === 0) {
        // A new project's read supersedes the old wait on this connection.
        // A late page from the previous project must never start another read.
        this.generation++;
        this.waiting = false;
      }
    };
  }
  async read() {
    if (this.waiting || !this.readers) return;
    const generation = ++this.generation;
    this.waiting = true;
    this.error = '';
    try {
      while (this.readers) {
        const since = this.page?.rev;
        let first = await call('plan.read', { project_id: this.project, since });
        if (this.generation !== generation) return;
        if (!first || first.project_id !== this.project) throw new Error('The project plan could not be read.');
        const items = [...first.items], proposals = [...first.proposals];
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
          if (this.generation !== generation) return;
          if (first.rev !== more.rev || more.project_id !== this.project) throw new CallError('conflict', 'The plan changed during the read.');
          items.push(...more.items);
          proposals.push(...more.proposals);
          first = more;
        }
        if (this.page) {
          const previous = new Map(this.page.items.map((i) => [i.element.key, JSON.stringify(i)]));
          this.changing = new Set(items.filter((i) => previous.get(i.element.key) !== JSON.stringify(i)).map((i) => i.element.key));
          const old = new Map(this.page.proposals.map((p) => [p.id, JSON.stringify(p)]));
          for (const p of proposals) if (old.get(p.id) !== JSON.stringify(p)) this.changing.add(editKey(p.edit));
          this.unread = true;
          clearTimeout(this.timer);
          this.timer = window.setTimeout(() => { this.changing.clear(); redraw(); }, 800);
        }
        this.page = { ...first, items, proposals };
        checkPictures(this.page, since === undefined);
        void this.offerDraft(this.page);
        redraw();
      }
    } catch (e) {
      if (this.generation !== generation) return;
      if (e instanceof CallError && e.code === 'conflict') {
        this.page = undefined;
        window.setTimeout(() => void this.read(), 0);
      } else if (!(e instanceof CallError && e.code === 'gone' && !this.readers)) {
        this.error = e instanceof Error ? e.message : String(e);
      }
      redraw();
    } finally {
      if (this.generation === generation) this.waiting = false;
    }
  }
}
const readers = new Map<string, PlanReader>();
export function planFor(project: string) {
  let reader = readers.get(project);
  if (!reader) readers.set(project, reader = new PlanReader(project));
  return reader;
}
