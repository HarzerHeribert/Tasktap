// Package 5, “The picture panel”. The browser uses a real plan service and a
// posting terminal and a second agent launched from the Composer. The browser
// supplies its window, file transport and local model response.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { once } = require('node:events');
const { chromium, webkit } = require('playwright');
const { open, serve } = require('./motion-pages.cjs');
const { checkTreeDrawing } = require('./check-tree-drawing.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { planService } = require('./project-surface-check.cjs');
const root = path.resolve(__dirname, '..');
const shot = async (page, name) => {
  const at = process.argv.indexOf('--pictures');
  if (at < 0) return;
  const dir = process.argv[at + 1];
  fs.mkdirSync(dir, {recursive: true});
  await require('./surface-inventory.cjs')(page,name);
  await page.screenshot({path: path.join(dir, name + '.png'), scale: 'css'});
  if (process.argv.includes('--guide') && (name === 'draw' || name === 'picture-points')) {
    // The guide shows the workspace at its own size, without the temporary folder path.
    const file = name === 'draw' ? 'workspace-draw.webp' : 'workspace-draw-back.webp';
    // The phone shows the drawing pane at reading size. The linked full
    // picture retains the terminal beside it (“The picture panel”).
    const pane = page.locator('.pane').filter({has:page.locator('.scratch-head')});
    for (const [surface, output] of [[page.locator('.deck'),file],[pane,file.replace('.webp','-pane.webp')]]) {
      const crop = path.join(dir, output+'.png');
      await surface.screenshot({path:crop, scale:'css'});
      try {
        require('node:child_process').execFileSync('cwebp', [
          '-quiet', '-lossless', '-exact', crop, '-o', path.join(root, 'site/assets/product', output),
        ]);
      } finally { fs.unlinkSync(crop); }
    }
  }
};
const { arrange, samples } = require('./surface-fixtures.cjs');
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIA_SKIP_MESSAGE =
  "MEDIA SKIPPED [webkit]: this machine's WebKit does not load media from a local server (canary stalled)";

function formatRequests(reqs) {
  return reqs
    .map((r) => `${r.method} ${r.range ?? 'full'} @+${r.atMs}ms ${r.status} ${r.bytesSent}B (${r.ms}ms)`)
    .join(', ');
}

function formatCanaryLine(result) {
  if (result.ok) return `canary [webkit] ${result.file}: metadata ${result.ms}ms`;
  const ev = (result.events || []).map((e) => `${e.e}@${e.ms}ms(rs=${e.rs},ns=${e.ns})`).join(', ');
  const err = result.error ? ` error=${result.error.code}` : '';
  return `canary [webkit] ${result.file}: stalled after ${result.ms}ms${err}; events=[${ev}]; requests=[${formatRequests(result.requests || [])}]`;
}

/**
 * Decide whether to run or skip WebKit media assertions based on the bare-element canary.
 * Chromium never skips. When WebKit's canary succeeds, an app media failure still fails the check.
 * When WebKit's canary stalls, media assertions are skipped with a loud notice (and a GitHub Actions
 * warning annotation when GITHUB_ACTIONS is set) while every non-media assertion still runs.
 */
async function decideMediaCheck({
  isWebKit,
  canaryOk,
  runAppCheck,
  githubActions = !!process.env.GITHUB_ACTIONS,
  log = console.log,
  warnOnceState,
}) {
  if (isWebKit && !canaryOk) {
    if (!warnOnceState || !warnOnceState.warned) {
      if (warnOnceState) warnOnceState.warned = true;
      log(MEDIA_SKIP_MESSAGE);
      if (githubActions) log(`::warning::${MEDIA_SKIP_MESSAGE}`);
    }
    return { status: 'skipped' };
  }
  await runAppCheck();
  return { status: 'passed' };
}

/** Build step-by-step canary configurations from bare same-origin to the app's exact element & document. */
function buildMimicSteps({ file, tag, address, appOrigin, encodedPath, stamp }) {
  const base = address + encodedPath;
  const appAttrs =
    tag === 'video'
      ? { preload: 'auto', muted: false, playsInline: true, crossOrigin: null, srcBeforeAppend: true, waitFor: 'loadeddata' }
      : { preload: 'metadata', muted: false, playsInline: false, crossOrigin: 'anonymous', srcBeforeAppend: true, waitFor: 'loadedmetadata' };
  return [
    {
      step: 'same-origin-bare',
      pageUrl: address + '/canary',
      inAppPage: false,
      src: base + '?media&canary=1',
      preload: 'auto',
      muted: tag === 'video',
      playsInline: tag === 'video',
      crossOrigin: null,
      srcBeforeAppend: false,
      waitFor: 'loadedmetadata',
    },
    {
      step: 'cross-origin-app-attrs',
      pageUrl: (appOrigin || address) + '/canary-blank.html',
      inAppPage: false,
      src: base + '?media&canary=1&v=' + encodeURIComponent(stamp || 'app'),
      ...appAttrs,
    },
    {
      step: 'in-app-page',
      pageUrl: null,
      inAppPage: true,
      src: base + '?media&canary=1&v=' + encodeURIComponent(stamp || 'app'),
      ...appAttrs,
    },
  ];
}

async function probeMediaElement(targetPage, { file, tag, src, preload = 'auto', muted = false, playsInline = false, crossOrigin = null, srcBeforeAppend = false, waitFor = 'loadedmetadata', timeoutMs = 20000, logList }) {
  const startIdx = logList ? logList.length : 0;
  const outcome = await targetPage.evaluate(
    ({ tag, src, preload, muted, playsInline, crossOrigin, srcBeforeAppend, waitFor, timeoutMs }) =>
      new Promise((resolve) => {
        const EVENTS = [
          'loadstart', 'loadedmetadata', 'loadeddata', 'canplay',
          'progress', 'suspend', 'stalled', 'waiting', 'error', 'abort', 'emptied',
        ];
        const el = document.createElement(tag);
        el.preload = preload;
        if (muted) el.muted = true;
        if (playsInline && tag === 'video') el.playsInline = true;
        if (crossOrigin) el.crossOrigin = crossOrigin;
        el.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
        const started = performance.now();
        const events = [];
        let done = false;
        const finish = (ok, msOverride) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          const err = el.error ? { code: el.error.code, message: el.error.message } : null;
          el.removeAttribute('src');
          el.load();
          el.remove();
          resolve({ ok, ms: msOverride ?? Math.round(performance.now() - started), events, error: err });
        };
        const readyNow = () => (waitFor === 'loadeddata' ? el.readyState >= 2 : el.readyState >= 1);
        const timer = setTimeout(() => finish(false, timeoutMs), timeoutMs);
        for (const type of EVENTS) {
          el.addEventListener(type, () => {
            const ms = Math.round(performance.now() - started);
            if (events.length < 24) events.push({ e: type, ms, rs: el.readyState, ns: el.networkState });
            if (readyNow()) finish(true, ms);
            else if (type === 'error') finish(false, ms);
          });
        }
        if (srcBeforeAppend) {
          el.src = src;
          document.body.append(el);
        } else {
          document.body.append(el);
          el.src = src;
        }
        if (readyNow()) finish(true, Math.round(performance.now() - started));
      }),
    { tag, src, preload, muted, playsInline, crossOrigin, srcBeforeAppend, waitFor, timeoutMs },
  );
  const rawReqs = logList ? logList.slice(startIdx) : [];
  const firstAt = rawReqs[0]?.at ?? 0;
  const requests = rawReqs.map(({ at, ...rest }) => ({ ...rest, atMs: at - firstAt }));
  return { file, tag, ...outcome, requests };
}

/** Run the mimic ladder (same-origin bare -> cross-origin app attrs -> inside app page) to pin any difference to one factor. */
async function runCanaryMimicLadder(browser, appPage, { file, tag, address, appOrigin, dir, stamp, canaryLog, timeoutMs = 15000 }) {
  const encodedPath = path.join(dir, file).split(path.sep).map(encodeURIComponent).join('/');
  const steps = buildMimicSteps({ file, tag, address, appOrigin, encodedPath, stamp });
  const results = [];
  for (const cfg of steps) {
    if (cfg.inAppPage) {
      if (!appPage || appPage.isClosed()) continue;
      const r = await probeMediaElement(appPage, { ...cfg, file, tag, timeoutMs, logList: canaryLog });
      results.push({ step: cfg.step, ok: r.ok, ms: r.ms, error: r.error, events: r.events, requests: formatRequests(r.requests) });
    } else {
      const p = await browser.newPage();
      try {
        if (cfg.pageUrl.endsWith('/canary-blank.html')) {
          await p.route('**/canary-blank.html', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }));
        }
        await p.goto(cfg.pageUrl, { waitUntil: 'domcontentloaded' });
        const r = await probeMediaElement(p, { ...cfg, file, tag, timeoutMs, logList: canaryLog });
        results.push({ step: cfg.step, ok: r.ok, ms: r.ms, error: r.error, events: r.events, requests: formatRequests(r.requests) });
      } finally {
        await p.close();
      }
    }
  }
  return results;
}

/** Load note.wav and motion.mp4 in a blank page with only a bare <audio>/<video> element (no app code). */
async function runWebKitMediaCanary(browser, address, dir, canaryLog, timeoutMs = 20000) {
  const canaryPage = await browser.newPage();
  const results = [];
  try {
    await canaryPage.goto(address + '/canary', { waitUntil: 'domcontentloaded' });
    for (const [file, tag] of [
      ['note.wav', 'audio'],
      ['motion.mp4', 'video'],
    ]) {
      const src = address + path.join(dir, file).split(path.sep).map(encodeURIComponent).join('/') + '?media&canary=1';
      const result = await probeMediaElement(canaryPage, {
        file,
        tag,
        src,
        preload: 'auto',
        muted: tag === 'video',
        playsInline: tag === 'video',
        timeoutMs,
        logList: canaryLog,
      });
      console.log(formatCanaryLine(result));
      results.push(result);
    }
  } finally {
    await canaryPage.close();
  }
  return { ok: results.every((r) => r.ok), results };
}

/** Parse one HTTP byte range (matching host/src/picture.rs). Returns [start, end] or null when unsatisfiable. */
function parseRange(header, size) {
  if (!size || typeof header !== 'string' || !header.startsWith('bytes=')) return null;
  const spec = header.slice('bytes='.length).trim();
  if (spec.includes(',')) return null;
  const dash = spec.indexOf('-');
  if (dash < 0) return null;
  const a = spec.slice(0, dash), b = spec.slice(dash + 1);
  if (!a) {
    if (!/^\d+$/.test(b)) return null;
    const suffix = Number(b);
    return suffix > 0 ? [Math.max(0, size - suffix), size - 1] : null;
  }
  if (!/^\d+$/.test(a) || (b && !/^\d+$/.test(b))) return null;
  const start = Number(a);
  const end = b ? Math.min(Number(b), size - 1) : size - 1;
  return start <= end && start < size ? [start, end] : null;
}

/** Serve a media file with byte-range, 416, HEAD and abort cleanup matching host/src/picture.rs. */
function serveMedia(req, res, file, onLog) {
  const started = Date.now();
  const contentType = file.endsWith('.wav') ? 'audio/wav' : 'video/mp4';
  const size = fs.statSync(file).size;
  const rangeHeader = req.headers.range;
  const entry = {
    method: req.method,
    file: path.basename(file),
    range: rangeHeader ?? null,
    status: 200,
    headers: {},
    bytesSent: 0,
    ended: false,
    closed: false,
    at: started,
    ms: 0,
  };
  onLog?.(entry);
  const finish = () => {
    entry.ended = res.writableEnded;
    entry.closed = true;
    entry.ms = Date.now() - started;
  };
  res.setHeader('Connection', 'close');
  let start = 0, end = size - 1;
  if (rangeHeader !== undefined) {
    const parsed = parseRange(rangeHeader, size);
    if (!parsed) {
      entry.status = 416;
      res.statusCode = 416;
      res.setHeader('Content-Range', 'bytes */' + size);
      res.setHeader('Content-Length', 0);
      entry.headers = { 'content-range': 'bytes */' + size, 'content-length': '0', connection: 'close' };
      res.once('close', finish);
      return res.end();
    }
    [start, end] = parsed;
    entry.status = 206;
    res.statusCode = 206;
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  }
  const length = size ? end - start + 1 : 0;
  const csp = "sandbox; default-src 'none'";
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', length);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', csp);
  entry.headers = {
    'content-type': contentType,
    'content-length': String(length),
    'accept-ranges': 'bytes',
    'access-control-allow-origin': '*',
    'x-content-type-options': 'nosniff',
    'content-security-policy': csp,
    connection: 'close',
    ...(entry.status === 206 ? { 'content-range': 'bytes ' + start + '-' + end + '/' + size } : {}),
  };
  if (req.method === 'HEAD' || length === 0) {
    res.once('close', finish);
    return res.end();
  }
  if (length <= 4096) {
    const buf = Buffer.allocUnsafe(length);
    const fd = fs.openSync(file, 'r');
    let read = 0;
    try {
      while (read < length) {
        const n = fs.readSync(fd, buf, read, length - read, start + read);
        if (n <= 0) break;
        read += n;
      }
    } finally {
      fs.closeSync(fd);
    }
    const slice = read === length ? buf : buf.subarray(0, read);
    entry.bytesSent = slice.length;
    res.once('close', finish);
    return res.end(slice);
  }
  const stream = fs.createReadStream(file, { start, end });
  stream.on('data', (chunk) => { entry.bytesSent += chunk.length; });
  stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
  res.once('close', () => {
    if (!res.writableEnded) stream.destroy();
    finish();
  });
  return stream.pipe(res);
}

function assets(dir, address) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect x="10" y="10" width="140" height="80" fill="#927"/></svg>';
  const mock = '<style>.sample{color:rgb(112, 191, 152)}</style><section class="sample">Part sample</section>';
  fs.writeFileSync(path.join(dir, 'diagram.svg'), svg);
  fs.writeFileSync(path.join(dir, 'bad-points.svg'), svg.replace('</svg>', '<metadata id="align52-points">1. Which part?</metadata></svg>'));
  fs.writeFileSync(path.join(dir, 'key.html'), mock);
  fs.writeFileSync(path.join(dir, 'live.url'), address + '/live');
  fs.writeFileSync(
    path.join(dir, 'wave.frag'),
    '#version 300 es\nprecision mediump float; uniform float strength; uniform float u_time; out vec4 color; void main(){color=vec4(strength,0.3,abs(sin(u_time)),1.0);}',
  );
  fs.copyFileSync(path.join(root, 'scripts/fixtures/media/phase.jpg'), path.join(dir, 'still.jpg'));
  fs.copyFileSync(path.join(root, 'scripts/fixtures/media/phase-mobile.mp4'), path.join(dir, 'motion.mp4'));
  fs.copyFileSync(path.join(root, 'scripts/fixtures/media/chrome-mark.webp'), path.join(dir, 'chrome.webp'));
  fs.writeFileSync(path.join(dir, 'pixel.gif'), Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'));
  fs.writeFileSync(
    path.join(dir, 'pixel.png'),
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jh1sAAAAASUVORK5CYII=', 'base64'),
  );
  const samples = 16000;
  const wav = Buffer.alloc(44 + 2 * samples);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(6000 * Math.sin(i / 4)), 44 + 2 * i);
  fs.writeFileSync(path.join(dir, 'note.wav'), wav);
  fs.writeFileSync(path.join(dir, 'terminal.log'), '\x1b[32mBuild passed\x1b[0m');
  for (const [kind, names] of [
    ['Before and after', ['Before', 'After']],
    ['States', ['Empty', 'Loading', 'Failed', 'Full']],
    ['Examples', ['Service down']],
    ['Sizes and themes', ['Narrow dark', 'Wide light']],
  ]) {
    fs.writeFileSync(
      path.join(dir, kind + '.picture.json'),
      JSON.stringify({
        kind,
        panels: names.map((name) =>
          kind === 'Examples' ? { name, input: 'Rate request', output: 'Unavailable' } : { name, html: mock, frame: 'window' },
        ),
      }),
    );
  }
  fs.writeFileSync(
    path.join(dir, 'sealed.html'),
    mock +
      `<img src="${address}/outside"><link rel="preload" href="${address}/outside" as="style"><style>.sample{background-image:url("${address}/outside")}</style><script>document.title="script ran"</script>`,
  );
}

// This fixture runs inside the project terminal with the core's session token.
function agent() {
  const fs = require('node:fs'),
    child = require('node:child_process');
  setInterval(() => {
    if (!fs.existsSync('post.json')) return;
    const job = JSON.parse(fs.readFileSync('post.json', 'utf8'));
    fs.unlinkSync('post.json');
    const out = child.spawnSync(process.argv[2], ['project', 'show', job.file, '--at', job.at, '--says', job.caption], {
      encoding: 'utf8',
    });
    fs.writeFileSync('posted.tmp', JSON.stringify({ status: out.status, text: out.stdout + out.stderr }));
    fs.renameSync('posted.tmp','posted.json');
  }, 35);
}

// Like the repository's fixture-agent, this executable receives the real
// startup brief and --hook executable in a temporary home. It answers Draw
// itself and publishes its answer using its own session token.
function drawAgent(nested) {
  const fs = require('node:fs'),
    child = require('node:child_process');
  const words = process.argv.at(-1);
  const prompt = words.startsWith('print:') ? words : process.argv[process.argv.indexOf('--instructions')+1];
  if (prompt.startsWith('print:')) {
    console.log(prompt.slice(6));
    return;
  }
  const at = /Draw back the scratch at .+? on (part\/[\w-]+)\./.exec(prompt)?.[1];
  const source = /^Original scratch file: (.+)$/m.exec(prompt)?.[1];
  if (!at || !source) throw Error('The drawing request is missing its part or scratch.');
  const job = { scratch: JSON.parse(source), file: 'draw-back.svg', at, caption: 'Clear reviews go to Build. Marked reviews return to Draw.' };
  const original = fs.readFileSync(job.scratch, 'utf8');
  if (!['All clear','Has marks'].every(label => original.includes('>' + label + '</text>'))) throw Error('Expected both branch labels');
  const pts = [
    {kind:'Misread', x:43, y:35, question:'What does violet stand for?', answers:['Review','Decision']},
    {kind:'Left out', x:69, y:55, question:'Where do marked reviews return?', answers:[]},
  ];
  const metadata = nested ? '<metadata><align52-points>' + JSON.stringify(pts) + '</align52-points></metadata>' :
    '<metadata id="align52-points">' + JSON.stringify(pts) + '</metadata>';
  fs.writeFileSync(job.file, '<svg xmlns="http://www.w3.org/2000/svg" data-kind="Decision tree" data-view="Flow" viewBox="0 0 640 330">' +
    metadata + '<g stroke-width="3" stroke-linejoin="round" fill="none"><path stroke="#bb9af7" d="M320 22l92 54-92 54-92-54z"/>' +
    '<path stroke="#7fd3a0" d="M283 109L148 229"/><path stroke="#7fd3a0" d="M148 213v16l17-3"/><path stroke="#f08db4" d="M357 109L492 229"/><path stroke="#f08db4" d="M475 226l17 3v-16"/>' +
    '<rect stroke="#7fd3a0" x="65" y="229" width="166" height="61" rx="9"/><rect stroke="#f08db4" x="409" y="229" width="166" height="61" rx="9"/></g>' +
    '<g font-family="system-ui" text-anchor="middle" font-size="23" fill="#eee"><text x="320" y="84">Review</text><text x="148" y="268">Build</text><text x="492" y="268">Draw again</text>' +
    '<text x="143" y="157" fill="#7fd3a0">All clear</text><text x="497" y="157" fill="#f08db4">Has marks</text></g></svg>');
  const align52 = process.argv[process.argv.indexOf('--hook') + 1];
  const args = ['project', 'show', job.file, '--at', at, '--says', job.caption];
  if (nested) {
    // Package 10: a Codex shell can have no Align52 credentials. Its completion
    // hook, running in the posting terminal, presents the public receipt.
    const env = { ...process.env };
    delete env.ALIGN52_TOKEN;
    delete env.ALIGN52_SOCKET;
    for (const marker of ['CLAUDECODE','CURSOR_AGENT','GEMINI_CLI','OPENCODE']) delete env[marker];
    env.CODEX_THREAD_ID = 'fixture-drawing-thread';
    const receipt = child.execFileSync(align52, args, {env, encoding:'utf8'});
    // “Realignment”, row 1.7: the picture holds at once; the command prints one line and no proposal receipt.
    if (!/^Placed .+ on .+\.\n$/.test(receipt)) throw Error('Unexpected picture receipt');
    const event = {hook_event_name:'PostToolUse', tool_name:'Bash',
      tool_input:{command:'align52 ' + args.join(' ')}, tool_response:receipt};
    child.execFileSync(align52, ['hook', 'codex'], {input: JSON.stringify(event)});
  } else {
    child.execFileSync(align52, args);
  }
  process.stdin.resume();
}

async function main() {
  const tmp = fs.realpathSync(temporaryFolder(path.join(os.tmpdir(), 'align52-picture-'))),
    dir = path.join(tmp, 'Tea card');
  fs.mkdirSync(dir);
  fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), path.join(dir, '.align52/project'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ui/src'), { recursive: true });
  fs.copyFileSync(path.join(root, 'ui/src/tokens.css'), path.join(dir, 'ui/src/tokens.css'));
  for (const file of ['window-say.webp', 'window-result.webp', 'chrome-mark.webp']) {
    fs.mkdirSync(path.join(dir, 'scripts/fixtures/media'), { recursive: true });
    fs.copyFileSync(path.join(root, 'scripts/fixtures/media', file), path.join(dir, 'scripts/fixtures/media', file));
  }
  fs.writeFileSync(path.join(dir, 'agent.cjs'), '(' + agent.toString() + ')()');
  const blocked = [],
    checked = [],
    mediaLog = [],
    canaryLog = [],
    consoleLog = [];
  const local = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://fixture');
    if (u.pathname === '/outside') {
      blocked.push(req.url);
      return res.end();
    }
    if (u.pathname === '/live') return res.end('<p>Live project</p>');
    if (u.pathname === '/canary') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end('<!doctype html><html><body></body></html>');
    }
    if (u.pathname.endsWith('/chat/completions')) {
      let body = '';
      for await (const bytes of req) body += bytes;
      const input = JSON.parse(body).messages.at(-1).content;
      const text = typeof input === 'string' ? input : JSON.stringify(input);
      const at = /"at":"([^"]+)"/.exec(text)?.[1] ?? 'part/core';
      checked.push(text);
      res.setHeader('Content-Type', 'application/json');
      return res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  answer: text.includes('Conflicting caption')
                    ? { at, text: 'The caption names a circle. The drawing shows a rectangle.' }
                    : null,
                }),
              },
            },
          ],
        }),
      );
    }
    if (u.searchParams.has('pdf') || u.searchParams.has('thumbnail')) {
      const file = fs.realpathSync(decodeURIComponent(u.pathname));
      assert.ok(file.startsWith(dir + path.sep));
      const pdf = u.searchParams.has('pdf');
      const target = pdf ? file : path.join(dir, path.basename(file) + '.png');
      res.setHeader('Content-Type', pdf ? 'application/pdf' : 'image/png');
      res.setHeader('Content-Length', fs.statSync(target).size);
      res.setHeader('Connection', 'close');
      const stream = fs.createReadStream(target);
      stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
      res.once('close', () => { if (!res.writableEnded) stream.destroy(); });
      return stream.pipe(res);
    }
    if (u.searchParams.has('media')) {
      const file = fs.realpathSync(decodeURIComponent(u.pathname));
      assert.ok(file.startsWith(dir + path.sep));
      const target = u.searchParams.has('canary') ? canaryLog : mediaLog;
      return serveMedia(req, res, file, (entry) => target.push(entry));
    }
    return res.writeHead(404).end();
  });
  local.listen(0, '127.0.0.1');
  await once(local, 'listening');
  const address = 'http://127.0.0.1:' + local.address().port;
  assets(dir, address);
  samples(dir, root);
  const programs = path.join(tmp, 'agents');
  fs.mkdirSync(programs);
  fs.writeFileSync(path.join(programs, 'fixture-agent'), '#!' + process.execPath + '\n(' + drawAgent.toString() + ') (' + JSON.stringify(process.argv.includes('--webkit')) + ')', {
    mode: 0o755,
  });
  const core = await planService(tmp, programs),
    server = await serve(path.join(root, 'ui/dist'));
  let browser, page;
  try {
    const records = scene('busy'),
      id = records.ids.projects.cuegrid,
      terminal = records.terminals.find(
        (t) =>
          t.project_id === id &&
          t.kind === 'agent' &&
          t.state === 'running' &&
          !records.sessions.some(
            (s) => s.terminal_id === t.id && records.questions.some((q) => q.session_id === s.id && q.state === 'open'),
          ),
      ).id;
    arrange(records,id,terminal);
    const project = records.projects.find((p) => p.id === id);
    project.folder = dir;
    project.name = path.basename(dir);
    records.frames = address;
    records.pictureFiles = true;
    const roles={draw:'fixture',challenge:'codex',build:'codex',check:'claude'};
    records.prefs.push({id:'agent_roles',rev:1,value:roles});
    records.prefs.push({ id: 'own_model', rev: 1, value: { address: address + '/v1', model: 'fixture' } });
    await core.rpc('project.add', { id, folder: dir });
    await core.rpc('own_model.set', { address: address + '/v1', model: 'fixture', key: null });
    await core.rpc('terminal.open', {
      id: terminal,
      cols: 80,
      rows: 24,
      credit: 0,
      start: { project: id, argv: [process.execPath, path.join(dir, 'agent.cjs'), core.exe], title: 'Drawing fixture' },
    });
    const rpc = await core.connect();
    const fixture = (name, args) => {
      if (name !== 'fixture.file') return rpc(name, args);
      const file = fs.realpathSync(args.path);
      assert.ok(file.startsWith(dir + path.sep));
      const ext = path.extname(file).slice(1),
        bytes = fs.readFileSync(file);
      const kind = { pdf:'pdf', rtf:'other', mp4:'other', wav:'other', html: 'html', svg: 'svg', gif: 'gif', jpg: 'jpeg', webp: 'webp', png: 'png' }[ext] ?? 'text';
      return {
        kind,
        ...(kind === 'other' ? { size: bytes.length } : { b64: bytes.toString('base64') }),
        stamp: require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
      };
    };
    browser = process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch(process.argv.includes('--pictures') ? {channel:'chromium'} : {});
    page = await open(browser, {
      label: 'workspace',
      records,
      url: server.url,
      projectFixture: fixture,
      viewport: { width: 1200, height: 760 },
    });
    page.setDefaultTimeout(9000);
    page.on('console', (m) => {
      consoleLog.push(m.type() + ': ' + m.text());
      if (consoleLog.length > 30) consoleLog.shift();
    });
    await page.locator(`[data-workspace="${id}"] .name`).click();
    const secondWindow = await open(browser, { label: 'workspace', records, url: server.url, inContext: page.context() });
    const key = 'align52.draw.delayed';
    await page.evaluate((key) => __fake.emit({ do: 'focus', at: 'draw:' + key }), key);
    await secondWindow.evaluate(({ key, id }) => {
      localStorage.setItem(key, JSON.stringify({ project: id, intent: { draft: 'Caption from the other window.', current: null } }));
    }, { key, id });
    await page.waitForFunction(() => [...document.querySelectorAll('.scratch-pad input')].some(f => f.value === 'Caption from the other window.'));
    assert.equal(await page.getByRole('dialog').count(),0);
    // A sentence handed over to a pad that is open already, without one of its own, is the pad's too.
    await page.getByLabel('What the sketch shows').fill('');
    await page.evaluate(({ id }) => {
      localStorage.setItem('align52.draw.again', JSON.stringify({ project: id, intent: { draft: 'A second sentence from the other window.', current: null } }));
      __fake.emit({ do: 'focus', at: 'draw:align52.draw.again' });
    }, { id });
    await page.waitForFunction(() => document.querySelector('.scratch-pad input[aria-label="What the sketch shows"]')?.value === 'A second sentence from the other window.');
    await page.locator('.tabw.on').getByRole('button',{name:'Close Draw',exact:true}).click();
    await secondWindow.close();
    await page.evaluate((t) => __ws.focusSession(t), terminal);
    await page.waitForFunction(() => document.activeElement?.closest('.xterm'));
    let pub = 0;
    const observer = await core.connect((change) => {
      const sets = change.sets.filter((s) => ['previews', 'terminals', 'sessions', 'thoughts', 'layouts'].includes(s.c) && (s.put?.length || s.del?.length));
      if (sets.length && !page.isClosed())
        page.evaluate((c) => __fake.push(c), { t: 'change', rev: ++pub + 1000, sets }).catch(() => {});
    });
    await observer('sub', { collections: ['previews', 'terminals', 'sessions', 'thoughts', 'layouts'] });
    async function show(file, caption, at = 'part/core') {
      const job = path.join(dir, 'post.json');
      fs.writeFileSync(job + '.tmp', JSON.stringify({ file, caption, at }));
      fs.renameSync(job + '.tmp', job);
      const posted = path.join(dir, 'posted.json');
      for (let i = 0; i < 120 && !fs.existsSync(posted); i++) await delay(50);
      const out = JSON.parse(fs.readFileSync(posted, 'utf8'));
      fs.unlinkSync(posted);
      assert.equal(out.status, 0, out.text);
      return page.locator('.picture-panel figure.rendered').first();
    }
    const keyboard = () => page.evaluate(() => document.activeElement === window.pictureKeyboard);
    await page.evaluate(() => {
      window.pictureKeyboard = document.activeElement;
      const EVENTS = ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'progress', 'stalled', 'suspend', 'waiting', 'error', 'abort', 'emptied'];
      window.__mediaTrace = {};
      const watch = (el) => {
        const tag = el.tagName.toLowerCase();
        const src = el.getAttribute('src') || el.currentSrc || '';
        if (!src) return;
        const prev = window.__mediaTrace[tag];
        if (prev && prev.el === el && prev.src === src) return;
        const now = performance.now();
        const trace = {
          el,
          src,
          srcAt: now,
          metadataMs: el.readyState >= 1 ? 0 : null,
          readyMs: el.readyState >= 2 ? 0 : null,
          events: [],
        };
        window.__mediaTrace[tag] = trace;
        if (!el.__traced) {
          el.__traced = true;
          for (const type of EVENTS) {
            el.addEventListener(type, () => {
              const cur = window.__mediaTrace[tag];
              if (!cur || cur.el !== el) return;
              const ms = Math.round(performance.now() - cur.srcAt);
              if (type === 'loadedmetadata' && cur.metadataMs === null) cur.metadataMs = ms;
              if ((type === 'loadeddata' || type === 'canplay') && cur.readyMs === null) cur.readyMs = ms;
              if (cur.events.length < 24) cur.events.push({ e: type, ms, rs: el.readyState, ns: el.networkState });
            });
          }
        }
      };
      const scan = () => {
        for (const el of document.querySelectorAll('.picture-panel audio, .picture-panel video')) watch(el);
      };
      new MutationObserver(scan).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src'],
      });
      scan();
    });
    const isWebKit = process.argv.includes('--webkit');
    const mediaTimeout = isWebKit ? 60000 : 9000;
    const requestsFor = (name) => {
      const list = mediaLog.filter((r) => r.file === name);
      const firstAt = list[0]?.at ?? 0;
      return list.map(({ at, ...rest }) => ({ ...rest, atMs: at - firstAt }));
    };
    const mediaState = (tag) => page.evaluate((t) => {
      const el = document.querySelector('.picture-panel ' + t);
      const tr = window.__mediaTrace?.[t];
      return el && {
        readyState: el.readyState,
        networkState: el.networkState,
        preload: el.preload,
        duration: Number.isFinite(el.duration) ? el.duration : String(el.duration),
        error: el.error ? { code: el.error.code, message: el.error.message } : null,
        src: el.currentSrc.replace(/^.*\//, ''),
        buffered: Array.from({ length: el.buffered.length }, (_, i) => [el.buffered.start(i), el.buffered.end(i)]),
        page: document.visibilityState,
        elapsedMs: tr ? Math.round(performance.now() - tr.srcAt) : null,
        metadataMs: tr ? tr.metadataMs : null,
        readyMs: tr ? tr.readyMs : null,
        events: tr ? tr.events : [],
      };
    }, tag).catch(() => 'the page did not answer');
    const logMediaTiming = (name, tag, state, reqs) => {
      const engine = isWebKit ? 'webkit' : 'chromium';
      const meta = state && typeof state === 'object' ? (state.metadataMs ?? state.elapsedMs) : '?';
      const ready = tag === 'video' && state && typeof state === 'object' && state.readyMs != null ? ` (ready ${state.readyMs}ms)` : '';
      console.log(`media [${engine}] ${name}: metadata ${meta}ms${ready}; requests=[${formatRequests(reqs)}]`);
    };
    const canary = isWebKit ? await runWebKitMediaCanary(browser, address, dir, canaryLog) : { ok: true, results: [] };
    if (isWebKit && process.argv.includes('--canary-mimic')) {
      for (const [file, tag] of [['note.wav', 'audio'], ['motion.mp4', 'video']]) {
        const ladder = await runCanaryMimicLadder(browser, page, { file, tag, address, appOrigin: server.url, dir, canaryLog });
        console.log(`canary-mimic [webkit] ${file}:`, JSON.stringify(ladder));
      }
    }
    const mediaWarnState = { warned: false };
    for (const [file, kind, caption] of [
      ['diagram.svg', 'svg', 'The dial and the time share one face.'],
      ['key.html', 'html', 'The part uses the rehearsal colours.'],
      ['still.jpg', 'jpeg', 'The ribbon spans the stage.'],
      ['chrome.webp', 'webp', 'Light catches the edge of the mark.'],
      ['pixel.png', 'png', 'The slats fit inside the app icon.'],
      ['pixel.gif', 'gif', 'The ribbon turns through a loop.'],
      ['notes.pdf', 'pdf', 'The cue sheet opens with the first rehearsal.'],
      ...(process.platform === 'darwin' ? [['note.rtf', 'thumbnail', 'Start the timer at curtain rise.']] : []),
      ['motion.mp4', 'video', 'Play the ribbon animation.'],
      ['live.url', 'local', 'The running project stays interactive.'],
      ['wave.frag', 'shader', 'Strength changes the colour of the render.'],
      ['note.wav', 'audio', 'The slats follow the recorded tone.'],
      ['terminal.log', 'text', 'The build finished successfully.'],
      ['Before and after.picture.json', 'group', 'Starting the rehearsal advances the timer.'],
      ['States.picture.json', 'group', 'The timer responds to the cue sheet.'],
      ['Examples.picture.json', 'group', 'A failed rate request shows its outcome.'],
      ['Sizes and themes.picture.json', 'group', 'Both timer layouts keep the next cue visible.'],
      ['Frames.picture.json', 'group', 'Each surface shows the current cue.'],
    ]) {
      const panel = await show(file, caption);
      await panel.locator('figcaption').getByText(caption, {exact: true}).waitFor();
      await page.waitForFunction((k) => document.querySelector('.picture-panel [data-format]')?.dataset.format === k, kind);
      if (['svg', 'jpeg', 'webp', 'png', 'gif'].includes(kind))
        await page.waitForFunction(() => document.querySelector('.picture-panel img')?.naturalWidth > 0);
      if(kind==='pdf') {
        if (process.platform === 'darwin' && process.argv.includes('--webkit')) {
          await panel.locator('img').evaluate(img => img.decode());
        } else {
          await panel.locator('iframe').waitFor();
          await page.waitForTimeout(900); // The system PDF reader paints after its iframe loads.
        }
      }
      if (kind === 'thumbnail') await panel.locator('img').evaluate(img=>img.decode());
      if (kind === 'local') await page.frameLocator('.picture-panel iframe').getByText('Live project').waitFor();
      if (kind === 'audio') {
        await decideMediaCheck({
          isWebKit,
          canaryOk: canary.ok,
          warnOnceState: mediaWarnState,
          runAppCheck: async () => {
            await page.waitForFunction(() => document.querySelector('.picture-panel audio')?.duration > 0, null, { timeout: mediaTimeout, polling: 100 }).catch(async (error) => {
              const state = await mediaState('audio');
              const audioReqs = requestsFor('note.wav');
              const mimic = isWebKit ? await runCanaryMimicLadder(browser, page, { file: 'note.wav', tag: 'audio', address, appOrigin: server.url, dir, canaryLog }).catch((e) => String(e)) : undefined;
              throw new Error(
                `The panel's audio never loaded metadata: ${JSON.stringify({ audio: state, requests: audioReqs, mimic, console: consoleLog, pageErrors: page.errors })}. ${error.message}`,
              );
            });
            logMediaTiming('note.wav', 'audio', await mediaState('audio'), requestsFor('note.wav'));
            await panel.locator('audio').evaluate((audio) => {
              audio.muted = true;
              return audio.play();
            });
            await panel.locator('[data-style="slats"][data-state="listening"]').waitFor();
            const wave = await panel.locator('.motion-canvas').first().boundingBox();
            const transport = await panel.locator('.media-keys').boundingBox();
            assert.ok(wave && transport && wave.y + wave.height <= transport.y + 1, 'Slats leaves the transport visible');
          },
        });
      }
      if (kind === 'video') {
        await decideMediaCheck({
          isWebKit,
          canaryOk: canary.ok,
          warnOnceState: mediaWarnState,
          runAppCheck: async () => {
            const movie = panel.locator('video');
            // A loaded runner took longer than the page's usual wait to hand WebKit the film's first frames (still loading,
            // no error, twice on GitHub), so WebKit gets a bounded wait of up to 60 s and always logs its timing.
            await page.waitForFunction(() => document.querySelector('.picture-panel video')?.readyState >= 2, null, { timeout: mediaTimeout, polling: 100 }).catch(async (error) => {
              const state = await mediaState('video');
              const filmReqs = requestsFor('motion.mp4');
              const mimic = isWebKit ? await runCanaryMimicLadder(browser, page, { file: 'motion.mp4', tag: 'video', address, appOrigin: server.url, dir, canaryLog }).catch((e) => String(e)) : undefined;
              throw new Error(
                `The panel's video never became playable: ${JSON.stringify({ video: state, requests: filmReqs, mimic, console: consoleLog, pageErrors: page.errors })}. ${error.message}`,
              );
            });
            logMediaTiming('motion.mp4', 'video', await mediaState('video'), requestsFor('motion.mp4'));
            await movie.evaluate(async (el) => {
              el.muted = true;
              await el.play();
            });
            await page.waitForFunction(() => document.querySelector('.picture-panel video')?.currentTime > .12);
            await movie.evaluate(el => el.pause());
          },
        });
      }
      if (kind === 'shader') {
        await panel.getByRole('slider').waitFor();
        await panel.locator('output').getByText(/fps/).waitFor();
      }
      if (kind === 'group') await panel.getByRole('region', { name: file.startsWith('Frames') ? 'Sizes and themes' : file.replace('.picture.json', '') }).waitFor();
      assert.ok(await keyboard(), file + ' kept the terminal keyboard');
      await shot(page, 'picture-' + (kind === 'group' ? file.split('.')[0].toLowerCase().replaceAll(' ', '-') : kind));
      if (kind === 'pdf' && process.platform === 'darwin' && process.argv.includes('--webkit')) {
        await panel.getByRole('button', {name:'Read document'}).click();
        await panel.locator('iframe').waitFor();
        await panel.getByRole('button', {name:'First page'}).click();
        await panel.locator('img').evaluate(img => img.decode());
        await page.evaluate(() => window.pictureKeyboard.focus());
      }
    }
    const sealed = await show('sealed.html', 'Only the part is shown.');
    await sealed.frameLocator('iframe').getByText('Part sample').waitFor();
    assert.equal(await sealed.locator('iframe').getAttribute('sandbox'), '');
    assert.equal(await sealed.frameLocator('iframe').locator('script,link,[src^=http]').count(), 0);
    assert.deepEqual(blocked, []);
    // Row 3.13: a shown picture holds, so no terminal carries a waiting picture.
    assert.equal(await page.locator(`.tab[data-id="${terminal}"][title*="Picture waiting"]`).count(), 0);
    const marked = await show('diagram.svg', 'Conflicting caption names a circle.');
    await marked
      .getByRole('note')
      .getByText(/rectangle/)
      .waitFor();
    const live = process.env.ALIGN52_TEST_OLLAMA;
    if (live) {
      await core.rpc('own_model.set', {address: live, model: process.env.ALIGN52_TEST_MODEL, key: null});
      fs.writeFileSync(path.join(dir, 'tide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="purple"/><text x="20" y="55" fill="white">LOW TIDE</text></svg>');
      const mismatch = await show('tide.svg', 'The sign reads HIGH TIDE.');
      const note = mismatch.getByRole('note');
      await note.waitFor({timeout: 90000});
      const finding = await note.innerText();
      console.log('Local picture mark:', finding);
      assert.match(finding, /low tide/i);
      await shot(page, 'picture-local-mark');
      await core.rpc('own_model.set', {address: address + '/v1', model: 'fixture', key: null});
    }
    const look = await show('key.html', 'The key uses the project colours.', 'look/theme');
    await look.getByText('The key uses the project colours.').waitFor();
    await page.evaluate(() => __ws.command('project-tab'));
    await page.locator('[data-element="purpose"] .board-card').click();
    await page.getByRole('button',{name:'Project details'}).click();
    const strip = page.getByRole('region', { name: 'Look', exact: true });
    await strip.getByText(/1 preview/).waitFor();
    assert.equal(await strip.locator('.look-gallery').count(), 0, 'the strip loads its galleries only when opened');
    await strip.locator('.token-colors i').first().waitFor();
    assert.equal(
      await strip
        .locator('.token-colors i')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(10, 10, 11)',
    );
    // “The project page”: a missing stylesheet can be named from the same Look.
    const themePath = path.join(dir, '.align52/project/look/theme.md');
    const source = fs.readFileSync(themePath, 'utf8');
    fs.writeFileSync(themePath, source.replace('Tokens: ui/src/tokens.css', 'Tokens: absent.css'));
    await page.getByText('Align52 could not read the theme file absent.css.', {exact:false}).waitFor();
    await page.getByRole('button', {name:'Read theme again'}).click();
    assert.ok(!(await strip.innerText()).includes(dir));
    const stripButton = strip.getByRole('button', {name:'Open Look'});
    await stripButton.evaluate(el => el.style.width = '270px');
    assert.equal(await strip.locator('strong').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    }), 1, 'Instrument fits on one line in a narrow Look strip');
    await strip.scrollIntoViewIfNeeded();
    await shot(page, 'look-missing');
    await stripButton.click();
    const themeRow = page.locator('[data-element="look/theme"]');
    const themeButton = themeRow.locator('.plan-line');
    await themeButton.waitFor();
    // Decision 9: Return edits the entry where it stands; no Change key.
    await themeButton.press('Enter');
    await page.getByLabel('Theme file', {exact:true}).fill('ui/src/tokens.css');
    await page.getByRole('button', {name:'Keep',exact:true}).click();
    await page.locator('.theme-groups .token-colors i').first().waitFor();
    assert.match(fs.readFileSync(themePath, 'utf8'), /Tokens: ui\/src\/tokens.css/);
    await page.getByRole('region', {name:'Previews'}).getByText('The key uses the project colours.').waitFor();
    await page.getByRole('region', {name:'Rules'}).getByText(/Keep chrome/).waitFor();
    await page.evaluate(()=>__ws.command('focus'));
    await page.locator('.project-page').evaluate(el=>el.scrollTo(0,0));
    const expandedLook = page.locator('.project-look.expanded');
    for (const name of ['Mood','Rules']) {
      const group = expandedLook.getByRole('region', {name, exact:true});
      assert.equal(await group.getByText(name, {exact:true}).count(), 1);
      assert.ok(!(await group.innerText()).split('\n').some(line => line.trim() === '0'));
    }
    const radii = await expandedLook.locator('.radius-specimens span').evaluateAll(nodes =>
      nodes.map(el => {
        const r = getComputedStyle(el).borderTopLeftRadius;
        return r.endsWith('%') ? parseFloat(r) * 26 / 100 : parseFloat(r);
      }));
    assert.ok(radii.length >= 3, 'the test theme supplies several radii');
    assert.deepEqual(radii, [...radii].sort((a,b) => a-b));
    await shot(page, 'look');
    if (await themeButton.getAttribute('aria-expanded') !== 'true') await themeButton.click();
    await expandedLook.locator('.look-gallery img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
    await page.waitForFunction(() => !document.querySelector('.look-theme-column .changing'));
    await page.locator('.project-page').evaluate(el => el.scrollTo(0,0));
    // Row 7.2: the five word keys are gone from every row.
    assert.equal(await themeRow.locator('.plan-actions button').count(), 0);
    await shot(page, 'look-named-after');
    const output = process.argv.indexOf('--pictures');
    await require('./surface-end.cjs')(page, output < 0 ? null : process.argv[output + 1], 'look',
      page.locator('.project-page:visible button:visible').last());
    await page.evaluate(()=>__ws.command('focus'));
    const previous=page.locator('.picture-panel[data-preview]').first();
    const previewId=await previous.getAttribute('data-preview');
    await page.locator('.tabw').filter({has:page.locator('[data-id="'+previewId+'"]')}).locator('.x').click();
    await previous.waitFor({state:'detached'});
    // A plain shell has no agent to receive strokes, so the Composer supplies one.
    const shell = records.terminals.find(t=>t.project_id===id && !records.sessions.some(s=>s.terminal_id===t.id));
    if (shell) await page.evaluate(t=>__ws.focusSession(t),shell.id);
    else {
      await page.evaluate(()=>__ws.command('new-terminal'));
      await page.waitForFunction(()=>__ws.current()?.id && ![...__ws.records.sessions.values()].some(s=>s.terminal_id===__ws.current().id));
    }
    await page.evaluate(() => {
      __speech.cap.agent = 'unselected-agent';
    });
    await page.locator('.bar').getByRole('button',{name:'Draw',exact:true}).click();
    await page.getByRole('button',{name:'Part',exact:true}).click();
    await page.getByRole('menuitemradio',{name:'Core',exact:true}).click();
    const pad = page.getByLabel('Drawing canvas'),
      box = await pad.boundingBox();
    const stroke = async (color,points) => {
      await page.getByRole('button',{name:'Draw in '+color,exact:true}).click();
      const coords=await pad.evaluate((el,points)=>points.map(([x,y])=>{
        const p=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return [p.x,p.y];}),points);
      await page.mouse.move(...coords[0]);await page.mouse.down();
      for(const p of coords.slice(1)) await page.mouse.move(...p,{steps:3});
      await page.mouse.up();
    };
    const coordinates = (x,y) => pad.evaluate((el,[x,y]) => {
      const p = new DOMPoint(x,y).matrixTransform(el.getScreenCTM()); return [p.x,p.y];
    },[x,y]);
    const label = async (text,x,y) => {
      await page.mouse.dblclick(...await coordinates(x,y));
      await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Drawing label');
      await page.keyboard.type(text); await page.keyboard.press('Enter');
    };
    await stroke('violet',[[321,41],[405,98],[322,151],[239,97],[321,41]]);
    await stroke('violet',[[307,85],[313,77],[330,76],[336,84],[332,94],[321,101],[321,111]]);
    await stroke('violet',[[320,121],[321,122]]);
    await stroke('green',[[267,126],[227,161],[181,199],[138,233],[144,213],[138,233],[161,230]]);
    await label('All clear',107,166);
    await stroke('green',[[83,251],[205,249],[208,307],[81,310],[83,251]]);
    await stroke('green',[[115,277],[135,293],[174,261]]);
    await stroke('pink',[[375,124],[409,153],[451,186],[501,231],[479,226],[501,231],[497,210]]);
    await label('Has marks',464,165);
    await stroke('pink',[[438,250],[562,252],[560,307],[436,305],[438,250]]);
    await stroke('pink',[[533,288],[532,272],[479,270],[493,260],[479,270],[492,281]]);
    // “The drawing bar”: Text (T), then a press where the words go.
    await page.locator('.scratch-bar [data-pen=text]').click();
    await page.mouse.click(...await coordinates(260,200));
    await page.getByLabel('Drawing label').fill('Temporary');
    await page.getByLabel('Drawing label').press('Enter');
    const tempLabel=pad.locator('text').filter({hasText:'Temporary'});
    const center=await tempLabel.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [r.x+r.width/2, r.y+r.height/2];
    });
    await page.mouse.move(...center); await page.mouse.down();
    await page.mouse.move(center[0]+40,center[1]+20,{steps:4}); await page.mouse.up();
    await page.waitForFunction(()=>Number(document.querySelector('text[data-label="2"]')?.getAttribute('x'))>275);
    // The selected label goes with ⌫.
    await pad.focus();
    await page.keyboard.press('Backspace');
    assert.equal(await tempLabel.count(),0);
    await page.getByLabel('Name the green colour').fill('Ready to build');
    await page.getByLabel('Name the pink colour').fill('Needs another drawing');
    await page.getByLabel('What the sketch shows').fill('A review branches to build or draw again.');
    await page.waitForFunction(()=>document.querySelector('.scratch-ink path'));
    const diskPad = path.join(dir,'.align52/project/scratch/pad.json');
    for(let i=0;i<100 && (!fs.existsSync(diskPad) || JSON.parse(fs.readFileSync(diskPad)).caption !== 'A review branches to build or draw again.');i++) await delay(50);
    const ink = JSON.parse(fs.readFileSync(diskPad));
    assert.equal(ink.part,'part/core');
    assert.ok(ink.strokes[0].points.length>1);
    assert.equal(await page.locator('.side [data-id=draw]').count(),0);
    const drawPane = await pad.locator('xpath=ancestor::section[@data-pane]').getAttribute('data-pane');
    await shot(page, 'draw');
    await shot(page, 'draw-tree-after');
    assert.deepEqual(ink.labels.map(l => l.text), ['All clear','Has marks']);
    // Closing and returning is a disk round trip. The unfinished scratch has
    // no proposal and the terminal stays usable with the pad open beside it.
    await page.locator('.tabw.on').getByRole('button',{name:'Close Draw',exact:true}).click();
    // The closing renderer sent its penultimate write before it disappeared.
    // The reopened pad must also recover the edit made while that write ran.
    await page.evaluate(({id,ink}) => {
      const writing = JSON.stringify([ink.drawing,ink.part,ink.caption,ink.names,ink.colors,ink.strokes.map(s=>[s.color,s.points]),ink.labels.map(l=>[l.color,l.x,l.y,l.text])]);
      const draft = {...ink,caption:'Recovered caption',version:ink.version-1};
      localStorage.setItem('align52.unsaved-pad.'+id,JSON.stringify({draft,writing}));
    },{id,ink});
    if(shell) await page.evaluate(t=>__ws.focusSession(t),shell.id);
    await page.locator('.bar [aria-label="Draw"]').click();
    await page.getByRole('button',{name:'Ask for a draw-back'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('[aria-label="What the sketch shows"]')?.value==='Recovered caption');
    await page.getByLabel('What the sketch shows').fill(ink.caption);
    const drawTab=page.locator('.tab[data-id=draw]');
    await page.setViewportSize({width:560,height:760});
    await page.waitForFunction(()=>__ws.ui.narrow && document.querySelector('.tab[data-id=draw]')?.closest('.tabs')?.querySelectorAll('.tab').length>1);
    await page.setViewportSize({width:1200,height:760});
    await page.waitForFunction(()=>!__ws.ui.narrow && document.querySelector('.tab[data-id=draw]')?.closest('.tabs')?.querySelectorAll('.tab').length===1);
    await page.evaluate(()=>{__ws.menu.dry=true});
    await drawTab.click({button:'right'});
    await page.evaluate(()=>__ws.choose('Open Draw in new window'));
    await page.waitForFunction(id=>__fake.windows.some(w=>w.do==='pop' && w.tab==='draw' && w.project===id),id);
    await page.evaluate(id=>__fake.emit({do:'windows',out:['draw-'+id]}),id);
    await drawTab.waitFor({state:'detached'});
    const termCaret=page.locator('.xterm-helper-textarea:visible').first();
    await termCaret.focus();
    const detached=await open(browser,{label:'workspace',records,url:server.url,projectFixture:fixture,inContext:page.context(),query:'?project='+id+'&tab=draw'});
    await detached.getByLabel('What the sketch shows').waitFor();
    assert.equal(await detached.getByLabel('What the sketch shows').inputValue(),ink.caption);
    assert.equal(await detached.locator('.side,.xterm,.sheet').count(),0);
    // Fold back immediately after an edit. A native close may race the deferred write.
    await detached.getByLabel('Name the green colour').fill('Build path');
    await detached.evaluate(()=>__ws.command('close-tab'));
    await detached.waitForFunction(()=>__fake.windows.some(w=>w.do==='close'));
    await detached.close();
    await page.evaluate(id=>__fake.emit({do:'windows',out:[],back:'draw-'+id}),id);
    await page.waitForFunction(()=>document.querySelector('[aria-label="Name the green colour"]')?.value==='Build path');
    assert.ok(await termCaret.evaluate(el=>document.activeElement===el),'return kept the terminal keyboard');
    // A one-task Composer choice keeps the drawing role intact.
    await page.evaluate(()=>{__speech.cap.agent='codex';});
    const requestedPane = await pad.locator('xpath=ancestor::section[@data-pane]').getAttribute('data-pane');
    assert.ok(drawPane && requestedPane);
    await page.getByRole('button', { name: 'Ask for a draw-back' }).click();
    await page.waitForFunction(() => __fake.sent?.text.includes('align52-points'));
    const sent=await page.evaluate(()=>__fake.sent);
    assert.equal(sent.session_id,undefined,JSON.stringify(sent));
    assert.equal(sent.agent,'fixture');
    const prompt=sent.text;
    assert.match(prompt, /first numbered point ask what the violet colour stands for/);
    const schema = /<metadata id="align52-points">(\[.*?\])<\/metadata>/.exec(prompt);
    const example = JSON.parse(schema[1])[0];
    assert.equal(example.kind, 'Misread');
    assert.match(example.question, /violet colour stand for/);
    assert.match(prompt, /new file in the root of your working copy/);
    assert.match(prompt, /align52 project show <your-new-file.svg>/);
    const sketch = /scratch at (\S+) on/.exec(prompt)[1];
    assert.match(fs.readFileSync(path.join(dir, sketch), 'utf8'), /Unnamed violet colour/);
    assert.equal(prompt.split('\n')[0], 'Draw back the sketch');
    const svg = fs.readFileSync(path.join(dir, sketch), 'utf8');
    const echo = svg.replace('<svg ', '<svg data-kind="Decision tree" data-view="Flow" ');
    await assert.rejects(checkTreeDrawing(browser, svg, echo), /echoes an input path/);
    if (process.argv.includes('--ollama-tree')) {
      const endpoint = (process.env.ALIGN52_TEST_OLLAMA || 'http://127.0.0.1:11434/v1').replace(/\/$/,'');
      const response = await fetch(endpoint+'/chat/completions', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({model:'qwen3-coder:30b',temperature:0,stream:false,messages:[
          {role:'system',content:'Your transport here is HTTP. The scratch file is supplied inline. Return your clean SVG directly in the answer in place of posting the file.'},
          {role:'user',content:prompt+'\n'+svg}]}),
      });
      assert.ok(response.ok, 'Ollama returned HTTP ' + response.status);
      const content = (await response.json()).choices[0].message.content;
      console.log('Ollama qwen3-coder:30b returned:\n' + content);
      const answer = content.match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
      assert.ok(answer, 'The local model returned an SVG');
      await checkTreeDrawing(browser, svg, answer);
      const dest = process.argv.indexOf('--pictures');
      if (dest >= 0) {
        const folder = process.argv[dest+1];
        fs.mkdirSync(folder,{recursive:true});
        fs.writeFileSync(path.join(folder,'ollama-tree.svg'),answer);
        const display = await browser.newPage({viewport:{width:1200,height:760},deviceScaleFactor:1});
        await display.setContent('<style>body{margin:0;background:#17181b;display:grid;place-items:center;height:100vh}img{width:94vw;height:92vh;object-fit:contain}</style><img alt="Returned drawing">');
        await display.locator('img').evaluate(async (img, svg) => {img.src='data:image/svg+xml;base64,'+svg;await img.decode();},Buffer.from(answer).toString('base64'));
        await display.screenshot({path:path.join(folder,'draw-tree-ollama-after.png')});
        await display.close();
      }
    }
    // A new worker comes to the front. Return to the pad to inspect its posted answer.
    await drawTab.click();
    const panel = page
      .locator('.picture-panel figure.rendered')
      .filter({ has: page.locator('figcaption', { hasText: 'Clear reviews go to Build. Marked reviews return to Draw.' }) })
      .first();
    await panel.waitFor({timeout:30000});
    assert.equal(await panel.locator('xpath=ancestor::section[@data-pane]').getAttribute('data-pane'),requestedPane);
    assert.ok(core.calls.some((c) => c.name === 'thought.capture' && c.args.agent === 'fixture' && c.args.text === prompt));
    await panel.locator('.picture-image img').waitFor();
    await page.locator('.side .srow').getByText('Draw back the sketch', {exact:true}).waitFor();
    await page.locator('.tab').getByText('Draw back the sketch', {exact:true}).waitFor();
    const clean = fs.readFileSync(path.join(dir, await panel.getAttribute('data-picture')), 'utf8');
    await checkTreeDrawing(browser, svg, clean);
    const swapped = clean.replace('>All clear<', '>temporary<').replace('>Has marks<', '>All clear<').replace('>temporary<', '>Has marks<');
    await assert.rejects(checkTreeDrawing(browser, svg, swapped), /Each condition/);
    const disconnected = clean.replace(/<path stroke="#f08db4"[^>]+\/>/, '');
    await assert.rejects(checkTreeDrawing(browser, svg, disconnected), /Each condition/);
    const bounds = await panel.locator('.picture-image img').boundingBox();
    assert.ok(bounds.width > 160 && bounds.height > 60, 'the viewBox-only drawing has room beside the terminal');
    await page.locator('.scratch-head').getByRole('button', {name:'New sketch'}).waitFor();
    await panel.getByText('Decision tree',{exact:true}).waitFor();
    assert.equal(await panel.locator('.picture-pin').count(),2);
    await shot(page, 'picture-points');
    await shot(page, 'draw-tree-back-after');
    await panel.getByRole('button', { name: 'Review', exact: true }).click();
    const firstPoint = panel.locator('[data-point="0"]');
    await firstPoint.locator('output').getByText('Review', {exact:true}).waitFor();
    await firstPoint.getByRole('button', {name:'Change answer'}).click();
    await firstPoint.getByRole('button', {name:'Decision', exact:true}).click();
    await firstPoint.locator('output').getByText('Decision', {exact:true}).waitFor();
    await firstPoint.getByRole('button', {name:'Change answer'}).click();
    await firstPoint.getByRole('button', {name:'Review', exact:true}).click();
    await firstPoint.locator('output').getByText('Review', {exact:true}).waitFor();
    await panel.getByLabel('Where do marked reviews return?').fill('Draw again');
    await panel.getByRole('button', { name: 'Settle point' }).click();
    await page.locator('.scratch-head').getByRole('button', { name: 'Your scratch' }).click();
    await page.locator('.sketch-caption').getByText('A review branches to build or draw again.').waitFor();
    await page.locator('.scratch-head').getByRole('button', { name: 'Drawn back' }).click();
    // Rows 1.7 and 2.19: the draw-back holds on its part; the person may move it to another view, and nothing waits
    // for the numbered points or an agreement.
    assert.equal(await panel.getByRole('button', {name:/^Agree/}).count(), 0);
    await panel.getByRole('button', {name:'Drawing view'}).click();
    await page.getByRole('menuitemradio',{name:'States',exact:true}).click();
    // The settled point keeps its field until the service has answered the settling.
    for (let tries = 0; await panel.locator('[data-point] input').count(); tries++) {
      assert.ok(tries < 180, 'The settled points keep no answer field');
      await delay(50);
    }
    assert.equal(await panel.getByRole('button', {name:'Change answer'}).count(), 2);
    await shot(page, 'picture-agreed');
    const agreed = await panel.getAttribute('data-picture');
    await page.evaluate(() => __ws.command('project-tab'));
    const backToBoard = page.locator('.path-heading .path-up').first();
    if (await backToBoard.isVisible()) await backToBoard.click();
    await page.locator('[data-part="part/core"]').dblclick();
    await require('./part-list.cjs')(page);
    const drawBackImg = page.locator('.part-entries-shell .part-section[aria-label="Mockups"] [data-element$="draw-back.svg"] img');
    await drawBackImg.waitFor();
    assert.match(fs.readFileSync(path.join(dir,'.align52/project/parts.md'),'utf8'),/States picture: .*draw-back.svg/);
    assert.match(await drawBackImg.getAttribute('alt'), /./);
    assert.equal(await page.getByRole('region',{name:'Steps',exact:true}).locator('[data-picture$="draw-back.svg"]').count(),0);
    assert.equal(await page.locator('.part-heading .agreed-mark').count(), 0);
    await page.locator('.tabw.on').getByRole('button',{name:'Close Draw',exact:true}).click();
    await page.evaluate((t) => __ws.focusSession(t), terminal);
    await show('bad-points.svg', 'The drawing has an unreadable question.');
    const invalid = page.locator('.picture-panel figure').filter({hasText:'The drawing has an unreadable question.'}).first();
    await invalid.locator('img').waitFor();
    await invalid.getByRole('alert').getByText('The drawing’s numbered points could not be read.').waitFor();
    assert.equal(await invalid.getByRole('button',{name:'Agree on this picture'}).count(), 0);
    await show('terminal.log', 'The first terminal posts again.');
    await page.locator('.picture-panel figcaption').getByText('The first terminal posts again.').waitFor();
    await page.setViewportSize({ width: 570, height: 740 });
    await page.waitForFunction(() => __ws.ui.narrow);
    await page.locator('.xterm-helper-textarea:visible').first().focus();
    await show('key.html', 'A new picture in a narrow window.');
    await page.waitForFunction(
      () => document.querySelectorAll('.pane .picture-panel').length === 0 && document.activeElement?.closest('.xterm'),
    );
    const pane = page.locator('.pane').filter({ has: page.locator(`.tab[data-id="${terminal}"]`) });
    await pane.getByRole('tab', { name: 'key.html' }).click();
    await page.getByText('A new picture in a narrow window.').first().waitFor();
    const latest = page.locator('.picture-panel').filter({ hasText: 'A new picture in a narrow window.' });
    // Every post held at once: nothing waits for the person in the panel or on the terminal.
    assert.equal(await latest.getByRole('button', { name: /^Agree/ }).count(), 0);
    const panelId = await latest.getAttribute('data-preview');
    assert.deepEqual((await rpc('picture.review', { id: panelId })).waiting ?? [], []);
    assert.equal(await page.locator(`.tab[data-id="${terminal}"][title*="Picture waiting"]`).count(), 0);
    assert.deepEqual(blocked, []);
    assert.equal(checked.filter((request) => request.includes('Conflicting caption names a circle.')).length, 1);
    // A live terminal for the configured drawer receives its readback.
    // The host fixture displays this session; inspect the actual device request.
    await page.setViewportSize({width:1200,height:760});
    const drawer=records.sessions.find(s=>s.terminal_id===terminal).agent;
    await page.evaluate(value=>__fake.push({t:'change',rev:8500,sets:[{c:'prefs',put:[{id:'agent_roles',rev:8500,value}]}]}),
      {...roles,draw:drawer,challenge:drawer==='codex'?'claude':'codex'});
    await page.evaluate(t=>{__ws.focusSession(t);__speech.cap.agent='fixture';},terminal);
    await page.locator('.bar [aria-label="Draw"]').click();
    await page.getByRole('button',{name:'New sketch'}).click();
    for (const [x, word] of [[45,'Sketch'],[256,'Review'],[465,'Build']]) {
      await stroke('blue',[[x,148],[x+128,146],[x+130,211],[x,214],[x,148]]);
      await label(word,x+25,187);
      if(x<400) await stroke('green',[[x+142,179],[x+194,178],[x+184,170],[x+194,178],[x+184,187]]);
    }
    await page.getByLabel('Name the blue colour').fill('Steps');
    await page.getByLabel('Name the green colour').fill('Next step');
    await page.getByLabel('What the sketch shows').fill('The sketch moves through review to build.');
    await page.getByRole('tab',{name:'Draw',exact:true}).click();
    await page.evaluate(()=>__ws.command('focus'));
    await shot(page,'draw-flow-after');
    await page.evaluate(()=>__ws.command('focus'));
    await page.getByRole('button',{name:'Ask for a draw-back'}).click();
    await page.waitForFunction(()=>__fake.sent?.text.includes('through review'));
    const follow=core.calls.filter(c=>c.name==='thought.capture').at(-1).args;
    assert.equal(follow.session_id,records.sessions.find(s=>s.terminal_id===terminal).id);
    assert.equal(follow.agent,undefined);
    assert.match(follow.text,/write it first with align52 project part/);
    console.log(
      'Pictures passed: real CLI posts, keyboard, formats, sealed HTML, Look, helper mark, scratch, numbered decisions, drawing view, agreed mark, external edit and narrow tab.',
    );
  } catch (e) {
    if (page) console.error((await page.locator('body').innerText()).slice(-3000), page.errors.slice(-4));
    throw e;
  } finally {
    await browser?.close();
    await core.close();
    await server.close();
    local.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
// Run the native file transport as well. WKWebView needs ranged media replies
// and an unsandboxed, bytes-checked PDF. Quick Look is supplied by macOS.
async function native() {
  const { launch } = require('./app-driver.cjs');
  const app = await launch({ exe: path.join(root, 'host/target/debug/align52-app'), fixture: true });
  const ask = (expr) => app.ask('workspace', expr);
  const until = async (expr) => assert.ok(await app.until('workspace', expr, 'true', 15), expr);
  try {
    fs.cpSync(path.join(root, 'core/tests/fixtures/project-plan'), path.join(app.project, '.align52/project'), { recursive: true });
    assets(app.project, 'http://127.0.0.1:1');
    fs.writeFileSync(path.join(app.project, 'note.rtf'), String.raw`{\rtf1\ansi Project drawing}`);
    // A complete, one-page PDF with an ordinary cross-reference table.
    let pdf = '%PDF-1.4\n';
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 240] /Resources << >> >>',
    ];
    const offsets = objects.map((obj, i) => {
      const pos = pdf.length;
      pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
      return pos;
    });
    const xref = pdf.length;
    pdf +=
      'xref\n0 4\n0000000000 65535 f \n' +
      offsets.map((pos) => String(pos).padStart(10, '0') + ' 00000 n \n').join('') +
      'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n' +
      xref +
      '\n%%EOF\n';
    fs.writeFileSync(path.join(app.project, 'invoice.pdf'), pdf);
    await ask("(__ws.command('open-workspace'), true)");
    await until("!!document.querySelector('.tab[data-id=project]')");
    await ask("(__ws.command('new-terminal'), true)");
    await until('!![...__ws.engines.values()][0]?.attached');
    await ask("(document.querySelector('.xterm-helper-textarea').focus(), true)");
    for (const [file, check] of [
      ['diagram.svg', "document.querySelector('.picture-panel img')?.naturalWidth > 0"],
      [
        'sealed.html',
        "document.querySelector('.picture-panel iframe')?.getAttribute('sandbox') === '' && document.querySelector('.picture-panel iframe').contentDocument === null",
      ],
      ['motion.mp4', "document.querySelector('.picture-panel video')?.duration > 0"],
      [
        'note.wav',
        "document.querySelector('.picture-panel audio')?.duration > 0 && !!document.querySelector('.picture-audio [data-style=slats]')",
      ],
      ['invoice.pdf', "!!document.querySelector('.picture-panel [data-format=pdf] :is(img,iframe)[src*=\"?pdf&v=\"]')"],
      ['note.rtf', "document.querySelector('.picture-panel [data-format=thumbnail] img')?.naturalWidth > 0"],
    ]) {
      const command = 'align52 project show ' + file + ' --at part/core --says "Native ' + file + '"';
      await ask('(__ws.type(' + JSON.stringify(command) + '),true)');
      assert.ok(
        await app.until(
          'workspace',
          `document.querySelector('.picture-panel figcaption')?.textContent === 'Native ${file}' && (${check})`,
          'true',
          18,
        ),
        file +
          ' ' +
          (await ask(
            "JSON.stringify({panel:document.querySelector('.picture-panel')?.innerText, terminal:__ws.text().slice(-350),media:document.querySelector('.picture-panel video,.picture-panel audio')?.error?.message})",
          )),
      );
      await until("!!document.activeElement.closest('.xterm')");
    }
    const saved = path.join(app.tmp, 'data', 'package-pictures', 'build-time', 'note.wav');
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    fs.copyFileSync(path.join(app.project, 'note.wav'), saved);
    const base = await ask("((await __ws.call('host.frame', {})).base)");
    const media = base + saved.split(path.sep).map(encodeURIComponent).join('/') + '?media';
    await ask('(window.savedPackageAudio = new Audio(' + JSON.stringify(media) + '), true)');
    await until('window.savedPackageAudio.duration > 0');
    if (process.argv.includes('--workspace-only')) {
      console.log('Native Workspace pictures passed: SVG, sealed HTML, video, audio, PDF, Quick Look and terminal focus.');
      return;
    }
    await ask("(document.querySelector('.bar [aria-label=Draw]').click(), true)");
    await until("!!document.querySelector('.scratch-pad input[aria-label]')");
    await ask(`(() => { const f=document.querySelector('.scratch-pad input[aria-label="What the sketch shows"]'); f.value='The blue area opens the project.'; f.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await until(
      "document.querySelector('.scratch-pad input[aria-label]')?.value === 'The blue area opens the project.' || [...document.querySelectorAll('.scratch-pad input')].some(f=>f.value==='The blue area opens the project.')",
    );
    console.log(
      'Native pictures passed: SVG, isolated HTML, decoded MP4 and WAV, Slats, PDF, Quick Look, saved package audio, terminal focus and the Draw key and its caption.',
    );
  } finally {
    await app.quit();
  }
}
module.exports = { parseRange, serveMedia, MEDIA_SKIP_MESSAGE, formatCanaryLine, decideMediaCheck, buildMimicSteps };
if (require.main === module) {
  (process.argv.includes('--native') ? native() : main()).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
