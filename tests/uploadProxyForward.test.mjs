import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { forwardUpload } from '../src/lib/uploadProxyTarget.js';

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const urlOf = (server, path = '/') => `http://127.0.0.1:${server.address().port}${path}`;

test('does not follow a redirect from the upload target', async (t) => {
  let internalHits = 0;
  const internal = await listen((req, res) => {
    internalHits += 1;
    res.end('internal secret');
  });
  const redirector = await listen((req, res) => {
    req.resume();
    req.on('end', () => {
      const status = Number(new URL(req.url, 'http://x').searchParams.get('s'));
      res.writeHead(status, { Location: urlOf(internal, '/latest/meta-data/') });
      res.end();
    });
  });
  t.after(() => {
    internal.close();
    redirector.close();
  });

  for (const status of [301, 302, 303, 307, 308]) {
    const result = await forwardUpload(urlOf(redirector, `/?s=${status}`), new FormData());
    assert.equal(result.status, 502, `status for ${status}`);
    assert.equal(result.reason, 'redirect_not_followed');
    assert.equal(result.text, undefined);
  }
  assert.equal(internalHits, 0);
});

test('reports a successful upload as 204', async (t) => {
  const target = await listen((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(201);
      res.end('<PostResponse/>');
    });
  });
  t.after(() => target.close());

  const form = new FormData();
  form.append('key', 'uploads/a.png');
  const result = await forwardUpload(urlOf(target), form);
  assert.deepEqual(result, { status: 204 });
});

test('passes an error from the upload target through', async (t) => {
  const target = await listen((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(403);
      res.end('<Error><Code>AccessDenied</Code></Error>');
    });
  });
  t.after(() => target.close());

  const result = await forwardUpload(urlOf(target), new FormData());
  assert.deepEqual(result, { status: 403, text: '<Error><Code>AccessDenied</Code></Error>' });
});
