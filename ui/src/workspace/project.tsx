// “Powers over the plan”: only the person's actions write. A revision arriving
// from a file or another window redraws in place and never requests focus.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ElementBody, PlanEdit, PlanElement, PlanPage, PlanProposal } from '../../../core/proto/protocol.ts';
import { agentName, call, records, redraw } from '../page.ts';
import { Look } from './look.tsx';
import { Glyph } from '../ui.tsx';
import { Ask } from '../question.tsx';
import { EditPackageFields, PackageBriefFields } from './packages.tsx';
import { Pictures } from './picture.tsx';
import { parentOf, PartFace } from './part-face.tsx';
import { ProjectStart } from './project-start.tsx';
import { Part } from './part.tsx';
import { editKey, newKey, planFor, write } from './plan-reader.ts';
import { RegistryRows, ownedBy, useRegistry } from './registry.tsx';
import './project.css';

type Power = 'Change' | 'Point' | 'Decide' | 'Try';
type Editor = { proposal?: string; power: Power; original: PlanElement; fresh: boolean; rev: number; name: string; text: string };
type Undo = { inverse: PlanEdit; rev: number };
const undoByProject = new Map<string, Undo>();
const names: Record<ElementBody['kind'], string> = { purpose: 'purpose', part: 'part', question: 'question', decision: 'decision', step: 'step', state: 'state', look: 'look', package: 'package' };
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
  const registry = useRegistry(project, !!page);
  const [partKey, openPart] = useState('');
  const [look, openLook] = useState(false);
  const [selected, select] = useState('');
  const [editor, edit] = useState<Editor | null>(null);
  const [busy, setBusy] = useState('');
  const locked = useRef(false);
  const scroller=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{scroller.current?.scrollTo(0,0);},[partKey,look,reader.review]);
  const editorForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editor) editorForm.current?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, [editor?.original.key, editor?.power]);
  const [error, say] = useState('');
  useEffect(() => reader.listen(), [reader]);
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
  const issue = error || reader.error;
  if (!page) return <div class="project-page"><article>{issue
    ? <p role="alert">{issue} <button class="btn" onClick={() => void reader.read()}>Read plan again</button></p>
    : <div class="plan-skeleton" role="status" aria-label="Reading project plan" />}</article></div>;
  const elements = page.items.map((i) => i.element);
  const get = (key: string) => elements.find((e) => e.key === key);
  const proposedPart = page.proposals.find((p) => p.edit.kind === 'write' && p.edit.element.key === partKey);
  const part = get(partKey) ?? (proposedPart?.edit.kind === 'write' ? proposedPart.edit.element : undefined);
  const begin = (power: Power, original: PlanElement, fresh = false) => {
    say('');
    select(original.key);
    edit({ power, original, fresh, rev: page.rev, name: original.name, text: power === 'Point' || power === 'Decide' ? '' : original.text });
  };
  const add = (body: ElementBody, invitation?: string) => <button type="button" aria-label={'Add ' + names[body.kind]} class={invitation ? 'first-action' : 'btn plan-add'} onClick={() =>
    begin('Change', { key: '', name: body.kind === 'purpose' ? 'Purpose' : '', text: '', body, pictures: [] }, true)}>{invitation ? <><span>{invitation}</span><span aria-hidden="true">＋</span></> : 'Add ' + names[body.kind]}</button>;

  const remember = (key: string, rev: number) => {
    const original = get(key);
    undoByProject.set(project, { rev, inverse: original ? write(original) : { kind: 'remove', at: key } });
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
    if (form.proposal) await call('plan.amend', { project_id: project, proposal: form.proposal, if_rev: form.rev, name, text });
    else if (power === 'Try') await call('plan.propose', args);
    else remember(key, (await call('plan.change', args)).rev);
    edit(null);
    select(key);
  });
  function controls(e: PlanElement) {
    return <div class="plan-actions">{(['Point', 'Change', 'Decide', 'Try'] as const).map((p) =>
      <button class="btn" key={p} type="button" onClick={() => begin(p, e)}>{p}</button>)}
      {page!.items.find((i) => i.element.key === e.key)?.agreement !== 'agreed' &&
        <button class="btn" type="button" onClick={() => run(e.key, () => call('plan.agree', { project_id: project, at: e.key, if_rev: page!.rev }))}>Agree</button>}
    </div>;
  }
  function row(e: PlanElement, pictures = e.pictures, section?: string) {
    if (e.key === partKey && !get(partKey)) return null;
    const agreement = page!.items.find((i) => i.element.key === e.key)?.agreement;
    const current = selected === e.key || reader.review === e.key;
    const partHeading = part?.key === e.key;
    const readsAsSentence = partHeading || (!!section && section.toLowerCase() === e.name.trim().toLowerCase());
    const packageBrief = !!part && e.body.kind === 'package';
    const flowStep = !!part && e.body.kind === 'step';
    const pinned = e.body.kind === 'question' && records.questions.get(e.key.replace(/^open\//, ''));
    return <div key={e.key} data-element={e.key} class={'plan-row' + (flowStep ? ' step-card' : '') + (reader.changing.has(e.key) || busy === e.key ? ' changing' : '')}>
      <button type="button" class="plan-line" aria-expanded={current} onClick={() => { select(current ? '' : e.key); edit(null); }}>
        {e.body.kind === 'purpose' ? <span class="purpose">{e.text}</span> : readsAsSentence ? <span>{e.text}</span> : flowStep ? (
          <span class="step-copy"><strong>{e.name}</strong>{e.text !== e.name && <span>{e.text}</span>}</span>
        ) : <strong>{packageBrief ? 'Outcome' : e.name}</strong>}
        {agreement && agreement !== 'unagreed' && <span class="plan-status">{agreement === 'agreed' ? 'Agreed' : 'Agreement changed'}</span>}
      </button>
      {(current || !!part || look) && <>
        {!readsAsSentence && !flowStep && e.body.kind !== 'purpose' && e.body.kind !== 'package' && e.text !== e.name && <p>{e.text}</p>}
        {!look && e.body.kind === 'look' && e.body.tokens && <code>{e.body.tokens}</code>}
        {e.body.kind === 'package' && <>{!packageBrief && <h2>Outcome</h2>}<p>{e.text}</p><PackageBriefFields value={e.body.package} /></>}
        {pictures.length > 0 && !(look && e.body.kind === 'look') && <Pictures project={project} at={e.key} rev={page!.rev} pictures={pictures} />}
        {e.body.kind === 'question' && !pinned && <div class="plan-actions">{e.body.answers.map((answer) =>
          <button type="button" class="btn" key={answer} onClick={() => save({ power: 'Decide', original: e, name: e.name, text: answer, fresh: false, rev: page!.rev })}>{answer}</button>)}</div>}
        {pinned && pinned.state === 'open' && <Ask q={pinned} size="pane" who={agentName(records.sessions.get(pinned.session_id ?? '')?.agent)} />}
      </>}
      {current && controls(e)}
    </div>;
  }
  const proposal = (p: PlanProposal) => {
    const { edit: wanted, author } = p;
    const key = editKey(wanted), target = get(key);
    const who = author.kind === 'agent' ? agentName(author.agent) : author.kind === 'helper' ? 'Helper' : 'Your draft';
    const review = (take: boolean) => run(p.id, async () => {
      const args = { project_id: project, proposal: p.id, if_rev: page.rev };
      if (take) remember(key, (await call('plan.take', args)).rev);
      else await call('plan.leave', args);
    });
    return <div class={'plan-proposal' + (busy === p.id || reader.changing.has(key) ? ' changing' : '')} key={p.id} data-proposal={p.id}>
      <div class="plan-by">{author.kind === 'agent' && <Glyph agent={author.agent} size={14} />}{who}
        {wanted.kind === 'write' && wanted.after && <span>After {get(wanted.after)?.name ?? wanted.after}</span>}</div>
      {!(wanted.kind === 'write' && wanted.element.body.kind === 'purpose' && !reader.review) && <strong>{wanted.kind === 'write' ? wanted.element.name : wanted.kind === 'remove' ? 'Remove ' + (target?.name ?? key) : target?.name ?? key}</strong>}
      {wanted.kind === 'write' && <><p>{wanted.element.text}</p><Pictures project={project} at={key} rev={page.rev} pictures={wanted.element.pictures} /></>}
      {wanted.kind === 'picture' && <Pictures project={project} at={key} rev={page.rev} review proposal={p.id} pictures={[wanted.picture]} />}
      {wanted.kind === 'write' && wanted.element.body.kind === 'part' && !part &&
        <button type="button" class="btn" onClick={() => { openPart(key); edit(null); }}>Open part</button>}
      <div class="plan-actions">{wanted.kind !== 'picture' && <button class="key" disabled={!!busy} onClick={() => review(true)}>Take</button>}{wanted.kind !== 'picture' && <button class="btn" disabled={!!busy} onClick={() => review(false)}>Leave</button>}
        {wanted.kind === 'write' && <button class="btn" onClick={() => edit({ power: 'Change', original: wanted.element, name: wanted.element.name, text: wanted.element.text,
          rev: page.rev, fresh: false, proposal: p.id })}>Change proposal</button>}</div>
    </div>;
  };
  const of = (kind: ElementBody['kind']) => elements.filter((e) => e.body.kind === kind);
  const proposals = (kind: ElementBody['kind']) => page.proposals.filter(({ edit }) => (edit.kind === 'write' ? edit.element : get(edit.at))?.body.kind === kind);
  const looks = of('look').filter((e) => !parentOf(e));
  const purpose = of('purpose')[0];
  const parts = of('part');
  const has = (kind: ElementBody['kind']) => !!(of(kind).length || proposals(kind).length);
  const fieldName = editor?.power === 'Point' ? 'Question or mark' : editor?.power === 'Decide' ? 'Decision' : editor?.original.body.kind === 'package' ? 'Outcome' : 'Sentence';
  const undo = undoByProject.get(project);
  const back = () => { openPart(''); openLook(false); select(''); edit(null); };
  return <div ref={scroller} class="project-page" role="tabpanel" aria-label="Project" onMouseDown={(e) => {
    // A pointer can review the plan beside a shell without ending typing there.
    // Tab still reaches every control, and starting an edit focuses its field.
    if (document.activeElement?.closest('.xterm') && (e.target as Element).closest('button')) e.preventDefault();
  }}><article>
    {issue && <p role="alert">{issue} {reader.error && <button class="btn" onClick={() => void reader.read()}>Read plan again</button>}</p>}
    <div hidden={!!editor}>{reader.review && (page.proposals.some(p => p.id === reader.review) || get(reader.review)) ? <>
      <button class="btn" onClick={() => { reader.review = undefined; back(); redraw(); }}>‹ Project</button>
      {page.proposals.filter(p => p.id === reader.review).map(proposal)}
      {get(reader.review) && row(get(reader.review)!)}
    </> : part ? <Part key={part.key} part={part} page={page} registry={registry} back={back} row={row} proposal={proposal} add={add} /> : look ? <>
      <header class="part-heading"><button type="button" class="btn part-back" onClick={back}>‹ Project</button><h1>Look</h1></header><Look project={project} page={page} looks={looks} expanded row={row}/>{add({ kind: 'look', at: null, tokens: null }, looks.length ? undefined : 'Name the first look')}
    </> : <>
      {!purpose && <ProjectStart page={page}/>}
      {has('purpose') && <Group name="Purpose">{of('purpose').map(e=>row(e))}{proposals('purpose').map(proposal)}</Group>}
      {(!!purpose || has('part')) && <Group name="Parts" count={of('part').length} action={add({ kind: 'part' })}><div class="plan-parts">
        {of('part').map(e => <div class="part-card" key={e.key}>
          <PartFace part={e} page={page} card/>
          <button type="button" class={'part-link' + (reader.changing.has(e.key) ? ' changing' : '')}
            data-part={e.key} onClick={() => { openPart(e.key); select(''); edit(null); }}>
            <strong>{e.name}</strong>
            {ownedBy(registry.entries, page, e.key).some(r => r.ownership.kind === 'changed_outside') && <span class="plan-status">Changed outside Tasktap</span>}
            {page.items.find(i => i.element.key === e.key)?.agreement === 'changed' && <span class="plan-status">Agreement changed</span>}
            <span>{e.text}</span>
          </button></div>)}{proposals('part').map(proposal)}</div>{purpose && !has('part') && <ProjectStart page={page} purpose={purpose.text}/>}</Group>}
      {(!!parts.length || has('look')) && <Group name="Look"><Look project={project} page={page} looks={looks} open={() => openLook(true)} row={row}/>{proposals('look').filter(p => p.edit.kind !== 'picture').map(proposal)}</Group>}
      <div class="plan-decisions">
      {(looks.length > 0 || has('question')) && <Group name="Open questions" count={of('question').length} action={add({ kind: 'question', at: 'purpose', answers: [] })}>{of('question').map(e=>row(e))}{proposals('question').map(proposal)}</Group>}
      {(has('question') || has('decision')) && <Group name="Decided" count={of('decision').length} action={add({ kind: 'decision', at: null })}>{of('decision').map(e=>row(e))}{proposals('decision').map(proposal)}</Group>}
      </div>
      {!!parts.length && <RegistryRows page={page} registry={registry} />}
      <RegistryRows page={page} registry={registry} changes />
    </>}</div>
    {editor && <form ref={editorForm} class="plan-editor" onSubmit={(e) => { e.preventDefault(); void save(editor); }}>
      <h2>{editor.fresh ? 'Add ' + names[editor.original.body.kind] : editor.power === 'Change' ? 'Edit ' + names[editor.original.body.kind] : editor.power + ' on ' + editor.original.name}</h2>
      {editor.power !== 'Point' && editor.power !== 'Decide' && editor.original.body.kind !== 'purpose' &&
        <input aria-label="Name" placeholder="Name" class="edit-name" value={editor.name} onInput={(e) => edit({ ...editor, name: e.currentTarget.value })} />}
      <div class="editor-field"><h3>{fieldName}</h3><textarea aria-label={fieldName} value={editor.text} onInput={e=>edit({...editor,text:e.currentTarget.value})}/></div>
      {editor.original.body.kind === 'look' && editor.power === 'Change' && !editor.proposal &&
        <div class="editor-field"><h3>Theme file</h3><input aria-label="Theme file" placeholder="ui/src/tokens.css" value={editor.original.body.tokens ?? ''} onInput={(e) => {
          const body = editor.original.body;
          if (body.kind === 'look') edit({ ...editor, original: { ...editor.original, body: { ...body, tokens: e.currentTarget.value || null } } });
        }} /></div>}
      {editor.original.body.kind==='package' && editor.power==='Change' && <EditPackageFields value={editor.original.body.package} change={p=>{
        const body=editor.original.body;
        if (body.kind==='package') edit({...editor,original:{...editor.original,body:{...body,package:p}}});
      }}/>}
      {editor.rev !== page.rev && <p role="status">The plan changed. Review the current element before saving.
        <button type="button" class="btn" onClick={() => edit({ ...editor, rev: page.rev, original: get(editor.original.key) ?? editor.original })}>Use this revision</button></p>}
      <div class="plan-actions"><button class="key" disabled={!!busy || !editor.text.trim() || !editor.name.trim() || editor.rev !== page.rev}>{editor.power === 'Try' ? 'Propose draft' : editor.power === 'Point' ? 'Pin' : 'Save'}</button>
        <button class="btn" type="button" onClick={() => edit(null)}>Cancel</button>
        {editor.power === 'Change' && !editor.fresh && !editor.proposal && <button class="btn" type="button" disabled={!!busy || editor.rev !== page.rev}
          onClick={() => run(editor.original.key, async () => {
            const key = editor.original.key;
            const result = await call('plan.change', { project_id: project, if_rev: editor.rev, edit: { kind: 'remove', at: key } });
            remember(key, result.rev); edit(null); select('');
          })}>Remove {names[editor.original.body.kind]}</button>}</div>
    </form>}
    {!part && !look && !editor && undo?.rev === page.rev && <button class="btn plan-back" type="button" onClick={() => run(editKey(undo.inverse), async () => {
      await call('plan.change', { project_id: project, if_rev: page.rev, edit: undo.inverse }); undoByProject.delete(project);
    })}>Go back</button>}
  </article></div>;
}
