// “The picture panel”: the scratch is an ordinary, captioned SVG. Names travel
// in its colour groups so a text-only agent can read the same component legend.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlanPicture } from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { cap, type DrawIntent } from '../capture.tsx';
import { call, records } from '../page.ts';
import { dismiss, open, show, ui } from './model.ts';
import { assetPath } from './picture-data.ts';
import { newKey, planFor } from './plan-reader.ts';

const colors = ['violet', 'green', 'pink', 'blue'] as const;
type Stroke = { color: number; points: [number, number][] };
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const line = (s: Stroke) =>
  s.points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ') + (s.points.length === 1 ? 'l0.1 0' : '');

export function Draw({ project: first, intent = cap }: { project?: string; intent?: DrawIntent }) {
  const projects = [...records.projects.values()].filter((p) => p.kind === 'folder' && p.open && (!ui.only || ui.only === p.id));
  const [project, choose] = useState(
    projects.find((p) => p.id === first)?.id ?? projects.find((p) => p.id === ui.view)?.id ?? projects[0]?.id ?? '',
  );
  useEffect(() => {
    // The visible project owns the single plan subscription on this connection.
    if (project && records.projects.has(ui.view) && ui.view !== project) show(ui.out.has(project) ? 'home' : project);
  }, [project]);
  if (!project)
    return (
      <button class="btn" onClick={() => open({ kind: 'open-workspace' })}>
        New project
      </button>
    );
  return (
    <>
      <label class="draw-field">
        Project
        <select
          aria-label="Project"
          value={project}
          onChange={(e) => {
            const id = e.currentTarget.value;
            choose(id);
          }}
        >
          {projects.map((p) => (
            <option value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <Scratch key={project} project={project} intent={intent} />
    </>
  );
}

function Scratch({ project, intent }: { project: string; intent: DrawIntent }) {
  const reader = planFor(project);
  useEffect(() => reader.listen(), [reader]);
  const page = reader.page,
    parts = page?.items.filter((i) => i.element.body.kind === 'part') ?? [];
  const [part, select] = useState(''),
    [partName, namePart] = useState('');
  const at = part || parts[0]?.element.key;
  const [strokes, put] = useState<Stroke[]>([]),
    [color, ink] = useState(0),
    [names, name] = useState<string[]>([]);
  const [more, setMore] = useState<string[]>([]);
  const palette = [
    ...colors.map((c) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--sketch-' + c)
        .trim(),
    ),
    ...more,
  ];
  const pointer = useRef<number | undefined>(undefined),
    [drawing] = useState(uuid7),
    [thought] = useState(uuid7);
  const [caption, describe] = useState(intent.draft),
    [busy, wait] = useState(false),
    [error, say] = useState('');
  const [saved, keep] = useState<{ picture: PlanPicture; at: string }>();
  const component = (i: number) => colors[i] ?? palette[i]!;
  const used = palette.map((_, i) => i).filter((i) => strokes.some((s) => s.color === i));
  const point = (e: PointerEvent, el: SVGSVGElement): [number, number] => {
    const matrix = el.getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return [Math.round(Math.max(0, Math.min(640, p.x))), Math.round(Math.max(0, Math.min(400, p.y)))];
  };
  const submit = async (send: boolean) => {
    if (!page || busy) return;
    wait(true);
    say('');
    try {
      let sketch = saved;
      if (!sketch) {
        let rev = page.rev,
          owner = at;
        if (!owner) {
          const title = partName.trim();
          if (!title) throw new Error('The sketch needs a part.');
          owner = newKey(
            page.items.map((i) => i.element),
            'part',
            title,
          );
          rev = (
            await call('plan.change', {
              project_id: project,
              if_rev: rev,
              edit: {
                kind: 'write',
                after: null,
                element: {
                  body: { kind: 'part' },
                  key: owner,
                  name: title,
                  text: title,
                  pictures: [],
                },
              },
            })
          ).rev;
        }
        const groups = used.map((i) => {
          const label = names[i]?.trim() || 'Unnamed ' + component(i) + ' component';
          return (
            '<g stroke="' +
            palette[i] +
            '"><title>' +
            escape(label) +
            '</title>' +
            strokes
              .filter((s) => s.color === i)
              .map((s) => '<path d="' + line(s) + '"/>')
              .join('') +
            '</g>'
          );
        });
        const svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><title>' +
          escape(caption) +
          '</title>' +
          groups.join('') +
          '</svg>';
        const picture = await call('picture.draw', {
          project_id: project,
          if_rev: rev,
          drawing,
          at: owner,
          svg,
          sentence: caption.trim(),
        });
        sketch = { picture, at: owner };
        keep(sketch);
      }
      if (send) {
        const unnamed = used.filter((i) => !names[i]?.trim()).map(component);
        // “The picture panel”: the format example points at the first unnamed
        // colour in this scratch, so copying the example still asks about that component.
        const anchor = strokes.find(s => component(s.color) === unnamed[0])?.points[0];
        const pointExample = {
          kind: 'Misread', x: anchor ? Math.round(anchor[0] / 6.4) : 50,
          y: anchor ? Math.round(anchor[1] / 4) : 50,
          question: unnamed.length ? 'What does the ' + unnamed[0] + ' component mean?' : 'Which label belongs here?',
          answers: [],
        };
        const text = [
          'Draw back the scratch at ' + sketch.picture.file + ' on ' + sketch.at + '. ' + sketch.picture.sentence,
          'Original scratch file: ' + JSON.stringify(assetPath(project, sketch.picture.file)),
          'Read the SVG paths and component titles. Keep each component’s colour.',
          unnamed.length ? 'Make the first numbered point ask what the ' + unnamed.join(', ') + ' component means.' : '',
          'Write the clean SVG to a new file in the root of your working copy. The original scratch and .tasktap/project are read-only for agents.',
          'Run tasktap project show <your-new-file.svg> --at ' + sketch.at + ' --says "<what the drawing shows>" to post the drawing beside this terminal.',
          'Example of the required SVG markup: <metadata id="tasktap-points">' + JSON.stringify([pointExample]) + '</metadata>. Place each point on its component in the new drawing.',
          'Use <metadata id="tasktap-points"> inside the SVG, with a JSON array of numbered points as its text. Each point has kind ("Misread", "Made up" or "Left out"), x and y as percentages of the drawing, question, and answers (an array of choices, or [] for free text). Wait for agreement.',
        ]
          .filter(Boolean)
          .join('\n');
        const session = intent.current && records.sessions.get(intent.current);
        await call('thought.capture', {
          id: thought,
          text,
          source: 'typed',
          strokes: [],
          project_id: project,
          ...(session && session.project_id === project && !intent.agent
            ? { session_id: session.id }
            : { agent: intent.agent, ...intent.local, weight: intent.weight }),
        });
      }
      if (intent === cap && cap.draft === caption) cap.draft = '';
      dismiss();
      show(project);
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  };
  return (
    <div class="scratch-pad">
      <label class="draw-field">
        Part
        {parts.length ? (
          <select aria-label="Part" value={at} disabled={!!saved} onChange={(e) => select(e.currentTarget.value)}>
            {parts.map((i) => (
              <option value={i.element.key}>{i.element.name}</option>
            ))}
          </select>
        ) : (
          <input placeholder="Part name" value={partName} onInput={(e) => namePart(e.currentTarget.value)} />
        )}
      </label>
      <div class="picture-tools">
        <b>You draw</b>
        <div class="draw-palette">
          {palette.map((c, i) => (
            <button
              class="ink"
              style={{ background: c }}
              aria-pressed={i === color}
              aria-label={'Draw in ' + component(i)}
              onClick={() => ink(i)}
            />
          ))}
          <label class="ink-add" title="Add component colour">
            +
            <input
              aria-label="Add component colour"
              type="color"
              onChange={(e) => {
                const c = e.currentTarget.value,
                  found = palette.indexOf(c);
                if (found >= 0) ink(found);
                else {
                  setMore([...more, c]);
                  ink(palette.length);
                }
              }}
            />
          </label>
        </div>
        <button class="btn" disabled={!strokes.length || !!saved || busy} onClick={() => put(strokes.slice(0, -1))}>
          Undo stroke
        </button>
      </div>
      <svg
        class="scratch-ink"
        viewBox="0 0 640 400"
        aria-label="Scratch pad"
        fill="none"
        stroke-width="3"
        stroke-linejoin="round"
        stroke-linecap="round"
        onPointerDown={(e) => {
          if (saved || busy || e.button !== 0 || pointer.current !== undefined) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          put([...strokes, { color, points: [point(e, e.currentTarget)] }]);
        }}
        onPointerMove={(e) => {
          if (pointer.current !== e.pointerId) return;
          const p = point(e, e.currentTarget);
          put((prev) => {
            const last = prev.at(-1)!;
            if (String(last.points.at(-1)) === String(p)) return prev;
            return [...prev.slice(0, -1), { ...last, points: [...last.points, p] }];
          });
        }}
        onLostPointerCapture={() => {
          pointer.current = undefined;
        }}
      >
        {strokes.map((s) => (
          <path d={line(s)} stroke={palette[s.color]} />
        ))}
      </svg>
      <div class="draw-legend">
        {used.map((i) => (
          <label key={i}>
            <i style={{ background: palette[i] }} />
            <input
              aria-label={'Name the ' + component(i) + ' component'}
              placeholder="Component name"
              value={names[i] ?? ''}
              disabled={!!saved}
              onInput={(e) => {
                const next = [...names];
                next[i] = e.currentTarget.value;
                name(next);
              }}
            />
          </label>
        ))}
      </div>
      <label class="draw-field">
        What the sketch shows
        <input value={caption} disabled={!!saved} onInput={(e) => describe(e.currentTarget.value)} />
      </label>
      {(error || reader.error) && <p role="alert">{error || reader.error}</p>}
      <div class="picture-tools">
        {[false, true].map((send) => (
          <button
            class={send ? 'key' : 'btn'}
            disabled={!page || busy || !strokes.length || !caption.trim() || (!at && !partName.trim())}
            onClick={() => void submit(send)}
          >
            {send ? 'Ask for a draw-back' : 'Save sketch'}
          </button>
        ))}
      </div>
    </div>
  );
}
