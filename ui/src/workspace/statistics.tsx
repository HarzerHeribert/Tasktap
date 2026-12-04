// “Many views”, Statistics: the figures of every agent on this machine, across projects (its own place at the top of
// the sidebar) and inside one project (a view of the project beside its readings of the plan). One call, `usage.read`,
// read again on its notice (`glance.usage`). Every figure says how it is known; a window an account does not have is
// absent and anything unknown is said so, never drawn as zero; no money. Unlike the plan, this page may move: a bar or
// a meter rises to a new figure, a working agent's mark turns (craft's work sign), a working stretch has the light that
// crosses a working surface (craft.css) and the lanes run with the clock. Each motion follows the app's rules: transform
// and opacity only, named values, nothing that is off screen, and the end state at once where motion is reduced or
// switched off. “Craft”: what stands for one agent (its limits, a session that runs now) is one surface with a head, as
// docs/build/craft-foundation.md builds them; who did what today stands on one surface too.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { AgentLimits, UsageNow, UsageSpent, UsageView } from '../../../core/proto/protocol.ts';
import { agentName, call, records, serves } from '../page.ts';
import { Glyph, when } from '../ui.tsx';
import { Failed, Loading } from '../signs/index.tsx';
import { Head as Said, Key, Light, Shimmer, Surface, Word, WorkSign } from '../craft/index.tsx';
import { focusSession, planWindow } from './model.ts';
import { duration, motionAllowed, timing } from '../motion/timing.ts';
import * as R from './statistics-read.ts';
import './statistics.css';

/** The place's icon: three bars on a base line, on the icon set's 16 px grid. */
export function StatisticsIcon() {
  return <svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.25 12.75V8M8 12.75V3.25M12.75 12.75v-6.5M1.75 12.75h12.5" /></svg>;
}

const message = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/^Error:\s*/, '');
const projectLabel = (id: string | null) => (id ? records.projects.get(id)?.name ?? 'A closed project' : 'in no project');
const clock = (t: number) => when(t);
const RESET_DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
const FIRST = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** `usage.read`, read again whenever the service says the figures changed. Limits older than five minutes are asked
 *  for again once a visit (Claude Code's are read by a short process of its own, no model request). */
export function useUsageView(project?: string) {
  const [got, set] = useState<{ view?: UsageView; error?: string; project?: string }>({});
  const [attempt, again] = useState(0);
  const asked = useRef(false);
  const notice = records.glance?.usage ?? 0;
  useEffect(() => {
    if (!serves('usage.read')) return;
    let here = true;
    const ask = (refresh: boolean) => call('usage.read', { day: null, zone: -new Date().getTimezoneOffset(), refresh, project: project ?? null, from: null, to: null });
    void ask(false).then((view) => {
      if (!here) return;
      set({ view, project });
      const oldest = Math.min(...view.limits.flatMap((l) => l.windows.map((w) => w.read)));
      if (!asked.current && Number.isFinite(oldest) && Date.now() - oldest > 5 * R.MINUTE) {
        asked.current = true;
        void ask(true).then((v) => here && set({ view: v, project }), () => {});
      }
    }, (e) => here && set((g) => ({ ...g, error: message(e) })));
    return () => { here = false; };
  }, [project, notice, attempt]);
  const view = got.project === project ? got.view : undefined;
  return { view, error: got.error, retry: () => again((n) => n + 1) };
}

/** The time, read again every `ms` while the page is shown. */
function useClock(ms: number) {
  const [at, tick] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => !document.hidden && tick(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return at;
}

const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && r.width > 0;
};
/** A bar or a meter rises from the figure it showed to the one it shows now, by its own scale along `axis`; the first
 *  time from nothing. A bar that falls starts no further out than its track (`room`: the scale that fills it), so it
 *  never reaches past what holds it. Only on screen, and never where motion is reduced: there it stands at its figure
 *  at once. */
function useRise<T extends HTMLElement>(value: number, axis: 'X' | 'Y', order = 0, room = 1) {
  const ref = useRef<T>(null);
  const was = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current, from = was.current;
    was.current = value;
    if (!el || from === value || value <= 0 || !motionAllowed() || !onScreen(el)) return;
    const r = Math.min(room, from / value);
    if (r === 1) return;
    el.animate([{ transform: `scale${axis}(${r})` }, { transform: 'none' }], { ...timing('--t-rise'), delay: from ? 0 : order * duration('--t-step') });
  }, [value]);
  return ref;
}

/** Something that holds words arrives in place when what it shows changes (`key`): it fades in from just below, never
 *  scaled, so its words never stretch. Only on screen, and not where motion is reduced. */
function useArrive<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const was = useRef('');
  useLayoutEffect(() => {
    const el = ref.current, first = !was.current;
    was.current = key;
    if (!el || first || !motionAllowed() || !onScreen(el)) return;
    el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], timing('--t-row'));
  }, [key]);
  return ref;
}

/** How a figure is known, in its own quiet words beside it. */
function Known({ k, more, title }: { k: R.Knowledge; more?: string; title?: string }) {
  return <span class="stat-known" data-known={k} title={title}>{R.KNOWN_WORDS[k]}{more ? ', ' + more : ''}</span>;
}
function Head({ title, children }: { title: string; children?: ComponentChildren }) {
  return <header class="stat-head"><h2>{title}</h2>{children}</header>;
}
/** A share as a bar that rises; `out` for what lies outside the projects or the parts. */
function Bar({ value, of, out = false, estimated = 0, order = 0 }: { value: number; of: number; out?: boolean; estimated?: number; order?: number }) {
  const ref = useRise<HTMLElement>(value, 'X', order, value > 0 ? of / value : 1);
  const w = of > 0 ? (value / of) * 100 : 0;
  return <span class="stat-bar"><i ref={ref} data-out={out || undefined} style={{ width: w + '%', '--est': value > 0 ? (estimated / value) * 100 + '%' : '0%' }} /></span>;
}
const Figure = ({ name, value, children }: { name: string; value: number | string | null; children: ComponentChildren }) =>
  <span class="stat-figure" data-figure={name} data-value={value ?? ''}>{children}</span>;

// ——— Across projects ———

export function Statistics() {
  const u = useUsageView();
  const at = useClock(30_000);
  return <section class="statistics" aria-label="Statistics">
    {u.view ? <div class="stat-page">
      <NowBand view={u.view} />
      <LimitsBand view={u.view} at={at} />
      {/* Before the service's first reading of the agents' files its counts are not zeros but not yet known. */}
      {u.view.read === null ? <section class="stat-band"><Loading label="Reading the agents’ files" /></section> : <><div class="stat-band stat-two">
        <DaysChart view={u.view} />
        <ProjectShares view={u.view} />
      </div>
      <div class="stat-band stat-two">
        <SubAgents view={u.view} />
        <ProviderBand view={u.view} />
      </div></>}
    </div> : u.error ? <Failed>{u.error} <button type="button" class="btn" onClick={u.retry}>Read the figures again</button></Failed> : <Loading label="Reading the figures" />}
  </section>;
}

function NowBand({ view }: { view: UsageView }) {
  const rows = R.nowRows(view.now);
  return <section class="stat-band" aria-label="Now">
    <Head title="Now">{rows.length > 0 && <span class="stat-known">tokens as of each session’s last turn</span>}</Head>
    {rows.length ? <Surface class="stat-now">{rows.map((n) => <NowRow key={n.session} n={n} />)}</Surface> : <p class="stat-none">No session runs now.</p>}
  </section>;
}
/** A session that runs now, as a statement with its agent as the subject: the one that waits on the person still and in
 *  amber, with the key to its terminal; one at work with its work sign and its words shimmering; one at its prompt
 *  quiet. Under it its project, since when, and its tokens, or that they are unknown. */
function NowRow({ n }: { n: UsageNow }) {
  const waits = n.state === 'waiting', works = n.state === 'working';
  const does = R.doingWords(n);
  const terminal = n.terminal;
  const show = () => terminal && (planWindow ? void call('host.show', { surface: 'workspace', at: terminal }).catch(() => {}) : focusSession(terminal));
  return <div class="stat-now-row" data-session={n.session} data-state={n.state}>
    <Said tile={works ? <WorkSign agent={n.agent} /> : <Glyph agent={n.agent} size={16} tone={waits ? 'asks' : undefined} />}
      statement={<>{agentName(n.agent) + ' '}{waits ? <Word tint="waits">{does}</Word> : works ? <Shimmer>{does}</Shimmer> : does}</>}
      facts={<><span class="stat-project">{projectLabel(n.project)}</span>
        {n.since !== null && <span data-figure="since" data-value={n.since}>since {clock(n.since)}</span>}
        <Figure name="now-tokens" value={n.tokens}>{n.tokens === null ? 'tokens unknown' : R.tokens(n.tokens) + ' tokens'}</Figure></>}
      keys={waits && terminal ? <Key onClick={show}>Show its terminal</Key> : undefined} />
  </div>;
}

function LimitsBand({ view, at }: { view: UsageView; at: number }) {
  const used = new Set(R.perDay(view).agents.map((a) => a.agent));
  const order = view.sources.map((s) => s.agent), rank = (a: string) => order.indexOf(a) + 1 || order.length + 1;
  // Every agent that used tokens this week has its column, an agent whose limits were never read with that said.
  const none = (agent: string): AgentLimits => ({ agent, plan: null, limited: null, windows: [], reading: false, provider: null });
  const limits = [...view.limits.filter((l) => l.windows.length || l.limited === false || used.has(l.agent)),
    ...[...used].filter((a) => !view.limits.some((l) => l.agent === a)).map(none)].sort((a, b) => rank(a.agent) - rank(b.agent));
  if (!limits.length) return null;
  return <section class="stat-band" aria-label="Limits">
    <Head title="Limits" />
    <div class="stat-limits">{limits.map((l) => <AgentLimitsBlock key={l.agent} l={l} at={at} />)}</div>
  </section>;
}
/** Each account keeps one surface. Present limits share a name, track and percentage column. */
function AgentLimitsBlock({ l, at }: { l: AgentLimits; at: number }) {
  const meters = R.meters(l, at);
  const namedInWeek = new Set(meters.flatMap(m => m.split?.models.map(model => model.name) ?? []));
  const read = Math.max(0, ...l.windows.map((w) => w.read));
  const none = !l.windows.length && l.limited !== false;
  const modelColor = l.agent === 'claude' ? 'var(--agent-claude, #d97757)' : `var(--agent-${CSS.escape(l.agent)}, var(--fg))`;
  return <Surface class="stat-agent-limits" data-agent={l.agent} style={{ '--model-color': modelColor }}>
    <Said tile={<Glyph agent={l.agent} size={16} />} statement={agentName(l.agent)}
      facts={none ? <span class="stat-limits-none">No limits read</span> : <>{l.plan && <span class="stat-plan">{R.planWords(l.plan)}</span>}
        {read > 0 && <span data-figure="limits-read" data-value={read}>read at {clock(read)}</span>}
        {meters.some((m) => m.state === 'used') && <Known k="measured" />}</>} />
    {(meters.length > 0 || l.limited === false) && <div class="stat-meters">
      {l.limited === false && <div class="stat-meter-row"><span class="stat-meter-label">Subscription limits</span>
        <p class="stat-meter-said">This account has no subscription limits.</p></div>}
      {meters.map((m, i) => <MeterRow key={m.key} m={m} order={i} ownAllowance={m.kind === 'model' && namedInWeek.has(m.label)} />)}
    </div>}
  </Surface>;
}
function MeterRow({ m, order, ownAllowance }: { m: R.Meter; order: number; ownAllowance: boolean }) {
  const ref = useRise<HTMLElement>(m.fraction ?? 0, 'X', order, m.fraction ? 1 / m.fraction : 1);
  const facts = m.split || m.resets != null || ownAllowance;
  return <div class="stat-meter-row" data-window={m.key} data-state={m.state} data-kind={m.kind}>
    <span class="stat-meter-label">{m.label}</span>
    {m.fraction === undefined ? <p class="stat-meter-said">{m.words}</p> : <>
      <span class="stat-meter" role="meter" aria-label={m.label} aria-valuenow={Math.round(m.fraction * 1000) / 10} aria-valuemin={0} aria-valuemax={100}>
        <span class="stat-meter-track">
          <i ref={ref} style={{ width: m.fraction * 100 + '%' }}>
            {m.split && m.split.fractionOfFill > 0 && <span class="stat-model-fill" data-divided={m.split.other > 0 || undefined}
              style={{ width: m.split.fractionOfFill * 100 + '%' }} />}
          </i>
        </span>
        {m.elapsed !== undefined && <span class="stat-time-tick" aria-hidden="true" style={{ left: m.elapsed * 100 + '%' }} />}
      </span>
      <Figure name="limit" value={m.fraction * 100}>{m.value}</Figure>
      {facts && <div class="stat-meter-words">
        {m.split?.models.map(model => <span key={model.name}><span class="stat-model-name">{model.name}</span> {R.percent(model.percent)}</span>)}
        {m.split && <span><span class="stat-other-name">Other</span> {R.percent(m.split.other)}</span>}
        {ownAllowance && <span>of its own allowance</span>}
        {m.elapsed !== undefined && <span data-figure="elapsed" data-known="estimated" title="Estimated from the reset time" data-value={m.elapsed * 100}>{R.percent(m.elapsed * 100)} {m.span} gone</span>}
        {m.resets != null && <span>resets {RESET_DAY.format(m.resets)} at {clock(m.resets)}</span>}
      </div>}
    </>}
  </div>;
}

function DaysChart({ view, project }: { view: UsageView; project?: string }) {
  const d = R.perDay(view, project), sc = R.scale(d.max);
  const last = d.days.length - 1;
  return <section class="stat-days-block" aria-label="Tokens per day">
    <Head title={'Tokens per day, ' + R.periodWords(view.period)} />
    <div class="stat-days" style={{ '--days': d.days.length }}>
      <div class="stat-scale" aria-hidden="true">{sc.lines.map((v) => <span key={v} style={{ bottom: (v / sc.top) * 100 + '%' }}>{v === 0 ? '0' : R.tokens(v)}</span>)}</div>
      {d.days.map((s, i) => <DayColumn key={s.day} s={s} top={sc.top} today={i === last} order={i} />)}
    </div>
    <div class="stat-legend">{d.agents.map((a) => <div key={a.agent} class="stat-legend-row" data-agent={a.agent}>
      <i class="stat-swatch" data-tone={R.toneOf(a.agent)} /><Glyph agent={a.agent} size={14} /><span class="stat-name">{agentName(a.agent)}</span>
      <Figure name="agent-tokens" value={a.tokens}>{R.tokens(a.tokens)}</Figure>
      <Known k={a.known} more={R.shortWords(view, a.agent)} title={view.sources.find((s) => s.agent === a.agent)?.note ?? undefined} /></div>)}</div>
  </section>;
}
function DayColumn({ s, top, today, order }: { s: R.DayStack; top: number; today: boolean; order: number }) {
  const ref = useRise<HTMLDivElement>(s.total, 'Y', order, s.total > 0 ? top / s.total : 1);
  const title = [R.dayLabel(s.day) + ': ' + R.tokens(s.total) + ' tokens', ...s.parts.filter((p) => p.tokens > 0).map((p) => agentName(p.agent) + ' ' + R.tokens(p.tokens))].join('\n');
  return <div class="stat-day" data-day={s.day} data-value={s.total} data-today={today || undefined} title={title}>
    <div class="stat-plot"><div ref={ref} class="stat-stack" style={{ height: (s.total / top) * 100 + '%' }}>
      {s.parts.filter((p) => p.tokens > 0).map((p) => <i key={p.agent} data-agent={p.agent} data-value={p.tokens} data-tone={R.toneOf(p.agent)} style={{ flexGrow: p.tokens }} />)}
    </div></div>
    <span class="stat-day-label"><span>{R.dayLabel(s.day).split(' ')[0]} </span>{R.dayLabel(s.day).split(' ')[1]}</span>
  </div>;
}

function ProjectShares({ view }: { view: UsageView }) {
  const s = R.projectShares(view);
  return <section aria-label="Which project took what">
    <Head title="Which project took what"><Known k="measured" /></Head>
    {s.rows.length ? <div class="stat-rows">{s.rows.map((r, i) => <div key={r.project ?? ''} class="stat-share-row" data-project={r.project ?? ''}>
      <span class="stat-name" data-quiet={r.project === null || undefined}>{projectLabel(r.project)}</span>
      <Bar value={r.tokens.total} of={s.total} out={r.project === null} order={i} />
      <Figure name="share" value={(r.tokens.total / s.total) * 100}>{R.share(r.tokens.total, s.total)}</Figure>
      <Figure name="tokens" value={r.tokens.total}>{R.tokens(r.tokens.total)}</Figure>
    </div>)}</div> : <p class="stat-none">No tokens in these days.</p>}
  </section>;
}

function SubAgents({ view }: { view: UsageView }) {
  const agents = R.perDay(view).agents;
  return <section aria-label="Sub-agents">
    <Head title="Sub-agents’ part of the week" />
    <div class="stat-rows">{agents.map((a, i) => <div key={a.agent} class="stat-sub-row" data-agent={a.agent}>
      <Glyph agent={a.agent} size={16} /><span class="stat-name">{agentName(a.agent)}</span>
      {R.reportsSubAgents(view, a.agent) ? <>
        <span class="stat-sub-figure"><Figure name="sub" value={a.sub}>{R.tokensLong(a.sub)}</Figure><span> of {R.tokensLong(a.tokens)}</span></span>
        <Bar value={a.sub} of={a.tokens} order={i} />
        <Figure name="sub-share" value={a.tokens ? (a.sub / a.tokens) * 100 : 0}>{R.share(a.sub, a.tokens)}</Figure>
        <Known k={R.subAgentsKnown(view, a.agent)} />
      </> : <><span class="stat-sub-figure" data-figure="sub" data-value="">not reported</span><Known k="unknown" /></>}
    </div>)}</div>
  </section>;
}

function ProviderBand({ view }: { view: UsageView }) {
  const p = view.limits.find((l) => l.agent === 'claude')?.provider;
  if (!p) return null;
  const rows = R.providerRows(p);
  if (!rows.length) return null;
  return <section class="stat-provider" aria-label="Claude Code’s own reading of the week">
    <Head title="Claude Code’s own reading of the week"><span class="stat-known" data-figure="provider-read" data-value={p.read}>read at {clock(p.read)}</span></Head>
    <div class="stat-rows">{rows.map((r) => <div key={r.key} class="stat-provider-row" data-row={r.key}><span>{r.text}</span><Known k={r.known} /></div>)}</div>
  </section>;
}

// ——— Inside one project ———

export function ProjectStatistics({ project, name, path }: { project: string; name: string; path: ComponentChildren }) {
  const u = useUsageView(project);
  const p = u.view?.project;
  return <section class="project-statistics statistics" aria-label="Statistics">
    <header class="part-heading path-heading">
      {path}
    </header>
    {u.view && p && u.view.read !== null ? <div class="stat-page">
      <WeekBand view={u.view} project={project} name={name} />
      <div class="stat-band stat-two">
        <PartTokens view={u.view} />
        <PartLines view={u.view} />
      </div>
      <Lanes view={u.view} project={project} name={name} />
      <Spent view={u.view} />
    </div> : u.error ? <Failed>{u.error} <button type="button" class="btn" onClick={u.retry}>Read the figures again</button></Failed> : <Loading label="Reading the figures" />}
  </section>;
}

function WeekBand({ view, project, name }: { view: UsageView; project: string; name: string }) {
  const f = R.projectFigures(view, project);
  const w = view.project!.writes;
  return <section class="stat-band" aria-label={'This week in ' + name}>
    <Head title={'This week in ' + name}><Known k="measured" /></Head>
    <div class="stat-kpis">
      <div><Figure name="project-tokens" value={f.tokens}><b>{R.tokens(f.tokens)}</b></Figure><span>tokens, {R.share(f.tokens, f.all)} of all your projects’</span></div>
      <div><Figure name="sessions" value={f.sessions}><b>{R.count(f.sessions)}</b></Figure>
        <span data-figure="workers" data-value={f.workers}>{f.sessions === 1 ? 'session' : 'sessions'}, {f.workers === 0 && !f.workersAtLeast ? 'none of them a worker' : (f.workersAtLeast ? 'at least ' : '') + R.count(f.workers) + (f.workers === 1 ? ' of them a worker' : ' of them workers')} in a pane</span></div>
      {view.project!.sessions.some((s) => R.reportsSubAgents(view, s.agent))
        ? <div><Figure name="project-sub" value={f.tokens ? (f.sub / f.tokens) * 100 : 0}><b>{R.share(f.sub, f.tokens) || R.percent(0)}</b></Figure><span>of the tokens here went to sub-agents</span></div>
        : <div><Figure name="project-sub" value=""><b>unknown</b></Figure><span>share of sub-agents: no agent here reports them</span></div>}
      <div><Figure name="writes" value={w.writes}><b>{R.count(w.writes)}</b></Figure>
        <span data-figure="writes-tied" data-value={w.by_session + ',' + w.by_time}>plan writes by agents{w.writes ? ', ' + R.count(w.by_session) + ' tied to their session' : ''}{w.by_time ? ', ' + R.count(w.by_time) + ' by time' : ''}{w.writes - w.by_session - w.by_time > 0 ? ', ' + R.count(w.writes - w.by_session - w.by_time) + ' to none' : ''}</span></div>
    </div>
  </section>;
}

function PartTokens({ view }: { view: UsageView }) {
  const r = R.partRows(view.project!);
  return <section aria-label="Tokens by part">
    <Head title="Tokens by part">{r.estimated > 0
      ? <Known k="estimated" more={R.share(r.estimated, r.total) + ' of them'} title="Turns that wrote to several parts are split by their writes; sub-agents tied by time count with their turn." />
      : r.rows.length > 0 && <Known k="measured" />}</Head>
    {r.rows.length ? <div class="stat-rows">{r.rows.map((x, i) => <div key={x.part ?? ''} class="stat-share-row" data-part={x.part ?? ''} data-estimated={x.estimated || undefined}>
      <span class="stat-name" data-quiet={x.part === null || undefined}>{x.name}</span>
      <Bar value={x.tokens} of={r.total} out={x.part === null} estimated={x.estimated} order={i} />
      <Figure name="share" value={r.total ? (x.tokens / r.total) * 100 : 0}>{R.share(x.tokens, r.total)}</Figure>
      <Figure name="tokens" value={x.tokens}>{R.tokens(x.tokens)}</Figure>
    </div>)}</div> : <p class="stat-none">No turn in these days.</p>}
  </section>;
}

function PartLines({ view }: { view: UsageView }) {
  const p = view.project!;
  const l = R.lineRows(p);
  return <section aria-label="Lines per part">
    <Head title="Lines per part">{p.lines_known !== 'unknown' && <Known k={p.lines_known} />}</Head>
    {p.lines_known === 'unknown' ? <p class="stat-statement" data-known="unknown">{p.lines_note ?? 'Lines are unknown.'}</p>
      : <div class="stat-lines">
        <div class="stat-line-total"><LineCounts added={l.added} removed={l.removed} /> <small>lines</small></div>
        <LineBar added={l.added} removed={l.removed} most={l.added + l.removed} />
        {l.outside || (!p.registry && !l.rows.length)
          ? <div class="stat-line-fact"><span>In a part</span><p>{l.why}</p></div>
          : l.rows.length ? <div class="stat-rows">{l.rows.map((x) => <div key={x.part ?? ''} class="stat-line-row" data-part={x.part ?? ''}>
            <span>{x.name}</span>
            <Figure name="lines" value={x.added + ',' + x.removed}><LineCounts added={x.added} removed={x.removed} /></Figure>
            <small>{x.from === 'commits' ? (x.commits === 1 ? '1 commit' : R.count(x.commits) + ' commits') : x.underWay ? 'package under way' : x.from === 'both' ? 'commits and its package' : 'from its package'}</small>
            {x.part !== null && <LineBar added={x.added} removed={x.removed} most={l.most} />}
          </div>)}</div> : <p class="stat-none">No line changed in these days.</p>}
      </div>}
  </section>;
}
function LineCounts({ added, removed }: { added: number; removed: number }) {
  return <><span class="stat-plus">+{R.count(added)}</span> <span class="stat-minus">−{R.count(removed)}</span></>;
}
function LineBar({ added, removed, most }: { added: number; removed: number; most: number }) {
  if (!added && !removed) return null;
  return <div class="stat-diff" aria-hidden="true" style={{ width: (added + removed) / most * 100 + '%' }}>
    {added > 0 && <i data-add="" style={{ flexGrow: added }} />}
    {removed > 0 && <i style={{ flexGrow: removed }} />}
  </div>;
}

/** Who did what today, on one surface: one lane per session, each working stretch named by the part it wrote to most, a
 *  tick for each plan write (hollow where it was tied to the turn by time), amber where an agent waited on the person,
 *  the stretch that runs now under the light that crosses a working surface, and “now” at the right, running with the
 *  clock. A stretch too narrow for its name shows none, never a cut one; under the pointer or the keyboard its card
 *  names it whole. */
function Lanes({ view, project, name }: { view: UsageView; project: string; name: string }) {
  const at = useClock(1000);
  const [hover, setHover] = useState<{ lane: number; block: number } | null>(null);
  const tracks = useRef<HTMLDivElement>(null);
  const names = new Map(view.project!.parts.flatMap((r) => (r.part ? [[r.part, r.name ?? r.part.replace(/^part\//, '')] as const] : [])));
  const live = view.now.filter((n) => n.project === project);
  const dayStart = new Date(at).setHours(0, 0, 0, 0);
  const l = R.lanes(view.sessions, live, names, at, dayStart);
  const x = (t: number) => ((t - l.start) / (l.end - l.start)) * 100;
  // An hour is named where its words have room: a label's width from the one before it and from now's.
  const width = tracks.current?.clientWidth ?? 800, room = (a: number, b: number) => (Math.abs(x(a) - x(b)) / 100) * width > 76;
  const named: number[] = [];
  for (const h of l.hours) if (room(h, at) && (!named.length || room(h, named.at(-1)!))) named.push(h);
  const timed = l.lanes.reduce((n, lane) => n + lane.blocks.reduce((m, b) => m + b.timed, 0), 0);
  const card = hover && l.lanes[hover.lane]?.blocks[hover.block];
  const cardLane = hover && l.lanes[hover.lane];
  // A name that does not fit its stretch goes, whole or not at all: measured after every render, since the stretches
  // move with the clock. Only the name's own visibility changes; no box takes or gives room.
  useLayoutEffect(() => {
    const blocks = [...(tracks.current?.querySelectorAll<HTMLElement>('.stat-block') ?? [])];
    for (const b of blocks) b.removeAttribute('data-short');
    const short = blocks.filter((b) => b.querySelector(':scope > b') && b.scrollWidth > b.clientWidth + 0.5);
    for (const b of short) b.setAttribute('data-short', '');
  });
  return <section class="stat-band" aria-label="Who did what today">
    <Head title="Who did what today">{timed > 0 && <Known k="by-time" more={R.count(timed) + (timed === 1 ? ' write' : ' writes')} />}</Head>
    {l.lanes.length ? <Surface class="stat-lanes-surface"><div class="stat-lanes" style={{ '--lanes': l.lanes.length }} onMouseLeave={() => setHover(null)}>
      <div class="stat-lane-labels">{l.lanes.map((lane) => <div key={lane.key} class="stat-lane-label" data-lane={lane.key}>
        <Glyph agent={lane.agent} size={18} working={lane.state === 'working'} tone={lane.state === 'waiting' ? 'asks' : undefined} />
        <span><b>{agentName(lane.agent)}</b><small data-figure="lane-tokens" data-value={lane.tokens ?? ''}>{lane.tokens === null ? 'tokens unknown' : (lane.more ? 'at least ' : '') + R.tokens(lane.tokens) + ' tokens'}</small></span>
      </div>)}</div>
      <div class="stat-tracks" ref={tracks}>
        <div class="stat-axis" aria-hidden="true">{named.map((h) => <span key={h} style={{ left: x(h) + '%' }}>{clock(h)}</span>)}</div>
        {l.hours.map((h) => <i key={h} class="stat-hour" style={{ left: x(h) + '%' }} />)}
        {l.lanes.map((lane, li) => <div key={lane.key} class="stat-track" data-lane={lane.key}>
          {lane.blocks.map((b, bi) => {
            const label = b.kind === 'wait' ? 'Waits' : b.label;
            const words = blockWords(lane.agent, b, at);
            return <span key={b.kind + b.start} class="stat-block" tabIndex={0} aria-label={words.join(', ')} data-kind={b.kind} data-live={b.live || undefined}
              data-by-time={b.byTime || undefined} data-label={label ?? ''} data-writes={b.writes} style={{ left: x(b.start) + '%', width: Math.max(0, x(b.end) - x(b.start)) + '%' }}
              onMouseEnter={() => setHover({ lane: li, block: bi })} onFocus={() => setHover({ lane: li, block: bi })} onBlur={() => setHover(null)}>
              {b.kind === 'work' && b.live && <Light live />}
              {label && <b>{label}</b>}
              {b.ticks.map((t, ti) => <i key={ti} class="stat-write" data-by-time={t.byTime || undefined} style={{ left: ((t.time - b.start) / Math.max(1, b.end - b.start)) * 100 + '%' }} />)}
            </span>;
          })}
        </div>)}
        <div class="stat-now-line" style={{ left: x(at) + '%' }} data-at={at}><b>{clock(at)}</b></div>
        {card && cardLane && <div class="stat-card" role="tooltip" style={{ '--row': hover!.lane, ...(x(card.start) > 55 ? { right: 100 - Math.min(100, x(card.end)) + '%' } : { left: Math.max(0, x(card.start)) + '%' }) }}
          data-below={hover!.lane < l.lanes.length - 2 || l.lanes.length < 3 || undefined}>
          <header><Glyph agent={cardLane.agent} size={14} tone={card.kind === 'wait' ? 'asks' : undefined} />{blockWords(cardLane.agent, card, at)[0]}</header>
          {blockWords(cardLane.agent, card, at).slice(1).map((w) => <span key={w}>{w}</span>)}
        </div>}
      </div>
    </div></Surface> : <p class="stat-none">No session worked in {name} today.</p>}
  </section>;
}
function blockWords(agent: string, b: R.Block, at: number) {
  const span = clock(b.start) + ' to ' + (b.live ? 'now' : clock(Math.min(b.end, at)));
  if (b.kind === 'wait') return [agentName(agent) + (b.live ? ' waits on you' : ' waited on you'), span + (b.source === 'permission' ? ', for a permission' : b.source === 'question' ? ', for an answer' : '')];
  const head = agentName(agent) + (b.label ? ' in ' + b.label : '');
  const figures = span + (b.turns ? ', ' + R.tokens(b.tokens) + ' tokens' : '');
  const writes = b.writes ? R.count(b.writes) + (b.writes === 1 ? ' plan write' : ' plan writes') + (b.parts > 1 ? ' in ' + b.parts + ' parts' : '') + (b.timed ? ', ' + R.count(b.timed) + ' tied by time' : '') : 'no plan write';
  return [head, figures, writes];
}

/** Where each session's tokens went: its own thread and its sub-agents, one block each, for the one chosen. */
function Spent({ view }: { view: UsageView }) {
  const p = view.project!;
  const [chosen, choose] = useState('');
  const key = (s: UsageSpent) => s.agent + ':' + s.session;
  const sessions = p.sessions.slice(0, 6);
  const s = sessions.find((x) => key(x) === chosen) ?? sessions[0];
  if (!s) return null;
  return <section class="stat-band" aria-label="Where each session’s tokens went">
    <Head title="Where each session’s tokens went"><Known k="measured" /></Head>
    <div class="stat-rows">{sessions.map((x) => <button key={key(x)} type="button" class="stat-spent-row" data-session={key(x)} aria-pressed={x === s} onClick={() => choose(key(x))}>
      <Glyph agent={x.agent} size={16} /><span class="stat-name">{agentName(x.agent)}</span><span class="stat-first">{FIRST.format(x.first)}</span>
      <span class="stat-split"><i data-main="" style={{ width: x.tokens.total ? (x.main.total / x.tokens.total) * 100 + '%' : '0%' }} /></span>
      <Figure name="session-tokens" value={x.tokens.total}>{R.tokens(x.tokens.total)}</Figure>
    </button>)}</div>
    <Flame s={s} reported={R.reportsSubAgents(view, s.agent)} />
  </section>;
}
function Flame({ s, reported }: { s: UsageSpent; reported: boolean }) {
  const f = R.flame(s);
  const whole = useArrive<HTMLDivElement>(s.agent + ':' + s.session);
  const branches = reported && f.main > 0 && f.sub > 0
    ? `minmax(0, ${f.main}fr) minmax(min(32px, 35%), ${f.sub}fr)` : 'minmax(0, 1fr)';
  return <div class="stat-flame" data-session={s.agent + ':' + s.session} ref={whole} style={{ '--branches': branches }}>
    <div class="stat-flame-row"><span class="stat-flame-block"><b>The whole session</b><span>{R.tokens(f.total)}</span></span></div>
    <div class="stat-flame-row" data-split={reported || undefined}>
      {f.main > 0 && <span class="stat-flame-block" data-main="" data-figure="main" data-value={f.main}><b>Main</b><span>{R.share(f.main, f.total)}</span></span>}
      {reported ? f.sub > 0 && <span class="stat-flame-block" data-sub="" data-figure="sub-agents" data-value={f.sub}><b>Sub-agents</b><span>{R.share(f.sub, f.total)}</span></span>
        : <span class="stat-flame-none"><Known k="unknown" more="sub-agents not reported" /></span>}
    </div>
    {reported && f.subs.length > 0 && <SessionSubAgents key={s.agent + ':' + s.session} f={f} agent={s.agent} />}
  </div>;
}

function SessionSubAgents({ f, agent }: { f: ReturnType<typeof R.flame>; agent: string }) {
  const [pinned, pin] = useState<string | null>(null);
  const [preview, show] = useState<string | null>(null);
  const [rowHot, lightRow] = useState<string | null>(null);
  const [cursor, walk] = useState<string | null>(null);
  const [open, fold] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const selected = f.subs.find((s) => s.id === (preview ?? pinned));
  const stop = f.subs.some((s) => s.id === cursor) ? cursor : f.subs[0]!.id;
  const facts = selected?.figures ?? R.subFigures(f.sub, f.total);
  const all = 'Show all ' + R.count(f.subs.length);
  const pick = (id: string, button: HTMLButtonElement) => {
    button.focus({ preventScroll: true });
    pin(pinned === id ? null : id);
    walk(id);
    show(null);
  };
  return <div class="stat-explorer" data-agent={agent} onKeyDown={(e) => {
    if (e.key === 'Escape' && (preview || pinned)) { e.stopPropagation(); pin(null); show(null); lightRow(null); }
  }}>
    <div class="stat-sub-track"><div class="stat-block-scroll">
      <div class="stat-sub-blocks" role="group" aria-label="Sub-agents" ref={strip}>
        {f.subs.map((a, i) => <button key={a.id} type="button" class="stat-sub-block" data-id={a.id}
          aria-label={a.name + ', ' + a.figures.tokens + ' tokens'} aria-pressed={a.id === pinned}
          data-hot={preview === a.id || rowHot === a.id || undefined} tabIndex={stop === a.id ? 0 : -1} style={{ flex: a.tokens + ' 1 0' }}
          onPointerEnter={() => show(a.id)} onPointerLeave={() => show(null)}
          onFocus={(e) => { walk(a.id); if (e.currentTarget.matches(':focus-visible')) show(a.id); }}
          onBlur={() => show(null)} onClick={(e) => pick(a.id, e.currentTarget)} onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const next = Math.max(0, Math.min(f.subs.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1)));
            (strip.current?.children[next] as HTMLButtonElement)?.focus();
            show(f.subs[next]!.id);
          }} />)}
      </div>
    </div></div>
    <Surface class="stat-sub-head"><Said tile={<Glyph agent={agent} size={16} />}
      statement={selected?.name ?? R.count(f.subs.length) + (f.subs.length === 1 ? ' sub-agent' : ' sub-agents')}
      facts={<>{selected && <span>{selected.model}</span>}<span>{facts.tokens} tokens</span><span>{facts.share} of the session</span></>}
      keys={<Key also={[all, 'Fold the list']} aria-expanded={open} onClick={(e) => {
        e.currentTarget.focus({ preventScroll: true }); lightRow(null); fold(!open);
      }}>{open ? 'Fold the list' : all}</Key>} /></Surface>
    {open && <Surface class="stat-sub-list" role="group" aria-label="All sub-agents">
      {f.subs.map((a) => <button key={a.id} class="stat-sub-item" type="button" data-id={a.id} aria-pressed={pinned === a.id}
        style={{ '--width': (a.tokens / (f.subs[0]!.tokens || 1)) * 100 + '%' }}
        onPointerEnter={() => lightRow(a.id)} onPointerLeave={() => lightRow(null)}
        onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) lightRow(a.id); }} onBlur={() => lightRow(null)} onClick={(e) => pick(a.id, e.currentTarget)}>
        <span>{a.name}</span><span>{a.model}</span><span>{a.figures.tokens}</span><span>{a.figures.share}</span>
      </button>)}
    </Surface>}
  </div>;
}
