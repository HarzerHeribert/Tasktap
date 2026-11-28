// Photograph every control of one fixture screen close up, in its states, with measurements.
// Opens the same fixture as close-up.cjs, at a high pixel ratio, headless, ambient motion held.
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const {visit} = require('./state-pictures.cjs');
const {serve,open} = require('./motion-pages.cjs');
const {screens, states, fixture} = require('./craft-scenes.cjs');

const USAGE = 'Use: node scripts/close-up-parts.cjs <screen> [state] --out <dir> [--webkit] [--live] [--width N] [--text small|default|large] [--dpr N] [--only <css selector>] [--limit N]\n'
  + 'Screens and states are listed in docs/build/close-up-map.md.';
const SELECTOR = 'button, a[href], input, textarea, select, summary, [contenteditable=""], [contenteditable="true"], [role=button], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=switch], [role=slider], [role=checkbox], [role=radio], [role=link], [tabindex]:not([tabindex="-1"])';
const MARGIN = 16, SHEET_W = 1400, SHEET_H = 1600;

function parse(argv) {
  const valued = ['--out','--width','--text','--dpr','--only','--limit'], flags = ['--webkit','--live'];
  const positional = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (valued.includes(a)) { if (i + 1 >= argv.length) throw Error(USAGE); opt[a] = argv[++i]; }
    else if (flags.includes(a)) opt[a] = true;
    else if (a.startsWith('--')) throw Error(USAGE);
    else positional.push(a);
  }
  if (positional.length < 1 || positional.length > 2 || !opt['--out']) throw Error(USAGE);
  const [screen, state = 'many'] = positional;
  const width = Number(opt['--width'] || 720), size = opt['--text'] || 'default', dpr = Number(opt['--dpr'] || 3);
  const limit = opt['--limit'] === undefined ? Infinity : Number(opt['--limit']);
  const startup = screen === 'startup';
  const supported = startup ? ['waiting','incompatible','draining','restarting'].includes(state)
    : screens.includes(screen) && states.includes(state);
  if (!supported || (opt['--live'] && !['board','part'].includes(screen)) || !['small','default','large'].includes(size) || !Number.isInteger(width) || width <= 0
    || !(dpr > 0) || !(limit > 0) || (opt['--limit'] !== undefined && !Number.isInteger(limit))) throw Error(USAGE);
  return {screen, state, width, size, dpr, limit, only: opt['--only'], live: !!opt['--live'], webkit: !!opt['--webkit'], out: path.resolve(opt['--out'])};
}

// Runs in the page. Describes one element at this moment.
function measure(el) {
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const doc = document.documentElement;
  const css = e => {
    const seg = n => {
      let s = n.localName;
      if (n.id) s += '#' + n.id;
      const cl = [...n.classList].slice(0, 3);
      if (cl.length) s += '.' + cl.join('.');
      const sib = n.parentElement ? [...n.parentElement.children].filter(c => c.localName === n.localName) : [];
      if (sib.length > 1) s += ':nth-of-type(' + (sib.indexOf(n) + 1) + ')';
      return s;
    };
    const parts = []; let n = e;
    for (let i = 0; n && n.nodeType === 1 && i < 4 && n !== doc; i++, n = n.parentElement) parts.unshift(seg(n));
    return parts.join(' > ');
  };
  const text = (el.getAttribute('aria-label')
    || (el.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => document.getElementById(i)?.textContent || '').join(' ').trim()
    || (el.labels && el.labels[0]?.textContent) || el.innerText || el.textContent
    || el.value || el.getAttribute('placeholder') || el.title || '').replace(/\s+/g, ' ').trim();
  // clipped text
  let clipped = false, ellipsis = false;
  const nodes = [el, ...el.querySelectorAll('*')];
  for (const n of nodes) {
    const bearing = n === el || [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
    if (!bearing) continue;
    if (!n.clientWidth && !n.clientHeight) continue;
    if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1) {
      clipped = true;
      if (getComputedStyle(n).textOverflow === 'ellipsis') ellipsis = true;
    }
  }
  // cut by an ancestor
  let cut = null;
  for (let a = el.parentElement; a && a !== document.body && a !== doc; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
    const ar = a.getBoundingClientRect();
    const L = ar.left + a.clientLeft, T = ar.top + a.clientTop, R = L + a.clientWidth, B = T + a.clientHeight;
    const c = {left: Math.max(0, L - r.left), top: Math.max(0, T - r.top), right: Math.max(0, r.right - R), bottom: Math.max(0, r.bottom - B)};
    if (Object.values(c).some(v => v > 0.5)) {
      for (const k in c) c[k] = Math.round(c[k] * 2) / 2;
      cut = {ancestor: css(a), ...c};
      break;
    }
  }
  const vw = doc.clientWidth, vh = doc.clientHeight;
  const ov = {left: Math.max(0, -r.left), top: Math.max(0, -r.top), right: Math.max(0, r.right - vw), bottom: Math.max(0, r.bottom - vh)};
  const outside = Object.values(ov).some(v => v > 0.01) ? Object.fromEntries(Object.entries(ov).map(([k, v]) => [k, Math.round(v * 2) / 2])) : null;
  const off = v => Math.abs(v * 2 - Math.round(v * 2)) > 0.1;
  const rd = v => Math.round(v * 2) / 2;
  return {
    tag: el.localName,
    role: el.getAttribute('role') || (el.localName === 'a' ? 'link' : el.localName === 'input' ? (el.type || 'text') : el.localName),
    name: text.length > 80 ? text.slice(0, 79) + '…' : text,
    css: css(el),
    box: {x: rd(r.x), y: rd(r.y), width: rd(r.width), height: rd(r.height)},
    raw: {x: r.x, y: r.y, width: r.width, height: r.height},
    disabled: el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true',
    font_size: cs.fontSize, line_height: cs.lineHeight, border_radius: cs.borderRadius, padding: cs.padding,
    clipped_text: clipped, ellipsis, cut_by_ancestor: cut, outside_viewport: outside,
    small_target: r.width < 24 || r.height < 24 ? {width: rd(r.width), height: rd(r.height)} : null,
    off_grid: off(r.x) || off(r.y) || off(r.width) || off(r.height),
    viewport: {width: vw, height: vh},
  };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

async function main() {
  const o = parse(process.argv.slice(2));
  fs.mkdirSync(path.join(o.out, 'parts'), {recursive: true});
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  let browser, core;
  try {
    const real = await (o.webkit ? webkit : chromium).launch({headless: true});
    browser = real;
    // visit() opens its context at pixel ratio 1; this wrapper raises it without touching that file.
    const dprBrowser = new Proxy(real, {get: (t, k) => k === 'newContext'
      ? ctx => t.newContext({...ctx, deviceScaleFactor: o.dpr})
      : typeof t[k] === 'function' ? t[k].bind(t) : t[k]});
    const prepare = scene => {
      scene.records.prefs = scene.records.prefs.filter(p => p.id !== 'text_size');
      scene.records.prefs.push({id: 'text_size', value: o.size, rev: 100});
    };
    let page;
    if (o.live) {
      const {temporaryFolder}=require('./test-folder.cjs');
      const {planService}=require('./project-surface-check.cjs');
      const temp=temporaryFolder(), folder=path.join(temp,'Sample');
      fs.cpSync(path.resolve(__dirname,'../core/tests/fixtures/project-plan'),path.join(folder,'.tasktap/project'),{recursive:true});
      const scene=fixture('many',o.screen);
      prepare(scene);
      scene.project.name='Tasktap'; scene.project.folder=folder;
      scene.records.prefs=scene.records.prefs.filter(p=>p.id!=='motion_ambient');
      scene.records.prefs.push({id:'motion_ambient',value:'breathing',rev:100});
      const picture=path.join(folder,'.tasktap/project/scratch/agreement.svg');
      scene.records.reads={[picture]:{kind:'svg',text:fs.readFileSync(picture,'utf8')}};
      scene.records.liveMarks=['codex','claude','pi','cursor'].map((agent,i)=>({
        agent,terminal:scene.records.terminals[i]?.id ?? null,at:'flow/project-surface/point',
        word:['reading','writing','testing','drawing'][i],since:Date.now()-1500,
        refusal:i===1?'The plan changed. Read the plan and try again.':null,
      }));
      core=await planService(temp);
      await core.rpc('project.add',{id:scene.id,folder});
      const query='?project='+scene.id+'&tab=project'+(o.screen==='part'?'&focus=review:'+scene.id+'/part/project-surface':'');
      page=await open(dprBrowser,{label:'workspace',url:server.url,query,records:scene.records,projectFixture:await core.connect(),viewport:{width:o.width,height:760}});
    } else if (o.screen === 'startup') {
      const scene = fixture('many', 'board');
      prepare(scene);
      Object.assign(scene.records, o.state === 'waiting' ? {holdWelcome: true} : {protocolVersion: 0, coreStatus: {v: [0, 0], build: 'earlier build', terminals: 2}});
      page = await open(dprBrowser, {label: 'workspace', records: scene.records, url: server.url, viewport: {width: o.width, height: 760}, dpr: o.dpr});
      if (o.state === 'waiting') await page.locator('.bar .newt').waitFor();
      else {
        await page.locator('.core-update').waitFor();
        if (o.state === 'draining') await page.getByRole('button', {name: 'Wait for sessions to end'}).click();
        if (o.state === 'restarting') await page.getByRole('button', {name: 'Restart now (ends 2 sessions)'}).click();
      }
    } else page = await visit(dprBrowser, server.url, o.screen, o.state, prepare);
    await page.setViewportSize({width: o.width, height: 760});
    await page.evaluate(async () => { await document.fonts?.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
    if(o.live){
      const marks=page.locator(o.screen==='board'?'[data-live-at="board:part/project-surface"]':'[data-live-at="flow/project-surface/point"]');
      await marks.waitFor({state:'visible'});
      if(o.screen==='board'){
        await page.keyboard.press('Tab');
        await page.locator('[data-part="part/project-surface"]').focus();
        await page.locator('.project-board').evaluate(port=>{
          const area=port.getBoundingClientRect(), card=port.querySelector('[data-part="part/project-surface"]').getBoundingClientRect();
          port.dispatchEvent(new WheelEvent('wheel',{cancelable:true,deltaX:card.left-area.left-Math.max(54,(area.width-card.width)/2),deltaY:card.top-area.top-Math.max(60,(area.height-card.height)/2)}));
        });
        const card=await page.locator('[data-part="part/project-surface"]').boundingBox(), mark=await marks.boundingBox();
        if(!card || !mark || Math.abs(mark.x-card.x)>2 || Math.abs(mark.y+mark.height-card.y)>2)
          throw Error('The board mark must touch the upper edge of its own card.');
      }else await marks.scrollIntoViewIfNeeded();
      if(await marks.locator('.live-agents > *').count() !== 4)throw Error('Expected three marks and the overflow number.');
      const overflow=marks.getByRole('button',{expanded:false});
      await overflow.click();
      if(!(await marks.locator('.live-more').innerText()).includes('drawing'))throw Error('The fourth agent must be reachable.');
      await marks.getByRole('button',{expanded:true}).click();
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.waitForFunction(()=>[...document.querySelectorAll('.live-marks [data-sign=working]')].some(el=>getComputedStyle(el).animationName==='working'));
      await page.emulateMedia({reducedMotion:'reduce'});
      if(!await marks.locator('[data-sign=working]').evaluateAll(els=>els.length>0 && els.every(el=>getComputedStyle(el).animationName==='none')))
        throw Error('A live mark moved with reduced motion.');
    }
    const shot = (file, clip) => page.screenshot({path: file, animations: 'disabled', caret: 'hide', ...(clip ? {clip} : {})});
    await shot(path.join(o.out, 'page.png'));
    page.setDefaultTimeout(3000);

    // 2. list the controls
    const all = await page.evaluateHandle(([sel, only]) => [...document.querySelectorAll(sel)].filter(el => {
      if (only && !(el.matches(only) || el.closest(only))) return false;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.display === 'none' || s.opacity === '0') return false;
        if (n === el && s.visibility !== 'visible') return false;
      }
      return true;
    }), [SELECTOR, o.only]);
    const props = await all.getProperties();
    const candidates = [...props.values()].map(h => h.asElement());
    const seen = []; let covered = 0;
    for (const h of candidates) {
      try { await h.scrollIntoViewIfNeeded({timeout: 2000}); } catch { continue; }
      const inView = await h.evaluate(el => {
        const r = el.getBoundingClientRect(), d = document.documentElement;
        if (!(r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < d.clientWidth && r.top < d.clientHeight)) return false;
        // a control under a popup's scrim is not on show: the point at its centre belongs to something else
        const hit = document.elementFromPoint(Math.min(d.clientWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(d.clientHeight - 1, Math.max(0, r.top + r.height / 2)));
        if (hit && !el.contains(hit) && !hit.contains(el) && !(hit.closest('label') && hit.closest('label').control === el)) return 'covered';
        return true;
      });
      if (inView === 'covered') covered++;
      else if (inView) seen.push(h);
    }
    // drop an element whose listed ancestor has the identical box
    const keep = await page.evaluate(els => {
      const rects = els.map(e => e.getBoundingClientRect());
      return els.map((e, i) => !els.some((a, j) => j !== i && a !== e && a.contains(e)
        && ['x','y','width','height'].every(k => Math.abs(rects[j][k] - rects[i][k]) < 0.01)));
    }, seen);
    let list = seen.filter((_, i) => keep[i]);
    if (list.length > o.limit) list = list.slice(0, o.limit);

    // one moment for overlaps and gaps
    const rel = await page.evaluate(els => ({
      rects: els.map(e => { const r = e.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom}; }),
      nest: els.map((a, i) => els.map((b, j) => i !== j && (a.contains(b) || b.contains(a)))),
    }), list);

    // 3. crops
    const controls = [];
    const park = async () => { await page.mouse.move(0, 0); await page.evaluate(() => document.activeElement?.blur?.()); };
    for (let i = 0; i < list.length; i++) {
      const h = list[i], n = String(i + 1).padStart(3, '0');
      try { await h.scrollIntoViewIfNeeded({timeout: 2000}); } catch {}
      await park();
      const alive = () => h.evaluate(el => el.isConnected && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0).catch(() => false);
      const m = await h.evaluate(measure);
      const c = {index: i + 1, tag: m.tag, role: m.role, name: m.name, css: m.css, box: m.box, disabled: m.disabled,
        font_size: m.font_size, line_height: m.line_height, border_radius: m.border_radius, padding: m.padding,
        clipped_text: m.clipped_text, ellipsis: m.ellipsis, cut_by_ancestor: m.cut_by_ancestor, outside_viewport: m.outside_viewport,
        overlaps: [], small_target: m.small_target, gap_left: null, gap_right: null, off_grid: m.off_grid, changed: false, crops: {}};
      const n0 = n;
      const geo = mm => {
        const raw = mm.raw, vp = mm.viewport;
        const x0 = Math.max(0, Math.floor((raw.x - MARGIN) * 100) / 100), y0 = Math.max(0, Math.floor((raw.y - MARGIN) * 100) / 100);
        const x1 = Math.min(vp.width, raw.x + raw.width + MARGIN), y1 = Math.min(vp.height, raw.y + raw.height + MARGIN);
        return {vp, clip: {x: x0, y: y0, width: x1 - x0, height: y1 - y0},
          cx: Math.min(vp.width - 1, Math.max(0, raw.x + raw.width / 2)), cy: Math.min(vp.height - 1, Math.max(0, raw.y + raw.height / 2))};
      };
      const take = async (state, clip) => {
        if (!(await alive())) { c.changed = true; return; }
        const file = path.join('parts', n + '-' + state + '.png');
        await shot(path.join(o.out, file), clip);
        c.crops[state] = {file, width: clip.width, height: clip.height};
      };
      const g = geo(m);
      await take('rest', g.clip);
      await page.mouse.move(g.cx, g.cy);
      await take('hover', g.clip);
      await park();
      if (!m.disabled) {
        await page.keyboard.press('Shift');
        await h.evaluate(el => el.focus()).catch(() => {});
        await take('focus', g.clip);
        await park();
      }
      c.alive = alive; c.geo = geo; c.handle = h; c.take = take; c.park = park;
      controls.push(c);
    }

    // press pass last: some controls act on pointer down and may remove parts of the page
    for (const c of controls) {
      if (c.disabled) continue;
      if (!(await c.alive())) { c.changed = true; continue; }
      try { await c.handle.scrollIntoViewIfNeeded({timeout: 2000}); } catch {}
      await c.park();
      const g = c.geo(await c.handle.evaluate(measure));
      await page.mouse.move(g.cx, g.cy);
      await page.mouse.down();
      await c.take('press', g.clip);
      // release far from the control so no click reaches it
      const fx = g.cx < g.vp.width / 2 ? g.vp.width - 1 : 0, fy = g.cy < g.vp.height / 2 ? g.vp.height - 1 : 0;
      await page.mouse.move(fx, fy, {steps: 2});
      await page.mouse.up();
      if (!(await c.alive())) c.changed = true;
      await c.park();
    }

    // measured relations
    const R = rel.rects;
    controls.forEach((c, i) => {
      const a = R[i], ah = a.b - a.t, ac = (a.t + a.b) / 2;
      let left = null, right = null;
      R.forEach((b, j) => {
        if (j === i || rel.nest[i][j]) return;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) c.overlaps.push(j + 1);
        if (Math.abs((b.t + b.b) / 2 - ac) > ah / 2) return;
        if (b.l >= a.r) { const g = b.l - a.r; if (right === null || g < right) right = g; }
        if (b.r <= a.l) { const g = a.l - b.r; if (left === null || g < left) left = g; }
      });
      const rd = v => v === null ? null : Math.round(v * 2) / 2;
      c.gap_left = rd(left); c.gap_right = rd(right);
    });

    // 4. parts.json
    const record = {screen: o.screen, state: o.state, engine: o.webkit ? 'webkit' : 'chromium', width: o.width, text: o.size, dpr: o.dpr,
      only: o.only || null, limit: Number.isFinite(o.limit) ? o.limit : null};
    fs.writeFileSync(path.join(o.out, 'parts.json'), JSON.stringify({arguments: record, controls: controls.map(({crops, alive, geo, handle, take, park, ...rest}) => rest)}, null, 2));

    // 5. contact sheets
    const flagsOf = c => [
      c.clipped_text && 'clipped_text', c.ellipsis && 'ellipsis',
      c.cut_by_ancestor && 'cut_by_ancestor', c.outside_viewport && 'outside_viewport',
      c.overlaps.length && 'overlaps ' + c.overlaps.join(','),
      c.small_target && 'small_target ' + c.small_target.width + '×' + c.small_target.height,
      c.off_grid && 'off_grid', c.disabled && 'disabled', c.changed && 'changed'].filter(Boolean);
    const cell = (c, s) => {
      const k = c.crops[s];
      return '<div class="cell"><div class="lab">' + s + '</div>'
        + (k ? '<img src="' + esc(k.file) + '" style="width:' + k.width * 2 + 'px">' : '<div class="none">none</div>') + '</div>';
    };
    const html = '<!doctype html><meta charset="utf-8"><style>'
      + 'body{margin:0;background:#1b1c20;color:#d8d9de;font:13px/1.35 -apple-system,Helvetica,Arial,sans-serif;width:' + SHEET_W + 'px}'
      + '.row{display:flex;gap:14px;padding:10px 14px;border-bottom:1px solid #2c2d33;align-items:flex-start;box-sizing:border-box}'
      + '.meta{flex:0 0 190px}.idx{font-weight:600;color:#fff}.nm{overflow-wrap:anywhere}.sz{color:#8d8f98}.warn{color:#ffb454}'
      + '.cell{flex:0 0 auto;max-width:285px;overflow:hidden}.cell img{display:block;max-width:285px;max-height:300px;object-fit:contain;object-position:left top}'
      + '.lab{color:#8d8f98;font-size:11px;margin-bottom:3px}.none{color:#555}'
      + '</style>' + controls.map(c => '<div class="row"><div class="meta"><div><span class="idx">' + String(c.index).padStart(3, '0')
        + '</span> <span class="nm">' + esc(c.name || '(no name)') + '</span></div><div class="sz">' + c.box.width + '×' + c.box.height + '</div>'
        + flagsOf(c).map(f => '<div class="warn">' + esc(f) + '</div>').join('') + '</div>'
        + ['rest','hover','focus','press'].map(s => cell(c, s)).join('') + '</div>').join('');
    fs.writeFileSync(path.join(o.out, 'index.html'), html);
    for (const f of fs.readdirSync(o.out).filter(f => /^sheet-\d+\.jpg$/.test(f))) fs.rmSync(path.join(o.out, f));
    const sheetCtx = await real.newContext({viewport: {width: SHEET_W, height: SHEET_H}, deviceScaleFactor: 1});
    const sp = await sheetCtx.newPage();
    await sp.goto('file://' + path.join(o.out, 'index.html'));
    await sp.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
    const rows = await sp.evaluate(() => [...document.querySelectorAll('.row')].map(r => ({t: r.offsetTop, h: r.offsetHeight})));
    const groups = []; let cur = null;
    for (const r of rows) {
      if (!cur || r.t + r.h - cur.t > SHEET_H) { cur = {t: r.t, b: r.t + r.h}; groups.push(cur); } else cur.b = r.t + r.h;
    }
    let sheets = 0;
    for (const g of groups.slice(0, 1000)) {
      sheets++;
      await sp.screenshot({path: path.join(o.out, 'sheet-' + sheets + '.jpg'), type: 'jpeg', quality: 85, fullPage: true,
        clip: {x: 0, y: g.t, width: SHEET_W, height: Math.min(SHEET_H, g.b - g.t)}});
    }
    await sheetCtx.close();

    // 6. summary
    const count = {};
    for (const c of controls) {
      for (const [k, v] of Object.entries({clipped_text: c.clipped_text, ellipsis: c.ellipsis, cut_by_ancestor: c.cut_by_ancestor,
        outside_viewport: c.outside_viewport, overlaps: c.overlaps.length, small_target: c.small_target, off_grid: c.off_grid,
        gap_left: c.gap_left !== null, gap_right: c.gap_right !== null, disabled: c.disabled, changed: c.changed}))
        if (v) count[k] = (count[k] || 0) + 1;
    }
    const crops = controls.reduce((s, c) => s + Object.keys(c.crops).length, 0);
    console.log('controls ' + controls.length + ', skipped under a popup ' + covered + ', crops ' + crops + ', sheets ' + sheets + ', flags '
      + (Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ') || 'none'));
    for (const c of controls) {
      const f = flagsOf(c).filter(x => x !== 'ellipsis' && x !== 'off_grid' && x !== 'disabled');
      if (f.length) console.log(String(c.index).padStart(3, '0') + ' ' + (c.name || '(no name)') + ': ' + f.join('; '));
    }
    await page.context().close();
  } finally {
    await browser?.close();
    await core?.close();
    await server.close();
  }
}
main().catch(error => {console.error(error.message.startsWith('Use:') ? error.message : error); process.exitCode = 1;});
