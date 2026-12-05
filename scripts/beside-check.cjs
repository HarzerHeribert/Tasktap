// “Same page”, the terminal and beside (align52-work/briefs/same-page.md 3.1 and 3.2): the strip under an agent's
// terminal that says what it put into the plan, in the craft round's form (one surface, the agent's mark in the tile,
// one statement, its facts, the one key; while the agent writes its work sign, its words, “Writing” and the clock, the
// strip keeping its height on every frame), Open beside, the pairing of a terminal with the Project pane, and the
// task field that addresses the paired terminal, in the built window with two agents of one project
// (instrument-fixtures.cjs scene('beside')). --webkit runs WebKit. A directory argument keeps photographs of every
// state at 1440 by 900, device scale 2: node scripts/beside-check.cjs output/same-page/beside [--webkit].
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve, open, scene } = require('./motion-pages.cjs');
const { putsFrom } = require('./instrument-fixtures.cjs');
const { rank, scaleOf } = require('./depth.cjs');

const out = process.argv.slice(2).find((a) => !a.startsWith('--'));
const name = engine.name();
const sample = (n) => structuredClone(require('../core/proto/samples/reply-' + n + '.json').ok);
const { finishMotion, nextFrames } = require('./certain.cjs');

/** The plan service in small: a read waits for the next revision, and seen marks take their entries off `unseen`
 *  and `puts`, as the service's `plan.seen` does (core/src/plan/watch.rs `seen`, which wakes the readers). */
function planService(plan) {
  const { writes, ...first } = structuredClone(plan);
  let page = first, unseen = writes, working = first.working ?? {};
  const waiting = [];
  const publish = () => {
    page = { ...page, rev: page.rev + 1, unseen: unseen.map(({ at, record, session }) => ({ at, record, session })), puts: putsFrom(unseen), working };
    for (const wake of waiting.splice(0)) wake(page);
  };
  const call = async (call, args = {}) => {
    if (call === 'plan.read') return args.since == null || args.since < page.rev ? page : new Promise((wake) => waiting.push(wake));
    if (call === 'plan.seen') {
      const seen = new Set(args.writes.map((w) => w.record + '\n' + w.at));
      unseen = unseen.filter((w) => !seen.has(w.record + '\n' + w.at));
      publish();
      return {};
    }
    if (call === 'plan.record') return { lines: [], next: null };
    if (call === 'plan.start') return { readme: null, sources: 0, folders: [] };
    if (call === 'plan.facts') return undefined;
    if (['plan.write', 'plan.board_write', 'plan.take_back'].includes(call)) return { rev: page.rev, at: Date.now(), record: 'record-' + call };
    if (call === 'plan.mark' || call === 'plan.write_draft') return { rev: page.rev };
    if (call === 'challenge.read') return { running: null, trial: null, reviewer: null, reviewed: null, changed: false };
    if (call === 'settings.project') return { plan_in_git: true, agents_md: true };
    if (call === 'package.activity') return { runs: [], checks: [], messages: [], choose_reviewer: false };
    if (call === 'registry.watch') return args.since == null ? '1' : new Promise(() => {});
    if (call === 'registry.read') return { ...sample('registry.read'), entries: [], no_part_yet: 0 };
    return null;
  };
  // The sessions working in a part now, as the service's page says them (`working`).
  const work = (map) => { working = map; publish(); };
  return { call, page: () => page, work };
}

const VIEW = { width: 1440, height: 900 };
async function start(browser, url, { out: planOut = false, own = false } = {}) {
  const records = scene('beside');
  const ids = records.ids, project = ids.projects.cuegrid;
  if (planOut) records.out = ['plan-' + project];
  const service = planService(records.projectPlan);
  // The plan's own window: host/src/workspace.rs `pop` with the tab project.
  const query = own ? '?project=' + project + '&tab=project' : '';
  delete records.projectPlan;
  const page = await open(browser, { label: 'workspace', records, url, viewport: VIEW, dpr: out ? 2 : 1, projectFixture: service.call, query,
    init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(project) + ')' });
  page.setDefaultTimeout(0);
  await page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 0 });
  if (!query) await page.evaluate((p) => __ws.show(p), project);
  return { page, records, project, service, A: ids.timer, B: ids.cues, zsh: ids.zsh.terminal, dev: ids.devsrv.terminal };
}
let shot = 0;
async function photograph(page, label) {
  if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  await finishMotion(page);
  await page.screenshot({ path: path.join(out, `${name}-${String(++shot).padStart(2, '0')}-${label}.png`) });
}
const strip = (page, terminal) => page.locator(`[data-puts="${terminal}"]`);
const paneOf = (page, terminal) => page.evaluate(([p, t]) => __ws.L.paneOf(__ws.layout(p), t)?.id, [page.project, terminal]);
const box = (page, pane) => page.locator(`.pane[data-pane="${pane}"]`).boundingBox();

/** The strip's words whole: nothing runs out of its box, the key stands clear at their right inside the pane, and
 *  every word stands on one line (the sentence breaks between words, never in one). With them the strip's form: its
 *  state, the mark in its tile and the facts under the statement. */
async function whole(page, terminal, where) {
  const said = await strip(page, terminal).evaluate((el) => {
    const form = el.querySelector('.put-said > .put-form:not([data-sizer])');
    const words = form.querySelector('p.put-words'), key = el.querySelector('button.put-key'), pane = el.closest('.pane');
    const w = words.getBoundingClientRect(), k = key.getBoundingClientRect(), p = pane.getBoundingClientRect();
    const broken = [], texts = [], walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
    for (const n of texts) for (const m of n.textContent.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top)));
      if (tops.size > 1) broken.push(m[0]);
    }
    const tile = el.querySelector('.craft-head > .craft-tile');
    return { text: words.textContent, cut: words.scrollWidth > words.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1,
      clear: w.right <= k.left + 0.5 || w.bottom <= k.top + 0.5, inside: k.right <= p.right + 0.5 && w.left >= p.left - 0.5, broken,
      state: el.dataset.state, surface: el.classList.contains('craft-surface'), facts: [...form.querySelector('.craft-facts').children].map((c) => c.textContent),
      mark: tile.querySelectorAll('.amark').length, working: !!tile.querySelector('[data-sign=working]'), tile: getComputedStyle(tile).color,
      thumbs: el.querySelectorAll('.put-thumb, .kind-thumb').length, key: key.textContent, height: el.getBoundingClientRect().height };
  });
  assert.ok(!said.cut && said.clear && said.inside, where + ': the words stand whole beside the key ' + JSON.stringify(said));
  assert.deepEqual(said.broken, [], where + ': a word broke across lines');
  return said;
}

/** The task field paired with a terminal, whole: the agent's name is never cut, the words keep room to be typed in,
 *  and every chip stands inside the field with each of its words on one line. Returns the chips' names and rows. */
async function fieldWhole(field, where) {
  const said = await field.evaluate((f) => {
    const cap = f.querySelector('.cap').getBoundingClientRect(), name = f.querySelector('.cap-agent .nm');
    const oneLine = (el) => {
      const broken = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) for (const m of n.textContent.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((c) => c.width > 0).map((c) => Math.round(c.top))).size > 1) broken.push(m[0]);
      }
      return broken;
    };
    const chips = [...f.querySelectorAll('.about-chip')].map((c) => {
      const r = c.getBoundingClientRect(), n = c.querySelector('.about-name');
      return { name: n.textContent, broken: oneLine(n), whole: n.scrollWidth <= n.clientWidth + 1 && c.scrollWidth <= c.clientWidth + 1,
        inside: r.left >= cap.left - 0.5 && r.right <= cap.right + 0.5 && r.top >= cap.top - 0.5 && r.bottom <= cap.bottom + 0.5, top: Math.round(r.top) };
    });
    const waits = f.querySelector('.cap-waits');
    return { name: name.scrollWidth <= name.clientWidth + 1, field: f.querySelector('textarea').getBoundingClientRect().width, chips,
      waits: waits && { broken: oneLine(waits), inside: waits.getBoundingClientRect().right <= cap.right + 0.5 } };
  });
  assert.ok(said.name, where + ': the agent\'s name stands whole');
  assert.ok(said.field >= 120, where + ': the words keep room ' + said.field);
  assert.ok(said.chips.every((c) => c.whole && c.inside && !c.broken.length), where + ': every chip whole inside the field ' + JSON.stringify(said.chips));
  if (said.waits) assert.ok(!said.waits.broken.length && said.waits.inside, where + ': the waiting sentence whole ' + JSON.stringify(said.waits));
  return said.chips;
}

async function check(browser, url) {
  const s = await start(browser, url);
  const { page, project, A, B } = s;
  page.project = project;
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform) || /Mac OS X/.test(navigator.userAgent));
  const chord = mac ? '⇧⌘U' : 'Ctrl+Shift+Y';

  // 3.1: the strip under each agent's terminal, from the service's record: one surface, the agent's own mark in the
  // tile, ice while what it put is new here; one statement; its facts (when, and the things by kind); the one key with
  // its chord.
  await strip(page, A.terminal).waitFor();
  await strip(page, B.terminal).waitFor();
  const hm = (t) => page.evaluate((x) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(x), t);
  const newest = (session) => Math.max(...s.service.page().unseen.filter((w) => w.session === session).map((w) => Number(w.record.slice(0, 16))));
  const ice = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--craft-active)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  const a = await whole(page, A.terminal, 'Claude Code at full width');
  assert.equal(a.text, 'Claude Code put 3 things, set 1 rule and made 1 assumption in Rehearsal timer');
  assert.deepEqual(a.facts, [await hm(newest(A.session)), '2 states', '1 step'], 'the facts: when, and the things by kind');
  assert.ok(a.surface && a.state === 'written', 'the strip is one surface');
  assert.deepEqual([a.mark, a.working, a.thumbs, a.tile], [1, false, 0, ice], 'the agent’s own mark in the tile, ice while new, instead of the kinds’ thumbnails');
  // “Keys that say their outcome”: the key names what opens and where.
  assert.equal(a.key, 'Open the plan beside' + chord);
  assert.equal(await strip(page, A.terminal).locator('button.put-key').getAttribute('title'), 'Opens Rehearsal timer in the plan beside this terminal');
  // Depth by rank: the strip's key is the foundation's key, its ring, top highlight and contact shadow; pressed it gives.
  const putKey = strip(page, A.terminal).locator('button.put-key');
  assert.equal(await putKey.evaluate((k) => k.classList.contains('craft-key')), true, 'the strip\'s key is the foundation\'s key');
  assert.equal(rank(await putKey.evaluate((k) => getComputedStyle(k).boxShadow)), 'key', 'the strip\'s key is an ordinary key');
  const kb = await putKey.boundingBox();
  await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2);
  await page.mouse.down();
  await finishMotion(putKey);
  const pressed = await putKey.evaluate((k) => { const s = getComputedStyle(k); return { shadow: s.boxShadow, transform: s.transform }; });
  await page.mouse.move(2, 2);
  await page.mouse.up();
  assert.equal(rank(pressed.shadow), 'pressed', 'the strip\'s key pressed ' + pressed.shadow);
  assert.ok(Math.abs(scaleOf(pressed.transform) - 0.97) < 0.005, 'the strip\'s key pressed is scaled ' + pressed.transform);
  const b = await whole(page, B.terminal, 'Codex at full width');
  assert.equal(b.text, 'Codex put 3 things in Cue sheet export and 1 other part');
  assert.deepEqual(b.facts, [await hm(newest(B.session)), '2 steps', '1 component']);
  assert.equal(await strip(page, s.zsh).count(), 0, 'a shell has no strip');
  await photograph(page, 'strip');
  if (out) await strip(page, B.terminal).screenshot({ path: path.join(out, name + '-piece-strip-written.png') });

  // “Craft”: a tab names the agent and the part it last wrote to, never a cut sentence; a shell keeps its name.
  const tabWords = (t) => page.evaluate((x) => { const l = document.querySelector(`.tab[data-id="${x}"] .lbl`); return { text: l.textContent, where: l.querySelector('.where')?.textContent ?? null, cut: l.scrollWidth > l.clientWidth + 0.5 }; }, t);
  assert.deepEqual(await tabWords(A.terminal), { text: 'Claude Code Rehearsal timer', where: 'Rehearsal timer', cut: false });
  assert.deepEqual(await tabWords(B.terminal), { text: 'Codex Cue sheet export', where: 'Cue sheet export', cut: false });
  assert.equal((await tabWords(s.zsh)).text, 'zsh');
  // The sidebar: each agent's task in two lines at most beside a ~26 px mark, state under it, time right-aligned and
  // vertically centred across both lines.
  const wholeOrCut = (text, full) => text === full || (text.endsWith('…') && full.startsWith(text.slice(0, -1)) && /[\s,;:.]/.test(full.charAt(text.length - 1)));
  const side = (t) => page.locator(`.srow[data-id="${t}"] > .row.told`).evaluate((r) => {
    const task = r.querySelector('.task'), lh = parseFloat(getComputedStyle(task).lineHeight);
    const time = r.querySelector(':scope > .told-time')?.textContent ?? null;
    const words = r.querySelector('.told-words')?.textContent ?? null;
    const mark = r.querySelector(':scope > .st').getBoundingClientRect();
    return { task: task.textContent, full: task.dataset.full, lines: Math.round(task.getBoundingClientRect().height / lh),
      facts: [words, ...(time ? [time] : [])], markHeight: Math.round(mark.height),
      working: !!r.querySelector('.st [data-sign=working]'), shimmer: r.querySelector('.craft-facts .craft-shimmer')?.firstChild.textContent ?? null, waits: r.querySelector('.craft-facts [data-tint=waits]')?.textContent ?? null, said: r.querySelector('.told-words')?.dataset.full ?? null,
      moving: document.getAnimations().filter((a) => a.playState === 'running' && r.contains(a.effect?.target)).length };
  });
  const sa = await side(A.terminal);
  assert.ok(wholeOrCut(sa.task, sa.full) && sa.full === 'Make the rehearsal timer readable on mobile' && sa.lines <= 2, 'the task whole or cut after a whole word in two lines at most: ' + JSON.stringify(sa));
  assert.deepEqual([sa.working, sa.shimmer, sa.facts[0], sa.markHeight >= 24 && sa.markHeight <= 28], [true, 'Working', 'Working', true], 'the ~26 px work sign and Working: ' + JSON.stringify(sa));
  assert.match(sa.facts[1], /^(?:\d+ s|\d+ min|\d+ h(?: \d+ min)?)$/, 'and the elapsed duration');

  // Sidebar grouping & alignment (Parts 3c & 3d): no vertical guide line or hairline under project names; project fold
  // chevron vertically centred on the project name's first line within 0.5 px (expanded and folded); every session mark
  // (agent and plain terminal) starts at the project name's left edge; tight project-to-first-session gap vs clearly
  // larger inter-project gap.
  const sidebarAlignment = async (label) => {
    const g = await page.evaluate(() => {
      const workspaces = [...document.querySelectorAll('.side .ws')].map((ws) => {
        const rowW = ws.querySelector('.row.w');
        const fold = rowW.querySelector('.fold');
        const chev = fold.querySelector('.i');
        const lbl = rowW.querySelector('.name .lbl');
        const textNode = [...lbl.childNodes].find((n) => n.nodeType === 3);
        const range = document.createRange();
        range.selectNodeContents(textNode);
        const cb = chev.getBoundingClientRect(), lb = lbl.getBoundingClientRect(), rb = range.getBoundingClientRect(), wb = rowW.getBoundingClientRect();
        const sessions = [...ws.querySelectorAll(':scope > .srow > .row.s')].map((r) => {
          const st = r.querySelector(':scope > .st').getBoundingClientRect(), rbox = r.getBoundingClientRect();
          return { id: r.dataset.id, cls: r.className, stLeft: st.left, stH: st.height, top: rbox.top, bottom: rbox.bottom };
        });
        return {
          name: lbl.textContent, expanded: fold.getAttribute('aria-expanded'),
          guide: getComputedStyle(ws, '::before').content,
          hairline: getComputedStyle(rowW).borderBottomWidth,
          nameLeft: lb.left,
          dChevVsLbl: Math.abs(((cb.top + cb.bottom) / 2) - ((lb.top + lb.bottom) / 2)),
          dChevVsRange: Math.abs(((cb.top + cb.bottom) / 2) - ((rb.top + rb.bottom) / 2)),
          firstGap: sessions[0] ? sessions[0].top - wb.bottom : null,
          top: wb.top, lastBottom: sessions.length ? sessions.at(-1).bottom : wb.bottom,
          sessions,
        };
      });
      return { workspaces };
    });
    for (const w of g.workspaces) {
      assert.equal(w.guide, 'none', label + ': no vertical guide line beside sessions of ' + w.name);
      assert.equal(w.hairline, '0px', label + ': no hairline under project name ' + w.name);
      assert.ok(w.dChevVsLbl <= 0.5 && w.dChevVsRange <= 0.5, label + ': chevron vertically centred on project name first line within 0.5 px (' + JSON.stringify(w) + ')');
      if (w.firstGap !== null) assert.ok(w.firstGap >= 1 && w.firstGap <= 5, label + ': tight gap between project name and first session (' + w.firstGap + ')');
      for (const sr of w.sessions) {
        assert.ok(Math.abs(sr.stLeft - w.nameLeft) <= 0.5, label + ': session mark starts at project name left edge (' + JSON.stringify({ project: w.name, nameLeft: w.nameLeft, session: sr }) + ')');
      }
    }
    const withSessions = g.workspaces.findIndex((w) => w.sessions.length > 0);
    if (withSessions >= 0 && g.workspaces[withSessions + 1]) {
      const between = g.workspaces[withSessions + 1].top - g.workspaces[withSessions].lastBottom;
      assert.ok(between >= 14, label + ': inter-project gap is clearly larger than project-to-session gap (' + between + ')');
    }
    return g;
  };
  await sidebarAlignment('two-line expanded');
  // Fold the first project briefly to verify folded chevron alignment too, then expand it again.
  const firstFold = page.locator('.side .ws .row.w .fold').first();
  await firstFold.click();
  await finishMotion(page.locator('aside.side'));
  await sidebarAlignment('two-line folded');
  await firstFold.click();
  await finishMotion(page.locator('aside.side'));

  // Compact one-line form (Settings › Appearance › Session rows: One line): small 16 px mark at project name x,
  // one line per session, truncated name, fixed-width right-aligned short state word, no time, hover keeps geometry.
  await page.evaluate(() => __fake.push({ t: 'change', rev: 590, sets: [{ c: 'prefs', put: [{ id: 'session_rows', rev: 590, value: 'one_line' }] }] }));
  await page.locator(`.srow[data-id="${A.terminal}"] > .row.compact`).waitFor();
  await finishMotion(page.locator('aside.side'));
  await sidebarAlignment('one-line compact');
  const compactRows = await page.locator('.side .row.s.compact').evaluateAll((els) => els.map((r) => {
    const rb = r.getBoundingClientRect(), st = r.querySelector(':scope > .st').getBoundingClientRect();
    const cs = r.querySelector(':scope > .compact-state'), csb = cs?.getBoundingClientRect();
    const rs = getComputedStyle(r);
    return { id: r.dataset.id, h: Math.round(rb.height), stH: Math.round(st.height), hasTime: !!r.querySelector('.told-time'),
      state: cs?.textContent ?? null, stateW: csb ? Math.round(csb.width) : 0,
      stateEnd: csb ? Math.abs(csb.right - (rb.right - parseFloat(rs.paddingRight))) : 99 };
  }));
  assert.ok(compactRows.length >= 2, 'compact mode renders agent sessions on one line');
  const widths = new Set(compactRows.map((c) => c.stateW));
  assert.equal(widths.size, 1, 'compact state sits in a fixed-width column: ' + JSON.stringify(compactRows));
  for (const cr of compactRows) {
    assert.ok(cr.h <= 30 && cr.stH === 16 && !cr.hasTime && cr.stateEnd < 1, 'compact row geometry: ' + JSON.stringify(cr));
    assert.match(cr.state, /^(?:Working|Waits|Ready|Failed|Ended)$/, 'compact short state word: ' + JSON.stringify(cr));
  }
  const cBefore = await page.locator(`.srow[data-id="${A.terminal}"] > .row.compact`).boundingBox();
  await page.mouse.move(cBefore.x + cBefore.width / 3, cBefore.y + cBefore.height / 2);
  await finishMotion(page.locator('aside.side'));
  const cAfter = await page.locator(`.srow[data-id="${A.terminal}"] > .row.compact`).boundingBox();
  assert.deepEqual(cAfter, cBefore, 'compact row keeps its geometry under the pointer');
  await page.mouse.move(2, 2);
  await page.evaluate(() => __fake.push({ t: 'change', rev: 591, sets: [{ c: 'prefs', put: [{ id: 'session_rows', rev: 591, value: 'two_lines' }] }] }));
  await page.locator(`.srow[data-id="${A.terminal}"] > .row.told`).waitFor();
  await finishMotion(page.locator('aside.side'));

  // The task across its column: where it runs to a second line, its first line holds every word that fits before its
  // column edge; under it, the facts on one line, their words whole or cut after a whole word; the time whole at the
  // row's trailing edge and vertically centred across the row. At the usual text size and the large one.
  const rowLines = (t) => page.locator(`.srow[data-id="${t}"] > .row.told`).evaluate((r) => {
    const lbl = r.querySelector(':scope > .lbl'), task = r.querySelector('.task'), facts = r.querySelector('.told-facts'), words = facts.querySelector('.told-words'), time = r.querySelector(':scope > .told-time');
    const node = [...task.childNodes].find((n) => n.nodeType === 3), spans = [];
    for (const m of node.textContent.matchAll(/\S+/g)) {
      const rg = document.createRange(); rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
      const c = rg.getBoundingClientRect(); spans.push({ top: Math.round(c.top), right: c.right, width: c.width });
    }
    const tops = [...new Set(spans.map((s) => s.top))], first = spans.filter((s) => s.top === tops[0]), next = spans.find((s) => s.top !== tops[0]);
    const look = getComputedStyle(task), ruler = document.createElement('canvas').getContext('2d');
    ruler.font = look.fontStyle + ' ' + look.fontWeight + ' ' + look.fontSize + ' ' + look.fontFamily;
    const rb = r.getBoundingClientRect(), rs = getComputedStyle(r), fr = facts.getBoundingClientRect(), fs = getComputedStyle(facts);
    const tb = time?.getBoundingClientRect();
    const rowEdge = rb.right - parseFloat(rs.paddingRight) - parseFloat(rs.borderRightWidth);
    return { lines: tops.length, firstRight: Math.max(...first.map((s) => s.right)), next: next?.width ?? 0, space: ruler.measureText(' ').width,
      edge: lbl.getBoundingClientRect().right, taskRight: task.getBoundingClientRect().right,
      factsLines: Math.round(fr.height / parseFloat(fs.lineHeight)), words: words.textContent, full: words.dataset.full, wordsCut: words.scrollWidth > words.clientWidth + 0.5,
      time: time?.textContent ?? null, timeWhole: !time || time.scrollWidth <= time.clientWidth + 0.5,
      timeEnd: tb ? Math.abs(tb.right - rowEdge) : 0,
      timeCenterOff: tb ? Math.abs(((tb.top + tb.bottom) / 2) - ((rb.top + rb.bottom) / 2)) : 0 };
  });
  const sidebarLines = async (where, terminals) => {
    const seen = [];
    for (const size of ['default', 'large']) {
      await page.evaluate((s) => { if (s === 'default') delete document.documentElement.dataset.text; else document.documentElement.dataset.text = s; }, size);
      await nextFrames(page, 2);
      await finishMotion(page.locator('aside.side'));
      for (const t of terminals) {
        const l = await rowLines(t), at = where + ', ' + size + ' text: ' + JSON.stringify(l);
        assert.ok(Math.abs(l.taskRight - l.edge) < 1, 'the task spans its column to its text edge ' + at);
        if (l.lines > 1) assert.ok(l.firstRight + l.space + l.next > l.edge - 0.5, 'the task\'s first line holds every word that fits ' + at);
        assert.ok(l.lines <= 2, 'the task stands in two lines at most ' + at);
        assert.equal(l.factsLines, 1, 'the facts stand on one line ' + at);
        assert.ok(wholeOrCut(l.words, l.full) && !l.wordsCut, 'the facts\' words whole or cut after a whole word ' + at);
        assert.ok(l.timeWhole && l.timeEnd < 1, 'the time whole at the row\'s trailing edge ' + at);
        assert.ok(l.timeCenterOff <= 1, 'the time vertically centred across the row ' + at);
        seen.push(l);
      }
    }
    await page.evaluate(() => { delete document.documentElement.dataset.text; });
    await nextFrames(page, 2);
    await finishMotion(page.locator('aside.side'));
    return seen;
  };
  await sidebarLines('working and at its prompt', [A.terminal, B.terminal]);
  const sb = await side(B.terminal);
  assert.deepEqual([sb.task, sb.lines <= 2, sb.working, sb.shimmer, sb.moving], ['Export the cue sheet as PDF', true, false, null, 0], 'a session at its prompt stands still: ' + JSON.stringify(sb));

  // While Codex writes in Cue sheet export: its work sign in the tile, “Codex writes in Cue sheet export”, “Writing”
  // shimmering and the clock, the surface's light crossing it; the written form holds its room, so the strip and the
  // terminal over it keep their height and place on every frame, through four starts and ends of the writing.
  const session = await page.evaluate((id) => __ws.records.sessions.get(id), B.session);
  let rev = 600;
  const writes = async (on) => {
    await page.evaluate(([x, r]) => __fake.push({ t: 'change', rev: r, sets: [{ c: 'sessions', put: [x] }] }), [{ ...session, state: on ? 'working' : 'idle' }, ++rev]);
    s.service.work(on ? { 'part/export': [{ session: B.session, terminal: B.terminal, agent: 'codex' }] } : {});
    await page.waitForFunction(([t, w]) => document.querySelector(`[data-puts="${t}"]`)?.dataset.state === w, [B.terminal, on ? 'writing' : 'written']);
  };
  await page.evaluate((t) => {
    const read = () => {
      const el = document.querySelector(`[data-puts="${t}"]`), pane = el?.closest('.pane'), term = pane?.querySelector(':scope > .surface');
      return el ? [el.getBoundingClientRect().top, el.getBoundingClientRect().height, term.getBoundingClientRect().height].join(',') : 'none';
    };
    window.__strip = [read()];
    window.__stripPaused = false;
    const sample = () => { if (!window.__stripPaused) window.__strip.push(read()); };
    const el = document.querySelector(`[data-puts="${t}"]`), pane = el?.closest('.pane');
    const ro = new ResizeObserver(sample);
    if (el) ro.observe(el);
    if (pane) ro.observe(pane);
    const mo = new MutationObserver(sample);
    if (pane) mo.observe(pane, { childList: true, subtree: true, attributes: true });
    window.__stripWatch = { sample, stop: () => { sample(); ro.disconnect(); mo.disconnect(); return window.__strip; } };
  }, B.terminal);
  await writes(true);
  const wr = await whole(page, B.terminal, 'Codex while it writes');
  assert.deepEqual([wr.state, wr.text, wr.working, wr.facts[0]], ['writing', 'Codex writes in Cue sheet export', true, 'Writing'], 'the work sign, the statement and the word');
  assert.match(wr.facts[1], /^\d+:\d\d$/, 'the clock counts');
  const parts = await strip(page, B.terminal).evaluate((el) => ({ shimmer: !!el.querySelector('.put-form:not([data-sizer]) .craft-facts .craft-shimmer'), clock: !!el.querySelector('.put-form:not([data-sizer]) .craft-clock'),
    light: !!el.querySelector(':scope > .craft-light[data-work=light]'), sizer: el.querySelector('.put-form[data-sizer] .put-words')?.textContent }));
  assert.deepEqual(parts, { shimmer: true, clock: true, light: true, sizer: 'Codex put 3 things in Cue sheet export and 1 other part' }, 'Writing shimmers, the clock runs, the light crosses, the written form holds its room');
  assert.equal(wr.height, b.height, 'the strip keeps its height while the agent writes');
  await photograph(page, 'strip-writing');
  if (out) await strip(page, B.terminal).screenshot({ path: path.join(out, name + '-piece-strip-writing.png') });
  // Meanwhile in the sidebar: Codex writes in Cue sheet export, with the clock; Claude Code waits on the person, in
  // amber and still, since when it asked.
  const asks = { id: await page.evaluate(() => __ws.uuid7()), rev: 650, thought_id: A.thought, session_id: A.session, turn: 1, source: 'agent',
    prompt: 'Should the paused digits dim to half or stay at full brightness?', detail: null, reply_via: 'core', state: 'open', answer: null, kind: 'confirm' };
  await page.evaluate((q) => __fake.push({ t: 'change', rev: 651, sets: [{ c: 'questions', put: [q] }] }), asks);
  await page.locator(`.srow[data-id="${A.terminal}"] > .row.told[data-s=asks]`).waitFor();
  await finishMotion(page.locator('aside.side'));
  const [wa, wb] = [await side(A.terminal), await side(B.terminal)];
  assert.deepEqual([wa.waits, wa.facts[1], wa.working, wa.shimmer, wa.moving], ['Waits on you', await hm(Number.parseInt(asks.id.slice(0, 8) + asks.id.slice(9, 13), 16)), false, null, 0], 'waiting: amber words, the time, nothing moving: ' + JSON.stringify(wa));
  assert.deepEqual([wb.said, wb.working, wb.shimmer === wb.facts[0]], ['Writes in Cue sheet export', true, true], 'writing: where, shimmering: ' + JSON.stringify(wb));
  assert.ok(wb.shimmer === wb.said || (wb.shimmer.endsWith('…') && wb.said.startsWith(wb.shimmer.slice(0, -1).trim() + ' ')), 'whole, or cut after a whole word: ' + JSON.stringify(wb));
  assert.match(wb.facts[1], /^(?:\d+ s|\d+ min|\d+ h(?: \d+ min)?)$/);
  assert.ok(wb.moving > 0, 'the working row\'s sign and words run');
  // (The text size changes the strip's height too: its frames are not counted meanwhile.)
  await page.evaluate(() => { window.__stripPaused = true; });
  const both = await sidebarLines('waiting and writing', [A.terminal, B.terminal]);
  // Where the row is too narrow for “Writes in Cue sheet export” and its clock, the words are cut after a whole word,
  // and shown whole under the pointer.
  const cut = both.find((l) => l.full === 'Writes in Cue sheet export' && l.words !== l.full);
  if (cut) {
    await page.evaluate(() => { document.documentElement.dataset.text = 'large'; });
    await nextFrames(page, 2);
    const w = page.locator(`.srow[data-id="${B.terminal}"] .told-words`);
    if ((await w.textContent()) !== 'Writes in Cue sheet export') {
      await w.hover();
      await page.locator('.name-reveal').waitFor();
      assert.equal(await page.locator('.name-reveal').textContent(), 'Writes in Cue sheet export', 'the cut words whole under the pointer');
      await page.mouse.move(2, 2);
    }
    await page.evaluate(() => { delete document.documentElement.dataset.text; });
    await nextFrames(page, 2);
    await finishMotion(page.locator('aside.side'));
  }
  await page.evaluate(() => { window.__stripPaused = false; });
  if (out) await page.locator('aside.side').screenshot({ path: path.join(out, name + '-sidebar.png') });
  if (out) await page.locator('.pane[data-pane] .tabs').first().screenshot({ path: path.join(out, name + '-tabs.png') });
  // A task longer than two lines: two lines, its second ending after a whole word, and the whole under the pointer.
  const LONG = 'Export the cue sheet as a PDF that prints scene by scene, with the stage manager\'s notes beside each cue and a cover page for the director';
  const thought = await page.evaluate((id) => __ws.records.thoughts.get(__ws.records.sessions.get(id).thought_id), B.session);
  const sessionB = await page.evaluate((id) => __ws.records.sessions.get(id), B.session);
  await page.evaluate(([t, sb]) => __fake.push({ t: 'change', rev: 652, sets: [{ c: 'thoughts', put: [t] }, { c: 'sessions', put: [sb] }] }), [{ ...thought, text: LONG }, { ...sessionB, name: null }]);
  await page.waitForFunction(([t, l]) => document.querySelector(`.srow[data-id="${t}"] .task`)?.dataset.full === l, [B.terminal, LONG]);
  await nextFrames(page, 2);
  const long = await side(B.terminal);
  assert.ok(long.lines <= 2 && long.task.endsWith('…') && LONG.startsWith(long.task.slice(0, -1).trim()), 'two lines at most, cut after a whole word: ' + JSON.stringify(long));
  const rowBox = await page.locator(`.srow[data-id="${B.terminal}"] > .row`).boundingBox();
  await page.mouse.move(rowBox.x + rowBox.width / 3, rowBox.y + 10);
  await page.locator('.name-reveal').waitFor();
  assert.equal(await page.locator('.name-reveal').textContent(), LONG, 'the whole task under the pointer');
  assert.equal(JSON.stringify(await page.locator(`.srow[data-id="${B.terminal}"] > .row`).boundingBox()), JSON.stringify(rowBox), 'the row keeps its box under the pointer');
  if (out) await page.locator('aside.side').screenshot({ path: path.join(out, name + '-sidebar-long.png') });
  await page.mouse.move(2, 2);
  await page.evaluate(([t, sb, q]) => __fake.push({ t: 'change', rev: 653, sets: [{ c: 'thoughts', put: [t] }, { c: 'sessions', put: [sb] }, { c: 'questions', del: [q] }] }), [thought, sessionB, asks.id]);
  for (const on of [false, true, false, true, false]) { await writes(on); await nextFrames(page, 2); await page.evaluate(() => window.__stripWatch.sample()); }
  const frames = await page.evaluate(() => window.__stripWatch.stop());
  assert.ok(frames.length >= 6 && frames.every((x) => x === frames[0]) && frames[0] !== 'none', 'the strip and its terminal keep their place and height on every frame: ' + [...new Set(frames)].join(' | '));
  assert.equal((await whole(page, B.terminal, 'Codex written again')).text, b.text);

  // Narrow panes: the thumbnails go first, then "and M other parts"; the words are never cut down to 360 px.
  const original = await page.evaluate((p) => structuredClone(__ws.layout(p)), project);
  const deck = await page.locator('.deck').evaluate((d) => d.clientWidth);
  for (const width of [720, 480, 360]) {
    const ratio = (width / (deck - 1)) * 100;
    await page.evaluate(([p, ratio, l, A, B, zsh, dev]) => __ws.setLayout(p, { ...l, tree: { id: 's1', axis: 'y', ratio: 50,
      first: { id: 's2', axis: 'x', ratio, first: { id: 'pa', tabs: [A], active: A }, second: { id: 'pz', tabs: [zsh, dev], active: zsh } },
      second: { id: 's3', axis: 'x', ratio, first: { id: 'pb', tabs: [B], active: B }, second: { id: 'pp', tabs: ['project'], active: 'project' } } } }, false),
    [project, ratio, original, A.terminal, B.terminal, s.zsh, s.dev]);
    await page.waitForFunction((w) => Math.abs(document.querySelector('.pane[data-pane="pa"]').getBoundingClientRect().width - w) < 1.5, width);
    await nextFrames(page, 2);
    const na = await whole(page, A.terminal, `Claude Code at ${width} px`), nb = await whole(page, B.terminal, `Codex at ${width} px`);
    assert.equal(na.text, a.text, `Claude Code's sentence stays whole at ${width} px`);
    assert.deepEqual(na.facts, a.facts);
    if (width === 360) {
      assert.equal(nb.text, 'Codex put 3 things in Cue sheet export', 'where room is short, "and M other parts" goes first');
      await photograph(page, 'strip-360');
    }
  }
  await page.evaluate(([p, l]) => __ws.setLayout(p, l, false), [project, original]);

  // Only one strip under a pane: a question of its session stands in its place.
  const question = { id: await page.evaluate(() => __ws.uuid7()), rev: 500, thought_id: A.thought, session_id: A.session, turn: 1, source: 'agent',
    prompt: 'Should the paused digits dim to half or stay at full brightness?', detail: null, reply_via: 'core', state: 'open', answer: null, kind: 'confirm' };
  await page.evaluate((q) => __fake.push({ t: 'change', rev: 501, sets: [{ c: 'questions', put: [q] }] }), question);
  await page.locator(`.pane[data-pane="pa"] .strip.attn`).waitFor();
  assert.equal(await strip(page, A.terminal).count(), 0, 'the question strip stands alone under its terminal');
  await page.evaluate((id) => __fake.push({ t: 'change', rev: 502, sets: [{ c: 'questions', del: [id] }] }), question.id);
  await strip(page, A.terminal).waitFor();

  // Open beside from the strip: Project in a pane at the terminal's right, 60 % of its width; the pairing; the part.
  const before = await box(page, 'pa');
  await strip(page, A.terminal).locator('button.put-key').click();
  await page.waitForFunction((p) => !!__ws.besideOf(p), project);
  const paired = await page.evaluate((p) => __ws.besideOf(p), project);
  assert.deepEqual(paired, { terminal: A.terminal, session: A.session }, 'Open beside pairs the terminal with the Project pane');
  const home = await paneOf(page, A.terminal), plan = await paneOf(page, 'project');
  assert.equal(home, 'pa', 'the terminal keeps its pane');
  const [t, p] = [await box(page, home), await box(page, plan)];
  assert.ok(Math.abs(p.x - (t.x + t.width + 1)) < 1.5 && Math.abs(p.y - t.y) < 1, 'Project stands at the terminal\'s right ' + JSON.stringify({ t, p }));
  assert.ok(Math.abs(p.width - (before.width - 1) * 0.6) < 1.5, 'Project takes 60 % of the terminal\'s width ' + JSON.stringify({ before, p }));
  assert.equal(await page.evaluate((p) => __ws.layout(p).selected, project), home, 'the terminal\'s pane stays selected');
  await page.waitForFunction((pane) => document.activeElement?.closest('.pane')?.dataset.pane === pane && document.activeElement.matches('.xterm-helper-textarea'), home);
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', project);
  await page.locator(`.pane[data-pane="${plan}"] .project-page h1`, { hasText: 'Rehearsal timer' }).waitFor();
  // Opening the part saw what Claude Code put there: its strip goes; Codex's stays.
  await strip(page, A.terminal).waitFor({ state: 'detached' });
  assert.equal(await strip(page, B.terminal).count(), 1);
  const field = page.locator(`.pane[data-pane="${plan}"] .project-composer`);
  await field.locator('form[data-beside]').waitFor();
  await photograph(page, 'open-beside');

  // 3.2: the task field addresses the paired terminal: the agent's mark and its name, no cut sentence after it; the
  // part as the one chip while nothing is selected inside it; a faint tint and no frame; the microphone while it is
  // empty, the key that says where the words go only while there are words.
  assert.equal(await field.locator('.cap-agent .nm').textContent(), 'Claude Code');
  assert.equal(await field.locator('.cap-agent .tt').count(), 0, 'the agent\'s name stands alone, never a cut sentence after it');
  assert.match(await field.locator('.cap-agent').getAttribute('title'), / in Make the rehearsal timer readable on mobile$/, 'the task stays in its words for the pointer');
  assert.equal(await field.locator('.cap-agent .amark').count(), 1, 'the agent\'s own mark stands in the who-place');
  const chip = field.locator('.about-chip .about-name');
  await field.getByText('The font has tabular figures', {exact:true}).waitFor();
  await page.evaluate(p => __ws.selectBoard(p, []), project);
  await field.getByText('Rehearsal timer', {exact:true}).waitFor();
  assert.deepEqual(await chip.allTextContents(), ['Rehearsal timer']);
  await fieldWhole(field, 'one chip');
  const look = await field.locator('.cap').evaluate((c) => { const s = getComputedStyle(c), probe = document.createElement('i'); probe.style.background = 'var(--field-fill)'; document.body.append(probe);
    const tint = getComputedStyle(probe).backgroundColor; probe.remove(); return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, shadow: s.boxShadow, background: s.backgroundColor, tint, after: getComputedStyle(c, '::after').display }; });
  assert.deepEqual([look.radius, look.border, look.background, look.after], ['12px', '0px', look.tint, 'none'], 'the field is a faint tint, radius 12, no edge and no lit line: ' + JSON.stringify(look));
  assert.doesNotMatch(look.shadow, /inset 0px 0px 0px/, 'no ring frames the field: ' + look.shadow);
  const submit = field.locator('button[type=submit]'), mic = field.locator('.task-actions > .mic');
  assert.deepEqual([await submit.isVisible(), await mic.isVisible()], [false, true], 'empty, the field shows the microphone and no key');
  await photograph(page, 'field-empty-paired');
  if (out) await field.locator('.cap').screenshot({ path: path.join(out, name + '-piece-field-empty-paired.png') });
  const input = field.locator('#capture-input');
  await input.fill('dim the paused digits to half');
  assert.equal(await field.locator('button[type=submit] .capture-action').textContent(), 'Send to its terminal');
  assert.deepEqual([await submit.isVisible(), await mic.isVisible()], [true, false], 'with words, the key that sends them stands where the microphone stood');
  await photograph(page, 'paired-one-chip');
  if (out) await field.locator('.cap').screenshot({ path: path.join(out, name + '-piece-field-text.png') });
  // Listening: the agent stays, “Listening” shimmers where the words will stand, the level and the microphone at the end.
  await input.fill('');
  const dictation = await page.evaluate(() => __ws.uuid7());
  const hear = (level) => page.evaluate(([id, l]) => __fake.push({ t: 'change', rev: 700 + l, sets: [{ c: 'dictations', put: [{ id, rev: 1 + l, phase: 'recording', text: '', target: { kind: 'thought' }, error: null, level: l }] }] }), [dictation, level]);
  await page.evaluate((id) => { __speech.talk.id = id; __speech.talk.field = null; __speech.talk.kind = 'thought'; __speech.talk.latched = true; }, dictation);
  await hear(62);
  await field.locator('.cap-row.hear').waitFor();
  const listening = await field.locator('.cap').evaluate((c) => ({ agent: c.querySelector('.cap-agent .nm')?.textContent, word: c.querySelector('.cap-row.hear > b')?.textContent,
    shimmer: !!c.querySelector('.cap-row.hear > b .craft-shimmer'), bars: c.querySelectorAll('.hear-level > i').length, mic: !!c.querySelector('.hear-mic .i'),
    placeholder: c.querySelector('textarea').placeholder, level: getComputedStyle(c.querySelector('.hear-level > i:nth-child(3)')).getPropertyValue('--l') }));
  assert.deepEqual([listening.agent, listening.word, listening.shimmer, listening.bars, listening.mic, listening.placeholder], ['Claude Code', 'Listening', true, 5, true, ''], 'listening: ' + JSON.stringify(listening));
  assert.ok(Number(listening.level) > 0.5, 'the level follows the voice: ' + listening.level);
  await photograph(page, 'field-listening');
  if (out) await field.locator('.cap').screenshot({ path: path.join(out, name + '-piece-field-listening.png') });
  await page.evaluate((id) => { __speech.talk.id = ''; __speech.talk.latched = false; __fake.push({ t: 'change', rev: 799, sets: [{ c: 'dictations', del: [id] }] }); }, dictation);
  await field.locator('.cap-row.hear').waitFor({ state: 'detached' });
  await input.fill('dim the paused digits to half');
  await input.press('Enter');
  await page.waitForFunction(() => window.__fake.sent?.text === 'dim the paused digits to half');
  let sent = await page.evaluate(() => window.__fake.sent);
  assert.equal(sent.session_id, A.session, 'the words go to the paired terminal\'s session');
  assert.deepEqual(sent.about, ['part/timer'], 'about the part, one reference line');
  assert.equal(sent.board_context, undefined, 'nothing of the board\'s selection brief');
  assert.equal(sent.work_at, undefined);

  // Three selected entries: three chips that wrap and are never cut, sent as three references.
  const three = ['states/timer/paused', 'decided/timer-width', 'assumed/timer-font'];
  for (const width of [VIEW.width, 900, 640]) {
    await page.setViewportSize({ width, height: VIEW.height });
    await page.evaluate(([p, keys]) => __ws.selectBoard(p, keys), [project, three]);
    await field.locator('.about-chip').nth(2).waitFor();
    await nextFrames(page, 2);
    const chips = await fieldWhole(field, `three chips at ${width} px`);
    assert.deepEqual(chips.map((c) => c.name), ['Paused', 'The digits keep one width', 'The font has tabular figures']);
    if (width === VIEW.width) {
      await input.fill('the rule and the assumption both hold for the paused state');
      await photograph(page, 'paired-three-chips');
    } else if (width === 640) assert.ok(new Set(chips.map((c) => c.top)).size > 1, 'at 640 px the chips wrap ' + JSON.stringify(chips));
  }
  await page.setViewportSize(VIEW);
  await input.fill('the rule and the assumption both hold for the paused state');
  await input.press('Enter');
  await page.waitForFunction(() => window.__fake.sent?.text === 'the rule and the assumption both hold for the paused state');
  sent = await page.evaluate(() => window.__fake.sent);
  assert.deepEqual(sent.about, three, 'one reference per selected entry');
  assert.equal(sent.board_context, undefined);
  assert.deepEqual(await field.locator('.about-chip .about-name').allTextContents(), ['Rehearsal timer'], 'sent, the selection empties');

  // While the session waits for an answer to its own question, the field keeps the words, sends nothing and says so.
  await page.evaluate((q) => __fake.push({ t: 'change', rev: 503, sets: [{ c: 'questions', put: [q] }] }), question);
  await field.locator('form[data-waits]').waitFor();
  assert.equal(await field.locator('.cap-waits').textContent(), 'Claude Code waits for an answer in its terminal.');
  assert.equal(await field.locator('button[type=submit]').count(), 0, 'no key sends while the agent waits');
  const captures = () => page.evaluate(() => window.__fake.calls.filter((c) => c === 'thought.capture').length);
  const count = await captures();
  await input.fill('make the paused state amber');
  await input.press('Enter');
  await nextFrames(page, 2);
  assert.equal(await captures(), count, 'Return sends nothing while the agent waits');
  assert.equal(await input.inputValue(), 'make the paused state amber', 'the words stay in the field');
  await fieldWhole(field, 'while the agent waits');
  await photograph(page, 'waits');
  await page.evaluate((id) => __fake.push({ t: 'change', rev: 504, sets: [{ c: 'questions', del: [id] }] }), question.id);
  await field.locator('form[data-beside]:not([data-waits]) button[type=submit]').waitFor();
  await input.fill('');

  // The key again from the paired terminal, with nothing new to show: the same pane shows the part the agent last
  // wrote to; nothing moves and the keyboard stays in the terminal.
  const arranged = JSON.stringify(await page.evaluate((p) => __ws.layout(p).tree, project));
  await page.evaluate((p) => { __ws.planFor(p).review = undefined; }, project);
  await page.locator(`.pane[data-pane="${home}"] .term:not([hidden]) .xterm-helper-textarea`).focus();
  await page.keyboard.press(mac ? 'Meta+Shift+KeyU' : 'Control+Shift+KeyY');
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', project);
  assert.equal(JSON.stringify(await page.evaluate((p) => __ws.layout(p).tree, project)), arranged, 'a paired Project pane stays where it stands');
  assert.equal(await page.evaluate((p) => __ws.layout(p).selected, project), home);
  assert.equal(await page.evaluate(() => document.activeElement?.closest('.pane')?.dataset.pane), home, 'the keyboard stays in the terminal');

  // The second terminal takes Project over: Project moves to its right, the first terminal fills its row again.
  await strip(page, B.terminal).locator('button.put-key').click();
  await page.waitForFunction(([p, s]) => __ws.besideOf(p)?.session === s, [project, B.session]);
  const second = await paneOf(page, B.terminal), moved = await paneOf(page, 'project');
  const [tb, pb, ta] = [await box(page, second), await box(page, moved), await box(page, home)];
  assert.ok(Math.abs(pb.x - (tb.x + tb.width + 1)) < 1.5 && Math.abs(pb.y - tb.y) < 1, 'Project stands at the second terminal\'s right');
  assert.ok(Math.abs(ta.width - (await page.locator('.deck').evaluate((d) => d.clientWidth))) < 1.5, 'the first terminal fills its row again');
  await page.waitForFunction((p) => __ws.planFor(p).review === 'part/export', project);
  const second_field = page.locator(`.pane[data-pane="${moved}"] .project-composer`);
  await second_field.locator('form[data-beside]').waitFor();
  assert.equal(await second_field.locator('.cap-agent .nm').textContent(), 'Codex');
  assert.match(await second_field.locator('.cap-agent').getAttribute('title'), / in Export the cue sheet as PDF$/);
  await photograph(page, 'takes-over');

  // The pairing ends when Project moves; a shell has no agent session and pairs to nothing.
  await page.evaluate(([p, pane]) => __ws.setLayout(p, __ws.L.move(__ws.layout(p), 'project', pane)), [project, home]);
  assert.equal(await page.evaluate((p) => __ws.besideOf(p), project), undefined, 'moving Project ends the pairing');
  await page.locator('.project-composer form:not([data-beside])').waitFor();
  // Unpaired and empty: the agent to choose and the word Task, the microphone and its key; no key to send.
  const free = page.locator('.project-composer');
  assert.deepEqual([await free.locator('.cap-agent .nm').textContent(), await free.locator('#capture-input').getAttribute('placeholder'), await free.locator('.task-actions > .mic').isVisible(), await free.locator('button[type=submit]').isVisible()],
    ['Claude Code', 'Task', true, false]);
  await photograph(page, 'field-empty');
  if (out) await free.locator('.cap').screenshot({ path: path.join(out, name + '-piece-field-empty.png') });
  await page.evaluate(([p, pane, zsh]) => __ws.setLayout(p, __ws.L.open(__ws.layout(p), zsh, pane)), [project, home, s.zsh]);
  await page.evaluate(() => __ws.command('open-beside'));
  await page.waitForFunction(([p, zsh]) => { const l = __ws.layout(p), t = __ws.L.paneOf(l, zsh), r = __ws.L.paneOf(l, 'project'); return t && r && t.id !== r.id; }, [project, s.zsh]);
  assert.equal(await page.evaluate((p) => __ws.besideOf(p), project), undefined, 'a shell pairs to nothing');
  assert.equal(await page.evaluate((p) => __ws.planFor(p).review, project), undefined, 'with nothing written from there, Project opens at the board');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // The plan in its own window: the key brings that window forward at what the agent put there; that window shows it.
  const w = await start(browser, url, { out: true });
  await strip(w.page, w.A.terminal).waitFor();
  const layoutBefore = JSON.stringify(await w.page.evaluate((p) => __ws.layout(p), w.project));
  await strip(w.page, w.A.terminal).locator('button.put-key').click();
  await w.page.waitForFunction(() => window.__fake.windows?.some((x) => x.do === 'front' && x.tab === 'project'));
  const front = await w.page.evaluate(() => window.__fake.windows.find((x) => x.do === 'front'));
  assert.deepEqual({ ...front, at: JSON.parse(front.at.slice('beside:'.length)) },
    { do: 'front', project: w.project, tab: 'project', at: { project: w.project, key: 'assumed/timer-font', part: 'part/timer' }, focus: false },
    'the plan\'s own window comes forward without taking the keyboard from the terminal');
  assert.ok(front.at.startsWith('beside:'));
  assert.equal(JSON.stringify(await w.page.evaluate((p) => __ws.layout(p), w.project)), layoutBefore, 'the terminals\' window keeps its arrangement');
  assert.deepEqual(w.page.errors, []);
  await w.page.context().close();
  const own = await start(browser, url, { own: true });
  await own.page.locator('.project-page').waitFor();
  const at = 'beside:' + JSON.stringify({ ...JSON.parse(front.at.slice('beside:'.length)), project: own.project });
  await own.page.evaluate((at) => __fake.emit({ do: 'focus', at }), at);
  await own.page.waitForFunction((p) => __ws.planFor(p).review === 'part/timer', own.project);
  await own.page.locator('.project-page h1', { hasText: 'Rehearsal timer' }).waitFor();
  await photograph(own.page, 'plan-window');
  assert.deepEqual(own.page.errors, []);
  await own.page.context().close();
}

(async () => {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    await check(browser, server.url);
    console.log(name + ' passed the strip under a terminal, Open the plan beside, the pairing and the task field addressed to the paired terminal.');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
