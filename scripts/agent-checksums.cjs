// Hash only the established watch list. Claude owns all changes to these files.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto');
module.exports = function checksums(output) {
  const list = path.join(__dirname, '../output/rebuild/first-run-check/package-17-before.sha256');
  const names = fs
    .readFileSync(list, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => line.slice(line.indexOf(' ') + 1));
  if (new Set(names).size !== 39) throw Error('Expected 39 watched paths');
  const hashes = names.map((name) => {
    const file = path.join(os.homedir(), name);
    const hash = fs.existsSync(file)
      ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
      : 'missing';
    return hash + ' ' + name;
  });
  fs.writeFileSync(output, hashes.join('\n') + '\n');
};
