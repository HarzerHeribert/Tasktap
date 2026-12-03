import { Difference } from './delivery.tsx';
import { LiveMarks } from './live-work.tsx';
import { Failed, Loading } from '../signs/index.tsx';
// “The picture panel”: the preview and the Project page read the same asset. “Realignment”: a picture an agent
// shows holds at once on its element with the agent's mark. Its numbered points are the agent's annotations; the
// person may settle one as a decision or change the drawing view, and nothing waits for either.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { DrawingView, PlanPicture, Preview } from '../../../core/proto/protocol.ts';
import { agentName, call } from '../page.ts';
import { mac } from '../system.ts';
import {
  assetPath,
  entries,
  filename,
  framePath,
  localAddress,
  placedFile,
  reviewPlacement,
  readAsset,
  scratchPicture,
  sealedHTML,
} from './picture-data.ts';
import { MediaKeys, AudioPicture, LocalProject, Shader } from './picture-live.tsx';
import { pictureMark } from './picture-marks.ts';
import { planFor, writePlan } from './plan-reader.ts';
import { AuthorMark } from './authored.tsx';
import { MenuChip } from './form.tsx';
import './picture.css';

export const viewNames = { flow: 'Flow', states: 'States', looks: 'Screen drawings' } as const;

type Point = { kind: 'Misread' | 'Made up' | 'Left out'; x: number; y: number; question: string; answers: string[] };
type Group = {
  kind: 'Before and after' | 'States' | 'Examples' | 'Sizes and themes';
  panels: { name: string; html?: string; input?: string; output?: string; frame?: string }[];
};
type Asset = { kind: string; drawingKind?: string; view?: DrawingView; url?: string; text?: string; points?: Point[]; pointError?: string; hash?: string; group?: Group;
  /** A drawing's own size in CSS pixels, from its width and height or its view box. */
  size?: { w: number; h: number };
  /** Pixels per CSS pixel: 2 for a picture taken at double density, as its file says (a PNG's pHYs, a JPEG's JFIF
   *  density) or its name (`@2x`). */
  density?: number };
/** “Same page”, readable at every zoom: how many of a picture's pixels make one CSS pixel. */
export function densityOf(bytes: Uint8Array, name: string) {
  const named = /@([23])x\.[a-z]+$/i.exec(name);
  if (named) return Number(named[1]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fromDpi = (dpi: number) => (dpi >= 108 ? Math.min(3, Math.round(dpi / 72)) : 1);
  // PNG: the pHYs chunk, in pixels per metre, before the image data.
  if (bytes.length > 24 && view.getUint32(0) === 0x89504e47) {
    for (let at = 8; at + 8 <= bytes.length; ) {
      const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
      if (type === 'IDAT' || type === 'IEND') break;
      if (type === 'pHYs' && length >= 9 && bytes[at + 16] === 1) return fromDpi(view.getUint32(at + 8) * 0.0254);
      at += 12 + length;
    }
    return 1;
  }
  // JPEG: the JFIF header's density, in dots per inch.
  if (bytes.length > 18 && view.getUint16(0) === 0xffd8 && view.getUint16(2) === 0xffe0 && String.fromCharCode(...bytes.subarray(6, 11)) === 'JFIF\0')
    return bytes[13] === 1 ? fromDpi(view.getUint16(14)) : 1;
  return 1;
}
/** An SVG's own size in CSS pixels: its width and height, else its view box. */
function svgSize(root: Element) {
  const px = (v: string | null) => (v && /^\s*[\d.]+(px)?\s*$/.test(v) ? parseFloat(v) : NaN);
  const box = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  let w = px(root.getAttribute('width')), h = px(root.getAttribute('height'));
  const ratio = box && box.length === 4 && box[2]! > 0 && box[3]! > 0 ? box[3]! / box[2]! : NaN;
  if (!(w > 0) && h > 0 && ratio) w = h / ratio;
  if (!(h > 0) && w > 0 && ratio) h = w * ratio;
  if (!(w > 0) || !(h > 0)) [w, h] = box && ratio ? [box[2]!, box[3]!] : [NaN, NaN];
  return w > 0 && h > 0 ? { w, h } : undefined;
}
const formats = ['Before and after', 'States', 'Examples', 'Sizes and themes'];
// WebKit can draw a PDF page as an image even on hosts where its embedded reader paints blank.
function PdfPicture({ url, title }: { url: string; title: string }) {
  const [preview, setPreview] = useState(mac);
  const [reader, setReader] = useState(false);
  if (!preview) return <iframe title={title} src={url} />;
  return <div class="picture-pdf">
    {reader ? <iframe title={title} src={url} /> :
      <img alt={title} src={url} onError={() => setPreview(false)} />}
    <button type="button" class="btn" onClick={() => setReader(!reader)}>{reader ? 'First page' : 'Read document'}</button>
  </div>;
}
function groupOf(source: string): Group {
  const g = JSON.parse(source);
  if (
    !formats.includes(g.kind) ||
    !Array.isArray(g.panels) ||
    !g.panels.length ||
    !g.panels.every(
      (p: Group['panels'][number]) =>
        p &&
        typeof p.name === 'string' &&
        (typeof p.html === 'string' || (typeof p.input === 'string' && typeof p.output === 'string')),
    )
  )
    throw new Error('The picture needs named panels with HTML or an input and output.');
  return {
    ...g,
    panels: g.panels.map((p: Group['panels'][number]) => ({ ...p, html: p.html === undefined ? undefined : sealedHTML(p.html) })),
  };
}
function pointsOf(xml: Document): Point[] {
  // “The picture panel”: agents use an id on SVG metadata or a named child inside it.
  // Both carry the same numbered questions and must pass the same schema.
  const text = (xml.getElementById('tasktap-points') ?? xml.querySelector('metadata > tasktap-points'))?.textContent;
  if (!text) return [];
  const points = JSON.parse(text);
  if (
    !Array.isArray(points) ||
    !points.every(
      (p) =>
        p &&
        ['Misread', 'Made up', 'Left out'].includes(p.kind) &&
        [p.x, p.y].every((n) => typeof n === 'number' && n >= 0 && n <= 100) &&
        typeof p.question === 'string' &&
        p.question.trim() &&
        Array.isArray(p.answers) &&
        p.answers.every((a: unknown) => typeof a === 'string' && a.trim()),
    )
  )
    throw new Error('The numbered points in this drawing could not be read.');
  return points;
}
function useAsset(project: string, picture: PlanPicture, rev?: number, snapshot?: string) {
  const [attempt, retry] = useState(0);
  const [readyAt, ready] = useState<number>(),
    [asset, set] = useState<Asset>(),
    [error, say] = useState('');
  const previous = useRef<{ path?: string; stamp?: string; url?: string }>({});
  useEffect(() => {
    let live = true;
    const read = async () => {
      const path = snapshot ?? assetPath(project, picture.file),
        ext = filename(path).split('.').pop()?.toLowerCase();
      if (previous.current.path !== path) {
        set(undefined);
        say('');
      }
      const { file, bytes } = await readAsset(path, previous.current.path === path ? previous.current.stamp : undefined);
      if (!live) return;
      if (!bytes && previous.current.path === path && previous.current.stamp === file.stamp) {
        ready(rev);
        return;
      }
      const stamp = file.stamp;
      // An in-place edit has the same filename. Give the system viewer its new
      // version too, without restarting a recording on unrelated plan edits.
      const url = async (mode: string) =>
        framePath((await call('host.frame', {})).base, path) + '?' + mode + '&v=' + encodeURIComponent(stamp);
      let result: Asset;
      if (['mp4', 'mov', 'webm', 'm4v', 'mp3', 'wav', 'm4a', 'flac', 'ogg'].includes(ext ?? '')) {
        result = { kind: ['mp4', 'mov', 'webm', 'm4v'].includes(ext!) ? 'video' : 'audio', url: await url('media') };
      } else {
        if (file.cut) throw new Error('The picture exceeds the text preview limit.');
        if (file.kind === 'other' || (mac && ['rtf', 'obj', 'dae', 'usdz'].includes(ext ?? '')))
          result = mac ? { kind: 'thumbnail', url: await url('thumbnail') } : { kind: 'unsupported' };
        else if (!bytes) throw new Error('The picture could not be read.');
        else if (file.kind === 'pdf') result = { kind: 'pdf', url: await url('pdf') };
        else if (['png', 'jpeg', 'webp', 'gif', 'svg'].includes(file.kind)) {
          const type = 'image/' + (file.kind === 'svg' ? 'svg+xml' : file.kind);
          let points: Point[] = [], pointError: string | undefined;
          let drawingKind: string | undefined, view: DrawingView | undefined, size: Asset['size'];
          const density = file.kind === 'svg' ? 1 : densityOf(new Uint8Array(await bytes.slice(0, 65536).arrayBuffer()), path);
          if (file.kind === 'svg') {
            const xml = new DOMParser().parseFromString(await bytes.text(), 'image/svg+xml');
            const root = xml.documentElement;
            size = svgSize(root);
            drawingKind = root.getAttribute('data-kind')?.trim() || undefined;
            const proposed = root.getAttribute('data-view')?.toLowerCase();
            view = proposed && Object.hasOwn(viewNames, proposed) ? proposed as DrawingView :
              drawingKind?.toLowerCase() === 'screen' ? 'looks' : drawingKind?.toLowerCase().includes('states') ? 'states' : 'flow';
            try { points = pointsOf(xml); }
            catch { pointError = 'The drawing’s numbered points could not be read.'; }
          }
          const digest = points.length
            ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer())), (b) =>
                b.toString(16).padStart(2, '0'),
              ).join('')
            : '';
          result = { kind: file.kind, drawingKind, view, points, pointError, hash: digest, size, density, url: URL.createObjectURL(bytes.slice(0, bytes.size, type)) };
        } else {
          const text = new TextDecoder(file.encoding ?? 'utf-8').decode(await bytes.arrayBuffer());
          if (file.kind === 'html') result = { kind: 'html', text: sealedHTML(text) };
          else if (ext === 'url') result = { kind: 'local', url: localAddress(text) };
          else if (ext === 'frag' || ext === 'glsl') result = { kind: 'shader', text };
          else if (path.endsWith('.picture.json')) result = { kind: 'group', group: groupOf(text) };
          else result = { kind: 'text', text };
        }
      }
      if (!live) {
        if (result.url?.startsWith('blob:')) URL.revokeObjectURL(result.url);
        return;
      }
      if (previous.current.url?.startsWith('blob:')) URL.revokeObjectURL(previous.current.url);
      previous.current = { path, stamp, url: result.url };
      say('');
      set(result);
      ready(rev);
    };
    read().catch((e) => {
      if (live) {
        say(e.message);
        set(undefined);
        previous.current.stamp = undefined;
      }
    });
    return () => {
      live = false;
    };
  }, [project, picture.file, rev, snapshot, attempt]);
  useEffect(
    () => () => {
      if (previous.current.url?.startsWith('blob:')) URL.revokeObjectURL(previous.current.url);
    },
    [],
  );
  const unreadable = () => {
    previous.current.stamp = undefined;
    say('The picture could not be displayed.');
    set(undefined);
  };
  // When the file was last written: its stamp is the time in nanoseconds and the size, in hexadecimal (core/src/files.rs).
  const ms = parseInt(previous.current.stamp?.split('-')[0] ?? '', 16) / 1e6;
  const written = ms > 1e12 && ms < 8.64e15 ? ms : undefined;
  return { asset, error, readyAt, unreadable, written, reload: () => retry(n => n + 1) };
}

export function SealedFrame({ html, title, thumbnail }: { html: string; title: string; thumbnail?:boolean }) {
  return <iframe class="picture-frame" title={title} scrolling={thumbnail ? "no" : undefined} sandbox="" referrerpolicy="no-referrer" srcDoc={html} />;
}

function Recording({url}: {url:string}) {
  const video=useRef<HTMLVideoElement>(null);
  return <div class="picture-recording"><video ref={video} preload="auto" playsInline src={url}/>
    <MediaKeys media={video} kind="video"/></div>;
}

function Transcript({ text }: { text: string }) {
  let color = '',
    bold = false;
  return (
    <pre>
      {text.split(/(\x1b\[[\d;]*m)/).map((s, i) => {
        if (!s.startsWith('\x1b['))
          return (
            <span key={i} style={{ color, fontWeight: bold ? 'bold' : undefined }}>
              {s}
            </span>
          );
        for (const n of s.slice(2, -1).split(';').map(Number)) {
          if (!n || n === 39) color = '';
          if (!n || n === 22) bold = false;
          if (n === 1) bold = true;
          if (n >= 30 && n <= 37)
            color = [
              'var(--fg3)',
              'var(--fail)',
              'var(--sketch-green)',
              'var(--asks)',
              'var(--sketch-blue)',
              'var(--sketch-pink)',
              'var(--accent)',
              'var(--fg)',
            ][n - 30]!;
        }
        return null;
      })}
    </pre>
  );
}

/** A picture's face. `sized` hears the size the picture takes at its own density, in CSS pixels, once it is known. */
export function FacePicture({ project, picture, rev, sized, told }: { project: string; picture: PlanPicture; rev: number; sized?: (size: { w: number; h: number }) => void;
  /** “Craft”: the face that shows this picture says itself that it cannot be read, and when its file was written. */
  told?: (read: { error: string; reload: () => void; written?: number }) => void }) {
  const { asset, error, reload, unreadable, written } = useAsset(project, picture, rev);
  useLayoutEffect(() => told?.({ error, reload, written }), [error, written]);
  const own = (e: Event) => {
    const img = e.currentTarget as HTMLImageElement, d = asset?.density ?? 1;
    const s = asset?.size ?? (img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth / d, h: img.naturalHeight / d } : undefined);
    if (s) sized?.(s);
  };
  return <figure class="face-art" data-picture={picture.file} data-format={asset?.kind} data-density={asset?.density}>
    {error ? (told ? null : <Failed as="span">{error} <button class="btn" onClick={e=>{e.stopPropagation();reload();}}>Read picture again</button></Failed>) : !asset ? <Loading /> :
      asset.kind === 'video' ? <Recording url={asset.url!}/> :
      asset.kind === 'html' ? <div inert><SealedFrame thumbnail html={asset.text!} title={picture.sentence}/></div> :
      <img alt={picture.sentence} src={asset.url} onError={unreadable} onLoad={sized ? own : undefined}/>}
  </figure>;
}

export function Pictures({ pictures, project, at, rev, review }: { pictures: PlanPicture[]; project: string; at: string; rev: number; review?: boolean }) {
  return <>{pictures.map(p => <Picture key={p.file} project={project} at={at} rev={rev} picture={p} review={review}/>)}</>;
}

export function Picture({
  project,
  at,
  picture,
  rev,
  review = false,
  snapshot,
  agent, inPad,
}: {
  project: string;
  at: string;
  picture: PlanPicture;
  rev?: number;
  snapshot?: string;
  review?: boolean;
  agent?: string;
  inPad?: boolean;
}) {
  const { asset, error, reload } = useAsset(project, picture, rev, snapshot);
  const [failure, say] = useState(''),
    [busy, wait] = useState(false),
    [typed, type] = useState<Record<number, string>>({});
  const [scratch, toggle] = useState(false);
  const [editingPoint, editPoint] = useState<number | null>(null);
  const page = planFor(project).page,
    mark = !snapshot && pictureMark(project, at, picture);
  const owner = page?.items.find((i) => i.element.key === at);
  const onPart = owner?.element.pictures.find((p) => p.file === picture.file && p.sentence === picture.sentence);
  const classify = owner?.element.body.kind === 'part' && asset?.kind === 'svg' && (inPad || !!asset.drawingKind || !!picture.view);
  const view = onPart?.view ?? picture.view ?? asset?.view ?? 'flow';
  const points = asset?.points ?? [];
  const pointKey = (i: number) => 'decided/' + at.replaceAll('/', '-') + '-' + asset?.hash + '-' + (i + 1);
  const decision = (i: number) => page?.items.find((p) => p.element.key === pointKey(i))?.element.text;
  const author = owner?.element.author ?? (agent ? { kind: 'agent' as const, agent } : undefined);
  const original = owner?.element.pictures.filter(scratchPicture).at(-1);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    wait(true);
    say('');
    try {
      await fn();
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  };
  const settle = (i: number, answer: string) =>
    page &&
    run(() =>
      writePlan(project, {
        kind: 'write',
        after: null,
        element: { key: pointKey(i), name: points[i]!.question, text: answer, body: { kind: 'decision', at }, pictures: [] },
      }, page.rev).then(() => editPoint(null)),
    );
  // The person may move a written drawing to another view of its part; the write holds at once.
  const moveTo = (next: DrawingView) => page && onPart && run(() =>
    writePlan(project, { kind: 'picture', at, picture: { ...onPart, view: next } }, page.rev));
  const image = asset?.url && (
    <span class="picture-image">
      <img src={asset.url} alt={picture.sentence} onError={() => say('The picture could not be displayed.')} />
      {review &&
        points.map((p, i) => (
          <a
            href={'#point-' + i}
            class="picture-pin"
            style={{ left: p.x + '%', top: p.y + '%' }}
            onClick={(e) => {
              e.preventDefault();
              e.currentTarget
                .closest('figure')
                ?.querySelector<HTMLElement>(`[data-point="${i}"] button, [data-point="${i}"] input`)
                ?.focus();
            }}
          >
            {i + 1}
          </a>
        ))}
    </span>
  );
  let content;
  if (scratch && original) content = <Picture project={project} at={at} rev={rev} picture={original} />;
  else if (!asset)
    content = error ? <Failed>{error} <button class="btn" onClick={reload}>Read picture again</button></Failed> : <Loading label="Reading picture" />;
  else
    switch (asset.kind) {
      case 'html':
        content = <SealedFrame html={asset.text!} title={picture.sentence} />;
        break;
      case 'local':
        content = <LocalProject address={asset.url!} />;
        break;
      case 'shader':
        content = <Shader source={asset.text!} />;
        break;
      case 'video':
        content = <Recording url={asset.url!} />;
        break;
      case 'audio':
        content = <AudioPicture url={asset.url!} />;
        break;
      case 'pdf':
        content = <PdfPicture key={asset.url} url={asset.url!} title={picture.sentence} />;
        break;
      case 'text':
        content = <Transcript text={asset.text!} />;
        break;
      case 'unsupported':
        content = <p>No preview for {filename(picture.file)}.</p>;
        break;
      case 'group':
        content = (
          <section aria-label={asset.group!.kind} class="picture-grid">
            {asset.group!.panels.map((p, i) => (
              <section key={i} data-frame={p.frame}>
                <h4>{p.name}</h4>
                {p.html !== undefined ? (
                  <SealedFrame title={p.name} html={p.html} />
                ) : (
                  <dl>
                    <dt>Input</dt>
                    <dd>{p.input}</dd>
                    <dt>Output</dt>
                    <dd>{p.output}</dd>
                  </dl>
                )}
              </section>
            ))}
          </section>
        );
        break;
      default:
        content = image;
    }
  return (
    <figure class={'plan-picture rendered'+(busy ? ' changing' : '')} data-picture={picture.file} data-format={asset?.kind}>
      {!snapshot && <LiveMarks at={picture.file}/>}
      {review && author && author.kind !== 'person' && <div class="picture-by"><AuthorMark author={author}/><span>{author.kind === 'agent' ? agentName(author.agent) : 'Helper'}</span></div>}
      {inPad && asset?.drawingKind && <strong class="drawing-kind">{asset.drawingKind}</strong>}
      {content}
      <figcaption>{picture.sentence}<Difference page={page} file={picture.file}/></figcaption>
      {mark && (
        <p class="picture-mark" role="note">
          Helper — {mark}
        </p>
      )}
      {asset?.pointError && <Failed>{asset.pointError}</Failed>}
      {review &&
        !!asset &&
        !error &&
        !scratch &&
        points.map((p, i) => (
          <div class="picture-point" data-point={i} key={i}>
            <b>{i + 1}</b>
            <strong>{p.kind}</strong>
            <span>{p.question}</span>
            <div class="point-answers">{decision(i) && editingPoint !== i ? (
              <>
                <output>{decision(i)}</output>
                <button type="button" class="btn" onClick={() => {
                  type({ ...typed, [i]: decision(i)! });
                  editPoint(i);
                }}>Change answer</button>
              </>
            ) : p.answers.length ? (
              p.answers.map((answer) => (
                <button
                  type="button"
                  class="btn"
                  aria-pressed={decision(i) === answer}
                  disabled={busy}
                  onClick={() => settle(i, answer)}
                >
                  {answer}
                </button>
              ))
            ) : (
              <>
                <input class="scratch-field" placeholder="Your answer"
                  aria-label={p.question}
                  value={typed[i] ?? ''}
                  onInput={(e) => type({ ...typed, [i]: e.currentTarget.value })}
                />
                <button class="btn" disabled={busy || !typed[i]?.trim()} onClick={() => settle(i, typed[i]!.trim())}>
                  Settle point
                </button>
              </>
            )}</div>
          </div>
        ))}
      {review && (
        <div class="picture-tools">
          {!inPad && !agent && original && original.file !== picture.file && (
            <button class="btn" onClick={() => toggle(!scratch)}>
              {scratch ? 'Drawn back' : 'Your scratch'}
            </button>
          )}
          {classify && onPart && <MenuChip name="Drawing view" value={view}
            options={Object.entries(viewNames).map(([value, label]) => ({value, label}))}
            choose={v => void moveTo(v as DrawingView)}/>}
        </div>
      )}
      {failure && <Failed>{failure}</Failed>}
    </figure>
  );
}

export function PlacedPanel({ p, project }: { p: Preview; project: string }) {
  const reader = planFor(project);
  useEffect(() => reader.listen(), [reader]);
  const file = placedFile(project, p);
  const panel = reviewPlacement(p), placed = panel?.shown;
  const entry =
    panel !== undefined &&
    entries(reader.page).find(
      (e) => e.picture.file === file && (!placed || e.at === placed.at),
    );
  return (
    <div class="picture-panel pv" data-preview={p.id} role="tabpanel" aria-label={p.title}>

      <div class="pv-b" tabIndex={-1}>
        {entry ? (
          <Picture
            key={file + entry.at}
            project={project}
            rev={reader.page?.rev}
            picture={entry.picture}
            at={entry.at}
            review
          />
        ) : reader.page && panel !== undefined ? (
          <p>This picture has no entry in the current plan.</p>
        ) : (
          <Loading />
        )}
      </div>
    </div>
  );
}
