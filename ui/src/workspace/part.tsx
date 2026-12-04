import { type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { BoardItem, ChallengePoint, PlanElement, PlanPage, SeenWrite } from '../../../core/proto/protocol.ts';
import { type ToolName } from '../drawings/index.tsx';
import { Failed } from '../signs/index.tsx';
import { cap } from '../capture.tsx';
import { uuid7 } from '../client.ts';
import { fail as reportFail, redraw } from '../page.ts';
import { uploadBoardFile } from './board-file.ts';
import { OfferKey } from './board-keys.tsx';
import { listPins } from './board-scope.ts';
import { showOnBoard } from './board-view.ts';
import { Challenges, SET_ASIDE } from './challenges.tsx';
import {
  PartEntries,
  handleListKeys,
  lookupElements,
  useEntryDates,
  type PartGroup,
} from './list-entries.tsx';
import { LiveMarks } from './live-work.tsx';
import { openPad } from './model.ts';
import { foretell, wayBack } from './outcome.tsx';
import { Packages } from './packages.tsx';
import { onPart } from './part-face.tsx';
import { readingOrder } from './part-order.ts';
import { Section } from './part-sections.tsx';
import { boardOf, changeChallenge, planFor } from './plan-reader.ts';
import { shortcut, type PlanTool } from './plan-tools.ts';
import type { Adding, Entry } from './project.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';
import { ToolTray } from './tool-tray.tsx';

const sections = {
  flow: 'step',
  states: 'state',
  look: 'look',
  decision: 'decision',
  package: 'package',
} as const;

const defaultOpen = new Set(['mockups', 'picture', 'drawing', 'diagrams']);

export function Part({
  initialPackage,
  editing,
  part,
  page,
  registry,
  heading,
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
  changePin,
  pinEditor,
}: {
  editingPackage?: string;
  changePin: (pin: BoardItem) => void;
  pinEditor?: ComponentChildren;
  initialPackage?: string;
  editing: Entry | null;
  change?: (e: PlanElement) => void;
  stepName?: ComponentChildren;
  part: PlanElement;
  page: PlanPage;
  registry: CodeRegistry;
  heading: ComponentChildren;
  row: (e: PlanElement, pictures?: PlanElement['pictures'], section?: string, more?: ComponentChildren, dateMs?: number) => ComponentChildren;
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
  const shell = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<ToolName>('select');
  const [hinted, hint] = useState<ToolName>();
  const [failure, fail] = useState('');
  const [pointBusy, setPointBusy] = useState(false);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const reveal = (kind: string) => setOpened((was) => ({ ...was, [kind]: true }));
  const reader = planFor(page.project_id);
  const recordInfo = useEntryDates(page.project_id, page.record_version);
  const elements = page.items.map((item) => item.element);
  const parts = new Set(elements.filter((e) => e.body.kind === 'part').map((e) => e.key));
  const get = lookupElements(page);
  const fresh = !part.key;
  const entry = selected && selected !== part.key && elements.some((e) => e.key === selected) ? selected : undefined;
  const scoped = elements.filter((e) => onPart(e, part.key, page.items));
  const packages = readingOrder(page, scoped.filter((e) => e.body.kind === 'package'));
  const pins = listPins(page, part.key);

  const writingGroup = editing && !editing.key
    ? (editing.field === 'note'
      ? 'note'
      : editing.body.kind === 'question'
        ? 'questions'
        : Object.entries(sections).find(([, kind]) => kind === editing.body.kind)?.[0])
    : undefined;

  useEffect(() => {
    if (!editing) return;
    const group = editing.field === 'note' ? 'note' : editing.body.kind === 'question' ? 'questions' :
      Object.entries(sections).find(([, kind]) => kind === editing.body.kind)?.[0];
    if (group) reveal(group);
  }, [editing?.body.kind, editing?.field]);

  const entriesFor = (t: keyof typeof sections) => t === 'package' ? packages : scoped.filter((e) => e.body.kind === sections[t]);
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
      const point = scoped.find((e) => e.key === selected && e.body.kind === 'question');
      if (entry) {
        const at = point?.body.kind === 'question' ? point.body.at ?? part.key : entry;
        return useNote(part.key, at, scoped.filter((e) => e.body.kind === 'question').at(-1)?.key);
      }
      reveal('note');
      const notes = readingOrder(page, pins.filter((i) => i.pin?.body.kind === 'note'));
      return useNote(part.key, entry, notes.at(-1)?.key);
    }
    if (next === 'pen') return openPad(page.project_id, { ...cap, face: { part: part.key } });
    if (next === 'picture') return file.current?.click();
    const kind = next as PlanTool;
    if (kind === 'challenge') return insert(kind);
    const rows = entriesFor(kind);
    insert(kind, rows.at(-1)?.key ?? null);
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
      const added: BoardItem[] = [];
      for (const f of files) {
        const path = await uploadBoardFile(page.project_id, f);
        const n = near() + added.length;
        added.push({
          key: 'pin/' + uuid7(),
          x: (card?.x ?? 0) + n * 24,
          y: (card?.y ?? 0) + 260 + n * 24,
          part: part.key,
          pin: { agent: null, says: f.name.replace(/\.[^.]+$/, '') || f.name, body: { kind: 'picture', file: path } },
        });
      }
      if (added.length) await reader.editBoard(added, [], reader.page?.rev ?? page.rev);
    } catch (e) { fail(e instanceof Error ? e.message : String(e)); }
  };
  const connect = async (to: string) => {
    setTool('select');
    try {
      await reader.editBoard([{
        key: 'pin/' + uuid7(), x: 0, y: 0, part: null,
        pin: { says: '', agent: null, body: { kind: 'line', from: part.key, to, relation: 'joins' } },
      }], [], page.rev);
    } catch (e) { fail(e instanceof Error ? e.message : String(e)); }
  };
  const questions = (at: string) => scoped.filter((e) => e.body.kind === 'question' && e.body.at === at);
  const targets = elements.filter((e) => (e.body.kind === 'part' || e.body.kind === 'purpose') && e.key !== part.key && boardOf(page).some((i) => i.key === e.key));

  const isOpen = (group: PartGroup) => opened[group.id] ?? defaultOpen.has(group.id);
  const toggleGroup = (group: PartGroup) => {
    const was = isOpen(group);
    setOpened((prev) => ({ ...prev, [group.id]: !was }));
    if (was && group.entries.some((e) => e.key === selected)) select('');
  };

  const actPoint = async (action: Parameters<typeof changeChallenge>[1]) => {
    if (pointBusy) return false;
    setPointBusy(true);
    fail('');
    try {
      await changeChallenge(page.project_id, action);
      select('');
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setPointBusy(false);
    }
  };

  const pointActions = (point: ChallengePoint) => (
    <>
      <button type="button" class="btn" disabled={pointBusy} data-outcome-key="leaves"
        title={'Closes “' + point.words + '” without an answer'}
        {...foretell(() => [['challenge/' + point.id, 'leaves']])}
        onClick={() => void actPoint({ do: 'aside', point: point.id, reason: SET_ASIDE }).then((done) => done && wayBack(
          page.project_id,
          'Point closed unanswered',
          'Reopen the point',
          () => changeChallenge(page.project_id, {
            do: 'revise',
            point: point.id,
            expected: { state: 'aside', reason: SET_ASIDE },
            resolution: { state: 'open' },
          }).catch(reportFail).finally(redraw),
        ))}>
        Close this point unanswered
      </button>
      {point.kind === 'assumption' && (
        <button type="button" class="btn" disabled={pointBusy} onClick={() => void actPoint({ do: 'try', point: point.id })}>
          Test assumption
        </button>
      )}
    </>
  );

  return (
    <>
      {heading}
      <div class={'part-worktable' + (fresh ? ' fresh' : '')} ref={body}>
        {!fresh && <ToolTray part value={tool} choose={pick} onHint={hint} />}
        <input hidden ref={file} type="file" multiple accept="image/*,.html,.htm,.mp4,.m4v,.mov,.webm" onChange={(e) => {
          const files = e.currentTarget.files;
          if (files?.length) void placePictures(files);
          e.currentTarget.value = '';
        }} />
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
                fresh={(key) => !!newWrite(key)}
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
              <LiveMarks at={part.key} />
              <Challenges page={page} part={part} select={select} requested newWrite={newWrite} addPoint={() => useNote(part.key, part.key)} />
              {questions(part.key).map((q) => row(q))}
              {adding('question', part.key)}
            </>
          ) : (
            <>
              <div class="part-purpose" data-hinted={hinted === 'select' || undefined}>{row(part, [])}</div>
              {!fresh && (
                <div class="part-entries-shell" ref={shell}
                  onKeyDown={(event) => handleListKeys(shell.current, event)}
                  onClick={(event) => {
                    const at = event.target as Element, line = at.closest<HTMLElement>('.list-entries .plan-line, .list-entries .section-toggle');
                    if (line && !at.closest('.row-keys')) line.focus({ preventScroll: true });
                  }}>
                  <PartEntries
                    page={page}
                    part={part.key}
                    parts={parts}
                    get={get}
                    recordInfo={recordInfo}
                    selected={selected}
                    select={select}
                    newWrite={newWrite}
                    row={row}
                    show={(key) => showOnBoard(page.project_id, key)}
                    isOpen={isOpen}
                    toggleGroup={toggleGroup}
                    mode="part"
                    editing={editing}
                    adding={adding}
                    insert={insert}
                    useNote={useNote}
                    changePin={changePin}
                    pinEditor={pinEditor}
                    pointActions={pointActions}
                    writingGroup={writingGroup}
                  />
                </div>
              )}
              {!fresh && <RegistryRows part={part} page={page} registry={registry} />}
            </>
          )}
        </div>
        <div class="part-foot"><OfferKey project={page.project_id} /></div>
      </div>
    </>
  );
}
