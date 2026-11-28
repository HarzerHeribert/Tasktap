// A check can release its folder early. On exit, remove only directories still
// belonging to this process, even if another process has reused the same path.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const folders = new Map();
const stops = new Set();
let listening = false;

function cleanup() {
  for (const stop of stops) {
    try { stop(); } catch (error) { console.error(error); process.exitCode = 1; }
  }
  for (const [folder, original] of folders) {
    const current = fs.lstatSync(folder, { throwIfNoEntry: false });
    if (current && current.dev === original.dev && current.ino === original.ino) {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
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
