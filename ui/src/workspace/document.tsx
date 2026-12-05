// “Many views”, the Document: the plan read in the morning, from the first part to the last. What belongs to the whole
// project comes first, then every part in the plan's one reading order (document-read.ts): its sentence, what is to be
// built, what it looks like (pictures whole, drawings drawn by the app's own diagram module), its rules with their
// grounds, its assumptions as binding no one, and what is still open. Every paragraph is an entry of the plan: nobody
// writes, versions or approves this text. A selected entry offers one quiet way to itself where it is changed.
//
// The view is calm. An agent's write arrives where it stands (a new entry settles in, a changed sentence shows its
// old words struck, then the new ones) and the reading place never moves: what stands at the top of the view keeps its
// place while anything above it changes. What is new since the person last read stays marked for the whole visit; what
// stood in view for a moment counts as read when the person leaves.
// “Craft”: the writer's mark in the margin says what is new (lit while new, grey once read) in place of the word; where
// an agent writes now, its work sign stands there with “Claude Code writes here” and the clock over the words.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { agentName } from '../page.ts';
import { Glyph } from '../ui.tsx';
import { Diagram } from '../draw/diagram.tsx';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import { WriterMark, authorName } from './writer-mark.tsx';
import { carriedEntry, carry } from './board-selection.ts';
import { showOnBoard } from './board-view.ts';
import { entryOf } from './board-pin.tsx';
import { agentWrote } from './arrivals.ts';
import { canvasOf, choosePartMode, scopeOfKey } from './part-canvas.ts';
import { packageLabels } from './packages.tsx';
import { WholePicture } from './picture.tsx';
import { boardOf, planFor } from './plan-reader.ts';
import { groundOf } from './project-rules.tsx';
import { readDocument, type Block, type Chapter } from './document-read.ts';
import { Clock, Columns, Fact, Shimmer, WorkSign } from '../craft/index.tsx';
import { LivePlaces, doesWords } from './live-work.tsx';
import './document.css';

const HEADINGS: Record<string, string> = { built: 'To be built', looks: 'What it looks like', pinned: 'Pinned', rules: 'Rules', assumed: 'Assumed', open: 'Still open', other: 'More' };
const VISION: Record<string, string> = { 'vision/for-whom': 'For whom', 'vision/done-when': 'Done when', 'vision/left-out': 'Left out' };
const POINT: Record<string, string> = { gap: 'Gap', contradiction: 'Contradiction', assumption: 'Assumption', unclear: 'Unclear' };
const FIELDS = [['not_handling', 'Left out'], ['cleared_first', 'Already settled'], ['pieces_to_reuse', 'Reuse'], ['depends_on', 'Depends on']] as const;
// Timing tokens in draw.css: --draw-dwell (read dwell), --draw-title-strike (old words struck), --draw-title-now (new words).

/** A sentence an agent changed: its old words struck for a moment, then the new ones arriving, and rest. `keep` holds
 *  the reading place in the same frame as each step. */
function Words({ text, arriving, keep }: { text: string; arriving: boolean; keep: () => void }) {
  const last = useRef(text);
  const [phase, setPhase] = useState<{ was: string; now: boolean }>();
  useLayoutEffect(() => {
    if (last.current === text) return;
    const was = last.current;
    last.current = text;
    if (!arriving || !motionAllowed()) return setPhase(undefined);
    const strike = duration('--draw-title-strike');
    setPhase({ was, now: false });
    const next = window.setTimeout(() => setPhase({ was, now: true }), strike);
    const rest = window.setTimeout(() => setPhase(undefined), strike + duration('--draw-title-now'));
    return () => (clearTimeout(next), clearTimeout(rest));
  }, [text]);
  useLayoutEffect(() => keep(), [phase]);
  if (phase && !phase.now) return <s class="arrival-was" data-title-state="was">{phase.was}</s>;
  if (phase?.now) return <span class="arrival-now" data-title-state="now">{text}</span>;
  return <>{text}</>;
}

type Way = { label: string; go: () => void };

export function DocumentView({ project, path, page, open, openList }: {
  project: string; path: ComponentChildren; page: PlanPage; open: (place: string) => void; openList: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  const chapters = readDocument(page);
  const elements = new Map(page.items.map((i) => [i.element.key, i.element]));
  const partName = (key: string) => elements.get(key)?.name ?? key;
  const chosen = carriedEntry(project);
  // Where an agent writes now: the entry it writes at, and the part it writes in.
  const live = useContext(LivePlaces);

  // What is new since the person last read: the service's unseen marks, kept for the whole visit.
  const held = useRef(new Set<string>());
  for (const w of page.unseen ?? []) held.current.add(w.at);
  const isNew = (key: string) => held.current.has(key);

  // An agent's write arriving: the entries it added settle in, the sentences it changed show their change.
  const shown = useRef(page);
  const arrival = useRef<{ added: Set<string>; until: number }>({ added: new Set(), until: 0 });
  if (shown.current !== page) {
    if (agentWrote(shown.current, page)) {
      const was = new Set((shown.current.document ?? []).flatMap((p) => p.entries.map((e) => e.key)));
      const added = new Set((page.document ?? []).flatMap((p) => p.entries.map((e) => e.key)).filter((k) => !was.has(k)));
      arrival.current = { added, until: performance.now() + duration('--draw-title-strike') + duration('--draw-title-now') };
    }
    shown.current = page;
  }
  const arriving = performance.now() < arrival.current.until;

  // The reading place: what stands at the top of the view keeps its place there while anything above it changes size
  // (an arrival, a picture that loads, a sentence that changes). Both engines get the same anchoring by hand.
  const anchor = useRef<{ el: Element; top: number } | undefined>(undefined);
  const keep = useRef<() => void>(() => {});
  const keepNow = useRef(() => keep.current()).current;
  const [current, setCurrent] = useState('');
  const scrollFrame = useRef(0);
  const lastNewKey = useRef('');
  const markTimer = useRef<{ el: HTMLElement; id: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const doc = root.current, port = doc?.closest<HTMLElement>('.project-page');
    if (!doc || !port) return;
    const top = () => port.getBoundingClientRect().top;
    // The outline's part: the last part whose heading stands above the first third of the view.
    const spy = () => {
      const line = top() + port.clientHeight / 3;
      const heads = [...doc.querySelectorAll<HTMLElement>('.doc-part-head')];
      const here = heads.filter((h) => h.getBoundingClientRect().top <= line).at(-1) ?? heads[0];
      setCurrent(here?.parentElement?.dataset.chapter ?? '');
    };
    const pick = () => {
      const edge = top();
      const at = [...doc.querySelectorAll('[data-anchor]')].find((el) => el.getBoundingClientRect().bottom > edge + 1);
      anchor.current = at && { el: at, top: at.getBoundingClientRect().top - edge };
    };
    // The view's own scrolling (to the entry brought here, or to keep the place) is no new reading place: only the
    // person's scroll picks one.
    let own = NaN;
    const scrollBy = (by: number) => { port.scrollTop += by; own = port.scrollTop; };
    keep.current = () => {
      const a = anchor.current;
      if (!a || !a.el.isConnected) return pick();
      const moved = a.el.getBoundingClientRect().top - top() - a.top;
      if (Math.abs(moved) >= 0.5) scrollBy(moved);
    };
    const scrolled = () => {
      spy();
      if (Math.abs(port.scrollTop - own) < 1) return;
      own = NaN;
      pick();
    };
    // The entry the person brought here stands in the middle of the view and is the reading place.
    const brought = chosen ? doc.querySelector<HTMLElement>('[data-entry="' + CSS.escape(chosen) + '"]') : null;
    if (brought) {
      const r = brought.getBoundingClientRect(), p = port.getBoundingClientRect();
      scrollBy(r.top - p.top - Math.max(0, (p.height - r.height) / 2));
      anchor.current = { el: brought, top: brought.getBoundingClientRect().top - top() };
    } else pick();
    spy();
    port.addEventListener('scroll', scrolled, { passive: true });
    const sizes = new ResizeObserver(() => keep.current());
    sizes.observe(doc);
    const cancel = () => cancelAnimationFrame(scrollFrame.current);
    const resized = new ResizeObserver(spy);
    resized.observe(port);
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) port.addEventListener(event, cancel, { passive: true });
    return () => {
      cancel();
      if (markTimer.current) { clearTimeout(markTimer.current.id); delete markTimer.current.el.dataset.arrived; markTimer.current = undefined; }
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) port.removeEventListener(event, cancel);
      port.removeEventListener('scroll', scrolled);
      sizes.disconnect();
      resized.disconnect();
    };
  }, []);
  useLayoutEffect(() => keep.current());

  // An arrival on screen settles in by opacity and a few pixels; with reduced motion it is its end state, marked still
  // for a moment. Nothing moves off screen, and nothing moves at rest.
  useLayoutEffect(() => {
    const doc = root.current, port = doc?.closest('.project-page')?.getBoundingClientRect();
    if (!doc || !port || !arriving) return;
    const fresh = [...doc.querySelectorAll<HTMLElement>('[data-arriving]')].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > port.top && r.top < port.bottom; });
    const moves = motionAllowed(), stagger = duration('--draw-stagger'), burst = duration('--draw-burst'), settle = duration('--draw-settle');
    const timers = fresh.map((el, n) => {
      el.dataset.arrivalState = 'arriving';
      if (moves) {
        const anim = el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
          { duration: settle, delay: Math.min(n * stagger, burst - settle), easing: token('--draw-ease'), fill: 'backwards' });
        void anim.finished.catch(() => {}).finally(() => { if (el.dataset.arrivalState === 'arriving') el.dataset.arrivalState = 'settled'; });
        return undefined;
      }
      el.dataset.arrived = '';
      return window.setTimeout(() => {
        delete el.dataset.arrived;
        if (el.dataset.arrivalState === 'arriving') el.dataset.arrivalState = 'settled';
      }, duration('--draw-still'));
    });
    return () => { for (const t of timers) if (t) clearTimeout(t); };
  }, [page]);

  // What stood in view long enough counts as read when the person leaves: the board, the List and the next visit no
  // longer mark it new.
  useEffect(() => {
    const doc = root.current, port = doc?.closest('.project-page');
    if (!doc || !port) return;
    const since = new Map<Element, number>(), read = new Set<string>();
    const count = (el: Element, now: number) => {
      const t = since.get(el);
      if (t !== undefined && now - t >= duration('--draw-dwell')) for (const k of (el as HTMLElement).dataset.read!.split(' ')) read.add(k);
    };
    const watch = new IntersectionObserver((list) => {
      const now = performance.now();
      for (const e of list) {
        if (e.isIntersecting) since.set(e.target, since.get(e.target) ?? now);
        else { count(e.target, now); since.delete(e.target); }
      }
    }, { root: port, threshold: 0.5 });
    const all = () => doc.querySelectorAll('[data-read]').forEach((el) => watch.observe(el));
    all();
    const more = new MutationObserver(all);
    more.observe(doc, { childList: true, subtree: true });
    return () => {
      const now = performance.now();
      for (const el of since.keys()) count(el, now);
      more.disconnect();
      watch.disconnect();
      if (read.size) planFor(project).acknowledge([...read]);
    };
  }, []);

  /** The one way from an entry to the place where it is changed, named by where it goes. */
  const wayOf = (key: string, chapter: Chapter): Way | undefined => {
    const element = elements.get(key);
    if (chapter.part && key === chapter.key) {
      const label = canvasOf(page, key) ? 'Show on ' + chapter.part.name + '’s canvas' : 'Open ' + chapter.part.name;
      return { label, go: () => { if (canvasOf(page, key)) choosePartMode(project, key, 'canvas'); open(key); } };
    }
    const scope = scopeOfKey(page, key);
    if (scope) return { label: 'Show on ' + partName(scope) + '’s canvas', go: () => showOnBoard(project, key, { reading: true }) };
    const board = boardOf(page);
    if (board.some((i) => i.key === key)) return { label: 'Show on the board', go: () => showOnBoard(project, key) };
    if (element?.body.kind === 'vision' && board.some((i) => i.key === 'purpose')) return { label: 'Show on the board', go: () => showOnBoard(project, 'purpose') };
    if (element?.body.kind === 'package') return { label: 'Open package', go: () => open(key) };
    if (element && (element.body.kind === 'decision' || element.body.kind === 'assumption')) return { label: 'Show in Rules', go: () => open('rules') };
    if (chapter.part || key.startsWith('challenge/')) return { label: 'Show in the List', go: openList };
  };

  const choose = (key: string, read = [key]) => () => {
    // Words the person marked to copy are not a press.
    if (!(getSelection()?.isCollapsed ?? true)) return;
    const on = carriedEntry(project) === key;
    carry(project, on ? '' : key);
    if (!on) planFor(project).acknowledge(read);
  };
  const step = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    const all = [...(root.current?.querySelectorAll<HTMLElement>('.doc-words') ?? [])];
    const to = all[all.indexOf(e.currentTarget as HTMLElement) + by];
    if (to) { e.preventDefault(); to.focus(); }
  };

  /** One entry: the writer's mark in its column, the words, and while it is selected the way to it. */
  const entry = ({ key, read = [key], chapter, author, kind, detail }: {
    key: string; read?: string[]; chapter: Chapter; author?: PlanAuthor | null; kind?: string; detail?: ComponentChildren;
  }, children: ComponentChildren) => {
    const on = chosen === key;
    const fresh = read.some(isNew);
    const way = on ? wayOf(key, chapter) : undefined;
    const mark = live.get(key)?.[0];
    return <div key={key} class={'doc-entry' + (kind ? ' ' + kind : '')} data-entry={key} data-read={read.join(' ')} data-anchor="" data-selected={on || undefined} data-pointed-entry={on || undefined}
      data-new={fresh || undefined} data-live={mark ? '' : undefined} data-arriving={read.some((k) => arrival.current.added.has(k)) && arriving ? '' : undefined}>
      <span class="mark-column">{mark ? <WorkSign agent={mark.agent} /> : <WriterMark author={author} fresh={fresh} row />}</span>
      <div class="doc-words" role="button" tabIndex={0} aria-pressed={on} onClick={choose(key, read)} onDblClick={() => wayOf(key, chapter)?.go()}
        onKeyDown={(e) => {
          step(e);
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); choose(key, read)(); }
          if (e.key === 'Escape' && on) { e.preventDefault(); carry(project, ''); }
        }}>
        {mark && <span class="doc-label doc-at-work"><Shimmer>{doesWords(mark, undefined) + ' here'}</Shimmer><Clock since={mark.since} /></span>}
        {children}
        {on && detail}
      </div>
      {way && <div class="doc-keys"><button type="button" class="btn doc-way" onClick={way.go}>{way.label}</button></div>}
    </div>;
  };
  const sentence = (key: string, text: string, tail?: ComponentChildren) =>
    <p class="doc-sentence"><Words text={text} arriving={arriving} keep={keepNow} />{tail}</p>;

  const block = (b: Block, chapter: Chapter) => {
    switch (b.kind) {
      case 'purpose':
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-purpose' }, <>{sentence(b.key, b.element.text)}</>);
      case 'vision':
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-vision' }, <>
          <span class="doc-label">{VISION[b.key] ?? b.element.name}</span>{sentence(b.key, b.element.text)}</>);
      case 'lede':
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-lede' }, <>{sentence(b.key, b.element.text)}</>);
      case 'package': {
        const fields = b.element.body.kind === 'package' ? b.element.body.package : undefined;
        const lines = fields ? FIELDS.filter(([f]) => fields[f].length) : [];
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-package' }, <>
          <p class="doc-name">{b.element.name}{fields && <span class="doc-aside">{packageLabels[fields.state]}</span>}</p>
          {sentence(b.key, b.element.text)}
          {lines.length > 0 && <Columns>{lines.map(([f, label]) => <Fact key={f} label={label}>{fields![f].join(' ')}</Fact>)}</Columns>}
        </>);
      }
      case 'drawing': {
        const nodes = (b.board.drawing?.nodes ?? []).filter((n) => b.keys.includes(n.key) && n.says);
        const author = elements.get(b.keys[0]!)?.author;
        return <figure key={b.key} class="doc-figure" data-board={b.key} data-anchor="">
          {entry({ key: b.key, read: b.keys, chapter, author, kind: 'doc-caption' },
            <p class="doc-name">{b.board.name}</p>)}
          <div class="doc-drawing"><div class="canvas-board-frame" data-kind={b.board.kind}><Diagram project={project} board={b.board} /></div></div>
          {nodes.length > 0 && <div class="doc-nodes">{nodes.map((n) =>
            entry({ key: n.key, chapter, author: elements.get(n.key)?.author, kind: 'doc-node' },
              <><span class="doc-label">{n.name}</span>{sentence(n.key, n.says)}</>))}</div>}
        </figure>;
      }
      case 'picture': {
        const author = b.item?.pin?.author ?? b.element?.author;
        return <figure key={b.key} class="doc-figure" data-board={b.key} data-anchor="">
          <div class="doc-picture-room"><WholePicture project={project} rev={page.rev} picture={{ file: b.file, sentence: b.sentence }} at={chapter.key} keep={keepNow} /></div>
          {entry({ key: b.key, chapter, author, kind: 'doc-caption' }, sentence(b.key, b.sentence))}
        </figure>;
      }
      case 'proof': {
        const run = b.element.body.kind === 'proof' ? b.element.body.run : '';
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-proof' }, <>
          <p class="doc-name">{b.element.name}</p>
          {sentence(b.key, b.element.text)}
          {run && <p class="doc-ground">Shown by <code>{run}</code></p>}
        </>);
      }
      case 'note': {
        const pin = b.item.pin!, e = entryOf(b.item);
        const words = e?.words ?? (pin.body.kind === 'note' ? '' : undefined);
        return entry({ key: b.key, chapter, author: pin.author ?? (pin.agent ? { kind: 'agent', agent: pin.agent } : undefined), kind: 'doc-note',
          detail: words ? <div class="doc-detail">{words}</div> : undefined }, <>
          {sentence(b.key, e?.sentence ?? pin.says)}
          {(e?.file || e?.address) && <p class="doc-ground"><code>{e.file ?? e.address}</code></p>}
        </>);
      }
      case 'rule': {
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-rule' }, <>
          {sentence(b.key, b.element.text || b.element.name)}
          <p class="doc-ground">{groundWords(b.element, page)}</p>
        </>);
      }
      case 'assumption':
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-assumption' }, <>
          {sentence(b.key, b.element.text || b.element.name)}
          <p class="doc-ground">{(b.element.author?.kind === 'person' ? 'You assume' : authorName(b.element.author) + ' assumes') + ' this, and it binds no one.'}</p>
        </>);
      case 'point':
        return entry({ key: b.key, chapter, author: { kind: 'agent', agent: b.point.agent }, kind: 'doc-point',
          detail: b.point.detail ? <div class="doc-detail">{b.point.detail}</div> : undefined }, <>
          {sentence(b.key, b.point.words)}
          <p class="doc-ground">{POINT[b.point.kind] ?? 'Point'}</p>
        </>);
      case 'question':
        return entry({ key: b.key, chapter, author: b.element.author, kind: 'doc-question' }, <>
          {sentence(b.key, b.element.text || b.element.name)}
          <p class="doc-ground">Question</p>
        </>);
      case 'entry':
        return <>
          {entry({ key: b.key, chapter, author: b.element.author }, <>
            {b.element.name && b.element.name !== b.element.text && <p class="doc-name">{b.element.name}</p>}
            {sentence(b.key, b.element.text || b.element.name)}
          </>)}
          {b.element.pictures.length > 0 && <div class="picture-strip" data-many={b.element.pictures.length > 2 || undefined}>{b.element.pictures.map((p) => <figure key={b.key + '\n' + p.file} class="doc-figure" data-anchor="">
            <div class="doc-picture-room"><WholePicture project={project} rev={page.rev} at={b.key} picture={p} neighbours={b.element.pictures} keep={keepNow} /></div>
            <figcaption class="doc-figure-words">{p.sentence}</figcaption>
          </figure>)}</div>}
        </>;
    }
  };

  // Keep the service's reading order. Only adjacent pictures share a strip.
  const blocks = (items: Block[], chapter: Chapter) => {
    const rows: ComponentChildren[] = [];
    for (let i = 0; i < items.length;) {
      const first = items[i++]!;
      if (first.kind !== 'picture') { rows.push(block(first, chapter)); continue; }
      const pictures = [block(first, chapter)];
      while (items[i]?.kind === 'picture') pictures.push(block(items[i++]!, chapter));
      rows.push(<div key={first.key} class="picture-strip" data-many={pictures.length > 2 || undefined}>{pictures}</div>);
    }
    return rows;
  };

  const fresh = (c: Chapter) => c.keys.filter(isNew).length;
  const total = chapters.reduce((n, c) => n + fresh(c), 0);
  const label = (c: Chapter) => c.part?.name ?? (elements.has('purpose') ? 'Purpose' : 'Whole project');
  const scrollToEl = (target: HTMLElement, align: 'top' | 'center') => {
    const pane = target.closest<HTMLElement>('.project-page');
    if (!pane) return;
    cancelAnimationFrame(scrollFrame.current);
    const bar = root.current?.querySelector<HTMLElement>(':scope > .path-heading')?.getBoundingClientRect().height ?? 0;
    const from = pane.scrollTop;
    const tr = target.getBoundingClientRect();
    const pr = pane.getBoundingClientRect();
    const visibleTop = pr.top + bar;
    const visibleHeight = Math.max(0, pr.height - bar);
    const raw = align === 'center'
      ? tr.top - visibleTop - Math.max(0, (visibleHeight - tr.height) / 2)
      : tr.top - visibleTop;
    const maxScroll = Math.max(0, pane.scrollHeight - pane.clientHeight);
    const to = Math.max(0, Math.min(maxScroll, from + raw));
    const distance = to - from;
    if (!motionAllowed() || Math.abs(distance) < 0.5) { pane.scrollTop = to; return; }
    const start = performance.now();
    const travelTime = duration('--t-view-change');
    const timing = new KeyframeEffect(null, [], { duration: travelTime, easing: token('--draw-ease'), fill: 'both' });
    const glide = new Animation(timing);
    const frame = (now: number) => {
      glide.currentTime = now - start;
      pane.scrollTop = from + distance * (timing.getComputedTiming().progress ?? 1);
      if (now - start < travelTime) scrollFrame.current = requestAnimationFrame(frame);
    };
    scrollFrame.current = requestAnimationFrame(frame);
  };
  const go = (key: string) => {
    const head = root.current?.querySelector<HTMLElement>('.doc-chapter[data-chapter="' + CSS.escape(key) + '"]');
    if (head) scrollToEl(head, 'top');
  };
  const goNextNew = () => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>('.doc-entry[data-new]') ?? [])];
    if (!items.length) return;
    const at = lastNewKey.current ? items.findIndex((el) => el.dataset.entry === lastNewKey.current) : -1;
    const target = items[(at + 1) % items.length]!;
    lastNewKey.current = target.dataset.entry ?? '';
    const box = target.parentElement?.classList.contains('doc-figure') ? target.parentElement : target;
    scrollToEl(box, 'center');
    if (markTimer.current) { clearTimeout(markTimer.current.id); delete markTimer.current.el.dataset.arrived; }
    target.dataset.arrived = '';
    const id = window.setTimeout(() => { delete target.dataset.arrived; if (markTimer.current?.id === id) markTimer.current = undefined; }, duration('--draw-still'));
    markTimer.current = { el: target, id };
    target.querySelector<HTMLElement>('.doc-words')?.focus({ preventScroll: true });
  };
  return <section class="project-document" aria-label="Document" ref={root}>
    <header class="stage-head path-heading">
      {path}
      {total > 0 && <button type="button" class="doc-new-total"
        aria-label={'Go to the next new entry, ' + total + ' new since you last read'}
        onClick={goNextNew}>{total} new since you last read</button>}
    </header>
    <div class="doc">
      <nav class="doc-outline" aria-label="Parts">
        {chapters.map((c, i) => {
          const working = c.key ? page.working?.[c.key] ?? [] : [];
          // The part an agent writes in carries its work sign; agents working in a part without writing stand still there.
          const writes = c.key ? live.get('board:' + c.key)?.[0] : undefined;
          return <button key={c.key} type="button" class="doc-outline-row" data-chapter={c.key} aria-current={current === c.key || undefined} onClick={() => go(c.key)}
            data-live={writes ? '' : undefined}
            title={writes ? doesWords(writes, label(c)) : working.length ? working.map((a) => agentName(a.agent)).join(' and ') + (working.length > 1 ? ' work in ' : ' works in ') + label(c) : undefined}>
            <span class="doc-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <span class="doc-outline-name"><span class="doc-outline-words">{label(c)}</span>
              {writes ? <span class="doc-working"><WorkSign agent={writes.agent} size={14} /></span>
                : working.length > 0 && <span class="doc-working">{working.slice(0, 2).map((a) => <Glyph key={a.session} agent={a.agent} size={14} />)}</span>}</span>
          </button>;
        })}
      </nav>
      <div class="doc-text">
        {chapters.map((c, i) => {
          const n = fresh(c);
          return <section key={c.key} class="doc-chapter" data-chapter={c.key} aria-label={label(c)}>
            <header class="doc-part-head" data-anchor="">
              <span class="doc-number">{String(i + 1).padStart(2, '0')}</span><h2>{label(c)}</h2>
              {n > 0 && <span class="doc-new-count">{n} new</span>}
            </header>
            {c.sections.map((s) => <div key={s.section} class="doc-section" data-section={s.section}>
              {HEADINGS[s.section] && <h3>{HEADINGS[s.section]}</h3>}
              {blocks(s.blocks, c)}
            </div>)}
          </section>;
        })}
      </div>
    </div>
  </section>;
}

/** A rule's ground in words: the person's own, their words, or the proof it stands on; without one it binds no one. */
function groundWords(element: PlanElement, page: PlanPage): ComponentChildren {
  const g = groundOf(element, page);
  switch (g.kind) {
    case 'you': return 'Your rule.';
    case 'said': return <>You said “{g.words}”</>;
    case 'proof': return <>Proven by {g.words}</>;
    case 'record': return 'Proven by a line of the record.';
    case 'code': return <>Proven by <code>{g.ref}</code></>;
    case 'text': return <>Proven by {g.words}</>;
    default: return 'No ground, so it binds no one.';
  }
}
