// Renders the Instrument pages from ui/dist in headless Chromium on fixture records (instrument-fixtures.cjs), no host:
// the empty window and Settings, the workspace with splits, its sheets, the narrow window. usage: node scripts/instrument-shots.cjs <outdir> [dpr...] [--only name,name]
const fs = require('node:fs');
const path = require('node:path');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { fixture } = require('./craft-scenes.cjs');

const WS = { label: 'workspace' };
const ws = (records, act) => ({ ...WS, records, act });
const show = (key) => async (page, r) => page.evaluate((id) => window.__ws.show(id), r.ids.projects[key]);
const sheet = (s) => async (page, r) => page.evaluate((x) => (window.__ws.ui.sheet = x, window.__motion.redraw()), typeof s === 'function' ? s(r) : s);
const both = (...fs) => async (page, r) => { for (const f of fs) await f(page, r); };

function shots() {
  const S = (n, o) => scene(n, o);
  return {
    'empty-window': ws(S('first')),
    'settings-agents': ws(S('busy'), sheet({kind:'settings',at:'agents'})),
    'settings-appearance': ws(S('busy'), sheet({kind:'settings',at:'appearance'})),
    'ws': ws(S('workspace'), show('cuegrid')),
    'ws-new-session': ws(S('workspace'), both(show('cuegrid'), p => p.locator('.newt').click())),
    'ws-review': ws(S('workspace'), both(show('cuegrid'), (p,r) => p.evaluate(id=>__ws.open({kind:'review',thought:id}),r.ids.pdf.thought))),
    'ws-discard': ws(S('workspace'), both(show('cuegrid'), sheet((r) => ({ kind: 'settle', thought: r.ids.pdf.thought })))),
    'ws-result': ws(S('workspace'), both(show('cuegrid'), (p, r) => p.evaluate((id) => {
      const l = window.__ws.layout(id.p); const pa = window.__ws.L.panes(l)[0]; pa.active = id.t; window.__motion.redraw();
    }, { p: r.ids.projects.cuegrid, t: r.ids.pdf.terminal }))),
    'ws-ledger': ws(S('workspace'), show('ledger')),
    'ws-narrow': { ...ws(S('workspace'), show('cuegrid')), viewport: { width: 720, height: 540 } },
  };
}


async function main(out, dprs, only) {
  const { chromium } = require('playwright');
  fs.mkdirSync(out, { recursive: true });
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await chromium.launch({ headless: true });
  let errors = 0;
  try {
    for (const dpr of dprs) {
      for (const [name, s] of Object.entries(shots())) {
        if (only && !only.includes(name)) continue;
        const page = await open(browser, { label: 'workspace', records: s.records, url: server.url, dpr, viewport: s.viewport });
        // The window's own buttons are the system's; drawn here so a capture reads as the window.
        await page.addStyleTag({ content: 'body::after{content:"";position:fixed;z-index:99;left:14px;top:13px;width:12px;height:12px;border-radius:50%;background:#ff5f57;box-shadow:20px 0 #febc2e,40px 0 #28c840;pointer-events:none}' });
        if (s.act) await s.act(page, s.records);
        await page.waitForTimeout(700);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(out, `app-${name}@${dpr}x.png`) });
        for (const e of page.errors) (errors++, console.error(`${name}: ${e}`));
        await page.context().close();
        console.log(name, dpr);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (errors) process.exitCode = 1;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--only');
  const only = at >= 0 ? args.splice(at, 2)[1].split(',') : null;
  const [out, ...d] = args;
  if (!out) (console.error('usage: node scripts/instrument-shots.cjs <outdir> [dpr...] [--only a,b]'), process.exit(2));
  main(path.resolve(out), d.length ? d.map(Number) : [1, 2], only).catch((e) => (console.error(e), process.exit(1)));
}
module.exports = { shots };
