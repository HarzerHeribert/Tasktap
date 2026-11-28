// “Tools”. The part's overview reads every populated section in plan order.
// Resolve questions by element key so renaming a step keeps its discussion.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Challenges } from './challenges.tsx';
import { PartMark } from './part-list.tsx';
import { projectName } from './model.ts';
import type { PartStage, PlanElement, PlanPage, PlanProposal } from '../../../core/proto/protocol.ts';
import { Drawing, type ToolName } from '../drawings/index.tsx';
import { Pictures } from './picture.tsx';
import { BoardPinView } from './board-pin.tsx';
import { Packages } from './packages.tsx';
import { RegistryRows, type CodeRegistry } from './registry.tsx';
import { PartFace, onPart, facesFor, pictureView } from './part-face.tsx';
import { scratchPicture } from './picture-data.ts';
import { ToolTray } from './tool-tray.tsx';
import { planTools, shortcut, toolName, type PlanTool } from './plan-tools.ts';

const sections = {
  flow: 'step',
  states: 'state',
  look: 'look',
  decision: 'decision',
  package: 'package',
} as const;
function Section({
  tool,
  name = tool === 'look' ? 'Screen drawings' : toolName(tool),
  children,
}: {
  tool: ToolName;
  name?: string;
  children: ComponentChildren;
}) {
  return (
    <section class="part-section" aria-label={name}>
      <h2 class="part-tool-heading">
        <Drawing name={tool} />
        {name}
      </h2>
      {children}
    </section>
  );
}
export function Part({
  initialPackage,
  stage,
  editingPackage,
  part,
  page,
  registry,
  back,
  row,
  proposal,
  useTool,
  challenge,
  openPackage,
}: {
  initialPackage?: string;
  stage?: PartStage;
  editingPackage?: string;
  part: PlanElement;
  page: PlanPage;
  registry: CodeRegistry;
  back: () => void;
  row: (e: PlanElement, pictures?: PlanElement['pictures']) => ComponentChildren;
  proposal: (p: PlanProposal) => ComponentChildren;
  useTool: (tool: PlanTool, at: string) => void;
  challenge: boolean;
  openPackage: (key: string) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (!body.current?.getClientRects().length) return;
      const target = event.target as HTMLElement;
      if (target !== document.body && !body.current.closest('.project-page')?.contains(target)) return;
      if (
        target.closest('input,textarea,[contenteditable=true],[role=menu]') ||
        document.querySelector('.sheet')
      )
        return;
      const tool = shortcut(event);
      if (tool && planTools.some((t) => t === tool)) {
        event.preventDefault();
        useTool(tool as PlanTool, part.key);
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
  const elements = page.items.map((item) => item.element);
  const scoped = elements.filter((e) => onPart(e, part.key, page.items));
  const faces = new Set(facesFor(part, page).map((f) => f.picture.file));
  const pins = page.board?.filter((i) => i.part === part.key && i.pin && i.pin.body.kind !== 'line') ?? [];
  const questions = (at: string) => scoped.filter((e) => e.body.kind === 'question' && e.body.at === at);
  const target = ({ edit }: PlanProposal) =>
    edit.kind === 'write' ? edit.element : elements.find((e) => e.key === edit.at);
  const proposals = page.proposals.filter((p) => {
    const e = target(p);
    return e && (e.key === part.key || onPart(e, part.key, page.items));
  });
  const group = (p: PlanProposal) => {
    const e = target(p)!;
    if (p.edit.kind === 'picture') {
      const view = pictureView(p.edit.picture, e.body.kind);
      return view === 'looks' ? 'look' : view;
    }
    return Object.entries(sections).find(([, kind]) => kind === e.body.kind)?.[0] ?? 'note';
  };
  const packages = scoped.filter((e) => e.body.kind === 'package');
  const packageName = packages.find(e => e.key === initialPackage)?.name;
  return (
    <>
      <header class="part-heading path-heading">
        <h1 aria-label="Project path">
          <button type="button" title={projectName(page.project_id)} onClick={back}>{projectName(page.project_id)}</button>
          <span aria-hidden="true">›</span>
          <button type="button" title={part.name} onClick={() => openPackage(part.key)}>{part.name}</button>
          {initialPackage && <><span aria-hidden="true">›</span><button title={packageName} onClick={() => openPackage(initialPackage)}>{packageName}</button></>}
        </h1>
        <PartMark facts={stage}/>
        <button class="path-up" type="button" onClick={initialPackage || challenge ? () => openPackage(part.key) : back}><kbd>esc</kbd>{initialPackage || challenge ? 'Part' : 'Board'}</button>
      </header>
      <div class="part-worktable" ref={body}>
        <ToolTray part choose={(tool) => useTool(tool as PlanTool, part.key)} />
        <div>
          {initialPackage ? (
            <Section tool="package">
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
          ) : challenge ? <Challenges page={page} part={part} requested/> : (
            <>
              <PartFace part={part} page={page} />
              <div class="part-purpose">{row(part, [])}</div>
              <Challenges page={page} part={part} requested={challenge}/>
              {planTools.map((tool) => {
                if (tool === 'challenge') return null;
                const entries = scoped.filter((e) => e.body.kind === sections[tool]);
                const pending = proposals.filter((p) => group(p) === tool);
                const pictures = part.pictures.filter(
                  (p) =>
                    !scratchPicture(p) &&
                    !faces.has(p.file) &&
                    pictureView(p, 'part') === (tool === 'look' ? 'looks' : tool),
                );
                if (!entries.length && !pending.length && !pictures.length) return null;
                return (
                  <Section key={tool} tool={tool}>
                    {!!pictures.length && (
                      <Pictures project={page.project_id} at={part.key} rev={page.rev} pictures={pictures} />
                    )}
                    {entries.map((e) => (
                      <div key={e.key}>
                        {tool === 'package' ? (
                          <button class="part-package" title={e.name} onClick={() => openPackage(e.key)}>
                            {e.name}
                          </button>
                        ) : (
                          row(
                            e,
                            e.pictures.filter((p) => !faces.has(p.file)),
                          )
                        )}
                        {questions(e.key).map((q) => row(q))}
                      </div>
                    ))}
                    {pending.map((p) => proposal(p))}
                  </Section>
                );
              })}
              {(questions(part.key).length > 0 || proposals.some((p) => group(p) === 'note')) && (
                <Section tool="note" name="Questions and proposals">
                  {questions(part.key).map((q) => row(q))}
                  {proposals.filter((p) => group(p) === 'note').map((p) => proposal(p))}
                </Section>
              )}
              {(['note', 'picture', 'drawing'] as const).map((kind) => {
                const kept = pins.filter((i) => i.pin!.body.kind === kind);
                if (!kept.length) return null;
                return (
                  <Section
                    key={kind}
                    tool={kind === 'drawing' ? 'pen' : kind}
                    name={{ note: 'Notes', picture: 'Pictures', drawing: 'Drawings' }[kind]}
                  >
                    {kept.map((i) => (
                      <div key={i.key} class="part-pin">
                        <BoardPinView item={i} page={page} />
                      </div>
                    ))}
                  </Section>
                );
              })}
              <RegistryRows part={part} page={page} registry={registry} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
