// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { PlanEdit, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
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
  error = '';
  unread = false;
  changing = new Set<string>();
  private readers = 0;
  private waiting = false;
  private timer?: number;

  readonly project: string;
  constructor(project: string) { this.project = project; }
  listen() {
    this.readers++;
    void this.read();
    return () => { this.readers--; };
  }
  async read() {
    if (this.waiting || !this.readers) return;
    this.waiting = true;
    this.error = '';
    try {
      while (this.readers) {
        const since = this.page?.rev;
        let first = await call('plan.read', { project_id: this.project, since });
        if (!first || first.project_id !== this.project) throw new Error('The project plan could not be read.');
        const items = [...first.items], proposals = [...first.proposals];
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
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
        redraw();
      }
    } catch (e) {
      if (e instanceof CallError && e.code === 'conflict') {
        this.page = undefined;
        window.setTimeout(() => void this.read(), 0);
      } else {
        this.error = e instanceof Error ? e.message : String(e);
      }
      redraw();
    } finally {
      this.waiting = false;
    }
  }
}
const readers = new Map<string, PlanReader>();
export function planFor(project: string) {
  let reader = readers.get(project);
  if (!reader) readers.set(project, reader = new PlanReader(project));
  return reader;
}
