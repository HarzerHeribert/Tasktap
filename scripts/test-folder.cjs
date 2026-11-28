// A check can release its folder early. On exit, remove only directories still
// belonging to this process, even if another process has reused the same path.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const folders = new Map();
const stops = new Set();
let listening = false;

function removeOwned(folder) {
  const options = { recursive: true, force: true, maxRetries: 3 };
  try {
    fs.rmSync(folder, options);
  } catch (error) {
    if (!['EACCES', 'EPERM'].includes(error.code)) throw error;
    // A failed-save test can be interrupted while its board is read-only.
    // Descend through directories only. Files may be hard links to sidecars.
    const writable = directory => {
      fs.chmodSync(directory, 0o700);
      for (const child of fs.readdirSync(directory, {withFileTypes:true})) {
        if (child.isDirectory()) writable(path.join(directory, child.name));
      }
    };
    writable(folder);
    fs.rmSync(folder, options);
  }
}

function cleanup() {
  for (const stop of stops) {
    try { stop(); } catch (error) { console.error(error); process.exitCode = 1; }
  }
  for (const [folder, original] of folders) {
    try {
      const current = fs.lstatSync(folder, { throwIfNoEntry: false });
      if (current && current.dev === original.dev && current.ino === original.ino && current.birthtimeMs === original.birthtimeMs)
        removeOwned(folder);
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}

function temporaryFolder(prefix = path.join(os.tmpdir(), 'tasktap-test-')) {
  if (!listening) {
    listening = true;
    process.once('exit', cleanup);
    for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
      const interrupt = () => {
        // A runner with its own signal handler stops its children before exiting.
        if (process.listeners(signal).every(listener => listener === interrupt))
          process.exit(128 + os.constants.signals[signal]);
        else setTimeout(() => process.exit(128 + os.constants.signals[signal]), 10000).unref();
      };
      process.on(signal, interrupt);
    }
  }
  // Keep top-level roots visible to the same before/after count used for old
  // fixtures. A short Mac prefix still leaves room for a Unix socket below it.
  const parent = fs.realpathSync(path.dirname(prefix));
  const shared = parent === fs.realpathSync(os.tmpdir()) || (process.platform === 'darwin' && parent === '/private/tmp');
  if (shared && !/^(tasktap-|ttup\.)/.test(path.basename(prefix))) {
    prefix = path.join(process.platform === 'darwin' ? '/private/tmp' : parent, 'ttup.' + path.basename(prefix));
  }
  const folder = fs.mkdtempSync(prefix);
  folders.set(folder, fs.lstatSync(folder));
  return folder;
}

// Stop an owned native process before removing the home it could still write to.
function onFixtureExit(stop) {
  stops.add(stop);
  return () => stops.delete(stop);
}

module.exports = { temporaryFolder, onFixtureExit };
