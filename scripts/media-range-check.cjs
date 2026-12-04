// Byte-range, 416, HEAD and abort handling for project-picture-check's media server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { parseRange, serveMedia } = require('./project-picture-check.cjs');

async function main() {
  const file = path.resolve(__dirname, 'fixtures/media/phase-mobile.mp4');
  const bytes = fs.readFileSync(file);
  const size = bytes.length;

  assert.deepEqual(parseRange('bytes=0-1', size), [0, 1]);
  assert.deepEqual(parseRange('bytes=10-', size), [10, size - 1]);
  assert.deepEqual(parseRange('bytes=-16', size), [size - 16, size - 1]);
  assert.deepEqual(parseRange('bytes=-99999999', size), [0, size - 1]);
  for (const bad of ['bytes=' + size + '-', 'bytes=100-50', 'bytes=-0', 'bytes=0-1,2-3', 'items=0-1', 'bytes=abc-def']) {
    assert.equal(parseRange(bad, size), null, 'rejects invalid range ' + bad);
  }

  const logged = [];
  const server = http.createServer((req, res) => serveMedia(req, res, file, (entry) => logged.push(entry)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/motion.mp4?media`;

  try {
    // Full GET
    const full = await fetch(url);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('content-type'), 'video/mp4');
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.equal(full.headers.get('content-length'), String(size));
    assert.equal(full.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(full.headers.get('content-security-policy'), "sandbox; default-src 'none'");
    assert.equal(full.headers.get('connection'), 'close');
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), bytes);

    // WebKit initial 2-byte probe
    const probe = await fetch(url, { headers: { Range: 'bytes=0-1' } });
    assert.equal(probe.status, 206);
    assert.equal(probe.headers.get('content-range'), `bytes 0-1/${size}`);
    assert.equal(probe.headers.get('content-length'), '2');
    assert.equal(probe.headers.get('content-security-policy'), "sandbox; default-src 'none'");
    assert.equal(probe.headers.get('connection'), 'close');
    assert.deepEqual(Buffer.from(await probe.arrayBuffer()), bytes.subarray(0, 2));

    // Open-ended range
    const tail = await fetch(url, { headers: { Range: `bytes=${size - 9}-` } });
    assert.equal(tail.status, 206);
    assert.equal(tail.headers.get('content-range'), `bytes ${size - 9}-${size - 1}/${size}`);
    assert.deepEqual(Buffer.from(await tail.arrayBuffer()), bytes.subarray(size - 9));

    // Suffix range (previously returned 200 with the full file)
    const suffix = await fetch(url, { headers: { Range: 'bytes=-16' } });
    assert.equal(suffix.status, 206);
    assert.equal(suffix.headers.get('content-range'), `bytes ${size - 16}-${size - 1}/${size}`);
    assert.equal(suffix.headers.get('content-length'), '16');
    assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), bytes.subarray(size - 16));

    // Out-of-bounds and reversed ranges (previously threw ERR_OUT_OF_RANGE and hung the response)
    for (const bad of [`bytes=${size}-`, 'bytes=100-50', 'bytes=0-1,2-3']) {
      const res = await fetch(url, { headers: { Range: bad } });
      assert.equal(res.status, 416, bad + ' must return 416');
      assert.equal(res.headers.get('content-range'), `bytes */${size}`);
      assert.equal(res.headers.get('content-length'), '0');
      assert.equal((await res.arrayBuffer()).byteLength, 0);
    }

    // HEAD with and without Range returns headers only
    const head = await fetch(url, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(size));
    assert.equal((await head.arrayBuffer()).byteLength, 0);

    const headRange = await fetch(url, { method: 'HEAD', headers: { Range: 'bytes=0-1' } });
    assert.equal(headRange.status, 206);
    assert.equal(headRange.headers.get('content-range'), `bytes 0-1/${size}`);
    assert.equal(headRange.headers.get('content-length'), '2');
    assert.equal((await headRange.arrayBuffer()).byteLength, 0);

    // Every request was recorded for failure diagnostics
    assert.ok(logged.length >= 8 && logged.some((e) => e.status === 206 && e.range === 'bytes=-16'));
    console.log('Media range check passed: 200, 206 probe/open/suffix, 416 invalid/EOF, HEAD and logging.');
  } finally {
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
