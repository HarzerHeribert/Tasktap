// Copies generated SVG sources from a work folder to assets/brand/icon/svg-sources/.
const fs = require('node:fs');
const path = require('node:path');

const W = path.resolve(__dirname, '..');
const workIdx = process.argv.indexOf('--work');
const WORK = workIdx > 0 ? path.resolve(process.argv[workIdx + 1]) : path.join(W, 'work');

const MAP = {
  'icon.iconset/icon_16x16': 'mac-16',
  'icon.iconset/icon_16x16@2x': 'mac-16@2x',
  'icon.iconset/icon_32x32': 'mac-32',
  'icon.iconset/icon_32x32@2x': 'mac-64',
  'icon.iconset/icon_128x128': 'mac-128',
  'icon.iconset/icon_128x128@2x': 'mac-256',
  'icon.iconset/icon_256x256': 'mac-256',
  'icon.iconset/icon_256x256@2x': 'mac-512',
  'icon.iconset/icon_512x512': 'mac-512',
  'icon.iconset/icon_512x512@2x': 'mac-1024',
  'icon': 'mac-512',
  'win/16': 'win-16',
  'win/20': 'win-20',
  'win/24': 'win-24',
  'win/32': 'win-32',
  'win/40': 'win-20@2x',
  'win/48': 'win-48',
  'win/64': 'win-64',
  'win/256': 'win-256',
  'tray/template-18': 'tpl-18',
  'tray/template-36': 'tpl-36',
  'transparent/a-1024': 'a-1024',
  'transparent/a-512': 'a-512',
  'transparent/a-256': 'a-256',
  'transparent/a-128': 'a-128',
  'extra/win-24@2x': 'win-24@2x',
  'extra/win-96': 'win-96',
};
for (const n of [16, 20, 24, 32]) {
  MAP['tray/dark-' + n] = 'tray-dark-' + n;
  MAP['tray/light-' + n] = 'tray-light-' + n;
}

function exportSvgs(workDir = WORK) {
  for (const [dst, src] of Object.entries(MAP)) {
    const svg = path.join(W, 'svg-sources', dst + '.svg');
    fs.mkdirSync(path.dirname(svg), { recursive: true });
    fs.copyFileSync(path.join(workDir, 'svg', src + '.svg'), svg);
  }
  return Object.keys(MAP).length;
}

if (require.main === module) {
  console.log(exportSvgs() + ' SVG sources updated');
}
module.exports = { MAP, exportSvgs };
