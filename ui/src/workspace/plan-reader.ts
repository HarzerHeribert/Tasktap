// “Plan and page”: render complete revisions from the file service. The visible project
// and its tab mark share one outstanding read even when the person switches panes.
import type { BoardItem, DraftProject, FolderStart, PlanEdit, PlanElement, PlanPage, PointAction, SeenWrite, WriteReceipt } from '../../../core/proto/protocol.ts';
import type { Arrival } from '../signs/index.tsx';
import { checkPictures } from './picture-marks.ts';
import { type Args, type Name, type Result, CallError } from '../client.ts';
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
   *  calls this. The sign leaves this window at once; a core without the seen store (`not_built`) forgets nothing. */
  see(writes: SeenWrite[]) {
    if (!writes.length || !this.page) return;
    for (const w of writes) this.acknowledged.add(w.record + '\n' + w.at);
    this.page = { ...this.page, unseen: this.page.unseen?.filter((w) => !this.acknowledged.has(w.record + '\n' + w.at)) };
    redraw();
    if (serves('plan.seen'))
      void call('plan.seen', { project_id: this.project, writes }).catch((e) => {
        if (!notBuilt(e)) console.warn('The seen marks could not be saved.', e);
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
        const items = [...first.items], board = [...first.board ?? []], challenges = [...first.challenges ?? []], unseen = [...first.unseen ?? []];
        while (first.next) {
          const more = await call('plan.read', { project_id: this.project, cursor: first.next });
          if (this.generation !== generation) return;
          if (first.rev !== more.rev || more.project_id !== this.project) throw new CallError('conflict', 'The plan changed during the read.');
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
        this.page = { ...first, items, board, challenges, unseen: unseen.filter(w => !this.acknowledged.has(w.record + '\n' + w.at)) };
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


type PlanWrite = 'plan.restore' | 'plan.board_edit' | 'plan.change' | 'plan.agree' | 'plan.write' | 'plan.take_back' | 'plan.mark';
export function changePlan<N extends PlanWrite>(name: N, args: Args<N>): Promise<Result<N>> {
  const reader = args.project_id && readers.get(args.project_id);
  return reader ? reader.ownWrite(name, args) : call(name, args);
}

// “Realignment” contract (docs/build/z0.md). The window writes through the written-plan calls. Stand-in until
// package A is joined: a core that does not offer a call, or offers it and still answers `not_built`, gets the old
// device call with the same effect. The join deletes `legacy` and every branch that uses it.
const notBuilt = (e: unknown) => e instanceof CallError && e.code === 'not_built';
async function contract<T>(name: Name, now: () => Promise<T>, legacy: () => Promise<T>): Promise<T> {
  if (!serves(name)) return legacy();
  try { return await now(); }
  catch (e) { if (notBuilt(e)) return legacy(); throw e; }
}
/** “What an agent writes holds at once” works the same for the person: one write that holds, with a receipt whose
 *  record names the write for take-back. An empty record means the core kept no inverse for it. */
export function writePlan(project: string, edit: PlanEdit, rev?: number): Promise<WriteReceipt> {
  return contract('plan.write',
    () => changePlan('plan.write', { project_id: project, if_rev: rev, edit }),
    async () => ({ rev: (await changePlan('plan.change', { project_id: project, if_rev: rev ?? null, edit })).rev, at: editKey(edit), record: '' }));
}
/** Decision 2: take back one recorded write. `inverse` is what the window knew before an edit of its own; the stand-in
 *  needs it because the old core kept no inverse. */
export function takeBack(project: string, record: string, rev: number, inverse?: PlanEdit): Promise<WriteReceipt> {
  const old = async () => {
    if (!inverse) throw new CallError('invalid', 'This record has no write to take back.');
    return { rev: (await changePlan('plan.change', { project_id: project, if_rev: rev, edit: inverse })).rev, at: editKey(inverse), record: '' };
  };
  return record ? contract('plan.take_back', () => changePlan('plan.take_back', { project_id: project, record }), old) : old();
}
/** Decision 3: the optional agreed mark, set or cleared by the person's free choice. Nothing reads it as a condition. */
export function markAgreed(project: string, at: string, agreed: boolean, rev: number) {
  return contract('plan.mark', () => changePlan('plan.mark', { project_id: project, at, agreed, if_rev: rev }), async () => {
    if (!agreed) throw new CallError('not_built', 'plan.mark is not built yet.');
    return changePlan('plan.agree', { project_id: project, at, if_rev: rev });
  });
}
/** Decision 5: the person may start a challenge or step in on any point; agents do the same through the command. */
export function changeChallenge(project: string, action: PointAction) {
  return contract('challenge.change', () => call('challenge.change', { project_id: project, action }), async () => {
    if (action.do === 'revise')
      return call('challenge.revise', { project_id: project, part: partOfPoint(project, action.point), point: action.point, expected: action.expected, resolution: action.resolution }).then(() => ({}));
    if (action.do === 'start') return call('challenge.act', { project_id: project, part: action.part, action: { do: 'start' } });
    return call('challenge.act', { project_id: project, part: partOfPoint(project, action.point), action });
  });
}
const partOfPoint = (project: string, point: string) => readers.get(project)?.page?.challenges?.find((p) => p.id === point)?.part ?? '';
/** Decision 7: Build is a tool anyone may use. */
export function launchPackage(project: string, key: string, attempt: string) {
  return contract('package.launch', () => call('package.launch', { project_id: project, package: key, attempt }),
    () => call('package.build', { project_id: project, package: key, attempt }));
}
/** Undo one reported turn by its stable index. */
export function revertTurn(result: string, index: number, turn: import('../../../core/proto/protocol.ts').ResultTurn) {
  return contract('package.revert_turn', () => call('package.revert_turn', { result, index }), () => call('package.undo', { result, turn }));
}
/** The helper's first draft holds at once with the Helper mark. The stand-in writes it as the old core's draft. */
export function writeDraft(project: string, rev: number, draft: DraftProject) {
  return contract('plan.write_draft', () => call('plan.write_draft', { project_id: project, if_rev: rev, draft }),
    () => call('plan.draft', { project_id: project, if_rev: rev, draft }));
}
/** Row 1.18: the helper's revision of an element after code changed outside Tasktap holds at once. */
export function writeReview(project: string, at: string, rev: number) {
  return contract('registry.write_review', () => call('registry.write_review', { project_id: project, at, if_rev: rev }),
    async () => (await call('registry.reconcile', { project_id: project, at, if_rev: rev })) ? { rev } : null);
}
