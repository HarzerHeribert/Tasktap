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
  private writeSeq = 0;
  private lastLocalRev?: number;
  private readSeq = 0;
  private readWaiters = new Set<() => void>();
  private readingSince?: number;
  private notifyRead() {
    for (const wake of [...this.readWaiters]) wake();
  }
  private nextRead(afterSeq: number): Promise<void> {
    if (this.readSeq > afterSeq || !this.readers || !this.waiting) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => {
        if (this.readSeq > afterSeq || !this.readers || !this.waiting) {
          this.readWaiters.delete(done);
          resolve();
        }
      };
      this.readWaiters.add(done);
    });
  }
  async ownWrite<N extends PlanWrite>(name: N, args: Args<N>, apply?: (result: Result<N>) => void): Promise<Result<N>> {
    // A take-back or board history reversal names no revision; the write starts from the page on screen.
    const base = 'if_rev' in args && args.if_rev != null ? args.if_rev : this.page?.rev;
    const pending = call(name, args).then(result => {
      if (result && typeof result === 'object') {
        if (this.readers && typeof result.rev === 'number') {
          this.writeSeq++;
          this.lastLocalRev = result.rev;
          if (base != null) this.localRevisions.set(base, result.rev);
        }
        apply?.(result);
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
        this.readingSince = undefined;
        this.localRevisions.clear();
        this.lastLocalRev = undefined;
        this.notifyRead();
      }
    };
  }
  async editBoard(put: BoardItem[], remove: string[], rev: number, plan: PlanEdit[] = [], restore_order?: string[], action?: import('../../../core/proto/protocol.ts').BoardAction) {
    const result = await this.ownWrite(
      'plan.board_write',
      {project_id:this.project,if_rev:rev,put,remove,action,...(plan.length ? {plan,restore_order} : {})},
      (written) => {
        // The reply can precede the watched page. A second keystroke or pen stroke
        // may build on our own acknowledged write, while foreign revisions win.
        if (this.page?.rev === rev) {
          const items = new Map(this.page.board?.map(i => [i.key, i]));
          for (const key of remove) items.delete(key);
          for (const item of put) items.set(item.key, item);
          const changed = new Set(plan.map(editKey));
          for (const edit of plan) if (edit.kind === 'remove') items.delete(edit.at);
          const entries = this.page.items.filter(i => !changed.has(i.element.key));
          for (const edit of plan) if (edit.kind === 'write') entries.push({element:edit.element,agreement:'unagreed'});
          if (restore_order) {
            const ranks = new Map(restore_order.map((key, index) => [key, index]));
            entries.sort((a,b) => (ranks.get(a.element.key) ?? Infinity) - (ranks.get(b.element.key) ?? Infinity));
          }
          this.page = {...this.page,rev:written.rev,items:entries,board:[...items.values()]};
          redraw();
        }
      },
    );
    return {...result, action_id: result.action_id ?? null};
  }
  async reverseBoard(action_id: string, direction: 'undo' | 'redo') {
    const beforeRead = this.readSeq;
    const result = await this.ownWrite('plan.board_history', { project_id: this.project, action_id, direction });
    // The watch can answer after the reversal reply, or stay parked when an A -> B -> A cycle returns to
    // the revision the standing watch asked for. Wait for the reversed snapshot so a queued edit builds
    // on it instead of the stale page before undo/redo.
    if (typeof result?.rev === 'number' && this.readers && this.readSeq === beforeRead) {
      if (this.readingSince === result.rev || !this.waiting) await this.read(true);
      else await this.nextRead(beforeRead);
    }
    return { ...result, action_id: result.action_id ?? null };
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
      let forceFresh = fresh;
      while (this.readers) {
        const since = forceFresh ? undefined : this.page?.rev;
        const since_record = forceFresh ? '' : this.page?.record_version ?? '';
        const readWriteSeq = this.writeSeq;
        forceFresh = false;
        this.readingSince = since;
        let first = await call('plan.read', { project_id: this.project, since, since_record });
        if (this.generation !== generation) return;
        this.readingSince = undefined;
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
        while (this.localWrites.size) {
          await Promise.allSettled([...this.localWrites]);
          if (this.generation !== generation) return;
        }
        // A read that started before a local write landed can carry an older revision (or a
        // pre-write snapshot). Do not replace the newer page with it; confirm the latest revision
        // directly instead.
        if (this.writeSeq !== readWriteSeq && this.lastLocalRev !== undefined && first.rev !== this.lastLocalRev) {
          forceFresh = true;
          continue;
        }
        if (this.page) {
          let fromHere = first.rev === this.page.rev || first.rev === this.lastLocalRev;
          if (!fromHere) {
            let own = this.page.rev;
            while (this.localRevisions.has(own)) {
              const next = this.localRevisions.get(own)!;
              this.localRevisions.delete(own);
              own = next;
              if (own === first.rev) { fromHere = true; break; }
            }
          }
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
        if (!this.localWrites.size) {
          this.localRevisions.clear();
          this.lastLocalRev = undefined;
        }
        const initial = !this.page;
        // “Realignment”, decision 1: the window shows the core's unseen writes. A pair this device acknowledged
        // a moment ago stays acknowledged even when a read that started earlier still lists it.
        this.page = { ...first, items, board, challenges, activity, unseen: unseen.filter(w => !this.acknowledged.has(w.record + '\n' + w.at)) };
        this.readSeq++;
        this.notifyRead();
        checkPictures(this.page, initial || fresh);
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
        this.readingSince = undefined;
        this.notifyRead();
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


type PlanWrite = 'plan.restore' | 'plan.board_write' | 'plan.board_history' | 'plan.write' | 'plan.take_back' | 'plan.mark';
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
