import { Difference } from './delivery.tsx';
import { LiveMarks } from './live-work.tsx';
import { Failed, Loading } from '../signs/index.tsx';
// “The picture panel”: the preview and the Project page read the same asset. “Realignment”: a picture an agent
// shows holds at once on its element with the agent's mark. Its numbered points are the agent's annotations; the
// person may settle one as a decision or change the drawing view, and nothing waits for either.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { BoardItem, DrawingView, PlanPage, PlanPicture, Preview } from '../../../core/proto/protocol.ts';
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
import { Drawing } from '../drawings/index.tsx';
import { pictureFile, pinnedFile } from './board-scope.ts';
import { Key } from '../craft/index.tsx';
import { PictureZoom } from './picture-zoom.tsx';
import { readDocument } from './document-read.ts';
import { onPart } from './part-glance.ts';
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
  const text = (xml.getElementById('align52-points') ?? xml.querySelector('metadata > align52-points'))?.textContent;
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

function Recording({ url, visit }: { url: string; visit?: Visit }) {
  const video = useRef<HTMLVideoElement>(null);
  return <div class="picture-recording"><video ref={video} preload="auto" playsInline src={url} />
    {visit && <PictureKey visit={visit} />}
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

type Visit = { project: string; at: string; picture: PlanPicture; snapshot?: string };
type OpenPicture = (visit: Visit, trigger: HTMLButtonElement, neighbours?: PlanPicture[]) => void;
const PictureVisits = createContext<OpenPicture | null>(null);

function PictureKey({ visit, neighbours }: { visit: Visit; neighbours?: PlanPicture[] }) {
  const open = useContext(PictureVisits);
  return open && <button type="button" class="open-plan-picture" aria-label={(pictureFile(visit.picture.file) ? 'Open picture: ' : 'Open file: ') + (visit.picture.sentence || filename(visit.picture.file))}
    onClick={e => { e.stopPropagation(); open(visit, e.currentTarget, neighbours); }} />;
}

/** A picture's face. `sized` hears the size the picture takes at its own density, in CSS pixels, once it is known. */
type FaceProps = {
  project: string;
  picture: PlanPicture;
  rev: number;
  inspect?: string;
  neighbours?: PlanPicture[];
  sized?: (size: { w: number; h: number }) => void;
  /** A full canvas face reports read failures and offers its own retry. */
  told?: (read: { error: string; reload: () => void; written?: number }) => void;
  /** Passive observation of the file's write time without taking over error rendering. */
  onWritten?: (written?: number) => void;
};

/** A thumbnail without pixels keeps its cell and identifies the original file. */
function PinSign({ file, missing = false }: { file: string; missing?: boolean }) {
  const name = filename(file), dot = name.lastIndexOf('.');
  return <span class="pin-sign" role="img" aria-label={(missing ? 'Unavailable picture: ' : 'File: ') + name}>
    <Drawing name={missing ? 'picture' : 'note'}/>
    {dot > 0 && <small>{name.slice(dot + 1).toUpperCase()}</small>}
  </span>;
}

export function FacePicture(props: FaceProps) {
  const { picture, project, inspect, neighbours } = props;
  if (!pictureFile(picture.file)) return <figure class="face-art" data-picture={picture.file} data-format="file">
    <PinSign file={picture.file}/>
    {inspect !== undefined && <PictureKey visit={{ project, at: inspect, picture }} neighbours={neighbours}/>}
  </figure>;
  return <MediaFace key={project + '/' + picture.file} {...props}/>;
}

/** A small, passive preview beside a pin's words. The row owns pointer and keyboard input. */
export function PinThumbnail({ page, item, class: name }: { page: PlanPage; item: BoardItem; class?: string }) {
  const file = pinnedFile(item);
  return file ? <span class={'pin-thumbnail' + (name ? ' ' + name : '')} inert><FacePicture project={page.project_id} rev={page.rev}
    picture={{ file, sentence: item.pin!.says }}/></span> : null;
}

function MediaFace({ project, picture, rev, sized, told, onWritten, inspect, neighbours }: FaceProps) {
  const { asset, error, reload, unreadable, written } = useAsset(project, picture, rev);
  useLayoutEffect(() => told?.({ error, reload, written }), [error, written]);
  useLayoutEffect(() => { if (written !== undefined) onWritten?.(written); }, [written]);
  useLayoutEffect(() => { if (inspect !== undefined && asset?.kind === 'html') sized?.({ w: 960, h: 600 }); }, [asset]);
  const [decoded, setDecoded] = useState<string>();
  const own = (e: Event) => {
    const img = e.currentTarget as HTMLImageElement, d = inspect === undefined ? asset?.density ?? 1 : 1;
    const s = asset?.size ?? (img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth / d, h: img.naturalHeight / d } : undefined);
    setDecoded(asset?.url);
    if (s) sized?.(s);
  };
  return <figure class="face-art" data-picture={picture.file} data-format={asset?.kind} data-density={asset?.density} data-picture-state={error ? 'error' : !asset ? 'loading' : 'ready'}>
    {error ? (told ? null : <PinSign file={picture.file} missing/>) : !asset ? <Loading /> :
      asset.kind === 'video' ? (inspect === undefined ? <Recording url={asset.url!}/> : <video preload="metadata" playsInline src={asset.url} onLoadedMetadata={e => sized?.({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} />) :
      asset.kind === 'html' ? <div inert><SealedFrame thumbnail html={asset.text!} title={picture.sentence}/></div> :
      asset.url && (asset.url.startsWith('blob:') || asset.kind === 'thumbnail') ? <img alt={picture.sentence} src={asset.url} style={{ visibility: decoded === asset.url ? undefined : 'hidden' }} onError={unreadable} onLoad={own}/> : <PinSign file={picture.file} missing/>}
    {(asset || error) && inspect !== undefined && <PictureKey visit={{ project, at: inspect, picture }} neighbours={neighbours} />}
  </figure>;
}

/** Inline drawings use their intrinsic proportions, including the layout viewport of a sealed HTML mockup. */
export function WholePicture({ project, rev, picture, at, neighbours, keep }: {
  project: string; rev: number; picture: PlanPicture; at: string; neighbours?: PlanPicture[]; keep?: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number }>();
  useLayoutEffect(() => keep?.(), [size]);
  return <div class="doc-picture" data-sized={size ? '' : undefined} data-own={size && size.w + 'x' + size.h}
    style={size && { width: size.w + 'px', aspectRatio: size.w + ' / ' + size.h }}>
    <FacePicture project={project} rev={rev} picture={picture} inspect={at} neighbours={neighbours} sized={setSize} />
  </div>;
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
  agent, inPad, inspect = false,
}: {
  project: string;
  at: string;
  picture: PlanPicture;
  rev?: number;
  snapshot?: string;
  review?: boolean;
  agent?: string;
  inPad?: boolean;
  inspect?: boolean;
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
  const visit = !inspect && !inPad && !review ? { project, at, picture, snapshot } : undefined;
  // The person may move a written drawing to another view of its part; the write holds at once.
  const moveTo = (next: DrawingView) => page && onPart && run(() =>
    writePlan(project, { kind: 'picture', at, picture: { ...onPart, view: next } }, page.rev));
  const image = asset?.url && (
    <span class="picture-image">
      <img src={asset.url} alt={picture.sentence} onError={() => say('The picture could not be displayed.')} />
      {visit && <PictureKey visit={visit} />}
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
      case 'html': {
        const frame = <SealedFrame html={asset.text!} title={picture.sentence} />;
        content = visit ? <div class="picture-media">{frame}<PictureKey visit={visit} /></div> : frame;
        break;
      }
      case 'local':
        content = <LocalProject address={asset.url!} />;
        break;
      case 'shader':
        content = <Shader source={asset.text!} />;
        break;
      case 'video':
        content = <Recording url={asset.url!} visit={visit} />;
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
      {inspect && asset && ['png', 'jpeg', 'webp', 'gif', 'svg', 'video', 'html', 'thumbnail'].includes(asset.kind)
        ? <InspectMedia key={asset.url ?? picture.file} asset={asset} picture={picture} />
        : content}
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

function InspectMedia({ asset, picture }: { asset: Asset; picture: PlanPicture }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(asset.size ?? (asset.kind === 'html' ? { w: 960, h: 600 } : undefined));
  if (failed) return <Failed>This picture could not be displayed.</Failed>;
  const content = asset.kind === 'html' ? <div inert><SealedFrame html={asset.text!} title={picture.sentence} /></div>
    : asset.kind === 'video' ? <video ref={video} playsInline preload="metadata" src={asset.url} onError={() => setFailed(true)}
        onLoadedMetadata={e => setSize({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} />
    : <img alt={picture.sentence} draggable={false} src={asset.url} onError={() => setFailed(true)}
        onLoad={e => { if (!asset.size) setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }); }} />;
  return <><PictureZoom own={size ?? { w: 1, h: 1 }}>{content}</PictureZoom>
    {asset.kind === 'video' && <MediaKeys media={video} kind="video" />}</>;
}

/** Both a terminal placement and a picture opened from the plan occupy the workspace's picture panel. */
function PicturePanel({ id, title, header, children, keys }: { id?: string; title: string; header?: ComponentChildren;
  keys?: (e: KeyboardEvent) => void; children: ComponentChildren }) {
  return <div class="picture-panel pv" data-preview={id} role="tabpanel" aria-label={title} onKeyDown={keys}>
    {header}
    <div class="pv-b" tabIndex={-1}>{children}</div>
  </div>;
}

export function PictureWorkspace({ scope, children }: { scope?: string; children: ComponentChildren }) {
  const [view, show] = useState<{ visit: Visit; pictures: PlanPicture[]; index: number; scope?: string }>();
  const origin = useRef<{ key: HTMLElement; port: HTMLElement | null; top: number; strip: HTMLElement | null; left: number } | undefined>(undefined);
  const panel = useRef<HTMLDivElement>(null);
  const open: OpenPicture = (visit, key, neighbours) => {
    const page = planFor(visit.project).page;
    const owner = page?.items.find(i => i.element.key === visit.at)?.element;
    const chapter = page && readDocument(page).find(c => c.key === visit.at || c.keys.includes(visit.at) || owner && onPart(owner, c.key, page.items));
    const ordered = chapter?.sections.flatMap(s => s.blocks.flatMap(b => {
      if (b.kind === 'picture') return [{ file: b.file, sentence: b.sentence }];
      return 'element' in b ? b.element.pictures : [];
    })) ?? [];
    const pictures = new Map<string, PlanPicture>();
    if (!visit.snapshot) for (const p of [...(neighbours ?? []), ...ordered, ...(owner?.pictures ?? [])]) pictures.set(p.file, p);
    pictures.set(visit.picture.file, visit.picture);
    const list = [...pictures.values()];
    const port = key.closest<HTMLElement>('.project-page, .result-pane');
    const strip = key.closest<HTMLElement>('.picture-strip');
    origin.current = { key, port, top: port?.scrollTop ?? 0, strip, left: strip?.scrollLeft ?? 0 };
    show({ visit, pictures: list, index: list.findIndex(p => p.file === visit.picture.file), scope });
  };
  const active = view && view.scope === scope ? view : undefined;
  useLayoutEffect(() => {
    if (view && view.scope !== scope) {
      origin.current = undefined;
      show(undefined);
      return;
    }
    if (active) {
      panel.current?.querySelector<HTMLElement>('.picture-panel > .pv-b')?.focus({ preventScroll: true });
      return;
    }
    if (!origin.current) return;
    const { key, port, top, strip, left } = origin.current;
    origin.current = undefined;
    if (port) port.scrollTop = top;
    if (strip) strip.scrollLeft = left;
    const target = [key, strip, port, panel.current?.querySelector<HTMLElement>('.project-page, .result-pane'), panel.current]
      .find(el => el?.isConnected && el.getClientRects().length);
    if (target) {
      if (target !== key && !target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  }, [active?.visit, scope]);
  const step = (by: number) => show(v => v && ({ ...v, index: Math.max(0, Math.min(v.pictures.length - 1, v.index + by)) }));
  const picture = active?.pictures[active.index];
  return <PictureVisits.Provider value={open}><div ref={panel} class="picture-workspace" data-inspecting={active ? '' : undefined}
    onKeyDownCapture={e => {
      if (active && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); show(undefined); }
    }}>
    {children}
    {active && picture && <PicturePanel title="Picture" keys={e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' || (e.target as Element).matches('input,textarea')) return;
      step(e.key === 'ArrowLeft' ? -1 : 1);
      e.stopPropagation(); e.preventDefault();
    }} header={<header class="picture-navigation"><strong>Picture</strong>
      {active.pictures.length > 1 && <><button class="ib" aria-label="Previous picture" disabled={!active.index} onClick={() => step(-1)}>←</button>
        <span>{active.index + 1} / {active.pictures.length}</span>
        <button class="ib" aria-label="Next picture" disabled={active.index === active.pictures.length - 1} onClick={() => step(1)}>→</button></>}
      <Key onClick={() => show(undefined)}>Close picture</Key></header>}>
      <Picture key={picture.file} {...active.visit} picture={picture} rev={planFor(active.visit.project).page?.rev} inspect />
    </PicturePanel>}
  </div></PictureVisits.Provider>;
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
    <PicturePanel id={p.id} title={p.title}>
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
    </PicturePanel>
  );
}
