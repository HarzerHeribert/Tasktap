// “Realignment”, decision 9: one system inside a part. The rail holds every tool that acts on the part (Select, Note,
// Pen, Picture, Connection, then the six plan tools), each with the board's hint, and each section of the page is
// headed by the drawing of the tool that adds to it, so the rail and the page read as one. A tool that needs words
// opens its entry where the entry will stand. The part's sentence is edited in place; Delete removes the selected
// entry. Resolve questions by element key so renaming a step keeps its discussion.
import type { ComponentChildren } from 'preact';
import {LiveMarks} from './live-work.tsx';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Challenges } from './challenges.tsx';
import { AgreedMark, PartMark } from './part-list.tsx';
import { projectName, openPad } from './model.ts';
import type { Agreement, BoardItem, PartStage, PlanElement, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Failed } from '../signs/index.tsx';
import { DeliveryRings } from './delivery.tsx';
import { Pictures } from './picture.tsx';
import { BoardPinView } from './board-pin.tsx';
import { Packages } from './packages.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';
import { PartFace, onPart, facesFor, pictureView } from './part-face.tsx';
import { scratchPicture } from './picture-data.ts';
import { ToolTray } from './tool-tray.tsx';
import { planTools, shortcut, toolName, type PlanTool } from './plan-tools.ts';
import type { Adding } from './project.tsx';
import { markAgreed, planFor } from './plan-reader.ts';
import { uploadBoardFile } from './board-file.ts';
import { OfferKey } from './board-keys.tsx';
import { AuthorMark, NewSign, TakeBackKey } from './authored.tsx';
import { cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';

const sections = {
  flow: 'step',
  states: 'state',
  look: 'look',
  decision: 'decision',
  package: 'package',
} as const;
/** The section a tool fills, headed by that tool's drawing. `hinted` lights while the person rests on the tool. */
function Section({ tool, name = tool === 'look' ? 'Screen drawings' : toolName(tool), count, hinted, ghost, children, places, writing }: {
  writing?: boolean; places?: {page: PlanPage; at: string[]}; tool: ToolName; name?: string; count?: number; hinted?: boolean; ghost?: boolean; children?: ComponentChildren;
}) {
  // While the person rests on a tool whose section is still empty, the section's heading stands faintly where the
  // tool's first entry will go, and leaves with the pointer: the rail shows what it adds and where.
  const [open, expand] = useState(true);
  useEffect(() => { if (writing) expand(true); }, [writing]);
  if (ghost) return <section class="part-section ghost" aria-hidden="true" data-tool={tool}><h2 class="part-tool-heading"><Drawing name={tool} />{name}</h2></section>;
  return (
    <section class="part-section" aria-label={name} data-tool={tool} data-hinted={hinted || undefined}>
      <h2 class="part-tool-heading">
        {places ? <button type="button" class="delivery-heading" aria-expanded={open} onClick={() => expand(!open)}>
          <Drawing name={tool}/>{name}{!!count && <span class="section-count">{count}</span>}
          {!open && <DeliveryRings {...places}/>}
        </button> : <><Drawing name={tool}/>{name}{!!count && <span class="section-count">{count}</span>}</>}
      </h2>
      {open && children}
    </section>
  );
}
export function Part({
  initialPackage,
  stage,
  agreement,
  part,
  page,
  registry,
  back,
  row,
  adding,
  useTool,
  useNote,
  selected,
  select,
  challenge,
  openPackage,
  newWrite,
  editingPackage,
}: {
  editingPackage?: string;
  initialPackage?: string;
  stage?: PartStage;
  agreement?: Agreement;
  part: PlanElement;
  page: PlanPage;
  registry: CodeRegistry;
  back: () => void;
  row: (e: PlanElement, pictures?: PlanElement['pictures']) => ComponentChildren;
  adding: (kind: Adding, at: string | null) => ComponentChildren;
  useTool: (tool: PlanTool, at: string) => void;
  useNote: (at: string, entry?: string) => void;
  selected: string;
  select: (key: string) => void;
  challenge: boolean;
  openPackage: (key: string) => void;
  newWrite: (key: string) => SeenWrite | undefined;
}) {
  const body = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<ToolName>('select');
  const [hinted, hint] = useState<ToolName>();
  const [failure, fail] = useState('');
  const [marking, wait] = useState(false);
  const reader = planFor(page.project_id);
  const elements = page.items.map((item) => item.element);
  const fresh = !part.key;
  const entry = selected && selected !== part.key && elements.some((e) => e.key === selected) ? selected : undefined;
  const pick = (next: ToolName) => {
    fail('');
    if (fresh) return;
    if (next === 'select' || next === 'connection') return setTool(next);
    setTool('select');
    if (next === 'note') return useNote(part.key, entry);
    if (next === 'pen') return openPad(page.project_id, { ...cap, face: { part: part.key } });
    if (next === 'picture') return file.current?.click();
    useTool(next as PlanTool, part.key);
  };
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (!body.current?.getClientRects().length) return;
      const target = event.target as HTMLElement;
      if (target !== document.body && !body.current.closest('.project-page')?.contains(target)) return;
      if (target.closest('input,textarea,[contenteditable=true],[role=menu]') || document.querySelector('.sheet')) return;
      if (event.key === 'Escape' && tool !== 'select') { event.preventDefault(); setTool('select'); return; }
      const next = shortcut(event);
      if (next) { event.preventDefault(); pick(next); }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
  // Pins on the part: a picture the person drops in through the rail lands under the part's card on the board too.
  const card = page.board?.find((i) => i.key === part.key);
  const near = () => (page.board ?? []).filter((i) => i.part === part.key).length;
  const placePictures = async (files: FileList) => {
    try {
      const pins: BoardItem[] = [];
      for (const f of files) {
        const path = await uploadBoardFile(page.project_id, f);
        const n = near() + pins.length;
        pins.push({ key: 'pin/' + uuid7(), x: (card?.x ?? 0) + n * 24, y: (card?.y ?? 0) + 260 + n * 24, part: part.key,
          pin: { agent: null, says: f.name.replace(/\.[^.]+$/, '') || f.name, body: { kind: 'picture', file: path } } });
      }
      if (pins.length) await reader.editBoard(pins, [], reader.page?.rev ?? page.rev);
    } catch (e) { fail(e instanceof Error ? e.message : String(e)); }
  };
  const connect = async (to: string) => {
    setTool('select');
    try {
      await reader.editBoard([{ key: 'pin/' + uuid7(), x: 0, y: 0, part: null,
        pin: { says: '', agent: null, body: { kind: 'line', from: part.key, to, relation: 'joins' } } }], [], page.rev);
    } catch (e) { fail(e instanceof Error ? e.message : String(e)); }
  };
  const scoped = elements.filter((e) => onPart(e, part.key, page.items));
  const faces = new Set(facesFor(part, page).map((f) => f.picture.file));
  const pins = page.board?.filter((i) => i.part === part.key && i.pin && i.pin.body.kind !== 'line') ?? [];
  const questions = (at: string) => scoped.filter((e) => e.body.kind === 'question' && e.body.at === at);
  const packages = scoped.filter((e) => e.body.kind === 'package');
  const packageName = packages.find(e => e.key === initialPackage)?.name;
  const targets = elements.filter((e) => (e.body.kind === 'part' || e.body.kind === 'purpose') && e.key !== part.key && page.board?.some((i) => i.key === e.key));
  return (
    <>
      <header class="part-heading path-heading">
        <h1 aria-label="Project path">
          <button type="button" title={projectName(page.project_id)} onClick={back}>{projectName(page.project_id)}</button>
          <span aria-hidden="true">›</span>
          <button type="button" title={part.name || 'New part'} onClick={() => part.key && openPackage(part.key)}>{part.name || 'New part'}</button>
          {initialPackage && <><span aria-hidden="true">›</span><button title={packageName} onClick={() => openPackage(initialPackage)}>{packageName}</button></>}
        </h1>
        {!fresh && <span class="part-marks">
          <PartMark facts={stage}/>
          <AgreedMark state={agreement} busy={marking} set={(agreed) => {
            wait(true); fail('');
            markAgreed(page.project_id, part.key, agreed, page.rev).catch((e) => fail(e instanceof Error ? e.message : String(e))).finally(() => wait(false));
          }}/>
        </span>}
        <button class="path-up" type="button" onClick={initialPackage || challenge ? () => openPackage(part.key) : back}><kbd>esc</kbd>{initialPackage || challenge ? 'Part' : 'Board'}</button>
      </header>
      <div class={'part-worktable' + (fresh ? ' fresh' : '')} ref={body}>
        {!fresh && <ToolTray part value={tool} choose={pick} onHint={hint} />}
        <input hidden ref={file} type="file" multiple accept="image/*,.html,.htm,.mp4,.m4v,.mov,.webm" onChange={(e) => {
          const files = e.currentTarget.files;
          if (files?.length) void placePictures(files);
          e.currentTarget.value = '';
        }}/>
        <div class="part-body">
          {failure && <Failed>{failure}</Failed>}
          {tool === 'connection' && <div class="part-targets" role="group" aria-label={'Connect ' + part.name}>
            <strong>Connect {part.name} to</strong>
            {targets.map((t) => <button type="button" class="btn" key={t.key} title={t.name} onClick={() => void connect(t.key)}>{t.name}</button>)}
            <button type="button" class="btn" onClick={() => setTool('select')}>Cancel</button>
          </div>}
          {initialPackage ? (
            <Section tool="package" count={packages.length}>
              <Packages
                page={page}
                elements={packages}
                row={(e) => (
                  <>
                    {row(e)}
                    {questions(e.key).map((q) => row(q))}
                  </>
                )}
                editing={editingPackage}
                openPackage={openPackage}
                initial={initialPackage}
              />
            </Section>
          ) : challenge ? (
            // The Challenge tool opens the part's challenge on its own; Escape goes back to the whole part.
            <>
              <LiveMarks at={part.key}/>
              <Challenges page={page} part={part} select={select} requested addPoint={() => useNote(part.key, part.key)}/>
              {/* The person's own points at the part stand under the agents' conversation, written in place. */}
              {questions(part.key).map((q) => row(q))}
              {adding('question', part.key)}
            </>
          ) : (
            <>
              <PartFace part={part} page={page} />
              <div class="part-purpose" data-hinted={hinted === 'select' || undefined}>{row(part, [])}</div>
              <Challenges page={page} part={part} select={select} requested={false} hinted={hinted === 'challenge'} addPoint={() => useNote(part.key, part.key)}/>
              {hinted === 'challenge' && !(page.challenges ?? []).some((p) => p.part === part.key) && <Section tool="challenge" name="Challenges" ghost />}
              {planTools.map((t) => {
                if (t === 'challenge') return null;
                const entries = scoped.filter((e) => e.body.kind === sections[t]);
                const pictures = part.pictures.filter(
                  (p) => !scratchPicture(p) && !faces.has(p.file) && pictureView(p, 'part') === (t === 'look' ? 'looks' : t),
                );
                const writing = adding(sections[t], part.key);
                if (!entries.length && !pictures.length && !writing) return hinted === t ? <Section key={t} tool={t} ghost /> : null;
                return (
                  <Section key={t} tool={t} writing={!!writing} places={{page, at: entries.flatMap(e => [e.key, ...questions(e.key).map(q => q.key)])}} count={entries.length} hinted={hinted === t}>
                    {!!pictures.length && <Pictures project={page.project_id} at={part.key} rev={page.rev} pictures={pictures} />}
                    {entries.map((e) => (
                      <div key={e.key} class="part-entry">
                        {t === 'package' && <LiveMarks at={e.key}/>}
                        {t === 'package' ? <PackageRow e={e} open={() => openPackage(e.key)} fresh={newWrite(e.key)} project={page.project_id}/>
                          : row(e, e.pictures.filter((p) => !faces.has(p.file)))}
                      </div>
                    ))}
                    {writing}
                  </Section>
                );
              })}
              {(['note', 'picture', 'drawing', 'other'] as const).map((kind) => {
                // “Inside a part”. Pen shapes belong beside freehand drawings. A newer pin keeps its words here too.
                const kept = pins.filter(i => i.pin!.body.kind === kind || (kind === 'drawing' && i.pin!.body.kind === 'shape'));
                const writing = kind === 'note' ? adding('note', part.key) : null;
                const tool = {note:'note', picture:'picture', drawing:'pen', other:'select'}[kind] as ToolName;
                const name = {note:'Notes', picture:'Pictures', drawing:'Drawings', other:'Pins'}[kind];
                if (!kept.length && !writing) return kind !== 'other' && hinted === tool ? <Section key={kind} tool={tool} ghost name={name} /> : null;
                return (
                  <Section key={kind} tool={tool} writing={!!writing} places={{page, at: kept.map(i => i.key)}} count={kept.length} hinted={hinted === tool} name={name}>
                    {kept.map((i) => {
                      const write = newWrite(i.key);
                      return <div key={i.key} class="part-pin" data-board-key={i.key}>
                        <LiveMarks at={i.key}/>
                        <span class="pin-by"><AuthorMark author={i.pin!.author ?? (i.pin!.agent ? { kind: 'agent', agent: i.pin!.agent } : undefined)}/>
                          {write && <><NewSign project={page.project_id} at={i.key}/><TakeBackKey project={page.project_id} write={write}/></>}</span>
                        <DeliveryRings page={page} at={i.key}/>
                        <BoardPinView item={i} page={page} showAuthor={false} />
                      </div>;
                    })}
                    {writing}
                  </Section>
                );
              })}
              {!fresh && <RegistryRows part={part} page={page} registry={registry} />}
            </>
          )}
        </div>
        <div class="part-foot"><OfferKey project={page.project_id} /></div>
      </div>
    </>
  );
}

/** A package on its part: its name with its writer's mark; the package opens on its own page. */
function PackageRow({ e, open, fresh, project }: { e: PlanElement; open: () => void; fresh?: SeenWrite; project: string }) {
  return (
    <button class="part-package" title={e.name} onClick={open}>
      <AuthorMark author={e.author}/>
      <span>{e.name}</span>
      {fresh && <NewSign project={project} at={e.key}/>}
      <DeliveryRings page={planFor(project).page} at={e.key}/>
    </button>
  );
}
