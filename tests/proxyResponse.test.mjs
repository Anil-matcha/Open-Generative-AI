import test from 'node:test';
import assert from 'node:assert/strict';
import { relayUpstreamResponse, proxyErrorResponse } from '../lib/proxyResponse.js';

test('an HTML 502 from upstream keeps its status and body instead of becoming a 500', async () => {
    const upstream = new Response('<html><body>Bad Gateway</body></html>', {
        status: 502,
        headers: { 'content-type': 'text/html' },
    });
    const relayed = await relayUpstreamResponse(upstream);
    assert.equal(relayed.status, 502);
    assert.equal(relayed.headers.get('content-type'), 'text/html');
    assert.match(await relayed.text(), /Bad Gateway/);
});

test('an empty 204 (e.g. a DELETE) is relayed as 204, not a JSON parse failure', async () => {
    const relayed = await relayUpstreamResponse(new Response(null, { status: 204 }));
    assert.equal(relayed.status, 204);
    assert.equal(await relayed.text(), '');
});

test('JSON bodies pass through byte-for-byte with their status', async () => {
    const body = { detail: 'Insufficient credits' };
    const upstream = new Response(JSON.stringify(body), {
        status: 402,
        headers: { 'content-type': 'application/json' },
    });
    const relayed = await relayUpstreamResponse(upstream);
    assert.equal(relayed.status, 402);
    assert.deepEqual(await relayed.json(), body);
});

test('encoding and hop-by-hop headers are not copied to the client', async () => {
    const upstream = new Response('{}', {
        status: 200,
        headers: {
            'content-type': 'application/json',
            'content-encoding': 'gzip',
            'set-cookie': 'session=upstream',
        },
    });
    const relayed = await relayUpstreamResponse(upstream);
    assert.equal(relayed.headers.get('content-encoding'), null);
    assert.equal(relayed.headers.get('set-cookie'), null);
});

test('a network failure becomes a JSON error with the message', async () => {
    const res = proxyErrorResponse(new Error('getaddrinfo ENOTFOUND api.muapi.ai'));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'getaddrinfo ENOTFOUND api.muapi.ai' });
});
