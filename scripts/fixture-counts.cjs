// Count fixture remnants without opening a project, launching an app or changing the registration database.
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const roots = [...new Set(['/private/tmp', fs.realpathSync(os.tmpdir())])];
const folders = Object.fromEntries(roots.map(root => [root, fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^(?:align52-|ttup\.)/.test(entry.name)).map(entry => entry.name).sort()]));
const register = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';
const dump = execFileSync(register, ['-dump'], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
if (!/^path:\s+.*\.app(?: \(0x[\da-f]+\))?\s*$/mi.test(dump)) throw Error('Launch Services did not return the user’s application database.');
const bundles = [...dump.matchAll(/^path:\s+([^\n]*\/Align52[^/\n]*\.app)(?: \(0x[\da-f]+\))?\s*$/gmi)].map(match => match[1]).sort();
console.log(JSON.stringify({ folders, bundles }, null, 2));
