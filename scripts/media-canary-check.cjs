// Unit-style self-test for project-picture-check's WebKit media canary decision (runs without a browser).
const assert = require('node:assert/strict');
const { MEDIA_SKIP_MESSAGE, formatCanaryLine, decideMediaCheck } = require('./project-picture-check.cjs');

async function main() {
  // 1. Both canary and app media succeed -> passes without any skip notice.
  {
    const logs = [];
    let ran = 0;
    const res = await decideMediaCheck({
      isWebKit: true,
      canaryOk: true,
      githubActions: true,
      log: (line) => logs.push(line),
      runAppCheck: async () => { ran++; },
    });
    assert.deepEqual(res, { status: 'passed' });
    assert.equal(ran, 1);
    assert.deepEqual(logs, []);
  }

  // 2. Canary ok, app media fails -> fails with the app's error (our fault).
  {
    const logs = [];
    const boom = new Error("The panel's video never became playable");
    await assert.rejects(
      decideMediaCheck({
        isWebKit: true,
        canaryOk: true,
        githubActions: true,
        log: (line) => logs.push(line),
        runAppCheck: async () => { throw boom; },
      }),
      (err) => err === boom,
    );
    assert.deepEqual(logs, []);
  }

  // 3. WebKit canary stalled (local, no GITHUB_ACTIONS) -> skips without running app media check, logs loud line only.
  {
    const logs = [];
    let ran = 0;
    const res = await decideMediaCheck({
      isWebKit: true,
      canaryOk: false,
      githubActions: false,
      log: (line) => logs.push(line),
      runAppCheck: async () => { ran++; throw new Error('must not run'); },
    });
    assert.deepEqual(res, { status: 'skipped' });
    assert.equal(ran, 0);
    assert.deepEqual(logs, [MEDIA_SKIP_MESSAGE]);
  }

  // 4. WebKit canary stalled on GitHub Actions -> skips with loud line AND ::warning:: annotation (emitted once across both media).
  {
    const logs = [];
    const warnOnceState = { warned: false };
    for (let i = 0; i < 2; i++) {
      const res = await decideMediaCheck({
        isWebKit: true,
        canaryOk: false,
        githubActions: true,
        warnOnceState,
        log: (line) => logs.push(line),
        runAppCheck: async () => { throw new Error('must not run'); },
      });
      assert.deepEqual(res, { status: 'skipped' });
    }
    assert.deepEqual(logs, [MEDIA_SKIP_MESSAGE, `::warning::${MEDIA_SKIP_MESSAGE}`]);
  }

  // 5. Chromium never skips, even if canaryOk is false: passes when app passes and fails when app fails.
  {
    const logs = [];
    let ran = 0;
    const okRes = await decideMediaCheck({
      isWebKit: false,
      canaryOk: false,
      githubActions: true,
      log: (line) => logs.push(line),
      runAppCheck: async () => { ran++; },
    });
    assert.deepEqual(okRes, { status: 'passed' });
    assert.equal(ran, 1);
    assert.deepEqual(logs, []);
    await assert.rejects(
      decideMediaCheck({
        isWebKit: false,
        canaryOk: false,
        githubActions: true,
        log: (line) => logs.push(line),
        runAppCheck: async () => { throw new Error('chromium app fault'); },
      }),
      /chromium app fault/,
    );
    assert.deepEqual(logs, []);
  }

  // 6. Canary log formatting matches the expected loaded and stalled forms.
  assert.equal(
    formatCanaryLine({ file: 'note.wav', ok: true, ms: 18 }),
    'canary [webkit] note.wav: metadata 18ms',
  );
  assert.equal(
    formatCanaryLine({
      file: 'motion.mp4',
      ok: false,
      ms: 20000,
      events: [{ e: 'loadstart', ms: 0, rs: 0, ns: 2 }],
      requests: [{ method: 'GET', range: 'bytes=0-1', atMs: 0, status: 206, bytesSent: 2, ms: 12 }],
    }),
    'canary [webkit] motion.mp4: stalled after 20000ms; events=[loadstart@0ms(rs=0,ns=2)]; requests=[GET bytes=0-1 @+0ms 206 2B (12ms)]',
  );

  console.log('Media canary check passed: both ok, canary ok/app fail, canary stalled (local + GitHub Actions), Chromium never skips, and log format.');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
