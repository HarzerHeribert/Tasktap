/* Align52 landing page: the hero's scroll passage, the copy keys, the staged scenes, statistics, the mark's morph, the footer ident.
   engine.js (A52Engine) is loaded before this file. Nothing here makes a request. */
(function () {
  'use strict';
  // The one place that names the strand colours: 'verdant' (green and violet), 'violet', 'tide', 'ember' or 'ivory'.
  var PALETTE = 'verdant';
  // When the dither enters, in fractions of the hero's scroll: first dots, half strength, full strength.
  var DITHER = [0.48, 0.62, 0.74];

  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)'), q = new URLSearchParams(location.search);
  var sm = function (a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  var colours = ['rgb(0,209,142)', 'rgb(15,108,239)', 'rgb(108,15,255)'];   // front, fold, rear; replaced by the engine's palette below

  /* ---------- install lines and copy keys ---------- */
  if (root.classList.contains('windows')) $('line').textContent = $('line-win').textContent;
  var said = $('said'), resetTimer = 0;
  each(document.querySelectorAll('.copy'), function (key) {
    var line = $(key.getAttribute('data-copy')), label = key.querySelector('span');
    key.hidden = false;
    key.addEventListener('click', function () {
      var text = line.textContent, done = function (word) { label.textContent = word; said.textContent = word + ': ' + text; clearTimeout(resetTimer); resetTimer = setTimeout(function () { label.textContent = 'Copy'; said.textContent = ''; }, 2400); };
      var select = function () { var r = document.createRange(); r.selectNodeContents(line); var s = getSelection(); s.removeAllRanges(); s.addRange(r); done('Selected'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done('Copied'); }, select); else select();
    });
  });

  /* ---------- dither masks: four densities of one Bayer tile, in whole device pixels; scenes resolve through them ---------- */
  (function () { var cell = Math.max(2, Math.round(2 * DPR)), size = cell * 4, c = document.createElement('canvas'); c.width = c.height = size; var x = c.getContext('2d');
    for (var L = 1; L <= 4; L++) { x.clearRect(0, 0, size, size); x.fillStyle = '#fff'; for (var i = 0; i < 16; i++) if (BAYER[i] < L * 3.2) x.fillRect((i % 4) * cell, (i >> 2) * cell, cell, cell); root.style.setProperty('--d' + L, 'url(' + c.toDataURL() + ')'); }
    root.style.setProperty('--dsz', (size / DPR) + 'px'); })();

  /* ---------- the top bar turns solid after the hero ---------- */
  var top = $('top'), sec = $('passage'), stage = $('stage'), hero = $('hero'), cue = $('cue'), canvas = $('gl');
  var scenes = document.querySelectorAll('.scene'), ticking = false;
  each(document.querySelectorAll('.px'), function (e) { e.style.setProperty('--depth', e.getAttribute('data-depth') || 0); });
  function onScroll() { ticking = false; top.classList.toggle('solid', sec.getBoundingClientRect().bottom < 90);
    // slight parallax: every scene knows how far its middle is from the window's middle
    if (!reduce.matches && innerWidth > 860) { var vh = innerHeight; each(scenes, function (s) { var r = s.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) return; s.style.setProperty('--par', Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh)).toFixed(3)); }); } }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll); onScroll();
  // a scene plays once, when it has come into view
  if ('IntersectionObserver' in window) { var seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); seen.unobserve(e.target); if (e.target.classList.contains('s-stats')) playStats(); } }); }, { threshold: 0.28 }); each(scenes, function (s) { seen.observe(s); }); }
  else each(scenes, function (s) { s.classList.add('on'); });

  /* ---------- dither horizons between stops ---------- */
  function drawBand(c) {
    var r = c.getBoundingClientRect(), w = Math.round(r.width * DPR), h = Math.round(r.height * DPR); if (w < 8 || h < 8) return; c.width = w; c.height = h;
    var x = c.getContext('2d'), seed = (+c.getAttribute('data-band')) * 977 + 13, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    var g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, colours[0]); g.addColorStop(0.5, colours[1]); g.addColorStop(1, colours[2]); x.strokeStyle = g;
    var n = Math.round(w / DPR / 20), flip = c.getAttribute('data-band') === '2' ? -1 : 1, bow = h * 0.34 * flip;
    for (var i = 0; i < n; i++) { var off = (rnd() - 0.5) * h * 0.42, k = rnd(); x.globalAlpha = 0.16 + 0.5 * k * k; x.lineWidth = DPR * (0.7 + 1.1 * rnd());
      x.beginPath(); x.moveTo(-w * 0.03, h * 0.5 + off + bow * 0.5); x.bezierCurveTo(w * 0.3, h * 0.5 + off * 0.5 - bow * (0.5 + 0.6 * k), w * 0.66, h * 0.5 + off * 0.8 + bow * (0.4 + 0.5 * rnd()), w * 1.03, h * 0.5 + off * 1.1 - bow * 0.4); x.stroke(); }
    var img = x.getImageData(0, 0, w, h), d = img.data;
    for (var py = 0; py < h; py++) { var fade = Math.min(1, py / (h * 0.3), (h - py) / (h * 0.3)); fade = fade * fade * (3 - 2 * fade);
      for (var px = 0; px < w; px++) { var o = (py * w + px) * 4, v = Math.max(d[o], d[o + 1], d[o + 2]) / 255;
        if (v * fade * 1.25 > (BAYER[(px & 3) + (py & 3) * 4] + 0.5) / 16 + 0.06) { var s = 0.92 / v; d[o] = Math.min(255, d[o] * s); d[o + 1] = Math.min(255, d[o + 1] * s); d[o + 2] = Math.min(255, d[o + 2] * s); d[o + 3] = 215; } else d[o + 3] = 0; } }
    x.globalCompositeOperation = 'source-over'; x.putImageData(img, 0, 0);
  }
  var bands = document.querySelectorAll('.band');

  /* ---------- statistics: each agent's tokens per day as a bundle of strands over a dithered field; the figures belong to the example project ---------- */
  var STATS = [[210, 340, 180, 420, 300, 150, 242], [90, 160, 120, 200, 140, 96, 120], [40, 22, 60, 48, 70, 30, 48]];   // thousands of tokens, Monday to Sunday
  var statC = $('statfx'), statPic = null, statT0 = 0, statDone = false;
  function buildStats() {
    var r = statC.getBoundingClientRect(), w = Math.round(r.width * DPR), h = Math.round(r.height * DPR); if (w < 8 || h < 8) return; statC.width = w; statC.height = h;
    var wide = innerWidth > 860, x0 = wide ? w * 0.31 : w * 0.02, x1 = w * 0.985, yb = h * (wide ? 0.9 : 0.94), yt = h * (wide ? 0.2 : 0.06), max = 460;
    var pic = document.createElement('canvas'); pic.width = w; pic.height = h; var x = pic.getContext('2d'), seed = 52, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var X = function (i) { return x0 + (x1 - x0) * i / 6; }, Y = function (v) { return yb - (yb - yt) * v / max; };
    // a smooth curve through the seven days, sampled per device pixel
    var curve = STATS.map(function (s) { var ys = new Float32Array(w); for (var px = 0; px < w; px++) { var t = Math.min(5.999, Math.max(0, (px - x0) / (x1 - x0) * 6)), i = Math.floor(t), f = t - i, p0 = s[Math.max(0, i - 1)], p1 = s[i], p2 = s[i + 1], p3 = s[Math.min(6, i + 2)];
        ys[px] = Y(0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f)); } return ys; });
    var img = x.createImageData(w, h), d = img.data, rgb = colours.map(function (c) { return c.match(/\d+/g).map(Number); });
    for (var s = 2; s >= 0; s--) for (var px = Math.floor(x0); px < Math.ceil(x1); px++) { var yc = curve[s][px]; for (var py = Math.ceil(yc); py < yb; py++) { var k = 1 - (py - yc) / (yb - yc);
        if (k * k * 0.62 > (BAYER[(px & 3) + (py & 3) * 4] + 0.5) / 16) { var o = (py * w + px) * 4; d[o] = rgb[s][0]; d[o + 1] = rgb[s][1]; d[o + 2] = rgb[s][2]; d[o + 3] = 190; } } }
    x.putImageData(img, 0, 0); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
    for (s = 0; s < 3; s++) for (var n = 0; n < 16; n++) { var off = (rnd() - 0.5) * 16 * DPR * (0.4 + rnd()), ph = rnd() * 6.28, amp = 3 * DPR * rnd(); x.strokeStyle = colours[s]; x.globalAlpha = n === 0 ? 0.95 : 0.1 + 0.3 * rnd(); x.lineWidth = DPR * (n === 0 ? 1.6 : 0.6 + rnd());
        x.beginPath(); for (px = Math.floor(x0); px < Math.ceil(x1); px += 2) { var yy = curve[s][px] + (n === 0 ? 0 : off + Math.sin(px / (60 * DPR) + ph) * amp); if (px === Math.floor(x0)) x.moveTo(px, yy); else x.lineTo(px, yy); } x.stroke(); }
    statPic = pic; drawStats(statDone || reduce.matches ? 1 : 0);
  }
  function drawStats(t) { if (!statPic) return; var x = statC.getContext('2d'), w = statC.width, h = statC.height; x.clearRect(0, 0, w, h); var cw = Math.round(w * t); if (cw > 0) x.drawImage(statPic, 0, 0, cw, h, 0, 0, cw, h);
    each(document.querySelectorAll('.stat-legend b'), function (b) { b.textContent = Math.round((+b.getAttribute('data-count')) * t).toLocaleString('en-US'); }); }
  function playStats() { if (reduce.matches) { statDone = true; drawStats(1); return; } statT0 = performance.now(); (function step(now) { var t = Math.min(1, (now - statT0) / 1900), e = 1 - Math.pow(1 - t, 3); drawStats(e); if (t < 1) requestAnimationFrame(step); else statDone = true; })(statT0); }

  /* ---------- the hero ---------- */
  var eng = window.A52Engine ? window.A52Engine(canvas, { rest: true }) : null;
  if (eng) { eng.setPalette(q.get('pal') || PALETTE, true); var pc = eng.palettes().filter(function (p) { return p.name === eng.palette; })[0]; if (pc) colours = pc.css; }
  colours.forEach(function (c, i) { root.style.setProperty('--c' + i, c); });
  function redraw() { each(bands, drawBand); buildStats(); }
  redraw(); var redrawTimer = 0; addEventListener('resize', function () { clearTimeout(redrawTimer); redrawTimer = setTimeout(redraw, 180); });

  /* ---------- the footer wordmark arrives with the ident: every glyph face by face, strands thickening into the face ---------- */
  (function () {
    var box = $('ident'), wm = box && box.querySelector('svg'); if (!wm || reduce.matches) return;
    var gls = wm.querySelectorAll('.gl'), sts = wm.querySelectorAll('.st'), items = [], K = 9, DF = 620, TONE = ['rgb(241,237,230)', 'rgb(201,201,204)', 'rgb(168,170,176)'], raf = 0, armed = true;
    var rgb = function (c) { return c.match(/\d+/g).map(Number); }, mix = function (a, b, t) { var A = rgb(a), B = rgb(b); return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); }).join(',') + ')'; };
    each(gls, function (gl, li) { var mine = Array.prototype.filter.call(sts, function (s) { return s.getAttribute('data-g') === gl.getAttribute('data-g'); });
      each(gl.querySelectorAll('.fc'), function (fc, i) { var st = mine[i]; if (!st) return; var tone = +fc.getAttribute('data-tone'), mask = document.getElementById(st.getAttribute('mask').slice(5, -1));
        items.push({ fc: fc, st: st, rect: st.firstElementChild, cuts: Array.prototype.map.call(mask.querySelectorAll('.cut'), function (c) { return { el: c, k: +c.getAttribute('data-k') }; }), tone: tone, t0: li * 150 + (tone ? 90 + tone * 45 : 0) }); }); });
    function paint(ms) { items.forEach(function (it) { var u = (ms - it.t0) / DF;
        if (u <= 0) { it.fc.style.opacity = 0; it.st.style.display = 'none'; }
        else if (u < 1) { var e = u * u * (3 - 2 * u), th = 0.9 + (K - 0.1) * Math.pow(e, 1.25); it.st.style.display = 'inline'; it.st.style.opacity = sm(0, 0.16, u) * (1 - sm(0.84, 1, u)); it.rect.setAttribute('fill', mix(colours[it.tone], TONE[it.tone], sm(0.3, 0.92, u)));
          it.cuts.forEach(function (c) { c.el.setAttribute('stroke-width', Math.max(0, 2 * (c.k * K - th)).toFixed(2)); }); it.fc.style.opacity = sm(0.76, 1, u); }
        else { it.fc.style.opacity = 1; it.st.style.display = 'none'; } });
      var a = sm(0, 700, ms); gls[0].style.transform = 'translateY(' + ((1 - a) * -26) + 'px)'; }   // the A lands
    function play() { if (raf) return; box.classList.remove('pre'); var t0 = performance.now(); (function step(now) { var ms = now - t0; paint(ms); if (ms < 2300) raf = requestAnimationFrame(step); else { raf = 0; paint(1e6); } })(t0); }
    box.classList.add('pre');
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { var e = es[0]; if (e.intersectionRatio >= 0.5 && armed) { armed = false; play(); } else if (e.intersectionRatio === 0) armed = true; }, { threshold: [0, 0.5] }).observe(box); else play();
    box.addEventListener('pointerenter', play);
  })();

  /* ---------- the mark in the top bar plays the morph in place: flat A, tilt, strands, dither, back to the flat A ---------- */
  (function () {
    var brand = $('brand'), holder = brand.querySelector('.brandmark'), fx = $('markfx'), small = null, playing = false;
    function play() { if (playing || reduce.matches || root.classList.contains('nogl') || !window.A52Engine) return;
      if (!small) { small = window.A52Engine(fx, { density: 0.3, noFine: true, float0: 0, size0: 0.3966, sizeHero: 0.3966 }); if (!small) return; small.setPalette(PALETTE, true); }
      var side = Math.max(36, Math.round((fx.clientWidth || 50) * DPR)); small.resize(side, side);
      playing = true; small.render(0, { still: true }); holder.classList.add('play'); var t0 = 0;
      requestAnimationFrame(function step(now) { if (!t0) t0 = now;
        var u = Math.min(1, Math.max(0, (now - t0) / 1900)), up = sm(0, 0.42, u), down = sm(0.6, 1, u), p = 0.47 * up * (1 - down), bell = sm(0.3, 0.5, u) * (1 - sm(0.62, 0.84, u));
        small.render(p, { t: now / 1000, pix: 1.3 * bell, dith: bell, lv: 2 });
        if (u < 1) requestAnimationFrame(step); else { small.render(0, { still: true }); holder.classList.remove('play'); playing = false; } }); }
    brand.addEventListener('pointerenter', play); brand.addEventListener('focus', play);
  })();

  if (!eng) { root.classList.add('nogl'); return; }
  if (q.has('bare')) { top.style.display = hero.style.display = cue.style.display = 'none'; }

  var quality = 1, p = 0, mx = 0, my = 0, tmx = 0, tmy = 0, last = 0, running = false, onScreen = true, slow = 0;
  var fixedP = q.has('p') ? parseFloat(q.get('p')) : null, fixedS = q.has('s') ? parseFloat(q.get('s')) : null, STILL_P = 0;   // without motion the hero is one still of the resting A
  var frames = [], renderMs = [], px1 = new Uint8Array(4);
  // p is the scroll fraction of the hero. The last 30 % holds the parted strands almost still while the dither steps to coarser cells and drops out.
  var pose = function (s) { return fixedP != null ? fixedP : (s < 0.70 ? s * (0.84 / 0.70) : 0.84 + (s - 0.70) / 0.30 * 0.09); };
  var fx = function (s, e) {
    if (q.has('pix')) { e.pix = +q.get('pix'); e.dith = 1; e.cut = +(q.get('cut') || 0); e.lv = 2; }
    else if (fixedP == null || fixedS != null) { e.dith = 0.45 * sm(DITHER[0], DITHER[1], s) + 0.55 * sm(DITHER[1], DITHER[2], s); e.pix = sm(0.85, 0.875, s) + sm(0.90, 0.925, s) + sm(0.95, 0.975, s); e.cut = 0.8 * sm(0.935, 1, s); e.lv = 2; }
    return e; };
  function fit() {
    var w = stage.clientWidth, h = stage.clientHeight, asp = w / h, dpr = DPR * quality, L = eng.layout;
    if (q.has('center')) { L.shift0 = L.shiftHero = [0, 0]; L.size0 = L.sizeHero = 0.62; }
    else if (asp > 1.15 && w > 860) { L.shift0 = L.shiftHero = [0.38, -0.01]; L.size0 = L.sizeHero = 0.56; }
    else { var s = Math.min(0.42, 0.66 * asp / 0.914); L.shift0 = L.shiftHero = [0, -0.34]; L.size0 = L.sizeHero = s; }
    // the resting emitter's light stays clear of the copy and the top bar: it fades out before the copy's lines and under the bar
    var sb = stage.getBoundingClientRect(), box = null, range = document.createRange(), pad = 14 * dpr;
    each(hero.children, function (el) { range.selectNodeContents(el); var r = el.classList.contains('cmd') ? el.getBoundingClientRect() : range.getBoundingClientRect(); if (!r.width) return;
      box = box ? [Math.min(box[0], r.left), Math.min(box[1], r.top), Math.max(box[2], r.right), Math.max(box[3], r.bottom)] : [r.left, r.top, r.right, r.bottom]; });
    L.dpr = dpr; L.calm = box && [(box[0] - sb.left) * dpr - pad, (box[1] - sb.top) * dpr - pad, (box[2] - sb.left) * dpr + pad, (box[3] - sb.top) * dpr + pad]; L.calmF = [150 * dpr, 56 * dpr, 170 * dpr];
    eng.resize(w * dpr, h * dpr);
  }
  function target() { var range = sec.offsetHeight - window.innerHeight; return range < 8 ? 0 : Math.min(1, Math.max(0, -sec.getBoundingClientRect().top / range)); }
  function ui(st, s) { hero.style.opacity = st.ui; hero.style.visibility = st.ui < 0.01 ? 'hidden' : 'visible'; cue.style.opacity = 0.7 * (1 - sm(0, 0.035, s)); }
  function still() { fit(); p = fixedS != null ? fixedS : 0.2; var pp = fixedP != null ? fixedP : (fixedS != null ? pose(p) : STILL_P); var st = eng.render(pp, fx(p, { still: true, palSnap: true, t: 0 })); ui(st, p); }
  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    var pt = fixedS != null ? fixedS : (fixedP != null ? 0.2 : target()); p += (pt - p) * (1 - Math.exp(-dt * 11)); if (Math.abs(pt - p) < 2e-4) p = pt;
    mx += (tmx - mx) * (1 - Math.exp(-dt * 3.5)); my += (tmy - my) * (1 - Math.exp(-dt * 3.5));
    var t0 = performance.now(), st = eng.render(pose(p), fx(p, { t: now / 1000, mx: mx, my: my, lite: quality <= 0.5 }));
    if (window.__measure) { eng.gl.readPixels(0, 0, 1, 1, eng.gl.RGBA, eng.gl.UNSIGNED_BYTE, px1); renderMs.push(performance.now() - t0); }
    ui(st, p);
    frames.push(now); if (frames.length > 6000) frames.shift();
    // a machine that cannot hold the frame rate gets a smaller canvas, and at the smallest no sub-strands
    if (dt > 0.024) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 45 && quality > 0.5 && !window.__measure) { quality = Math.max(0.5, quality - 0.25); slow = 0; fit(); }
    requestAnimationFrame(frame);
  }
  function start() { if (running || reduce.matches || q.has('still') || document.hidden || !onScreen) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  function mode() { stop(); fit(); if (reduce.matches || q.has('still')) still(); else start(); }
  addEventListener('resize', function () { fit(); if (reduce.matches || q.has('still')) still(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; if (onScreen) start(); else stop(); }).observe(sec);
  addEventListener('pointermove', function (e) { tmx = e.clientX / innerWidth * 2 - 1; tmy = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  if (reduce.addEventListener) reduce.addEventListener('change', mode); else if (reduce.addListener) reduce.addListener(mode);
  window.__a52 = { eng: eng, get p() { return p; }, get running() { return running; }, get quality() { return quality; },
    stats: function () { var d = []; for (var i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]); d.sort(function (a, b) { return a - b; }); var r = renderMs.slice().sort(function (a, b) { return a - b; }); renderMs = [];
      var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }; return { frames: d.length, frameAvg: avg(d), frameP95: d[Math.floor(d.length * 0.95)] || 0, renderAvg: avg(r), renderP95: r[Math.floor(r.length * 0.95)] || 0, quality: quality, info: eng.info() }; },
    reset: function () { frames.length = 0; renderMs = []; } };
  mode();
})();
