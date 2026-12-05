// Builds Align52's hand-drawn app icons, tray/menu-bar icons, and site favicons/nav mark
// from the checked-in generator under assets/brand/icon/tools/.
// Usage: node assets/brand/icon/tools/build.cjs
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { exportSvgs } = require('./export.cjs');

const iconRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(iconRoot, '../../..');

// Standard PNG-in-ICO container (Vista+): embeds exact PNG bytes for every directory size.
function packIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

function main() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'align52-icon-build-'));
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'gen.cjs'), '--work', work], { stdio: 'inherit' });
    execFileSync(process.execPath, [path.join(__dirname, 'render.cjs'), path.join(work, 'jobs.json')], { stdio: 'inherit' });

    const count = exportSvgs(work);
    console.log(`Updated ${count} SVG sources in assets/brand/icon/svg-sources/`);

    const pngOf = (name) => path.join(work, 'png', name + '.png');
    const svgOf = (name) => path.join(work, 'svg', name + '.svg');

    // 1. macOS .icns + host/icons/icon.png (512px)
    const iconsDir = path.join(repoRoot, 'host/icons');
    const iconset = path.join(work, 'Align52.iconset');
    fs.mkdirSync(iconset, { recursive: true });
    const macFiles = [
      ['icon_16x16.png', 'mac-16'],
      ['icon_16x16@2x.png', 'mac-16@2x'],
      ['icon_32x32.png', 'mac-32'],
      ['icon_32x32@2x.png', 'mac-64'],
      ['icon_128x128.png', 'mac-128'],
      ['icon_128x128@2x.png', 'mac-256'],
      ['icon_256x256.png', 'mac-256'],
      ['icon_256x256@2x.png', 'mac-512'],
      ['icon_512x512.png', 'mac-512'],
      ['icon_512x512@2x.png', 'mac-1024'],
    ];
    for (const [dst, src] of macFiles) {
      fs.copyFileSync(pngOf(src), path.join(iconset, dst));
    }
    execFileSync('/usr/bin/iconutil', ['-c', 'icns', iconset, '-o', path.join(iconsDir, 'Align52.icns')], { stdio: 'inherit' });
    fs.copyFileSync(pngOf('mac-512'), path.join(iconsDir, 'icon.png'));
    console.log('Wrote host/icons/Align52.icns (10 iconset sizes) and host/icons/icon.png (512px)');

    // 2. Windows multi-size .ico (16, 20, 24, 32, 40, 48, 64, 256)
    const winSizes = [
      [16, 'win-16'],
      [20, 'win-20'],
      [24, 'win-24'],
      [32, 'win-32'],
      [40, 'win-20@2x'],
      [48, 'win-48'],
      [64, 'win-64'],
      [256, 'win-256'],
    ];
    const ico = packIco(winSizes.map(([size, src]) => ({ size, png: fs.readFileSync(pngOf(src)) })));
    fs.writeFileSync(path.join(iconsDir, 'icon.ico'), ico);
    console.log(`Wrote host/icons/icon.ico (${winSizes.map(([s]) => s).join(', ')} px)`);

    // 3. macOS menu bar templates (1x/2x) + Windows/Linux tray icons
    const trayDir = path.join(iconsDir, 'tray');
    fs.mkdirSync(trayDir, { recursive: true });
    fs.copyFileSync(pngOf('tpl-18'), path.join(trayDir, 'template-18.png'));
    fs.copyFileSync(pngOf('tpl-36'), path.join(trayDir, 'template-36.png'));
    for (const n of [16, 20, 24, 32]) {
      fs.copyFileSync(pngOf('tray-dark-' + n), path.join(trayDir, `dark-${n}.png`));
      fs.copyFileSync(pngOf('tray-light-' + n), path.join(trayDir, `light-${n}.png`));
    }
    console.log('Wrote host/icons/tray/template-{18,36}.png and {dark,light}-{16,20,24,32}.png');

    // 4. Site favicons + apple-touch-icon + nav mark from hand-drawn small sizes
    const siteAssets = path.join(repoRoot, 'site/assets');
    fs.mkdirSync(siteAssets, { recursive: true });
    fs.copyFileSync(pngOf('win-16'), path.join(siteAssets, 'favicon-16.png'));
    fs.copyFileSync(pngOf('win-32'), path.join(siteAssets, 'favicon.png'));
    fs.writeFileSync(path.join(siteAssets, 'favicon.svg'), fs.readFileSync(svgOf('win-32'), 'utf8').trim() + '\n');
    fs.copyFileSync(pngOf('apple-touch-180'), path.join(siteAssets, 'apple-touch-icon.png'));
    // Nav mark (shown at 20px on landing, 22px on guide): hand-drawn 24px ribbon A with fold crease knockout, cropped cleanly to 21x21 optical box.
    const navSvg = fs.readFileSync(svgOf('tray-dark-24'), 'utf8').trim()
      .replace('width="24" height="24" viewBox="0 0 24 24"', 'viewBox="1.5 1.5 21 21"');
    fs.writeFileSync(path.join(siteAssets, 'mark.svg'), navSvg + '\n');
    console.log('Wrote site/assets/{favicon-16.png,favicon.png,favicon.svg,apple-touch-icon.png,mark.svg}');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main();
