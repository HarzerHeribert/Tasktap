import { Arrived, Failed, Loading } from '../signs/index.tsx';
// “Powers over the plan”: only the person's actions write. A revision arriving
// from a file or another window redraws in place and never requests focus.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ElementBody, PlanEdit, PlanElement, PlanPage, PlanProposal, ProjectRecord } from '../../../core/proto/protocol.ts';
import { agentName, records, redraw } from '../page.ts';
import { planBody, type PlanTool } from './plan-tools.ts';
import { Capture } from '../capture.tsx';
import { ProjectRecordView } from './project-record.tsx';
import { ui, open, openPad, focusSession } from './model.ts';
import { selectBoard } from './board-selection.ts';
import { ChallengeCount } from '../signs/index.tsx';
import { StageLine } from '../drawings/index.tsx';
import { rememberVisionLine, VisionLines } from './vision.tsx';
import { BuildTable } from './build-table.tsx';
import './vision-build.css';
import { PartList } from './part-list.tsx';
import { useStages } from './stage-data.ts';
import { ProjectBoard } from './board.tsx';
import { Look } from './look.tsx';
import { Glyph } from '../ui.tsx';
import { Ask } from '../question.tsx';
import { PackageLines, Packages } from './packages.tsx';
import { Pictures } from './picture.tsx';
import { parentOf } from './part-face.tsx';
import { FolderEvidence, ProjectStart } from './project-start.tsx';
import { Part } from './part.tsx';
import { changePlan, editKey, newKey, planFor, write } from './plan-reader.ts';
import { offer } from './board-keys.tsx';
import { spell } from '../keys.ts';
import { RegistryRows, ownedBy, useRegistry } from './registry.tsx';
import './project.css';

type Power = 'Change' | 'Point' | 'Decide' | 'Try';
type Editor = { compared?: boolean; field?: string; then?: PlanTool; proposal?: string; power: Power; original: PlanElement; fresh: boolean; rev: number; name: string; text: string };
type Undo = { inverse: PlanEdit; rev: number };
const undoByProject = new Map<string, Undo>();
/** The key that puts the caret into the project pane's Composer. */
export const COMPOSER_KEY = '/';
const names: Record<ElementBody['kind'], string> = { purpose: 'purpose', vision: 'vision line', part: 'part', question: 'question', decision: 'decision', step: 'step', state: 'state', look: 'look', package: 'package' };
function prefix(body: ElementBody) {
  switch (body.kind) {
    case 'step': return 'flow/' + body.part.replace(/^part\//, '');
    case 'state': return 'states/' + body.part.replace(/^part\//, '');
    case 'question': return 'open';
    case 'decision': return 'decided';
    default: return body.kind;
  }
}
const keyFor = (page: PlanPage, body: ElementBody, name: string) => body.kind === 'purpose' ? 'purpose' :
  newKey([...page.items.map((i) => i.element), ...page.proposals.flatMap((p) => p.edit.kind === 'write' ? [p.edit.element] : [])], prefix(body), name);

function Group({ name, count, children, action }: { name: string; count?: number; children: ComponentChildren; action?: ComponentChildren }) {
  return <section class="plan-group" aria-label={name}><header><h2>{name}</h2>{!!count && <span>{count}</span>}{action}</header>{children}</section>;
}

export function ProjectPage({ project }: { project: string }) {
  const reader = planFor(project);
  const page = reader.page;
  const stages = useStages(page ? project : '', page?.rev);
  const [list, showList] = useState(false);
  const registry = useRegistry(project, !!page);
  const [historical, setHistorical] = useState<ProjectRecord>();
  const [challenge, setChallenge] = useState('');
  const [selected, select] = useState('');
  const [editor, edit] = useState<Editor | null>(null);
  const [busy, setBusy] = useState('');
  const [editingVision, setEditingVision] = useState(false);
  const locked = useRef(false);
  const scroller=useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pointed = scroller.current?.querySelector('[data-pointed-entry]');
    if (pointed) pointed.scrollIntoView({block:'nearest'});
    else scroller.current?.scrollTo(0,0);
  }, [reader.review]);
  const destination = reader.boardPoint;
  useLayoutEffect(() => {
    if (destination) { showList(false); edit(null); }
  }, [destination]);
  const editorForm = useRef<HTMLFormElement>(null);
  const opener = useRef<{element: HTMLElement | null; key:string; field?:string} | undefined>(undefined);
  const startEditor = (form: Editor) => {
    opener.current = {element:document.activeElement as HTMLElement | null, key:form.original.key, field:form.field};
    edit(form);
  };
  useLayoutEffect(() => {
    if (editor) (editorForm.current?.querySelector<HTMLElement>('[data-first]') ?? editorForm.current?.querySelector<HTMLElement>('input, textarea'))?.focus();
    else if (opener.current) {
      const {element, key, field} = opener.current;
      opener.current = undefined;
      if (document.activeElement !== document.body) return;
      const row = scroller.current?.querySelector('[data-element="' + CSS.escape(key) + '"]');
      const target = element?.isConnected && element !== document.body ? element :
        (field && row?.querySelector<HTMLElement>('[aria-label="Edit ' + CSS.escape(field) + '"]')) ||
        row?.querySelector<HTMLElement>('.plan-line,.board-card,button') ||
        scroller.current?.querySelector<HTMLElement>('.path-up,.stage-line button');
      target?.focus({preventScroll:true});
    }
  }, [editor?.original.key, editor?.power, editor?.field]);
  const [error, say] = useState('');
  useEffect(() => reader.listen(), [reader]);
  // Section 4 of the owner's first try: one key puts the caret into the Composer from anywhere in the project pane
  // (board, list, part), as long as the keyboard is not in a field or a terminal. Its cap stands in the field at rest.
  useEffect(() => {
    const type = (e: KeyboardEvent) => {
      if (e.key !== COMPOSER_KEY || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.isComposing) return;
      const at = e.target as Element, pane = scroller.current?.parentElement;
      if (!pane || at.closest('input,textarea,select,[contenteditable=true],.xterm,[role=menu],[popover]:popover-open')) return;
      if (at !== document.body && !pane.contains(at)) return;
      if (at === document.body && !pane.getClientRects().length) return;
      const field = pane.querySelector<HTMLTextAreaElement>('.project-composer textarea');
      if (!field) return;
      e.preventDefault();
      field.focus();
    };
    window.addEventListener('keydown', type);
    return () => window.removeEventListener('keydown', type);
  }, []);
  useEffect(() => { reader.unread = false; }, [reader, page]);
  const run = async (key: string, action: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(key);
    say('');
    try { await action(); }
    catch (e) { say(e instanceof Error ? e.message : String(e)); }
    finally { locked.current = false; setBusy(''); }
  };
  const to = (place?: string) => {
    setChallenge('');
    setHistorical(undefined);
    reader.review = place;
    reader.boardPoint = undefined;
    select(''); edit(null); redraw();
  };
  const up = () => {
    if (historical) return setHistorical(undefined);
    if (editor) return edit(null);
    if (challenge) return setChallenge('');
    const item = page?.items.find(i => i.element.key === reader.review)?.element;
    if (item?.body.kind !== 'package') return to();
    const part = item.body.part;
    to(page?.items.some(i => i.element.key === part) ? part : 'build');
  };
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.key !== 'Escape' || ui.sheet || !(editor || reader.review)) return;
      const el = event.target as Element;
      if (el.closest('.xterm,[role=menu],.surface-menu,.terminal-find')) return;
      const pane = scroller.current?.closest('.pane');
      if (pane && !pane.contains(el) && !pane.classList.contains('focus')) return;
      if (!editor && el.matches('input,textarea,[contenteditable=true]')) return;
      event.preventDefault(); up();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  });
  const issue = error || reader.error;
  if (!page) return <div class="project-page"><article>{issue
    ? <><Failed>{issue} <button class="btn" onClick={() => void reader.read()}>Read plan again</button></Failed>
      {reader.errorDetails && <details><summary>Details</summary>{reader.errorDetails}</details>}</>
    : <Loading label="Reading project plan" />}</article></div>;
  const elements = page.items.map((i) => i.element);
  const get = (key: string) => elements.find((e) => e.key === key);
  const proposedPart = page.proposals.find((p) => p.edit.kind === 'write' && p.edit.element.key === reader.review);
  const pointed = reader.review && get(reader.review);
  const pointedPart = pointed && (pointed.body.kind === 'part' ? pointed.key : pointed.body.kind === 'package' ? pointed.body.part : '');
  const showLook = !destination && reader.review === 'look';
  const part = reader.boardPoint ? undefined : get(pointedPart || '') ?? (proposedPart?.edit.kind === 'write' ? proposedPart.edit.element : undefined);
  const begin = (power: Power, original: PlanElement, fresh = false, field?: string, then?: PlanTool, rev = page.rev) => {
    say('');
    select(original.key);
    startEditor({ power, original, fresh, field, then, rev, name: original.name, text: power === 'Point' || power === 'Decide' ? '' : original.text });
  };
  const add = (body: ElementBody, then?: PlanTool, rev = page.rev) =>
    begin('Change', {key:'', name:'', text:'', body, pictures:[]}, true, undefined, then, rev);
  const usePlanTool = (tool: PlanTool, at: string | null, rev = page.rev) => {
    to(at ?? undefined);
    setChallenge(tool === 'challenge' ? at ?? '' : '');
    if (tool !== 'challenge') add(planBody(tool, at), undefined, rev);
  };
  const remember = (key: string, rev: number, after?: PlanElement) => {
    if (rememberVisionLine(page,key,after,rev)) return;
    const original = get(key);
    const undo = { rev, inverse: original ? write(original) : { kind: 'remove', at: key } } as Undo;
    undoByProject.set(project, undo);
    // Section 1 of the owner's first try: Go back stands at the board's lower left for a moment after the change
    // (board-keys.tsx), and ⌘Z on the board takes it while it stands. A later change of the plan ends it.
    offer(project, 'Go back', () => {
      const now = planFor(project).page;
      if (!now || undoByProject.get(project) !== undo || undo.rev !== now.rev) return;
      return run(editKey(undo.inverse), async () => {
        await changePlan('plan.change', { project_id: project, if_rev: now.rev, edit: undo.inverse }); undoByProject.delete(project);
      });
    }, spell('⌘Z'));
  };
  const save = (form: Editor) => run(form.original.key || 'new', async () => {
    const { power, original } = form;
    let body = original.body;
    if (body.kind === 'package') {
      const p=body.package;
      const lines=(v:string[])=>v.map(s=>s.trim()).filter(Boolean);
      body={...body,package:{...p, not_handling:lines(p.not_handling),cleared_first:lines(p.cleared_first),pieces_to_reuse:lines(p.pieces_to_reuse),depends_on:lines(p.depends_on)}};
    }
    let name = form.name.trim();
    const text = form.text.trim();
    if (power === 'Point' || power === 'Decide') {
      body = power === 'Point' ? { kind: 'question', at: original.key, answers: [] } :
        { kind: 'decision', at: original.body.kind === 'question' ? original.body.at : original.key };
      name = text;
    }
    if (!text || !name) throw new Error(!text ? 'The sentence is empty.' : 'The name is empty.');
    const fresh = form.fresh || power === 'Point' || (power === 'Decide' && original.body.kind !== 'question');
    const key = fresh ? keyFor(page, body, name) : original.key;
    const element = { key, body, name, text, pictures: fresh ? [] : original.pictures };
    const args = { project_id: project, if_rev: form.rev, edit: write(element) };
    let rev = form.rev;
    if (form.proposal) await changePlan('plan.amend', { project_id: project, proposal: form.proposal, if_rev: form.rev, name, text });
    else if (power === 'Try') await changePlan('plan.propose', args);
    else {
      rev = (await changePlan('plan.change', args)).rev;
      remember(key, rev, element);
    }
    edit(null);
    select('');
    if (form.then) usePlanTool(form.then, key, rev);
  });
  const packageForm = editor?.original.body.kind === 'package' && (editor.power === 'Change' || editor.power === 'Try');
  const inline = packageForm && !editor.fresh && !editor.proposal && editor.original.body.kind === 'package' && (part?.key === editor.original.body.part || reader.review === editor.original.key);
  function editPackage(form: Editor) {
    const body = form.original.body;
    if (body.kind !== 'package') return null;
    const stale = form.rev !== page!.rev;
    return <form ref={editorForm} class="package-editor" aria-label="Edit package"
      onSubmit={e => { e.preventDefault(); if (!stale) void save(form); }}
      onKeyDown={e => {
        if (e.isComposing) return;
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); say(''); edit(null); }
        if (e.key === 'Enter' && !e.shiftKey && e.target instanceof HTMLTextAreaElement) {
          e.preventDefault(); e.currentTarget.requestSubmit();
        }
      }}>
      <PackageLines name={form.name} outcome={form.text} value={body.package} short={!!form.proposal}
        focus={form.field} change={(name,text,fields) => edit({...form,name,text,original:{...form.original,body:{...body,package:fields}}})}/>
      {error && <Failed>{error}</Failed>}
      {stale && <p role="status">The package brief changed.</p>}
      <div class="plan-actions">
        <button class="key" disabled={!!busy || stale || !form.name.trim() || !form.text.trim()}>{form.power === 'Try' ? 'Propose draft' : 'Save'}</button>
        <button type="button" class="btn" onClick={() => {say(''); edit(null);}}>{stale ? 'Read current brief' : 'Cancel'}</button>
        {!form.fresh && !form.proposal && form.power === 'Change' && <button type="button" class="btn" disabled={!!busy || stale}
          onClick={() => run(form.original.key, async () => {
            const at = form.original.key;
            const result = await changePlan('plan.change', {project_id:project,if_rev:form.rev,edit:{kind:'remove',at}});
            remember(at,result.rev); edit(null); select('');
          })}>Remove package</button>}
      </div>
    </form>;
  }
  function controls(e: PlanElement) {
    return <div class="plan-actions">{(['Point', 'Change', 'Decide', 'Try'] as const).filter(p => !(p === 'Change' && onBoard && e.body.kind === 'purpose')).map((p) =>
      <button class="btn" key={p} type="button" onClick={() => begin(p, e)}>{p}</button>)}
      {page!.items.find((i) => i.element.key === e.key)?.agreement !== 'agreed' &&
        <button class="btn" type="button" onClick={() => run(e.key, () => changePlan('plan.agree', { project_id: project, at: e.key, if_rev: page!.rev }))}>Agree</button>}
    </div>;
  }
  function row(e: PlanElement, pictures = e.pictures, section?: string) {
    if (e.key === reader.review && !get(e.key)) return null;
    const agreement = page!.items.find((i) => i.element.key === e.key)?.agreement;
    const current = selected === e.key;
    const pointCount = page!.challenges?.filter(p=>p.at===e.key && p.resolution.state==='open').length ?? 0;
    const partHeading = part?.key === e.key;
    const readsAsSentence = partHeading || (!!section && section.toLowerCase() === e.name.trim().toLowerCase());
    const flowStep = !!part && e.body.kind === 'step';
    const pinned = e.body.kind === 'question' && records.questions.get(e.key.replace(/^open\//, ''));
    if (e.body.kind === 'package') return <div key={e.key} data-element={e.key} class="plan-row package-brief">
      {inline && editor.original.key === e.key ? editPackage(editor) : <>
        <PackageLines name={e.name} outcome={e.text} value={e.body.package} start={field => begin('Change',e,false,field)}/>
        <button class="btn brief-actions" type="button" aria-expanded={current} onClick={() => select(current ? '' : e.key)}>Package actions</button>
        {current && controls(e)}
      </>}
      {pictures.length > 0 && <Pictures project={project} at={e.key} rev={page!.rev} pictures={pictures}/>}
    </div>;
    return <div key={e.key} data-element={e.key} class={'plan-row' + (flowStep ? ' step-card' : '') + (busy === e.key ? ' changing' : '')}>{reader.changing.has(e.key) && <Arrived key={reader.changing.get(e.key)?.revision} arrival={reader.changing.get(e.key)} />}
      <button type="button" class="plan-line" title={e.name === e.text ? e.name : e.name + ' — ' + e.text} aria-expanded={current} onClick={() => { select(current ? '' : e.key); edit(null); }}>
        {e.body.kind === 'purpose' ? <span class="purpose">{e.text}</span> : readsAsSentence ? <span>{e.text}</span> : flowStep ? (
          <span class="step-copy"><strong>{e.name}</strong>{e.text !== e.name && <span>{e.text}</span>}</span>
        ) : <strong>{e.name}</strong>}
        {!partHeading && <ChallengeCount count={pointCount}/>}
        {agreement && agreement !== 'unagreed' && <span class="plan-status">{agreement === 'agreed' ? 'Agreed' : 'Agreement changed'}</span>}
      </button>
      {(current || !!part || showLook || reader.review === e.key) && <>
        {!readsAsSentence && !flowStep && e.body.kind !== 'purpose' && e.text !== e.name && <p>{e.text}</p>}
        {!showLook && e.body.kind === 'look' && e.body.tokens && <code>{e.body.tokens}</code>}

        {pictures.length > 0 && !(showLook && e.body.kind === 'look') && <Pictures project={project} at={e.key} rev={page!.rev} pictures={pictures} />}
        {e.body.kind === 'question' && !pinned && <div class="plan-actions">{e.body.answers.map((answer) =>
          <button type="button" class="btn" key={answer} onClick={() => save({ power: 'Decide', original: e, name: e.name, text: answer, fresh: false, rev: page!.rev })}>{answer}</button>)}</div>}
        {pinned && pinned.state === 'open' && <Ask q={pinned} size="pane" who={agentName(records.sessions.get(pinned.session_id ?? '')?.agent)} />}
      </>}
      {current && controls(e)}
    </div>;
  }
  const proposal = (p: PlanProposal, grouped = false) => {
    const { edit: wanted, author } = p;
    const key = editKey(wanted), target = get(key);
    const who = author.kind === 'agent' ? agentName(author.agent) : author.kind === 'helper' ? 'Helper' : 'Your draft';
    const review = (take: boolean) => run(p.id, async () => {
      const args = { project_id: project, proposal: p.id, if_rev: page.rev };
      if (take) remember(key, (await changePlan('plan.take', args)).rev, wanted.kind === 'write' ? wanted.element : undefined);
      else await changePlan('plan.leave', args);
    });
    if (wanted.kind === 'picture') return <div class="plan-proposal" key={p.id} data-proposal={p.id}>
      <Pictures project={project} at={key} rev={page.rev} review proposal={p.id} pictures={[wanted.picture]}/>
    </div>;
    return <div class={'plan-proposal' + (busy === p.id ? ' changing' : '')} key={p.id} data-proposal={p.id} data-pointed-entry={grouped && reader.review === p.id ? true : undefined}>{reader.changing.has(key) && <Arrived key={reader.changing.get(key)?.revision} arrival={reader.changing.get(key)} />}
      <button type="button" tabIndex={0} class="proposal-entry" aria-expanded={selected === p.id} onClick={() => select(selected === p.id ? '' : p.id)}>
      {(!grouped || draft.some(entry=>JSON.stringify(entry.author)!==JSON.stringify(author))) && <span class="plan-by">{author.kind === 'agent' && <Glyph agent={author.agent} size={14} />}{who}
        {wanted.kind === 'write' && wanted.after && <span>After {get(wanted.after)?.name ?? wanted.after}</span>}</span>}
      {!(wanted.kind === 'write' && wanted.element.body.kind === 'purpose' && !reader.review) && <strong>{wanted.kind === 'write' ? wanted.element.name : wanted.kind === 'remove' ? 'Remove ' + (target?.name ?? key) : target?.name ?? key}</strong>}
      {wanted.kind === 'write' && target && target.text !== wanted.element.text && <del>{target.text}</del>}
      {wanted.kind === 'write' && <span class="proposal-sentence">{wanted.element.text}</span>}</button>

      <div class="plan-actions">{!grouped && <button tabIndex={0} class="key" disabled={!!busy} onClick={() => review(true)}>Take</button>}{selected === p.id && <button tabIndex={0} class="btn" disabled={!!busy} onClick={() => review(false)}>Leave</button>}
        {selected === p.id && wanted.kind === 'write' && <button tabIndex={0} class="btn" onClick={() => startEditor({ power: 'Change', original: wanted.element, name: wanted.element.name, text: wanted.element.text,
          rev: page.rev, fresh: false, proposal: p.id })}>Change proposal</button>}</div>
      {wanted.kind === 'write' && <><Pictures project={project} at={key} rev={page.rev} pictures={wanted.element.pictures} /></>}
    </div>;
  };
  const of = (kind: ElementBody['kind']) => elements.filter((e) => e.body.kind === kind);
  const draft = page.items.some(i=>i.element.body.kind === 'part') ? [] : page.proposals.filter(p =>
    p.author.kind !== 'person' && p.edit.kind === 'write' && ['purpose','vision','part'].includes(p.edit.element.body.kind) && !get(p.edit.element.key));
  const proposals = (kind: ElementBody['kind']) => page.proposals.filter(p => !draft.includes(p) && (p.edit.kind === 'write' ? p.edit.element : get(p.edit.at))?.body.kind === kind);
  const looks = of('look').filter((e) => !parentOf(e));
  const purpose = of('purpose')[0];
  const parts = of('part');
  const has = (kind: ElementBody['kind']) => !!(of(kind).length || proposals(kind).length);
  const proposedEdit = editor?.proposal && page.proposals.find(p => p.id === editor.proposal)?.edit;
  const currentEdit = proposedEdit && proposedEdit.kind === 'write' ? proposedEdit.element : editor && get(editor.original.key);
  const fieldName = editor?.power === 'Point' ? 'Question or mark' : editor?.power === 'Decide' ? 'Decision' : editor?.original.body.kind === 'package' ? 'Outcome' : 'Sentence';
  const onBoard = !part && !showLook && !reader.review && !draft.length && (!!purpose || parts.length > 0 || !!page.board?.length);
  const back = () => to();
  const projectName = records.projects.get(project)?.name ?? 'Project';
  const path = (name:string, parent='Board', leave=back) => <header class="part-heading path-heading">
    <h1 aria-label={name}><button onClick={back} title={projectName}>{projectName}</button><span aria-hidden="true">›</span><span class="path-name" title={name}>{name}</span></h1>
    <button class="path-up" onClick={leave}><kbd>esc</kbd>{parent}</button></header>;
  const stage = reader.review === 'vision' || reader.review === 'build' ? reader.review : 'plan';
  const atRoot = !part && !showLook && (!reader.review || stage !== 'plan');
  const firstVision = !reader.review && !onBoard && !parts.length && (!purpose || draft.length > 0);
  const stageHead = atRoot && !editor && <header class="stage-head">
    <h1 class="sr">{projectName}</h1>
    {stages.facts && <StageLine facts={stages.facts} selected={firstVision ? 'vision' : stage} open={s => to(s === 'plan' ? undefined : s)} />}
    {(!!parts.length || page.record_version) && <nav class="plan-view-switch" aria-label="Plan view">
      {!!parts.length && <>{[false,true].map(asList => <button type="button" key={String(asList)}
        aria-pressed={stage === 'plan' && list === asList} onClick={() => { showList(asList); to(); }}>{asList ? 'List' : 'Board'}</button>)}</>}
      {page.record_version && <button type="button" onClick={() => to('record')}>Record</button>}
    </nav>}
  </header>;
  const visionDraft = page.proposals.filter(p => p.edit.kind === 'write' && ['vision','purpose'].includes(p.edit.element.body.kind));
  const takingVision = stage === 'vision' && !draft.length;
  const visibleDraft = takingVision ? visionDraft : draft;
  const firstDraft = !!visibleDraft.length && <section class="project-draft" aria-label="Project draft"><header><h2>Project draft</h2>{visibleDraft.every(p=>JSON.stringify(p.author)===JSON.stringify(visibleDraft[0]!.author)) &&
          <span class="plan-by">{visibleDraft[0]!.author.kind === 'agent' ? <><Glyph agent={visibleDraft[0]!.author.agent} size={14}/>{agentName(visibleDraft[0]!.author.agent)}</> : visibleDraft[0]!.author.kind === 'person' ? 'You' : 'Helper'}</span>}</header>
        {!purpose && <FolderEvidence facts={reader.facts}/>}
        <VisionLines page={page} proposals={visibleDraft} onEditing={setEditingVision}/>
        {visibleDraft.filter(p => p.edit.kind === 'write' && p.edit.element.body.kind === 'part').map(p=>proposal(p,true))}
        <button tabIndex={0} class="key" disabled={editingVision || !!busy || ['working','starting'].includes(records.thoughts.get(reader.agentRequest)?.status ?? '')} onClick={()=>run('draft',async()=>{
          await changePlan('plan.take_draft',{project_id:project,if_rev:page.rev,vision_only:takingVision || undefined});
          const request = localStorage.getItem('tasktap.draft-request.'+project);
          if (request) localStorage.setItem('tasktap.taken-draft.'+project,request);
          select(''); reader.review=takingVision ? 'vision' : undefined;
        })}>Take draft</button></section>;
  return <><div ref={scroller} class={'project-page'+(onBoard&&!list&&!editor?' board-page':'')} role="tabpanel" aria-label="Project" onMouseDown={(e) => {
    // A pointer can review the plan beside a shell without ending typing there.
    // Tab still reaches every control, and starting an edit focuses its field.
    if (document.activeElement?.closest('.xterm') && (e.target as Element).closest('button')) e.preventDefault();
  }}>{stageHead}<article>
    {stages.error && !(onBoard && list) && <Failed>{stages.error} <button class="btn" onClick={stages.reload}>Read stages again</button></Failed>}
    {(!packageForm || reader.error) && issue && <Failed>{issue} {reader.error && <button class="btn" onClick={() => void reader.read()}>Read plan again</button>}</Failed>}
    {issue === reader.error && reader.errorDetails && <details><summary>Details</summary>{reader.errorDetails}</details>}
    <div hidden={!!editor && !inline}>{stage === 'vision' ? <section aria-label="Vision">
      {firstDraft || (page.items.length ? <VisionLines page={page}/> : <ProjectStart page={page}/>)}
    </section> : stage === 'build' ? <BuildTable key={project} page={page} open={to}/> : reader.review === 'record' ? <ProjectRecordView key={project} project={project} name={records.projects.get(project)?.name ?? 'Project'}
      version={page.record_version} back={back} historical={historical} visit={line => {
        if (historical) { setHistorical(undefined); return; }
        if (line.proposal && page.proposals.some(p => p.id === line.proposal)) return to(line.proposal);
        const point = page.challenges?.find(p => 'challenge/' + p.id === line.place);
        if (point) { to(point.part); setChallenge(point.part); return; }
        if (line.tool === 'Vision' && get(line.place)) return to('vision');
        if (line.place.startsWith('picture/') && elements.some(e => e.pictures.some(pic => 'picture/' + pic.file === line.place))) return to(line.place);
        if (line.place === 'pad') return openPad(project);
        if (line.place.startsWith('pin/') && page.board?.some(i => i.key === line.place)) {
          to(); reader.boardPoint = line.place; showList(false); redraw(); return;
        }
        if (get(line.place) || line.place === 'registry') return to(line.place);
        if (line.place.startsWith('thought/')) {
          const thought = records.thoughts.get(line.place.slice(8));
          if (thought?.session_id && thought.phase === 'working' && focusSession(thought.session_id)) return;
          if (thought) return open({kind:'review',thought:thought.id,report:true});
        }
        if (line.place.startsWith('session/') && focusSession(line.place.slice(8))) return;
        setHistorical(line);
      }}/> : showLook ? <>
      {path('Look')}
      <Look project={project} page={page} looks={looks} expanded row={row}/>
    </> : reader.review === 'registry' ? <>
      {path('Code registry')}
      <RegistryRows page={page} registry={registry} all/>
    </> : reader.review?.startsWith('picture/') ? <>
      {path('Picture')}
      {elements.map(e=><Pictures project={project} at={e.key} rev={page.rev} pictures={e.pictures.filter(pic=>'picture/'+pic.file===reader.review)} />)}
    </> : reader.review && !draft.some(p => p.id === reader.review) && !['part','package'].includes(get(reader.review)?.body.kind ?? '') && (page.proposals.some(p => p.id === reader.review) || get(reader.review)) ? <>
      {path(get(reader.review)?.name ?? 'Proposal')}
      {page.proposals.filter(p => p.id === reader.review).map(p=>proposal(p))}
      {get(reader.review) && row(get(reader.review)!)}
    </> : part ? <Part key={reader.review || part.key} editingPackage={inline ? editor.original.key : undefined} stage={stages.facts?.parts[part.key]} initialPackage={pointed && pointed.body.kind === 'package' ? pointed.key : undefined} part={part} page={page} registry={registry} back={back} openPackage={to} row={row} proposal={proposal} useTool={usePlanTool} challenge={challenge === part.key} /> : pointed && pointed.body.kind === 'package' ? <>
      {path(pointed.name,'Build',()=>to('build'))}
      <Packages page={page} elements={[pointed]} initial={pointed.key} editing={inline ? editor.original.key : undefined} row={row}/>
    </> : <>
      {!onBoard && !purpose && !draft.length && <ProjectStart page={page}/>}
      {firstDraft}

      {onBoard && list && !!parts.length && <PartList page={page} facts={stages.facts} error={stages.error} retry={stages.reload} open={to}/>}
      {onBoard && (!list || !parts.length) && <ProjectBoard stages={stages.facts?.parts} key={project} page={page} openPart={to}
        addPart={then=>add({kind:'part'},then)} usePlanTool={usePlanTool} actions={controls}
        details={()=>{reader.review='details';selectBoard(project,[]);}}
        status={key=>ownedBy(registry.entries,page,key).some(r=>r.ownership.kind==='changed_outside')?'Changed outside Tasktap':page.items.find(i=>i.element.key===key)?.agreement==='changed'?'Agreement changed':undefined}>
        {purpose && !parts.length && <ProjectStart page={page} purpose={purpose.text}/>}
      </ProjectBoard>}
      {reader.review==='details' && <>{path('Project details')}
      {proposals('purpose').map(p=>proposal(p))}{proposals('vision').map(p=>proposal(p))}{proposals('part').map(p=>proposal(p))}
      {(looks.length > 0 || proposals('look').length > 0) && <section aria-label="Look"><Look project={project} page={page} looks={looks} open={() => {reader.review='look';redraw();}} row={row}/>{proposals('look').filter(p => p.edit.kind !== 'picture').map(p=>proposal(p))}</section>}
      <div class="plan-decisions">
      {has('question') && <Group name="Open questions" count={of('question').length}>{of('question').map(e=>row(e))}{proposals('question').map(p=>proposal(p))}</Group>}
      {has('decision') && <Group name="Decided" count={of('decision').length}>{of('decision').map(e=>row(e))}{proposals('decision').map(p=>proposal(p))}</Group>}
      </div>
      {!!parts.length && <RegistryRows page={page} registry={registry} />}
      <RegistryRows page={page} registry={registry} changes /></>}
    </>}</div>
    {editor && packageForm && !inline && editPackage(editor)}
    {editor && !packageForm && <form ref={editorForm} class="plan-editor" onSubmit={(e) => { e.preventDefault(); if (editor.rev === page.rev) void save(editor); }}>
      {path(editor.original.name || names[editor.original.body.kind], 'Project', ()=>edit(null))}
      <h2>{editor.fresh ? 'Add ' + names[editor.original.body.kind] : editor.power === 'Change' ? 'Edit ' + names[editor.original.body.kind] : editor.power + ' on ' + editor.original.name}</h2>
      {editor.power !== 'Point' && editor.power !== 'Decide' && editor.original.body.kind !== 'purpose' &&
        <input aria-label="Name" placeholder="Name" class="edit-name" value={editor.name} onInput={(e) => edit({ ...editor, name: e.currentTarget.value })} />}
      <div class="editor-field"><h3>{fieldName}</h3><textarea aria-label={fieldName} value={editor.text} onInput={e=>edit({...editor,text:e.currentTarget.value})}/></div>
      {editor.original.body.kind === 'look' && editor.power === 'Change' && !editor.proposal &&
        <div class="editor-field"><h3>Theme file</h3><input aria-label="Theme file" placeholder="ui/src/tokens.css" value={editor.original.body.tokens ?? ''} onInput={(e) => {
          const body = editor.original.body;
          if (body.kind === 'look') edit({ ...editor, original: { ...editor.original, body: { ...body, tokens: e.currentTarget.value || null } } });
        }} /></div>}
      {editor.rev !== page.rev ? <p role="status">{editor.original.name || 'The plan'} changed while you were editing. <button type="button" class="btn" onClick={() => {
        let original = currentEdit ?? editor.original;
        if (original.body.kind === 'look' && editor.original.body.kind === 'look') original = {...original, body:{...original.body, tokens:editor.original.body.tokens}};
        edit({ ...editor, rev:page.rev, original, compared:true });
        editorForm.current?.querySelector('textarea')?.focus();
      }}>Compare edits</button></p> : editor.compared && <section class="edit-comparison" aria-label="Current wording">
        <h3>Current wording</h3><p>{currentEdit?.name}</p><p>{currentEdit?.text || '—'}</p>
        {currentEdit?.body.kind === 'look' && currentEdit.body.tokens && <code>{currentEdit.body.tokens}</code>}
      </section>}
      <div class="plan-actions"><button class="key" disabled={!!busy || !editor.text.trim() || !editor.name.trim() || editor.rev !== page.rev}>{editor.power === 'Try' ? 'Propose draft' : editor.power === 'Point' ? 'Pin' : 'Save'}</button>
        <button class="btn" type="button" onClick={() => edit(null)}>Cancel</button>
        {editor.power === 'Change' && !editor.fresh && !editor.proposal && <button class="btn" type="button" disabled={!!busy || editor.rev !== page.rev}
          onClick={() => run(editor.original.key, async () => {
            const key = editor.original.key;
            const result = await changePlan('plan.change', { project_id: project, if_rev: editor.rev, edit: { kind: 'remove', at: key } });
            remember(key, result.rev); edit(null); select('');
          })}>Remove {names[editor.original.body.kind]}</button>}</div>
    </form>}
  </article></div>
    {(onBoard || part) && !editor && !ui.sheet && <div class="project-composer">
      <Capture key={part?.key ?? 'board'} raised weights line="Describe a task" part={part?.key} project={project} shortcut={COMPOSER_KEY}
        agents={() => open({ kind:'settings', at:'agents' })} speech={() => open({ kind:'settings', at:'voice' })} />
    </div>}</>;
}
