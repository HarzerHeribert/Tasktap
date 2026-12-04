import type { ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { Clock, fontOf, Head, Shimmer, wholeWords, Word, WorkSign } from '../craft/index.tsx';
import { I } from '../ui.tsx';
import { agentName } from '../page.ts';
import { KindThumb } from './kind-thumb.tsx';
import { LivePlaces, doesWords, hint } from './live-work.tsx';
import { countLabel, countWord, glanceOf, thumbOf, workingWords, type Count } from './part-glance.ts';
import { writerOf } from './board-pin.tsx';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import { boardOf } from './board-scope.ts';
import { WriterMark } from './writer-mark.tsx';
import './part-glance.css';

/** The writer of a key of the plan as it stands: an entry's last writer, a pin's speaker, a point's challenger. */
function writerAt(page: PlanPage, key: string | undefined): PlanAuthor | undefined {
  if (!key) return;
  const element = page.items.find((i) => i.element.key === key)?.element;
  if (element) return element.author;
  for (const scope of [undefined, ...(page.canvases ?? []).map((c) => c.part)]) {
    const item = boardOf(page, scope).find((i) => i.key === key);
    if (item?.pin) return writerOf(item);
  }
  const point = page.challenges?.find((p) => 'challenge/' + p.id === key);
  return point ? { kind: 'agent', agent: point.agent } : undefined;
}

/** What a mark acts at, named inside the part: the board it is or draws on, or the entry it is; nothing for the part. */
function placeName(page: PlanPage, part: PlanElement, at: string) {
  if (at === part.key || at.trim() === part.name.trim()) return;
  const board = page.canvases?.find((c) => c.part === part.key)?.boards.find((b) => b.key === at || b.drawing?.nodes.some((n) => n.key === at));
  if (board) return board.name;
  const element = page.items.find((i) => i.element.key === at)?.element;
  if (element) return element.name || undefined;
  return thumbOf(page, at)?.name;
}

/** Other pinned media retain their fixed Near frame. The purpose and free notes grow with their words. */
export function CompactStatement({ text, purpose, tileKey }: { text: string; purpose?: boolean; tileKey?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const face = ref.current!, label = face.firstElementChild as HTMLElement;
    if (tileKey) return;
    const fit = () => {
      label.textContent = text || (purpose ? 'Purpose' : 'Note');
      for (const size of purpose ? [30, 26, 22] : [22, 18, 15]) {
        face.style.fontSize = size + 'px';
        if (label.scrollWidth <= label.clientWidth && label.offsetHeight <= face.clientHeight) return;
      }
      if (purpose) label.textContent = 'Purpose';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(face);
    document.fonts.addEventListener('loadingdone', fit);
    fit();
    return () => { observer.disconnect(); document.fonts.removeEventListener('loadingdone', fit); };
  }, [text, purpose, tileKey]);
  return <div ref={ref} data-title-key={tileKey} class="compact-statement" data-purpose={purpose || undefined}><span>{text || (purpose ? 'Purpose' : 'Note')}</span></div>;
}

/** All title faces are laid out, including when invisible. Only the Near face contributes to placement. */
export function fitPartTitles(plane: HTMLElement) {
  const names = [...plane.querySelectorAll<HTMLElement>('.title-name')];
  const wholeWordsFit = (name: HTMLElement) => [...name.children].every(word => word.scrollWidth <= word.clientWidth);
  const fits = (name: HTMLElement) => {
    return wholeWordsFit(name) && name.offsetHeight <= 3 * parseFloat(getComputedStyle(name).lineHeight) + 1;
  };
  for (const name of names) name.removeAttribute('data-break');
  for (const size of [38, 34, 30]) {
    plane.style.setProperty('--part-title-size', size + 'px');
    if (names.every(fits)) return;
  }
  for (const name of names) name.toggleAttribute('data-break', !wholeWordsFit(name));
}

function NameWords({ name }: { name: string }) {
  return <>{name.split(/(\s+)/).map((word, i) => /\S/.test(word) ? <span key={i} class="name-word">{word}</span> : word)}</>;
}

/** FLIP the tile and each word in board coordinates. A word that wraps keeps its identity on the journey. */
function moveTitle(from: HTMLElement, to: HTMLElement, down: boolean, previous: Animation[]) {
  const pieces = (face: HTMLElement) => [...face.querySelectorAll<HTMLElement>('.craft-tile,.name-word')];
  const position = (el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    let ink = box;
    if (el.classList.contains('name-word')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      ink = range.getBoundingClientRect();
    }
    return { x: ink.left, y: ink.top + ink.height / 2, w: ink.width, h: ink.height,
      originX: box.left, originY: box.top + box.height / 2 };
  };
  const origins = pieces(from).map(position);
  previous.forEach(a => a.cancel());
  const card = to.closest<HTMLElement>('.part-card')!, zoom = card.getBoundingClientRect().width / card.offsetWidth;
  if (!zoom || !motionAllowed()) return [];
  const targets = pieces(to), ends = targets.map(position);
  const average = (a: number, b: number) => (a + b) / 2;
  const easing = token('--craft-selection-ease');
  return targets.flatMap((el, i) => {
    const start = origins[i], end = ends[i]!;
    if (!start?.w || !end.w || !start.h || !end.h) return [];
    const sx = start.w / end.w, sy = start.h / end.h;
    const transform = (x: number, y: number, kx: number, ky: number) => {
      const dx = (x - end.originX - (end.x - end.originX) * kx) / zoom;
      const dy = (y - end.originY - (end.y - end.originY) * ky) / zoom;
      return 'translate(' + dx + 'px,' + dy + 'px) scale(' + kx + ',' + ky + ')';
    };
    let x = average(start.x, end.x), y = average(start.y, end.y);
    if (i > 1) {
      // A word wrapping onto another line first clears its neighbour vertically, then moves across.
      const first = origins[1]!, last = ends[1]!, h = average(start.h, end.h);
      x = average(first.x, last.x) + h * Math.max((start.x - first.x) / start.h, (end.x - last.x) / end.h);
      y = average(first.y, last.y) + h * Math.max((start.y - first.y) / start.h, (end.y - last.y) / end.h);
    }
    return el.animate([{ transform: transform(start.x, start.y, sx, sy) },
      { transform: transform(x, y, average(sx, 1), average(sy, 1)) }, { transform: 'none' }],
      { duration: duration('--t-tile-words'), delay: down ? duration('--t-tile-fade') : 0, fill: 'backwards', easing });
  });
}

function OpenPart({ name, enter }: { name: string; enter: () => void }) {
  return <span class="glance-action"><button class="craft-key glance-open" type="button" aria-label={'Open ' + name}
    onDblClick={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); enter(); }}>
    <I n="arrow"/>
  </button><span class="tool-hint" aria-hidden="true">Open {name}<kbd>↵</kbd></span></span>;
}

function CountRow({ counts, follow, part }: { counts: Count[]; follow: (kind: Count['fact']) => void; part: PlanElement }) {
  return counts.length ? <div class="glance-counts" data-dense={counts.length >= 5 || undefined}>
    {counts.map(c => {
      const label = countLabel(c).replace(/^./, first => first.toUpperCase());
      return <a key={c.fact} href={'#' + part.key + '/' + c.fact} draggable={false} data-kind={c.fact} class="count-link"
        aria-label={c.n + ' ' + label + ', ' + part.name}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (e.detail === 0) follow(c.fact); }}
        onKeyDown={e => { if (e.key === ' ') { e.preventDefault(); if (!e.repeat) follow(c.fact); } }}
        onDblClick={e => e.stopPropagation()}>
        <b key={c.n}>{c.n}</b><span>{label}</span>
      </a>;
    })}
  </div> : null;
}

/** Keep a full work phrase and clock inside the reserved line, including while its clock gains digits. */
function CardWork({ words, short, verb, since, title }: { words: string; short: string; verb: string; since: number; title: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, show] = useState(words);
  useLayoutEffect(() => {
    const line = ref.current!, clock = line.querySelector<HTMLElement>('.craft-clock')!;
    const fit = () => {
      const room = line.clientWidth - clock.offsetWidth - 5, font = fontOf(getComputedStyle(line));
      show([words, short].find(s => wholeWords(s, room, font) === s) ?? verb);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(line);
    observer.observe(clock);
    fit();
    return () => observer.disconnect();
  }, [words, short, verb]);
  return <span ref={ref} class="glance-work" title={title} aria-label={words}>
    <Shimmer>{shown}</Shimmer> <Clock since={since}/>
  </span>;
}

const kinds: Count['fact'][] = ['mock', 'diagram', 'flow', 'rule', 'proof', 'note', 'picture', 'file', 'pin'];

export function PartGlance({ page, part, open, enter, follow, children, level }: {
  level: 'near' | 'title'; page: PlanPage; part: PlanElement; open: number; enter: () => void; follow: (kind: Count['fact']) => void; children?: ComponentChildren;
}) {
  const g = glanceOf(page, part.key);
  const marks = useContext(LivePlaces).get('board:' + part.key)?.filter(m => !m.refusal) ?? [];
  const live = marks[0];
  const writer = g.fresh ? writerAt(page, g.newest) : part.author;
  const writerMark = <WriterMark author={writer} fresh={g.fresh > 0} />;
  const counts = kinds.flatMap(kind => g.counts.filter(c => c.fact === kind));
  if (open) counts.push({ fact: 'point', n: open });
  const working = g.working.map(agentName);
  const rest = g.rest.reduce((sum, c) => sum + c.n, 0);
  const agents = new Set(marks.map(m => m.agent));
  const work = live && (agents.size === 1 ? agentName(live.agent) + ' ' + doesWords(live, undefined, false)
    : agents.size + ' agents ' + doesWords(live, undefined, false).replace(/s$/, ''));
  const detail = live && placeName(page, part, live.at);
  const near = useRef<HTMLDivElement>(null), title = useRef<HTMLDivElement>(null);
  const was = useRef(level), animations = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const down = level === 'title';
    const leaving = down ? near.current! : title.current!;
    if (leaving.contains(document.activeElement)) leaving.closest<HTMLElement>('.part-card')?.focus({ preventScroll: true });
    near.current!.inert = down;
    title.current!.inert = !down;
    if (was.current === level) return;
    animations.current = moveTitle(down ? near.current! : title.current!, down ? title.current! : near.current!, down, animations.current);
    was.current = level;
  }, [level]);
  useLayoutEffect(() => () => animations.current.forEach(a => a.cancel()), []);
  return <>
    <div ref={title} data-title-key={part.key} class="card-title" data-agent={writer?.kind === 'agent' ? writer.agent : undefined}>
      <div class="title-block"><span class="craft-tile">{live && level === 'title' ? <WorkSign agent={live.agent}/> : writerMark}</span>
        <strong class="title-name" lang="en"><NameWords name={part.name}/></strong>
      </div>
      <div class="title-actions">
        {open > 0 && <span class="compact-points" aria-label={countWord({ fact: 'point', n: open })}>{open}</span>}
        <OpenPart name={part.name} enter={enter}/>
      </div>
    </div>
    <div data-near-key={part.key}>
      <div ref={near} class="glance card-near" data-bare={!counts.length && !g.fresh && !working.length || undefined}
        data-agent={live?.agent ?? (writer?.kind === 'agent' ? writer.agent : undefined)}
        data-live={!!live || undefined} data-fresh={g.fresh > 0 || undefined}>
        <Head tile={live && level === 'near' ? <WorkSign agent={live.agent}/> : writerMark} statement={<span class="glance-name"><NameWords name={part.name}/></span>}
          facts={g.fresh || working.length || live ? <span class="glance-line">
            <span class="glance-rest" aria-hidden={live ? true : undefined}>
              {g.fresh > 0 && <Word tint="active"><span class="glance-new">{g.fresh} new</span></Word>}
              {working.length > 0 && <span>{workingWords(working)}</span>}
            </span>
            {live && <CardWork words={work!} short={work!.replace('Claude Code ', 'Claude ')} verb={live.word}
              since={live.since} title={marks.map(hint).join('\n') + (detail ? ' — ' + detail : '')}/>}
          </span> : undefined}
          keys={<OpenPart name={part.name} enter={enter}/>}/>
        <CountRow part={part} counts={counts} follow={follow}/>
        {part.text.trim() && <p class="glance-says">{part.text}</p>}
        {children}
      </div>
      {g.thumbs.length > 0 && <div inert={level !== 'near'} class="glance-foot">
        {g.thumbs.map(t => <div key={t.key} class="glance-cell">
          <div inert><KindThumb class="glance-thumb" page={page} thumb={t}/></div>
        </div>)}
        {rest > 0 && <span class="glance-more">
          +{g.rest.length === 1 ? countWord(g.rest[0]!) : rest}
        </span>}
      </div>}
    </div>
  </>;
}
