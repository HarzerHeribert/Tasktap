// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { BoardItem, FolderStart, PlanEdit, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import type { Arrival } from '../signs/index.tsx';
import { checkPictures } from './picture-marks.ts';
import { type Args, type Result, CallError } from '../client.ts';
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
  errorDetails?: string;
  unread = false;
  facts?: FolderStart;
  drafting = false;
  draftError = '';
  agentRequest = '';
  planTerminalPending = false;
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
  changing = new Map<string, Arrival>();
  // “Signs”: an acknowledged change from this window does not light up as an
  // arrival. A watch may answer before the write that woke it returns.
  private localRevisions = new Map<number, number>();
  private localWrites = new Set<Promise<unknown>>();
  async ownWrite<N extends PlanWrite>(name: N, args: Args<N>): Promise<Result<N>> {
    const pending = call(name, args).then(result => {
      if (args.if_rev != null && typeof result === 'object' && this.readers) {
        this.localRevisions.set(args.if_rev, result.rev);
      }
      return result;
    });
    this.localWrites.add(pending);
    try { return await pending; }
    finally { this.localWrites.delete(pending); }
  }
  private readers = 0;
  private waiting = false;
  private generation = 0;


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
        this.localRevisions.clear();
      }
    };
  }
  async editBoard(put: BoardItem[], remove: string[], rev: number, plan: PlanEdit[] = [], restore_order?: string[], action?: import('../../../core/proto/protocol.ts').BoardAction) {
    const result = await this.ownWrite('plan.board_edit',{project_id:this.project,if_rev:rev,put,remove,action,...(plan.length ? {plan,restore_order} : {})});
    // The reply can precede the watched page. A second keystroke or pen stroke
    // may build on our own acknowledged write, while foreign revisions win.
    if(this.page?.rev===rev) {
      const items=new Map(this.page.board?.map(i=>[i.key,i]));
      for(const key of remove)items.delete(key);
      for(const item of put)items.set(item.key,item);
      const changed = new Set(plan.map(editKey));
      for (const edit of plan) if (edit.kind === 'remove') items.delete(edit.at);
      const entries = this.page.items.filter(i => !changed.has(i.element.key));
      for (const edit of plan) if (edit.kind === 'write') entries.push({element:edit.element,agreement:'unagreed'});
      if (restore_order) {
        const ranks = new Map(restore_order.map((key, index) => [key, index]));
        entries.sort((a,b) => (ranks.get(a.element.key) ?? Infinity) - (ranks.get(b.element.key) ?? Infinity));
      }
      this.page={...this.page,rev:result.rev,items:entries,board:[...items.values()]};
      redraw();
    }
    return result;
  }
  async read() {
    if (this.waiting || !this.readers) return;
    const generation = ++this.generation;
    this.waiting = true;
    this.error = '';
    this.errorDetails = undefined;
    try {
      while (this.readers) {
        const since = this.page?.rev;
        let first = await call('plan.read', { project_id: this.project, since, since_record: this.page?.record_version ?? '' });
        if (this.generation !== generation) return;
        if (!first || first.project_id !== this.project) throw new Error('The project plan could not be read.');
        const items = [...first.items], proposals = [...first.proposals], board = [...first.board ?? []], challenges = [...first.challenges ?? []];
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
          if (this.generation !== generation) return;
          if (first.rev !== more.rev || more.project_id !== this.project) throw new CallError('conflict', 'The plan changed during the read.');
          items.push(...more.items);
          proposals.push(...more.proposals);
          board.push(...more.board ?? []);
          challenges.push(...more.challenges ?? []);
          first = more;
        }
        if (this.page) {
          await Promise.allSettled([...this.localWrites]);
          if (this.generation !== generation) return;
          let own = this.page.rev;
          while (this.localRevisions.has(own)) {
            const next = this.localRevisions.get(own)!;
            this.localRevisions.delete(own);
            own = next;
            if (own === first.rev) break;
          }
          const fromHere = own === first.rev;
          const previous = new Map(this.page.items.map(i => [i.element.key, JSON.stringify(i)]));
          const old = new Map(this.page.proposals.map(p => [p.id, JSON.stringify(p)]));
          const present = new Set([...items.map(i => i.element.key), ...proposals.map(p => editKey(p.edit))]);
          for (const key of this.changing.keys()) if (!present.has(key)) this.changing.delete(key);
          const newIds = new Set(proposals.map(p => p.id));
          let outside = !fromHere && (
            this.page.items.some(i => !present.has(i.element.key)) ||
            this.page.proposals.some(p => !newIds.has(p.id)) ||
            JSON.stringify(this.page.board ?? []) !== JSON.stringify(board)
          );
          const affected = (key: string, local: boolean) => {
            if (local) this.changing.delete(key);
            else {
              this.changing.set(key, {revision:first.rev, seen:false});
              outside = true;
            }
          };
          for (const i of items) if (previous.get(i.element.key) !== JSON.stringify(i)) affected(i.element.key, fromHere);
          for (const p of proposals) if (old.get(p.id) !== JSON.stringify(p)) affected(editKey(p.edit), fromHere || p.author.kind === 'person');
          if (outside) this.unread = true;
        }
        this.page = { ...first, items, proposals, board, challenges };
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
        this.errorDetails = e instanceof CallError ? e.details : undefined;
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


type PlanWrite = 'plan.restore' | 'plan.board_edit' | 'plan.change' | 'plan.propose' | 'plan.amend' | 'plan.take' | 'plan.leave' | 'plan.agree' | 'plan.take_draft';
export function changePlan<N extends PlanWrite>(name: N, args: Args<N>): Promise<Result<N>> {
  const reader = args.project_id && readers.get(args.project_id);
  return reader ? reader.ownWrite(name, args) : call(name, args);
}
