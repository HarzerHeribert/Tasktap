import { Failed, Loading } from '../signs/index.tsx';
// “The picture panel”, boards 03 and 10. The pad and the drawing it gets back
// occupy one movable tab. Its terminal remains available for the whole exchange.
import { useEffect, useState } from 'preact/hooks';
import { uploadBoardFile } from './board-file.ts';
import { ScratchCanvas, inkColors as colors, line } from './scratch-canvas.tsx';
import { drawingInstructions } from './drawing-request.ts';
import { requestParts } from './project-start.tsx';
import { askForDrawing } from './part-face.tsx';
import { uuid7 } from '../client.ts';
import { cap } from '../capture.tsx';
import { call, records, redraw } from '../page.ts';
import { Glyph, I } from '../ui.tsx';
import { assetPath } from './picture-data.ts';
import { Picture } from './picture.tsx';
import { planFor } from './plan-reader.ts';
import { MenuChip } from './form.tsx';
import { drawRoute, rememberRoute, answersPad } from './draw-route.ts';
import { padFor, blankPad } from './pad-store.ts';
import { drawingTarget, sendDrawing, sessionOf } from './model.ts';

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function Draw({ project }: { project: string }) {
  const route = drawRoute(project);
  const reader=planFor(project), store=padFor(project,route.intent.boardPin);
  const [color, ink] = useState(0),
    [custom, customize] = useState('');
  const [choosingColor, chooseColor] = useState(false);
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
  const update = (patch: Partial<typeof pad>) => store.change({ ...store.value!, ...patch });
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
  const used = palette.map((_, i) => i).filter((i) => strokes.some((s) => s.color === i) || pad.labels?.some(l => l.color === i));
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
            .map((s) => '<path d="' + line(s) + '"/>')
            .join('') +
          (pad.labels ?? []).filter(l => l.color === i).map(l =>
            '<text x="' + l.x + '" y="' + l.y + '" stroke="none" fill="' + palette[i] +
            '" font-family="system-ui,sans-serif" font-size="20">' + escape(l.text) + '</text>').join('') +
          '</g>',
      );
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><title>' +
        escape(caption) +
        '</title>' +
        groups.join('') +
        '</svg>';
      // “The picture panel”. A worker can read the saved SVG from its own copy
      // or the main project path. Only the caption and path enter the task.
      const picture = at && !intent.boardPin
        ? await call('picture.draw', {project_id: project, if_rev: page.rev, drawing: pad.drawing,
            at, svg, sentence: caption.trim()})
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
        'Draw back the scratch at ' + picture.file + ' on ' + (at ?? 'the part you propose') + '. ' + picture.sentence,
        !at
          ? 'Choose its part and post the draw-back there. If the part is new, propose it and wait for Take before posting.'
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
        await call('challenge.act', {project_id:project,part:intent.face.part,action:{
          do:'answer',point:intent.challengePoint,words:picture.sentence+' ('+picture.file+')',
        }});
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
        {!sent && (
          <div class="draw-palette">
            {/* The palette stands at the header's right end. What appears in it opens on its left,
                so the colours and Add colour stay under the pointer. */}
            {strokes.length > 0 && (
              <button class="btn" onClick={() => update({ strokes: strokes.slice(0, -1) })}>
                Undo stroke
              </button>
            )}
            {choosingColor && (
              <input
                class="scratch-field"
                aria-label="Custom colour"
                placeholder="#rrggbb"
                value={custom}
                maxLength={7}
                onInput={(e) => customize(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && /^#[0-9a-f]{6}$/i.test(custom)) {
                    const c = custom.toLowerCase(),
                      existing = palette.indexOf(c);
                    if (existing < 0) update({ colors: [...pad.colors, c] });
                    ink(existing < 0 ? palette.length : existing);
                    chooseColor(false);
                    customize('');
                  }
                }}
              />
            )}
            {palette.map((c, i) => (
              <button
                type="button"
                class="ink"
                style={{ '--ink': c }}
                aria-label={'Draw in ' + colourName(i)}
                aria-pressed={color === i}
                onClick={() => ink(i)}
              />
            ))}
            <button class="ib" aria-label="Add colour" onClick={() => chooseColor(!choosingColor)}>
              <I n="plus" />
            </button>
          </div>
        )}
      </header>
      {answer && (!seeScratch || intent.face?.brief) ? (
        <div class="picture-panel scratch-answer">
          <Picture
            key={answer.picture.file}
            project={project}
            at={answer.at}
            rev={page.rev}
            picture={answer.picture}
            inPad boardPin={route.intent.boardPin}
            review
            proposal={answer.proposal}
            agent={backAgent || undefined}
          />
        </div>
      ) : sent && intent.face?.brief ? (
        <p class="sketch-caption">{parts.find(i => i.element.key === route.part)?.element.text}</p>
      ) : (
        <>
          <ScratchCanvas key={pad.drawing} pad={pad} palette={palette} color={color} locked={sent || busy} update={update}/>
          {used.length > 0 && (
            <div class="draw-legend">
              {used.map((i) => (
                <div key={i}>
                  <i style={{ background: palette[i] }} />
                  <input
                    aria-label={'Name the ' + colourName(i) + ' colour'}
                    placeholder={'Name ' + colourName(i)}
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
                placeholder="What does the sketch show?"
                value={caption}
                onInput={(e) => update({ caption: e.currentTarget.value })}
              />
              {(route.savedAnswer || (used.length > 0 && caption.trim())) && !busy && (
                <button class="key" onClick={() => void submit()}>
                  {agent && <Glyph agent={agent} size={13} />}{route.savedAnswer ? 'Read answer back' : firstPurpose && !intent.question ? 'Draft project from sketch' : 'Ask for a draw-back'}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {firstPurpose && reader.agentRequest && <p role="status">Draft requested. Review proposals on the Project tab.</p>}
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
