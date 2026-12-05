/* Align52 strand engine. The ribbon A as a 3D object whose faces are luminous strands.
   Hand-written WebGL2, no libraries. One pure function maps progress p (0..1) to the whole picture,
   so scrolling back reverses exactly; only the idle float depends on time. */
/* Pixel and dither stage, shared by the engine and the wordmark canvas on pixel.html.
   uPix is the log2 of the cell size (0 = clean, 4 = 16 px); between whole steps cells switch to the next size one by one, by a per-cell random.
   Dither keeps the hue of a cell and thresholds its brightness against a Bayer matrix on the cell grid, with a little animated noise. */
const A52_PIX = `
uniform vec2 uRes; uniform float uPix,uCut,uDith,uLv,uPSeed,uNoise;
const float PXM[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float pxHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float pxL=0.;
float pxBayer(vec2 p){ return (PXM[int(mod(p.x,4.))+int(mod(p.y,4.))*4]+.5)/16.; }
vec2 pxCell(vec2 fc, out float lvl, out vec2 cc){ lvl=0.; cc=fc; pxL=0.; if(uPix<=.001) return fc/uRes;
  float lv=floor(uPix), fr=uPix-lv; float h=pxHash(floor(fc/exp2(lv+1.))+uPSeed*.37); lvl=min(lv+step(h*.9+.05,fr),4.);
  float cell=exp2(lvl); pxL=lvl; cc=floor(fc/cell); return (cc+.5)*cell/uRes; }
vec3 pxDither(vec3 c, vec2 cc){ if(uDith<=.001) return c; float v=max(c.r,max(c.g,c.b)); vec3 ch=c/max(v,1e-4);
  // the coarser the cells, the more the regular Bayer pattern gives way to a fixed per-cell random and one more tone, so no checkerboard forms
  float th=mix(pxBayer(cc), mix(pxHash(cc+7.), pxHash(cc+uPSeed*1.7+11.), .22), clamp(mix(.14,1.,uNoise)+.19*pxL,0.,1.)); float L=max(uLv-1.+step(2.5,pxL),1.);
  float vq=floor(clamp((v-.05)*1.2-uCut*1.25,0.,1.)*L+th)/L; return mix(c, ch*vq, uDith); }
`;
function A52Engine(canvas, layout) {
  'use strict';
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const HF = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const FOV = 28 * Math.PI / 180, TANH = Math.tan(FOV / 2), FOVWIDE = 46 * Math.PI / 180;
  const L = Object.assign({ shift0: [0, 0], shiftHero: [0, 0], size0: 0.56, sizeHero: 0.56, float0: 0.25, density: 1, noFine: false }, layout || {});

  /* ---------- the mark (mark-codified-soft, 1024 space) ---------- */
  const MARK = {
    legL: 'M 300 744 L 403.753554 396 C 424.324983 327.001331 456 280 516 280 L 567 280 C 549 280 538.886496 292.750333 533.743639 310 L 437.741787 632 C 416.027502 704.831928 371 744 300 744 Z',
    fold: 'M 567 280 C 580 280 588.258345 288.708648 593.115488 305 L 611.898459 368 C 619.32703 392.916186 625 420 625 446 C 625 526 591.136415 572.745434 528 598 L 456 626.8 C 469.714286 580.800887 472 545 528 521.6 L 550.481125 512 L 518.281746 404 L 541 309 C 545 291 555 280 567 280 Z',
    legR: 'M 610.705889 364 L 724 744 C 656 744 607.686784 703.873614 586.258213 632 L 574.332517 592 C 616 564 632 518 632 465 C 632 431 618.991603 391.791131 610.705889 364 Z'
  };
  // each face is a lens between two tips: side A is the first `split` segments, side B the rest reversed
  // All three faces lie on one gently curved surface (HZ), a hair apart in layer order (dz), so tilting the letter cannot slide them apart;
  // depth beyond that comes from the per-strand scatter and, later in the scroll, from the dissolve.
  const HZ = (x, y) => 0.04 * Math.sin(2.4 * x) - 0.03 * Math.cos(2.2 * y);
  const FACES = [
    { id: 'legL', split: 3, n: 270, smooth: 5, dz: 0 },
    { id: 'fold', split: 5, n: 280, smooth: 8, dz: 0.012 },
    { id: 'legR', split: 1, n: 210, smooth: 5, dz: -0.012 }
  ];
  const parse = d => { const t = d.match(/[MLCZ]|-?\d*\.?\d+/g); let i = 0, cur, cmd; const segs = [], n = () => parseFloat(t[i++]);
    while (i < t.length) { if (/[MLCZ]/.test(t[i])) cmd = t[i++];
      if (cmd === 'M') { cur = [n(), n()]; cmd = 'L'; } else if (cmd === 'L') { const p = [n(), n()]; segs.push([cur, p]); cur = p; }
      else if (cmd === 'C') { const a = [n(), n()], b = [n(), n()], p = [n(), n()]; segs.push([cur, a, b, p]); cur = p; } else cmd = null; }
    return segs; };
  const dense = segs => { const o = []; for (const s of segs) { if (s.length === 2) o.push(s[0]); else for (let k = 0; k < 48; k++) { const t = k / 48, u = 1 - t;
        o.push([u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]); } }
    const l = segs[segs.length - 1]; o.push(l[l.length - 1]); return o; };
  const resample = (poly, n) => { const cum = [0]; for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const T = cum[cum.length - 1], o = []; let j = 0;
    for (let i = 0; i <= n; i++) { const d = T * i / n; while (j < cum.length - 2 && cum[j + 1] < d) j++; const f = (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
      o.push([poly[j][0] + (poly[j + 1][0] - poly[j][0]) * f, poly[j][1] + (poly[j + 1][1] - poly[j][1]) * f]); }
    return o; };
  const world = p => [(p[0] - 512) / 464, -(p[1] - 512) / 464];
  const smoothLine = (a, it) => { a = a.map(p => p.slice()); for (let k = 0; k < it; k++) { const b = a.map(p => p.slice()); for (let i = 1; i < a.length - 1; i++) { b[i][0] = (a[i - 1][0] + 2 * a[i][0] + a[i + 1][0]) / 4; b[i][1] = (a[i - 1][1] + 2 * a[i][1] + a[i + 1][1]) / 4; } a = b; } return a; };
  const at = (arr, u) => { const x = Math.min(1, Math.max(0, u)) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x)), f = x - i; return [arr[i][0] + (arr[i + 1][0] - arr[i][0]) * f, arr[i][1] + (arr[i + 1][1] - arr[i][1]) * f]; };
  let seed = 52; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- geometry ---------- */
  const MS = 160, NF = 54, NT = 22, NS = NF + 2 * NT;
  const sv = [], si = [], siF = [], fv = [], fi = []; let vbase = 0; const solidRanges = [];
  FACES.forEach((F, f) => {
    const segs = parse(MARK[F.id]);
    const A = resample(dense(segs.slice(0, F.split)), MS).map(world), B = resample(dense(segs.slice(F.split)).reverse(), MS).map(world);
    // solid face: one ruled strip between the exact sides
    const s0 = fv.length / 6, i0 = fi.length;
    for (let i = 0; i <= MS; i++) { const u = i / MS; fv.push(A[i][0], A[i][1], HZ(A[i][0], A[i][1]) + F.dz, u, 0, f, B[i][0], B[i][1], HZ(B[i][0], B[i][1]) + F.dz, u, 1, f);
      if (i < MS) { const a = s0 + i * 2; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    solidRanges[f] = [i0, fi.length - i0];
    // strands follow slightly smoothed sides
    const As = smoothLine(A, F.smooth), Bs = smoothLine(B, F.smooth);
    let wmax = 0; for (let i = 0; i <= MS; i++) wmax = Math.max(wmax, Math.hypot(A[i][0] - B[i][0], A[i][1] - B[i][1]));
    const S = (u, v) => { const a = at(As, u), b = at(Bs, u); const x = a[0] + (b[0] - a[0]) * v, y = a[1] + (b[1] - a[1]) * v; return [x, y, HZ(x, y) + F.dz]; };
    const wid = u => { const a = at(As, u), b = at(Bs, u); return Math.hypot(a[0] - b[0], a[1] - b[1]) / wmax; };
    const NN = Math.max(8, Math.round(F.n * (L.density || 1)));   // layout.density thins the strands, layout.noFine leaves the sub-strands out (the small mark in the top bar)
    for (let k = 0; k < NN * (L.noFine ? 1 : 2); k++) { const fine = k >= NN, kk = fine ? k - NN : k;
      const v = Math.min(0.995, Math.max(0.005, (kk + 0.5 + (rnd() - 0.5) * 0.9) / NN)), sd = rnd(), sd2 = rnd();
      const jz = (rnd() - 0.5) * 0.05, jx = (rnd() - 0.5) * 0.010, jy = (rnd() - 0.5) * 0.010, jph = rnd() * 6.283;
      const pts = [];
      const tail = (end) => { const P0 = S(end, v), P1 = S(end ? 0.95 : 0.05, v); let d = [P0[0] - P1[0], P0[1] - P1[1], P0[2] - P1[2]]; const dl = Math.hypot(d[0], d[1], d[2]) || 1; d = d.map(x => x / dl);
        const R = 0.05 + 0.10 * rnd(), spin = (rnd() - 0.5) * 0.6, Lz = 5.6 * (0.55 + 0.9 * rnd()), fl = 0.9 * (0.25 + rnd()), rl = Math.hypot(P0[0], P0[1]) || 1, rx = P0[0] / rl, ry = P0[1] / rl, ph = rnd() * 6.283, sw = 0.012 + 0.03 * rnd();
        const out = [];
        for (let j = 0; j < NT; j++) { const e = Math.pow((j + 1) / NT, 1.7), th = Math.min(e / 0.3, 1) * Math.PI / 2, al = R * Math.sin(th), bk = R * (1 - Math.cos(th)) + Math.max(e - 0.3, 0) / 0.7 * Lz;
          const an = spin * e * e, ca = Math.cos(an), sa = Math.sin(an), qx = rx * ca - ry * sa, qy = rx * sa + ry * ca;
          out.push({ p: [P0[0] + d[0] * al + qx * fl * e * e + Math.sin(e * 4 + ph) * sw * e, P0[1] + d[1] * al + qy * fl * e * e + Math.cos(e * 3.1 + ph) * sw * e, P0[2] + d[2] * al - bk], s: end ? 1 + e : -e, dens: Math.min(1, 0.05 + e * 2.2), jm: 1 + 4 * e }); }
        return out; };
      const t0 = tail(0).reverse(), t1 = tail(1);
      for (const q of t0) pts.push(q);
      for (let j = 0; j < NF; j++) { const u = j / (NF - 1); pts.push({ p: S(u, v), s: u, dens: Math.max(0.03, wid(u)), jm: 1 }); }
      for (const q of t1) pts.push(q);
      for (let j = 0; j < NS; j++) {
        const a = pts[Math.max(0, j - 1)].p, b = pts[Math.min(NS - 1, j + 1)].p; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        const q = pts[j], wob = Math.sin(q.s * 7 + jph) * 0.009;
        for (const side of [-1, 1]) sv.push(q.p[0], q.p[1], q.p[2], tx, ty, tz, jx * q.jm, jy * q.jm, (jz + wob) * q.jm, q.s, v, sd, side, f + (fine ? 10 : 0), sd2, q.dens);
        if (j < NS - 1) { const a2 = vbase + j * 2; (fine ? siF : si).push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2); }
      }
      vbase += NS * 2;
    }
  });

  /* ---------- the resting emitter (layout.rest): at scroll 0 the A sends out a sweep of strands that lie in its own plane ----------
     Front leg down and left, fold and rear leg up and right, turning outward; a second, thinner set is woven in and drawn as dither cells.
     Every strand starts inside its face, so it reaches the letter, and ends at its own place with a long fade, so no edge forms anywhere.
     World units: the A is one unit high around the origin. */
  const rv = [], ri = [];
  if (L.rest) {
    let rs = 5207; const rr = () => { rs |= 0; rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const DEG = Math.PI / 180, STEP = 0.02, MAIN = 390, WOVEN = 130, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const nz = (x, y) => .5 * (Math.sin(x + 1.7 * Math.sin(y * .6 + .3)) + Math.sin(y * 1.3 + 1.2 * Math.sin(x * .8 + 2.1)));
    const tab = Array.from({ length: 256 }, rr), n1 = x => { const i = Math.floor(x), f = x - i, g = f * f * (3 - 2 * f); return tab[i & 255] + (tab[(i + 1) & 255] - tab[i & 255]) * g; };
    // the counter stays empty: a strand that would cross it is left out
    const CT = [[233.74, 30], [137.74, 352], [156, 346.8], [176, 292], [228, 241.6], [250.48, 232], [218.28, 124], [241, 29]].map(q => [(q[0] - 212) / 464, -(q[1] - 232) / 464]);
    const inCounter = (x, y) => { let c = false; for (let i = 0, j = CT.length - 1; i < CT.length; j = i++) if ((CT[i][1] > y) !== (CT[j][1] > y) && x < (CT[j][0] - CT[i][0]) * (y - CT[i][1]) / (CT[j][1] - CT[i][1]) + CT[i][0]) c = !c; return c; };
    const faces = FACES.map(F => { const segs = parse(MARK[F.id]), A = resample(dense(segs.slice(0, F.split)), MS).map(world), B = resample(dense(segs.slice(F.split)).reverse(), MS).map(world);
      let wmax = 0, wsum = 0, len = 0; for (let i = 0; i <= MS; i++) { const w = Math.hypot(A[i][0] - B[i][0], A[i][1] - B[i][1]); wmax = Math.max(wmax, w); wsum += w;
        if (i) len += Math.hypot((A[i][0] + B[i][0] - A[i - 1][0] - B[i - 1][0]) / 2, (A[i][1] + B[i][1] - A[i - 1][1] - B[i - 1][1]) / 2); }
      return { A, B, wmax, area: wsum / (MS + 1) * len }; });
    const total = faces.reduce((a, f) => a + f.area, 0); let vb = 0;
    faces.forEach((F, f) => { const sg = f === 0 ? -1 : 1, gain = [1, 1.3, 1.7][f];
      for (let k = 0, n = Math.round((MAIN + WOVEN) * F.area / total), nm = Math.round(MAIN * F.area / total); k < n; k++) { const woven = k >= nm;
        let a, b; do { const u = rr(); a = at(F.A, u); b = at(F.B, u); } while (rr() > Math.hypot(a[0] - b[0], a[1] - b[1]) / F.wmax);
        const v = rr(); let x = a[0] + (b[0] - a[0]) * v, y = a[1] + (b[1] - a[1]) * v, len = 0, bad = 0;
        const jit = (rr() - .5) * (woven ? 9 : 7) * DEG, seed = rr(), seed2 = rr(), tc = .3 + .6 * rr(), q = rr() * rr(), maxLen = 2.857 * (woven ? .3 + 1.1 * q : .38 + 1.25 * q);
        const wb = (x * .907 - y * .422) * 7.676, bright = gain * (.25 + 1.5 * Math.pow(.6 * n1(wb) + .4 * n1(wb * 2.9 + 31), 2.2)) * (woven ? .9 : 1);
        const pts = [[x, y]];
        while (len < maxLen) { const th = (sg > 0 ? -65 : 115) * DEG + 38 * DEG * sm(-.06, .42, sg * x / 1.42) + 9 * DEG * nz(x * 1.167 + 2.3, -y * 1.167 + 1.05 + sg * 9) + jit;
          x += Math.cos(th) * STEP; y -= Math.sin(th) * STEP; len += STEP; pts.push([x, y]); if (inCounter(x, y)) bad++; if (x < -4.4 || x > 2.2 || y < -1.6 || y > 2.4) break; }
        if (pts.length < 6 || bad > 2) continue;
        for (let j = 0; j < pts.length; j++) { const p0 = pts[Math.max(0, j - 1)], p1 = pts[Math.min(pts.length - 1, j + 1)]; let tx = p1[0] - p0[0], ty = p1[1] - p0[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          for (const side of [-1, 1]) rv.push(pts[j][0], pts[j][1], tx, ty, j * STEP, side, seed, seed2, f, tc, bright, maxLen, woven ? 1 : 0, 0);
          if (j < pts.length - 1) { const i0 = vb + j * 2; ri.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); } }
        vb += pts.length * 2;
      } });
  }

  /* ---------- GL helpers ---------- */
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s), src); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), name = info.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, info.name); } return { p, u }; };
  const H = '#version 300 es\nprecision highp float;\n';
  const strandP = prog(H + `
layout(location=0) in vec3 aBase; layout(location=1) in vec3 aTan; layout(location=2) in vec3 aJit; layout(location=3) in vec4 aPar; layout(location=4) in vec3 aMisc;
uniform mat4 uMV, uP; uniform vec2 uShift; uniform float uPx, uDepth, uScatter, uExplode, uTail, uOpen, uTime, uW, uFocus, uAp, uCocMax, uAmt, uColorMix, uFlow, uGain, uBand, uFine, uCorePx;
uniform vec3 uPal[9]; uniform vec3 uHot, uDeep;
out float vD; out vec3 vK; out vec3 vColC; out vec3 vColG;
void main(){
  float s=aPar.x, v=aPar.y, seed=aPar.z, side=aPar.w, face=aMisc.x, seed2=aMisc.y, dens=aMisc.z; float fine=step(9.5,face); face-=10.*fine;
  float r3=fract(seed*91.7+seed2*13.3), r4=fract(seed*37.1+seed2*71.9), ph=seed*6.2831;
  vec3 p=vec3(aBase.xy, aBase.z*uDepth)+aJit*uScatter;
  p.z+=(r3-.5)*uExplode*.85;
  p.xy*=1.+uExplode*.35*r4;
  vec2 dirF = face<.5 ? vec2(-.9,.5) : (face<1.5 ? vec2(.35,1.) : vec2(1.,-.35));
  p.xy+=dirF*uOpen*(.5+.95*r4);
  p.z+=sin(s*5.+uTime*.55+ph)*.008*uScatter;
  p.xy+=vec2(cos(s*3.+uTime*.4+ph),sin(s*4.+uTime*.33+ph))*.0035*uScatter;
  vec3 vp=(uMV*vec4(p,1.)).xyz; vec3 vt=mat3(uMV)*aTan;
  float dist=max(-vp.z,.03);
  vec3 sd=cross(vt,vp); float sl=length(sd); sd = sl>1e-6 ? sd/sl : vec3(1.,0.,0.);
  float e=max(max(-s,s-1.),0.);
  float w=min(uW*(.5+1.2*seed2*seed2)*(3.2/dist), uW*7.)*mix(1.,.5,fine);
  // only strands outside a band around the focus distance blur
  float coc=min(uAp*max(abs(dist-uFocus)/dist-uBand,0.), uCocMax);
  // core: one to two device pixels, edge anti-aliased in the fragment shader; glow: a gaussian that widens with zoom
  float core=clamp(uCorePx*(.75+.7*seed2), .95, 2.2)*mix(1.,.8,fine);
  float hc=core*.5+coc*.4, sf=.55+coc*.5, sig=max(w*.5,.8)+coc*.6;
  float wd=max(sig*2.4, hc+sf)+1.;
  float tf = e>0. ? (1.-smoothstep(uTail*.45, max(uTail,.0001), e))*(.4+.6*r4) : 1.;
  float g=.5+.85*pow(.5+.5*sin(s*(3.+7.*seed)-uTime*(.35+.9*seed2)*uFlow+ph), 3.); g=mix(g,.85,smoothstep(0.,.25,e));
  float facing=length(cross(normalize(vt),normalize(vp)));
  float bright=(.22+1.5*pow(seed2,3.))*g*pow(dens,.85)*tf;
  float a=uAmt*uGain*bright*smoothstep(.04,.32,dist)*smoothstep(.02,.2,facing)*mix(1.,uFine*.75,fine);
  float t=clamp(v*.72+clamp(s,0.,1.)*.28+(seed-.5)*.3,0.,1.); int b=int(face+.5)*3;
  vec3 col = t<.5 ? mix(uPal[b],uPal[b+1],t*2.) : mix(uPal[b+1],uPal[b+2],t*2.-1.);
  col=mix(col,uHot,step(.88,r3)*.5);
  col=mix(vec3(1.,.985,.96)*.9,col,uColorMix);
  col=mix(mix(col,uDeep,.6),col,1./(1.+coc/7.));
  vColC=mix(col,uHot,.12)*a*1.15*min(1.,w/1.5)*core/(core+1.3*coc); vColG=col*a*.5*min(1.,w/1.1)*w/(w+coc);
  vD=side*wd; vK=vec3(hc,sf,sig);
  vp+=sd*side*wd*dist*uPx;
  gl_Position=uP*vec4(vp,1.); gl_Position.xy+=uShift*gl_Position.w;
}`, H + `in float vD; in vec3 vK; in vec3 vColC; in vec3 vColG; out vec4 o; void main(){ float d=abs(vD); float c=1.-smoothstep(vK.x-vK.y,vK.x+vK.y,d); float g=exp(-d*d/(2.*vK.z*vK.z)); o=vec4(vColC*c+vColG*g,1.); }`);
  const solidP = prog(H + `
layout(location=0) in vec3 aBase; layout(location=1) in vec3 aUVF; uniform mat4 uMV,uP; uniform vec2 uShift; uniform float uDepth; out vec3 vUVF;
void main(){ vUVF=aUVF; gl_Position=uP*uMV*vec4(aBase.xy,aBase.z*uDepth,1.); gl_Position.xy+=uShift*gl_Position.w; }`, H + `
in vec3 vUVF; uniform float uMorph,uShade,uAlpha; out vec4 o;
float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){ float q=vUVF.y*46.+hash(vUVF.z)*.5, k=floor(q), r=hash(k+vUVF.z*31.7), fq=abs(fract(q)-.5), fw=fwidth(q);
  float m=clamp(uMorph*1.7-r*.7-.35*abs(vUVF.x-.5),0.,1.); float hw=.5*(1.-m)*(1.+2.*fw);
  float a=1.-smoothstep(hw-fw,hw+fw,fq); if(uMorph<=0.) a=1.;
  float tone = vUVF.z<.5 ? 1. : (vUVF.z<1.5 ? .80 : .64);
  vec3 c=vec3(.9490,.9490,.9529)*mix(1.,tone,uShade);
  o=vec4(c,a*uAlpha); }`);
  const FSV = H + `out vec2 vUV; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vUV=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  const downP = prog(FSV, H + `in vec2 vUV; uniform sampler2D uT; uniform vec2 uTexel; out vec4 o; void main(){ vec2 d=uTexel; o=.25*(texture(uT,vUV+d*vec2(-1.,-1.))+texture(uT,vUV+d*vec2(1.,-1.))+texture(uT,vUV+d*vec2(-1.,1.))+texture(uT,vUV+d*vec2(1.,1.))); }`);
  const blurP = prog(FSV, H + `in vec2 vUV; uniform sampler2D uT; uniform vec2 uDir; out vec4 o; void main(){ o=texture(uT,vUV)*.227027+(texture(uT,vUV+uDir*1.384615)+texture(uT,vUV-uDir*1.384615))*.316216+(texture(uT,vUV+uDir*3.230769)+texture(uT,vUV-uDir*3.230769))*.070270; }`);
  const compP = prog(FSV, H + `in vec2 vUV; uniform sampler2D uS,uB1,uB2,uB3,uB4,uCT,uMk; uniform float uBloom,uGrain,uSeed,uExp,uCell,uCellSz,uCast; uniform vec2 uCastOff; out vec4 o;
${A52_PIX}
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// tone map: partly per channel (bright cores go white-hot), partly on brightness alone (overlapping strands keep their hue)
vec3 tone(vec3 x){ float mx=max(x.r,max(x.g,x.b)); vec3 c=mix(1.-exp(-x), mx>1e-5 ? x/mx*(1.-exp(-mx)) : vec3(0.), .66); c=pow(c,vec3(.94));
  float lum=dot(c,vec3(.3,.59,.11)); return clamp(mix(vec3(lum),c,1.14),0.,1.); }
// at rest the A casts a soft shadow down and to the right on its own light, and no light shows through the hairlines between its faces
float veil(vec2 uv){ return (1.-smoothstep(.56,.85,texture(uMk,uv).r))*(1.-uCast*smoothstep(.04,.7,texture(uMk,uv+uCastOff).r)); }
void main(){ float lvl; vec2 cc; vec2 uv=pxCell(gl_FragCoord.xy,lvl,cc);
  vec3 c = lvl<.5 ? texture(uS,uv).rgb : (lvl<1.5 ? texture(uB1,uv).rgb : (lvl<2.5 ? texture(uB2,uv).rgb : (lvl<3.5 ? texture(uB3,uv).rgb : texture(uB4,uv).rgb)));
  vec3 b=texture(uB1,uv).rgb*.55+texture(uB2,uv).rgb*.45+texture(uB3,uv).rgb*.4+texture(uB4,uv).rgb*.35;
  c+=b*uBloom; if(uCast>0.) c*=veil(vUV); c=tone(c*uExp);
  vec2 q=vUV-.5; c*=1.-.32*dot(q,q)*2.; c=pxDither(c,cc);
  if(uCell>0.){   // the woven strands as cells: whole squares of device pixels in the strand's full hue, lit or not; where the strand fades, fewer are lit
    vec2 c2=floor(gl_FragCoord.xy/uCellSz), u2=(c2+.5)*uCellSz/uRes;
    vec3 d=tone(texture(uCT,u2).rgb*uCell*veil(u2)*uExp); float v=max(d.r,max(d.g,d.b));
    float on=step(1.,clamp((v-.05)*1.2,0.,.8)+mix(pxBayer(c2),pxHash(c2+7.),.12));
    c+=d/max(v,1e-4)*.62*(.55+.45*smoothstep(.1,.7,v))*on*(1.-c); }
  float n=hash(gl_FragCoord.xy+uSeed*vec2(37.,91.))-.5; float l=dot(c,vec3(.3,.6,.1));
  c+=n*uGrain*(.03+.05*sqrt(l))*(1.-.75*uDith); o=vec4(max(c,0.),1.); }`);

  // The resting emitter's strands: clean ones into the scene, the woven ones' cores into a second target that the composite turns into cells.
  // The core is one to two device pixels wide and anti-aliased like the passage's strands, on any pixel ratio.
  const restP = L.rest ? prog(H + `
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aTan; layout(location=2) in vec4 aPar; layout(location=3) in vec3 aCol; layout(location=4) in vec3 aMisc;
uniform mat4 uMV, uP; uniform vec2 uShift, uRes; uniform float uPx, uTime, uAmt, uCorePx, uSig; uniform vec3 uPal[9]; uniform vec3 uHot; uniform vec4 uCalm; uniform vec3 uCalmF;
out float vD; out vec3 vK; out vec3 vColC; out vec3 vColG; out float vW;
void main(){
  float l=aPar.x, side=aPar.y, seed=aPar.z, seed2=aPar.w, len=aMisc.x, s=l/len, ph=seed*6.2831; vW=aMisc.y;
  float r3=fract(seed*91.7+seed2*13.3), r4=fract(seed*37.1+seed2*71.9);
  vec2 pw=aPos+vec2(-aTan.y,aTan.x)*.008*(.4+r4)*sin(l*(6.1-2.7*r3)-uTime*.2094*(1.+floor(r4*2.99))+ph)*smoothstep(0.,.6,l);
  vec3 vp=(uMV*vec4(pw,0.,1.)).xyz; vec3 vt=mat3(uMV)*vec3(aTan,0.);
  float dist=max(-vp.z,.03);
  vec3 sd=cross(vt,vp); float sl=length(sd); sd = sl>1e-6 ? sd/sl : vec3(1.,0.,0.);
  float core=clamp(uCorePx*(.75+.7*seed2), .95, 2.8), sig=uSig*(.7+.9*seed2), hc=core*.5, sf=.55, wd=max(sig*2.4,hc+sf)+1.;
  float g=.5+.85*pow(.5+.5*sin(l*6.2831/(.337+.596*seed)-uTime*.2094*(1.+floor(r3*3.99))+ph),3.);
  // each strand fades toward its own end over the far half of its length
  float env=smoothstep(0.,.03,l)*(1.-.35*smoothstep(.25,1.,s))*smoothstep(0.,.55*len,len-l);
  float b=(.22+1.5*pow(seed2,3.))*g*env*aCol.z*uAmt;
  int f=int(aCol.x+.5)*3; vec3 col = aCol.y<.5 ? mix(uPal[f],uPal[f+1],aCol.y*2.) : mix(uPal[f+1],uPal[f+2],aCol.y*2.-1.);
  col=mix(col,uHot,step(.9,r3)*.45);
  // the copy and the top bar keep their ground: the light is gone well before it reaches them
  vec4 cp=uP*vec4(vp,1.); cp.xy+=uShift*cp.w; vec2 sp=(cp.xy/cp.w*.5+.5)*uRes; sp.y=uRes.y-sp.y;
  vec2 q=abs(sp-.5*(uCalm.xy+uCalm.zw))-.5*(uCalm.zw-uCalm.xy);
  b*=mix(.03,1.,smoothstep(0.,uCalmF.x,length(max(q,0.))+min(max(q.x,q.y),0.)))*mix(.12,1.,smoothstep(uCalmF.y,uCalmF.z,sp.y));
  vColC=mix(col,uHot,.12)*b*1.15; vColG=col*b*.5;
  vD=side*wd; vK=vec3(hc,sf,sig);
  vp+=sd*side*wd*dist*uPx;
  gl_Position=uP*vec4(vp,1.); gl_Position.xy+=uShift*gl_Position.w;
}`, H + `in float vD; in vec3 vK; in vec3 vColC; in vec3 vColG; in float vW; layout(location=0) out vec4 o; layout(location=1) out vec4 o1;
void main(){ float d=abs(vD); float c=1.-smoothstep(vK.x-vK.y,vK.x+vK.y,d); float g=exp(-d*d/(2.*vK.z*vK.z)); float w=step(.5,vW); o=vec4((vColC*c+vColG*g)*(1.-w),1.); o1=vec4(vColC*c*w,1.); }`) : null;

  const mkBuf = (data, attribs, stride, idx) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    let off = 0; attribs.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null); return vao; };
  const strandCount = si.length, strandAll = si.length + siF.length, strandVAO = mkBuf(sv, [3, 3, 3, 4, 3], 16, si.concat(siF));
  const solidVAO = mkBuf(fv, [3, 3], 6, fi);
  const emptyVAO = gl.createVertexArray();
  const restVAO = L.rest ? mkBuf(rv, [2, 2, 4, 3, 3], 14, ri) : null, restCount = ri.length;

  let W = 0, Hh = 0, scene = null, levels = [], cellT = null, cellLv = [], restFb = null, mask = null;
  const mkTarget = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, HF ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, HF ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb, w, h }; };
  const freeTarget = o => { if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.fb); } };
  function resize(w, h) { w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === W && h === Hh) return; W = w; Hh = h; canvas.width = w; canvas.height = h;
    freeTarget(scene); levels.forEach(l => { freeTarget(l.a); freeTarget(l.b); }); scene = mkTarget(w, h); levels = [];
    let lw = w, lh = h; for (let i = 0; i < 4; i++) { lw = Math.max(2, lw >> 1); lh = Math.max(2, lh >> 1); levels.push({ a: mkTarget(lw, lh), b: mkTarget(lw, lh) }); }
    if (L.rest) {   // the emitter's second target (what becomes cells) with its averages, and the A's blurred silhouette for its shadow
      freeTarget(cellT); cellLv.forEach(freeTarget); if (mask) { freeTarget(mask.a); freeTarget(mask.b); } if (restFb) gl.deleteFramebuffer(restFb);
      cellT = mkTarget(w, h); cellLv = levels.slice(0, 3).map(l => mkTarget(l.a.w, l.a.h)); mask = { a: mkTarget(levels[1].a.w, levels[1].a.h), b: mkTarget(levels[1].a.w, levels[1].a.h) };
      restFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, restFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene.t, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, cellT.t, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); } }

  /* ---------- matrices ---------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const persp = (asp, n, f, th) => { const t = 1 / th; return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };

  /* ---------- palettes: legL, fold, legR (three stops each), then the hot core ---------- */
  // Each palette is one scheme in three depth steps: front face, fold, rear face (three stops each), then the hot core and the deep tone that defocused strands fall back to.
  const PAL = {
    verdant: { label: 'Green and violet', c: [[.00, .46, .30], [.00, .80, .48], [.20, 1.0, .68], [.18, .10, .96], [.03, .34, .92], [.00, .68, .66], [.17, .01, .70], [.34, .03, 1.0], [.52, .14, 1.0], [.80, 1.0, .92], [.19, .02, .60]] },
    violet: { label: 'Violet', c: [[.50, .26, 1.0], [.68, .46, 1.0], [.88, .76, 1.0], [.34, .12, 1.0], [.50, .22, 1.0], [.66, .36, 1.0], [.14, .04, .62], [.26, .08, .92], [.40, .16, 1.0], [1.0, .96, 1.0], [.16, .04, .54]] },
    tide: { label: 'Blue and aqua', c: [[.04, .62, .72], [.12, .90, .78], [.50, 1.0, .88], [.04, .30, 1.0], [.04, .52, .98], [.08, .78, .88], [.04, .08, .70], [.05, .18, 1.0], [.08, .36, 1.0], [.92, 1.0, .98], [.04, .08, .56]] },
    ember: { label: 'Ember and gold', c: [[1.0, .50, .14], [1.0, .68, .28], [1.0, .88, .58], [1.0, .14, .05], [1.0, .30, .07], [1.0, .50, .16], [.55, .02, .05], [.88, .05, .06], [1.0, .14, .07], [1.0, .96, .88], [.60, .03, .06]] },
    ivory: { label: 'Ivory and slate', c: [[1.0, .78, .52], [1.0, .88, .70], [1.0, .96, .88], [.62, .64, .92], [.78, .80, 1.0], [.92, .94, 1.0], [.12, .22, .74], [.22, .38, 1.0], [.42, .60, 1.0], [1.0, 1.0, 1.0], [.10, .16, .56]] }
  };
  const DEFAULT_PAL = 'verdant';
  let palName = DEFAULT_PAL, palTarget = PAL[DEFAULT_PAL].c, palCur = palTarget.map(c => c.slice());
  const palFlat = new Float32Array(27);

  /* ---------- timeline ---------- */
  const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  function timeline(p, env) {
    const t = env.t || 0, tilt = sm(.04, .34, p), push = sm(.52, .9, p), pe = Math.pow(push, 1.5), open = Math.pow(sm(.68, 1, p), 1.6);
    const idle = (env.still ? 0 : 1) * mix(L.float0, 1, sm(0, .3, p)), mx = env.mx || 0, my = env.my || 0;
    const un = 1 - .7 * sm(.56, .88, p);
    const yaw = -0.36 * tilt * un + idle * (0.05 * Math.sin(t * .42) + mx * 0.08);
    const pitch = 0.16 * tilt * un + idle * (0.028 * Math.sin(t * .33 + 1.3) - my * 0.05);
    const roll = -0.05 * tilt - 0.35 * pe + idle * 0.014 * Math.sin(t * .27 + .5);
    const size = mix(L.size0, L.sizeHero, tilt), d0 = 1 / (size * 2 * TANH);
    let dist = d0 * (1 - 0.08 * tilt); dist = mix(dist, 0.52, pe);
    const th = Math.tan(mix(FOV, FOVWIDE, sm(.55, .9, p)) / 2);
    const k = sm(.5, .76, p);
    return { yaw, pitch, roll, dist, th, look: k, open: open * .5, bob: idle * 0.014 * Math.sin(t * .5),
      shift: [mix(L.shift0[0], L.shiftHero[0], tilt) * (1 - sm(.5, .8, p)), mix(L.shift0[1], L.shiftHero[1], tilt) * (1 - sm(.5, .8, p))],
      depth: sm(.02, .3, p), strands: sm(.07, .3, p) * (1 - .15 * sm(.95, 1, p)), color: sm(.14, .38, p), scatter: sm(.14, .42, p), explode: pe * .8 + open * .4, band: mix(.12, .42, push), fine: sm(.5, .78, p),
      tail: .02 * sm(.2, .4, p) + .08 * sm(.6, .9, p), morph: sm(.07, .31, p), solid: 1 - sm(.27, .35, p), shade: sm(.03, .14, p),
      bloom: sm(.08, .36, p) * (1 - .25 * push), grain: sm(.03, .2, p), focusMix: push, ap: 30 * sm(.15, .4, p) * (1 + .3 * push), flow: 1 + 2.2 * push, ui: 1 - sm(.46, .6, p),
      rest: L.rest ? 1 - sm(.005, .11, p) : 0 };   // the resting emitter leaves as the scroll begins and returns the same way
  }

  /* ---------- render ---------- */
  const U = (P, n) => P.u[n];
  function render(p, env) {
    env = env || {}; const st = timeline(p, env), asp = W / Hh; if (env.lite) st.fine = 0;
    if (env.flatMark) { st.solid = 1; st.morph = 0; st.strands = 0; st.shade = 0; st.depth = 0; st.grain = 0; st.rest = 0; }   // check only: the flat mark at this pose
    for (let i = 0; i < 11; i++) for (let c = 0; c < 3; c++) palCur[i][c] += (palTarget[i][c] - palCur[i][c]) * (env.palSnap ? 1 : 0.12);
    for (let i = 0; i < 9; i++) palFlat.set(palCur[i], i * 3);
    const M = mul(rotZ(st.roll), mul(rotX(st.pitch), rotY(st.yaw)));
    const c = [-0.03, 0.06, 0.08], tg = [(M[0] * c[0] + M[4] * c[1] + M[8] * c[2]) * st.look, (M[1] * c[0] + M[5] * c[1] + M[9] * c[2]) * st.look + st.bob, (M[2] * c[0] + M[6] * c[1] + M[10] * c[2]) * st.look];
    const MV = mul(trans(-tg[0], -tg[1], -(tg[2] + st.dist)), M), PR = persp(asp, 0.02, 60, st.th);
    const scale = Hh / 900, focus = mix(Math.abs(st.dist) + tg[2], Math.max(.42, st.dist * .95), st.focusMix);
    // strands into the HDR target
    const resting = st.rest > 0.002, cellLevel = Math.min(3, Math.max(2, 1 + Math.round(L.dpr || Hh / 900)));   // cells of four CSS pixels: 4 device pixels at 1x, 8 at 2x
    gl.bindFramebuffer(gl.FRAMEBUFFER, resting ? restFb : scene.fb); gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (resting) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(restP.p); const k = Math.pow(scale, .6), c = L.calm || [-1e5, -1e5, -1e5, -1e5], cf = L.calmF || [1, -2, -1];
      gl.uniformMatrix4fv(U(restP, 'uMV'), false, MV); gl.uniformMatrix4fv(U(restP, 'uP'), false, PR); gl.uniform2f(U(restP, 'uShift'), st.shift[0], st.shift[1]); gl.uniform2f(U(restP, 'uRes'), W, Hh);
      gl.uniform1f(U(restP, 'uPx'), 2 * st.th / Hh); gl.uniform1f(U(restP, 'uTime'), env.still ? 0 : (env.t || 0)); gl.uniform1f(U(restP, 'uAmt'), 0.62 * st.rest); gl.uniform1f(U(restP, 'uCorePx'), 1.35 * k); gl.uniform1f(U(restP, 'uSig'), 0.95 * k);
      gl.uniform3fv(U(restP, 'uPal'), palFlat); gl.uniform3fv(U(restP, 'uHot'), palCur[9]); gl.uniform4f(U(restP, 'uCalm'), c[0], c[1], c[2], c[3]); gl.uniform3f(U(restP, 'uCalmF'), cf[0], cf[1], cf[2]);
      gl.bindVertexArray(restVAO); gl.drawElements(gl.TRIANGLES, restCount, gl.UNSIGNED_INT, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb); }
    const lit = st.strands > 0.002;
    if (lit) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(strandP.p);
      gl.uniformMatrix4fv(U(strandP, 'uMV'), false, MV); gl.uniformMatrix4fv(U(strandP, 'uP'), false, PR); gl.uniform2f(U(strandP, 'uShift'), st.shift[0], st.shift[1]);
      gl.uniform1f(U(strandP, 'uPx'), 2 * st.th / Hh); gl.uniform1f(U(strandP, 'uDepth'), st.depth); gl.uniform1f(U(strandP, 'uScatter'), st.scatter); gl.uniform1f(U(strandP, 'uExplode'), st.explode);
      gl.uniform1f(U(strandP, 'uTail'), st.tail); gl.uniform1f(U(strandP, 'uOpen'), st.open); gl.uniform1f(U(strandP, 'uTime'), env.still ? 0 : (env.t || 0)); gl.uniform1f(U(strandP, 'uW'), 1.15 * scale); gl.uniform1f(U(strandP, 'uFocus'), focus);
      gl.uniform1f(U(strandP, 'uAp'), st.ap * scale); gl.uniform1f(U(strandP, 'uCocMax'), 46 * scale); gl.uniform1f(U(strandP, 'uAmt'), st.strands); gl.uniform1f(U(strandP, 'uColorMix'), st.color);
      gl.uniform1f(U(strandP, 'uFlow'), st.flow); gl.uniform1f(U(strandP, 'uGain'), 0.20); gl.uniform3fv(U(strandP, 'uPal'), palFlat); gl.uniform3fv(U(strandP, 'uHot'), palCur[9]); gl.uniform3fv(U(strandP, 'uDeep'), palCur[10]);
      gl.uniform1f(U(strandP, 'uBand'), st.band); gl.uniform1f(U(strandP, 'uFine'), st.fine); gl.uniform1f(U(strandP, 'uCorePx'), 1.35);
      gl.bindVertexArray(strandVAO); gl.drawElements(gl.TRIANGLES, st.fine > 0.002 ? strandAll : strandCount, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.BLEND);
    if (resting) {   // the A's silhouette, blurred, for its shadow on the emitter's light
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask.a.fb); gl.viewport(0, 0, mask.a.w, mask.a.h); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(solidP.p);
      gl.uniformMatrix4fv(U(solidP, 'uMV'), false, MV); gl.uniformMatrix4fv(U(solidP, 'uP'), false, PR); gl.uniform2f(U(solidP, 'uShift'), st.shift[0], st.shift[1]);
      gl.uniform1f(U(solidP, 'uDepth'), st.depth); gl.uniform1f(U(solidP, 'uMorph'), 0); gl.uniform1f(U(solidP, 'uShade'), 0); gl.uniform1f(U(solidP, 'uAlpha'), 1);
      gl.bindVertexArray(solidVAO); gl.drawElements(gl.TRIANGLES, fi.length, gl.UNSIGNED_INT, 0); }
    gl.bindVertexArray(emptyVAO);
    if (resting) { gl.useProgram(blurP.p); gl.bindFramebuffer(gl.FRAMEBUFFER, mask.b.fb); gl.bindTexture(gl.TEXTURE_2D, mask.a.t); gl.uniform2f(U(blurP, 'uDir'), 1 / mask.a.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask.a.fb); gl.bindTexture(gl.TEXTURE_2D, mask.b.t); gl.uniform2f(U(blurP, 'uDir'), 0, 1 / mask.a.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      let src = cellT; gl.useProgram(downP.p);   // the woven strands' light, averaged down to the size of one cell
      for (let i = 0; i < cellLevel; i++) { const d = cellLv[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform2f(U(downP, 'uTexel'), 1 / src.w, 1 / src.h); gl.drawArrays(gl.TRIANGLES, 0, 3); src = d; } }
    if (lit || resting) { let src = scene;
      for (const l of levels) { gl.bindFramebuffer(gl.FRAMEBUFFER, l.a.fb); gl.viewport(0, 0, l.a.w, l.a.h); gl.useProgram(downP.p); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform2f(U(downP, 'uTexel'), 1 / src.w, 1 / src.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.useProgram(blurP.p); gl.bindFramebuffer(gl.FRAMEBUFFER, l.b.fb); gl.bindTexture(gl.TEXTURE_2D, l.a.t); gl.uniform2f(U(blurP, 'uDir'), 1 / l.a.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, l.a.fb); gl.bindTexture(gl.TEXTURE_2D, l.b.t); gl.uniform2f(U(blurP, 'uDir'), 0, 1 / l.a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); src = l.a; } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.useProgram(compP.p);
    const tex = [scene.t, levels[0].a.t, levels[1].a.t, levels[2].a.t, levels[3].a.t, L.rest ? cellLv[cellLevel - 1].t : scene.t, L.rest ? mask.a.t : scene.t], names = ['uS', 'uB1', 'uB2', 'uB3', 'uB4', 'uCT', 'uMk'];
    tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(compP, names[i]), i); }); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(U(compP, 'uBloom'), (lit ? st.bloom * 0.72 : 0) + 0.16 * st.rest); gl.uniform1f(U(compP, 'uGrain'), Math.max(st.grain, 0.2 * st.rest));
    gl.uniform1f(U(compP, 'uCell'), resting ? (cellLevel > 2 ? 5.6 : 4.2) : 0); gl.uniform1f(U(compP, 'uCellSz'), 1 << cellLevel); gl.uniform1f(U(compP, 'uCast'), resting ? 0.5 * sm(0, .3, st.rest) : 0);
    gl.uniform2f(U(compP, 'uCastOff'), -5.1 * scale / W, 7.5 * scale / Hh); gl.uniform1f(U(compP, 'uSeed'), env.still ? 1 : Math.floor((env.t || 0) * 24) % 97); gl.uniform1f(U(compP, 'uExp'), 1.15);
    gl.uniform2f(U(compP, 'uRes'), W, Hh); gl.uniform1f(U(compP, 'uPix'), lit ? (env.pix || 0) : 0); gl.uniform1f(U(compP, 'uDith'), lit ? (env.dith || 0) : 0); gl.uniform1f(U(compP, 'uCut'), env.cut || 0);
    gl.uniform1f(U(compP, 'uLv'), env.lv || 2); gl.uniform1f(U(compP, 'uNoise'), env.noise || 0); gl.uniform1f(U(compP, 'uPSeed'), env.still ? 3 : Math.floor((env.t || 0) * 12) % 61);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (st.solid > 0.002) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(solidP.p);
      gl.uniformMatrix4fv(U(solidP, 'uMV'), false, MV); gl.uniformMatrix4fv(U(solidP, 'uP'), false, PR); gl.uniform2f(U(solidP, 'uShift'), st.shift[0], st.shift[1]);
      gl.uniform1f(U(solidP, 'uDepth'), st.depth); gl.uniform1f(U(solidP, 'uMorph'), st.morph); gl.uniform1f(U(solidP, 'uShade'), st.shade); gl.uniform1f(U(solidP, 'uAlpha'), st.solid);
      gl.bindVertexArray(solidVAO); for (const f of [2, 0, 1]) gl.drawElements(gl.TRIANGLES, solidRanges[f][1], gl.UNSIGNED_INT, solidRanges[f][0] * 4); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null);
    return st;
  }
  return { gl, render, resize, timeline, layout: L, setPalette(n, snap) { if (PAL[n]) { palTarget = PAL[n].c; palName = n; if (snap) palCur = PAL[n].c.map(c => c.slice()); } },
    palettes() { const css = c => 'rgb(' + c.map(v => Math.round(255 * Math.min(1, Math.pow(v, .8)))).join(',') + ')'; return Object.keys(PAL).map(n => ({ name: n, label: PAL[n].label, css: [css(PAL[n].c[1]), css(PAL[n].c[4]), css(PAL[n].c[7])] })); }, get palette() { return palName; },
    info() { const e = gl.getExtension('WEBGL_debug_renderer_info'); return { renderer: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', float: HF, strands: FACES.reduce((a, f) => a + f.n, 0), triangles: strandCount / 3, size: [W, Hh] }; } };
}
