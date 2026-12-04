// Both packagers stamp the shipped sources, including uncommitted local edits.
// Design §3 orders release versions. Fingerprints identify copies within a version.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../core');
const version = process.env.ALIGN52_VERSION || require('../tauri.conf.json').version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Align52 needs a version of the form x.y.z');
const hash = createHash('sha256');
function include(name) {
  const file = path.join(root, name);
  if (fs.statSync(file).isDirectory()) {
    for (const child of fs.readdirSync(file).sort()) include(name + '/' + child);
  } else {
    const bytes = fs.readFileSync(file);
    hash.update(name + '\0' + bytes.length + '\0').update(bytes);
  }
}
for (const name of ['Cargo.toml', 'Cargo.lock', 'src', 'proto/Cargo.toml', 'proto/src']) include(name);
process.stdout.write(version + '+' + hash.digest('hex').slice(0, 20));
