import type { BoardHistory } from './connection-edit.ts';
// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { BoardItem, DraftProject, FolderStart, PlanEdit, PlanElement, PlanPage, PointAction, SeenWrite, WriteReceipt } from '../../../core/proto/protocol.ts';
import type { Arrival } from '../signs/index.tsx';
import { checkPictures } from './picture-marks.ts';
import { type Args, type Result, CallError } from '../client.ts';
import { call, redraw, serves } from '../page.ts';

// “Same page”: the one scope-aware selector of the board's items. It lives in a module of its own so that the
// window's pure modules and their tests can read it without a page.
export { boardOf } from './board-scope.ts';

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
  readonly boardHistories = new Map<string, BoardHistory>();
  private place?: string;
  get review() { return this.place; }
  set review(next: string | undefined) {
    if (this.place && next !== this.place) this.boardHistories.delete(this.place);
    this.place = next;
  }
  boardPoint?: string;
  error = '';
  errorDetails?: string;
  unread = false;
  facts?: FolderStart;
  drafting = false;
  draftError = '';
  agentRequest = '';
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
      if (!this.facts || !this.opened || !(this.facts.sources || this.facts.readme)) return;
      this.opened = false;
      this.drafting = true;
      redraw();
      const draft = await call('helper.draft', { id: this.project });
      if (draft) await writeDraft(this.project, page.rev, draft);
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
  /** Writes this device acknowledged with `plan.seen`, so a late page cannot bring their sign back. */
  private acknowledged = new Set<string>();
  /** “Realignment”, decision 1: what the core still counts as unseen on this device for one entry or pin. */
  newWrites(key: string): SeenWrite[] {
    return this.page?.unseen?.filter((w) => w.at === key) ?? [];
  }
  /** Decision 1: the person selected these cards or opened their part. Their arrival marks of this window end too.
   *  Returns the writes that were new, so the place can still offer to take them back. */
  acknowledge(keys: string[]): SeenWrite[] {
    const writes = keys.flatMap((k) => this.newWrites(k));
    let lit = false;
    for (const k of keys) lit = this.changing.delete(k) || lit;
    this.see(writes);
    if (lit && !writes.length) redraw();
    return writes;
  }
  /** Decision 1: the person selected a card or opened a part. Send exactly the displayed pairs; a board repaint never
   *  calls this. The sign leaves this window at once. */
  see(writes: SeenWrite[]) {
    if (!writes.length || !this.page) return;
    for (const w of writes) this.acknowledged.add(w.record + '\n' + w.at);
    this.page = { ...this.page, unseen: this.page.unseen?.filter((w) => !this.acknowledged.has(w.record + '\n' + w.at)) };
    redraw();
    void call('plan.seen', { project_id: this.project, writes }).catch(e => {
      for (const w of writes) this.acknowledged.delete(w.record + '\n' + w.at);
      if (this.page) this.page = { ...this.page, unseen: [...this.page.unseen ?? [], ...writes] };
      console.warn('The seen marks could not be saved.', e);
      redraw();
    });
  }
  // “Signs”: an acknowledged change from this window does not light up as an
  // arrival. A watch may answer before the write that woke it returns.
  private localRevisions = new Map<number, number>();
  private localWrites = new Set<Promise<unknown>>();
  async ownWrite<N extends PlanWrite>(name: N, args: Args<N>): Promise<Result<N>> {
    // A take-back names no revision; the write starts from the page on screen.
    const base = 'if_rev' in args && args.if_rev != null ? args.if_rev : this.page?.rev;
    const pending = call(name, args).then(result => {
      if (base != null && result && typeof result === 'object' && this.readers) {
        this.localRevisions.set(base, result.rev);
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
    this.agentRequest = localStorage.getItem('align52.draft-request.' + project) ?? '';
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
    const result = await this.ownWrite('plan.board_write',{project_id:this.project,if_rev:rev,put,remove,action,...(plan.length ? {plan,restore_order} : {})});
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
    return {...result, action_id: result.action_id ?? null};
  }
  // One plan.read can wait on a connection. A conflict refresh replaces that wait, reads
  // all pages, and then resumes watching from the snapshot it returned.
  async read(fresh = false): Promise<PlanPage | undefined> {
    if ((!fresh && this.waiting) || !this.readers) return;
    const generation = ++this.generation;
    this.waiting = true;
    this.error = '';
    this.errorDetails = undefined;
    try {
      while (this.readers) {
        const since = fresh ? undefined : this.page?.rev;
        let first = await call('plan.read', { project_id: this.project, since, since_record: this.page?.record_version ?? '' });
        if (this.generation !== generation) return;
        if (!first || first.project_id !== this.project) throw new Error('The project plan could not be read.');
        const items = [...first.items], board = [...first.board ?? []], challenges = [...first.challenges ?? []], unseen = [...first.unseen ?? []];
        const activity = first.activity ?? { unread: {}, unplaced: {}, different: [] };
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
          if (this.generation !== generation) return;
          if (first.rev !== more.rev || more.project_id !== this.project) throw new CallError('conflict', 'The plan changed during the read.');
          if (first.record_version !== more.record_version) throw new CallError('conflict', 'The plan changed during the read.');
          if (more.activity) {
            for (const field of ['unread', 'unplaced'] as const) {
              for (const [key, agents] of Object.entries(more.activity[field])) {
                (activity[field][key] ??= []).push(...agents!);
              }
            }
            activity.different.push(...more.activity.different);
          }
          items.push(...more.items);
          unseen.push(...more.unseen ?? []);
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
          const present = new Set(items.map(i => i.element.key));
          for (const key of this.changing.keys()) if (!present.has(key)) this.changing.delete(key);
          let outside = !fromHere && (
            this.page.items.some(i => !present.has(i.element.key)) ||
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
          if (outside) this.unread = true;
        }
        // “Realignment”, decision 1: the window shows the core's unseen writes. A pair this device acknowledged
        // a moment ago stays acknowledged even when a read that started earlier still lists it.
        this.page = { ...first, items, board, challenges, activity, unseen: unseen.filter(w => !this.acknowledged.has(w.record + '\n' + w.at)) };
        checkPictures(this.page, since === undefined);
        void this.offerDraft(this.page);
        redraw();
        if (fresh) return this.page;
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
      if (fresh) throw e;
    } finally {
      if (this.generation === generation) {
        this.waiting = false;
        if (fresh) void this.read();
      }
    }
  }
}
const readers = new Map<string, PlanReader>();
export function planFor(project: string) {
  let reader = readers.get(project);
  if (!reader) readers.set(project, reader = new PlanReader(project));
  return reader;
}


type PlanWrite = 'plan.restore' | 'plan.board_write' | 'plan.write' | 'plan.take_back' | 'plan.mark';
export function changePlan<N extends PlanWrite>(name: N, args: Args<N>): Promise<Result<N>> {
  const reader = args.project_id && readers.get(args.project_id);
  return reader ? reader.ownWrite(name, args) : call(name, args);
}

// “Terminals first”. Each change uses the same recorded write as the terminal command.
export function writePlan(project: string, edit: PlanEdit, rev?: number): Promise<WriteReceipt> {
  return changePlan('plan.write', { project_id: project, if_rev: rev, edit });
}
export function takeBack(project: string, record: string) {
  return changePlan('plan.take_back', { project_id: project, record });
}
export function changeChallenge(project: string, action: PointAction) {
  return call('challenge.change', { project_id: project, action });
}
export function launchPackage(project: string, key: string, attempt: string) {
  return call('package.launch', { project_id: project, package: key, attempt });
}
export function revertTurn(result: string, index: number) {
  return call('package.revert_turn', { result, index });
}
export function writeDraft(project: string, rev: number, draft: DraftProject) {
  return call('plan.write_draft', { project_id: project, if_rev: rev, draft });
}
export function writeReview(project: string, at: string, rev: number) {
  return call('registry.write_review', { project_id: project, at, if_rev: rev });
}
