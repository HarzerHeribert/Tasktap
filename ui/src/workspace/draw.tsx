// “The picture panel”, boards 03 and 10. The pad and the drawing it gets back
// occupy one movable tab. Its terminal remains available for the whole exchange.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScratchStroke } from '../../../core/proto/protocol.ts';
import { cap } from '../capture.tsx';
import { agentName, call, records, redraw } from '../page.ts';
import { uuid7 } from '../client.ts';
import { Glyph, I } from '../ui.tsx';
import { assetPath } from './picture-data.ts';
import { Picture } from './picture.tsx';
import { planFor } from './plan-reader.ts';
import { MenuChip } from './form.tsx';
import { drawRoute, rememberRoute, answersPad } from './draw-route.ts';
import { padFor, blankPad } from './pad-store.ts';
import { drawNeighbor } from './layout.ts';
import { layout, drawWindow, sessionOf } from './model.ts';

const colors = ['violet', 'green', 'pink', 'blue'];
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const line = (s: ScratchStroke) =>
  s.points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ') + (s.points.length === 1 ? 'l0.1 0' : '');
export function Draw({ project }: { project: string }) {
  const reader = planFor(project),
    store = padFor(project);
  const route = drawRoute(project);
  const [color, ink] = useState(0),
    [custom, customize] = useState('');
  const [choosingColor, chooseColor] = useState(false);
  const [busy, wait] = useState(false),
    [error, say] = useState(''),
    [seeScratch, showScratch] = useState(false);
  const pointer = useRef<{ id: number; transform: DOMMatrix } | undefined>(undefined);
  useEffect(() => reader.listen(), [reader]);
  useEffect(() => {
    void store.load(route.intent.draft);
    return () => {
      void store.flush().catch(() => {});
    };
  }, [store]);
  const pad = store.value,
    page = reader.page;
  const trouble = error || store.error || reader.error;
  if (!pad || !page)
    return (
      <div class="scratch-pad">
        {trouble ? (
          <p role="alert">
            {trouble}{' '}
            <button
              class="btn"
              onClick={() => {
                void store.load();
                void reader.read();
              }}
            >
              Read again
            </button>
          </p>
        ) : (
          <div class="plan-skeleton" />
        )}
      </div>
    );
  const { strokes, names, caption } = pad;
  const update = (patch: Partial<typeof pad>) => store.change({ ...store.value!, ...patch });
  const parts = page.items.filter((i) => i.element.body.kind === 'part');
  const at = parts.find((i) => i.element.key === pad.part)?.element.key;
  const palette = [
    ...colors.map((c) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--sketch-' + c)
        .trim(),
    ),
    ...pad.colors,
  ];
  const used = palette.map((_, i) => i).filter((i) => strokes.some((s) => s.color === i));
  const component = (i: number) => colors[i] ?? palette[i]!;
  const point = (e: PointerEvent, el: SVGSVGElement): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(pointer.current?.transform ?? el.getScreenCTM()!.inverse());
    return [Math.round(Math.max(0, Math.min(640, p.x))), Math.round(Math.max(0, Math.min(400, p.y)))];
  };
  const intent = route.intent;
  const source =
    route.request || drawWindow
      ? route.terminal
      : drawNeighbor(layout(project), route.terminal, new Set(records.terminals.keys()));
  const current = source ? sessionOf(source) : undefined;
  const session = current?.state === 'ended' ? undefined : current;
  const choice = drawWindow || route.request ? intent : cap;
  const agent = session?.agent ?? choice.agent;
  const submit = async () => {
    if (busy || !strokes.length || !caption.trim()) return;
    wait(true);
    say('');
    try {
      await store.flush();
      const groups = used.map(
        (i) =>
          '<g stroke="' +
          palette[i] +
          '"><title>' +
          escape(names[i]?.trim() || 'Unnamed ' + component(i) + ' component') +
          '</title>' +
          strokes
            .filter((s) => s.color === i)
            .map((s) => '<path d="' + line(s) + '"/>')
            .join('') +
          '</g>',
      );
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><title>' +
        escape(caption) +
        '</title>' +
        groups.join('') +
        '</svg>';
      const picture = at
        ? await call('picture.draw', {
            project_id: project,
            if_rev: page.rev,
            drawing: pad.drawing,
            at,
            svg,
            sentence: caption.trim(),
          })
        : { file: '.tasktap/project/scratch/pad.json', sentence: caption.trim() };
      const unnamed = used.filter((i) => !names[i]?.trim()).map(component);
      // “The picture panel”: the format example points at the first unnamed
      // colour in this scratch, so copying the example still asks about that component.
      const anchor = strokes.find((s) => component(s.color) === unnamed[0])?.points[0];
      const pointExample = {
        kind: 'Misread',
        x: anchor ? Math.round(anchor[0] / 6.4) : 50,
        y: anchor ? Math.round(anchor[1] / 4) : 50,
        question: unnamed.length ? 'What does the ' + unnamed[0] + ' component mean?' : 'Which label belongs here?',
        answers: [],
      };
      const text = [
        'Draw back the scratch at ' + picture.file + ' on ' + (at ?? 'the part you propose') + '. ' + picture.sentence,
        !at
          ? 'Choose its part and post the draw-back there. If the part is new, propose it and wait for Take before posting. The original SVG follows.'
          : '',
        !at ? svg : '',
        'Original scratch file: ' + JSON.stringify(assetPath(project, picture.file)),
        'Read the SVG paths and component titles. Keep each component’s colour.',
        unnamed.length ? 'Make the first numbered point ask what the ' + unnamed.join(', ') + ' component means.' : '',
        'Write the clean SVG to a new file in the root of your working copy. The original scratch and .tasktap/project are read-only for agents.',
        'Run tasktap project show <your-new-file.svg> --at ' +
          (at ?? '<chosen-part>') +
          ' --says "<what the drawing shows>" to post the drawing beside this terminal.',
        'Example of the required SVG markup: <metadata id="tasktap-points">' +
          JSON.stringify([pointExample]) +
          '</metadata>. Place each point on its component in the new drawing.',
        'Use <metadata id="tasktap-points"> inside the SVG, with a JSON array of numbered points as its text. Each point has kind ("Misread", "Made up" or "Left out"), x and y as percentages of the drawing, question, and answers (an array of choices, or [] for free text). Wait for agreement.',
      ]
        .filter(Boolean)
        .join('\n');
      const request = uuid7();
      rememberRoute(project, {
        ...route,
        terminal: source,
        part: at,
        intent: { ...intent, agent: choice.agent, local: choice.local, weight: choice.weight, current: session?.id ?? null },
        request,
        before: Object.fromEntries([...records.previews.values()].map((p) => [p.id, p.rev])),
      });
      try {
        await call('thought.capture', {
          id: request,
          text,
          source: 'typed',
          strokes: [],
          project_id: project,
          ...(session
            ? { session_id: session.id }
            : { agent: choice.agent, ...choice.local, weight: choice.weight }),
        });
      } catch (e) {
        rememberRoute(project, route);
        throw e;
      }
      if (cap.draft === intent.draft) cap.draft = '';
    } catch (e) {
      say(String(e));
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
      intent: { ...intent, draft: '' },
    });
    store.change(blankPad('', pad.version));
    showScratch(false);
    ink(0);
  };
  const backAgent = answer && ((route.terminal && sessionOf(route.terminal)?.agent) || agent);
  return (
    <div class="scratch-pad" role="tabpanel" aria-label="Draw">
      <header class="scratch-head">
        {answer ? (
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
            Your scratch
          </span>
        )}
        {sent ? (
          <span class="scratch-owner">{parts.find((i) => i.element.key === (answer?.at ?? at))?.element.name}</span>
        ) : (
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
        {!sent && (
          <div class="draw-palette">
            {palette.map((c, i) => (
              <button
                type="button"
                class="ink"
                style={{ background: c }}
                aria-label={'Draw in ' + component(i)}
                aria-pressed={color === i}
                onClick={() => ink(i)}
              />
            ))}
            <button class="ib" aria-label="Add component colour" onClick={() => chooseColor(!choosingColor)}>
              <I n="plus" />
            </button>
            {choosingColor && (
              <input
                class="scratch-field"
                aria-label="Component colour"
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
            {strokes.length > 0 && (
              <button class="btn" onClick={() => update({ strokes: strokes.slice(0, -1) })}>
                Undo stroke
              </button>
            )}
          </div>
        )}
      </header>
      {answer && !seeScratch ? (
        <div class="picture-panel scratch-answer">
          <Picture
            project={project}
            at={answer.at}
            rev={page.rev}
            picture={answer.picture}
            inPad
            review
            proposal={answer.proposal}
            agent={backAgent || undefined}
          />
        </div>
      ) : (
        <>
          <div class="scratch-paper">
            <svg
              class="scratch-ink"
              viewBox="0 0 640 400"
              aria-label="Scratch pad"
              fill="none"
              stroke-width="3"
              stroke-linejoin="round"
              stroke-linecap="round"
              onPointerDown={(e) => {
                if (sent || busy || e.button !== 0 || pointer.current !== undefined) return;
                pointer.current = { id: e.pointerId, transform: e.currentTarget.getScreenCTM()!.inverse() };
                e.currentTarget.setPointerCapture(e.pointerId);
                update({ strokes: [...strokes, { color, points: [point(e, e.currentTarget)] }] });
              }}
              onPointerMove={(e) => {
                if (pointer.current?.id !== e.pointerId) return;
                const p = point(e, e.currentTarget),
                  all = store.value!.strokes,
                  last = all.at(-1);
                if (last && String(last.points.at(-1)) !== String(p))
                  update({ strokes: [...all.slice(0, -1), { ...last, points: [...last.points, p] }] });
              }}
              onLostPointerCapture={() => {
                pointer.current = undefined;
              }}
            >
              {strokes.map((s, i) => (
                <path key={i} d={line(s)} stroke={palette[s.color]} />
              ))}
            </svg>
          </div>
          {used.length > 0 && (
            <div class="draw-legend">
              {used.map((i) => (
                <div key={i}>
                  <i style={{ background: palette[i] }} />
                  <input
                    aria-label={'Name the ' + component(i) + ' component'}
                    placeholder={component(i) + ' component'}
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
              {strokes.length > 0 && caption.trim() && !busy && (
                <button class="key" onClick={() => void submit()}>
                  {agent && <Glyph agent={agent} size={13} />}Ask for a draw-back
                </button>
              )}
            </div>
          )}
        </>
      )}
      {sent && !answer && (
        <div class="draw-wait changing" role="status">
          Waiting for the draw-back
        </div>
      )}
      {sent && (
        <button type="button" class="btn new-sketch" onClick={startAgain}>
          New sketch
        </button>
      )}
      {trouble && (
        <p role="alert">
          {trouble}{' '}
          {store.error && (
            <button class="btn" onClick={() => void store.reread()}>
              Read saved scratch
            </button>
          )}
        </p>
      )}
    </div>
  );
}
