import { Failed, Loading } from '../signs/index.tsx';
// “The picture panel”, boards 03 and 10. The pad and the drawing it gets back
// occupy one movable tab. Its terminal remains available for the whole exchange.
import { useEffect, useState } from 'preact/hooks';
import { uploadBoardFile } from './board-file.ts';
import { ScratchCanvas, inkColors as colors, line } from './scratch-canvas.tsx';
import { bounds, strokeWidth } from './shapes.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { requestParts } from './project-start.tsx';
import { askForDrawing } from './part-face.tsx';
import { CallError, uuid7, type Args } from '../client.ts';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { call, records, redraw } from '../page.ts';
import { Glyph, I } from '../ui.tsx';
import { assetPath } from './picture-data.ts';
import { Picture } from './picture.tsx';
import { changeChallenge, planFor } from './plan-reader.ts';
import { MenuChip } from './form.tsx';
import { drawRoute, rememberRoute, answersPad } from './draw-route.ts';
import { padFor, blankPad } from './pad-store.ts';
import { drawingTarget, sendDrawing, sessionOf } from './model.ts';

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
// Finishing an independent reading advances the project revision even when the
// part and its open question are identical. Only rebase that drawing, and keep
// the revision check on the second write in case another edit wins the race.
async function saveDrawing(args: Args<'picture.draw'>, shown: PlanPage, pointId?: string) {
  try {
    return await call('picture.draw', args);
  } catch (error) {
    if (!pointId || !(error instanceof CallError) || error.code !== 'conflict') throw error;
    const part = shown.items.find(i => i.element.key === args.at);
    const point = shown.challenges?.find(p => p.id === pointId);
    if (!part || point?.resolution.state !== 'open' || point.part !== args.at) throw error;

    let fresh = await call('plan.read', {project_id: args.project_id});
    const rev = fresh.rev;
    let samePart = false, samePoint = false;
    for (;;) {
      if (fresh.rev !== rev) throw error;
      samePart ||= fresh.items.some(i => i.element.key === args.at && JSON.stringify(i) === JSON.stringify(part));
      samePoint ||= (fresh.challenges ?? []).some(p => p.id === pointId && JSON.stringify(p) === JSON.stringify(point));
      if (samePart && samePoint) return call('picture.draw', {...args, if_rev: rev});
      if (!fresh.next) throw error;
      fresh = await call('plan.read', {project_id: args.project_id, cursor: fresh.next});
    }
  }
}

export function Draw({ project }: { project: string }) {
  const route = drawRoute(project);
  const reader=planFor(project), store=padFor(project,route.intent.boardPin);
  const [color, ink] = useState(0);
  const [busy, wait] = useState(false),
    [error, say] = useState(''),
    [seeScratch, showScratch] = useState(false);
  const canLoad = !route.intent.boardPin || !!reader.page;
  useEffect(() => reader.listen(), [reader]);
  useEffect(() => {
    if(canLoad)void store.load(route.intent.draft);
    return () => {
      void store.flush().catch(() => {});
    };
  }, [store,canLoad]);
  const pad = store.value,
    page = reader.page;
  const trouble = error || store.error || reader.error;
  if (!pad || !page)
    return (
      <div class="scratch-pad">
        {trouble ? (
          <Failed>
            {trouble}{' '}
            <button
              class="btn"
              onClick={() => {
                void store.load();
                void reader.read();
              }}
            >
              Read drawing again
            </button>
          </Failed>
        ) : (
          <Loading />
        )}
      </div>
    );
  const { strokes, names, caption } = pad;
  const firstPurpose = !page.items.some(i=>i.element.body.kind === 'purpose' || i.element.body.kind === 'part');
  const update = (patch: Partial<typeof pad>, preview = false) => store.change({ ...store.value!, ...patch }, preview);
  const parts = page.items.filter((i) => i.element.body.kind === 'part');
  const intent = route.intent;
  // “Challenge and roles”. An answer stays on the part that owns its point.
  const at = intent.challengePoint ? intent.face?.part : parts.find((i) => i.element.key === pad.part)?.element.key;
  const palette = [
    ...colors.map((c) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--sketch-' + c)
        .trim(),
    ),
    ...pad.colors,
  ];
  const used = palette.map((_, i) => i).filter((i) => strokes.some((s) => s.color === i) || pad.labels?.some(l => l.color === i) || pad.shapes?.some(s => s.color === i));
  const swatches = palette.map((value, i) => ({ value, name: i < colors.length ? colors[i]![0]!.toUpperCase() + colors[i]!.slice(1) : value }));
  /** Add colour: a new colour joins the pad's palette, or the one it equals is chosen. */
  const addColour = (hex: string) => {
    const existing = palette.indexOf(hex);
    if (existing < 0) update({ colors: [...pad.colors, hex] });
    ink(existing < 0 ? palette.length : existing);
  };
  const colourName = (i: number) => colors[i] ?? palette[i]!;
  const { session, choice } = drawingTarget(project);
  const agent = session?.agent ?? choice.agent;
  const submit = async () => {
    if (busy || (!route.savedAnswer && (!used.length || !caption.trim()))) return;
    wait(true);
    say('');
    try {
      if (route.savedAnswer) {
        const {part,text,request} = route.savedAnswer;
        await sendDrawing(project,part,text,request);
        return;
      }
      await store.flush();
      const groups = used.map(
        (i) =>
          '<g stroke="' +
          palette[i] +
          '"><title>' +
          escape(names[i]?.trim() || 'Unnamed ' + colourName(i) + ' colour') +
          '</title>' +
          strokes
            .filter((s) => s.color === i)
            .map((s) => '<path d="' + line(s) + '"' + (s.weight ? ' stroke-width="' + (strokeWidth(s.weight) + 0.5) + '"' : '') + '/>')
            .join('') +
          // “The drawing bar”: each shape keeps its kind and its words in the file the agent reads.
          (pad.shapes ?? []).filter((s) => s.color === i).map((s) => {
            const r = bounds(s), sw = strokeWidth(s.weight) + 0.5, words = s.text ? escape(s.text) : '';
            const shape = s.kind === 'box' ? '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="6"/>'
              : s.kind === 'ellipse' ? '<ellipse cx="' + (r.x + r.w / 2) + '" cy="' + (r.y + r.h / 2) + '" rx="' + r.w / 2 + '" ry="' + r.h / 2 + '"/>'
              : s.kind === 'diamond' ? '<polygon points="' + [[r.x + r.w / 2, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2]].map(p => p.join(',')).join(' ') + '"/>'
              : s.kind === 'line' || s.kind === 'arrow' ? '<line x1="' + s.x + '" y1="' + s.y + '" x2="' + (s.x + s.w) + '" y2="' + (s.y + s.h) + '"' + (s.kind === 'arrow' ? ' marker-end="url(#arrow)"' : '') + '/>'
              : '';
            const label = words ? '<text x="' + (s.kind === 'text' ? r.x : r.x + r.w / 2) + '" y="' + (r.y + r.h / 2) + '" stroke="none" fill="' + palette[i] + '" text-anchor="' + (s.kind === 'text' ? 'start' : 'middle') + '" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="16">' + words + '</text>' : '';
            return '<g data-shape="' + s.kind + '" stroke-width="' + sw + '"><title>' + (s.kind === 'text' ? 'text' : s.kind) + (words ? ' ' + words : '') + '</title>' + shape + label + '</g>';
          }).join('') +
          (pad.labels ?? []).filter(l => l.color === i).map(l =>
            '<text x="' + l.x + '" y="' + l.y + '" stroke="none" fill="' + palette[i] +
            '" font-family="system-ui,sans-serif" font-size="20">' + escape(l.text) + '</text>').join('') +
          '</g>',
      );
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><title>' +
        escape(caption) +
        '</title>' +
        ((pad.shapes ?? []).some((s) => s.kind === 'arrow') ? '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>' : '') +
        groups.join('') +
        '</svg>';
      // “The picture panel”. A worker can read the saved SVG from its own copy
      // or the main project path. Only the caption and path enter the task.
      const picture = at && !intent.boardPin
        ? await saveDrawing({project_id: project, if_rev: page.rev, drawing: pad.drawing,
            at, svg, sentence: caption.trim()}, page, intent.challengePoint)
        : {file:await uploadBoardFile(project,new File([svg],'sketch.svg',{type:'image/svg+xml'})),
            sentence:caption.trim()};
      const path = assetPath(project, picture.file);
      if (firstPurpose && !intent.question) {
        await requestParts(page, undefined, {path, caption:picture.sentence});
        return;
      }
      const unnamed = used.filter((i) => !names[i]?.trim()).map(colourName);
      // “The picture panel”: the format example points at the first unnamed
      // colour in this scratch, so copying the example still asks about that colour.
      const label = pad.labels?.find(l => colourName(l.color) === unnamed[0]);
      const anchor = strokes.find((s) => colourName(s.color) === unnamed[0])?.points[0] ?? (label && [label.x, label.y]);
      const pointExample = {
        kind: 'Misread',
        x: anchor ? Math.round(anchor[0] / 6.4) : 50,
        y: anchor ? Math.round(anchor[1] / 4) : 50,
        question: unnamed.length ? 'What does the ' + unnamed[0] + ' colour stand for?' : 'Which label belongs here?',
        answers: [],
      };
      const point = page.challenges?.find(p=>p.id === intent.challengePoint);
      const text = [
        'Draw back the sketch',
        point ? 'Correct only '+point.at+'. Read its context with tasktap project read --at '+
          (point.at.startsWith('pin/') ? point.at : point.part)+'.' : '',
        intent.question ? 'Your question to the person: ' + intent.question : '',
        'Draw back the scratch at ' + picture.file + ' on ' + (at ?? 'the part you draw') + '. ' + picture.sentence,
        !at
          ? 'Choose its part and post the draw-back there. If the part is new, write it first with tasktap project part "<name>" --says "<what it does>".'
          : '',
        'Original scratch file: ' + JSON.stringify(path),
        'Read the SVG paths, colour names and text labels. Draw your own clean shapes and connectors from what you understood. Never trace or reuse the input paths. Keep the person’s words. Interpret hand-drawn symbols such as a check mark, return arrow or question mark in words or redraw them cleanly. Give each tree node its own shape and put its meaning inside.',
        unnamed.length ? 'Make the first numbered point ask what the ' + unnamed[0] + ' colour stands for. Ask about each unnamed colour.' : '',
        drawingInstructions(at, pointExample),
      ]
        .filter(Boolean)
        .join('\n');
      const request = uuid7();
      if (intent.challengePoint && intent.face) {
        await changeChallenge(project, {do:'answer',point:intent.challengePoint,words:picture.sentence+' ('+picture.file+')'});
        // “Challenge and roles”. Once the point has its answer, a retry sends
        // only the saved drawing request, with the same thought identity.
        rememberRoute(project,{...route,savedAnswer:{part:intent.face.part,text,request}});
      }
      await sendDrawing(project, at, text, request);
      if (cap.draft === intent.draft) cap.draft = '';
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
      redraw();
    }
  };
  // A detached pad has no Deck to reconcile previews. Match the same session there.
  if (route.request) for (const preview of records.previews.values()) answersPad(project, preview);
  const answer = drawRoute(project).answer,
    sent = !!route.request;
  const startAgain = () => {
    rememberRoute(project, {
      ...route,
      request: undefined,
      before: undefined,
      answer: undefined,
      intent: { ...intent, draft: '', face: undefined, boardPin:undefined, challengePoint:undefined, question:intent.challengePoint ? undefined : intent.question },
    });
    if(!intent.boardPin)store.change(blankPad('', pad.version));
    showScratch(false);
    ink(0);
  };
  const backAgent = answer && ((route.terminal && sessionOf(route.terminal)?.agent) || agent);
  return (
    <div class="scratch-pad" role="tabpanel" aria-label="Draw">
      {intent.question && <p class="pad-question"><Glyph agent={agent ?? ''} size={16}/>{intent.question}</p>}
      <header class="scratch-head">
        {answer && !intent.face?.brief ? (
          <div class="seg" role="group" aria-label="Drawing">
            <button aria-pressed={seeScratch} onClick={() => showScratch(true)}>
              Your scratch
            </button>
            <button aria-pressed={!seeScratch} onClick={() => showScratch(false)}>
              Drawn back
            </button>
          </div>
        ) : (
          <span class="scratch-title">
            <I n="pad" />
            {intent.face?.brief ? 'Part drawing' : 'Drawing canvas'}
          </span>
        )}
        {sent || intent.challengePoint ? (
          <span class="scratch-owner">{parts.find((i) => i.element.key === (answer?.at ?? route.part ?? at))?.element.name}</span>
        ) : parts.length > 0 && (
          <MenuChip
            name="Part"
            value={pad.part}
            options={[
              { value: '', label: parts.length ? 'Choose part' : 'Agent chooses part' },
              ...parts.map((i) => ({ value: i.element.key, label: i.element.name })),
            ]}
            choose={(part) => update({ part })}
          />
        )}
        {!sent && at && !used.length && !intent.question && <button class="btn" onClick={()=>void askForDrawing(parts.find(i=>i.element.key===at)!.element,page).catch(e=>say(e instanceof Error ? e.message : String(e)))}>Ask for a drawing</button>}
        {sent && <button type="button" class="btn new-sketch" onClick={startAgain}>New sketch</button>}
      </header>
      {answer && (!seeScratch || intent.face?.brief) ? (
        <div class="picture-panel scratch-answer">
          <Picture
            key={answer.picture.file}
            project={project}
            at={answer.at}
            rev={page.rev}
            picture={answer.picture}
            inPad
            review
            agent={backAgent || undefined}
          />
        </div>
      ) : sent && intent.face?.brief ? (
        <p class="sketch-caption">{parts.find(i => i.element.key === route.part)?.element.text}</p>
      ) : (
        <>
          <ScratchCanvas key={pad.drawing} pad={pad} palette={palette} swatches={swatches} color={color} setColor={ink} addColour={addColour} locked={sent || busy} store={store} update={update}/>
          {used.length > 0 && (
            <div class="draw-legend">
              {used.map((i) => (
                <div key={i}>
                  <i style={{ background: palette[i] }} />
                  <input
                    aria-label={'Name the ' + colourName(i) + ' colour'}
                    placeholder={colourName(i) + ' name'}
                    readOnly={sent}
                    value={names[i] ?? ''}
                    onInput={(e) => {
                      const next = [...names];
                      while (next.length < i) next.push('');
                      next[i] = e.currentTarget.value;
                      update({ names: next });
                    }}
                  />
                </div>
              ))}
            </div>
          )}
          {sent ? (
            <p class="sketch-caption">{caption}</p>
          ) : (
            <div class="sketch-composer">
              <input
                aria-label="What the sketch shows"
                placeholder="Sketch caption"
                value={caption}
                onInput={(e) => update({ caption: e.currentTarget.value })}
              />
              {(route.savedAnswer || (used.length > 0 && caption.trim())) && !busy && (
                <button class="key" onClick={() => void submit()}>
                  {agent && <Glyph agent={agent} size={13} />}{firstPurpose && !intent.question ? 'Draft project from sketch' : 'Ask for a draw-back'}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {firstPurpose && reader.agentRequest && <p role="status">Draft requested. The vision and parts appear on the Project tab as the agent writes them.</p>}
      {sent && !answer && (
        <div class="draw-wait" role="status">
          <Loading local label="Waiting for the draw-back" />
          Waiting for the draw-back
        </div>
      )}
      {trouble && (
        <Failed>
          {trouble}{' '}
          {store.error && (
            <button class="btn" onClick={() => void store.reread()}>
              Read saved scratch
            </button>
          )}
        </Failed>
      )}
    </div>
  );
}
