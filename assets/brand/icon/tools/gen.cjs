// Generates every per-size SVG and a render job list.
const fs = require('fs');
const path = require('path');
const { f, squircle, rrect } = require('./lib.cjs');
const { M, smallA } = require('./glyphs.cjs');
const D = require('./designs.cjs');

const workIdx = process.argv.indexOf('--work');
const WORK = workIdx > 0 ? path.resolve(process.argv[workIdx + 1]) : path.join(path.resolve(__dirname, '..'), 'work');
const filterArg = process.argv.slice(2).find((a, i, arr) => !a.startsWith('--') && arr[i - 1] !== '--work');
const SVG = path.join(WORK, 'svg');
const PNG = path.join(WORK, 'png');
fs.mkdirSync(SVG, { recursive: true });
fs.mkdirSync(PNG, { recursive: true });

const PLATE = '#0a0a0b';

function plateFor(kind, N, pr) {
  // pr: {x, y, w, r} override
  if (kind === 'mac') {
    const w = pr && pr.w || N * 824 / 1024;
    const x = pr && pr.x != null ? pr.x : (N - w) / 2;
    const r = pr && pr.r || w * 0.225;
    return { d: squircle(x, x, w, w, r), x, y: x, w };
  }
  if (kind === 'win') {
    const w = pr && pr.w || N;
    const x = pr && pr.x != null ? pr.x : (N - w) / 2;
    const r = pr && pr.r != null ? pr.r : N * 0.125;
    return { d: rrect(x, x, w, w, r), x, y: x, w };
  }
  return null;
}


// Standard macOS baked drop shadow inside the canvas margin (Apple template: soft downward drop + tight contact).
// Rendered strictly behind the un-filtered plate path so the squircle and artwork pixels stay identical.
function macShadow(pl, N) {
  if (!pl || N < 32) return { defs: '', body: '' };
  const u = N / 1024;
  const dy1 = f(14 * u), sd1 = f(15 * u);
  const dy2 = f(3 * u), sd2 = f(4 * u);
  const defs = `<filter id="ds" filterUnits="userSpaceOnUse" x="0" y="0" width="${N}" height="${N}">` +
    `<feOffset in="SourceAlpha" dx="0" dy="${dy1}" result="o1"/>` +
    `<feGaussianBlur in="o1" stdDeviation="${sd1}" result="b1"/>` +
    `<feComponentTransfer in="b1" result="s1"><feFuncA type="linear" slope="0.30"/></feComponentTransfer>` +
    `<feOffset in="SourceAlpha" dx="0" dy="${dy2}" result="o2"/>` +
    `<feGaussianBlur in="o2" stdDeviation="${sd2}" result="b2"/>` +
    `<feComponentTransfer in="b2" result="s2"><feFuncA type="linear" slope="0.22"/></feComponentTransfer>` +
    `<feMerge><feMergeNode in="s1"/><feMergeNode in="s2"/></feMerge></filter>`;
  const body = `<path d="${pl.d}" fill="#000" filter="url(#ds)"/>`;
  return { defs, body };
}

function highlight(pl, id, width, op) {
  if (!pl || !width) return { defs: '', body: '' };
  const defs = `<clipPath id="${id}c"><path d="${pl.d}"/></clipPath>` +
    `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="${f(pl.y)}" x2="0" y2="${f(pl.y + pl.w * 0.5)}">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="${op}"/><stop offset=".12" stop-color="#fff" stop-opacity="${f(op * 0.35)}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  const body = `<path d="${pl.d}" fill="none" stroke="url(#${id}g)" stroke-width="${f(width * 2)}" clip-path="url(#${id}c)"/>`;
  return { defs, body };
}

// Large sizes: master faces with soft falloff (or cut tones), tuned per size.
function bigSVG(o) {
  const N = o.N;
  const pl = plateFor(o.plate, N, o.pr);
  const s = o.gh / 464;
  const cx = N / 2 + (o.dx || 0), cy = N / 2 + (o.dy || 0);
  const ox = cx - M.cx * s, oy = Math.round(cy - M.cy * s); // top and base on whole rows
  const T = o.tones;
  const shd = o.plate === 'mac' ? macShadow(pl, N) : { defs: '', body: '' };
  const hl = highlight(pl, 'h', o.hl || 0, o.hlOp || 0.14);
  let defs = shd.defs + hl.defs, g = '';
  if (o.cut) {
    g = `<path d="${M.right}${o.extR === false ? '' : M.rightExt}" fill="${T.r}"/>` +
      (o.crease ? `<path d="${M.fold}" fill="none" stroke="${o.crease.c}" stroke-width="${o.crease.w}" stroke-linejoin="round" clip-path="url(#cR)"/>` : '') +
      `<path d="${M.fold}${M.foldExt}" fill="${T.f}"/>` +
      (o.crease2 ? `<path d="${M.left}" fill="none" stroke="${o.crease2.c}" stroke-width="${o.crease2.w}" clip-path="url(#cF)"/>` : '') +
      `<path d="${M.left}" fill="${T.l}"/>`;
    defs += `<clipPath id="cR"><path d="${M.right}${M.rightExt}"/></clipPath><clipPath id="cF"><path d="${M.fold}${M.foldExt}"/></clipPath>`;
  } else {
    defs += `<linearGradient id="t0" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="150" y2="464"><stop offset="0" stop-color="${T.l[0]}"/><stop offset="1" stop-color="${T.l[1]}"/></linearGradient>` +
      `<linearGradient id="t1" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="150" y2="464"><stop offset="0" stop-color="${T.f[0]}"/><stop offset="1" stop-color="${T.f[1]}"/></linearGradient>` +
      `<linearGradient id="t2" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="150" y2="464"><stop offset="0" stop-color="${T.r[0]}"/><stop offset="1" stop-color="${T.r[1]}"/></linearGradient>` +
      `<filter id="ao" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${o.ao}"/></filter>` +
      `<filter id="ct" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${o.ct}"/></filter>` +
      `<clipPath id="cR"><path d="${M.right}${M.rightExt}"/></clipPath><clipPath id="cF"><path d="${M.fold}${M.foldExt}"/></clipPath>`;
    const shade = (d) => `<path d="${d}" opacity="${o.aoOp}" filter="url(#ao)"/><path d="${d}" opacity="${o.ctOp}" filter="url(#ct)" transform="translate(${o.off[0]} ${o.off[1]})"/>`;
    const foldBase = 'M267 0C280 0 288.26 8.71 293.12 25L311.9 88C319.33 112.92 325 140 325 166C325 246 291.14 292.75 228 318L156 346.8C169.71 300.8 172 265 228 241.6L250.48 232L218.28 124L241 29C245 11 255 0 267 0Z';
    g = `<path d="${M.right}${M.rightExt}" fill="url(#t2)"/>` +
      `<g clip-path="url(#cR)" fill="#08090c">${shade(foldBase)}</g>` +
      `<path d="${M.fold}${M.foldExt}" fill="url(#t1)"/>` +
      `<g clip-path="url(#cF)" fill="#08090c">${shade(M.left)}</g>` +
      `<path d="${M.left}" fill="url(#t0)"/>`;
  }
  const plate = pl ? `<path d="${pl.d}" fill="${PLATE}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="0 0 ${N} ${N}"><defs>${defs}</defs>${shd.body}${plate}${hl.body}<g transform="translate(${f(ox)} ${f(oy)}) scale(${f(s * 1e4) / 1e4})">${g}</g></svg>`;
}

// Small sizes: grid-fitted A on its own canvas.
// The crease is a true gap: the right leg is masked by the fold grown by `gap`.
function glyphMarkup(a, o, id) {
  const C = o.colors;
  const g = o.a.gap || 0;
  const N = o.N, H = o.H || N;
  let defs = '';
  let rightAttr = '';
  if (g > 0) {
    defs += `<mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${N}" height="${H}"><rect width="${N}" height="${H}" fill="#fff"/>` +
      `<path d="${a.fold}" fill="#000" stroke="#000" stroke-width="${f(2 * g)}" stroke-linejoin="round"/></mask>`;
    rightAttr = ` mask="url(#${id}m)"`;
  }
  const body = `<path d="${a.right}" fill="${C.r}"${rightAttr}/><path d="${a.fold}" fill="${C.f}"/><path d="${a.left}" fill="${C.l}"/>`;
  return { defs, body };
}
function smallSVG(o) {
  const N = o.N, H = o.H || N;
  const pl = plateFor(o.plate, N, o.pr);
  const a = smallA(o.a);
  const shd = o.plate === 'mac' ? macShadow(pl, N) : { defs: '', body: '' };
  const hl = highlight(pl, 'h', o.hl || 0, o.hlOp || 0.14);
  const gm = glyphMarkup(a, o, 'g');
  const plate = pl ? `<path d="${pl.d}" fill="${PLATE}"/>` : '';
  const sh = o.shift ? ` transform="translate(${o.shift[0]} ${o.shift[1]})"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${H}" viewBox="0 0 ${N} ${H}"><defs>${shd.defs}${hl.defs}</defs>${shd.body}${plate}${hl.body}<g${sh}><defs>${gm.defs}</defs>${gm.body}</g></svg>`;
}

const jobs = [];
const out = [];
for (const [name, o] of Object.entries(D.designs)) {
  const svg = o.kind === 'big' ? bigSVG(o) : (o.kind === 'raw' ? o.svg() : smallSVG(o));
  const file = path.join(SVG, name + '.svg');
  fs.writeFileSync(file, svg);
  jobs.push({ src: file, out: path.join(PNG, name + '.png'), w: o.N, h: o.H || o.N, dsf: 1, transparent: true });
  out.push(name);
}
fs.writeFileSync(path.join(WORK, 'jobs.json'), JSON.stringify(filterArg ? jobs.filter(j => new RegExp(filterArg).test(path.basename(j.out))) : jobs));
console.log(out.length + ' designs');
