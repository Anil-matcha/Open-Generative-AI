import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutSiteCookies } from '../lib/proxyHeaders.js';

test('site cookies are not passed on, everything else is', () => {
  const original = new Headers({ cookie: 'muapi_key=secret; theme=dark', 'x-api-key': 'key', 'content-type': 'application/json' });
  const headers = withoutSiteCookies(original);
  assert.deepEqual(Object.fromEntries(headers), { 'content-type': 'application/json', 'x-api-key': 'key' });
  assert.ok(original.has('cookie'));
});
