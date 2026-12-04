// The Statistics windows' reading of `usage.read` (statistics-read.ts): figures in words, limits as meters, lanes.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentLimits, ProjectUsage, UsageNow, UsageSession, UsageView } from '../../../core/proto/protocol.ts';
import { DAY, HOUR, MINUTE, doingWords, flame, lanes, lineRows, meters, partRows, perDay, percent, periodDays, periodWords, planWords, projectShares, providerRows, reportsSubAgents, scale, share, shortWords, subAgentsKnown, tokens, tokensLong } from './statistics-read.ts';

// Figures keep their unit on their line with a no-break space; the assertions read it as a plain space.
const plain = (v: unknown) => (v === undefined ? v : JSON.parse(JSON.stringify(v).replace(/\u00a0/g, ' ')));
const deepEqual = assert.deepEqual, equal = assert.equal;
Object.assign(assert, { deepEqual: (a: unknown, b: unknown, m?: string) => deepEqual(plain(a), b, m), equal: (a: unknown, b: unknown, m?: string) => equal(typeof a === 'string' ? plain(a) : a, b, m) });
const T = (total: number) => ({ input: total, output: null, cache_read: null, cache_write: null, reasoning: null, total });

test('a count reads short in a row and whole where it stands alone; a share never reads as a zero it is not', () => {
  assert.deepEqual([954, 9_528, 12_400, 4_210_000, 38_000_000, 2_945_000_000].map(tokens), ['954', '9.5 k', '12 k', '4.2 M', '38 M', '2,945 M']);
  assert.deepEqual([1_350_000_000, 38_000_000, 9_528].map(tokensLong), ['1.35 billion', '38 million', '9,528']);
  assert.deepEqual([24.94, 17, 1.2].map(percent), ['24.9 %', '17 %', '1.2 %']);
  assert.equal(share(1, 1000), 'under 1 %');
  assert.equal(share(58, 100), '58 %');
  assert.equal(share(0, 100), '0 %');
  assert.equal(planWords('max'), 'Max plan');
  assert.equal(planWords(null), '');
});

test('a live session says what it does where the service knows, and that it waits on the person', () => {
  const n = (o: Partial<UsageNow>): UsageNow => ({ session: 's', agent: 'claude', agent_session: null, project: 'p', terminal: null, state: 'working', doing: [], since: null, tokens: null, tokens_at: null, worker: false, ...o });
  assert.equal(doingWords(n({ doing: [{ word: 'writing', at: 'part/core', part: 'part/core', name: 'Core', since: 1 }] })), 'writes in Core');
  assert.equal(doingWords(n({ doing: [{ word: 'building', at: 'package/board-order', part: 'part/board', name: 'Board order', since: 1 }] })), 'builds the package Board order');
  assert.equal(doingWords(n({ state: 'waiting' })), 'waits on you in its terminal');
  assert.equal(doingWords(n({ state: 'prompt' })), 'is at its prompt');
  assert.equal(doingWords(n({})), 'is working');
});

test('a limit is a meter with its reset and the time gone; an absent window is absent and an unknown one says why', () => {
  const at = Date.parse('2026-12-02T14:40:00Z');
  const l: AgentLimits = { agent: 'claude', plan: 'max', limited: true, reading: false, provider: null, windows: [
    { kind: 'five_hour', name: 'five_hour', state: { state: 'absent' }, read: at, source: 'get_usage' },
    { kind: 'weekly', name: 'seven_day', state: { state: 'used', percent: 24.9, resets: at + 5 * DAY }, read: at, source: 'get_usage' },
    { kind: 'model', name: 'Fable', state: { state: 'used', percent: 17, resets: null }, read: at, source: 'get_usage' },
    { kind: 'spend', name: 'spend', state: { state: 'absent' }, read: at, source: 'get_usage' },
    { kind: 'other', name: 'bucket', state: { state: 'unknown', why: 'The agent named no share used.' }, read: at, source: 'get_usage' },
  ] };
  const m = meters(l, at);
  assert.deepEqual(m.map((x) => [x.label, x.value, x.state]), [
    ['Weekly', '24.9 %', 'used'], ['Fable', '17 %', 'used'], ['bucket', 'unknown', 'unknown'],
  ]);
  assert.ok(Math.abs(m[0]!.elapsed! - 2 / 7) < 1e-9);
  assert.equal(m[0]!.span, 'of the week');
  assert.equal(m[0]!.resets, at + 5 * DAY);
  assert.equal(m[0]!.split, undefined, 'no model share was reported');
  assert.equal(m[1]!.elapsed, undefined, 'a model window of unknown length has no time gone');
  assert.equal(m[2]!.words, 'The agent named no share used.');
  assert.equal(m[2]!.fraction, undefined);

  const provider = { read: at, window_started: null, day: null, week: null, surfaces: [],
    models: [{ name: 'Fable', used_percent_of_weekly: 8, allowance_percent_of_weekly: 50 }] };
  assert.deepEqual(meters({ ...l, provider }, at)[0]!.split, {
    models: [{ name: 'Fable', percent: 8 }], other: 16.9, fractionOfFill: 8 / 24.9,
  });
  const spend = l.windows.find(w => w.kind === 'spend')!;
  const credits = (state: typeof spend.state) => meters({ ...l, windows: [{ ...spend, state }] }, at);
  assert.deepEqual(credits({ state: 'absent' }), []);
  const [used] = credits({ state: 'used', percent: 0, resets: null });
  assert.deepEqual([used!.label, used!.value, used!.fraction], ['Usage credits', '0 %', 0]);
  const [on] = credits({ state: 'unknown', why: 'On' });
  assert.deepEqual([on!.label, on!.words, on!.fraction ?? null], ['Usage credits', 'On', null]);
});

test("Claude Code's reading of the week passes on as the provider's figures and words", () => {
  const rows = providerRows({ read: 1, window_started: null, day: null, models: [{ name: 'Fable', used_percent_of_weekly: 8, allowance_percent_of_weekly: 50 }],
    surfaces: [{ key: 'claude_code', name: 'Claude Code', percent: 100, percent_of_limit: 21 }],
    week: { requests: 9528, sessions: 63, habits: [{ key: 'subagent_heavy', percent: 100, count: 3 }, { key: 'long_context', percent: 87, count: 2 }],
      advice: [{ key: 'long_context', percent: 87, title: 'Start fresh when you switch tasks', detail: 'run /clear' }], agents: [{ name: 'general-purpose', percent: 74 }], skills: [], plugins: [], mcp_servers: [] } });
  assert.deepEqual(rows.map((r) => [r.text, r.known]), [
    ['9,528 requests in 63 sessions', 'provider'],
    ['100 % of the week’s use came from Claude Code', 'provider'],
    ['Fable took 8 % of the weekly allowance, of 50 % it may take', 'provider'],
    ['Heavy use of sub-agents 100 %, long contexts 87 %', 'provider'],
    ['Start fresh when you switch tasks', 'provider-words'],
    ['Sub-agents by kind: general-purpose 74 %', 'provider'],
  ]);
});

const view = (o: Partial<UsageView>): UsageView => ({ read: 1, reading: false, sources: [{ agent: 'claude', tokens: 'measured', turns: true, limits: 'measured', note: null, sub_agents: 'measured', short: false },
  { agent: 'codex', tokens: 'measured', turns: true, limits: 'measured', note: null, sub_agents: 'measured', short: false }, { agent: 'agy', tokens: 'measured', turns: true, limits: 'measured', note: 'short', sub_agents: 'unknown', short: true }],
limits: [], days: [], sessions: [], period: { from: '2026-11-26', to: '2026-12-02' }, now: [], projects: [], project: null, ...o });

test('tokens per day stack by agent in the service order over the period, and a scale rounds above the largest', () => {
  assert.equal(periodDays({ from: '2026-11-26', to: '2026-12-02' }).length, 7);
  assert.equal(periodWords({ from: '2026-11-24', to: '2026-11-30' }), '24 to 30 November');
  assert.equal(periodWords({ from: '2026-11-26', to: '2026-12-02' }), '26 November to 2 December');
  const d = (day: string, agent: string, total: number, sub = 0, project: string | null = 'p') => ({ day, agent, model: null, project, tokens: T(total), sub_agents: T(sub), known: 'measured' as const });
  const v = view({ days: [d('2026-11-25', 'claude', 99), d('2026-11-26', 'codex', 300), d('2026-11-26', 'claude', 100, 60), d('2026-12-02', 'claude', 50, 0, 'q'), d('2026-12-02', 'agy', 10)] });
  const all = perDay(v);
  assert.deepEqual(all.agents.map((a) => [a.agent, a.tokens, a.sub]), [['claude', 150, 60], ['codex', 300, 0], ['agy', 10, 0]], 'a day before the period is left out');
  assert.equal(all.days[0]!.total, 400);
  assert.equal(all.max, 400);
  assert.deepEqual(perDay(v, 'q').agents.map((a) => a.agent), ['claude']);
  assert.deepEqual(scale(400), { top: 400, lines: [0, 200, 400] });
  assert.deepEqual(scale(2_400_000_000), { top: 3e9, lines: [0, 1.5e9, 3e9] });
  assert.deepEqual(scale(520), { top: 600, lines: [0, 300, 600] });
  const shares = projectShares(view({ projects: [{ project: null, tokens: T(5), sub_agents: T(0), sessions: 1 }, { project: 'a', tokens: T(2), sub_agents: T(0), sessions: 1 }, { project: 'b', tokens: T(9), sub_agents: T(0), sessions: 1 }] }));
  assert.deepEqual(shares.rows.map((r) => r.project), ['b', 'a', null]);
  assert.equal(shares.total, 16);
});

const project = (o: Partial<ProjectUsage>): ProjectUsage => ({ project: 'p', parts: [], writes: { writes: 0, by_session: 0, by_time: 0 }, lines: [], lines_known: 'measured', lines_note: null, lines_read: null, runs: [], sessions: [], more_sessions: 0, registry: false, ...o });

test('tokens and lines per part: the largest first, what no part holds last, and lines all outside the parts said so', () => {
  const p = project({
    parts: [{ part: 'part/core', name: 'Core', tokens: 30, estimated: 10, writes: 3, turns: 2 }, { part: 'part/site', name: 'Site', tokens: 0, estimated: 0, writes: 0, turns: 0 },
      { part: 'part/board', name: 'Board', tokens: 50, estimated: 0, writes: 4, turns: 1 }, { part: null, name: null, tokens: 20, estimated: 0, writes: 0, turns: 3 }],
    lines: [{ part: 'part/core', from: 'commits', package: null, agent: null, session: null, joined: null, added: 10, removed: 2, files: 1, commits: 1 },
      { part: null, from: 'commits', package: null, agent: null, session: null, joined: null, added: 100, removed: 0, files: 3, commits: 2 },
      { part: 'part/board', from: 'package', package: 'package/order', agent: 'codex', session: 'x', joined: null, added: 40, removed: 4, files: 2, commits: 0 }],
    runs: [{ package: 'package/order', part: 'part/board', thought: 't', state: 'building', agent: 'codex', session: 'x', terminal: null, started: 1, last: 2, tokens: 9, added: 40, removed: 4, files: 2 }],
  });
  const parts = partRows(p);
  assert.deepEqual(parts.rows.map((r) => r.name), ['Board', 'Core', 'no part written'], 'a part no turn wrote to is left out');
  assert.equal(parts.total, 100);
  const many = partRows(project({ parts: Array.from({ length: 11 }, (_, i) => ({ part: 'part/p' + i, name: 'P' + i, tokens: 100 - i, estimated: 0, writes: 1, turns: 1 })) }), 8);
  assert.deepEqual(many.rows.map((r) => [r.name, r.tokens]).slice(7), [['P7', 93], ['3 more parts', 92 + 91 + 90]], 'the smallest parts stand as one row');
  assert.equal(many.total, 1045, 'the whole is every part');
  const lines = lineRows(p);
  assert.deepEqual(lines.rows.map((r) => [r.name, r.added, r.removed, r.from, r.underWay]), [['Board', 40, 4, 'package', true], ['Core', 10, 2, 'commits', false], ['no part', 100, 0, 'commits', false]]);
  assert.equal(lines.most, 44, 'the largest mapped part sets the bar scale');
  assert.equal(lines.outside, false);
  assert.equal(lineRows(project({ lines: [p.lines[1]!] })).outside, true);
  assert.equal(lineRows(project({})).outside, false);
});

test('what the service says of a source decides the words: sub-agents reported or not, a count that can run short, and why no line is in a part', () => {
  const v = view({});
  assert.deepEqual(['claude', 'codex', 'agy', 'unlisted'].map((a) => [reportsSubAgents(v, a), subAgentsKnown(v, a)]), [[true, 'measured'], [true, 'measured'], [false, 'unknown'], [false, 'unknown']]);
  assert.deepEqual(['claude', 'agy', 'unlisted'].map((a) => shortWords(v, a) ?? null), [null, 'can be short', null]);
  const other = view({ sources: [{ ...v.sources[0]!, agent: 'agy', sub_agents: 'estimated', short: false }, { ...v.sources[2]!, agent: 'claude' }] });
  assert.deepEqual([reportsSubAgents(other, 'agy'), reportsSubAgents(other, 'claude'), shortWords(other, 'agy') ?? null, shortWords(other, 'claude')], [true, false, null, 'can be short'], 'the words follow the field, never the agent');
  assert.equal(lineRows(project({ registry: false })).why, 'None. No file of this project is mapped to a part.');
  assert.equal(lineRows(project({ registry: true })).why, 'None. No changed file is mapped to a part.');
});

test("today's lanes: one per session, stretches named by the part written most, waits, and what runs now reaching now", () => {
  const day = Date.parse('2026-12-02T00:00:00Z'), at = day + 14 * HOUR + 40 * MINUTE, m = (h: number, min = 0) => day + h * HOUR + min * MINUTE;
  const turn = (from: number, to: number, total: number, writes: [number, string | null, 'session' | 'time'][] = [], sub = false) =>
    ({ time: from, end: to, model: null, sub_agent: sub, tokens: T(total), writes: writes.map(([time, part, joined]) => ({ time, part, joined })) });
  const s = (session: string, agent: string, turns: ReturnType<typeof turn>[], waits: UsageSession['waits'] = []): UsageSession => ({ agent, session, terminal: null, folder: null, project: 'p', models: [],
    first: turns[0]!.time, last: turns.at(-1)!.end, tokens: T(0), sub_agents: T(0), agent_cost_usd: null, known: 'measured', note: null, unread: 0, read: 0, turns, more_turns: 0, waits, worker: false });
  const names = new Map([['part/core', 'Core'], ['part/site', 'Site'], ['part/board', 'Board']]);
  const sessions = [
    s('b', 'codex', [turn(m(11, 40), m(12, 30), 100, [[m(11, 50), 'part/board', 'time'], [m(12, 0), 'part/board', 'time']]), turn(m(12, 32), m(14, 2), 21, [[m(13), 'part/core', 'session']])]),
    s('a', 'claude', [turn(m(8, 30), m(9, 40), 50, [[m(9), 'part/core', 'session'], [m(9, 10), 'part/site', 'session'], [m(9, 20), 'part/core', 'session']]), turn(m(9, 0), m(9, 30), 7, [], true),
      turn(m(10, 0), m(10, 40), 30, [[m(10, 10), 'part/site', 'session']]), turn(m(14, 20), m(14, 30), 5)], [{ start: m(9, 41), end: m(9, 58), source: 'question' }]),
  ];
  const now: UsageNow[] = [
    { session: 'live-a', agent: 'claude', agent_session: 'a', project: 'p', terminal: null, state: 'working', doing: [], since: m(14, 20), tokens: 92, tokens_at: m(14, 30), worker: false },
    { session: 'live-c', agent: 'agy', agent_session: null, project: 'p', terminal: null, state: 'waiting', doing: [], since: m(14, 31), tokens: null, tokens_at: null, worker: false },
  ];
  const got = lanes(sessions, now, names, at, day);
  assert.deepEqual(got.lanes.map((l) => [l.agent, l.tokens, l.state]), [['claude', 92, 'working'], ['codex', 121, null], ['agy', null, 'waiting']]);
  const a = got.lanes[0]!.blocks;
  assert.deepEqual(a.map((b) => [b.kind, b.label, b.live, b.writes]), [['work', 'Core', false, 3], ['wait', null, false, 0], ['work', 'Site', false, 1], ['work', null, true, 0]]);
  assert.equal(a[0]!.tokens, 57, 'a sub-agent under way inside the stretch counts in it');
  assert.equal(a[3]!.end, at, 'the working stretch reaches now');
  const b = got.lanes[1]!.blocks;
  assert.equal(b.length, 1, 'turns two minutes apart run on as one stretch');
  assert.deepEqual([b[0]!.label, b[0]!.byTime, b[0]!.timed, b[0]!.parts], ['Board', true, 2, 2]);
  assert.deepEqual(got.lanes[2]!.blocks.map((x) => [x.kind, x.start, x.live]), [['wait', m(14, 31), true]]);
  assert.equal(got.start, m(8));
  assert.deepEqual(got.hours.map((h) => (h - day) / HOUR), [8, 9, 10, 11, 12, 13, 14]);
  assert.ok(got.end > at);
});

test('the explorer keeps every child, its recorded label and models, and its share of the whole session', () => {
  const subs = Array.from({ length: 62 }, (_, i) => ({ id: 'id-' + i, tokens: i ? 1 : 196_900_000,
    name: i ? null : 'Read the board code', models: i ? [] : ['Opus', 'Sonnet'] }));
  const total = 2_625_000_000;
  const f = flame({ agent: 'claude', session: 's', terminal: null, worker: false, first: 0, last: 1, tokens: T(total),
    main: T(total - 196_900_061), sub_agents: subs, more_sub_agents: 0 });
  assert.equal(f.sub, 196_900_061);
  assert.equal(f.subs.length, 62);
  assert.deepEqual(f.subs[0], { id: 'id-0', name: 'Read the board code', model: 'Opus, Sonnet', tokens: 196_900_000,
    figures: { tokens: '196.9 M', share: '7.5 %' } });
  assert.deepEqual(f.subs.at(-1), { id: 'id-61', name: 'id-61', model: 'Model unknown', tokens: 1,
    figures: { tokens: '1', share: 'under 0.1 %' } });
});
