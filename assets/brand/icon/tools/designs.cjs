// Per-size designs. Every small size has its own hand-set numbers.
const SOFT = { l: ['#f6f3ec', '#ece8e0'], f: ['#d3d3d4', '#c0c1c5'], r: ['#b3b5ba', '#9c9fa7'] };
const CUT = { l: '#f3f0e9', f: '#cbcbcd', r: '#a9abb1' };
const TWO = { l: '#f3f0e9', f: '#b9bbc1', r: '#b9bbc1' };
const THREE = { l: '#f3f0e9', f: '#cdcdd0', r: '#a2a4aa' };
const ONE = { l: '#f2f2f3', f: '#f2f2f3', r: '#f2f2f3' };
const designs = {};
const winR = { 16: 2.5, 20: 3, 24: 3.5, 32: 4.5, 40: 5, 48: 6, 64: 8, 96: 12, 256: 32 };
const plates = (N) => ({ mac: { plate: 'mac', pr: macPr[N] }, win: { plate: 'win', pr: { x: 0, w: N, r: winR[N] } } });
const macPr = { 16: { x: 1, w: 14 }, 32: { x: 3, w: 26 }, 64: { x: 6, w: 52 }, 128: { x: 12, w: 104 }, 256: { x: 25, w: 206 }, 512: { x: 50, w: 412 }, 1024: { x: 100, w: 824 } };
const macPr2 = { 32: { x: 3, w: 26 } }; // 16@2x keeps the 16's proportion

// ---------- large: soft falloff ----------
const big = (N, gh, o = {}) => ({ kind: 'big', N, gh, ao: 15, ct: 4.5, aoOp: .2, ctOp: .34, off: [3.5, 5], tones: SOFT, ...o });
designs['mac-1024'] = { ...big(1024, 585, { hl: 1.5, hlOp: .16 }), plate: 'mac', pr: macPr[1024] };
designs['mac-512'] = { ...big(512, 292, { hl: 1, hlOp: .16 }), plate: 'mac', pr: macPr[512] };
designs['mac-256'] = { ...big(256, 146, { hl: .75, hlOp: .16, ct: 5, ctOp: .4 }), plate: 'mac', pr: macPr[256] };
designs['win-256'] = { ...big(256, 154, { ct: 5, ctOp: .4 }), plate: 'win', pr: { x: 0, w: 256, r: winR[256] } };
designs['apple-touch-180'] = { ...big(180, 108, { ct: 5, ctOp: .4 }), plate: 'win', pr: { x: 0, w: 180, r: 0 } };
designs['a-1024'] = { ...big(1024, 1000) };
designs['a-512'] = { ...big(512, 500) };
designs['a-256'] = { ...big(256, 250, { ct: 5, ctOp: .4 }) };
// ---------- 128: cut tones ----------
designs['mac-128'] = { kind: 'big', N: 128, plate: 'mac', pr: macPr[128], gh: 74, cut: true, tones: CUT, hl: .5, hlOp: .16 };
designs['a-128'] = { kind: 'big', N: 128, gh: 124, cut: true, tones: CUT };

// ---------- band S: 32, 48, 64, 96 ----------
const S = {};
S[32] = { T: 7, B: 25, k: 1 / 3, Lx: 7, Rx: 25, tl: 4, tr: 4, sh: 4.5, cr: 1, ov: 0.6, lr: 0.8,
  yai: 9.5, yaiX: 0.6, xc: 18, c1: 16, c2: 19, cs: 0, tg: 1, bR: 2.5, insetB: 0, gap: 0, ftL: 1, ftR: 1, fh: 4, fhR: 3 };
S[48] = { T: 11, B: 37, k: 4 / 13, Lx: 11, Rx: 37, tl: 6, tr: 5.5, sh: 7, cr: 1.4, ov: 1, lr: 1.2,
  yai: 14.5, yaiX: 0.8, xc: 26.5, c1: 22, c1t: 25, c2: 28, cs: 0.3, tg: 1.5, bR: 3.5, insetB: 0, gap: 0, ftL: 1.5, ftR: 1.5, fh: 5, fhR: 4 };
S[64] = { T: 14, B: 50, k: 1 / 3, Lx: 15, Rx: 49, tl: 8, tr: 7, sh: 9, cr: 2, ov: 1.4, lr: 1.6,
  yai: 20, yaiX: 0.8, xc: 36, c1: 31, c1t: 37, c2: 41, cs: 0.35, tg: 1.5, bR: 5, insetB: 6, gap: 1.5, ftL: 2.5, ftR: 2.5, fh: 8, fhR: 7 };
S[96] = { T: 20, B: 76, k: 9 / 28, Lx: 22, Rx: 74, tl: 12, tr: 10.5, sh: 13, cr: 3, ov: 2, lr: 2.4,
  yai: 29, yaiX: 1.2, xc: 54, c1: 46, c1t: 55, c2: 61, cs: 0.35, tg: 2.2, bR: 8, insetB: 9, gap: 2, ftL: 4, ftR: 4, fh: 12, fhR: 10 };
for (const N of [32, 64]) {
  designs['mac-' + N] = { kind: 'small', N, ...plates(N).mac, a: S[N], colors: THREE };
  designs['mac-' + N + '-2t'] = { kind: 'small', N, ...plates(N).mac, a: { ...S[N], gap: N === 32 ? 1 : S[N].gap }, colors: TWO };
}
for (const N of [32, 48, 64, 96]) designs['win-' + N] = { kind: 'small', N, ...plates(N).win, a: S[N], colors: THREE };
const SHIFT = { 64: [0, -1], 96: [1, -1] };
for (const k of Object.keys(designs)) { const m = k.match(/^(mac|win)-(64|96)(-2t|-3t)?$/); if (m) designs[k].shift = SHIFT[m[2]]; }

// ---------- band XS: 16, 20, 24 and 2x ----------
const X = {};
X[16] = { T: 3, B: 13, k: 0.3, Lx: 3, Rx: 13, tl: 2.5, tr: 2.5, sh: 2.6, cr: 0.4,
  yai: 5, yaiX: 1.1, xc: 9, c1: 8, c2: 10, cs: 0, tg: 0, bR: 1, insetB: 0, gap: 0 };
X[20] = { T: 4, B: 16, k: 1 / 3, Lx: 4, Rx: 16, tl: 2.75, tr: 2.5, sh: 3, cr: 0.5,
  yai: 7, yaiX: 1.25, xc: 11, c1: 10, c2: 12, cs: 0, tg: 0, bR: 1.2, insetB: 0, gap: 0 };
X[24] = { T: 5, B: 19, k: 2 / 7, Lx: 5, Rx: 19, tl: 3.5, tr: 3, sh: 3.6, cr: 0.6,
  yai: 7.5, yaiX: 0.9, xc: 13, c1: 12, c2: 15, cs: 0, tg: 0, bR: 1.5, insetB: 0, gap: 0 };
X[32] = { T: 7, B: 25, k: 1 / 3, Lx: 7, Rx: 25, tl: 4.5, tr: 4.5, sh: 4.8, cr: 0.8,
  yai: 10, yaiX: 1, xc: 18, c1: 16, c2: 20, cs: 0, tg: 0, bR: 2, insetB: 0, gap: 0, ftL: 0.6, ftR: 0.6, fh: 3, fhR: 2 };
X[40] = { T: 8, B: 32, k: 1 / 3, Lx: 8, Rx: 32, tl: 5.5, tr: 5, sh: 6, cr: 1,
  yai: 13, yaiX: 1.2, xc: 22, c1: 20, c2: 24, cs: 0, tg: 0, bR: 2.4, insetB: 0, gap: 0, ftL: 0.8, ftR: 0.8, fh: 4, fhR: 3 };
X[48] = { T: 10, B: 38, k: 2 / 7, Lx: 10, Rx: 38, tl: 7, tr: 6, sh: 7.2, cr: 1.2,
  yai: 15, yaiX: 1.4, xc: 26, c1: 24, c2: 30, cs: 0, tg: 0, bR: 3, insetB: 0, gap: 0, ftL: 1, ftR: 1, fh: 5, fhR: 4 };
// 2x bold drawings: hook gap and a dropped tip, still two tones
X[32] = { ...X[32], tg: 1, c1t: 17, c2: 20, yaiX: 0.6, xc: 18 };
X[40] = { ...X[40], tg: 1.2, c1t: 21.5, c2: 24.5, yaiX: 0.7, xc: 22.5 };
X[48] = { ...X[48], tg: 1.4, c1t: 26, c2: 30, yaiX: 0.8, xc: 26.5 };
designs['mac-16'] = { kind: 'small', N: 16, ...plates(16).mac, a: X[16], colors: TWO };
designs['mac-16@2x'] = { kind: 'small', N: 32, plate: 'mac', pr: macPr2[32], a: X[32], colors: TWO };
for (const N of [16, 20, 24]) designs['win-' + N] = { kind: 'small', N, ...plates(N).win, a: X[N], colors: TWO };
designs['win-20@2x'] = { kind: 'small', N: 40, ...plates(40).win, a: X[40], colors: TWO };
designs['win-24@2x'] = { kind: 'small', N: 48, ...plates(48).win, a: X[48], colors: TWO };

// ---------- tray and menu bar: one tone, gaps carry the fold ----------
const Tm = {};
Tm[18] = { T: 3, B: 15, k: 1 / 3, Lx: 3, Rx: 15, tl: 2.5, tr: 2.5, sh: 2.6, cr: 0.5,
  yai: 6, yaiX: 1, xc: 10, c1: 9, c2: 11, cs: 0, tg: 1, bR: 1.2, insetB: 0, gap: 0 };
Tm[36] = { T: 6, B: 30, k: 1 / 3, Lx: 6, Rx: 30, tl: 5, tr: 4.5, sh: 5.5, cr: 1,
  yai: 11.5, yaiX: 0.8, xc: 19.5, c1: 18, c1t: 20, c2: 23, cs: 0.3, tg: 1.5, bR: 3, insetB: 4, gap: 1.5, ftL: 1, ftR: 1, fh: 4, fhR: 3 };
Tm['w16'] = { ...Tm[18], T: 2, B: 14, Lx: 2, Rx: 14, yai: 5, c1: 8, c2: 10, xc: 9 };
Tm['w20'] = { T: 2, B: 17, k: 0.3, Lx: 3, Rx: 17, tl: 3, tr: 2.75, sh: 3.2, cr: 0.6,
  yai: 6, yaiX: 0.9, xc: 11.5, c1: 10, c1t: 10, c2: 13, cs: 0, tg: 1, bR: 1.5, insetB: 0, gap: 0 };
Tm['w24'] = { T: 3, B: 21, k: 1 / 3, Lx: 3, Rx: 21, tl: 3.75, tr: 3.5, sh: 4, cr: 0.8,
  yai: 7.5, yaiX: 0.8, xc: 13.5, c1: 12, c1t: 13, c2: 16, cs: 0.2, tg: 1, bR: 2, insetB: 2, gap: 1, ftL: 0.6, ftR: 0.6, fh: 3, fhR: 2 };
Tm['w32'] = { ...Tm[36], T: 4, B: 28, Lx: 4, Rx: 28, yai: 9.5, xc: 17.5, c1: 16, c1t: 18, c2: 21 };
const mono = (c) => ({ l: c, f: c, r: c });
designs['tpl-18-closed'] = { kind: 'small', N: 18, a: { ...Tm[18], tg: 0 }, colors: mono('#000') };
designs['tray-dark-16-closed'] = { kind: 'small', N: 16, a: { ...Tm['w16'], tg: 0 }, colors: mono('#f2f2f3') };
designs['tpl-18'] = { kind: 'small', N: 18, a: Tm[18], colors: mono('#000') };
designs['tpl-36'] = { kind: 'small', N: 36, a: Tm[36], colors: mono('#000') };
for (const [n, key] of [[16, 'w16'], [20, 'w20'], [24, 'w24'], [32, 'w32']]) {
  designs['tray-dark-' + n] = { kind: 'small', N: n, a: Tm[key], colors: mono('#f2f2f3') };
  designs['tray-light-' + n] = { kind: 'small', N: n, a: Tm[key], colors: mono('#0a0a0b') };
}

module.exports = { designs, SOFT, CUT, TWO, THREE, ONE, S, X };
