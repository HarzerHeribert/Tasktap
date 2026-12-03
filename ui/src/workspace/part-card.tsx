// “Craft”: a part's card on the project board, in the approved manner (docs/build/craft-board.md). The card is one
// surface (board.tsx gives it the foundation's class) holding a head, the part's sentence whole and a well with the
// small pictures of its drawings. The head's tile carries the writer's mark: quiet when read, lit when something in the
// part is new since the person last looked, the agent's work sign while an agent works there. The facts under the
// name are counts in words, the count of what is new first; while an agent works there, what it does, shimmering, and
// its clock stand from their first line and the counts go on standing under it as far as the room holds them, so that
// work starting or ending moves nothing.
import { Fragment, type ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LiveMark, PlanAuthor, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { Clock, Head, Shimmer, Well, Word, WorkSign } from '../craft/index.tsx';
import { agentName } from '../page.ts';
import { KindThumb } from './kind-thumb.tsx';
import { LivePlaces, doesWords, hint } from './live-work.tsx';
import { countWord, glanceOf, thumbOf, workingWords, type Count } from './part-glance.ts';
import { writerOf } from './board-pin.tsx';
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

/** The statements of the work going on, longest first: who does what to which board, then who does it. */
function workWords(page: PlanPage, part: PlanElement, marks: LiveMark[]) {
  const agents = [...new Set(marks.map((m) => m.agent))];
  const verb = doesWords(marks[0]!, undefined, false);
  const object = placeName(page, part, marks[0]!.at);
  // Each statement in its phrases (who does what, and on which entry): a line breaks between them first.
  if (agents.length === 1) {
    const one = agentName(agents[0]!) + ' ' + verb;
    return object ? [[one, object], [one]] : [[one]];
  }
  const many = verb.replace(/s$/, '');
  const both = agents.length === 2 ? agentName(agents[0]!) + ' and ' + agentName(agents[1]!) + ' ' + many : '';
  const counted = agents.length + ' agents ' + many;
  return [...(both && object ? [[both, object]] : []), ...(both ? [[both]] : []), [counted]];
}

/** What an agent does in the part, its clock beside it, from the first line of the facts' room; the counts go on
 *  standing on the lines under it, as many as fit whole, what is new first. The words are the card's own: a press on them selects the
 *  card and a double press opens the part, as anywhere on the card. */
function AtWork({ marks, words, counts }: { marks: LiveMark[]; words: string[]; counts: ComponentChildren }) {
  return (
    <span class="glance-work" title={marks.map(hint).join('\n')}>
      <span class="glance-work-line">{words.map((p, i) => <Fragment key={i}>{i > 0 && ' '}<Shimmer>{p}</Shimmer></Fragment>)} <Clock since={marks[0]!.since} /></span>
      <span class="glance-work-counts">{counts}</span>
    </span>
  );
}

/** A part's card on the top-level board: its writer's mark, its name, the facts that are true without anyone setting
 *  them, its sentence whole, and the small pictures of what has been drawn for it. */
export function PartGlance({ page, part, open = 0, children }: { page: PlanPage; part: PlanElement; open?: number; children?: ComponentChildren }) {
  const g = glanceOf(page, part.key);
  const marks = useContext(LivePlaces).get('board:' + part.key)?.filter((m) => !m.refusal);
  const live = !!marks?.length;
  const said = useRef<HTMLDivElement>(null);
  // The longest statement of the work that the facts' room holds beside the counts: on its first line, or on more where
  // the counts leave them free. Work never takes more room than the facts do.
  const words = live ? workWords(page, part, marks) : [];
  const key = words.map((w) => w.join(' ')).join('\n');
  const [fit, setFit] = useState({ key: '', n: 0 });
  const n = fit.key === key ? fit.n : 0;
  useLayoutEffect(() => {
    const facts = said.current?.querySelector<HTMLElement>('.craft-facts');
    const line = facts?.querySelector<HTMLElement>('.glance-work-line'), counts = facts?.querySelector<HTMLElement>('.glance-work-counts');
    if (!facts || !line || !counts || n >= words.length - 1) return;
    const lh = parseFloat(getComputedStyle(facts).lineHeight), gap = parseFloat(getComputedStyle(line.parentElement!).rowGap) || 0;
    const rows = (h: number) => Math.round((h + gap) / (lh + gap));
    const own = rows(line.offsetHeight), need = counts.childElementCount ? rows(counts.scrollHeight) : 0;
    if (own > 1 && own + need > rows(facts.offsetHeight)) setFit({ key, n: n + 1 });
  });
  const pictures = g.thumbs.length > 0;
  // Beside its pictures the card counts what has none (“+ 1 proof”); without pictures every count stands in the facts.
  const counts: Count[] = [...(pictures ? g.counts.filter((c) => !g.rest.some((r) => r.fact === c.fact)) : g.counts), ...(open > 0 ? [{ fact: 'point' as const, n: open }] : [])];
  const working = g.working.map(agentName);
  const bare = !counts.length && !working.length && !g.fresh && !pictures;
  const writer = g.fresh ? writerAt(page, g.newest) : part.author;
  const fresh = g.fresh > 0 && <Word tint="active"><span class="glance-new" title={g.fresh + (g.fresh === 1 ? ' entry' : ' entries') + ' you have not seen'}>{g.fresh} new</span></Word>;
  const counted = counts.map((c) => <span key={c.fact} class="glance-count">{countWord(c)}</span>);
  return (
    <div class="glance" ref={said} data-bare={bare || undefined} data-live={live || undefined} data-fresh={g.fresh > 0 || undefined}>
      <Head
        tile={live ? <WorkSign agent={marks[0]!.agent} /> : <WriterMark author={writer} fresh={g.fresh > 0} />}
        statement={<><span class="glance-room" aria-hidden="true">{part.name}</span><span class="glance-name">{part.name}</span></>}
        facts={<>
          <span class="glance-rest" aria-hidden={live || undefined}>
            {fresh}
            {working.length > 0 && <span class="glance-working">{workingWords(working)}</span>}
            {counted}
          </span>
          {live && <AtWork marks={marks} words={words[n]!} counts={<>{fresh}{counted}</>} />}
        </>}
      />
      {part.text.trim() && <p class="glance-says">{part.text}</p>}
      {pictures && (
        <Well>
          {g.thumbs.map((t) => <KindThumb key={t.key} class="glance-thumb" page={page} thumb={t} />)}
          {g.rest.length > 0 && <span class="glance-more">+ {g.rest.map((c) => countWord(c)).join(' ')}</span>}
        </Well>
      )}
      {children}
    </div>
  );
}
