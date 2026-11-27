// “Twelve rules of craft”. Read all authored styles, including nested rules.
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('../ui/node_modules/postcss');
const directory = path.resolve(__dirname, '../ui/src');
const files = fs
  .readdirSync(directory, { recursive: true })
  .filter((f) => /\.(css|tsx?)$/.test(f) && !f.endsWith('.test.ts'));
const source = (f) => fs.readFileSync(path.join(directory, f), 'utf8');
const styles = () => files.filter((f) => f.endsWith('.css')).map((f) => [f, postcss.parse(source(f), { from: f })]);
const clean = (value) => value.replace(/\/\*[\s\S]*?\*\//g, '');
function finish(label, problems, count) {
  if (problems.length) throw Error(problems.join('\n'));
  console.log(label + ' passed (' + count + ').');
}
module.exports = { files, source, styles, clean, finish };
