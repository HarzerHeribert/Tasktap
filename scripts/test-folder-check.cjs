// Exercise the real exit paths in new processes, with another fixture folder beside each one.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { temporaryFolder, onFixtureExit } = require('./test-folder.cjs');

async function main() {
  const parent = temporaryFolder();
  const sibling = path.join(parent, 'neighbour');
  fs.mkdirSync(sibling);
  const shell = path.join(__dirname, 'test-folder.sh');
  for (const language of ['node', ...(process.platform === 'win32' ? [] : ['shell'])]) {
    for (const mode of ['success', 'failure', ...(process.platform === 'win32' ? [] : ['SIGTERM','SIGINT','SIGHUP'])]) {
      const command = language === 'node' ? process.execPath : '/bin/sh';
      const args = language === 'node' ? ['-e', `
        const dir = require(process.argv[1]).temporaryFolder();
        const fs = require('node:fs');
        fs.mkdirSync(dir+'/board');
        fs.writeFileSync(dir+'/board/card','Core');
        if (process.platform !== 'win32') fs.chmodSync(dir+'/board',0o555);
        console.log(dir);
        if (process.argv[2] === 'failure') throw Error('fixture');
        if (process.argv[2].startsWith('SIG')) setInterval(()=>{},1000);
      `, require.resolve('./test-folder.cjs'), mode] : ['-c', `
        . "$1"
        fixture_folder tasktap-cleanup "$TMPDIR"
        mkdir "$fixture_tmp/board"
        echo Core > "$fixture_tmp/board/card"
        chmod 555 "$fixture_tmp/board"
        echo "$fixture_root"
        case "$2" in failure) exit 7;; SIG*) read -r line || :;; esac
      `, 'check', shell, mode];
      const child = spawn(command, args, {stdio:['pipe','pipe','ignore'],
        env:{...process.env,TMPDIR:parent,TMP:parent,TEMP:parent}});
      const stop = onFixtureExit(() => child.kill('SIGTERM'));
      const closed = once(child,'close');
      const lines = createInterface({input:child.stdout});
      const [folder] = await once(lines,'line');
      if (mode.startsWith('SIG')) {
        child.kill(mode);
        // Wake a shell blocked in read so it delivers its pending signal.
        child.stdin.end();
      }
      const [code] = await closed;
      stop();
      assert.equal(code === 0, mode === 'success', language+' '+mode);
      assert.ok(!fs.existsSync(folder), language+' leaked '+folder+' after '+mode);
      assert.ok(fs.existsSync(sibling), 'Neighbouring folder survives');
    }
  }
  console.log('Fixture cleanup passed for normal exit, failure and interruption.');
}
main().catch(error => { console.error(error); process.exitCode=1; });
