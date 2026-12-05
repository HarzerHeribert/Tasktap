// “Many views”, Statistics: the two windows (ui/src/workspace/statistics.tsx) on a real Align52 service built with its
// test fixtures, given its figures through `fixture.usage` (docs/build/many-views-statistics-service.md). Across
// projects, at the top of the sidebar: what runs now and where, each session a statement on one surface with its agent
// as the subject (the one that waits on the person first, still, in amber, with the key to its terminal; the working
// ones with their work sign and shimmering words), each agent's limits on a surface of its own with a meter per window,
// its reset and the time gone as a tick, absent windows omitted, an
// unknown one unknown, tokens per day by agent, which project took what, the sub-agents' part, and Claude Code's own reading of the
// week as the provider's figures and words. Inside one project, beside its readings of the plan: the same figures by
// part, today's lanes on one surface named by the part each stretch wrote to with a tick per write (hollow where tied by
// time), amber where an agent waited, a stretch too narrow for its name showing none and naming itself whole under the
// pointer, the running one under the foundation's light, now at the right running with the clock; lines per part, and a project whose changed lines lie
// in no part says so in one statement; where each session's tokens went. Every figure against the fixture's numbers,
// no money anywhere, nothing that takes or gives room while figures change (measured on every frame), the end state at
// once where motion is reduced, and no sideways scroll at a phone's width.
// node scripts/statistics-check.cjs [--webkit] [--pictures <dir>]
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { duration, finishMotion, nextFrames, recordTiming, waitFinite, waitGone } = require('./certain.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');

const name = engine.name();
const at = process.argv.indexOf('--pictures');
const out = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const M = 1e6, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
// Figures keep their unit on their line with a no-break space; the assertions read it as a plain space.
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v).replace(/\u00a0/g, ' ')));
const deepEqual = assert.deepEqual, equal = assert.equal;
Object.assign(assert, { deepEqual: (a, b, m) => deepEqual(plain(a), b, m), equal: (a, b, m) => equal(typeof a === 'string' ? plain(a) : a, b, m) });

const uuid7 = (n) => {
  const hex = (Date.now() + n).toString(16).padStart(12, '0') + crypto.randomUUID().replace(/-/g, '').slice(12);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

/** A git checkout with one old commit, written by hand: the service asks git for its numbers, and this check runs no
 *  program of its own. */
function checkout(root) {
  const g = path.join(root, '.git');
  for (const d of ['objects', 'refs/heads', 'refs/tags']) fs.mkdirSync(path.join(g, d), { recursive: true });
  fs.writeFileSync(path.join(g, 'HEAD'), 'ref: refs/heads/main\n');
  fs.writeFileSync(path.join(g, 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = false\n');
  const object = (type, body) => {
    const raw = Buffer.concat([Buffer.from(type + ' ' + body.length + '\0'), body]);
    const id = crypto.createHash('sha1').update(raw).digest('hex');
    fs.mkdirSync(path.join(g, 'objects', id.slice(0, 2)), { recursive: true });
    fs.writeFileSync(path.join(g, 'objects', id.slice(0, 2), id.slice(2)), zlib.deflateSync(raw));
    return id;
  };
  const tree = object('tree', Buffer.alloc(0));
  const who = 'Fixture <fixture@example.com> 1600000000 +0000';
  fs.writeFileSync(path.join(g, 'refs/heads/main'), object('commit', Buffer.from(`tree ${tree}\nauthor ${who}\ncommitter ${who}\n\nStart.\n`)) + '\n');
}

function plan(root, parts) {
  const dir = path.join(root, '.align52/project');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'parts.md'), '# Parts\n\n' + parts.map(([n, key]) => '## ' + n + '\nKey: part/' + key + '\n\n' + n + ' does its part.\n').join('\n'));
  checkout(root);
}

/** The figures the service is given, in millions of tokens, and what each window must show of them. */
function figures(T, P, Q, L, terminal) {
  const day = new Date(T).setHours(0, 0, 0, 0);
  const h = (hh, mm = 0) => day + hh * HOUR + mm * MIN;
  const ago = (k) => day - k * DAY + 12 * HOUR;
  const tokens = (m) => ({ input: Math.round(m * M * 0.1), output: Math.round(m * M * 0.02), cache_read: Math.round(m * M * 0.8), cache_write: Math.round(m * M) - Math.round(m * M * 0.1) - Math.round(m * M * 0.02) - Math.round(m * M * 0.8), reasoning: null, total: Math.round(m * M) });
  const turn = (from, to, m, sub = false) => ({ time: from, end: to, model: 'fixture-model', sub_agent: sub, tokens: tokens(m), writes: [] });
  const session = (agent, id, project, turns, worker = false) => {
    const total = turns.reduce((n, t) => n + t.tokens.total, 0) / M, sub = turns.filter((t) => t.sub_agent).reduce((n, t) => n + t.tokens.total, 0) / M;
    return { agent, session: id, terminal: null, folder: null, project, models: ['fixture-model'], first: turns[0].time, last: Math.max(...turns.map((t) => t.end)),
      tokens: tokens(total), sub_agents: tokens(sub), agent_cost_usd: 12.5, known: 'measured', note: agent === 'agy' ? 'Antigravity’s transcript can miss a generation.' : null,
      unread: 0, read: T - 2 * MIN, turns, more_turns: 0, waits: [], worker };
  };
  const old = [100, 200, 150, 120, 80, 160];
  const sessions = [
    session('claude', 'cc-1', P, [turn(h(8, 30), h(9, 40), 30), turn(h(9), h(9, 30), 20, true), turn(h(10), h(10, 45), 12), turn(h(14, 10), h(14, 30), 10)]),
    session('codex', 'cx-1', P, [turn(h(11, 40), h(14, 2), 121)], true),
    session('claude', 'cc-2', P, [turn(h(7, 30), h(8, 45), 40), turn(h(9, 10), h(9, 50), 15)]),
    session('agy', 'ag-1', P, [turn(h(12), h(12, 50), 31)]),
    session('claude', 'cc-old', P, old.flatMap((m, i) => [turn(ago(6 - i), ago(6 - i) + 40 * MIN, m * 0.4), turn(ago(6 - i) + 5 * MIN, ago(6 - i) + 30 * MIN, m * 0.6, true)])),
    session('codex', 'cx-old', P, [turn(ago(5), ago(5) + HOUR, 300), turn(ago(3), ago(3) + HOUR, 250), turn(ago(1), ago(1) + HOUR, 280), turn(ago(1) + 10 * MIN, ago(1) + 40 * MIN, 80, true)]),
    session('codex', 'cx-q', Q, [turn(ago(2), ago(2) + HOUR, 90)]),
    session('claude', 'cc-3', Q, [turn(h(13), h(14, 20), 9)]),
    session('claude', 'cc-x', null, [turn(ago(4), ago(4) + HOUR, 40)]),
    session('agy', 'ag-l', L, [turn(h(11), h(12, 30), 25)]),
  ];
  const read = T - 3 * MIN;
  const limits = [
    { agent: 'claude', plan: 'max', limited: true, reading: false, windows: [
      { kind: 'weekly', name: 'seven_day', state: { state: 'used', percent: 24.9, resets: T + 5 * DAY }, read, source: 'get_usage' },
      { kind: 'five_hour', name: 'five_hour', state: { state: 'absent' }, read, source: 'get_usage' },
      { kind: 'model', name: 'Fable', state: { state: 'used', percent: 17, resets: null }, read, source: 'get_usage' },
      { kind: 'spend', name: 'spend', state: { state: 'absent' }, read, source: 'get_usage' },
    ], provider: { read, window_started: T - 2 * DAY, day: null,
      surfaces: [{ key: 'claude_code', name: 'Claude Code', percent: 100, percent_of_limit: 21 }],
      models: [{ name: 'Fable', used_percent_of_weekly: 8, allowance_percent_of_weekly: 50 }],
      week: { requests: 9528, sessions: 63, habits: [{ key: 'subagent_heavy', percent: 100, count: 3 }, { key: 'long_context', percent: 87, count: 2 }],
        advice: [{ key: 'long_context', percent: 87, title: 'Start fresh when you switch tasks', detail: 'run /clear' }],
        agents: [{ name: 'general-purpose', percent: 74 }], skills: [], plugins: [], mcp_servers: [] } } },
    { agent: 'codex', plan: 'pro', limited: true, reading: false, provider: null, windows: [
      { kind: 'weekly', name: 'codex', state: { state: 'used', percent: 1.2, resets: T + 6 * DAY }, read, source: 'rollout' },
      { kind: 'five_hour', name: 'codex', state: { state: 'unknown', why: 'The agent named no share used.' }, read, source: 'rollout' },
    ] },
    { agent: 'agy', plan: null, limited: null, reading: false, provider: null, windows: [
      { kind: 'other', name: 'gemini-pro', state: { state: 'used', percent: 38, resets: T + 3 * HOUR }, read, source: 'status_payload' },
    ] },
  ];
  const waits = [{ agent: 'claude', session: 'cc-2', start: h(8, 50), end: h(9, 5), source: 'question' }, { agent: 'claude', session: 'cc-3', start: h(14, 31), end: null, source: 'question' }];
  const w = (agent, session, time, place) => ({ project: P, agent, session, time, place });
  const writes = [
    w('claude', 'cc-1', h(8, 45), 'part/workspace-window'), w('claude', 'cc-1', h(9, 15), 'part/workspace-window'), w('claude', 'cc-1', h(10, 20), 'part/workspace-window'), w('claude', 'cc-1', h(14, 20), 'part/workspace-window'),
    w('codex', 'cx-1', h(12), 'part/record'), w('codex', 'cx-1', h(13), 'part/record'), w('codex', null, h(13, 40), 'part/record'),
    w('claude', 'cc-2', h(8), 'part/core'), w('claude', 'cc-2', h(8, 20), 'part/core'), w('claude', 'cc-2', h(9, 30), 'part/site'),
    w('agy', 'ag-1', h(12, 30), 'part/site'),
  ];
  const file = (p, part, added, removed) => ({ path: p, part, added, removed });
  const commits = [
    { project: P, time: h(13, 30), agent: 'claude', files: [file('ui/board.ts', 'part/board', 120, 14), file('ui/window.ts', 'part/workspace-window', 60, 20), file('README.md', null, 5, 1)] },
    { project: P, time: h(10), agent: null, files: [file('core/a.rs', 'part/core', 30, 3)] },
    { project: Q, time: h(12), agent: 'codex', files: [file('notes/a.md', null, 300, 100), file('notes/b.md', null, 100, 20)] },
    // The ledger has a code registry, and none of what changed lies in what it maps.
    { project: L, time: h(12), agent: 'agy', files: [file('docs/a.md', null, 50, 5)] },
  ];
  const live = (agent, agent_session, project, state, since, m, doing = [], worker = false, n = 0, terminal = null) =>
    ({ session: uuid7(n), agent, agent_session, project, terminal, state, doing, since, tokens: m === null ? null : Math.round(m * M), tokens_at: since, worker });
  const now = [
    live('claude', 'cc-1', P, 'working', h(14, 10), 72, [{ word: 'writing', at: 'part/workspace-window', part: 'part/workspace-window', name: 'Workspace window', since: h(14, 20) }], false, 1),
    live('codex', 'cx-1', P, 'working', h(11, 40), 121, [{ word: 'building', at: 'package/board-order', part: 'part/board', name: 'Board order', since: h(11, 40) }], true, 2),
    live('claude', 'cc-3', Q, 'waiting', h(14, 31), 9, [], false, 3, terminal),
    live('agy', 'ag-l', L, 'prompt', null, null, [], false, 4),
  ];
  return { day, h, ago, fixture: { sessions, limits, waits, writes, commits, now } };
}

/** Every box a figure change could move: the bands, their rows and the lanes. */
const BOXES = `(() => {
  const all = [...document.querySelectorAll('.stat-band, .stat-two > section, .stat-rows > *, .stat-now-row, .stat-lane-label, .stat-track, .stat-meter-row, .stat-kpis > div, .stat-day, .stat-flame-row')];
  // Where layout put each box, transforms left out: a bar rising by its scale takes no room.
  const box = (e) => { let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [y, x, e.offsetWidth, e.offsetHeight].join(','); };
  const sideways = [...document.querySelectorAll('.statistics, .project-page')].some((s) => s.scrollWidth > s.clientWidth);
  return all.map(box).join(';') + (sideways ? ';sideways' : '');
})()`;
/** Records the boxes on every frame from now on into window.__frames. */
const WATCH = `(() => {
  const host = document.querySelector('.statistics');
  const frames = [];
  let rises = 0, awayCount = 0, startAt = 0;
  const rising = () => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.statistics') && a.effect.getKeyframes().some((k) => /scale/.test(k.transform ?? ''))).length;
  const away = () => document.getAnimations().filter((a) => { const t = a.effect?.target; if (!t?.closest?.('.statistics') || a instanceof CSSAnimation) return false; const r = t.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight; }).length;
  const sample = () => {
    frames.push(${BOXES});
    const r = rising();
    if (r > 0 && !startAt) startAt = performance.now();
    rises = Math.max(rises, r);
    awayCount = Math.max(awayCount, away());
  };
  sample();
  const ro = new ResizeObserver(sample);
  ro.observe(host);
  const mo = new MutationObserver(sample);
  mo.observe(host, { childList: true, subtree: true, attributes: true });
  window.__statWatch = {
    sample,
    stop: () => { sample(); ro.disconnect(); mo.disconnect(); return { frames, rises, away: awayCount, measuredMs: startAt ? performance.now() - startAt : 0 }; },
  };
})()`;

async function main() {
  const temp = temporaryFolder(path.join(os.tmpdir(), 'stv-'));
  const root = path.join(temp, 'align52'), notes = path.join(temp, 'notes'), ledger = path.join(temp, 'ledger');
  plan(root, [['Board', 'board'], ['Core', 'core'], ['Record', 'record'], ['Site', 'site'], ['Workspace window', 'workspace-window']]);
  plan(notes, [['Notes', 'notes']]);
  plan(ledger, [['Ledger', 'ledger']]);
  // A code registry that maps a folder no commit touched.
  fs.writeFileSync(path.join(ledger, '.align52/project/code.json'), '{"bindings":[{"code":{"kind":"folder","path":"src/"},"at":"part/ledger","samples":{}}]}');
  const records = scene('beside'), P = records.ids.projects.cuegrid, Q = records.ids.projects.fieldnotes, L = records.ids.projects.ledger;
  const T = new Date().setHours(14, 40, 0, 0);
  const zone = -new Date(T).getTimezoneOffset();
  // The session that waits on the person runs in one of the scene's terminals, so its row can show it.
  const F = figures(T, P, Q, L, records.ids.timer.terminal);
  const core = await planService(temp);
  const device = core.rpc;
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    await device('fixture.clock', { now: T });
    await device('project.add', { id: P, folder: root });
    await device('project.add', { id: Q, folder: notes });
    await device('project.add', { id: L, folder: ledger });
    await device('fixture.usage', F.fixture);
    // The service reads the agents' folders, each project's plan and its git in the background; the figures are whole once all are read.
    const ask = (project) => device('usage.read', { day: null, zone, refresh: false, project, from: null, to: null });
    for (let i = 0; ; i++) {
      const [p, q, l] = [await ask(P), await ask(Q), await ask(L)];
      if (p.read !== null && p.project?.lines_known === 'measured' && q.project?.lines_known === 'measured' && l.project?.lines_known === 'measured' && p.project.parts.length) break;
      await new Promise((ok) => setTimeout(ok, 50));
    }
    const served = await ask(P);
    step('the service holds the figures');

    const shown = structuredClone(records);
    Object.assign(shown.projects.find((p) => p.id === P), { name: 'align52', folder: root });
    Object.assign(shown.projects.find((p) => p.id === Q), { folder: notes });
    Object.assign(shown.projects.find((p) => p.id === L), { folder: ledger });
    for (const [id, name] of [['agy', 'Antigravity'], ['copilot', 'Copilot'], ['cursor-agent', 'Cursor']]) {
      shown.agents.push({ ...shown.agents.find((a) => a.id === 'claude'), id, name });
    }
    shown.liveFromService = true;
    delete shown.projectPlan;
    const VIEW = { width: 1440, height: 900 };
    // The overview in the workspace window, a project's statistics in the window of its plan.
    const openPage = async (query) => {
      const p = await open(browser, { label: 'workspace', records: shown, url: server.url, viewport: VIEW, dpr: out ? 2 : 1, projectFixture: await core.connect(), fixed: T,
        query, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(P) + ');' });
      p.setDefaultTimeout(0);
      await p.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 0 });
      pages.push(p);
      return p;
    };
    const pages = [];
    let page = await openPage('');
    const text = (sel) => page.locator(sel).evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    const shot = async (file) => { if (out) await page.screenshot({ path: path.join(out, name + '-' + file + '.png'), fullPage: false }); };
    const scrollShots = async (file, scroller) => {
      if (!out) return;
      const n = await page.evaluate((s) => { const el = document.querySelector(s); return Math.ceil(el.scrollHeight / el.clientHeight); }, scroller);
      for (let i = 0; i < n; i++) {
        await page.evaluate(([s, k]) => { const el = document.querySelector(s); el.scrollTop = k * (el.clientHeight - 80); }, [scroller, i]);
        await waitGone(page, '[data-rise-state="rising"]');
        await waitFinite(page, '.statistics');
        await shot(file + '-' + (i + 1));
      }
      await page.evaluate((s) => (document.querySelector(s).scrollTop = 0), scroller);
    };

    // ——— Across projects, at the top of the sidebar ———
    const place = page.locator('.side .tree > .stat-place');
    assert.equal(await page.locator('.side .tree > *').first().evaluate((e) => e.classList.contains('stat-place')), true, 'Statistics stands first in the sidebar, where Home once stood');
    await place.click();
    await page.locator('.statistics .stat-now-row').first().waitFor();
    assert.equal(await place.getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('.bar .crumb b').textContent(), 'Statistics');
    await waitGone(page, '[data-rise-state="rising"]');
    await waitFinite(page, '.statistics');
    await scrollShots('overview', '.statistics');
    // Each of the craft round's pieces on its own, to stand beside its sketch.
    const piece = async (file, sel) => { if (out) { await page.locator(sel).scrollIntoViewIfNeeded(); await finishMotion(page.locator('.statistics')); await page.locator(sel).screenshot({ path: path.join(out, name + '-' + file + '.png') }); } };
    await piece('now', '.stat-band[aria-label=Now]');
    await piece('limits', '.stat-band[aria-label=Limits]');

    // Now: one surface, a head per session, the agent the subject of each statement; the one that waits on the person
    // first, in the amber and still, with the key to its terminal; the working ones with their work sign turning and
    // their words shimmering; what is unknown said so.
    assert.equal(await page.locator('.stat-band[aria-label=Now] > .craft-surface.stat-now').count(), 1, 'Now stands on one surface');
    const nowRows = await page.locator('.stat-now-row').evaluateAll((rows) => rows.map((r) => ({
      statement: r.querySelector('.craft-statement').textContent, facts: [...r.querySelector('.craft-facts').children].map((c) => c.textContent),
      state: r.dataset.state, working: !!r.querySelector('.craft-tile [data-sign=working]'), shimmer: r.querySelector('.craft-statement .craft-shimmer')?.firstChild.textContent ?? null,
      tone: r.querySelector('.craft-tile .amark')?.getAttribute('data-tone') ?? null, waits: r.querySelector('.craft-statement [data-tint=waits]') ? getComputedStyle(r.querySelector('.craft-statement [data-tint=waits]')).color : null,
      keys: [...r.querySelectorAll('.craft-key')].map((k) => k.textContent), tokens: r.querySelector('[data-figure=now-tokens]').dataset.value })));
    const asks = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--asks)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
    const hm = (t) => page.evaluate((x) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(x), t);
    assert.deepEqual(nowRows.map((r) => r.state), ['waiting', 'working', 'working', 'prompt'], 'the session that waits on the person stands first');
    assert.deepEqual([nowRows[0].statement, nowRows[0].facts, nowRows[0].keys], ['Claude Code waits on you in its terminal', ['fieldnotes', 'since ' + await hm(F.h(14, 31)), '9 M tokens'], ['Show its terminal']]);
    assert.equal(nowRows[0].waits, asks, 'the wait is said in the amber');
    assert.equal(nowRows[0].tone, 'asks', 'the waiting agent’s mark is amber');
    assert.ok(!nowRows[0].working && nowRows[0].shimmer === null, 'a waiting agent’s mark and words stand still');
    assert.deepEqual([nowRows[1].statement, nowRows[1].shimmer, nowRows[1].facts, nowRows[1].keys], ['Claude Code writes in Workspace window', 'writes in Workspace window', ['align52', 'since ' + await hm(F.h(14, 10)), '72 M tokens'], []]);
    assert.deepEqual([nowRows[2].statement, nowRows[2].shimmer, nowRows[2].facts], ['Codex builds the package Board order', 'builds the package Board order', ['align52', 'since ' + await hm(F.h(11, 40)), '121 M tokens']]);
    assert.ok(nowRows[1].working && nowRows[2].working, 'a working agent’s tile carries its work sign');
    assert.deepEqual([nowRows[3].statement, nowRows[3].facts, nowRows[3].working, nowRows[3].shimmer], ['Antigravity is at its prompt', ['ledger-api', 'tokens unknown'], false, null], 'what the service did not see is unknown, never a zero or a time');
    assert.equal(nowRows[3].tokens, '');
    // Still: nothing in the waiting row moves on any frame, while the working rows' signs and words run.
    const moving = () => page.evaluate(() => [...document.querySelectorAll('.stat-now-row')].map((r) => document.getAnimations().filter((a) => a.playState === 'running' && r.contains(a.effect?.target)).length));
    await waitFinite(page, '.stat-now');
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('.stat-now-row')];
      const count = (r) => document.getAnimations().filter((a) => a.playState === 'running' && r.contains(a.effect?.target)).length;
      return rows.length >= 4 && count(rows[1]) > 0 && count(rows[2]) > 0;
    }, null, { timeout: 0 });
    const motion = await moving();
    assert.equal(motion[0], 0, 'the waiting row stands still');
    assert.ok(motion[1] > 0 && motion[2] > 0, 'the working rows’ signs and words run: ' + motion);
    assert.equal(motion[3], 0, 'the row at its prompt stands still');
    const rowBox = await page.locator('.stat-now-row').first().evaluate((r) => JSON.stringify(r.getBoundingClientRect()));
    await nextFrames(page, 4);
    assert.equal(await page.locator('.stat-now-row').first().evaluate((r) => JSON.stringify(r.getBoundingClientRect())), rowBox, 'the waiting row keeps its place');
    step('now: one surface, waiting first and still in amber with its key, the working signs and words running, the unknown said so');

    // The limit rows keep the reset, the elapsed tick and the provider’s shares. Unknown windows give their reason.
    const limits = await page.locator('.stat-agent-limits').evaluateAll((blocks) => blocks.map((b) => ({ agent: b.dataset.agent, surface: b.classList.contains('craft-surface'),
      tile: !!b.querySelector(':scope > .craft-head .craft-tile .amark'), statement: b.querySelector(':scope > .craft-head .craft-statement').textContent,
      facts: [...b.querySelector(':scope > .craft-head .craft-facts').children].map((c) => c.textContent),
      rows: [...b.querySelectorAll('.stat-meter-row')].map((r) => {
        const meter = r.querySelector('.stat-meter')?.getBoundingClientRect();
        const fill = r.querySelector('.stat-meter-track > i')?.getBoundingClientRect();
        const tick = r.querySelector('.stat-time-tick')?.getBoundingClientRect();
        return { state: r.dataset.state, label: r.querySelector('.stat-meter-label').textContent, value: r.querySelector('.stat-figure')?.textContent ?? null,
          meter: !!meter, fill: fill ? fill.width / meter.width : null,
          gone: tick ? (tick.left + tick.width / 2 - meter.left) / meter.width * 100 : null,
          tick: !!tick && tick.top === meter.top - 3 && tick.bottom === meter.bottom + 3 && tick.width === 1,
          elapsedKnown: r.querySelector('[data-figure=elapsed]')?.dataset.known,
          words: [...(r.querySelector('.stat-meter-words')?.children ?? [])].map((x) => x.textContent), said: r.querySelector('.stat-meter-said')?.textContent ?? null };
      }) })));
    assert.deepEqual(limits.map((l) => l.agent), ['claude', 'codex', 'agy']);
    assert.ok(limits.every((l) => l.surface && l.tile), 'each agent’s limits stand on a surface of their own with the agent’s mark in the tile');
    assert.deepEqual([limits[0].statement, limits[0].facts], ['Claude Code', ['Max plan', 'read at ' + await hm(T - 3 * MIN), 'measured']]);
    assert.deepEqual(limits[0].rows.map(r => r.label), ['Weekly', 'Fable'], 'absent windows and disabled spending have no row');
    const [weekly, fable] = limits[0].rows;
    assert.deepEqual([weekly.label, weekly.value, weekly.state], ['Weekly', '24.9 %', 'used']);
    assert.ok(Math.abs(weekly.fill - 0.249) < 0.01, 'the weekly meter is filled to its share: ' + weekly.fill);
    assert.ok(Math.abs(weekly.gone - 100 * 2 / 7) < 0.5 && weekly.tick, 'the elapsed tick extends beyond the bar at two of seven days: ' + weekly.gone);
    assert.deepEqual(weekly.words.slice(0, -1), ['Fable 8 %', 'Other 16.9 %'], 'the time gone is the tick alone, without a sentence');
    assert.equal(weekly.elapsedKnown, 'estimated');
    assert.match(weekly.words.at(-1), /^resets \S/);
    assert.deepEqual([fable.label, fable.value, fable.gone, fable.words], ['Fable', '17 %', null, ['of its own allowance']]);
    const [cxWeekly, cxFive] = limits[1].rows;
    assert.deepEqual([cxWeekly.value, cxFive.label, cxFive.value, cxFive.meter, cxFive.said], ['1.2 %', 'Five hours', null, false, 'The agent named no share used.'], 'an unknown window says so and draws no meter');
    assert.deepEqual([limits[2].facts, limits[2].rows[0].label, limits[2].rows[0].value], [['terminal status', 'read at ' + await hm(T - 3 * MIN), 'measured'], 'gemini-pro', '38 %']);
    assert.equal(limits.length, 3, 'an agent that reported nothing has no surface: ' + limits.map(l => l.statement));
    assert.equal(await page.locator('.stat-agent-limits .stat-meter:not(:has(.stat-meter-track > i))').count(), 0, 'no bar stands empty for a window without a figure');
    step('limits: a surface per agent, aligned meters with reset and elapsed tick, absent windows omitted and unknown windows explained');

    // Tokens per day by agent: seven stacks, today's in full, each agent on its own tone.
    const days = await page.locator('.stat-day').evaluateAll((cols) => cols.map((c) => ({ value: +c.dataset.value, today: c.hasAttribute('data-today'),
      parts: [...c.querySelectorAll('.stat-stack > i')].map((i) => [i.dataset.agent, +i.dataset.value, i.dataset.tone]), h: c.querySelector('.stat-stack').getBoundingClientRect().height })));
    assert.deepEqual(days.map((d) => d.value / M), [100, 500, 190, 370, 170, 520, 313]);
    assert.deepEqual(days.map((d) => d.today), [false, false, false, false, false, false, true]);
    assert.deepEqual(days[6].parts, [['claude', 136 * M, 'ice'], ['codex', 121 * M, 'steel'], ['agy', 56 * M, 'mauve']]);
    assert.ok(Math.abs(days[5].h / days[1].h - 520 / 500) < 0.02, 'the stacks stand in the ratio of their days');
    const legend = await page.locator('.stat-legend-row').evaluateAll((rows) => rows.map((r) => [r.dataset.agent, r.querySelector('.stat-name').textContent, r.querySelector('[data-figure=agent-tokens]').textContent, r.querySelector('.stat-known').textContent]));
    assert.deepEqual(legend, [['claude', 'Claude Code', '986 M', 'measured'], ['codex', 'Codex', '1,121 M', 'measured'], ['agy', 'Antigravity', '56 M', 'measured, can be short']]);
    // What the service says of each source decides the words beside it: sub-agents reported, and a count that can run short.
    assert.deepEqual(served.sources.filter((x) => ['claude', 'codex', 'agy', 'copilot'].includes(x.agent)).map((x) => [x.agent, x.sub_agents, x.short]),
      [['claude', 'measured', false], ['codex', 'measured', false], ['agy', 'unknown', true], ['copilot', 'unknown', true]]);
    // Which project took what, and the sub-agents' part.
    const shares = await page.locator('.stat-days-block ~ section .stat-share-row').evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent)));
    assert.deepEqual(shares, [['align52', '', '92 %', '1,999 M'], ['fieldnotes', '', '5 %', '99 M'], ['ledger-api', '', '1 %', '25 M'], ['in no project', '', '2 %', '40 M']]);
    const subs = await page.locator('.stat-sub-row').evaluateAll((rows) => rows.map((r) => [r.dataset.agent, r.querySelector('[data-figure=sub]')?.textContent ?? r.querySelector('.stat-sub-figure').textContent, r.querySelector('.stat-known')?.textContent]));
    assert.deepEqual(subs, [['claude', '506 million', 'measured'], ['codex', '80 million', 'measured'], ['agy', 'not reported', 'unknown']]);
    const provider = await page.locator('.stat-provider-row').evaluateAll((rows) => rows.map((r) => [r.children[0].textContent, r.children[1].textContent]));
    assert.deepEqual(provider, [['9,528 requests in 63 sessions', 'provider\'s figure'], ['100 % of the week’s use came from Claude Code', 'provider\'s figure'],
      ['Fable took 8 % of the weekly allowance, of 50 % it may take', 'provider\'s figure'], ['Heavy use of sub-agents 100 %, long contexts 87 %', 'provider\'s figure'],
      ['Start fresh when you switch tasks', 'provider\'s words'], ['Sub-agents by kind: general-purpose 74 %', 'provider\'s figure']]);
    const noMoney = async () => assert.doesNotMatch(await page.locator('main').innerText(), /\$|€|£|USD|\bcost|\bprice/i, 'no money figure anywhere');
    await noMoney();
    step('days, projects, sub-agents and the provider’s reading as the fixture gives them; no money');

    // The key on the waiting row shows its terminal: its project's workspace with that terminal in front.
    await page.locator('.stat-now-row[data-state=waiting] .craft-key').click();
    await page.waitForFunction(([p, t]) => __ws.ui.view === p && __ws.L.selectedPane(__ws.layout(p))?.active === t, [P, records.ids.timer.terminal]);
    await place.click();
    await page.locator('.statistics .stat-now-row').first().waitFor();
    step('Show its terminal brings the waiting session’s terminal to the front');

    // ——— Inside the project ———
    const overview = page;
    page = await openPage('?project=' + P + '&tab=project');
    const viewStep = page.locator('.project-path .path-picker > button.path-step');
    await viewStep.waitFor();
    await viewStep.click();
    const statsItem = page.locator('.path-menu:popover-open').getByRole('menuitemradio', { name: 'Statistics', exact: true });
    await statsItem.waitFor();
    assert.equal(await statsItem.evaluate((b) => b.previousElementSibling?.classList.contains('path-menu-apart') && b.previousElementSibling.getAttribute('role') === 'separator'), true, 'Statistics stands after the readings, behind a hairline');
    await statsItem.click();
    await page.locator('.project-statistics .stat-kpis').waitFor();
    await page.locator('.project-statistics .stat-track').first().waitFor();
    await waitGone(page, '[data-rise-state="rising"]');
    await waitFinite(page, '.statistics');
    const scroller = '.project-page';
    await scrollShots('project', scroller);
    if (out) { const lanesBand = page.locator('.stat-band[aria-label="Who did what today"]'); await lanesBand.scrollIntoViewIfNeeded(); await finishMotion(lanesBand); await lanesBand.screenshot({ path: path.join(out, name + '-lanes.png') }); }
    const kpi = await page.locator('.stat-kpis > div').evaluateAll((ds) => ds.map((d) => d.textContent.replace(/\s+/g, ' ').trim()));
    // A real session is a worker when it runs in one of Align52's worker panes; a fixture session keeps the value it is given.
    assert.deepEqual(served.project.sessions.filter((s) => s.worker).map((s) => s.session), ['cx-1'], 'the service counts the fixture’s one worker');
    assert.deepEqual(kpi, ['1,999 Mtokens, 92 % of all your projects’', '6sessions, 1 of them a worker in a pane', '29 %of the tokens here went to sub-agents',
      '11plan writes by agents, 10 tied to their session, 1 by time']);
    const parts = await page.locator('[aria-label="Tokens by part"] .stat-share-row').evaluateAll((rows) => rows.map((r) => [r.dataset.part, r.children[0].textContent, +r.querySelector('[data-figure=tokens]').dataset.value]));
    const want = served.project.parts.filter((x) => x.tokens > 0).sort((a, b) => (a.part === null) - (b.part === null) || b.tokens - a.tokens);
    assert.deepEqual(parts, want.map((x) => [x.part ?? '', x.part ? x.name : 'no part written', x.tokens]));
    assert.equal(parts.reduce((n, x) => n + x[2], 0), 1999 * M, 'the parts add up to the project’s tokens');
    assert.equal(parts.find((x) => x[0] === 'part/record')[2], 121 * M, 'the codex stretch that wrote only to Record gives it its tokens');
    const lines = await page.locator('.stat-line-row').evaluateAll((rows) => rows.map((r) => [r.children[0].textContent, r.querySelector('[data-figure=lines]').textContent]));
    assert.deepEqual(lines, [['Board', '+120 −14'], ['Workspace window', '+60 −20'], ['Core', '+30 −3'], ['no part', '+5 −1']]);
    step('the project’s figures by part, as the service splits them');

    // Lanes: one per session today, stretches named by the part, amber waits, ticks per write, now at the right.
    const lanes = await page.locator('.stat-track').evaluateAll((tracks) => tracks.map((t) => ({ lane: t.dataset.lane,
      blocks: [...t.querySelectorAll('.stat-block')].map((b) => ({ kind: b.dataset.kind, label: b.dataset.label, live: b.hasAttribute('data-live'), byTime: b.hasAttribute('data-by-time'),
        ticks: [...b.querySelectorAll('.stat-write')].map((i) => i.hasAttribute('data-by-time')), sheen: !!b.querySelector(':scope > .craft-light[data-work=light]'),
        colour: getComputedStyle(b).color, left: b.getBoundingClientRect().left })) })));
    assert.deepEqual(lanes.map((l) => l.lane), ['claude:cc-2', 'claude:cc-1', 'codex:cx-1', 'agy:ag-1']);
    assert.equal(await page.locator('.craft-surface.stat-lanes-surface > .stat-lanes').count(), 1, 'the lanes stand on one surface');
    // A name is whole or not there: a stretch too narrow for its name shows none, never a cut one.
    const names = await page.locator('.stat-block').evaluateAll((blocks) => blocks.map((b) => { const n = b.querySelector(':scope > b');
      return { label: b.dataset.label, short: b.hasAttribute('data-short'), shown: !!n && getComputedStyle(n).visibility === 'visible', fits: b.scrollWidth <= b.clientWidth + 0.5,
        whole: !n || n.scrollWidth <= n.clientWidth + 0.5, ellipsis: !!n && getComputedStyle(n).textOverflow === 'ellipsis' }; }));
    assert.ok(names.every((n) => (n.short ? !n.shown : n.fits && n.whole) && !n.ellipsis), 'every stretch shows its name whole or none: ' + JSON.stringify(names));
    assert.ok(names.some((n) => n.short) && names.some((n) => !n.short && n.shown), 'the fixture has stretches of both: ' + JSON.stringify(names));
    const cc2 = lanes[0].blocks, cc1 = lanes[1].blocks, cx1 = lanes[2].blocks;
    assert.deepEqual(lanes[3].blocks.map((b) => [b.label, b.ticks.length]), [['Site', 1]]);
    assert.deepEqual(cc2.map((b) => [b.kind, b.label, b.ticks.length]), [['work', 'Core', 2], ['wait', 'Waits', 0], ['work', 'Site', 1]]);
    assert.equal(cc2[1].colour, asks, 'a wait on the person is amber');
    assert.deepEqual(cc1.map((b) => [b.label, b.live, b.sheen]), [['Workspace window', false, false], ['Workspace window', false, false], ['Workspace window', true, true]]);
    assert.deepEqual(cx1.map((b) => [b.label, b.ticks, b.live]), [['Record', [false, false, true], true]], 'the write tied by time is hollow');
    const nowLine = await page.locator('.stat-now-line').evaluate((n) => ({ x: n.getBoundingClientRect().left, label: n.textContent, track: n.parentElement.getBoundingClientRect() }));
    assert.equal(nowLine.label, await hm(T));
    assert.ok(nowLine.x > nowLine.track.left + nowLine.track.width * 0.9, 'now stands at the right');
    // The hover card of a stretch: who, where, when, tokens and writes.
    await page.locator('.stat-track[data-lane="codex:cx-1"] .stat-block').hover();
    const card = await text('.stat-card');
    assert.deepEqual(card, [`Codex in Record${await hm(F.h(11, 40))} to now, 121 M tokens3 plan writes, 1 tied by time`]);
    // The stretch too narrow for its name names itself whole under the pointer and the keyboard.
    const narrow = page.locator('.stat-track[data-lane="claude:cc-2"] .stat-block[data-kind=wait]');
    assert.equal(await narrow.getAttribute('data-short'), '', 'the wait of a quarter hour is too narrow for its name');
    await narrow.hover();
    assert.deepEqual(await text('.stat-card'), [`Claude Code waited on you${await hm(F.h(8, 50))} to ${await hm(F.h(9, 5))}, for an answer`], 'the narrow stretch names itself whole under the pointer');
    await page.mouse.move(5, 5);
    await narrow.focus();
    assert.equal((await text('.stat-card'))[0].startsWith('Claude Code waited on you'), true, 'and under the keyboard');
    await narrow.blur();
    // The lanes run with the clock: ten minutes on, every stretch stands further left and now names the new time.
    await page.clock.setFixedTime(T + 10 * MIN);
    await page.waitForFunction((t) => +document.querySelector('.stat-now-line').dataset.at >= t, T + 10 * MIN, { timeout: 0 });
    const moved = await page.locator('.stat-track[data-lane="claude:cc-2"] .stat-block').first().evaluate((b) => b.getBoundingClientRect().left);
    assert.ok(moved < cc2[0].left - 0.5, 'the lanes move with the clock: ' + moved + ' ' + cc2[0].left);
    assert.equal(await page.locator('.stat-now-line b').textContent(), await hm(T + 10 * MIN));
    await page.clock.setFixedTime(T);
    step('lanes by part with amber waits, ticks and a hover card; now runs with the clock');

    // Where each session's tokens went: the largest first, its own thread and each sub-agent.
    const spent = await page.locator('.stat-spent-row').evaluateAll((rows) => rows.map((r) => [r.dataset.session, r.getAttribute('aria-pressed'), +r.querySelector('[data-figure=session-tokens]').dataset.value]));
    assert.deepEqual(spent.map((s) => s[0]), ['codex:cx-old', 'claude:cc-old', 'codex:cx-1', 'claude:cc-1', 'claude:cc-2', 'agy:ag-1']);
    assert.equal(spent[0][1], 'true');
    await page.locator('.stat-spent-row[data-session="claude:cc-1"]').click();
    const flame = await page.locator('.stat-flame').evaluate((f) => ({ session: f.dataset.session, main: +f.querySelector('[data-figure=main]').dataset.value, sub: +f.querySelector('[data-figure=sub-agents]').dataset.value,
      words: [...f.querySelectorAll('.stat-flame-row:nth-child(2) .stat-flame-block')].map((b) => b.textContent) }));
    assert.deepEqual(flame, { session: 'claude:cc-1', main: 52 * M, sub: 20 * M, words: ['Main72 %', 'Sub-agents28 %'] });
    await page.locator('.stat-spent-row[data-session="claude:cc-old"]').click();
    const block = page.locator('.stat-sub-block').nth(2);
    const id = await block.getAttribute('data-id');
    await block.click();
    await page.getByRole('button', { name: 'Show all 6', exact: true }).click();
    assert.deepEqual(await page.locator('.stat-sub-item[aria-pressed=true]').evaluateAll((rows) => rows.map((r) => r.dataset.id)), [id],
      'pinning a block selects its corresponding row in the open list');
    await page.locator('.stat-spent-row[data-session="agy:ag-1"]').click();
    assert.equal(await page.locator('.stat-flame-none').textContent(), 'unknown, sub-agents not reported', 'an agent that reports no sub-agents says so, never a zero');
    await noMoney();
    step('where a session went, its own thread and sub-agents');

    // Nothing takes or gives room while figures change: more tokens and lines arrive, the notice comes, and every box
    // keeps its place on every frame while the bars rise.
    const notice = (n) => page.evaluate((k) => { const g = window.__fake.records.glance ?? {}; window.__fake.push({ t: 'change', rev: 9000 + k, sets: [{ c: 'glance', put: [{ ...g, rev: 9000 + k, usage: 9000 + k }] }] }); }, n);
    const more = (n) => device('fixture.usage', { sessions: [{ ...F.fixture.sessions[0], session: 'cc-1', turns: [{ time: F.h(14, 31) + n * MIN, end: F.h(14, 33) + n * MIN, model: 'fixture-model', sub_agent: false, tokens: { input: null, output: null, cache_read: null, cache_write: null, reasoning: null, total: 40 * M }, writes: [] }] }],
      limits: [], waits: [], writes: [], commits: [{ project: P, time: F.h(14, 32) + n * MIN, agent: 'claude', files: [{ path: 'ui/c.ts', part: 'part/core', added: 400, removed: 80 }] }], now: [] });
    const riseMs = await duration(page, '--t-rise');
    const stable = async (label) => {
      await waitGone(page, '[data-rise-state="rising"]');
      await waitFinite(page, '.statistics');
      const before = await page.evaluate(BOXES);
      await page.evaluate(WATCH);
      await more(Number(label.length));
      await notice(label.length);
      await page.waitForFunction(() => document.querySelectorAll('[data-rise-state="rising"]').length > 0, null, { timeout: 0 });
      await page.evaluate(() => window.__statWatch.sample());
      await waitGone(page, '[data-rise-state="rising"]');
      await waitFinite(page, '.statistics');
      const res = await page.evaluate(() => window.__statWatch.stop());
      const changed = res.frames.findIndex((f) => f !== res.frames[0]);
      assert.equal(changed, -1, label + ': a box moved on observation ' + changed + '\n' + res.frames[0].split(';').filter((b, i) => b !== res.frames[Math.max(0, changed)].split(';')[i]).join(' | ') + '\n' + res.frames[Math.max(0, changed)].split(';').filter((b, i) => b !== res.frames[0].split(';')[i]).join(' | '));
      assert.equal(before, res.frames[0], label + ': a box moved before the first observation');
      assert.ok(res.rises > 0, label + ': the changed bars rose');
      assert.equal(res.away, 0, label + ': only what is on screen moves');
      recordTiming({ check: 'statistics', engine: name, movement: 'bars rise on new usage (' + label + ')', states: [{ state: 'rising', t: 0 }, { state: 'settled', t: res.measuredMs }], measuredMs: res.measuredMs, declaredMs: riseMs, formula: '--t-rise' });
    };
    const rose = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.statistics') && a.effect.getKeyframes().some((k) => /scale/.test(k.transform ?? ''))).length);
    await page.evaluate(() => document.querySelector('.project-page').scrollTop = 0);
    await stable('project');
    assert.ok(await page.locator('[aria-label="Tokens by part"] .stat-share-row[data-part="part/workspace-window"]').count());
    const linesAfter = await page.locator('.stat-line-row[data-part="part/core"] [data-figure=lines]').textContent();
    assert.equal(linesAfter, '+430 −83', 'the new commit’s lines arrived');
    step('figures changed in place on every frame');

    // Motion only where it is allowed: with motion reduced the bars stand at their new figure at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => document.querySelector('.project-page').scrollTop = 0);
    await more(11);
    await notice(11);
    await page.waitForFunction(() => document.querySelector('.stat-line-row[data-part="part/core"] [data-figure=lines]')?.textContent === '+830 −163');
    assert.equal(await rose(), 0, 'nothing rises where motion is reduced');
    const sheen = await page.locator('.stat-block > .craft-light[data-work=light]').first().evaluate((s) => getComputedStyle(s, '::before').animationName);
    assert.equal(sheen, 'none', 'the sheen stands still where motion is reduced');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    step('reduced motion shows the end state');

    // The project whose changed lines lie in no part says so in one statement where its rows would stand.
    page = await openPage('?project=' + Q + '&tab=project');
    await require('./part-list.cjs').chooseView(page, 'Statistics');
    await page.locator('[aria-label="Lines per part"] .stat-line-fact').waitFor();
    assert.deepEqual(await text('[aria-label="Lines per part"] :is(.stat-line-total, .stat-line-fact p)'), ['+400 −120 lines', 'None. No file of this project is mapped to a part.']);
    assert.equal(await page.locator('[aria-label="Lines per part"] .stat-line-row').count(), 0);
    await shot('outside');
    // The same statement for a project that has a code registry: it says what is different, that no changed file is mapped.
    assert.deepEqual([(await ask(Q)).project.registry, (await ask(L)).project.registry, (await ask(P)).project.registry], [false, true, false], 'the service says which project has a code registry');
    page = await openPage('?project=' + L + '&tab=project');
    await require('./part-list.cjs').chooseView(page, 'Statistics', { keyboard: true });
    await page.locator('[aria-label="Lines per part"] .stat-line-fact').waitFor();
    assert.deepEqual(await text('[aria-label="Lines per part"] :is(.stat-line-total, .stat-line-fact p)'), ['+50 −5 lines', 'None. No changed file is mapped to a part.']);
    assert.equal(await page.locator('[aria-label="Lines per part"] .stat-line-row').count(), 0);
    step('lines that lie in no part are one statement, saying whether the project has a code registry');

    // A phone's width: no sideways scroll in either window.
    await page.setViewportSize({ width: 390, height: 844 });
    await nextFrames(page, 2);
    await finishMotion(page);
    const sideways = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.statistics, .project-page')].flatMap((e) => e.scrollWidth - e.clientWidth > 0 ? [e.scrollWidth - e.clientWidth, ...[...e.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5).slice(0, 4).map((c) => (c.className?.baseVal ?? c.className) || c.tagName + ':' + c.textContent.slice(0, 30))] : [0])]);
    await shot('narrow-project');
    assert.ok((await sideways()).every((d) => d <= 0), 'no sideways scroll in a project: ' + await sideways());
    page = overview;
    await page.setViewportSize({ width: 390, height: 844 });
    await nextFrames(page, 2);
    await finishMotion(page);
    assert.ok((await sideways()).every((d) => d <= 0), 'no sideways scroll across projects: ' + await sideways());
    await scrollShots('narrow-overview', '.statistics');
    step('no sideways scroll at a phone’s width');
    for (const p of pages) assert.deepEqual(p.errors, [], 'the page reported no error');
    console.log(name + ': both Statistics windows passed.');
  } finally {
    await browser?.close();
    await server.close();
    await core.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
