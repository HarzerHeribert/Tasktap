// “Many views”, Statistics: what `usage.read` gives (docs/build/many-views-statistics-service.md) read into what the two
// windows draw, across projects and inside one. Every figure keeps how it is known: measured, estimated, unknown, the
// provider's own; nothing unknown becomes a zero. Pure: no page state, so node's test runner reads it as it is.
import type {
  AgentLimits, Known, NowDoing, ProjectUsage, ProviderReading, UsageLimit, UsageNow, UsagePeriod, UsageSession, UsageSpent, UsageView,
  WaitSource,
} from '../../../core/proto/protocol.ts';

export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const N = new Intl.NumberFormat('en-US');
const ONE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const TWO = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
/** A figure and its unit stay on one line. */
const NB = '\u00a0';

/** A count of tokens in a row: "954", "12 k", "4.2 M", "2,945 M". */
export function tokens(n: number) {
  if (n >= 9_950_000) return N.format(Math.round(n / 1e6)) + NB + 'M';
  if (n >= 999_500) return ONE.format(n / 1e6) + NB + 'M';
  if (n >= 9_950) return N.format(Math.round(n / 1e3)) + NB + 'k';
  if (n >= 1_000) return ONE.format(n / 1e3) + NB + 'k';
  return N.format(n);
}
/** The same count said in full, for a figure that stands alone: "1.35 billion", "38 million", "9,528". */
export function tokensLong(n: number) {
  if (n >= 1e9) return TWO.format(n / 1e9) + NB + 'billion';
  if (n >= 1e6) return ONE.format(n / 1e6) + NB + 'million';
  return N.format(n);
}
/** A share: "58 %", "24.9 %", "0.4 %". */
export const percent = (p: number) => ONE.format(Math.round(p * 10) / 10) + NB + '%';
/** A whole share for a row that compares: "58 %"; below one, "under 1 %" rather than a zero that is not. */
export const share = (part: number, whole: number) => {
  if (whole <= 0) return '';
  const p = (part / whole) * 100;
  return p > 0 && p < 0.5 ? 'under 1' + NB + '%' : N.format(Math.round(p)) + NB + '%';
};
export const count = (n: number) => N.format(n);

/** The words a figure's knowledge is said in. */
export type Knowledge = Known | 'absent' | 'provider' | 'provider-words' | 'by-time';
export const KNOWN_WORDS: Record<Knowledge, string> = {
  measured: 'measured', estimated: 'estimated', unknown: 'unknown', absent: 'absent',
  provider: "provider's figure", 'provider-words': "provider's words", 'by-time': 'tied by time',
};

/** An agent's tone where stacked bars need one per agent: the app's three accent tones, always the same agent on the
 *  same tone; an agent beyond the three is grey. */
export const TONE: Record<string, 'ice' | 'steel' | 'mauve'> = { claude: 'ice', codex: 'steel', agy: 'mauve' };
export const toneOf = (agent: string) => TONE[agent] ?? 'grey';
/** Whether the service says an agent's figures name its sub-agents (`UsageSource.sub_agents`). Another agent's, or one
 *  the service does not list, are not reported: unknown, never none. */
export const subAgentsKnown = (view: UsageView, agent: string): Known => view.sources.find((s) => s.agent === agent)?.sub_agents ?? 'unknown';
export const reportsSubAgents = (view: UsageView, agent: string) => subAgentsKnown(view, agent) !== 'unknown';
/** The words beside an agent's figure where the service says its own count can run short (`UsageSource.short`). */
export const shortWords = (view: UsageView, agent: string) => (view.sources.find((s) => s.agent === agent)?.short ? 'can be short' : undefined);

// ——— Now ———

const VERB: Record<NowDoing['word'], string> = { reading: 'reads in', writing: 'writes in', building: 'builds', testing: 'tests', drawing: 'draws in' };
/** What a live session does, in words after its agent's name, where the service knows: “waits on you in its terminal”,
 *  “writes in Core”, “is at its prompt”. */
export function doingWords(n: UsageNow) {
  if (n.state === 'waiting') return 'waits on you in its terminal';
  if (n.state === 'prompt') return 'is at its prompt';
  if (n.state === 'starting') return 'is starting';
  const d = n.doing[0];
  if (!d) return 'is working';
  const place = d.name ?? d.at;
  if (d.word === 'building' && d.at.startsWith('package/')) return 'builds the package ' + place;
  return VERB[d.word] + ' ' + place;
}
/** Live sessions in the order a person reads them: the ones that wait on them first, then working, then the rest. */
export function nowRows(now: UsageNow[]) {
  const rank = { waiting: 0, working: 1, starting: 2, prompt: 3 } as const;
  return [...now].sort((a, b) => rank[a.state] - rank[b.state] || (b.since ?? 0) - (a.since ?? 0));
}

// ——— Limits ———

export type Meter = {
  key: string; label: string; kind: UsageLimit['kind']; state: 'used' | 'unknown';
  /** The figure as shown: "24.9 %" or "unknown". */
  value: string;
  /** How full, 0 to 1, for a window in use. */
  fraction?: number;
  /** How much of the window's time has gone, 0 to 1, where its length is known (five hours, a week). */
  elapsed?: number;
  /** "of the week" or "of the five hours". */
  span?: string;
  resets?: number;
  /** Named shares are percentages of the whole week, not of its used portion. */
  split?: { models: { name: string; percent: number }[]; other: number; fractionOfFill: number };
  /** The service's words in place of a missing figure. */
  words?: string;
  read: number;
};
const SPAN: Partial<Record<UsageLimit['kind'], [number, string]>> = { five_hour: [5 * HOUR, 'of the five hours'], weekly: [7 * DAY, 'of the week'] };
const KIND_LABEL: Partial<Record<UsageLimit['kind'], string>> = { five_hour: 'Five hours', weekly: 'Weekly', spend: 'Usage credits' };

export function meters(l: AgentLimits, at: number): Meter[] {
  const order = { five_hour: 1, weekly: 0, model: 2, other: 3, spend: 4 } as const;
  const models = (l.provider?.models ?? []).flatMap(m => m.used_percent_of_weekly == null ? [] : [{ name: m.name, percent: m.used_percent_of_weekly }]);
  const modelTotal = models.reduce((sum, m) => sum + m.percent, 0);
  return [...l.windows].sort((a, b) => order[a.kind] - order[b.kind]).flatMap((w): Meter[] => {
    if (w.state.state === 'absent') return [];
    const multiple = l.windows.some(o => o !== w && o.kind === w.kind && o.state.state !== 'absent');
    // A window of a known kind is called by its kind; a terminal's own bucket name stands only where it has to tell two of a kind apart.
    const label = !KIND_LABEL[w.kind] || (multiple && w.source === 'status_payload') ? w.name : KIND_LABEL[w.kind] + (multiple ? ', ' + w.name : '');
    const base = { key: w.kind + ':' + w.name, label, kind: w.kind, read: w.read };
    if (w.state.state === 'unknown') return [{ ...base, state: 'unknown', value: 'unknown', words: w.state.why }];
    const { percent: p, resets } = w.state;
    const span = SPAN[w.kind];
    const elapsed = span && resets ? Math.min(1, Math.max(0, 1 - (resets - at) / span[0])) : undefined;
    const remaining = p - modelTotal;
    // Decimal shares can sum a rounding unit above the total. A genuinely inconsistent reading stays one tone.
    const split = w.kind === 'weekly' && !multiple && models.length && remaining >= -Number.EPSILON * Math.max(1, p) * models.length
      ? { models, other: Math.max(0, remaining), fractionOfFill: p > 0 ? Math.min(1, modelTotal / Math.min(p, 100)) : 0 } : undefined;
    return [{ ...base, state: 'used', value: percent(p), fraction: Math.min(1, Math.max(0, p / 100)), resets: resets ?? undefined, split,
      ...(elapsed !== undefined ? { elapsed, span: span![1] } : {}) }];
  });
}
/** The plan as the agent names it: "max" reads "Max plan". */
export const planWords = (plan: string | null) => (plan ? plan.charAt(0).toUpperCase() + plan.slice(1) + (/\bplan\b/i.test(plan) ? '' : ' plan') : '');

const HABIT: Record<string, string> = { subagent_heavy: 'heavy use of sub-agents', long_context: 'long contexts', cron: 'sessions active over many hours' };
const habitWords = (key: string) => HABIT[key] ?? key.replace(/_/g, ' ');
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Claude Code's own reading of the week, every row the provider's figure or words. */
export function providerRows(p: ProviderReading): { key: string; text: string; known: 'provider' | 'provider-words' }[] {
  const rows: { key: string; text: string; known: 'provider' | 'provider-words' }[] = [];
  const w = p.week;
  if (w && (w.requests !== null || w.sessions !== null)) {
    const req = w.requests !== null ? count(w.requests) + (w.requests === 1 ? ' request' : ' requests') : '';
    const ses = w.sessions !== null ? count(w.sessions) + (w.sessions === 1 ? ' session' : ' sessions') : '';
    rows.push({ key: 'requests', text: req && ses ? req + ' in ' + ses : req || ses, known: 'provider' });
  }
  for (const s of p.surfaces) if (s.percent !== null) rows.push({ key: 'surface:' + s.key, text: percent(s.percent) + ' of the week’s use came from ' + (s.name ?? s.key), known: 'provider' });
  for (const m of p.models) {
    if (m.used_percent_of_weekly === null) continue;
    rows.push({ key: 'model:' + m.name, text: m.name + ' took ' + percent(m.used_percent_of_weekly) + ' of the weekly allowance'
      + (m.allowance_percent_of_weekly !== null ? ', of ' + percent(m.allowance_percent_of_weekly) + ' it may take' : ''), known: 'provider' });
  }
  if (w?.habits.length) rows.push({ key: 'habits', text: upper(w.habits.map((h) => habitWords(h.key) + (h.percent !== null ? ' ' + percent(h.percent) : '')).join(', ')), known: 'provider' });
  for (const a of w?.advice ?? []) rows.push({ key: 'advice:' + a.key, text: a.title, known: 'provider-words' });
  const kinds = (w?.agents ?? []).filter((a) => a.percent !== null).slice(0, 3);
  if (kinds.length) rows.push({ key: 'agents', text: 'Sub-agents by kind: ' + kinds.map((a) => a.name + ' ' + percent(a.percent!)).join(', '), known: 'provider' });
  return rows;
}

// ——— The period ———

/** Every day of the period, oldest first. */
export function periodDays(p: UsagePeriod) {
  const out: string[] = [];
  for (let t = Date.parse(p.from + 'T12:00:00Z'), end = Date.parse(p.to + 'T12:00:00Z'); t <= end && out.length < 31; t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const DAY_LABEL = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** "Tue 24". */
export const dayLabel = (day: string) => DAY_LABEL.format(Date.parse(day + 'T12:00:00Z'));
/** "24 to 30 November", "28 November to 4 December". */
export function periodWords(p: UsagePeriod) {
  const [a, b] = [DAY_MONTH.format(Date.parse(p.from + 'T12:00:00Z')), DAY_MONTH.format(Date.parse(p.to + 'T12:00:00Z'))];
  if (p.from === p.to) return b;
  return a.split(' ')[1] === b.split(' ')[1] ? a.split(' ')[0] + ' to ' + b : a + ' to ' + b;
}

/** Agents in the order the service lists its sources, then any other. */
function agentOrder(view: UsageView, agents: Iterable<string>) {
  const order = view.sources.map((s) => s.agent);
  return [...new Set(agents)].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
}

export type DayStack = { day: string; total: number; parts: { agent: string; tokens: number }[] };
/** Tokens per day of the period, by agent; `project` narrows to one project's rows. */
export function perDay(view: UsageView, project?: string) {
  const days = periodDays(view.period);
  const rows = view.days.filter((d) => days.includes(d.day) && (project === undefined || d.project === project));
  const agents = agentOrder(view, rows.filter((r) => r.tokens.total > 0).map((r) => r.agent));
  const stacks: DayStack[] = days.map((day) => {
    const parts = agents.map((agent) => ({ agent, tokens: rows.filter((r) => r.day === day && r.agent === agent).reduce((n, r) => n + r.tokens.total, 0) }));
    return { day, total: parts.reduce((n, p) => n + p.tokens, 0), parts };
  });
  const totals = agents.map((agent) => ({
    agent, tokens: rows.filter((r) => r.agent === agent).reduce((n, r) => n + r.tokens.total, 0),
    sub: rows.filter((r) => r.agent === agent).reduce((n, r) => n + r.sub_agents.total, 0),
    known: view.sources.find((s) => s.agent === agent)?.tokens ?? (rows.find((r) => r.agent === agent)?.known ?? 'measured'),
  }));
  return { days: stacks, agents: totals, max: Math.max(0, ...stacks.map((s) => s.total)) };
}

/** A scale's top: the next round figure above the largest, and the lines under it. */
export function scale(max: number) {
  if (max <= 0) return { top: 1, lines: [0] };
  const raw = max / 2, mag = 10 ** Math.floor(Math.log10(raw)), unit = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((f) => f * mag).find((f) => f >= raw)!;
  return { top: unit * 2, lines: [0, unit, unit * 2] };
}

/** Which project took what: every project of the period, the sessions in no project last. */
export function projectShares(view: UsageView) {
  const total = view.projects.reduce((n, p) => n + p.tokens.total, 0);
  const rows = [...view.projects].sort((a, b) => Number(a.project === null) - Number(b.project === null) || b.tokens.total - a.tokens.total);
  return { total, rows: rows.filter((r) => r.tokens.total > 0) };
}

// ——— One project ———

export function projectFigures(view: UsageView, project: string) {
  const all = view.projects.reduce((n, p) => n + p.tokens.total, 0);
  const row = view.projects.find((p) => p.project === project);
  const p = view.project;
  const workers = p ? p.sessions.filter((s) => s.worker).length : 0;
  return {
    tokens: row?.tokens.total ?? 0, all, sub: row?.sub_agents.total ?? 0, sessions: row?.sessions ?? 0,
    workers, workersAtLeast: !!p && p.more_sessions > 0,
  };
}

export type PartRow = { part: string | null; name: string; tokens: number; estimated: number; writes: number; turns: number };
/** Tokens by part: the parts that took any, the largest first, up to `most` of them and the rest as one row, the turns
 *  that wrote to no part last. */
export function partRows(p: ProjectUsage, most = 8) {
  const all: PartRow[] = p.parts.filter((r) => r.tokens > 0)
    .map((r) => ({ part: r.part, name: r.part === null ? 'no part written' : r.name ?? r.part.replace(/^part\//, ''), tokens: r.tokens, estimated: r.estimated, writes: r.writes, turns: r.turns }));
  all.sort((a, b) => Number(a.part === null) - Number(b.part === null) || b.tokens - a.tokens);
  const parts = all.filter((r) => r.part !== null), outside = all.filter((r) => r.part === null);
  const rest = parts.slice(most);
  const rows = rest.length > 1 ? [...parts.slice(0, most), { part: 'more', name: rest.length + ' more parts', tokens: rest.reduce((n, r) => n + r.tokens, 0),
    estimated: rest.reduce((n, r) => n + r.estimated, 0), writes: rest.reduce((n, r) => n + r.writes, 0), turns: 0 }, ...outside] : all;
  return { rows, total: all.reduce((n, r) => n + r.tokens, 0), estimated: all.reduce((n, r) => n + r.estimated, 0) };
}

export type LineRow = { part: string | null; name: string; added: number; removed: number; files: number; commits: number; from: 'commits' | 'package' | 'both'; underWay: boolean };
/** Lines added and removed per part, the most changed first, the files no part holds last. */
export function lineRows(p: ProjectUsage) {
  const names = new Map(p.parts.flatMap((r) => (r.part ? [[r.part, r.name ?? r.part.replace(/^part\//, '')] as const] : [])));
  const byPart = new Map<string | null, LineRow>();
  for (const l of p.lines) {
    const row = byPart.get(l.part) ?? { part: l.part, name: l.part === null ? 'no part' : names.get(l.part) ?? l.part.replace(/^part\//, ''), added: 0, removed: 0, files: 0, commits: 0, from: l.from, underWay: false };
    row.added += l.added; row.removed += l.removed; row.files += l.files; row.commits += l.commits;
    if (row.from !== l.from) row.from = 'both';
    if (l.from === 'package' && p.runs.some((r) => r.package === l.package && r.state === 'building')) row.underWay = true;
    byPart.set(l.part, row);
  }
  const rows = [...byPart.values()].filter((r) => r.added + r.removed > 0)
    .sort((a, b) => Number(a.part === null) - Number(b.part === null) || b.added + b.removed - (a.added + a.removed));
  // Where every line lies outside the parts: the service says whether the project has a code registry at all.
  const why = p.registry ? 'None. No changed file is mapped to a part.' : 'None. No file of this project is mapped to a part.';
  return { rows, why, outside: rows.length > 0 && rows.every((r) => r.part === null), most: Math.max(1, ...rows.filter((r) => r.part !== null).map((r) => r.added + r.removed)),
    added: rows.reduce((n, r) => n + r.added, 0), removed: rows.reduce((n, r) => n + r.removed, 0) };
}

// ——— Who did what today ———

export type Tick = { time: number; byTime: boolean };
export type Block = {
  kind: 'work' | 'wait'; start: number; end: number;
  /** Still under way: a working stretch or a wait that reaches now. */
  live: boolean;
  /** The part written to most, by its name; absent where the stretch wrote nothing. */
  label: string | null;
  /** Every write of the part that names the block was tied to its turn by time, not by its session. */
  byTime: boolean;
  parts: number; ticks: Tick[]; tokens: number; writes: number; timed: number; turns: number;
  source?: WaitSource;
};
export type Lane = {
  key: string; agent: string; session: string | null;
  /** The day's tokens of its turns, sub-agents included; null while none was read. */
  tokens: number | null;
  /** Some turns of the day were left out of the answer, so `tokens` is at least this. */
  more: boolean;
  state: UsageNow['state'] | null;
  blocks: Block[];
};
/** Turns closer than this run on as one working stretch. */
export const GAP = 5 * MINUTE;

/** One lane per session of the day: its working stretches named by the part they wrote to, a tick for each plan write,
 *  its waits on the person, and what runs now reaching to `at`. */
export function lanes(sessions: UsageSession[], now: UsageNow[], names: Map<string, string>, at: number, dayStart: number) {
  const out: Lane[] = [];
  const matched = new Set<string>();
  for (const s of sessions) {
    const live = now.find((n) => n.agent === s.agent && n.agent_session === s.session);
    if (live) matched.add(live.session);
    const turns = [...s.turns].sort((a, b) => a.time - b.time);
    const blocks: Block[] = [];
    let cur: (Block & { counts: Map<string, { n: number; time: number }> }) | undefined;
    for (const t of turns) {
      if (!cur || t.time - cur.end > GAP) {
        cur = { kind: 'work', start: t.time, end: t.end, live: false, label: null, byTime: false, parts: 0, ticks: [], tokens: 0, writes: 0, timed: 0, turns: 0, counts: new Map() };
        blocks.push(cur);
      }
      cur.end = Math.max(cur.end, t.end);
      cur.tokens += t.tokens.total;
      if (!t.sub_agent) cur.turns++;
      for (const w of t.writes) {
        cur.ticks.push({ time: w.time, byTime: w.joined === 'time' });
        cur.writes++;
        if (w.joined === 'time') cur.timed++;
        if (w.part) {
          const c = cur.counts.get(w.part) ?? { n: 0, time: 0 };
          c.n++; if (w.joined === 'time') c.time++;
          cur.counts.set(w.part, c);
        }
      }
    }
    for (const b of blocks as (Block & { counts?: Map<string, { n: number; time: number }> })[]) {
      const ranked = [...(b.counts ?? new Map()).entries()].sort((x, y) => y[1].n - x[1].n);
      if (ranked[0]) {
        b.label = names.get(ranked[0][0]) ?? ranked[0][0].replace(/^part\//, '');
        b.byTime = ranked[0][1].time === ranked[0][1].n;
      }
      b.parts = ranked.length;
      b.ticks.sort((x, y) => x.time - y.time);
      delete b.counts;
    }
    const lane: Lane = { key: s.agent + ':' + s.session, agent: s.agent, session: s.session, tokens: turns.reduce((n, t) => n + t.tokens.total, 0), more: s.more_turns > 0, state: live?.state ?? null, blocks };
    reach(lane, live, at);
    for (const w of s.waits) {
      const end = w.end ?? at;
      if (end < dayStart) continue;
      lane.blocks.push({ kind: 'wait', start: Math.max(w.start, dayStart), end, live: w.end === null, label: null, byTime: false, parts: 0, ticks: [], tokens: 0, writes: 0, timed: 0, turns: 0, source: w.source });
    }
    if (live?.state === 'waiting' && !s.waits.some((w) => w.end === null))
      lane.blocks.push({ kind: 'wait', start: live.since ?? at, end: at, live: true, label: null, byTime: false, parts: 0, ticks: [], tokens: 0, writes: 0, timed: 0, turns: 0 });
    out.push(lane);
  }
  // A live session whose turns the service has not read yet still has a lane, from when it was seen.
  for (const n of now) {
    if (matched.has(n.session) || (n.state !== 'working' && n.state !== 'waiting')) continue;
    const lane: Lane = { key: n.agent + ':' + n.session, agent: n.agent, session: n.agent_session, tokens: n.tokens, more: false, state: n.state, blocks: [] };
    if (n.state === 'waiting') lane.blocks.push({ kind: 'wait', start: n.since ?? at, end: at, live: true, label: null, byTime: false, parts: 0, ticks: [], tokens: 0, writes: 0, timed: 0, turns: 0 });
    else reach(lane, n, at);
    out.push(lane);
  }
  for (const l of out) l.blocks.sort((a, b) => a.start - b.start || Number(a.kind === 'wait') - Number(b.kind === 'wait'));
  out.sort((a, b) => (a.blocks[0]?.start ?? at) - (b.blocks[0]?.start ?? at));
  const first = Math.min(at - HOUR, ...out.flatMap((l) => l.blocks.map((b) => b.start)));
  const start = Math.max(dayStart, Math.floor(first / HOUR) * HOUR);
  const end = at + Math.max(10 * MINUTE, (at - start) * 0.05);
  const span = (at - start) / HOUR, step = span <= 8 ? 1 : span <= 16 ? 2 : 3;
  const hours: number[] = [];
  for (let h = Math.ceil(start / HOUR) * HOUR; h <= at; h += step * HOUR) hours.push(h);
  return { lanes: out, start, end, hours };
}
/** What runs now reaches to `at`: a working session's last stretch, or a new one from when it began working. */
function reach(lane: Lane, live: UsageNow | undefined, at: number) {
  if (live?.state !== 'working') return;
  const work = lane.blocks.filter((b) => b.kind === 'work');
  const last = work.at(-1);
  const from = live.since ?? last?.end ?? at;
  if (last && from - last.end <= GAP) {
    last.end = Math.max(last.end, at);
    last.live = true;
  } else {
    const label = live.doing[0]?.name ?? null;
    lane.blocks.push({ kind: 'work', start: Math.min(from, at), end: at, live: true, label, byTime: false, parts: label ? 1 : 0, ticks: [], tokens: 0, writes: 0, timed: 0, turns: 0 });
  }
}

// ——— Where one session went ———

/** Precision for inspecting one child, including very small nonzero shares. */
export function subFigures(n: number, total: number) {
  const ratio = total ? n / total * 100 : 0;
  return { tokens: n >= 1e6 ? ONE.format(n / 1e6) + NB + 'M' : tokens(n),
    share: ratio > 0 && ratio < 0.05 ? 'under 0.1' + NB + '%' : percent(ratio) };
}

/** The service gives every counted child, in descending token order. */
export function flame(s: UsageSpent) {
  const subs = s.sub_agents.map((a) => ({ id: a.id, name: a.name ?? a.id,
    model: a.models?.join(', ') || 'Model unknown', tokens: a.tokens, figures: subFigures(a.tokens, s.tokens.total) }));
  return { total: s.tokens.total, main: s.main.total, sub: Math.max(0, s.tokens.total - s.main.total), subs };
}
