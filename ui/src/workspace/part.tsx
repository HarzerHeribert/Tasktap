import type { ComponentChildren } from 'preact';
import {LiveMarks} from './live-work.tsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Challenges } from './challenges.tsx';
import { PartMark } from './part-list.tsx';
import { projectName, openPad } from './model.ts';
import type { BoardItem, PartStage, PlanElement, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { type ToolName } from '../drawings/index.tsx';
import { Failed } from '../signs/index.tsx';
import { DeliveryRings } from './delivery.tsx';
import { FacePicture, Pictures } from './picture.tsx';
import { BoardPinView, EntryDetail, EntrySentence, detailOf, entryOf, writerOf } from './board-pin.tsx';
import { Packages } from './packages.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';
import { PartFace, onPart, facesFor, pictureView } from './part-face.tsx';
import { scratchPicture } from './picture-data.ts';
import { ToolTray } from './tool-tray.tsx';
import { planTools, shortcut, toolName, type PlanTool } from './plan-tools.ts';
import type { Adding, Entry } from './project.tsx';
import { planFor, boardOf } from './plan-reader.ts';
import { uploadBoardFile } from './board-file.ts';
import { OfferKey } from './board-keys.tsx';
import { readingOrder } from './part-order.ts';
import { Section, FlowPicture, InsertPlace } from './part-sections.tsx';
import { AuthorMark, TakeBackKey, WhatChanged } from './authored.tsx';
import { cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';
import { canvasOf, entriesOf } from './part-canvas.ts';
import { PartGroups, PartViewSwitch } from './part-canvas.tsx';
import { showOnBoard } from './board-view.ts';

const sections = {
  flow: 'step',
  states: 'state',
  look: 'look',
  decision: 'decision',
  package: 'package',
} as const;
export function Part({
  initialPackage,
  stage,
  editing, change, stepName,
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
  editingPackage, changePin, pinEditor, view,
}: {
  /** “Same page”: the List of a part offers its Canvas. */
  view?: (mode: 'canvas' | 'list') => void;
  editingPackage?: string; changePin: (pin: BoardItem) => void; pinEditor?: ComponentChildren;
  initialPackage?: string;
  stage?: PartStage;
  editing: Entry | null; change: (e: PlanElement) => void; stepName?: ComponentChildren;
  part: PlanElement;
  page: PlanPage;
  registry: CodeRegistry;
  back: () => void;
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string) => ComponentChildren;
  adding: (kind: Adding, at: string | null) => ComponentChildren;
  useTool: (tool: PlanTool, at: string, after?: string | null) => void;
  useNote: (at: string, entry?: string, after?: string | null) => void;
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
  const [opened, setOpened] = useState<Record<string,boolean>>({});
  const reveal = (kind: string) => setOpened(was => ({...was, [kind]: true}));
  const reader = planFor(page.project_id);
  const elements = page.items.map((item) => item.element);
  const fresh = !part.key;
  const entry = selected && selected !== part.key && elements.some((e) => e.key === selected) ? selected : undefined;
  const scoped = elements.filter(e => onPart(e, part.key, page.items));
  const packages = readingOrder(page.project_id, part.key, 'package', scoped.filter(e => e.body.kind === 'package'));
  useEffect(() => {
    if (!editing) return;
    const tool = Object.entries(sections).find(([,kind]) => kind === editing.body.kind)?.[0];
    if (tool) reveal(tool);
    if (editing.body.kind === 'question') reveal('questions');
  }, [editing?.body.kind]);
  const entriesFor = (tool: keyof typeof sections) => tool === 'package' ? packages : scoped.filter(e => e.body.kind === sections[tool]);
  const insert = (kind: PlanTool, after?: string | null) => {
    reveal(kind);
    useTool(kind, part.key, after);
  };
  const pick = (next: ToolName) => {
    fail('');
    if (fresh) return;
    if (next === 'select' || next === 'connection') return setTool(next);
    setTool('select');
    if (next === 'note') {
      const point = scoped.find(e => e.key === selected && e.body.kind === 'question');
      if (point?.body.kind === 'question') return useNote(part.key,point.body.at ?? part.key,point.key);
      if (entry) return useNote(part.key,entry);
      reveal('note');
      const notes = readingOrder(page.project_id,part.key,'note',pins.filter(i => i.pin?.body.kind === 'note'));
      return useNote(part.key, entry, notes.find(i => i.key === selected)?.key ?? notes.at(-1)?.key ?? null);
    }
    if (next === 'pen') return openPad(page.project_id, { ...cap, face: { part: part.key } });
    if (next === 'picture') return file.current?.click();
    const kind = next as PlanTool;
    if (kind === 'challenge') return insert(kind);
    const rows = entriesFor(kind);
    insert(kind, rows.find(e => e.key === selected)?.key ?? rows.at(-1)?.key ?? null);
  };
  useLayoutEffect(() => {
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
  const card = boardOf(page).find((i) => i.key === part.key);
  const near = () => boardOf(page).filter((i) => i.part === part.key).length;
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
  const faces = new Set(facesFor(part, page).map((f) => f.picture.file));
  const pins = boardOf(page).filter((i) => i.part === part.key && i.pin && i.pin.body.kind !== 'line') ?? [];
  const questions = (at: string) => scoped.filter((e) => e.body.kind === 'question' && e.body.at === at);
  const packageName = packages.find(e => e.key === initialPackage)?.name;
  const targets = elements.filter((e) => (e.body.kind === 'part' || e.body.kind === 'purpose') && e.key !== part.key && boardOf(page).some((i) => i.key === e.key));
  // “Same page”, 3.3: the List of a part with a canvas starts with the canvas's groups, one short row per board that
  // travels to it; the sections under them keep every entry of the part to read and change by hand.
  const canvas = part.key ? canvasOf(page, part.key) : undefined;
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
        </span>}
        {view && !initialPackage && !challenge && <PartViewSwitch mode="list" choose={view}/>}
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
                elements={packages} fresh={key => !!newWrite(key)}
                row={(e) => (
                  <>
                    {row(e, e.pictures, packages.length > 1 ? 'package-in-list' : undefined)}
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
              <Challenges page={page} part={part} select={select} requested newWrite={newWrite} addPoint={() => useNote(part.key, part.key)}/>
              {/* The person's own points at the part stand under the agents' conversation, written in place. */}
              {questions(part.key).map((q) => row(q))}
              {adding('question', part.key)}
            </>
          ) : (
            <>
              <PartFace part={part} page={page} />
              <div class="part-purpose" data-hinted={hinted === 'select' || undefined}>{row(part, [])}</div>
              {canvas && <PartGroups page={page} project={page.project_id} groups={canvas.groups} boards={canvas.boards} entries={entriesOf(page, part.key)}
                docked={(b) => boardOf(page, part.key).filter((i) => i.part === b && !i.title).length} open={(key) => showOnBoard(page.project_id, key)}/>}
              {planTools.map(t => {
                if (t === 'challenge') return <Challenges key={t} page={page} part={part} select={select} requested={false}
                  addPoint={() => useNote(part.key, part.key)} newWrite={newWrite}/>;
                const entries = entriesFor(t);
                const pictures = part.pictures.filter(p => !scratchPicture(p) && !faces.has(p.file) && pictureView(p,'part') === (t === 'look' ? 'looks' : t));
                const writing = adding(sections[t], part.key);
                if (!entries.length && !pictures.length && !writing) return null;
                const images = (e: PlanElement) => e.pictures.filter(p => !faces.has(p.file));
                const gallery = (e: PlanElement, list = images(e)) => list.length > 0 &&
                  <Pictures key={e.key} project={page.project_id} at={e.key} rev={page.rev} pictures={list}/>;
                const selectedEntry = entries.find(e => e.key === selected);
                if (t === 'flow') {
                  const changing = editing?.body.kind === 'step' ? entries.find(e => e.key === editing.key) : undefined;
                  const detail = changing || selectedEntry;
                  return <section key={t} class="part-flow part-section" data-tool="flow" aria-label="Flow">
                    <FlowPicture page={page} steps={entries} selected={selected} select={select} edit={change}
                      fresh={key => !!newWrite(key)} nameField={stepName} editingKey={changing?.key} after={editing?.after}
                      insert={after => insert('flow', after)}/>
                    {writing || (detail && row(detail, [], 'part-entry'))}
                    {gallery(part,pictures)}{entries.map(e => gallery(e))}
                  </section>;
                }
                const open = !entries.length || !!opened[t] || !!writing;
                const noun = sections[t];
                const writers = entries.flatMap(e => newWrite(e.key) && e.author ? [e.author] : []);
                const between = (after: string | null, label: string) => <InsertPlace label={label} add={() => insert(t,after)}/>;
                return <div key={t}>
                  <Section tool={t} name={t === 'look' ? 'Screen drawings' : toolName(t)} count={entries.length} open={open}
                    delivery={<DeliveryRings page={page} at={entries.map(e => e.key)}/>} writers={writers} toggle={!entries.length ? undefined : () => {
                      setOpened(was => ({...was, [t]: !open})); if (open && selectedEntry) select('');
                    }}>
                    {gallery(part,pictures)}
                    <div class="insert-at-top">{between(null,'Add a ' + noun + ' at the top')}</div>
                    {writing && !editing?.after && writing}
                    {entries.map(e => <div class="part-entry" key={e.key}>
                      <div class="entry-with-join">
                        {row(e,images(e),'part-entry')}
                        {between(e.key,'Add a ' + noun + ' after ' + e.name)}
                      </div>
                      {writing && editing?.after === e.key && writing}
                    </div>)}
                  </Section>
                  {!open && <>{gallery(part,pictures)}{entries.map(e => gallery(e))}</>}
                </div>;
              })}
              {(() => {
                const entries = scoped.filter(e => e.body.kind === 'question');
                const at = editing?.body.kind === 'question' ? editing.body.at : null;
                const writing = at ? adding('question',at) : null;
                if (!entries.length && !writing) return null;
                return <Section tool="note" name="Questions" count={entries.length} open={!!opened.questions || !!writing}
                  delivery={<DeliveryRings page={page} at={entries.map(e => e.key)}/>}
                  writers={entries.flatMap(e => newWrite(e.key) && e.author ? [e.author] : [])}
                  toggle={() => setOpened(was => ({...was,questions:!was.questions}))}>
                  <div class="insert-at-top"><InsertPlace label="Add a question at the top" add={() => {
                    const first = entries[0]?.body;
                    useNote(part.key, first?.kind === 'question' && first.at || part.key,null);
                  }}/></div>
                  {writing && editing?.after === null && writing}
                  {entries.map(e => <div key={e.key}>
                    <div class="entry-with-join">{row(e,e.pictures,'part-entry')}
                      <InsertPlace label={'Add a question after ' + e.name} add={() => useNote(part.key,
                        e.body.kind === 'question' && e.body.at || part.key,e.key)}/>
                    </div>
                    {writing && editing?.after === e.key && writing}
                  </div>)}
                  {writing && editing?.after === undefined && writing}
                </Section>;
              })()}
              {(['note', 'picture', 'drawing', 'other'] as const).map((kind) => {
                // “Inside a part”. Pen shapes belong beside freehand drawings. A newer pin keeps its words here too.
                const kept = readingOrder(page.project_id,part.key,kind,pins.filter(i => i.pin!.body.kind === kind || (kind === 'drawing' && i.pin!.body.kind === 'shape')));
                const writing = kind === 'note' ? adding('note', part.key) : null;
                const tool = {note:'note', picture:'picture', drawing:'pen', other:'select'}[kind] as ToolName;
                const name = {note:'Notes', picture:'Pictures', drawing:'Drawings', other:'Pins'}[kind];
                if (!kept.length && !writing) return null;
                const fold = kind === 'note' || kind === 'other';
                return (
                  <Section key={kind} tool={tool} count={kept.length} open={!fold || !!opened[kind] || !!writing} name={name}
                    delivery={<DeliveryRings page={page} at={kept.map(i => i.key)}/>}
                    writers={kept.flatMap(i => newWrite(i.key) && i.pin?.author ? [i.pin.author] : [])}
                    toggle={fold ? () => setOpened(was => ({...was,[kind]:!was[kind]})) : undefined}>
                    {kind === 'note' && <div class="insert-at-top"><InsertPlace label="Add a note at the top" add={() => useNote(part.key,undefined,null)}/></div>}
                    {writing && !editing?.after && writing}
                    {kept.map((i) => {
                      const write = newWrite(i.key);
                      // “Board order”, D1: the row holds the sentence; the selected row shows its detail under it.
                      const entry = entryOf(i);
                      return <div key={i.key}><div class="part-pin" data-board-key={i.key}>
                        <LiveMarks at={i.key}/>
                        {editing?.key === i.key ? pinEditor : <div class="pin-line" tabIndex={0} role="button" aria-pressed={selected === i.key}
                          onDblClick={() => i.pin?.body.kind !== 'other' && changePin(i)}
                          onClick={() => select(selected === i.key ? '' : i.key)}
                          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(selected === i.key ? '' : i.key); } }}>
                          <span class="mark-column"><AuthorMark fresh={!!write} author={writerOf(i)}/></span>
                          <div>{entry ? <>
                            {entry.picture && <FacePicture project={page.project_id} rev={page.rev} picture={{ file: entry.picture, sentence: entry.sentence }}/>}
                            <EntrySentence entry={entry}/>
                          </> : <BoardPinView item={i} page={page} showAuthor={false}/>}</div><span class="entry-end"><DeliveryRings page={page} at={i.key}/></span>
                        </div>}
                        {selected === i.key && editing?.key !== i.key && entry && <EntryDetail {...detailOf(entry, false)} project={page.project_id} rev={page.rev}/>}
                        {selected === i.key && editing?.key !== i.key && <div class="row-keys">
                          {i.pin?.body.kind !== 'other' && <button class="btn" onClick={() => changePin(i)}>Change</button>}
                          {write && <><TakeBackKey project={page.project_id} write={write}/>
                          <WhatChanged project={page.project_id} write={write} now={i.pin!.says}/></>}</div>}
                        {kind === 'note' && <InsertPlace label={'Add a note after ' + i.pin!.says} add={() => useNote(part.key,undefined,i.key)}/>}
                      </div>{writing && editing?.after === i.key && writing}</div>;
                    })}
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

