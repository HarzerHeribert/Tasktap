// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { BoardItem, FolderStart, PlanEdit, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { checkPictures } from './picture-marks.ts';
import { CallError } from '../client.ts';
import { call, redraw, serves } from '../page.ts';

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
  boardPoint?: string;
  error = '';
  unread = false;
  facts?: FolderStart;
  drafting = false;
  draftError = '';
  agentRequest = '';
  draftTerminalPending = false;
  // The principal workspace reads a restored folder on its first visit. A
  // detached tab reads the same draft without starting another model call.
  private opened = !new URLSearchParams(location.search).has('project');
  private inspecting = false;

  folderOpened() {
    this.opened = true;
    this.facts = undefined;
    if (this.page) void this.offerDraft(this.page);
  }
  private async offerDraft(page: PlanPage) {
    if (this.inspecting || this.facts || page.items.length || !serves('plan.start')) return;
    this.inspecting = true;
    try {
      this.facts = await call('plan.start', { id: this.project });
      if (!this.facts || !this.opened || page.proposals.length || !(this.facts.sources || this.facts.readme)) return;
      this.opened = false;
      this.drafting = true;
      redraw();
      const draft = await call('helper.draft', { id: this.project });
      if (draft) await call('plan.draft', { project_id: this.project, if_rev: page.rev, draft });
    } catch (e) {
      if (!(e instanceof CallError && e.code === 'conflict'))
        this.draftError = 'Could not draft the project. ' + (e instanceof Error ? e.message : String(e));
    } finally {
      this.inspecting = false;
      this.drafting = false;
      redraw();
    }
  }
  changing = new Set<string>();
  private readers = 0;
  private waiting = false;
  private generation = 0;
  private timer?: number;

  readonly project: string;
  constructor(project: string) {
    this.project = project;
    this.agentRequest = localStorage.getItem('tasktap.draft-request.' + project) ?? '';
  }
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
  async editBoard(put: BoardItem[], remove: string[], rev: number) {
    const result = await call('plan.board_edit',{project_id:this.project,if_rev:rev,put,remove});
    // The reply can precede the watched page. A second keystroke or pen stroke
    // may build on our own acknowledged write, while foreign revisions win.
    if(this.page?.rev===rev) {
      const items=new Map(this.page.board?.map(i=>[i.key,i]));
      for(const key of remove)items.delete(key);
      for(const item of put)items.set(item.key,item);
      this.page={...this.page,rev:result.rev,board:[...items.values()]};
      redraw();
    }
    return result;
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
        const items = [...first.items], proposals = [...first.proposals], board = [...first.board ?? []];
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
          if (this.generation !== generation) return;
          if (first.rev !== more.rev || more.project_id !== this.project) throw new CallError('conflict', 'The plan changed during the read.');
          items.push(...more.items);
          proposals.push(...more.proposals);
          board.push(...more.board ?? []);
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
        this.page = { ...first, items, proposals, board };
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
