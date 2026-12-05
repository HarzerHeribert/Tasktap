// Generates Align52's social preview (site/assets/og.png) and README light/dark wordmarks
// from the checked-in identity vectors in assets/brand/.
// App icons, tray icons, and site favicons/nav mark are built by assets/brand/icon/tools/build.cjs.
// Usage: node scripts/mark-pictures.cjs [--out folder]
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const brandDir = path.join(root, 'assets/brand');
const BG = '#0a0a0b';
const INK = '#f2f2f3';

function readSvg(name) {
  return fs.readFileSync(path.join(brandDir, name), 'utf8').trim();
}

function innerSvg(svg) {
  return svg
    .replace(/^<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '')
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .trim();
}

// 1280x640 Open Graph / social preview: shaded-al52.svg large on near-black #0a0a0b.
function socialPreviewSvg() {
  const src = innerSvg(readSvg('shaded-al52.svg'));
  // shaded-al52 viewBox is 0 -2 1353 468 -> aspect ~2.89
  const targetH = 260;
  const scale = targetH / 464;
  const targetW = 1353 * scale;
  const tx = (1280 - targetW) / 2;
  const ty = (640 - targetH) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640">` +
    `<rect width="1280" height="640" fill="${BG}"/>` +
    `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})">${src}</g>` +
    `</svg>`;
}

async function renderSvgToPng(page, svg, width, height) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;background:transparent;overflow:hidden}svg{display:block;width:${width}px;height:${height}px}</style>${svg}`);
  return page.screenshot({ type: 'png', omitBackground: true });
}

async function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const base = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : root;

  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();

    const siteAssets = path.join(base, 'site/assets');
    fs.mkdirSync(siteAssets, { recursive: true });
    fs.writeFileSync(path.join(siteAssets, 'og.png'), await renderSvgToPng(page, socialPreviewSvg(), 1280, 640));

    const cleanWm = readSvg('flat-align52.svg').replace(/<title>.*?<\/title>/, '');
    const outBrand = path.join(base, 'assets/brand');
    fs.mkdirSync(outBrand, { recursive: true });
    fs.writeFileSync(path.join(outBrand, 'wordmark-dark.svg'), cleanWm + '\n');
    fs.writeFileSync(path.join(outBrand, 'wordmark-light.svg'), cleanWm.replaceAll(`fill="${INK}"`, `fill="${BG}"`) + '\n');

    console.log('Wrote site/assets/og.png and assets/brand/wordmark-{dark,light}.svg');
    await ctx.close();
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
