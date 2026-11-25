// “The picture panel”: paths in the plan belong to this project. Only an
// explicit local-address file opens a running server. Every other URL is inert.
import type { PicturePanel, PlanPage, PlanPicture, Preview } from '../../../core/proto/protocol.ts';
import type { Stream } from '../client.ts';
import { call, client, records, redraw, serves } from '../page.ts';
import { asAddress } from '../system.ts';

export const filename = (path: string) => path.split(/[\\/]/).at(-1) ?? path;
export function assetPath(project: string, file: string) {
  const folder = records.projects.get(project)?.folder;
  if (!folder || file.split('/').some((s) => !s || s === '.' || s === '..' || /[\\:\0]/.test(s)))
    throw new Error('The picture needs a path in this project.');
  return folder.replace(/[\\/]$/, '') + '/' + file;
}
export const framePath = (base: string, path: string) => base + asAddress(path).split('/').map(encodeURIComponent).join('/');
export function placedFile(project: string, p: Preview) {
  const prefix = records.projects.get(project)?.folder.replaceAll('\\', '/').replace(/\/$/, '') + '/';
  const target = p.target.replaceAll('\\', '/');
  const rel = target.startsWith(prefix) ? target.slice(prefix.length) : '';
  return rel.startsWith('.tasktap/project/scratch/') ? rel : '';
}
// Multiple parts can use the same file. The terminal mark and panel both
// follow the placement that actually opened this row, once per revision.
const placements = new Map<string, { rev: number; value?: PicturePanel | null }>();
export function reviewPlacement(p: Preview) {
  if (!serves('picture.review')) return null;
  const stored = placements.get(p.id);
  if (stored?.rev === p.rev) return stored.value;
  for (const id of placements.keys()) if (!records.previews.has(id)) placements.delete(id);
  const entry: { rev: number; value?: PicturePanel | null } = { rev: p.rev };
  placements.set(p.id, entry);
  void call('picture.review', { id: p.id }).then(
    (value) => {
      entry.value = value;
      redraw();
    },
    () => {
      entry.value = null;
      redraw();
    },
  );
  return undefined;
}
export function entries(page?: PlanPage) {
  return [
    ...(page?.proposals ?? []).flatMap((proposal) => {
      const e = proposal.edit;
      const pictures = e.kind === 'picture' ? [e.picture] : e.kind === 'write' ? e.element.pictures : [];
      return pictures.map((picture) => ({ at: e.kind === 'write' ? e.element.key : e.at, picture, proposal }));
    }),
    ...(page?.items ?? []).flatMap((i) => i.element.pictures.map((picture) => ({ at: i.element.key, picture, proposal: undefined }))),
  ];
}
export function localAddress(text: string): string {
  const value = text.trim().replace(/^\[InternetShortcut\]\s+URL=/i, '');
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.origin === location.origin ||
    url.username ||
    url.password ||
    !(url.hostname === 'localhost' || url.hostname === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(url.hostname))
  ) {
    throw new Error('The running project needs a local address.');
  }
  return url.href;
}
// A gallery can contain more pictures than the core can stream at once.
// Read one at a time in this window, leaving capacity for other windows.
let nextRead = Promise.resolve();
export function readPictureFile<T>(operation: () => Promise<T>) {
  const read = nextRead.then(operation);
  nextRead = read.then(() => {}, () => {});
  return read;
}
export function readAsset(path: string, unless?: string) {
  return readPictureFile(() => readFile(path, unless));
}
async function readFile(path: string, unless?: string) {
  const chunks: Uint8Array[] = [];
  let finish!: (why: string | null) => void;
  const closed = new Promise<string | null>((resolve) => {
    finish = resolve;
  });
  const { file, stream } = await client.read(
    { path, credit: 1 << 20, unless },
    {
      ondata(this: Stream, bytes) {
        chunks.push(bytes);
        this.consumed(bytes.length);
      },
      onclose: finish,
    },
  );
  if (stream && (await closed) !== 'done') throw new Error('The picture could not be read completely.');
  return { file, bytes: stream ? new Blob(chunks as BlobPart[]) : null };
}

const htmlTags = new Set(
  'address article aside b blockquote br button caption code col colgroup dd details div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input label legend li main mark nav ol option p pre section select small span strong style sub summary sup table tbody td textarea tfoot th thead time tr u ul'.split(
    ' ',
  ),
);
const svgTags = new Set(
  'svg g rect circle ellipse path line polyline polygon text tspan defs linearGradient radialGradient stop clipPath'.split(' '),
);
const attrs = new Set(
  'id class style title alt role type value placeholder checked disabled selected open colspan rowspan width height viewBox preserveAspectRatio fill fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity d x y x1 y1 x2 y2 cx cy r rx ry points transform offset stop-color stop-opacity font-size text-anchor'.split(
    ' ',
  ),
);
/** Import layout and CSS from an inert template. Build the frame from allowed
 * nodes so navigation, preloading, focus and embedded documents never enter it.
 * CSP also covers requests made by CSS. No sandbox exceptions are needed. */
export function sealedHTML(source: string) {
  const doc = document.implementation.createHTMLDocument('');
  const template = doc.createElement('template');
  template.innerHTML = source;
  const shell = doc.createElement('div');
  function copy(node: Node, into: Element) {
    if (node.nodeType === Node.TEXT_NODE) {
      into.append(doc.createTextNode(node.textContent ?? ''));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element,
      name = el.localName;
    if (name === 'a' || name === 'html' || name === 'body' || name === 'head') {
      el.childNodes.forEach((n) => copy(n, into));
      return;
    }
    const svg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    if (!(svg ? svgTags : htmlTags).has(name)) return;
    const safe = svg ? doc.createElementNS(el.namespaceURI, name) : doc.createElement(name);
    for (const a of el.attributes) {
      if (
        attrs.has(a.name) ||
        a.name.startsWith('aria-') ||
        (name === 'img' && a.name === 'src' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(a.value))
      )
        safe.setAttribute(a.name, a.value);
    }
    if (name === 'style') {
      // Serializing a style element must never turn its text into markup.
      safe.textContent = (el.textContent ?? '').replace(/</g, '\\3c ');
    } else el.childNodes.forEach((n) => copy(n, safe));
    into.append(safe);
  }
  template.content.childNodes.forEach((n) => copy(n, shell));
  return (
    "<!doctype html><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'\"><style>:root{color-scheme:dark}body{font-family:system-ui}</style>" +
    shell.innerHTML
  );
}

export const scratchPicture = (p: PlanPicture) => /^scratch-[a-f\d-]+\.svg$/i.test(filename(p.file));
